export type HapticKind = 'tap' | 'success' | 'error';

const PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 10,
  success: [12, 40, 18],
  error: [40, 30, 40],
};

/** Short vibration on devices that support it (Android); a silent no-op elsewhere (iOS, desktop). */
export function haptic(kind: HapticKind, enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    // Some browsers throw when vibration is blocked by policy.
  }
}
