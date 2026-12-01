import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowRight,
  Check,
  Flame,
  Headphones,
  Info,
  Lightbulb,
  Mic,
  Play,
  Repeat,
  RotateCcw,
  Square,
  Timer,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type { Exercise, ExerciseResult, SessionConfig } from '../types';
import { useApp } from '../context/AppContext';
import { spokenWord } from '../lib/engine';
import { SOUND_META } from '../data/curriculum';
import { useRecorder } from '../lib/recorder';
import { pronunciationHint } from '../lib/pronunciation';
import { haptic } from '../lib/haptics';
import { Button, Modal } from '../components/ui';
import { MouthDiagram } from '../components/visuals';

const TYPE_LABEL: Record<Exercise['type'], string> = {
  'word-ipa': 'Transcripción',
  'ipa-word': 'Reconocer palabra',
  'listen-ipa': 'Escucha y elige',
  'minimal-pair': 'Escucha y marca',
  'odd-one-out': 'Tacha la incorrecta',
  mouth: 'Posición de boca',
  'ipa-fill': 'Completa el IPA',
  speak: 'Graba tu voz',
  sentence: 'Caza de sonidos',
  'count-sounds': 'Cuenta letras y sonidos',
  syllables: 'Aplaude las sílabas',
  'sound-idea': 'Une palabra e idea',
  voiced: 'Aire o vibración',
  'silent-e': 'Silent-e switch',
  'ed-ending': 'Las tres -ed',
  stress: 'Sílaba fuerte',
  emphasis: 'Cambio de significado',
  intonation: 'Flechas de entonación',
  linking: 'Puentes de conexión',
  reduction: 'Habla cuidada vs. natural',
};

/** Exercises whose prompt is a word or sentence shown big on screen. */
const WORD_PROMPT: Exercise['type'][] = ['word-ipa', 'count-sounds', 'syllables', 'sound-idea', 'voiced', 'ed-ending', 'stress'];
const SENTENCE_PROMPT: Exercise['type'][] = ['emphasis', 'intonation', 'linking', 'reduction'];
/**
 * Exercises that auto-play the model. Not `ipa-word` or `odd-one-out` (the
 * audio would reveal the answer) and not `emphasis` (the clip is the neutral
 * reading, not the emphasised one).
 */
const AUTOPLAY: Exercise['type'][] = [
  'word-ipa', 'listen-ipa', 'minimal-pair', 'ipa-fill', 'sentence', 'speak',
  'count-sounds', 'syllables', 'sound-idea', 'voiced', 'silent-e', 'ed-ending', 'stress', 'intonation', 'linking', 'reduction',
];
/** Option labels are English words: screen readers must read them in English. */
const ENGLISH_OPTIONS: Exercise['type'][] = ['ipa-word', 'minimal-pair', 'odd-one-out'];

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Seconds per exercise during a block exam. Soft: expiring marks the answer wrong. */
const BOSS_TIMER_SECONDS = 45;

export function LessonScreen({
  config,
  exercises,
  onComplete,
  onExit,
}: {
  config: SessionConfig;
  exercises: Exercise[];
  onComplete: (results: ExerciseResult[], durationMs: number) => void;
  onExit: () => void;
}) {
  const { state, speak, stopSpeech, cue } = useApp();
  const showTranslations = state.settings.translations;
  const isBoss = config.mode === 'boss';
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedWords, setSelectedWords] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [results, setResults] = useState<ExerciseResult[]>([]);
  const [combo, setCombo] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintOpen, setHintOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [playingRecording, setPlayingRecording] = useState(false);
  const [timeLeft, setTimeLeft] = useState(BOSS_TIMER_SECONDS);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const startedAt = useRef(Date.now());
  const continuationRef = useRef<HTMLButtonElement | null>(null);
  const recorder = useRecorder(state.profile.accent);

  const exercise = exercises[index];
  const total = exercises.length;
  const currentXp = results.reduce((sum, result) => sum + result.xp, 0);

  const lastResult = results[results.length - 1];
  const wasCorrect = checked ? Boolean(lastResult?.correct) : false;
  const speakHint =
    checked && exercise?.type === 'speak' && recorder.transcript
      ? pronunciationHint(recorder.transcript, exercise.speakText ?? '')
      : null;

  useEffect(() => {
    setSelected(null);
    setSelectedWords([]);
    setChecked(false);
    setHidden([]);
    setHintOpen(false);
    setPlayingRecording(false);
    recorder.reset();
    stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Block exam: soft per-exercise timer. The updater only counts down; the
  // timeout itself is handled by the effect below (updaters must stay pure).
  useEffect(() => {
    if (!isBoss) return;
    setTimeLeft(BOSS_TIMER_SECONDS);
    const timer = window.setInterval(() => {
      setTimeLeft((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [index, isBoss]);

  const timedOutRef = useRef(-1);
  useEffect(() => {
    if (!isBoss || timeLeft > 0 || checked || !exercise || timedOutRef.current === index) return;
    timedOutRef.current = index;
    // Time is up: a wrong answer, not a skip.
    setResults((current) => [...current, { exerciseId: exercise.id, correct: false, xp: 0, timedOut: true }]);
    setCombo(0);
    setChecked(true);
    cue('wrong');
    haptic('error', state.settings.haptics);
  }, [isBoss, timeLeft, checked, exercise, index, cue, state.settings.haptics]);

  useEffect(() => {
    if (!exercise) return;
    // Auto-play the model so the ear always hears the sound before answering.
    if (!AUTOPLAY.includes(exercise.type)) return;
    const text = exercise.type === 'speak' ? exercise.speakText ?? exercise.audioWord : exercise.audioWord;
    if (!text) return;
    const timer = window.setTimeout(() => speak(text as string), exercise.type === 'speak' ? 650 : 380);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => {
    if (!checked) return;
    const timer = window.setTimeout(() => continuationRef.current?.focus(), 120);
    return () => window.clearTimeout(timer);
  }, [checked]);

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

  const canCheck = useMemo(() => {
    if (!exercise || checked) return false;
    if (exercise.type === 'speak') {
      // The server must have heard the take and produced a score; no self-rating.
      return recorder.status === 'ready' && recorder.asrStatus === 'done' && recorder.score !== null;
    }
    if (exercise.type === 'sentence') return selectedWords.length > 0;
    return Boolean(selected);
  }, [checked, exercise, recorder.asrStatus, recorder.status, recorder.score, selected, selectedWords.length]);

  const speakModel = useCallback(
    (slow = false) => {
      if (exercise?.audioSequence?.length) {
        const sequence = exercise.audioSequence;
        const playFrom = (position: number) => {
          if (position >= sequence.length) return;
          speak(sequence[position], { slow, onEnd: () => window.setTimeout(() => playFrom(position + 1), 280) });
        };
        playFrom(0);
        return;
      }
      if (!exercise?.audioWord) return;
      speak(exercise.audioWord, { slow });
    },
    [exercise, speak],
  );

  const toggleRecording = async () => {
    if (recorder.status === 'recording') {
      recorder.stop();
      return;
    }
    cue('record');
    await recorder.start(exercise?.speakText ?? exercise?.audioWord ?? '');
  };

  const togglePlayback = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playingRecording) {
      audio.pause();
      setPlayingRecording(false);
    } else {
      void audio.play();
      setPlayingRecording(true);
    }
  };

  /** Play the model voice and then the student's own take, back to back. */
  const compareWithModel = () => {
    const audio = audioRef.current;
    if (!audio || !exercise) return;
    audio.pause();
    setPlayingRecording(false);
    const text = exercise.speakText ?? exercise.audioWord ?? '';
    speak(text, {
      onEnd: () => {
        audio.currentTime = 0;
        void audio
          .play()
          .then(() => setPlayingRecording(true))
          .catch(() => setPlayingRecording(false));
      },
    });
  };

  const useHint = () => {
    if (isBoss || hintsUsed >= 2 || checked) return;
    setHintsUsed((current) => current + 1);
    setHintOpen(true);
    if (!exercise) return;
    const removable = exercise.options.filter((option) => option.id !== exercise.answer && !hidden.includes(option.id));
    if (removable.length > 1 && exercise.type !== 'sentence') {
      setHidden((current) => [...current, removable[0].id]);
    }
  };

  const check = () => {
    if (!exercise || !canCheck) return;
    let correct = false;
    let response = '';
    let speakScore: number | undefined;
    if (exercise.type === 'sentence') {
      const required = exercise.answer.split('|').filter(Boolean).map((word) => word.toLowerCase());
      const optional = (exercise.optionalWords ?? []).map((word) => word.toLowerCase());
      // Words whose pronunciation varies count either way.
      const chosen = [...new Set(selectedWords.map((word) => word.toLowerCase()))].filter((word) => !optional.includes(word));
      correct = required.every((word) => chosen.includes(word)) && chosen.every((word) => required.includes(word));
      response = selectedWords.join(', ');
    } else if (exercise.type === 'speak') {
      const score = recorder.score ?? 0;
      speakScore = score;
      correct = score >= 60;
      response = recorder.transcript ?? 'Sin transcripción';
    } else {
      correct = selected === exercise.answer;
      response = exercise.options.find((option) => option.id === selected)?.label ?? '';
    }
    const comboBefore = combo;
    const base = 10 + exercise.difficulty * 3;
    const comboBonus = correct ? Math.min(comboBefore, 5) * 2 : 0;
    const xp = correct ? base + comboBonus : 0;
    setResults((current) => [
      ...current,
      { exerciseId: exercise.id, correct, xp, response, speakScore },
    ]);
    setCombo(correct ? comboBefore + 1 : 0);
    setChecked(true);
    cue(correct ? 'correct' : 'wrong');
    haptic(correct ? 'success' : 'error', state.settings.haptics);
    if (correct && exercise.audioWord && exercise.type !== 'emphasis') {
      window.setTimeout(() => speak(exercise.audioWord as string), 220);
    }
  };

  const skipSpeak = () => {
    if (!exercise) return;
    setResults((current) => [
      ...current,
      { exerciseId: exercise.id, correct: false, xp: 0, skipped: true },
    ]);
    setChecked(true);
  };

  const next = () => {
    if (!exercise) return;
    if (index >= total - 1) {
      cue('complete');
      onComplete(results, Date.now() - startedAt.current);
      return;
    }
    setIndex((current) => current + 1);
  };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (exitOpen) return;
      if (event.key === 'Escape') {
        setExitOpen(true);
        return;
      }
      if (event.key === ' ' && (exercise?.audioWord || exercise?.audioSequence?.length)) {
        event.preventDefault();
        speakModel();
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        if (checked) next();
        else if (canCheck) check();
        return;
      }
      if (!checked && exercise && /^[1-9]$/.test(event.key) && exercise.type !== 'speak' && exercise.type !== 'sentence') {
        const option = exercise.options[Number(event.key) - 1];
        if (option && !hidden.includes(option.id)) setSelected(option.id);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  if (!exercise) {
    return (
      <div className="lesson-shell">
        <div className="lesson-empty">
          <p>No pudimos preparar esta sesión.</p>
          <Button onClick={onExit}>Volver</Button>
        </div>
      </div>
    );
  }

  const soundMeta = SOUND_META.find((item) => item.sound === exercise.sound);
  const accentColor = 'var(--wca-gold)';

  return (
    <div className="lesson-shell">
      <header className="lesson-head">
        <button className="lesson-close" onClick={() => setExitOpen(true)} aria-label="Salir de la lección">
          <X size={20} />
        </button>
        <div className="lesson-progress" aria-label={`Ejercicio ${index + 1} de ${total}`}>
          {exercises.map((item, position) => (
            <span
              key={item.id}
              className={position < index ? 'is-done' : position === index ? 'is-current' : ''}
            />
          ))}
        </div>
        <div className="lesson-head__right">
          <span className={`lesson-combo ${combo > 2 ? 'is-hot' : ''}`}>
            <Flame size={15} /> {combo}
          </span>
          <span className="lesson-xp"><Zap size={15} /> {currentXp}</span>
          {isBoss ? (
            <span className={`lesson-timer ${timeLeft <= 10 ? 'is-low' : ''}`} aria-label="Tiempo restante">
              <Timer size={15} /> {timeLeft}s
            </span>
          ) : (
            <button className="lesson-hint" onClick={useHint} disabled={hintsUsed >= 2 || checked}>
              <Lightbulb size={16} /> <span>{2 - hintsUsed}</span>
            </button>
          )}
        </div>
      </header>

      <main className="lesson-main">
        <div className="lesson-kicker">
          <span className="eyebrow">{TYPE_LABEL[exercise.type]} · {config.title}</span>
          <span className={`lesson-kicker__sound ${exercise.sound.startsWith('/') ? 'ipa' : 'lesson-kicker__sound--skill'}`}>{exercise.sound.startsWith('/') ? exercise.sound : soundMeta?.es ?? '≋'}</span>
        </div>

        <div className={`exercise exercise--${exercise.type}`}>
          {exercise.type === 'speak' ? (
            <SpeakExercise
              exercise={exercise}
              recorder={recorder}
              onRecord={toggleRecording}
              onPlayback={togglePlayback}
              playing={playingRecording}
              onModel={speakModel}
              onCompare={compareWithModel}
              checked={checked}
              correct={wasCorrect}
              onSkip={skipSpeak}
            />
          ) : exercise.type === 'sentence' ? (
            <SentenceExercise
              exercise={exercise}
              selected={selectedWords}
              setSelected={setSelectedWords}
              checked={checked}
              correct={wasCorrect}
              onPlay={() => speakModel()}
            />
          ) : (
            <>
              <div className="exercise__prompt">
                {WORD_PROMPT.includes(exercise.type) && (
                  <h1 className="exercise__word" lang="en">{exercise.prompt}</h1>
                )}
                {SENTENCE_PROMPT.includes(exercise.type) && (
                  <h1 className="exercise__sentence" lang="en">
                    {exercise.type === 'emphasis' && exercise.sentence?.focus ? <EmphasisedSentence text={exercise.prompt} focus={exercise.sentence.focus} /> : exercise.prompt}
                  </h1>
                )}
                {exercise.type === 'silent-e' && (
                  <h1 className="exercise__word exercise__word--pair" lang="en">{exercise.prompt}</h1>
                )}
                {exercise.type === 'ipa-word' && (
                  <div className="exercise__ipa-big ipa">{exercise.prompt}</div>
                )}
                {exercise.type === 'listen-ipa' && (
                  <AudioOrb
                    label="Escuchar palabra"
                    speaking={false}
                    onPlay={() => speakModel()}
                    onSlow={() => speakModel(true)}
                    accent={accentColor}
                  />
                )}
                {exercise.type === 'minimal-pair' && (
                  <AudioOrb
                    label="Escuchar par"
                    speaking={false}
                    onPlay={() => speakModel()}
                    onSlow={() => speakModel(true)}
                    accent={accentColor}
                  />
                )}
                {exercise.type === 'odd-one-out' && (
                  <div className="exercise__ipa-big ipa">{exercise.prompt}</div>
                )}
                {exercise.type === 'mouth' && (
                  <div className="exercise__ipa-big ipa">{exercise.prompt}</div>
                )}
                {exercise.type === 'ipa-fill' && (
                  <>
                    <h1 className="exercise__word" lang="en">{exercise.prompt}</h1>
                    <div className="exercise__gapped ipa">{exercise.instruction.replace('Completa la transcripción: ', '')}</div>
                  </>
                )}
                <p className="exercise__instruction" id={`instruction-${exercise.id}`}>{exercise.instruction}</p>
                {(WORD_PROMPT.includes(exercise.type) || SENTENCE_PROMPT.includes(exercise.type) || exercise.type === 'odd-one-out' || exercise.type === 'ipa-fill' || exercise.type === 'silent-e') &&
                  (exercise.audioWord || exercise.audioSequence?.length) && (
                    <button className="exercise__replay" onClick={() => speakModel()}>
                      <Volume2 size={15} aria-hidden="true" />{' '}
                      {exercise.type === 'odd-one-out' ? 'Escuchar las palabras' : exercise.type === 'emphasis' ? 'Escuchar la frase base' : 'Escuchar'}
                    </button>
                  )}
              </div>

              <div
                className={`options ${exercise.type === 'mouth' ? 'options--mouth' : ''}`}
                role="radiogroup"
                aria-labelledby={`instruction-${exercise.id}`}
              >
                {exercise.options.map((option, optionIndex) => {
                  const isHidden = hidden.includes(option.id);
                  const isSelected = selected === option.id;
                  const isCorrectOption = option.id === exercise.answer;
                  const stateClass = checked
                    ? isCorrectOption
                      ? 'is-correct'
                      : isSelected
                        ? 'is-wrong'
                        : 'is-dimmed'
                    : isSelected
                      ? 'is-selected'
                      : '';
                  const mouth = option.sound ? SOUND_META.find((item) => item.sound === option.sound)?.mouth : undefined;
                  return (
                    <button
                      key={option.id}
                      className={`option ${stateClass} ${isHidden ? 'is-hidden' : ''}`}
                      onClick={() => !checked && !isHidden && setSelected(option.id)}
                      disabled={checked || isHidden}
                      role="radio"
                      aria-checked={isSelected}
                    >
                      {!checked && <span className="option__key">{optionIndex + 1}</span>}
                      {checked && isCorrectOption && <span className="option__mark"><Check size={14} /></span>}
                      {checked && isSelected && !isCorrectOption && <span className="option__mark option__mark--wrong"><X size={14} /></span>}
                      {mouth && (
                        <span className="option__mouth" style={{ color: soundMeta?.color ?? accentColor }}>
                          <MouthDiagram mouth={mouth} size={116} color={soundMeta?.color ?? accentColor} showGlide={false} />
                        </span>
                      )}
                      <span className="option__copy">
                        <span
                          className={option.label.startsWith('/') ? 'option__ipa ipa' : 'option__label'}
                          lang={ENGLISH_OPTIONS.includes(exercise.type) && !option.label.startsWith('/') ? 'en' : undefined}
                        >
                          {option.label}
                        </span>
                        {option.sub && <small>{option.sub}</small>}
                      </span>
                      {checked && isCorrectOption && <span className="visually-hidden"> (respuesta correcta)</span>}
                      {checked && isSelected && !isCorrectOption && <span className="visually-hidden"> (tu respuesta, incorrecta)</span>}
                      {!checked && option.ipa && <span className="option__ipa-hint ipa">{option.ipa}</span>}
                    </button>
                  );
                })}
              </div>
              {hintOpen && (
                <div className="hint-box">
                  <Lightbulb size={16} />
                  <span>{exercise.hint}</span>
                </div>
              )}
            </>
          )}
        </div>

        {checked && (
          <div className={`feedback ${wasCorrect ? 'feedback--correct' : 'feedback--wrong'}`} role="status">
            <div className="feedback__head">
              <div className="feedback__icon">{wasCorrect ? <Check size={18} /> : <X size={18} />}</div>
              <div>
                <strong>{wasCorrect ? '¡Exacto!' : 'Casi. Mira la diferencia.'}</strong>
                <p>{exercise.explanation}</p>
              </div>
              <span className="feedback__xp">+{lastResult?.xp ?? 0} XP</span>
            </div>
            {exercise.word && (
              <div className="feedback__word">
                <div>
                  <span className="eyebrow">Palabra</span>
                  <strong lang="en">{exercise.word.word}</strong>
                  <span className="ipa">{exercise.word.ipa}</span>
                  {showTranslations && exercise.word.es && <small>{exercise.word.es}</small>}
                </div>
                <button className="icon-btn" onClick={() => speak(exercise.word ? spokenWord(exercise.word) : '')} aria-label={`Escuchar ${exercise.word.word}`}>
                  <Volume2 size={17} />
                </button>
              </div>
            )}
            {exercise.pair && (
              <div className="feedback__pair">
                {[exercise.pair.a, exercise.pair.b].map((word) => (
                  <button key={word.word} onClick={() => speak(spokenWord(word))} aria-label={`Escuchar ${word.word}`}>
                    <span lang="en">{word.word}</span>
                    <em className="ipa">{word.ipa}</em>
                    <Volume2 size={13} aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
            {exercise.type === 'speak' && (
              <div className="feedback__speak">
                <div>
                  <span className="eyebrow">Lo que entendió el sistema</span>
                  <strong>{recorder.transcript ? `“${recorder.transcript}”` : 'Sin voz detectada'}</strong>
                </div>
                <span className="score-pill">{recorder.score !== null ? `${recorder.score}%` : 'Sin análisis'}</span>
              </div>
            )}
            {speakHint && (
              <p className="feedback__vowel-hint"><Info size={14} /> {speakHint}</p>
            )}
            <div className="feedback__actions">
              <Button
                ref={continuationRef}
                variant={wasCorrect ? 'lime' : 'coral'}
                size="lg"
                iconRight={<ArrowRight size={17} />}
                onClick={next}
              >
                {index >= total - 1 ? 'Ver resultados' : 'Continuar'}
              </Button>
              {!isBoss && hintsUsed < 2 && (
                <span className="feedback__hint">Pista usada {hintsUsed}/2</span>
              )}
            </div>
          </div>
        )}

        {!checked && (
          <footer className="lesson-footer">
            {exercise.type === 'speak' && !canCheck && (
              <span className="lesson-footer__note">
                {recorder.asrStatus === 'checking'
                  ? 'Analizando tu voz…'
                  : recorder.asrStatus === 'nomatch' || recorder.asrStatus === 'error'
                    ? 'No pudimos detectar tu voz. Graba otra toma.'
                    : 'Graba tu voz para continuar.'}
              </span>
            )}
            {exercise.type !== 'speak' && (
              <span className="lesson-footer__note">
                {exercise.type === 'sentence' ? 'Selecciona al menos una palabra.' : 'Elige una opción.'}
              </span>
            )}
            <Button
              variant="lime"
              size="lg"
              onClick={check}
              disabled={!canCheck}
              iconRight={<ArrowRight size={17} />}
            >
              Comprobar
            </Button>
          </footer>
        )}
      </main>

      <Modal
        open={exitOpen}
        onClose={() => setExitOpen(false)}
        title="¿Salir de la lección?"
        size="sm"
        footer={
          <div className="modal-actions">
            <Button variant="ghost" onClick={() => setExitOpen(false)}>Seguir practicando</Button>
            <Button variant="coral" onClick={onExit}>Salir</Button>
          </div>
        }
      >
        <p className="modal-copy">El progreso de esta sesión no se guardará hasta que termines el último ejercicio.</p>
      </Modal>
    </div>
  );
}

function AudioOrb({
  label,
  onPlay,
  onSlow,
  accent,
}: {
  label: string;
  speaking: boolean;
  onPlay: () => void;
  onSlow: () => void;
  accent: string;
}) {
  return (
    <div className="audio-orb-wrap">
      <button className="audio-orb" onClick={onPlay} style={{ '--orb-color': accent } as CSSProperties} aria-label={label}>
        <span className="audio-orb__ring" />
        <span className="audio-orb__ring audio-orb__ring--2" />
        <Volume2 size={34} />
        <span className="audio-orb__bars">
          <i /><i /><i /><i /><i />
        </span>
      </button>
      <div className="audio-orb__actions">
        <button className="text-link" onClick={onPlay}><Play size={13} /> Escuchar</button>
        <button className="text-link" onClick={onSlow}><RotateCcw size={13} /> Más lento</button>
      </div>
      <p className="audio-orb__label">Toca el altavoz o pulsa <kbd>espacio</kbd></p>
    </div>
  );
}

/** The sentence with its emphasised word marked (bold, not uppercase: "I" is already a capital). */
function EmphasisedSentence({ text, focus }: { text: string; focus: string }) {
  const target = focus.toLowerCase();
  return (
    <>
      {text.split(' ').map((token, index) => (
        <span key={`${token}-${index}`}>
          {index > 0 && ' '}
          {token.replace(/[.,!?]/g, '').toLowerCase() === target ? <mark className="emphasis-word">{token}</mark> : token}
        </span>
      ))}
    </>
  );
}

function SentenceExercise({
  exercise,
  selected,
  setSelected,
  checked,
  correct,
  onPlay,
}: {
  exercise: Exercise;
  selected: string[];
  setSelected: (words: string[]) => void;
  checked: boolean;
  correct: boolean;
  onPlay: () => void;
}) {
  const tokens = exercise.prompt.replace(/[.,!?;:]/g, '').split(/\s+/).filter(Boolean);
  const targets = exercise.answer.split('|').filter(Boolean).map((word) => word.toLowerCase());
  const optional = (exercise.optionalWords ?? []).map((word) => word.toLowerCase());
  const toggle = (token: string) => {
    if (checked) return;
    setSelected(selected.includes(token) ? selected.filter((item) => item !== token) : [...selected, token]);
  };
  return (
    <div className="sentence-exercise">
      <div className="exercise__prompt">
        <span className="eyebrow">{exercise.sentence?.kind === 'content' ? 'Toca las palabras fuertes' : 'Toca las palabras objetivo'}</span>
        <p className="exercise__instruction">{exercise.instruction}</p>
        <button className="exercise__replay" onClick={onPlay}>
          <Volume2 size={15} aria-hidden="true" /> Escuchar frase
        </button>
      </div>
      <div className="sentence" lang="en" role="group" aria-label="Palabras de la frase">
        {tokens.map((token, index) => {
          const key = token.toLowerCase();
          const isSelected = selected.includes(token);
          const isTarget = targets.includes(key);
          const isOptional = optional.includes(key);
          return (
            <button
              key={`${token}-${index}`}
              className={`sentence__word ${isSelected ? 'is-selected' : ''} ${checked && isTarget ? 'is-target' : ''} ${checked && isSelected && !isTarget && !isOptional ? 'is-wrong' : ''}`}
              onClick={() => toggle(token)}
              disabled={checked}
              aria-pressed={isSelected}
            >
              {token}
              {checked && isTarget && <span className="visually-hidden"> (objetivo)</span>}
            </button>
          );
        })}
      </div>
      <div className="sentence__legend">
        <span><span className="legend-dot legend-dot--current" /> Seleccionada</span>
        {checked && <span><span className="legend-dot legend-dot--done" /> Objetivo</span>}
        <span className={correct ? 'sentence__status is-correct' : 'sentence__status'}>{correct ? 'Frase completa' : ''}</span>
      </div>
    </div>
  );
}

function SpeakExercise({
  exercise,
  recorder,
  onRecord,
  onPlayback,
  onCompare,
  playing,
  onModel,
  checked,
  correct,
  onSkip,
}: {
  exercise: Exercise;
  recorder: ReturnType<typeof useRecorder>;
  onRecord: () => void;
  onPlayback: () => void;
  onCompare: () => void;
  playing: boolean;
  onModel: (slow?: boolean) => void;
  checked: boolean;
  correct: boolean;
  onSkip: () => void;
}) {
  const { state, hasRecording } = useApp();
  const recorded = hasRecording(exercise.speakText ?? '');
  return (
    <div className="speak-exercise">
      <div className="speak-model">
        <div>
          <span className="eyebrow">{recorded ? 'Modelo · audio del curso' : 'Modelo · voz del navegador'}</span>
          <p className="speak-model__text" lang="en">{exercise.speakText}</p>
          {exercise.speakIpa && <span className="ipa speak-model__ipa">{exercise.speakIpa}</span>}
          {exercise.speakEs && state.settings.translations && <p className="speak-model__es">{exercise.speakEs}</p>}
        </div>
        <div className="speak-model__actions">
          <Button variant="soft" size="sm" icon={<Volume2 size={15} />} onClick={() => onModel()}>Escuchar</Button>
          <Button variant="ghost" size="sm" icon={<Headphones size={15} />} onClick={() => onModel(true)}>Lento</Button>
        </div>
      </div>

      <div className={`recorder ${recorder.status === 'recording' ? 'is-recording' : ''} ${recorder.status === 'ready' ? 'is-ready' : ''} ${recorder.status === 'error' ? 'is-error' : ''}`}>
        <div className="recorder__visual">
          <div className="recorder__bars" aria-hidden="true">
            {Array.from({ length: 28 }).map((_, index) => {
              const wave = Math.sin((index / 28) * Math.PI);
              const height = recorder.status === 'recording' ? 8 + recorder.level * 62 * wave + 4 : 8;
              return <span key={index} style={{ height: `${Math.max(8, height)}px` }} />;
            })}
          </div>
          <button
            className="recorder__mic"
            onClick={onRecord}
            disabled={recorder.status === 'requesting'}
            aria-label={recorder.status === 'recording' ? 'Detener grabación' : 'Grabar voz'}
          >
            {recorder.status === 'recording' ? <Square size={24} /> : <Mic size={26} />}
          </button>
          <div className="recorder__time">{formatTime(recorder.duration)}</div>
        </div>
        <div className="recorder__status" role="status">
          {recorder.status === 'idle' && 'Toca el micrófono y repite el modelo.'}
          {recorder.status === 'requesting' && 'Pidiendo permiso al micrófono…'}
          {recorder.status === 'recording' && 'Grabando. Habla con calma y articula.'}
          {recorder.status === 'ready' && recorder.asrStatus === 'checking' && 'Analizando lo que dijiste…'}
          {recorder.status === 'ready' && recorder.asrStatus === 'done' && 'Listo. Esto entendió el sistema.'}
          {recorder.status === 'ready' && recorder.asrStatus === 'nomatch' && 'No detectamos voz. Graba otra toma.'}
          {recorder.status === 'ready' && recorder.asrStatus === 'error' && 'No pudimos analizar la toma. Intenta otra vez.'}
          {recorder.status === 'ready' && recorder.asrStatus === 'idle' && 'Grabación lista. Escúchate y compara.'}
          {recorder.status === 'error' && (recorder.error ?? 'No pudimos grabar.')}
        </div>
        {recorder.url && (
          <div className="recorder__playback">
            <button className="play-btn" onClick={onPlayback} aria-label={playing ? 'Pausar grabación' : 'Reproducir grabación'}>
              {playing ? <Square size={15} /> : <Play size={15} />}
            </button>
            <span>Tu grabación</span>
            <button className="text-link" onClick={onCompare}>
              <Repeat size={13} /> Modelo, luego yo
            </button>
            <button className="text-link" onClick={() => recorder.reset()}>
              <RotateCcw size={13} /> Otra toma
            </button>
          </div>
        )}
      </div>

      <div className="speak-check">
        <div className="speak-check__head">
          <span className="eyebrow">Análisis automático</span>
          <span className="speak-check__note">
            {recorder.asrStatus === 'checking'
              ? 'Escuchando tu toma y comparándola con el modelo…'
              : recorder.asrStatus === 'done'
                ? 'Esto fue lo que el sistema entendió. La puntuación compara sonidos, no acento.'
                : recorder.asrStatus === 'nomatch'
                  ? 'No detectamos voz en la toma. Acércate al micrófono y graba otra vez.'
                  : recorder.asrStatus === 'error'
                    ? (recorder.asrError ?? 'No pudimos analizar tu voz. Intenta de nuevo.')
                    : 'Graba una toma corta; el sistema la revisa y te dice qué entendió.'}
          </span>
        </div>

        {recorder.asrStatus === 'checking' && (
          <div className="speak-analysis is-checking" role="status">
            <span className="speak-analysis__pulse" aria-hidden="true"><i /><i /><i /><i /></span>
            <div className="speak-analysis__copy">
              <span>Analizando</span>
              <strong>Un momento…</strong>
            </div>
          </div>
        )}

        {recorder.asrStatus === 'done' && (
          <div className={`speak-analysis ${(recorder.score ?? 0) >= 60 ? 'is-clear' : 'is-soft'}`} role="status">
            <div className="speak-analysis__copy">
              <span>Entendimos</span>
              <strong lang="en">“{recorder.transcript}”</strong>
              <small>{recorder.score ?? 0}% de parecido con el modelo · {(recorder.score ?? 0) >= 60 ? 'voz clara' : 'sigue afinando'}</small>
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
            <button className="text-link" onClick={() => recorder.reset()}>
              <RotateCcw size={13} /> Otra toma
            </button>
          </div>
        )}

        <div className="speak-check__foot">
          {checked && (
            <span className={`score-pill ${correct ? 'is-correct' : ''}`}>
              {correct ? 'Voz clara' : 'Sigue practicando'}
            </span>
          )}
          {!checked && <button className="text-link" onClick={onSkip}>Omitir por ahora</button>}
          {exercise.speakIpa && <span className="speak-check__ipa ipa">{exercise.speakIpa}</span>}
        </div>
      </div>
      <div className="hint-box">
        <Info size={16} />
        <span>{exercise.hint}</span>
      </div>
    </div>
  );
}
