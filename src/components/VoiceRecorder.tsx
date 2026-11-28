import { useEffect, useRef, useState } from 'react';
import { Mic, Play, RotateCcw, Square } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useRecorder } from '../lib/recorder';

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/**
 * Long-form recorder for the Voice Lab: diagnostic, unit challenges,
 * checkpoint and final project. No speech recognition — this is evidence,
 * not a quiz. Changing `resetKey` clears the take (e.g. after a submission).
 */
export function VoiceRecorder({
  maxSeconds = 180,
  hint,
  onChange,
  resetKey,
}: {
  maxSeconds?: number;
  hint?: string;
  onChange: (recording: { blob: Blob; duration: number; url: string } | null) => void;
  resetKey?: number | string;
}) {
  const { state, cue } = useApp();
  const recorder = useRecorder(state.profile.accent);
  const [playing, setPlaying] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastResetKey = useRef(resetKey);
  const { reset } = recorder;

  useEffect(() => {
    if (recorder.status === 'ready' && recorder.blob && recorder.url) {
      onChange({ blob: recorder.blob, duration: recorder.duration, url: recorder.url });
    } else if (recorder.status === 'idle' || recorder.status === 'error') {
      onChange(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.status, recorder.blob, recorder.url]);

  useEffect(() => {
    if (lastResetKey.current === resetKey) return;
    lastResetKey.current = resetKey;
    reset();
  }, [resetKey, reset]);

  useEffect(() => {
    if (recorder.status === 'recording' && recorder.duration >= maxSeconds) recorder.stop();
  }, [recorder, maxSeconds]);

  useEffect(() => {
    if (!recorder.url) {
      audioRef.current = null;
      return;
    }
    const audio = new Audio(recorder.url);
    audio.onended = () => setPlaying(false);
    audio.onpause = () => setPlaying(false);
    audioRef.current = audio;
    return () => {
      audio.pause();
      audioRef.current = null;
    };
  }, [recorder.url]);

  const record = async () => {
    setConfirmDiscard(false);
    cue('record');
    await recorder.start('');
  };

  const toggle = () => {
    if (recorder.status === 'recording') {
      recorder.stop();
      return;
    }
    // Recording again would discard the current take: ask first.
    if (recorder.status === 'ready') {
      setConfirmDiscard(true);
      return;
    }
    void record();
  };

  const togglePlayback = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    audio
      .play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false));
  };

  const recording = recorder.status === 'recording';
  const requesting = recorder.status === 'requesting';

  return (
    <div className={`recorder recorder--long ${recording ? 'is-recording' : ''} ${recorder.status === 'ready' ? 'is-ready' : ''} ${recorder.status === 'error' ? 'is-error' : ''}`}>
      <div className="recorder__visual">
        <div className="recorder__bars" aria-hidden="true">
          {Array.from({ length: 28 }).map((_, index) => {
            const wave = Math.sin((index / 28) * Math.PI);
            const height = recording ? 8 + recorder.level * 62 * wave + 4 : 8;
            return <span key={index} style={{ height: `${Math.max(8, height)}px` }} />;
          })}
        </div>
        <button
          className="recorder__mic"
          onClick={toggle}
          disabled={requesting}
          aria-label={recording ? 'Detener grabación' : recorder.status === 'ready' ? 'Grabar otra toma' : 'Grabar voz'}
        >
          {recording ? <Square size={24} /> : <Mic size={26} />}
        </button>
        <div className="recorder__time" aria-live="off">
          {formatTime(recorder.duration)} <small>/ {formatTime(maxSeconds)}</small>
        </div>
      </div>
      <div className="recorder__status" role="status">
        {recorder.status === 'idle' && (hint ?? 'Busca un lugar tranquilo, respira una vez y presiona grabar.')}
        {requesting && 'Pidiendo permiso al micrófono…'}
        {recording && 'Grabando. Habla despacio primero y luego con naturalidad.'}
        {recorder.status === 'ready' && 'Grabación lista. Escúchate antes de guardarla como entrega.'}
        {recorder.status === 'error' && (recorder.error ?? 'No pudimos grabar.')}
      </div>
      {confirmDiscard && (
        <div className="recorder__confirm" role="alertdialog" aria-label="Descartar la toma">
          <span>¿Descartar esta toma y grabar otra?</span>
          <button className="text-link" onClick={() => setConfirmDiscard(false)}>No, conservarla</button>
          <button className="text-link text-link--danger" onClick={() => void record()}>Sí, grabar otra</button>
        </div>
      )}
      {recorder.url && !confirmDiscard && (
        <div className="recorder__playback">
          <button className="play-btn" onClick={togglePlayback} aria-label={playing ? 'Pausar tu grabación' : 'Reproducir tu grabación'}>
            {playing ? <Square size={15} /> : <Play size={15} />}
          </button>
          <span>Tu grabación · {formatTime(recorder.duration)}</span>
          <button className="text-link" onClick={() => setConfirmDiscard(true)}>
            <RotateCcw size={13} aria-hidden="true" /> Otra toma
          </button>
        </div>
      )}
    </div>
  );
}
