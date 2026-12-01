import type { Accent } from '../types';
import { RECORDED_FILES } from '../data/audio-manifest';

/**
 * Audio files for the curriculum are pre-rendered with neural (human-like)
 * voices and live in `public/audio/<accent>/<file>.mp3`. The mapping from text
 * to file is generated together with the audio, so the app can resolve any word
 * or sentence of the curriculum exactly and fall back to the Web Speech API for
 * anything else (for example text typed by the student in the voice lab).
 */

export { audioSlug } from './audio-slug';

export const AUDIO_ACCENT_DIR: Record<Accent, string> = {
  'en-US': 'us',
  'en-GB': 'gb',
};

/** Exact file name (no extension) for a spoken text, or null. */
export function audioFile(text: string): string | null {
  return RECORDED_FILES[text.trim().toLowerCase()] ?? null;
}

export function audioSrc(text: string, accent: Accent): string | null {
  const file = audioFile(text);
  return file ? `/audio/${AUDIO_ACCENT_DIR[accent]}/${file}.mp3` : null;
}

/** True when a pre-rendered course clip exists for this exact text. */
export function hasRecordingFor(text: string): boolean {
  return audioFile(text) !== null;
}
