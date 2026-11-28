import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Eye, Keyboard, RotateCcw, Volume2, X, Zap } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FLASHCARDS, FLASHCARD_ROUND, type Flashcard } from '../data/flashcards';
import { commitFlashcards, type FlashcardResult, spokenWord } from '../lib/engine';
import { normalizeText, shuffle } from '../lib/utils';
import { Badge, Button, Card } from '../components/ui';
import { PageHeader } from '../components/shell';
import { Conny } from '../components/brand';

type Phase = 'prompt' | 'reveal' | 'done';

interface RoundWord extends Flashcard {
  known: boolean | null;
  /** Answered correctly by typing the word before the reveal. */
  typed?: boolean;
  /** What the student typed when it did not match. */
  attempt?: string;
}

function drawRound(): RoundWord[] {
  return shuffle(FLASHCARDS)
    .slice(0, FLASHCARD_ROUND)
    .map((card) => ({ ...card, known: null }));
}

export function FlashcardsScreen({ onExit }: { onExit: () => void }) {
  const { state, setState, speak, stopSpeech, toast } = useApp();
  const [deck, setDeck] = useState<RoundWord[]>(() => drawRound());
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('prompt');
  const [guess, setGuess] = useState('');
  const [shake, setShake] = useState(false);
  const [earnedXp, setEarnedXp] = useState(0);
  const startedAt = useRef(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const shakeTimer = useRef<number | null>(null);

  useEffect(() => {
    startedAt.current = Date.now();
    return () => {
      if (shakeTimer.current !== null) window.clearTimeout(shakeTimer.current);
    };
  }, []);

  const card = deck[index];
  const total = deck.length;

  const goTo = useCallback((nextIndex: number) => {
    setIndex(nextIndex);
    setPhase('prompt');
    setGuess('');
    setShake(false);
  }, []);

  /** Focus the guess field as each card appears. */
  useEffect(() => {
    if (phase === 'prompt') inputRef.current?.focus();
  }, [phase, index]);

  /** Reveal phase: auto-play the word so pronunciation lands with the image. */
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
      typed: item.typed,
    }));
    const committed = commitFlashcards(state, results, Date.now() - startedAt.current);
    setState(committed.next);
    setEarnedXp(committed.earnedXp);
    if (committed.unlocked.length) toast('Nuevo logro desbloqueado. Revisa tus insignias.', 'achievement');
    else toast(`+${committed.earnedXp} XP en tarjetas.`, 'success');
    setPhase('done');
  };

  const answer = (known: boolean, typed = false) => {
    stopSpeech();
    const nextDeck = deck.map((item, i) =>
      i === index ? { ...item, known, typed: typed || undefined } : item,
    );
    setDeck(nextDeck);
    if (index + 1 >= total) {
      finishRound(nextDeck);
    } else {
      goTo(index + 1);
    }
  };

  /** Typed challenge: exact match (accent- and case-insensitive) wins 15 XP. */
  const submitGuess = (event?: FormEvent) => {
    event?.preventDefault();
    if (!card || phase !== 'prompt') return;
    const attempt = guess.trim();
    if (!attempt) return;
    if (normalizeText(attempt) === normalizeText(card.word)) {
      toast('Exacto. La escribiste sin verla: +15 XP.', 'success');
      answer(true, true);
      return;
    }
    setShake(true);
    if (shakeTimer.current !== null) window.clearTimeout(shakeTimer.current);
    shakeTimer.current = window.setTimeout(() => setShake(false), 500);
    setDeck((current) => current.map((item, i) => (i === index ? { ...item, attempt } : item)));
    setPhase('reveal');
  };

  const restart = () => {
    startedAt.current = Date.now();
    setDeck(drawRound());
    setEarnedXp(0);
    goTo(0);
  };

  const knownCount = deck.filter((item) => item.known === true).length;
  const answered = deck.filter((item) => item.known !== null).length;
  const typedCount = deck.filter((item) => item.typed).length;
  const skin = state.inventory.skin;

  if (phase === 'done') {
    const accuracy = total ? Math.round((knownCount / total) * 100) : 0;
    return (
      <div className="page page--flashcards">
        <PageHeader
          eyebrow="¿Qué es esto?"
          title={<>Ronda <em>completada</em></>}
          description="Cada tarjeta refuerza la imagen, la palabra y su sonido juntos."
        />
        <Card className="flash-summary">
          <Conny pose={accuracy >= 70 ? 'balloons' : 'wave'} className="flash-summary__conny" />
          <div className="flash-summary__score">
            <strong>{knownCount}</strong>
            <span>de {total} reconocidas</span>
          </div>
          <div className="flash-summary__bar">
            <div className="flash-summary__fill" style={{ width: `${accuracy}%` }} />
          </div>
          <div className="flash-summary__stats">
            <Badge tone="lime"><Zap size={13} /> +{earnedXp} XP</Badge>
            <Badge tone="teal">{accuracy}% de acierto</Badge>
            {typedCount > 0 && <Badge tone="gold"><Keyboard size={13} /> {typedCount} escritas</Badge>}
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
    <div className="page page--flashcards">
      <PageHeader
        eyebrow={`Tarjeta ${index + 1} de ${total}`}
        title={<>¿Qué es <em>esto?</em></>}
        description="Mira la imagen y escribe la palabra en inglés. Si prefieres, revélala y evalúa tu memoria."
        action={
          <div className="flash-head-meta">
            <Badge tone="lime">{knownCount} sabidas</Badge>
            <Badge tone="teal">{total - answered} pendientes</Badge>
          </div>
        }
      />

      <div className="flash-stage">
        <Card className={`flash-card ${phase === 'reveal' ? 'is-revealed' : ''} ${skin ? `flash-card--${skin}` : ''}`}>
          <div className="flash-card__image">
            <img src={card.image} alt={`Imagen: ${card.es}`} />
          </div>

          <div className="flash-card__body">
            {phase === 'prompt' ? (
              <>
                <form className={`flash-guess ${shake ? 'is-shake' : ''}`} onSubmit={submitGuess}>
                  <input
                    ref={inputRef}
                    className="flash-guess__input"
                    value={guess}
                    onChange={(event) => setGuess(event.target.value)}
                    placeholder="Escribe la palabra en inglés"
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="go"
                    lang="en"
                    aria-label="Escribe la palabra en inglés"
                  />
                  <Button type="submit" variant="lime" icon={<Check size={16} />} disabled={!guess.trim()}>
                    Comprobar
                  </Button>
                </form>
                <p className="flash-card__hint">Acierto escrito: +15 XP · equivocarte no penaliza</p>
              </>
            ) : (
              <>
                {card.attempt && (
                  <p className="flash-card__try">
                    Escribiste <strong>“{card.attempt}”</strong> · la palabra era:
                  </p>
                )}
                <div className="flash-card__answer" role="status">
                  <div className="flash-card__word" lang="en">{card.word}</div>
                  <div className="flash-card__ipa">{card.ipa}</div>
                </div>
                <div className="flash-card__meta">
                  {state.settings.translations && <span className="flash-card__es">{card.es}</span>}
                  <button
                    className="flash-card__listen"
                    onClick={() => speak(spokenWord(card))}
                    aria-label={`Escuchar ${card.word}`}
                  >
                    <Volume2 size={16} aria-hidden="true" /> Escuchar
                  </button>
                </div>
              </>
            )}
          </div>
        </Card>

        <div className="flash-progress" aria-hidden="true">
          {deck.map((item, i) => (
            <span
              key={item.word}
              className={`flash-progress__dot ${i === index ? 'is-current' : ''} ${item.known === true ? 'is-known' : ''} ${item.known === false ? 'is-missed' : ''}`}
            />
          ))}
        </div>

        <div className="flash-actions">
          {phase === 'prompt' ? (
            <Button variant="ghost" icon={<Eye size={16} />} onClick={() => { stopSpeech(); setPhase('reveal'); }}>
              Ver respuesta ya
            </Button>
          ) : (
            <>
              <Button variant="ghost" icon={<X size={16} />} onClick={() => answer(false)}>
                No la reconocí
              </Button>
              <Button variant="lime" icon={<Check size={16} />} onClick={() => answer(true)}>
                Sí, la sabía
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
