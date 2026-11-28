/**
 * ekio · service worker.
 *
 * - App shell: index.html plus every hashed file it references (JS, CSS and
 *   the fonts/images those reference) is cached on install and refreshed on
 *   each online visit, so the app opens offline after the first visit.
 * - /assets/*: hashed and immutable → cache first.
 * - Media (/audio, /img, /brand): cache first. <audio> asks for byte ranges;
 *   the full file is fetched and cached once and ranges are sliced from it
 *   (a 206 response cannot be cached), so heard clips also play offline.
 * - Navigations: network first, cached shell when offline. Other requests
 *   never fall back to the HTML shell.
 *
 * Bump MEDIA_CACHE when audio or images are re-rendered with the same names.
 */

const SHELL_CACHE = 'ekio-shell-v1';
const MEDIA_CACHE = 'ekio-media-v1';
const SHELL_URLS = ['/', '/index.html', '/manifest.webmanifest'];
const MEDIA = /^\/(audio|img|brand)\//;

/** Hashed files referenced by a document or stylesheet (`/assets/...`). */
const assetRefs = (text) => [...new Set([...text.matchAll(/\/assets\/[^"'()\s]+/g)].map((match) => match[0]))];

/** Caches index.html's assets (and what its CSS references), then drops assets of older builds. */
async function refreshShell(cache, html) {
  const assets = assetRefs(html);
  for (const path of assets.filter((item) => item.endsWith('.css'))) {
    const cached = await cache.match(path);
    const response = cached ?? (await fetch(path).catch(() => null));
    if (!response || !response.ok) continue;
    if (!cached) await cache.put(path, response.clone());
    for (const nested of assetRefs(await response.text())) if (!assets.includes(nested)) assets.push(nested);
  }
  await Promise.all(
    assets.map(async (path) => {
      if (await cache.match(path)) return;
      const response = await fetch(path).catch(() => null);
      if (response && response.ok) await cache.put(path, response);
    }),
  );
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/assets/') && !assets.includes(path)) await cache.delete(request);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(SHELL_URLS);
      const shell = await cache.match('/index.html');
      if (shell) await refreshShell(cache, await shell.text());
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = [SHELL_CACHE, MEDIA_CACHE];
      for (const key of await caches.keys()) if (!keep.includes(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

async function handleNavigation(event) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(event.request);
    if (response.ok) {
      const forCache = response.clone();
      const forParsing = response.clone();
      event.waitUntil(
        (async () => {
          await cache.put('/index.html', forCache);
          await refreshShell(cache, await forParsing.text());
        })(),
      );
    }
    return response;
  } catch {
    return (await cache.match('/index.html')) ?? (await cache.match('/')) ?? Response.error();
  }
}

async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.status === 200) await cache.put(request, response.clone());
  return response;
}

/** A 206 slice of a full cached response, as media elements expect. */
async function partialResponse(response, rangeHeader) {
  const blob = await response.blob();
  const size = blob.size;
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match || (match[1] === '' && match[2] === '')) {
    return new Response(blob, { status: 200, headers: response.headers });
  }
  let start;
  let end;
  if (match[1] === '') {
    start = Math.max(0, size - Number(match[2]));
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start >= size || start > end) {
    return new Response(null, { status: 416, statusText: 'Range Not Satisfiable', headers: { 'Content-Range': `bytes */${size}` } });
  }
  const slice = blob.slice(start, end + 1);
  return new Response(slice, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
      'Content-Length': String(slice.size),
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Accept-Ranges': 'bytes',
    },
  });
}

async function handleMedia(request) {
  const cache = await caches.open(MEDIA_CACHE);
  const url = request.url;
  let response = await cache.match(url);
  if (!response) {
    try {
      // Always fetch the whole file (no Range header): only a 200 can be cached.
      const network = await fetch(url, { credentials: 'same-origin' });
      if (network.status !== 200) return network;
      await cache.put(url, network.clone());
      response = network;
    } catch {
      return Response.error();
    }
  }
  const range = request.headers.get('range');
  return range ? partialResponse(response, range) : response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(event));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(SHELL_CACHE, request));
    return;
  }
  if (MEDIA.test(url.pathname)) {
    event.respondWith(handleMedia(request));
    return;
  }
  if (SHELL_URLS.includes(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) (await caches.open(SHELL_CACHE)).put(request, response.clone());
          return response;
        })
        .catch(async () => (await caches.match(request)) ?? Response.error()),
    );
  }
});
