import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowRight,
  AudioLines,
  Check,
  Headphones,
  Info,
  Layers3,
  Mic,
  Play,
  Repeat,
  RotateCcw,
  Square,
  Volume2,
  Waves,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { POSTER_SOUNDS, SOUND_META, UNIT_BY_ID, UNITS } from '../data/curriculum';
import { useRecorder } from '../lib/recorder';
import { pronunciationHint } from '../lib/pronunciation';
import { masteryColor, masteryLabel } from '../lib/progress';
import { spokenWord } from '../lib/engine';
import { uniqueBy } from '../lib/utils';
import { Badge, Button, Card, Modal, Segmented } from '../components/ui';
import { IPAChart, MouthDiagram } from '../components/visuals';
import { PageHeader } from '../components/shell';

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function LabScreen({
  initialText,
  initialSound,
  onBack,
}: {
  initialText?: string;
  initialSound?: string;
  onBack: () => void;
}) {
  const { state, speak, stopSpeech, cue, markChallenge, toast, hasRecording } = useApp();
  const [sound, setSound] = useState(initialSound && SOUND_META.some((meta) => meta.sound === initialSound) ? initialSound : '/ɪ/');
  const [text, setText] = useState(initialText ?? '');
  const [speed, setSpeed] = useState<'normal' | 'slow'>('normal');
  const [chartOpen, setChartOpen] = useState(false);
  const [playingRecording, setPlayingRecording] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const soundTimer = useRef<number | null>(null);
  const recorder = useRecorder(state.profile.accent);
  const playbackRate = state.settings.speed * (speed === 'slow' ? 0.75 : 1);

  useEffect(() => () => {
    if (soundTimer.current !== null) window.clearTimeout(soundTimer.current);
  }, []);

  const meta = SOUND_META.find((item) => item.sound === sound) ?? SOUND_META[0];
  const unit = UNIT_BY_ID[meta.unitId] ?? UNITS.find((candidate) => candidate.phoneme === sound) ?? UNITS[1];
  const score = state.mastery[sound]?.score ?? 18;
  const words = useMemo(
    () => uniqueBy([...unit.keywords, ...unit.practice], (word) => word.word).slice(0, 6),
    [unit],
  );
  const target = text.trim() || meta.guideWord;
  const challengeDone = Boolean(state.challenges[unit.id]);
  const comparisonAccent = state.profile.accent === 'en-GB' ? 'en-US' : 'en-GB';

  useEffect(() => {
    if (initialText) setText(initialText);
  }, [initialText]);

  useEffect(() => {
    if (!initialSound || !SOUND_META.some((item) => item.sound === initialSound)) return;
    setSound(initialSound);
    if (!initialText) setText('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSound]);

  useEffect(() => {
    if (!recorder.url) {
      audioRef.current = null;
      return;
    }
    const audio = new Audio(recorder.url);
    audio.onended = () => setPlayingRecording(false);
    audio.onpause = () => setPlayingRecording(false);
    audioRef.current = audio;
    return () => {
      audio.pause();
      audioRef.current = null;
    };
  }, [recorder.url]);

  useEffect(() => {
    // Prime the ear as soon as the booth opens: play the model once.
    const timer = window.setTimeout(() => speak(target), 500);
    return () => {
      window.clearTimeout(timer);
      stopSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectSound = (next: string) => {
    const nextMeta = SOUND_META.find((item) => item.sound === next);
    if (!nextMeta) return;
    const previousGuide = meta.guideWord;
    setSound(next);
    recorder.reset();
    if (!text.trim() || text.trim().toLowerCase() === previousGuide.toLowerCase()) {
      setText('');
    }
    if (soundTimer.current !== null) window.clearTimeout(soundTimer.current);
    soundTimer.current = window.setTimeout(() => speak(nextMeta.guideWord, { slow: speed === 'slow' }), 120);
  };

  const model = () => {
    cue('click');
    speak(target, { slow: speed === 'slow' });
  };

  const toggleRecording = async () => {
    if (recorder.status === 'recording') {
      recorder.stop();
      return;
    }
    if (recorder.status === 'requesting') return;
    stopSpeech();
    cue('record');
    await recorder.start(target);
  };

  const togglePlayback = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playingRecording) {
      audio.pause();
      setPlayingRecording(false);
      return;
    }
    audio
      .play()
      .then(() => setPlayingRecording(true))
      .catch(() => setPlayingRecording(false));
  };

  const compareAccent = () => {
    cue('click');
    speak(target, { slow: speed === 'slow', accent: comparisonAccent });
  };

  const resetTake = () => {
    recorder.reset();
    setPlayingRecording(false);
  };

  /** Play the model voice and then the student's own take, back to back. */
  const compareWithModel = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    setPlayingRecording(false);
    speak(target, {
      slow: speed === 'slow',
      onEnd: () => {
        if (audioRef.current !== audio) return;
        audio.currentTime = 0;
        void audio
          .play()
          .then(() => setPlayingRecording(true))
          .catch(() => setPlayingRecording(false));
      },
    });
  };

  const recorded = hasRecording(target);
  const speakHint = recorder.transcript ? pronunciationHint(recorder.transcript, target) : null;

  return (
    <div className="page page--lab">
      <PageHeader
        eyebrow="Laboratorio de voz"
        title={<>Graba.<br /><em>Te decimos qué oímos.</em></>}
        description="Graba una palabra o frase y el sistema te dice qué entendió, cuánto se acercó al modelo y qué sonido ajustar. Sin autoevaluación: la app escucha por ti y te devuelve una pista concreta."
        action={
          <div className="lab-head-meta">
            <Badge tone="teal"><Waves size={12} aria-hidden="true" /> {meta.sound} · <span lang="en">{meta.guideWord}</span></Badge>
            <span>Dominio {score}% · {masteryLabel(score)}</span>
          </div>
        }
      />

      <div className="lab-sound-strip" role="radiogroup" aria-label="Elegir sonido">
        {POSTER_SOUNDS.map((item) => (
          <button
            key={item.sound}
            role="radio"
            aria-checked={item.sound === sound}
            className={item.sound === sound ? 'lab-sound-chip is-active' : 'lab-sound-chip'}
            onClick={() => selectSound(item.sound)}
            style={{ '--chip-color': item.color } as CSSProperties}
          >
            <span className="ipa">{item.sound}</span>
            <small lang="en">{item.guideWord}</small>
          </button>
        ))}
      </div>

      <section className="lab-grid">
        <Card tone="ink" className="booth-card">
          <div className="booth-card__head">
            <div className="booth-card__live"><span className="pulse-dot" aria-hidden="true" /> Cabina de grabación</div>
            <Segmented
              value={speed}
              options={[
                { value: 'normal', label: 'Normal' },
                { value: 'slow', label: 'Lento' },
              ]}
              onChange={setSpeed}
              label="Velocidad del modelo"
            />
          </div>

          <div className="booth-prompt">
            <div className="booth-prompt__head">
              <span className="eyebrow">Tu texto</span>
              <span className="ipa booth-prompt__sound">{meta.sound}</span>
            </div>
            <textarea
              className="booth-textarea"
              value={text}
              onChange={(event) => setText(event.target.value.slice(0, 180))}
              placeholder={`${meta.guideWord} · escribe una palabra o frase en inglés`}
              rows={2}
              lang="en"
              aria-label="Texto para practicar"
            />
            <div className="booth-prompt__actions">
              <button className="booth-model" onClick={model}>
                <Volume2 size={18} aria-hidden="true" />
                <span>Escuchar modelo</span>
                <kbd aria-label={`velocidad ${playbackRate.toFixed(2)}`}>{playbackRate.toFixed(2)}×</kbd>
              </button>
              <button className="text-link text-link--light" onClick={compareAccent}>
                <Headphones size={13} aria-hidden="true" /> Comparar con {comparisonAccent === 'en-GB' ? 'británico' : 'estadounidense'}
              </button>
              <span className={`booth-source ${recorded ? 'is-recorded' : ''}`}>
                {recorded ? 'Audio del curso' : 'Voz del navegador'}
              </span>
              <button className="text-link text-link--light" onClick={() => setText('')}>
                <RotateCcw size={13} aria-hidden="true" /> Limpiar
              </button>
            </div>
          </div>

          <div className={`recorder recorder--booth ${recorder.status === 'recording' ? 'is-recording' : ''} ${recorder.status === 'ready' ? 'is-ready' : ''} ${recorder.status === 'error' ? 'is-error' : ''}`}>
            <div className="recorder__visual">
              <div className="recorder__bars" aria-hidden="true">
                {Array.from({ length: 36 }).map((_, index) => {
                  const wave = Math.sin((index / 36) * Math.PI);
                  const height = recorder.status === 'recording' ? 6 + recorder.level * 64 * wave + 4 : 6;
                  return <span key={index} style={{ height: `${Math.max(6, height)}px` }} />;
                })}
              </div>
              <button
                className="recorder__mic"
                onClick={toggleRecording}
                disabled={recorder.status === 'requesting'}
                aria-label={recorder.status === 'recording' ? 'Detener grabación' : 'Grabar voz'}
              >
                {recorder.status === 'recording' ? <Square size={24} /> : <Mic size={26} />}
              </button>
              <div className="recorder__time">{formatTime(recorder.duration)}</div>
            </div>
            <div className="recorder__status">
              {recorder.status === 'idle' && 'Pulsa el micrófono y repite el modelo. Sin prisa.'}
              {recorder.status === 'requesting' && 'Pidiendo permiso al micrófono…'}
              {recorder.status === 'recording' && 'Grabando. Habla con calma y articula la vocal.'}
              {recorder.status === 'ready' && recorder.asrStatus === 'checking' && 'Analizando tu toma…'}
              {recorder.status === 'ready' && recorder.asrStatus === 'done' && 'Listo. Esto entendió el sistema.'}
              {recorder.status === 'ready' && recorder.asrStatus === 'nomatch' && 'No detectamos voz. Graba otra toma.'}
              {recorder.status === 'ready' && recorder.asrStatus === 'error' && 'No pudimos analizarla. Intenta otra vez.'}
              {recorder.status === 'ready' && recorder.asrStatus === 'idle' && 'Toma lista. Escúchate y compara.'}
              {recorder.status === 'error' && (recorder.error ?? 'No pudimos grabar.')}
            </div>
            {recorder.url && (
              <div className="recorder__playback">
                <button className="play-btn" onClick={togglePlayback} aria-label={playingRecording ? 'Pausar grabación' : 'Reproducir grabación'}>
                  {playingRecording ? <Square size={15} /> : <Play size={15} />}
                </button>
                <span>Tu toma</span>
                <button className="text-link text-link--light" onClick={compareWithModel}>
                  <Repeat size={13} /> Modelo, luego yo
                </button>
                <button className="text-link text-link--light" onClick={resetTake}>
                  <RotateCcw size={13} /> Otra toma
                </button>
              </div>
            )}
          </div>

          <div className="booth-compare">
            <div className="booth-compare__card">
              <span className="eyebrow">Modelo</span>
              <strong>{target}</strong>
              <Button variant="dark" size="sm" icon={<Headphones size={14} />} onClick={model}>Escuchar</Button>
            </div>
            <div className="booth-compare__card">
              <span className="eyebrow">Tu grabación</span>
              <strong>
                {recorder.url
                  ? recorder.transcript
                    ? `“${recorder.transcript}”`
                    : recorder.asrStatus === 'checking'
                      ? 'Analizando…'
                      : 'Sin voz detectada'
                  : 'Aún sin grabar'}
              </strong>
              {recorder.score !== null ? (
                <span className={`booth-score ${recorder.score >= 70 ? 'is-good' : recorder.score >= 45 ? 'is-mid' : 'is-low'}`}>
                  {recorder.score}% de parecido con el modelo
                </span>
              ) : (
                <span className="booth-score is-muted">
                  {recorder.asrStatus === 'checking'
                    ? 'El sistema está escuchando tu toma'
                    : recorder.asrStatus === 'nomatch'
                      ? 'No detectamos voz esta vez'
                      : recorder.asrStatus === 'error'
                        ? 'Análisis interrumpido'
                        : 'Graba para ver la puntuación'}
                </span>
              )}
            </div>
          </div>

          {speakHint && (
            <p className="booth-note booth-note--hint"><Info size={14} /> {speakHint}</p>
          )}

          <div className="booth-analysis">
            <div className="booth-analysis__head">
              <div>
                <span className="eyebrow">Análisis automático</span>
                <p>El sistema transcribe tu toma y la compara con «{target}».</p>
              </div>
              {recorder.score !== null && <span className="score-pill">{recorder.score}%</span>}
            </div>

            {recorder.asrStatus === 'checking' && (
              <div className="speak-analysis is-checking" role="status">
                <span className="speak-analysis__pulse" aria-hidden="true"><i /><i /><i /><i /></span>
                <div className="speak-analysis__copy">
                  <span>Analizando</span>
                  <strong>Escuchando tu voz…</strong>
                </div>
              </div>
            )}

            {recorder.asrStatus === 'done' && (
              <div className={`speak-analysis ${(recorder.score ?? 0) >= 60 ? 'is-clear' : 'is-soft'}`} role="status">
                <div className="speak-analysis__copy">
                  <span>Entendimos</span>
                  <strong lang="en">“{recorder.transcript}”</strong>
                  <small>{(recorder.score ?? 0) >= 60 ? 'Voz clara. Prueba una frase con este sonido.' : `Casi. Ajusta la boca: ${meta.mouth.tip}`}</small>
                </div>
                <span className="score-pill">{recorder.score ?? 0}%</span>
              </div>
            )}

            {(recorder.asrStatus === 'nomatch' || recorder.asrStatus === 'error') && (
              <div className="speak-analysis is-empty" role="status">
                <div className="speak-analysis__copy">
                  <span>{recorder.asrStatus === 'nomatch' ? 'Sin voz detectada' : 'Análisis interrumpido'}</span>
                  <strong>{recorder.asrStatus === 'nomatch' ? 'No te escuchamos esta vez.' : 'No pudimos revisar la toma.'}</strong>
                  <small>{recorder.asrError ?? (recorder.asrStatus === 'nomatch' ? 'Graba otra toma más cerca del micrófono.' : 'Revisa tu conexión y vuelve a intentar.')}</small>
                </div>
                <button className="text-link text-link--light" onClick={resetTake}>
                  <RotateCcw size={13} /> Otra toma
                </button>
              </div>
            )}

            {!recorder.url && (
              <p className="booth-analysis__hint">
                Graba una toma y aquí verás qué entendió el sistema, sin autoevaluarte.
              </p>
            )}
          </div>
        </Card>

        <div className="lab-side">
          <Card className="lab-sound-card">
            <div className="lab-sound-card__head">
              <div>
                <div className="eyebrow">Anatomía del sonido</div>
                <div className="lab-sound-card__title">
                  <span className="ipa" style={{ color: meta.color }}>{meta.sound}</span>
                  <strong>{meta.guideWord}</strong>
                </div>
              </div>
              <button className="icon-btn icon-btn--sm" onClick={() => speak(meta.guideWord, { slow: true })} aria-label="Escuchar palabra guía">
                <Volume2 size={16} />
              </button>
            </div>
            <MouthDiagram mouth={meta.mouth} size={210} color={meta.color} />
            <p className="lab-sound-card__tip">{meta.mouth.tip}</p>
            <div className="lab-sound-card__bar">
              <span style={{ width: `${score}%`, background: masteryColor(score) }} />
            </div>
            <div className="lab-sound-card__meta">
              <span>Dominio {score}%</span>
              <span>{masteryLabel(score)}</span>
            </div>
            <Button variant="soft" size="sm" full icon={<Layers3 size={15} />} onClick={() => setChartOpen(true)}>
              Ver en el mapa IPA
            </Button>
          </Card>

          <Card className="lab-words-card">
            <div className="eyebrow">Banco de palabras</div>
            <div className="lab-words">
              {words.map((word) => (
                <button
                  key={`${word.word}-${word.ipa}`}
                  onClick={() => {
                    setText(spokenWord(word));
                    speak(spokenWord(word), { slow: speed === 'slow' });
                  }}
                  aria-label={`Practicar ${word.word}`}
                >
                  <span lang="en">{word.word}</span>
                  <em className="ipa">{word.ipa}</em>
                </button>
              ))}
            </div>
          </Card>

          <Card tone="lime" className="lab-challenge">
            <div className="lab-challenge__head">
              <span className="eyebrow">Reto ekio</span>
              <Badge tone="ink">Unidad {unit.week} · {unit.badge}</Badge>
            </div>
            <h3>{unit.challenge.title}</h3>
            <p>{unit.challenge.prompt}</p>
            <div className="lab-challenge__actions">
              <Button
                variant="primary"
                size="sm"
                icon={<Mic size={14} />}
                onClick={() => {
                  const model = unit.connect.phrases[0]?.text ?? unit.sentences[0]?.text ?? meta.guideWord;
                  setText(model);
                  speak(model, { slow: speed === 'slow' });
                }}
              >
                Usar frase modelo
              </Button>
              <button
                className={challengeDone ? 'challenge-mark is-done' : 'challenge-mark'}
                aria-pressed={challengeDone}
                onClick={() => {
                  markChallenge(unit.id);
                  toast(challengeDone ? 'Marca de ensayo quitada' : 'Reto marcado como ensayado. Guárdalo en el Voice Lab cuando estés listo.', 'success');
                }}
              >
                {challengeDone ? <><Check size={13} aria-hidden="true" /> Lo ensayé</> : 'Marcar como ensayado'}
              </button>
            </div>
          </Card>
        </div>
      </section>

      <section className="lab-bottom">
        <div className="lab-bottom__tips">
          <AudioLines size={20} />
          <div>
            <strong>Tres reglas del laboratorio</strong>
            <span>1. Escucha el modelo dos veces antes de grabar. 2. Exagera la posición de la boca. 3. Compara sin juzgarte: solo busca una diferencia.</span>
          </div>
        </div>
        <div className="lab-bottom__actions">
          <Button variant="ghost" icon={<ArrowRight size={16} />} onClick={onBack}>
            Ir a la ruta
          </Button>
          <Button variant="primary" icon={<Waves size={16} />} onClick={() => selectSound(meta.sound)}>
            Repetir sonido
          </Button>
        </div>
      </section>

      <Modal open={chartOpen} onClose={() => setChartOpen(false)} title="Mapa de vocales" eyebrow="IPA interactivo" size="xl">
        <IPAChart
          selected={sound}
          onSelect={selectSound}
        />
      </Modal>
    </div>
  );
}
