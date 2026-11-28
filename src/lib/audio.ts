type Cue = 'correct' | 'wrong' | 'complete' | 'click' | 'record';

let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!context) context = new Ctor();
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
    return context;
  } catch {
    // Audio blocked (policy, too many contexts): cues are optional.
    return null;
  }
}

function note(ctx: AudioContext, frequency: number, start: number, duration: number, type: OscillatorType, gainValue: number) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, ctx.currentTime + start);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(gainValue, ctx.currentTime + start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(ctx.currentTime + start);
  oscillator.stop(ctx.currentTime + start + duration + 0.02);
}

export function playCue(kind: Cue, enabled = true) {
  if (!enabled) return;
  const ctx = getContext();
  if (!ctx) return;
  if (kind === 'click') {
    note(ctx, 420, 0, 0.05, 'sine', 0.035);
    return;
  }
  if (kind === 'record') {
    note(ctx, 660, 0, 0.08, 'sine', 0.05);
    note(ctx, 880, 0.09, 0.08, 'sine', 0.04);
    return;
  }
  if (kind === 'correct') {
    note(ctx, 660, 0, 0.12, 'sine', 0.07);
    note(ctx, 990, 0.1, 0.18, 'sine', 0.06);
    return;
  }
  if (kind === 'wrong') {
    note(ctx, 220, 0, 0.16, 'triangle', 0.06);
    note(ctx, 160, 0.1, 0.22, 'triangle', 0.05);
    return;
  }
  // complete
  [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
    note(ctx, frequency, index * 0.09, 0.24, 'sine', 0.055);
  });
}
