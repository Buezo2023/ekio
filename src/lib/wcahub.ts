import { supabase } from './supabase';

const apiOrigin = (import.meta.env.VITE_WCAHUB_API_URL as string | undefined)?.replace(/\/+$/, '') || 'https://wcahub.vercel.app';

export async function wcaHubRequest<T>(
  action: string,
  body?: Record<string, unknown>,
  method: 'GET' | 'POST' = 'POST',
): Promise<T> {
  if (!supabase) throw new Error('No hay conexión de cuenta disponible.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Inicia sesión para continuar.');
  const url = `${apiOrigin}/api/ekio${method === 'GET' ? `?action=${encodeURIComponent(action)}` : ''}`;
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify({ action, ...body }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) throw new Error(payload?.error || payload?.message || 'No se pudo conectar con WCAHub.');
  return payload.data as T;
}

export function redeemEkioCode(code: string) {
  return wcaHubRequest<{ access: boolean }>('redeem', { code });
}

export function loadEkioProgress() {
  return wcaHubRequest<{ access: unknown; progress: { state_snapshot: unknown } | null }>('me', undefined, 'GET');
}

export function syncEkioState(snapshot: unknown) {
  return wcaHubRequest<{ synced_at: string }>('sync', { snapshot });
}
