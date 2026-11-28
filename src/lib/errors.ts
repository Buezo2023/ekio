/**
 * Local error log: the last few uncaught errors are kept in localStorage so a
 * learner can copy them for support. Nothing is sent anywhere.
 */

const KEY = 'wca_phonics_errors';
const LIMIT = 15;

export interface ErrorRecord {
  at: number;
  source: string;
  message: string;
  stack?: string;
}

const describe = (error: unknown): { message: string; stack?: string } => {
  if (error instanceof Error) return { message: error.message || error.name, stack: error.stack?.slice(0, 2000) };
  if (typeof error === 'string') return { message: error };
  try {
    return { message: JSON.stringify(error).slice(0, 500) };
  } catch {
    return { message: String(error) };
  }
};

export function readErrors(): ErrorRecord[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed.filter((item) => item && typeof item.message === 'string') as ErrorRecord[]) : [];
  } catch {
    return [];
  }
}

export function recordError(error: unknown, source: string): void {
  try {
    const entry: ErrorRecord = { at: Date.now(), source, ...describe(error) };
    window.localStorage.setItem(KEY, JSON.stringify([...readErrors(), entry].slice(-LIMIT)));
  } catch {
    // Storage full or disabled: nothing else to do.
  }
}

export function installErrorCapture(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('error', (event) => recordError(event.error ?? event.message, 'window'));
  window.addEventListener('unhandledrejection', (event) => recordError(event.reason, 'promise'));
}

/** Plain-text report for the support message. */
export function errorReport(extra?: unknown): string {
  const lines = [
    `ekio · ${new Date().toISOString()}`,
    `Navegador: ${typeof navigator === 'undefined' ? '—' : navigator.userAgent}`,
  ];
  if (extra !== undefined) {
    const current = describe(extra);
    lines.push(`Error actual: ${current.message}`, current.stack ?? '');
  }
  for (const item of readErrors().slice(-5)) {
    lines.push(`[${new Date(item.at).toISOString()}] ${item.source}: ${item.message}`);
  }
  return lines.filter(Boolean).join('\n');
}
