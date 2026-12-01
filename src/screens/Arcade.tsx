import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Flame, Mic, Play, RotateCcw, SkipForward, Square, Timer, Volume2, X } from 'lucide-react';
import type { GameId, Pair, Word } from '../types';
import { useApp } from '../context/AppContext';
import { ALL_PAIRS, ALL_WORDS } from '../data/curriculum';
import { spokenWord } from '../lib/engine';
import { useRecorder } from '../lib/recorder';
import { pronunciationHint } from '../lib/pronunciation';
import { haptic } from '../lib/haptics';
import { normalizeText, pick, shuffle, uniqueBy } from '../lib/utils';
import { Badge, Button, Card } from '../components/ui';
import { Conny } from '../components/brand';

/** Printed form without the Spanish gloss: "record (nombre)" → "record". */
const bareWord = (word: Word) => word.word.replace(/\s*\(.*?\)\s*$/, '').trim();

/* ------------------------------------------------------------------ */
/*  Reto 5 · Duelo de pares mínimos                                    */
/* ------------------------------------------------------------------ */

const DUELO_SECONDS = 60;

interface DueloOption {
  key: string;
  label: string;
}

interface DueloRound {
  answer: string;
  spoken: string;
  options: [DueloOption, DueloOption];
  pair: Pair;
}

function nextDueloRound(): DueloRound {
  const pair = pick(ALL_PAIRS);
  const chosen = Math.random() < 0.5 ? pair.a : pair.b;
  // Stress pairs share their spelling ("record"): label them by syllables instead.
  const sameSpelling = bareWord(pair.a).toLowerCase() === bareWord(pair.b).toLowerCase();
  const option = (word: Word): DueloOption => ({ key: word.word, label: sameSpelling ? word.syllables ?? word.word : bareWord(word) });
  return {
    answer: chosen.word,
    spoken: spokenWord(chosen),
    options: shuffle([option(pair.a), option(pair.b)]) as [DueloOption, DueloOption],
    pair,
  };
}

export function DueloGame({ onComplete, onExit }: { onComplete: () => void; onExit: () => void }) {
  const { state, speak, cue } = useApp();
  const [phase, setPhase] = useState<'idle' | 'play' | 'done'>('idle');
  const [round, setRound] = useState<DueloRound | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [timeLeft, setTimeLeft] = useState(DUELO_SECONDS);
  const [flash, setFlash] = useState<'right' | 'wrong' | null>(null);
  const flashTimer = useRef<number | null>(null);

  useEffect(() => {
    if (phase !== 'play') return;
    const id = window.setInterval(() => setTimeLeft((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase === 'play' && timeLeft <= 0) setPhase('done');
  }, [phase, timeLeft]);

  // Finishing a round pays the game once (the parent ignores repeats).
  useEffect(() => {
    if (phase === 'done') onComplete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => () => {
    if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
  }, []);

  // Play each new word automatically: the ear leads, the eyes confirm.
  useEffect(() => {
    if (phase !== 'play' || !round) return;
    const timer = window.setTimeout(() => speak(round.spoken), 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, phase]);

  const startGame = useCallback(() => {
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setHits(0);
    setMisses(0);
    setTimeLeft(DUELO_SECONDS);
    setRound(nextDueloRound());
    setPhase('play');
  }, []);

  const choose = (key: string) => {
    if (!round || phase !== 'play') return;
    const right = key === round.answer;
    if (right) {
      const nextCombo = combo + 1;
      setScore((current) => current + 10 + Math.min(combo, 5) * 2);
      setHits((current) => current + 1);
      setCombo(nextCombo);
      setBestCombo((current) => Math.max(current, nextCombo));
    } else {
      setMisses((current) => current + 1);
      setCombo(0);
      setTimeLeft((current) => Math.max(1, current - 3));
    }
    cue(right ? 'correct' : 'wrong');
    haptic(right ? 'success' : 'error', state.settings.haptics);
    setFlash(right ? 'right' : 'wrong');
    if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 320);
    setRound(nextDueloRound());
  };

  if (phase === 'idle') {
    return (
      <div className="game-layout game-layout--single">
        <Card className="arcade-intro">
          <Conny pose="wave" className="arcade-intro__conny" decorative />
          <div className="eyebrow">Reto digital · 60 segundos</div>
          <h3>Escucha y elige la palabra exacta.</h3>
          <p>
            Suena una palabra de un par de contraste —<em lang="en">ship</em> o <em lang="en">sheep</em>, <em lang="en">cat</em> o{' '}
            <em lang="en">cut</em>— y tú marcas cuál fue. Cada acierto suma y el combo multiplica; fallar resta tres segundos.
          </p>
          <Button variant="lime" size="lg" icon={<Play size={17} />} onClick={startGame}>Empezar el duelo</Button>
        </Card>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="game-layout game-layout--single">
        <Card className="arcade-summary">
          <Conny pose={hits > misses ? 'balloons' : 'wave'} className="arcade-intro__conny" decorative />
          <div className="eyebrow">Tiempo</div>
          <div className="arcade-summary__score">
            <strong>{score}</strong>
            <span>puntos</span>
          </div>
          <div className="arcade-summary__stats">
            <Badge tone="lime"><Check size={13} aria-hidden="true" /> {hits} aciertos</Badge>
            <Badge tone="outline"><X size={13} aria-hidden="true" /> {misses} fallos</Badge>
            <Badge tone="gold"><Flame size={13} aria-hidden="true" /> combo {bestCombo}</Badge>
          </div>
          <div className="arcade-summary__actions">
            <Button variant="soft" icon={<RotateCcw size={16} />} onClick={startGame}>Otra ronda</Button>
            <Button variant="primary" onClick={onExit}>Terminar</Button>
          </div>
        </Card>
      </div>
    );
  }

  const timePct = (timeLeft / DUELO_SECONDS) * 100;

  return (
    <div className="game-layout game-layout--single">
      <Card className={`duelo-board ${flash ? `is-${flash}` : ''}`}>
        <div className="duelo-head">
          <span className="duelo-head__score">{score} pts</span>
          <span className={`duelo-head__combo ${combo >= 3 ? 'is-hot' : ''}`}><Flame size={14} aria-hidden="true" /> combo {combo}</span>
          <span className={`duelo-head__time ${timeLeft <= 10 ? 'is-low' : ''}`}><Timer size={14} aria-hidden="true" /> {timeLeft}s</span>
        </div>
        <div className="duelo-timebar" aria-hidden="true">
          <div className="duelo-timebar__fill" style={{ width: `${timePct}%` }} />
        </div>

        <div className="duelo-prompt">
          <button className="audio-orb audio-orb--sm" onClick={() => round && speak(round.spoken)} aria-label="Escuchar de nuevo">
            <Volume2 size={26} />
          </button>
          <p>¿Cuál escuchaste? Toca la palabra.</p>
        </div>

        <div className="duelo-options" lang="en">
          {round?.options.map((option) => (
            <button key={option.key} className="duelo-option" onClick={() => choose(option.key)}>
              <strong>{option.label}</strong>
            </button>
          ))}
        </div>
        {round && (
          <p className="duelo-ipa ipa">
            {round.pair.a.ipa} / {round.pair.b.ipa}
          </p>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Reto 6 · Dictado relámpago                                         */
/* ------------------------------------------------------------------ */

const DICTADO_COUNT = 8;

/** Spellings that sound the same: either one is a correct dictation. */
const HOMOPHONES: string[][] = [
  ['right', 'write'],
  ['see', 'sea'],
  ['for', 'four'],
  ['to', 'two', 'too'],
  ['wait', 'weight'],
  ['eight', 'ate'],
  ['sun', 'son'],
  ['made', 'maid'],
  ['meet', 'meat'],
  ['know', 'no'],
  ['new', 'knew'],
  ['hear', 'here'],
  ['week', 'weak'],
  ['there', 'their'],
  ['by', 'buy', 'bye'],
  ['one', 'won'],
  ['blue', 'blew'],
  ['red', 'read'],
  ['flour', 'flower'],
  ['mail', 'male'],
  ['sale', 'sail'],
  ['tail', 'tale'],
  ['plane', 'plain'],
  ['road', 'rode'],
  ['dear', 'deer'],
  ['due', 'dew'],
];

/** Every spelling the learner may type for a dictated word: itself, its homophones and same-IPA vocabulary. */
function acceptedSpellings(word: Word): Set<string> {
  const target = normalizeText(bareWord(word));
  const accepted = new Set([target]);
  for (const group of HOMOPHONES) if (group.includes(target)) group.forEach((item) => accepted.add(item));
  for (const candidate of ALL_WORDS) {
    if (candidate.ipa === word.ipa && !/\(/.test(candidate.word)) accepted.add(normalizeText(candidate.word));
  }
  return accepted;
}

function drawDictado(): Word[] {
  // Glossed stress pairs ("record (nombre)") can't be dictated: the spelling doesn't show the difference.
  const pool = uniqueBy(
    ALL_WORDS.filter((word) => word.ipa.startsWith('/') && !/\(/.test(word.word) && word.word.length <= 10),
    (word) => normalizeText(word.word),
  );
  return shuffle(pool).slice(0, DICTADO_COUNT);
}

export function DictadoGame({ onComplete, onExit }: { onComplete: () => void; onExit: () => void }) {
  const { state, speak, cue } = useApp();
  const [items, setItems] = useState<Word[]>(() => drawDictado());
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState('');
  const [checked, setChecked] = useState<null | boolean>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const item = items[index];
  const done = index >= items.length;

  useEffect(() => {
    if (!item || checked !== null) return;
    const timer = window.setTimeout(() => speak(spokenWord(item)), 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, checked]);

  useEffect(() => {
    if (!checked) inputRef.current?.focus();
  }, [index, checked]);

  const restart = useCallback(() => {
    setItems(drawDictado());
    setIndex(0);
    setInput('');
    setChecked(null);
    setResults([]);
  }, []);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!item || checked !== null || !input.trim()) return;
    const ok = acceptedSpellings(item).has(normalizeText(input));
    cue(ok ? 'correct' : 'wrong');
    haptic(ok ? 'success' : 'error', state.settings.haptics);
    setChecked(ok);
    setResults((current) => [...current, ok]);
  };

  const next = () => {
    setInput('');
    setChecked(null);
    setIndex((current) => current + 1);
    if (index + 1 >= items.length) onComplete();
  };

  if (done) {
    const correct = results.filter(Boolean).length;
    return (
      <div className="game-layout game-layout--single">
        <Card className="arcade-summary">
          <Conny pose={correct >= items.length / 2 ? 'balloons' : 'wave'} className="arcade-intro__conny" decorative />
          <div className="eyebrow">Dictado terminado</div>
          <div className="arcade-summary__score">
            <strong>{correct}</strong>
            <span>de {items.length} palabras</span>
          </div>
          <div className="arcade-summary__stats">
            <Badge tone="lime"><Check size={13} aria-hidden="true" /> {correct} correctas</Badge>
            <Badge tone="outline"><X size={13} aria-hidden="true" /> {items.length - correct} por repasar</Badge>
          </div>
          <div className="arcade-summary__actions">
            <Button variant="soft" icon={<RotateCcw size={16} />} onClick={restart}>Otro dictado</Button>
            <Button variant="primary" onClick={onExit}>Terminar</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!item) return null;
  const printed = bareWord(item);
  const letters = printed.replace(/[^a-z]/gi, '').length;

  return (
    <div className="game-layout game-layout--single">
      <Card className="dictado-board">
        <div className="duelo-head">
          <span className="duelo-head__score">{index + 1} / {items.length}</span>
          <span className="duelo-head__combo"><Check size={14} aria-hidden="true" /> {results.filter(Boolean).length} correctas</span>
        </div>

        <div className="dictado-listen">
          <button className="audio-orb audio-orb--sm" onClick={() => speak(spokenWord(item))} aria-label="Escuchar de nuevo">
            <Volume2 size={26} />
          </button>
          <p>
            Escucha y escribe lo que oyes · <span aria-hidden="true">{printed.replace(/[a-z]/gi, '·')}</span> ({letters} {letters === 1 ? 'letra' : 'letras'})
          </p>
        </div>

        {checked === null ? (
          <form className="dictado-form" onSubmit={submit}>
            <input
              ref={inputRef}
              className="dictado-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Escribe la palabra"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              lang="en"
              aria-label="Escribe la palabra que escuchaste"
            />
            <Button type="submit" variant="lime" disabled={!input.trim()}>Comprobar</Button>
          </form>
        ) : (
          <div className={`dictado-feedback ${checked ? 'is-right' : 'is-wrong'}`} role="status">
            <strong>{checked ? 'Correcto' : <>Era “<span lang="en">{printed}</span>”</>}</strong>
            <span className="ipa">{item.ipa}</span>
            {state.settings.translations && <small>{item.es}</small>}
            <Button variant="primary" iconRight={<Play size={15} />} onClick={next}>
              {index + 1 >= items.length ? 'Ver resumen' : 'Siguiente'}
            </Button>
          </div>
        )}

        <div className="dictado-dots" aria-hidden="true">
          {items.map((entry, i) => (
            <span
              key={`${entry.word}-${i}`}
              className={`${i === index ? 'is-current' : ''} ${results[i] === true ? 'is-right' : ''} ${results[i] === false ? 'is-wrong' : ''}`}
            />
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Reto 7 · Karaoke fonético                                          */
/* ------------------------------------------------------------------ */

const KARAOKE_COUNT = 6;
const KARAOKE_PASS = 80;

function drawKaraoke(): Word[] {
  const pool = ALL_WORDS.filter((word) => word.ipa.startsWith('/') && !/\(/.test(word.word) && word.word.length <= 8);
  return shuffle(uniqueBy(pool, (word) => word.word.toLowerCase())).slice(0, KARAOKE_COUNT);
}

const formatTime = (seconds: number) => `0:${String(Math.floor(seconds)).padStart(2, '0')}`;

interface KaraokeVerdict {
  /** Server transcription score, 0..100. */
  score: number;
  pass: boolean;
  hint: string | null;
}

export function KaraokeGame({ onComplete, onExit }: { onComplete: () => void; onExit: () => void }) {
  const { state, speak, cue } = useApp();
  const recorder = useRecorder(state.profile.accent);
  const [items, setItems] = useState<Word[]>(() => drawKaraoke());
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [verdict, setVerdict] = useState<KaraokeVerdict | null>(null);

  const item = items[index];
  const done = index >= items.length;

  // The server transcribes the take; there is no self-assessment path.
  useEffect(() => {
    if (!item || verdict) return;
    if (recorder.status !== 'ready' || recorder.asrStatus !== 'done' || recorder.score === null) return;
    const pass = recorder.score >= KARAOKE_PASS;
    setScore((current) => current + (pass ? 15 : recorder.score !== null && recorder.score >= 60 ? 8 : 0));
    setVerdict({ score: recorder.score, pass, hint: pass ? null : pronunciationHint(recorder.transcript ?? '', bareWord(item)) });
    cue(pass ? 'correct' : 'wrong');
    haptic(pass ? 'success' : 'error', state.settings.haptics);
  }, [item, verdict, recorder.status, recorder.score, recorder.transcript, recorder.asrStatus, cue, state.settings.haptics]);

  const restart = useCallback(() => {
    setItems(drawKaraoke());
    setIndex(0);
    setScore(0);
    setVerdict(null);
    recorder.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const next = () => {
    recorder.reset();
    setVerdict(null);
    setIndex((current) => current + 1);
    if (index + 1 >= items.length) onComplete();
  };

  const record = async () => {
    if (recorder.status === 'recording') {
      recorder.stop();
      return;
    }
    cue('record');
    await recorder.start(item ? bareWord(item) : '');
  };

  if (done) {
    const max = items.length * 15;
    return (
      <div className="game-layout game-layout--single">
        <Card className="arcade-summary">
          <Conny pose={score >= max / 2 ? 'balloons' : 'wave'} className="arcade-intro__conny" decorative />
          <div className="eyebrow">Karaoke terminado</div>
          <div className="arcade-summary__score">
            <strong>{score}</strong>
            <span>de {max} puntos</span>
          </div>
          <div className="arcade-summary__actions">
            <Button variant="soft" icon={<RotateCcw size={16} />} onClick={restart}>Otra ronda</Button>
            <Button variant="primary" onClick={onExit}>Terminar</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!item) return null;

  return (
    <div className="game-layout game-layout--single">
      <Card className="karaoke-board">
        <div className="duelo-head">
          <span className="duelo-head__score">{index + 1} / {items.length}</span>
          <span className="duelo-head__combo"><Flame size={14} aria-hidden="true" /> {score} pts</span>
        </div>

        <p className="karaoke-note">Graba la palabra: el sistema analiza el audio y te dice qué entendió. Sin autoevaluación.</p>

        <div className="karaoke-target">
          <div className="eyebrow">Palabra {index + 1}</div>
          <h3 className="karaoke-target__word" lang="en">{bareWord(item)}</h3>
          <span className="ipa karaoke-target__ipa">{item.ipa}</span>
          {state.settings.translations && <small>{item.es}</small>}
          <div className="karaoke-target__actions">
            <Button variant="soft" size="sm" icon={<Volume2 size={15} />} onClick={() => speak(spokenWord(item))}>Escuchar modelo</Button>
            <Button variant="ghost" size="sm" onClick={() => speak(spokenWord(item), { slow: true })}>Lento</Button>
          </div>
        </div>

        {!verdict && (
          <div className={`recorder ${recorder.status === 'recording' ? 'is-recording' : ''} ${recorder.status === 'ready' ? 'is-ready' : ''} ${recorder.status === 'error' ? 'is-error' : ''}`}>
            <div className="recorder__visual">
              <div className="recorder__bars" aria-hidden="true">
                {Array.from({ length: 20 }).map((_, bar) => {
                  const wave = Math.sin((bar / 20) * Math.PI);
                  const height = recorder.status === 'recording' ? 8 + recorder.level * 54 * wave + 4 : 8;
                  return <span key={bar} style={{ height: `${Math.max(8, height)}px` }} />;
                })}
              </div>
              <button
                className="recorder__mic"
                onClick={record}
                disabled={recorder.status === 'requesting'}
                aria-label={recorder.status === 'recording' ? 'Detener grabación' : 'Grabar voz'}
              >
                {recorder.status === 'recording' ? <Square size={22} /> : <Mic size={24} />}
              </button>
              <div className="recorder__time">{formatTime(recorder.duration)}</div>
            </div>
            <div className="recorder__status" role="status">
              {recorder.status === 'idle' && 'Toca el micrófono y di la palabra.'}
              {recorder.status === 'requesting' && 'Pidiendo permiso al micrófono…'}
              {recorder.status === 'recording' && 'Grabando. Di la palabra con calma.'}
              {recorder.status === 'ready' && recorder.asrStatus === 'checking' && 'Analizando tu pronunciación…'}
              {recorder.status === 'ready' && recorder.asrStatus === 'done' && 'Listo. Esto entendió el sistema.'}
              {recorder.status === 'ready' && recorder.asrStatus === 'nomatch' && 'No detectamos voz. Graba otra toma.'}
              {recorder.status === 'ready' && recorder.asrStatus === 'error' && 'No pudimos analizarla. Graba otra toma.'}
              {recorder.status === 'ready' && recorder.asrStatus === 'idle' && 'Grabación lista.'}
              {recorder.status === 'error' && (recorder.error ?? 'No pudimos grabar.')}
            </div>
          </div>
        )}

        {!verdict && recorder.status === 'ready' && recorder.asrStatus === 'checking' && (
          <div className="karaoke-analysis is-checking" role="status">
            <span className="karaoke-analysis__pulse" aria-hidden="true"><i /><i /><i /><i /></span>
            <p>Escuchando tu pronunciación…</p>
          </div>
        )}

        {!verdict && recorder.status === 'ready' && (recorder.asrStatus === 'nomatch' || recorder.asrStatus === 'error') && (
          <div className="karaoke-analysis is-error" role="status">
            <div>
              <span className="eyebrow">{recorder.asrStatus === 'nomatch' ? 'Sin voz detectada' : 'Análisis interrumpido'}</span>
              <p>{recorder.asrError ?? (recorder.asrStatus === 'nomatch' ? 'Graba otra toma más cerca del micrófono.' : 'Revisa tu conexión y vuelve a intentar.')}</p>
            </div>
            <div className="karaoke-analysis__actions">
              <Button variant="soft" size="sm" icon={<RotateCcw size={14} />} onClick={() => recorder.reset()}>Otra toma</Button>
              <button className="text-link" onClick={next}>Saltar</button>
            </div>
          </div>
        )}

        {!verdict && recorder.status === 'error' && (
          <div className="karaoke-analysis is-error" role="status">
            <div>
              <span className="eyebrow">Micrófono no disponible</span>
              <p>{recorder.error ?? 'No pudimos acceder al micrófono.'}</p>
            </div>
            <button className="text-link" onClick={next}>Saltar</button>
          </div>
        )}

        {verdict && (
          <div className={`karaoke-verdict ${verdict.pass ? 'is-pass' : ''}`} role="status">
            <div className="karaoke-verdict__head">
              <strong>{verdict.pass ? 'Pronunciación clara' : 'Casi. Otra vez con más aire.'}</strong>
              <span className={`score-pill ${verdict.pass ? 'is-correct' : ''}`}>{verdict.score}%</span>
            </div>
            {verdict.hint && <p className="karaoke-verdict__hint">{verdict.hint}</p>}
            <p className="karaoke-verdict__model">
              Modelo: “<span lang="en">{bareWord(item)}</span>” {item.ipa}
              {state.settings.translations ? ` · ${item.es}` : ''}
            </p>
            <Button variant={verdict.pass ? 'lime' : 'primary'} iconRight={<RotateCcw size={15} />} onClick={next}>
              {index + 1 >= items.length ? 'Ver resumen' : 'Siguiente palabra'}
            </Button>
          </div>
        )}

        {!verdict && (
          <button className="text-link karaoke-skip" onClick={next}>
            <SkipForward size={14} aria-hidden="true" /> Saltar esta palabra
          </button>
        )}

        <div className="dictado-dots" aria-hidden="true">
          {items.map((entry, i) => (
            <span key={`${entry.word}-${i}`} className={i === index ? 'is-current' : ''} />
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Router                                                             */
/* ------------------------------------------------------------------ */

export function ArcadeGame({ gameId, onComplete, onExit }: { gameId: GameId; onComplete: () => void; onExit: () => void }) {
  if (gameId === 'duelo') return <DueloGame onComplete={onComplete} onExit={onExit} />;
  if (gameId === 'dictado') return <DictadoGame onComplete={onComplete} onExit={onExit} />;
  if (gameId === 'karaoke') return <KaraokeGame onComplete={onComplete} onExit={onExit} />;
  return null;
}
