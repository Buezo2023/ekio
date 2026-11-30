import { supabase } from './supabase';

const configuredOrigin = (import.meta.env.VITE_WCAHUB_API_URL as string | undefined)?.replace(/\/+$/, '');
// Avoid the legacy alias redirect: browsers can strip Authorization across origins.
const apiOrigin = !configuredOrigin || configuredOrigin === 'https://wcahub.vercel.app'
  ? 'https://hub.wcahn.com'
  : configuredOrigin;

export async function wcaHubRequest<T>(
  action: string,
  body?: Record<string, unknown>,
  method: 'GET' | 'POST' = 'POST',
  expectedAccountId?: string,
): Promise<T> {
  if (!supabase) throw new Error('No hay conexión de cuenta disponible.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Inicia sesión para continuar.');
  if (expectedAccountId && session.user.id !== expectedAccountId) throw new Error('La cuenta de WCAHub cambió. Vuelve a verificar tu acceso.');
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

export function redeemEkioCode(code: string, accountId: string) {
  return wcaHubRequest<{ access: boolean }>('redeem', { code }, 'POST', accountId);
}

export function loadEkioProgress(accountId: string) {
  return wcaHubRequest<{ access: { source: 'code' | 'enrollment' }; progress: { state_snapshot: unknown } | null }>('me', undefined, 'GET', accountId);
}

export function syncEkioState(snapshot: unknown, accountId: string) {
  return wcaHubRequest<{ synced_at: string }>('sync', { snapshot }, 'POST', accountId);
}
