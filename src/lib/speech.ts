import { useCallback, useEffect, useRef, useState } from 'react';
import type { Accent } from '../types';
import { audioSrc } from './audio-files';

/**
 * Voice engine.
 *
 * 1. First choice: the pre-rendered neural voice clips shipped with the app
 *    (`/audio/...`), played through an <audio> element so speed changes keep the
 *    natural pitch of the voice.
 * 2. Fallback: the Web Speech API, used for text that is not part of the
 *    curriculum (for example anything typed in the voice lab) and whenever a
 *    recording is missing or cannot be played.
 */

export type AudioSource = 'recording' | 'synthesis' | null;

export interface SpeakOptions {
  rate?: number;
  slow?: boolean;
  onEnd?: () => void;
  /** Play this accent instead of the learner's (e.g. the British "compare" button). */
  accent?: Accent;
  /** A pre-rendered clip to use in place of the curriculum recording. */
  recordingSrc?: string;
}

let voiceCache: SpeechSynthesisVoice[] = [];

/** Voices that sound closest to a real person, best first. */
const NATURAL_VOICES: Record<Accent, string[]> = {
  'en-US': [
    'Andrew',
    'Ava',
    'Emma',
    'Brian',
    'Samantha',
    'Google US English',
    'Aria',
    'Jenny',
    'Michelle',
    'Microsoft Andrew',
    'Microsoft Ava',
    'Microsoft Emma',
    'Microsoft Brian',
    'Microsoft Aria',
    'Microsoft Jenny',
    'Alex',
  ],
  'en-GB': [
    'Sonia',
    'Ryan',
    'Libby',
    'Thomas',
    'Daniel',
    'Kate',
    'Serena',
    'Google UK English',
    'Microsoft Sonia',
    'Microsoft Ryan',
    'Microsoft Libby',
    'Arthur',
  ],
};

/** Robotic novelty voices that should never be used for learning. */
const NOVELTY = [
  'bad news', 'good news', 'bahh', 'bells', 'boing', 'bubbles', 'cellos', 'jester',
  'organ', 'superstar', 'trinoids', 'wobble', 'zarvox', 'whisper',
];

/** Failed sources with a timestamp: retried after a cooldown instead of forever. */
const missingRecordings = new Map<string, number>();
const MISSING_COOLDOWN_MS = 60_000;

function isMissingRecording(src: string): boolean {
  const failedAt = missingRecordings.get(src);
  if (failedAt === undefined) return false;
  if (Date.now() - failedAt > MISSING_COOLDOWN_MS) {
    missingRecordings.delete(src);
    return false;
  }
  return true;
}

function pickVoice(voices: SpeechSynthesisVoice[], accent: Accent): SpeechSynthesisVoice | undefined {
  const lang = voices.filter((voice) => voice.lang.replace('_', '-').toLowerCase().startsWith(accent.toLowerCase()));
  const pool = lang.length ? lang : voices.filter((voice) => voice.lang.toLowerCase().startsWith('en'));
  const usable = pool.filter((voice) => !NOVELTY.some((name) => voice.name.toLowerCase().includes(name)));
  const candidates = usable.length ? usable : pool;
  for (const name of NATURAL_VOICES[accent]) {
    const match = candidates.find((voice) => voice.name.toLowerCase().includes(name.toLowerCase()));
    if (match) return match;
  }
  return candidates.find((voice) => voice.localService) ?? candidates[0];
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function useSpeech(accent: Accent, rate: number) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(voiceCache);
  const [speaking, setSpeaking] = useState(false);
  const [source, setSource] = useState<AudioSource>(null);
  const [supported] = useState(() => typeof window !== 'undefined');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => {
      const next = window.speechSynthesis.getVoices();
      if (next.length) {
        voiceCache = next;
        setVoices(next);
      }
    };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    const timer = window.setTimeout(load, 900);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load);
      window.clearTimeout(timer);
    };
  }, []);

  const stopPlayback = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audioRef.current = null;
      audio.pause();
    }
    if (utteranceRef.current) {
      utteranceRef.current = null;
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => stopPlayback, [stopPlayback]);

  const cancel = useCallback(() => {
    stopPlayback();
    setSpeaking(false);
  }, [stopPlayback]);

  const speakWithSynthesis = useCallback(
    (text: string, options?: SpeakOptions) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setSpeaking(false);
        options?.onEnd?.();
        return;
      }
      const voiceAccent = options?.accent ?? accent;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voiceAccent;
      utterance.rate = clamp(options?.rate ?? (options?.slow ? Math.max(0.55, rate * 0.75) : rate), 0.5, 1.2);
      utterance.pitch = 1;
      const voice = pickVoice(voices.length ? voices : voiceCache, voiceAccent);
      if (voice) utterance.voice = voice;
      utteranceRef.current = utterance;
      utterance.onstart = () => {
        if (utteranceRef.current === utterance) setSpeaking(true);
      };
      const finish = () => {
        if (utteranceRef.current !== utterance) return;
        utteranceRef.current = null;
        setSpeaking(false);
        options?.onEnd?.();
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      setSource('synthesis');
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    },
    [accent, rate, voices],
  );

  const speak = useCallback(
    (text: string, options?: SpeakOptions) => {
      const clean = text.trim();
      cancel();
      if (!clean) {
        options?.onEnd?.();
        return;
      }

      const src = options?.recordingSrc ?? audioSrc(clean, options?.accent ?? accent);
      if (!src || typeof window === 'undefined' || isMissingRecording(src)) {
        setSource('synthesis');
        speakWithSynthesis(clean, options);
        return;
      }

      const audio = new Audio(src);
      // Slow playback keeps the natural pitch; same factor as the TTS fallback.
      audio.playbackRate = clamp((options?.rate ?? rate) * (options?.slow ? 0.75 : 1), 0.5, 1.2);
      audio.preload = 'auto';
      audioRef.current = audio;
      setSource('recording');
      setSpeaking(true);

      const finish = (handled: () => void) => {
        if (audioRef.current !== audio) return;
        audioRef.current = null;
        handled();
      };

      audio.onended = () =>
        finish(() => {
          setSpeaking(false);
          options?.onEnd?.();
        });
      const fallback = () =>
        finish(() => {
          missingRecordings.set(src, Date.now());
          setSpeaking(false);
          speakWithSynthesis(clean, options);
        });
      audio.onerror = fallback;

      void audio.play()?.catch((error: DOMException) => {
        if (error?.name === 'NotSupportedError') {
          fallback();
          return;
        }
        // Autoplay and interrupted playback shouldn't mark a clip as missing.
        finish(() => {
          setSpeaking(false);
          options?.onEnd?.();
        });
      });
    },
    [accent, cancel, rate, speakWithSynthesis],
  );

  return { speak, cancel, speaking, supported, voices, source };
}
