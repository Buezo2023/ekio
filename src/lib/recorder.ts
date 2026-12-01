import { useCallback, useEffect, useRef, useState } from 'react';
import type { Accent } from '../types';
import { cleanTranscript, speechSimilarity } from './pronunciation';

export type RecorderStatus = 'idle' | 'requesting' | 'recording' | 'ready' | 'error';
/**
 * Server-side analysis of the take. `checking` means the audio is on its way to
 * the transcriber; `done` carries a transcript and a score; `nomatch` means the
 * service heard no speech; `error` is a transport/service failure.
 */
export type AsrStatus = 'idle' | 'checking' | 'done' | 'nomatch' | 'error';

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
/** Scoring takes are short: long enough for a phrase, short enough to upload fast. */
const SCORING_MAX_SECONDS = 12;
const MAX_UPLOAD_BYTES = 2_000_000;
const ANALYZE_TIMEOUT_MS = 30_000;

const canRecord = () => typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

async function readPayload(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await response.json();
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function useRecorder(_accent: Accent) {
  const [status, setStatusState] = useState<RecorderStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [duration, setDuration] = useState(0);
  const [level, setLevel] = useState(0);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [asrStatus, setAsrStatus] = useState<AsrStatus>('idle');
  const [asrError, setAsrError] = useState<string | null>(null);

  const statusRef = useRef<RecorderStatus>('idle');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const urlRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const durationRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const stopRef = useRef<() => void>(() => undefined);
  /**
   * Bumped by every start, reset and unmount. Callbacks of an older capture
   * (onstop, a late getUserMedia, an in-flight transcription) compare their
   * token and do nothing, so a discarded take can never leak into the next one.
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
    releaseCapture();
  }, [releaseCapture]);

  const revoke = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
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
    setAsrError(null);
    durationRef.current = 0;
  }, [discardCapture, revoke, setStatus]);

  const analyzeTake = useCallback(
    async (take: Blob, target: string, token: number) => {
      setAsrStatus('checking');
      setAsrError(null);
      if (take.size > MAX_UPLOAD_BYTES) {
        setAsrStatus('error');
        setAsrError('La grabación es demasiado larga para analizarla. Graba una toma más corta.');
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      let timedOut = false;
      const timer = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, ANALYZE_TIMEOUT_MS);

      try {
        const audio = await blobToBase64(take);
        if (tokenRef.current !== token) return;
        const response = await fetch('/api/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audio, mediaType: take.type || 'audio/webm' }),
          signal: controller.signal,
        });
        const payload = await readPayload(response);
        if (tokenRef.current !== token) return;
        if (!response.ok) {
          const message = typeof payload?.message === 'string' ? payload.message : '';
          setAsrStatus('error');
          setAsrError(message || 'No pudimos analizar tu voz. Revisa tu conexión e intenta de nuevo.');
          return;
        }
        const text = cleanTranscript(typeof payload?.text === 'string' ? payload.text : '');
        if (!text) {
          setAsrStatus('nomatch');
          return;
        }
        setTranscript(text);
        setScore(Math.round(speechSimilarity(text, target) * 100));
        setAsrStatus('done');
      } catch {
        if (tokenRef.current !== token) return;
        setAsrStatus('error');
        setAsrError(
          timedOut
            ? 'El análisis tardó demasiado. Revisa tu conexión y graba otra toma.'
            : 'No pudimos enviar tu grabación para analizarla. Revisa tu conexión e intenta de nuevo.',
        );
      } finally {
        window.clearTimeout(timer);
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [],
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
          if (target) void analyzeTake(take, target, token);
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
        // A scoring take stops itself: 12 seconds is plenty for a word or phrase.
        if (target && durationRef.current >= SCORING_MAX_SECONDS) stopRef.current();
      }, 100);

      setStatus('recording');
    },
    [analyzeTake, releaseCapture, reset, setStatus],
  );

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== 'inactive') {
      // `onstop` flips the status to 'ready' and starts the analysis.
      recorder.stop();
    } else if (statusRef.current === 'requesting') {
      // Permission still pending: cancel; the late stream is released on arrival.
      tokenRef.current += 1;
      setStatus('idle');
    }
    releaseCapture();
  }, [releaseCapture, setStatus]);

  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      abortRef.current?.abort();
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
    asrError,
    start,
    stop,
    reset,
  };
}
