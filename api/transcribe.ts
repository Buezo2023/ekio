/**
 * POST /api/transcribe
 *
 * Turns a short pronunciation take into text with Vercel AI Gateway, so the
 * browser can score what the student actually said instead of asking them to
 * rate their own voice. The audio is forwarded once, never stored, and the
 * response contains only the transcript (the expected word stays client-side).
 *
 * Auth: uses `AI_GATEWAY_API_KEY` when set (local development), otherwise the
 * project's Vercel OIDC token from the request header. No key ships to the
 * browser.
 */

type HeaderValue = string | string[] | undefined;

interface ApiRequest {
  method?: string;
  body?: unknown;
  headers: Record<string, HeaderValue>;
  socket?: { remoteAddress?: string };
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

const GATEWAY_URL = 'https://ai-gateway.vercel.sh/v4/ai/transcription-model';
const MODEL = process.env.TRANSCRIBE_MODEL?.trim() || 'elevenlabs/scribe-v2';
/** ~2.1 MB of audio: a 12-second Opus take is a few dozen KB, so this is generous. */
const MAX_AUDIO_BASE64 = 2_800_000;
/** A classroom can share one public IP, so the burst is per-IP but generous. */
const MAX_REQUESTS_PER_MINUTE = 60;
const RATE_WINDOW_MS = 60_000;
const UPSTREAM_TIMEOUT_MS = 25_000;

const ALLOWED_MEDIA = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/flac',
  'audio/x-m4a',
]);

const buckets = new Map<string, { count: number; resetAt: number }>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readHeader(req: ApiRequest, name: string): string | null {
  const raw = req.headers[name] ?? req.headers[name.toLowerCase()];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** Vercel parses JSON bodies, but `vercel dev` and tests may hand us a string. */
function readBody(req: ApiRequest): Record<string, unknown> | null {
  const raw = req.body;
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      return isRecord(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return isRecord(raw) ? raw : null;
}

function gatewayToken(req: ApiRequest): string | null {
  const apiKey = process.env.AI_GATEWAY_API_KEY?.trim();
  if (apiKey) return apiKey;
  // On Vercel the token arrives per request; locally `vercel env pull` writes it.
  return readHeader(req, 'x-vercel-oidc-token') ?? process.env.VERCEL_OIDC_TOKEN?.trim() ?? null;
}

function normalizeMediaType(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const mediaType = value.split(';')[0]?.trim().toLowerCase();
  if (!mediaType || !ALLOWED_MEDIA.has(mediaType)) return null;
  if (mediaType === 'audio/x-m4a') return 'audio/mp4';
  if (mediaType === 'audio/x-wav') return 'audio/wav';
  if (mediaType === 'audio/mp3') return 'audio/mpeg';
  return mediaType;
}

/** Scribe tags non-speech events as `[laughs]`; they are not words the learner said. */
function cleanTranscript(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

function checkRateLimit(key: string): { ok: true; remaining: number } | { ok: false; retryAfter: number } {
  const now = Date.now();
  if (buckets.size > 2_000) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(bucketKey);
    }
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { ok: true, remaining: MAX_REQUESTS_PER_MINUTE - 1 };
  }
  if (bucket.count >= MAX_REQUESTS_PER_MINUTE) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1_000)) };
  }
  bucket.count += 1;
  return { ok: true, remaining: MAX_REQUESTS_PER_MINUTE - bucket.count };
}

function clientKey(req: ApiRequest): string {
  const forwarded = readHeader(req, 'x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown';
  return req.socket?.remoteAddress ?? 'unknown';
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }

  const limit = checkRateLimit(clientKey(req));
  res.setHeader('X-RateLimit-Limit', String(MAX_REQUESTS_PER_MINUTE));
  res.setHeader('X-RateLimit-Remaining', String(limit.ok ? limit.remaining : 0));
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    res.status(429).json({
      error: 'rate_limited',
      message: 'Demasiadas grabaciones seguidas. Espera un momento y vuelve a intentar.',
    });
    return;
  }

  const body = readBody(req);
  const audio = typeof body?.audio === 'string' ? body.audio : '';
  const mediaType = normalizeMediaType(body?.mediaType);
  if (!audio || audio.length > MAX_AUDIO_BASE64 || !mediaType || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) {
    res.status(400).json({
      error: 'invalid_audio',
      message: 'El audio no llegó en un formato válido. Graba otra toma.',
    });
    return;
  }

  const token = gatewayToken(req);
  if (!token) {
    res.status(503).json({
      error: 'gateway_auth',
      message: 'El análisis de voz no está configurado en este entorno.',
    });
    return;
  }

  let upstream: Response;
  try {
    upstream = await fetch(GATEWAY_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'ai-gateway-protocol-version': '0.0.1',
        'ai-transcription-model-specification-version': '4',
        'ai-model-id': MODEL,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ audio, mediaType }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    res.status(504).json({
      error: 'gateway_timeout',
      message: 'El análisis tardó demasiado. Revisa tu conexión y graba otra toma.',
    });
    return;
  }

  const rawPayload = await upstream.text();
  let payload: unknown = null;
  try {
    payload = JSON.parse(rawPayload);
  } catch {
    // A gateway/proxy error page: handled by the status branch below.
  }

  if (!upstream.ok) {
    const status = upstream.status;
    if (status === 401 || status === 403) {
      res.status(503).json({
        error: 'gateway_auth',
        message: 'El análisis de voz no está disponible en este momento.',
      });
      return;
    }
    if (status === 429) {
      res.status(429).json({
        error: 'rate_limited',
        message: 'El analizador está ocupado. Espera unos segundos y vuelve a intentar.',
      });
      return;
    }
    if (status === 400 || status === 413 || status === 415 || status === 422) {
      res.status(422).json({
        error: 'bad_audio',
        message: 'No pudimos leer esa grabación. Graba otra toma más corta.',
      });
      return;
    }
    res.status(502).json({
      error: 'gateway_error',
      message: 'No pudimos analizar tu voz. Intenta de nuevo en un momento.',
    });
    return;
  }

  const result = isRecord(payload) ? payload : {};
  res.status(200).json({
    text: cleanTranscript(result.text),
    language: typeof result.language === 'string' ? result.language : null,
    duration: typeof result.durationInSeconds === 'number' ? result.durationInSeconds : null,
    model: MODEL,
  });
}
