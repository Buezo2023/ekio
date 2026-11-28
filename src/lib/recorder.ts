import { useCallback, useEffect, useRef, useState } from 'react';
import type { Accent } from '../types';
import { speechSimilarity } from './pronunciation';

export type RecorderStatus = 'idle' | 'requesting' | 'recording' | 'ready' | 'error';
/** `nomatch`: recognition ended without understanding anything (silence, noise). */
export type AsrStatus = 'idle' | 'unavailable' | 'listening' | 'done' | 'nomatch' | 'error';

interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type RecognitionCtor = new () => RecognitionLike;

interface SpeechWindow {
  SpeechRecognition?: RecognitionCtor;
  webkitSpeechRecognition?: RecognitionCtor;
}

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

/** True when the browser offers speech recognition (Chrome, Edge, Safari; not Firefox). */
export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const speechWindow = window as unknown as SpeechWindow;
  return Boolean(speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition);
}

const canRecord = () => typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

export function useRecorder(accent: Accent) {
  const [status, setStatusState] = useState<RecorderStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [duration, setDuration] = useState(0);
  const [level, setLevel] = useState(0);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [asrStatus, setAsrStatus] = useState<AsrStatus>('idle');

  const statusRef = useRef<RecorderStatus>('idle');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const urlRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recognitionRef = useRef<RecognitionLike | null>(null);
  const durationRef = useRef(0);
  /**
   * Bumped by every start, reset and unmount. Callbacks of an older capture
   * (onstop, recognition results, a late getUserMedia) compare their token and
   * do nothing, so a discarded take can never leak into the next one.
   */
  const tokenRef = useRef(0);
  const disposedRef = useRef(false);

  const setStatus = useCallback((next: RecorderStatus) => {
    statusRef.current = next;
    setStatusState(next);
  }, []);

  /** Turns the microphone and the meters off. */
  const releaseCapture = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    setLevel(0);
  }, []);

  /** Stops everything without producing a take. */
  const discardCapture = useCallback(() => {
    tokenRef.current += 1;
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Already stopped.
      }
    }
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      try {
        if (recognition.abort) recognition.abort();
        else recognition.stop();
      } catch {
        // Already stopped.
      }
    }
    releaseCapture();
  }, [releaseCapture]);

  const revoke = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, []);

  const reset = useCallback(() => {
    discardCapture();
    revoke();
    setUrl(null);
    setBlob(null);
    setStatus('idle');
    setError(null);
    setDuration(0);
    setTranscript(null);
    setScore(null);
    setAsrStatus('idle');
    durationRef.current = 0;
  }, [discardCapture, revoke, setStatus]);

  const startRecognition = useCallback(
    (target: string, token: number) => {
      const speechWindow = window as unknown as SpeechWindow;
      const Ctor = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
      if (!Ctor) {
        setAsrStatus('unavailable');
        return;
      }
      try {
        const recognition = new Ctor();
        recognition.lang = accent;
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        recognition.onresult = (event) => {
          if (tokenRef.current !== token) return;
          const text = event.results?.[0]?.[0]?.transcript ?? '';
          if (!text) return;
          setTranscript(text);
          setScore(Math.round(speechSimilarity(text, target) * 100));
          setAsrStatus('done');
        };
        recognition.onerror = (event) => {
          if (tokenRef.current !== token) return;
          setAsrStatus(event?.error === 'no-speech' || event?.error === 'aborted' ? 'nomatch' : 'error');
        };
        recognition.onend = () => {
          if (tokenRef.current !== token) return;
          setAsrStatus((current) => (current === 'listening' ? 'nomatch' : current));
        };
        recognitionRef.current = recognition;
        setAsrStatus('listening');
        recognition.start();
      } catch {
        setAsrStatus('error');
      }
    },
    [accent],
  );

  const start = useCallback(
    async (target = '') => {
      // One capture at a time: a second tap while the permission prompt is open does nothing.
      if (statusRef.current === 'requesting' || statusRef.current === 'recording') return;
      reset();
      const token = tokenRef.current;
      if (!canRecord()) {
        setStatus('error');
        setError('Tu navegador no permite grabar audio. Prueba en Chrome, Edge o Safari actualizados.');
        return;
      }
      setStatus('requesting');
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true },
        });
      } catch (err) {
        if (tokenRef.current !== token) return;
        const name = err instanceof DOMException ? err.name : '';
        setStatus('error');
        setError(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'No diste permiso al micrófono. Actívalo en los ajustes del navegador y vuelve a intentar.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'No encontramos un micrófono. Conecta uno y vuelve a intentar.'
              : 'No pudimos acceder al micrófono. Revisa que ninguna otra app lo esté usando.',
        );
        return;
      }
      // Unmounted, reset or stopped while the permission dialog was open.
      if (disposedRef.current || tokenRef.current !== token) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;

      let mimeType: string | undefined;
      try {
        mimeType = MIME_CANDIDATES.find((candidate) => MediaRecorder.isTypeSupported?.(candidate));
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        const chunks: Blob[] = [];
        recorderRef.current = recorder;
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        };
        recorder.onstop = () => {
          if (tokenRef.current !== token || disposedRef.current) return;
          const take = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
          if (!take.size) {
            setStatus('error');
            setError('La grabación quedó vacía. Revisa el micrófono y vuelve a intentar.');
            return;
          }
          const nextUrl = URL.createObjectURL(take);
          urlRef.current = nextUrl;
          setBlob(take);
          setUrl(nextUrl);
          setDuration(durationRef.current);
          setStatus('ready');
        };
        recorder.start(120);
      } catch {
        releaseCapture();
        setStatus('error');
        setError('Tu navegador no permite grabar audio. Prueba en Chrome, Edge o Safari actualizados.');
        return;
      }

      // Live level meter (optional: some browsers refuse a second audio graph).
      try {
        const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) {
          const audioCtx = new AudioCtor();
          audioCtxRef.current = audioCtx;
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.8;
          audioCtx.createMediaStreamSource(stream).connect(analyser);
          const data = new Uint8Array(analyser.fftSize);
          const tick = () => {
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i += 1) {
              const value = (data[i] - 128) / 128;
              sum += value * value;
            }
            setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4.2));
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // The take still records without the meter.
      }

      durationRef.current = 0;
      timerRef.current = window.setInterval(() => {
        durationRef.current += 0.1;
        setDuration(durationRef.current);
      }, 100);

      setStatus('recording');
      if (target) startRecognition(target, token);
    },
    [releaseCapture, reset, setStatus, startRecognition],
  );

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== 'inactive') {
      // `onstop` flips the status to 'ready' once the blob and URL exist.
      recorder.stop();
    } else if (statusRef.current === 'requesting') {
      // Permission still pending: cancel; the late stream is released on arrival.
      tokenRef.current += 1;
      setStatus('idle');
    }
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      try {
        // stop() (not abort) so the final result of this take still arrives.
        recognition.stop();
      } catch {
        // Recognition may already be stopped.
      }
    }
    releaseCapture();
  }, [releaseCapture, setStatus]);

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      discardCapture();
      revoke();
    };
  }, [discardCapture, revoke]);

  return {
    status,
    error,
    url,
    blob,
    duration,
    level,
    transcript,
    score,
    asrStatus,
    start,
    stop,
    reset,
  };
}
