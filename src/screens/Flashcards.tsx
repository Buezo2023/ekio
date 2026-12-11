import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flame,
  LayoutGrid,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  FLASHCARDS,
  FLASHCARD_CATEGORY_LIST,
  FLASHCARD_ROUND,
  type Flashcard,
  type FlashcardCategory,
} from '../data/flashcards';
import { commitFlashcards, type FlashcardResult, spokenWord } from '../lib/engine';
import { haptic } from '../lib/haptics';
import { shuffle } from '../lib/utils';
import { Badge, Button, Card } from '../components/ui';
import { PageHeader } from '../components/shell';
import { Conny } from '../components/brand';

type Phase = 'pick' | 'think' | 'reveal' | 'done';

/** Id del modo "Mixto": palabras de todos los temas. */
const MIX = 'mix';
const MIX_PREVIEW = ['cat', 'pizza', 'bike', 'flower'] as const;

/** How long the learner gets to name the picture before the answer shows up. */
const THINK_MS = 3_000;
/** If a photo never arrives (offline, blocked) the clock starts anyway after this long. */
const IMAGE_PATIENCE_MS = 4_500;
const RING_RADIUS = 50;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

interface RoundWord extends Flashcard {
  known: boolean | null;
}

/** Shuffled deck where two photos of the same theme rarely sit next to each other. */
function spreadCategories(cards: Flashcard[]): Flashcard[] {
  const pool = [...cards];
  const out: Flashcard[] = [];
  while (pool.length) {
    const last = out[out.length - 1]?.category;
    const at = pool.findIndex((card) => card.category !== last);
    out.push(...pool.splice(at === -1 ? 0 : at, 1));
  }
  return out;
}

function drawRound(categoryId: string): RoundWord[] {
  const pool = categoryId === MIX ? FLASHCARDS : FLASHCARDS.filter((card) => card.category === categoryId);
  const ordered = categoryId === MIX ? spreadCategories(shuffle(pool)) : shuffle(pool);
  return ordered.slice(0, FLASHCARD_ROUND).map((card) => ({ ...card, known: null }));
}

const categoryLabel = (id: string): FlashcardCategory | undefined =>
  FLASHCARD_CATEGORY_LIST.find((category) => category.id === id);

export function FlashcardsScreen({ onExit }: { onExit: () => void }) {
  const { state, setState, speak, stopSpeech, toast } = useApp();
  const [phase, setPhase] = useState<Phase>('pick');
  const [categoryId, setCategoryId] = useState<string>(MIX);
  const [deck, setDeck] = useState<RoundWord[]>([]);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const [remaining, setRemaining] = useState(THINK_MS);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [earnedXp, setEarnedXp] = useState(0);
  const startedAt = useRef(0);
  const answering = useRef(false);
  const photo = useRef<HTMLImageElement>(null);

  const card = deck[index];
  const total = deck.length;
  const knownCount = deck.filter((item) => item.known === true).length;
  const skin = state.inventory.skin;
  const pct = Math.max(0, Math.min(1, remaining / THINK_MS));
  const countdown = Math.max(1, Math.ceil(remaining / 1000));
  const playing = phase === 'think' || phase === 'reveal';
  const theme = categoryId === MIX ? null : categoryLabel(categoryId);

  // Every photo of the round is requested up front, so the next card shows instantly.
  useEffect(() => {
    for (const item of deck) {
      const preload = new Image();
      preload.decoding = 'async';
      preload.src = item.image;
    }
  }, [deck]);

  // A new card starts "not ready": the clock only runs once its photo is on screen.
  useEffect(() => {
    if (!playing || !card) return;
    setReady(false);
    const img = photo.current;
    if (img?.complete && img.naturalWidth > 0) setReady(true);
    const patience = window.setTimeout(() => setReady(true), IMAGE_PATIENCE_MS);
    return () => window.clearTimeout(patience);
  }, [index, playing, card?.word]); // eslint-disable-line react-hooks/exhaustive-deps

  // The three-second clock (3 · 2 · 1) runs only while the photo is showing and the answer hidden.
  useEffect(() => {
    if (phase !== 'think' || !card || !ready) return;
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
  }, [phase, index, card, ready]);

  // A new card unlocks the self-check buttons.
  useEffect(() => {
    answering.current = false;
  }, [index, phase]);

  /** Reveal: let the recording land together with the written word. */
  useEffect(() => {
    if (phase !== 'reveal' || !card) return;
    speak(spokenWord(card));
    return () => stopSpeech();
  }, [phase, index]); // eslint-disable-line react-hooks/exhaustive-deps

  const startRound = (id: string) => {
    stopSpeech();
    startedAt.current = Date.now();
    setCategoryId(id);
    setDeck(drawRound(id));
    setEarnedXp(0);
    setCombo(0);
    setBestCombo(0);
    setIndex(0);
    setReady(false);
    setRemaining(THINK_MS);
    setPhase('think');
  };

  const backToPick = () => {
    stopSpeech();
    haptic('tap', state.settings.haptics);
    setPhase('pick');
  };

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
      setReady(false);
      setRemaining(THINK_MS);
      setPhase('think');
    }
  };

  // ← no la tenía · → la tenía (solo cuando la respuesta ya está a la vista).
  useEffect(() => {
    if (phase !== 'reveal') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'ArrowRight') answer(true);
      else if (event.key === 'ArrowLeft') answer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === 'pick') {
    return (
      <div className="page page--flashcards page--flashcards-pick">
        <header className="flash-top">
          <button className="flash-back" onClick={onExit}>
            <ArrowLeft size={15} aria-hidden="true" /> Práctica
          </button>
        </header>
        <PageHeader
          eyebrow="Vocabulario visual · 3 segundos"
          title={<>What is <em>this?</em></>}
          description="Elige un tema o juega todo mezclado. Verás una foto, tendrás 3 segundos para pensar la palabra en inglés y después aparecerá la respuesta."
        />
        <ul className="flash-pick">
          <li>
            <button
              className="flash-tile flash-tile--mix"
              onClick={() => startRound(MIX)}
              aria-label={`Mix, todo mezclado, ${FLASHCARDS.length} palabras`}
            >
              <span className="flash-tile__art flash-tile__art--mix" aria-hidden="true">
                {MIX_PREVIEW.map((word) => (
                  <img key={word} src={`/img/vocab/${word}.webp`} alt="" loading="lazy" decoding="async" />
                ))}
              </span>
              <span className="flash-tile__copy">
                <strong lang="en">Mix</strong>
                <small>Todo mezclado</small>
              </span>
              <span className="flash-tile__count">{FLASHCARDS.length}</span>
            </button>
          </li>
          {FLASHCARD_CATEGORY_LIST.map((category) => (
            <li key={category.id}>
              <button
                className="flash-tile"
                onClick={() => startRound(category.id)}
                aria-label={`${category.en}, ${category.es}, ${category.count} palabras`}
              >
                <span className="flash-tile__art" aria-hidden="true">
                  <img src={category.cover} alt="" loading="lazy" decoding="async" />
                </span>
                <span className="flash-tile__copy">
                  <strong lang="en">{category.en}</strong>
                  <small>{category.es}</small>
                </span>
                <span className="flash-tile__count">{category.count}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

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
            <Button variant="primary" icon={<RotateCcw size={16} />} onClick={() => startRound(categoryId)}>
              Otra ronda{theme ? ` de ${theme.en.toLowerCase()}` : ''}
            </Button>
            <Button variant="soft" icon={<LayoutGrid size={16} />} onClick={backToPick}>Cambiar tema</Button>
            <Button variant="soft" iconRight={<ArrowRight size={16} />} onClick={onExit}>Volver a Práctica</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!card) return null;

  const cardTheme = categoryLabel(card.category);

  return (
    <div className="page page--flashcards page--flashcards-play">
      <header className="flash-top">
        <button className="flash-back" onClick={backToPick}>
          <ArrowLeft size={15} aria-hidden="true" /> Temas
        </button>
        <div className="flash-top__center">
          <span className="flash-top__label">
            {theme ? theme.en : 'Mix'} · {index + 1} de {total}
          </span>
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
              <div className="flash-stage">
                <div className={`flash-photo ${ready ? 'is-ready' : 'is-loading'}`}>
                  <img
                    key={card.word}
                    ref={photo}
                    src={card.image}
                    alt={phase === 'think' ? 'Foto de la palabra que debes adivinar' : `Foto: ${card.word}`}
                    width={800}
                    height={600}
                    loading="eager"
                    decoding="async"
                    onLoad={() => setReady(true)}
                    onError={() => setReady(true)}
                  />
                </div>
                {cardTheme && <span className="flash-visual__cat" lang="en">{cardTheme.en}</span>}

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
                  </div>
                )}

                {phase === 'reveal' && (
                  <div className="flash-reveal-tag">
                    <Sparkles size={14} aria-hidden="true" /> Answer
                  </div>
                )}
              </div>
            </div>

            <div className="flash-panel">
              {phase === 'think' ? (
                <div className="flash-question">
                  <span className="eyebrow">Piensa la palabra</span>
                  <h1 lang="en">What is <em>this?</em></h1>
                  <p className="flash-question__es">¿Qué es esto?</p>
                  <p className="flash-question__hint">
                    Mira la foto y di la palabra en inglés, en tu cabeza. La respuesta aparece sola
                    cuando termine la cuenta.
                  </p>
                  <div className="flash-timerbar" aria-hidden="true">
                    <span style={{ width: `${pct * 100}%` }} />
                  </div>
                  <span className="flash-question__tip" role="status">
                    <Timer size={14} aria-hidden="true" />
                    {ready ? 'Piensa… no hay que escribir' : 'Cargando la foto…'}
                  </span>
                </div>
              ) : (
                <div className="flash-answer" role="status" aria-live="polite">
                  <span className="flash-answer__eyebrow">It’s a…</span>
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
                      <button className="flash-selfcheck__no" onClick={() => answer(false)} aria-keyshortcuts="ArrowLeft">
                        <X size={16} aria-hidden="true" /> No
                      </button>
                      <button className="flash-selfcheck__yes" onClick={() => answer(true)} aria-keyshortcuts="ArrowRight">
                        <Check size={16} aria-hidden="true" /> Sí
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
