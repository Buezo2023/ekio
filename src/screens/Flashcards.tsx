import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  Flame,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FLASHCARDS, FLASHCARD_ROUND, type Flashcard } from '../data/flashcards';
import { commitFlashcards, type FlashcardResult, spokenWord } from '../lib/engine';
import { haptic } from '../lib/haptics';
import { shuffle } from '../lib/utils';
import { Badge, Button, Card } from '../components/ui';
import { PageHeader } from '../components/shell';
import { Conny } from '../components/brand';

type Phase = 'think' | 'reveal' | 'done';

/** How long the learner gets to name the picture before the answer flips over. */
const THINK_MS = 3_000;
const RING_RADIUS = 50;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

interface RoundWord extends Flashcard {
  known: boolean | null;
}

function drawRound(): RoundWord[] {
  return shuffle(FLASHCARDS)
    .slice(0, FLASHCARD_ROUND)
    .map((card) => ({ ...card, known: null }));
}

/** Decorative sound rings behind the illustration. */
function FlashBurst() {
  return (
    <svg className="flash-burst" viewBox="0 0 260 260" aria-hidden="true">
      <circle cx="130" cy="130" r="112" />
      <circle cx="130" cy="130" r="86" />
      <circle cx="130" cy="130" r="60" />
      <path d="M130 8v18M130 234v18M8 130h18M234 130h18" />
      <path d="m42 42 13 13M205 205l13 13M218 42l-13 13M55 205l-13 13" />
      <circle className="flash-burst__dot" cx="205" cy="58" r="5" />
      <circle className="flash-burst__dot" cx="54" cy="194" r="4" />
    </svg>
  );
}

export function FlashcardsScreen({ onExit }: { onExit: () => void }) {
  const { state, setState, speak, stopSpeech, toast } = useApp();
  const [deck, setDeck] = useState<RoundWord[]>(() => drawRound());
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('think');
  const [remaining, setRemaining] = useState(THINK_MS);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [earnedXp, setEarnedXp] = useState(0);
  const startedAt = useRef(0);
  const answering = useRef(false);

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  const card = deck[index];
  const total = deck.length;
  const knownCount = deck.filter((item) => item.known === true).length;
  const answered = deck.filter((item) => item.known !== null).length;
  const skin = state.inventory.skin;
  const pct = Math.max(0, Math.min(1, remaining / THINK_MS));
  const countdown = Math.max(1, Math.ceil(remaining / 1000));

  // The three-second clock only runs while the picture is showing.
  useEffect(() => {
    if (phase !== 'think' || !card) return;
    const started = performance.now();
    let frame = 0;
    const tick = () => {
      const left = Math.max(0, THINK_MS - (performance.now() - started));
      setRemaining(left);
      if (left <= 0) {
        setPhase('reveal');
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase, index, card]);

  // A new card unlocks the self-check buttons.
  useEffect(() => {
    answering.current = false;
  }, [index, phase]);

  /** Reveal: let the recording land with the written word. */
  useEffect(() => {
    if (phase !== 'reveal' || !card) return;
    speak(spokenWord(card));
    return () => stopSpeech();
  }, [phase, index]); // eslint-disable-line react-hooks/exhaustive-deps

  const finishRound = (nextDeck: RoundWord[]) => {
    const results: FlashcardResult[] = nextDeck.map((item) => ({
      word: item.word,
      ipa: item.ipa,
      sound: item.sound ?? '/ɪ/',
      known: item.known ?? false,
    }));
    const committed = commitFlashcards(state, results, Date.now() - startedAt.current);
    setState(committed.next);
    setEarnedXp(committed.earnedXp);
    if (committed.unlocked.length) toast('Nuevo logro desbloqueado. Revisa tus insignias.', 'achievement');
    else toast(`+${committed.earnedXp} XP en tarjetas.`, 'success');
    setPhase('done');
  };

  const answer = (known: boolean) => {
    if (!card || phase !== 'reveal' || answering.current) return;
    answering.current = true;
    stopSpeech();
    haptic(known ? 'success' : 'error', state.settings.haptics);
    const nextCombo = known ? combo + 1 : 0;
    setCombo(nextCombo);
    setBestCombo((current) => Math.max(current, nextCombo));
    const nextDeck = deck.map((item, i) => (i === index ? { ...item, known } : item));
    setDeck(nextDeck);
    if (index + 1 >= total) {
      finishRound(nextDeck);
    } else {
      setIndex(index + 1);
      setPhase('think');
      setRemaining(THINK_MS);
    }
  };

  const reveal = () => {
    if (phase !== 'think') return;
    stopSpeech();
    haptic('tap', state.settings.haptics);
    setPhase('reveal');
  };

  const restart = () => {
    startedAt.current = Date.now();
    setDeck(drawRound());
    setEarnedXp(0);
    setCombo(0);
    setBestCombo(0);
    setIndex(0);
    setPhase('think');
    setRemaining(THINK_MS);
  };

  if (phase === 'done') {
    const accuracy = total ? Math.round((knownCount / total) * 100) : 0;
    return (
      <div className="page page--flashcards page--flashcards-done">
        <PageHeader
          eyebrow="Ronda completada"
          title={<>Ojo <em>entrenado.</em></>}
          description="Acabas de unir imagen, significado y sonido en tres segundos. Eso es vocabulario activo."
        />
        <Card className="flash-summary flash-summary--v2">
          <div className="flash-summary__glow" aria-hidden="true" />
          <Conny pose={accuracy >= 70 ? 'balloons' : 'wave'} className="flash-summary__conny" />
          <div className="flash-summary__score">
            <strong>{accuracy}%</strong>
            <span>{knownCount} de {total} reconocidas</span>
          </div>
          <div className="flash-summary__bar">
            <div className="flash-summary__fill" style={{ width: `${accuracy}%` }} />
          </div>
          <div className="flash-summary__stats">
            <Badge tone="lime"><Zap size={13} /> +{earnedXp} XP</Badge>
            <Badge tone="teal"><Check size={13} /> {knownCount} sabidas</Badge>
            <Badge tone="gold"><Flame size={13} /> racha {bestCombo}</Badge>
          </div>
          <div className="flash-summary__actions">
            <Button variant="soft" icon={<RotateCcw size={16} />} onClick={restart}>Otra ronda</Button>
            <Button variant="primary" iconRight={<ArrowRight size={16} />} onClick={onExit}>Volver a Práctica</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!card) return null;

  return (
    <div className="page page--flashcards page--flashcards-play">
      <header className="flash-top">
        <button className="flash-back" onClick={onExit}>
          <ArrowLeft size={15} aria-hidden="true" /> Práctica
        </button>
        <div className="flash-top__center">
          <span className="flash-top__label">Tarjeta {index + 1} de {total}</span>
          <div className="flash-dots" aria-hidden="true">
            {deck.map((item, i) => (
              <span
                key={`${item.word}-${i}`}
                className={`${i === index ? 'is-current' : ''} ${item.known === true ? 'is-known' : ''} ${item.known === false ? 'is-missed' : ''}`}
              />
            ))}
          </div>
        </div>
        <div className="flash-top__stats">
          <span className="flash-chip flash-chip--fire"><Flame size={14} aria-hidden="true" /> {combo}</span>
          <span className="flash-chip"><Check size={14} aria-hidden="true" /> {knownCount}</span>
        </div>
      </header>

      <div className="flash-arena">
        <div className="flash-deck">
          <div className="flash-deck__ghost flash-deck__ghost--back" aria-hidden="true" />
          <div className="flash-deck__ghost flash-deck__ghost--mid" aria-hidden="true" />

          <article className={`flash-play ${phase === 'reveal' ? 'is-revealed' : ''} ${skin ? `flash-play--skin-${skin}` : ''}`}>
            <div className="flash-visual">
              <FlashBurst />
              <img
                key={card.word}
                src={card.image}
                alt={phase === 'think' ? 'Ilustración de la palabra que debes adivinar' : `Ilustración: ${card.es}`}
                loading="eager"
                decoding="async"
              />
              <span className="flash-visual__unit">Unidad {card.units[0]?.replace('u', '') ?? '01'}</span>

              {phase === 'think' && (
                <div className="flash-count" aria-hidden="true">
                  <svg viewBox="0 0 120 120">
                    <circle className="flash-count__track" cx="60" cy="60" r={RING_RADIUS} />
                    <circle
                      className="flash-count__ring"
                      cx="60"
                      cy="60"
                      r={RING_RADIUS}
                      strokeDasharray={RING_LENGTH}
                      strokeDashoffset={RING_LENGTH * (1 - pct)}
                    />
                  </svg>
                  <strong>{countdown}</strong>
                  <span>segundos</span>
                </div>
              )}

              {phase === 'reveal' && (
                <div className="flash-reveal-tag">
                  <Sparkles size={14} aria-hidden="true" /> Respuesta
                </div>
              )}
            </div>

            <div className="flash-panel">
              {phase === 'think' ? (
                <div className="flash-question">
                  <span className="eyebrow">Piensa rápido</span>
                  <h1>¿Qué es <em>esto?</em></h1>
                  <p>
                    Mira la imagen. Tienes <strong>3 segundos</strong> para decir la palabra en inglés,
                    sin escribir nada.
                  </p>
                  <div className="flash-timerbar" aria-hidden="true">
                    <span style={{ width: `${pct * 100}%` }} />
                  </div>
                  <div className="flash-question__foot">
                    <span className="flash-question__tip"><Timer size={14} aria-hidden="true" /> Solo mira y recuerda</span>
                    <button className="flash-reveal-btn" onClick={reveal}>
                      <Eye size={16} aria-hidden="true" /> Mostrar respuesta
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flash-answer" role="status" aria-live="polite">
                  <span className="flash-answer__eyebrow">La palabra era</span>
                  <h1 lang="en">{card.word}</h1>
                  <div className="flash-answer__ipa">{card.ipa}</div>
                  <div className="flash-answer__meta">
                    {state.settings.translations && <span className="flash-answer__es">{card.es}</span>}
                    <button className="flash-answer__listen" onClick={() => speak(spokenWord(card))}>
                      <Volume2 size={16} aria-hidden="true" /> Escuchar
                    </button>
                  </div>
                  <div className="flash-selfcheck">
                    <span>¿La tenías?</span>
                    <div className="flash-selfcheck__buttons">
                      <button className="flash-selfcheck__no" onClick={() => answer(false)}>
                        <X size={16} aria-hidden="true" /> No
                      </button>
                      <button className="flash-selfcheck__yes" onClick={() => answer(true)}>
                        <Check size={16} aria-hidden="true" /> Sí
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </article>
        </div>

        <aside className="flash-side" aria-label="Progreso de la ronda">
          <div className="flash-side__combo">
            <span className="flash-side__icon"><Flame size={18} aria-hidden="true" /></span>
            <strong>{combo}</strong>
            <span>aciertos seguidos</span>
          </div>
          <div className="flash-side__how">
            <Timer size={18} aria-hidden="true" />
            <strong>Cómo se juega</strong>
            <p>Mira la imagen, di la palabra en tu cabeza y espera el volteo. Después sé honesto: ¿la tenías?</p>
          </div>
          <div className="flash-side__progress">
            <div>
              <span>Ronda</span>
              <strong>{answered}/{total}</strong>
            </div>
            <div className="flash-side__bar">
              <span style={{ width: `${(answered / total) * 100}%` }} />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
