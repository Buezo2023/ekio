import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Coins, Mic, Plus, RotateCcw, Sparkles, Volume2, X } from 'lucide-react';
import type { GameId } from '../types';
import { useApp } from '../context/AppContext';
import {
  BINGO_CALLER,
  BINGO_CARD_A,
  BINGO_CARD_B,
  BINGO_GOLDEN_RULE,
  CROSSWORD,
  CROSSWORD_COLS,
  CROSSWORD_ROWS,
  GAME_BY_ID,
  SOPA_EXTRA,
  SOPA_GRID,
  SOPA_WORDS,
  VOICE_ROUTE,
  VOICE_ROUTE_CLOSING,
  VOWEL_KINDS,
  type CrosswordEntry,
} from '../data/games';
import { WORD_BY_TEXT } from '../data/curriculum';
import { completeGame } from '../lib/engine';
import { haptic } from '../lib/haptics';
import { shuffle } from '../lib/utils';
import { Badge, Button, Card } from '../components/ui';
import { PageHeader } from '../components/shell';
import { Conny } from '../components/brand';
import { ArcadeGame } from './Arcade';

export function GameScreen({ gameId, onBack, onVoiceLab }: { gameId: GameId; onBack: () => void; onVoiceLab: () => void }) {
  const { state, setState, toast, cue } = useApp();
  const game = GAME_BY_ID[gameId];
  const played = Boolean(state.games[gameId]);

  /** Pays the game the first time it is completed; later completions just finish. */
  const finish = useCallback(() => {
    if (played) return;
    const { earnedXp } = completeGame(state, gameId);
    if (!earnedXp) return;
    // completeGame is a no-op for a game already paid, so a repeated call can't pay twice.
    setState((current) => completeGame(current, gameId).next);
    cue('complete');
    toast(`Reto completado: ${game.title}. +${earnedXp} XP`, 'achievement');
  }, [played, state, gameId, setState, cue, toast, game.title]);

  return (
    <div className="page page--game">
      <button className="text-link voicelab-back" onClick={onBack}><ArrowLeft size={14} aria-hidden="true" /> Volver a la ruta</button>
      <PageHeader
        eyebrow={game.arcade ? `Reto digital ${game.number} · ${game.units}` : `Juego ${game.number} · ${game.units} · p. ${game.page}`}
        title={<>{game.title.split(' ')[0]} <em>{game.title.split(' ').slice(1).join(' ')}</em></>}
        description={game.rules}
        action={played ? <Badge tone="teal"><Check size={12} aria-hidden="true" /> Jugado</Badge> : <Badge tone="outline">+50 XP al completar</Badge>}
      />
      {gameId === 'sopa' && <SopaGame onComplete={finish} />}
      {gameId === 'crucigrama' && <CrosswordGame onComplete={finish} />}
      {gameId === 'bingo' && <BingoGame onComplete={finish} />}
      {gameId === 'ruta' && <RouteGame onComplete={finish} onVoiceLab={onVoiceLab} />}
      {(gameId === 'duelo' || gameId === 'dictado' || gameId === 'karaoke') && <ArcadeGame gameId={gameId} onComplete={finish} onExit={onBack} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Juego 1 · Sopa de sonidos                                           */
/* ------------------------------------------------------------------ */

type Cell = [number, number];

const cellKey = (cell: Cell) => `${cell[0]}-${cell[1]}`;

/** Cells from `start` to `end` when they form a horizontal, vertical or diagonal line; null otherwise. */
function lineBetween(start: Cell, end: Cell): Cell[] | null {
  const dRow = end[0] - start[0];
  const dCol = end[1] - start[1];
  if (dRow !== 0 && dCol !== 0 && Math.abs(dRow) !== Math.abs(dCol)) return null;
  const length = Math.max(Math.abs(dRow), Math.abs(dCol));
  return Array.from({ length: length + 1 }, (_, i) => [start[0] + Math.sign(dRow) * i, start[1] + Math.sign(dCol) * i] as Cell);
}

function SopaGame({ onComplete }: { onComplete: () => void }) {
  const { state, speak, cue } = useApp();
  const [found, setFound] = useState<string[]>([]);
  const [start, setStart] = useState<Cell | null>(null);
  const [hover, setHover] = useState<Cell | null>(null);
  const [vowels, setVowels] = useState<Record<string, string>>({});

  const foundCells = useMemo(() => {
    const set = new Set<string>();
    for (const word of SOPA_WORDS) {
      if (!found.includes(word.en)) continue;
      for (let i = 0; i < word.en.length; i += 1) set.add(cellKey([word.start[0] + word.dir[0] * i, word.start[1] + word.dir[1] * i]));
    }
    return set;
  }, [found]);

  const selectionCells = useMemo(() => {
    if (!start || !hover) return new Set<string>();
    const line = lineBetween(start, hover);
    return new Set((line ?? [start]).map(cellKey));
  }, [start, hover]);

  const pickCell = (cell: Cell) => {
    if (!start) {
      setStart(cell);
      setHover(cell);
      return;
    }
    const line = lineBetween(start, cell);
    setStart(null);
    setHover(null);
    // Only straight lines count, like on paper.
    if (!line || line.length < 2) return;
    const text = line.map(([r, c]) => SOPA_GRID[r]?.[c] ?? '').join('');
    const reversed = [...text].reverse().join('');
    const match = SOPA_WORDS.find((word) => (word.en === text || word.en === reversed) && !found.includes(word.en));
    if (match) {
      setFound((current) => [...current, match.en]);
      cue('correct');
      haptic('success', state.settings.haptics);
      speak(match.en.toLowerCase());
    }
  };

  useEffect(() => {
    if (found.length === SOPA_WORDS.length) onComplete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found.length]);

  const byKind = (kind: string) => SOPA_WORDS.filter((word) => word.vowel === kind).map((word) => word.en.toLowerCase());

  return (
    <div className="game-layout">
      <Card className="sopa-board">
        <div className="sopa-scroll">
          <div className="sopa-grid" style={{ '--cols': SOPA_GRID[0].length } as CSSProperties} role="group" aria-label="Sopa de letras, 13 por 13">
            {SOPA_GRID.map((row, r) =>
              row.map((letter, c) => {
                const key = cellKey([r, c]);
                const isStart = Boolean(start && cellKey(start) === key);
                return (
                  <button
                    key={key}
                    className={`sopa-cell ${foundCells.has(key) ? 'is-found' : ''} ${selectionCells.has(key) ? 'is-selecting' : ''} ${isStart ? 'is-start' : ''}`}
                    onClick={() => pickCell([r, c])}
                    onMouseEnter={() => start && setHover([r, c])}
                    onFocus={() => start && setHover([r, c])}
                    aria-pressed={isStart}
                    aria-label={`Fila ${r + 1}, columna ${c + 1}: ${letter}${foundCells.has(key) ? ', parte de una palabra encontrada' : ''}`}
                  >
                    {letter}
                  </button>
                );
              }),
            )}
          </div>
        </div>
        <p className="game-hint" role="status">
          {start ? 'Ahora toca la última letra de la palabra (en línea recta).' : 'Toca la primera letra y luego la última. Horizontal, vertical o diagonal.'}
        </p>
      </Card>

      <Card className="sopa-list">
        <div className="eyebrow">Traduce y busca · {found.length}/{SOPA_WORDS.length}</div>
        <ol>
          {SOPA_WORDS.map((word) => {
            const isFound = found.includes(word.en);
            const entry = WORD_BY_TEXT[word.en.toLowerCase()];
            return (
              <li key={word.en} className={isFound ? 'is-found' : ''}>
                <span className="sopa-list__es">{word.es}</span>
                <span className="sopa-list__en" lang="en">{isFound ? word.en.toLowerCase() : '·····'}</span>
                {isFound && (
                  <>
                    <button className="icon-btn" onClick={() => speak(word.en.toLowerCase())} aria-label={`Escuchar ${word.en.toLowerCase()}`}><Volume2 size={13} /></button>
                    <span className="sopa-list__count" role="radiogroup" aria-label={`Tipo de vocal de ${word.en.toLowerCase()}`}>
                      {VOWEL_KINDS.map((option) => {
                        const picked = vowels[word.en] === option;
                        return (
                          <button
                            key={option}
                            role="radio"
                            aria-checked={picked}
                            className={picked ? (option === word.vowel ? 'is-right' : 'is-wrong') : ''}
                            onClick={() => setVowels((current) => ({ ...current, [word.en]: option }))}
                          >
                            {option}
                            {picked && <span className="visually-hidden">{option === word.vowel ? ' (correcto)' : ' (incorrecto)'}</span>}
                          </button>
                        );
                      })}
                    </span>
                    {entry && <em className="ipa">{entry.ipa}</em>}
                  </>
                )}
              </li>
            );
          })}
        </ol>
        <p className="game-extra"><Sparkles size={13} aria-hidden="true" /> {SOPA_EXTRA}</p>
        {found.length === SOPA_WORDS.length && (
          <div className="game-done" role="status">
            <Conny pose="balloons" className="game-done__conny" decorative /> Las diez palabras encontradas.{' '}
            {VOWEL_KINDS.filter((kind) => byKind(kind).length).map((kind) => `${kind}: ${byKind(kind).join(', ')}`).join(' · ')}.
          </div>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Juego 2 · Crucigrama fónico                                         */
/* ------------------------------------------------------------------ */

type Direction = 'H' | 'V';

function CrosswordGame({ onComplete }: { onComplete: () => void }) {
  const { speak } = useApp();
  const [letters, setLetters] = useState<Record<string, string>>({});
  const [checkedAt, setCheckedAt] = useState(0);
  const [vowels, setVowels] = useState<Record<string, string>>({});
  const [confirmClear, setConfirmClear] = useState(false);
  const direction = useRef<Direction>('H');
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const cells = useMemo(() => {
    const map = new Map<string, { answer: string; number?: number; entries: CrosswordEntry[] }>();
    for (const entry of CROSSWORD) {
      for (let i = 0; i < entry.answer.length; i += 1) {
        const r = entry.row + (entry.dir === 'V' ? i : 0);
        const c = entry.col + (entry.dir === 'H' ? i : 0);
        const key = `${r}-${c}`;
        const existing = map.get(key);
        map.set(key, { answer: entry.answer[i], number: i === 0 ? entry.n : existing?.number, entries: [...(existing?.entries ?? []), entry] });
      }
    }
    return map;
  }, []);

  const uniqueEntries = useMemo(() => {
    const seen = new Set<string>();
    return CROSSWORD.filter((entry) => {
      if (seen.has(entry.answer)) return false;
      seen.add(entry.answer);
      return true;
    });
  }, []);

  const solved = useMemo(() => [...cells.entries()].every(([key, cell]) => (letters[key] ?? '').toUpperCase() === cell.answer), [cells, letters]);
  const vowelsDone = useMemo(() => uniqueEntries.every((entry) => vowels[entry.answer] === entry.vowel), [uniqueEntries, vowels]);
  const complete = solved && vowelsDone;

  useEffect(() => {
    if (complete) onComplete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete]);

  const focusCell = (r: number, c: number) => {
    const element = inputs.current[`${r}-${c}`];
    if (element) {
      element.focus();
      element.select();
      return true;
    }
    return false;
  };

  /** Remember the direction of the word the learner is in (crossings keep the previous one). */
  const onFocusCell = (r: number, c: number) => {
    const cell = cells.get(`${r}-${c}`);
    if (!cell) return;
    const dirs = cell.entries.map((entry) => entry.dir);
    if (!dirs.includes(direction.current)) direction.current = dirs[0];
  };

  const step = (r: number, c: number, forward: boolean) => {
    const delta = forward ? 1 : -1;
    const [dr, dc] = direction.current === 'H' ? [0, delta] : [delta, 0];
    return focusCell(r + dr, c + dc);
  };

  const setLetter = (key: string, value: string, r: number, c: number) => {
    const letter = value.replace(/[^a-z]/gi, '').slice(-1).toUpperCase();
    setLetters((current) => ({ ...current, [key]: letter }));
    if (letter && !step(r, c, true)) {
      // End of the word in this direction: continue in the other one if it goes on.
      direction.current = direction.current === 'H' ? 'V' : 'H';
      if (!step(r, c, true)) direction.current = direction.current === 'H' ? 'V' : 'H';
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>, key: string, r: number, c: number) => {
    const moves: Record<string, [number, number, Direction]> = {
      ArrowRight: [0, 1, 'H'],
      ArrowLeft: [0, -1, 'H'],
      ArrowDown: [1, 0, 'V'],
      ArrowUp: [-1, 0, 'V'],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      direction.current = move[2];
      focusCell(r + move[0], c + move[1]);
      return;
    }
    if (event.key === 'Backspace' && !(letters[key] ?? '')) {
      event.preventDefault();
      step(r, c, false);
    }
  };

  const clueFor = (cell: { entries: CrosswordEntry[] }) =>
    cell.entries.map((entry) => `${entry.n} ${entry.dir === 'H' ? 'horizontal' : 'vertical'}: ${entry.clue}`).join('; ');

  return (
    <div className="game-layout">
      <Card className="crossword-board">
        <div className="crossword-scroll">
          <div className="crossword-grid" style={{ '--cols': CROSSWORD_COLS, '--rows': CROSSWORD_ROWS } as CSSProperties}>
            {Array.from({ length: CROSSWORD_ROWS }).map((_, r) =>
              Array.from({ length: CROSSWORD_COLS }).map((__, c) => {
                const key = `${r}-${c}`;
                const cell = cells.get(key);
                if (!cell) return <span key={key} className="crossword-cell crossword-cell--empty" aria-hidden="true" />;
                const value = letters[key] ?? '';
                const wrong = checkedAt > 0 && Boolean(value) && value !== cell.answer;
                const right = checkedAt > 0 && value === cell.answer;
                return (
                  <span key={key} className={`crossword-cell ${wrong ? 'is-wrong' : ''} ${right ? 'is-right' : ''}`}>
                    {cell.number && <i aria-hidden="true">{cell.number}</i>}
                    <input
                      ref={(element) => {
                        inputs.current[key] = element;
                      }}
                      value={value}
                      maxLength={2}
                      autoCapitalize="characters"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      lang="en"
                      onFocus={() => onFocusCell(r, c)}
                      onChange={(event) => setLetter(key, event.target.value, r, c)}
                      onKeyDown={(event) => onKeyDown(event, key, r, c)}
                      aria-label={`Casilla de ${clueFor(cell)}`}
                      aria-invalid={wrong || undefined}
                    />
                  </span>
                );
              }),
            )}
          </div>
        </div>
        <div className="crossword-actions">
          <Button variant="soft" size="sm" onClick={() => setCheckedAt(Date.now())}>Comprobar</Button>
          {confirmClear ? (
            <span className="crossword-actions__confirm" role="alertdialog" aria-label="Confirmar limpieza">
              ¿Borrar todas las letras?
              <button className="text-link" onClick={() => setConfirmClear(false)}>No</button>
              <button
                className="text-link text-link--danger"
                onClick={() => {
                  setLetters({});
                  setCheckedAt(0);
                  setConfirmClear(false);
                }}
              >
                Sí, borrar
              </button>
            </span>
          ) : (
            <Button variant="ghost" size="sm" icon={<RotateCcw size={14} />} onClick={() => setConfirmClear(true)} disabled={!Object.values(letters).some(Boolean)}>
              Limpiar
            </Button>
          )}
        </div>
        {checkedAt > 0 && !solved && (
          <p className="game-hint" role="status">
            {[...cells.entries()].filter(([key, cell]) => letters[key] && letters[key] !== cell.answer).length} letras por corregir.
          </p>
        )}
      </Card>

      <Card className="crossword-clues">
        <div className="crossword-clues__cols">
          <div>
            <div className="eyebrow">Horizontales</div>
            <ol>
              {CROSSWORD.filter((entry) => entry.dir === 'H').map((entry) => (
                <li key={`${entry.n}H`}><strong>{entry.n}.</strong> {entry.clue} <small>({entry.answer.length})</small></li>
              ))}
            </ol>
          </div>
          <div>
            <div className="eyebrow">Verticales</div>
            <ol>
              {CROSSWORD.filter((entry) => entry.dir === 'V').map((entry) => (
                <li key={`${entry.n}V`}><strong>{entry.n}.</strong> {entry.clue} <small>({entry.answer.length})</small></li>
              ))}
            </ol>
          </div>
        </div>
        <p className="game-extra"><Sparkles size={13} aria-hidden="true" /> En parejas: uno lee la pista en español, el otro responde en inglés sin mirar. Tres segundos por respuesta.</p>

        {solved && !vowelsDone && (
          <div className="crossword-vowels">
            <div className="eyebrow">Fase vocal · marca corta, larga, diptongo o con R para completar el juego</div>
            {uniqueEntries.map((entry) => {
              const picked = vowels[entry.answer];
              return (
                <div key={entry.answer} className="crossword-vowel-row">
                  <button className="text-link" onClick={() => speak(entry.answer.toLowerCase())} aria-label={`Escuchar ${entry.answer.toLowerCase()}`}>
                    <Volume2 size={13} aria-hidden="true" /> <span lang="en">{entry.answer.toLowerCase()}</span>
                  </button>
                  <span role="radiogroup" aria-label={`Tipo de vocal de ${entry.answer.toLowerCase()}`}>
                    {VOWEL_KINDS.map((option) => (
                      <button
                        key={option}
                        role="radio"
                        aria-checked={picked === option}
                        className={picked === option ? (option === entry.vowel ? 'is-right' : 'is-wrong') : ''}
                        onClick={() => setVowels((current) => ({ ...current, [entry.answer]: option }))}
                      >
                        {option}
                        {picked === option && <span className="visually-hidden">{option === entry.vowel ? ' (correcto)' : ' (incorrecto)'}</span>}
                      </button>
                    ))}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {complete && (
          <div className="game-done" role="status">
            <Conny pose="balloons" className="game-done__conny" decorative /> ¡Crucigrama completo! Letras y vocales en su sitio. Léelo entero en voz alta una vez más.
          </div>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Juego 3 · Bingo de sonidos                                          */
/* ------------------------------------------------------------------ */

const LINES: number[][] = [
  [0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15],
  [0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15],
  [0, 5, 10, 15], [3, 6, 9, 12],
];

function BingoGame({ onComplete }: { onComplete: () => void }) {
  const { state, speak, cue } = useApp();
  const [card, setCard] = useState<'A' | 'B' | null>(null);
  const [queue, setQueue] = useState<string[]>([]);
  const [called, setCalled] = useState<string[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [marked, setMarked] = useState<number[]>([]);
  const [misses, setMisses] = useState(0);
  const [won, setWon] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const speakTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (speakTimer.current !== null) window.clearTimeout(speakTimer.current);
  }, []);

  const grid = card === 'A' ? BINGO_CARD_A : BINGO_CARD_B;
  const other = card === 'A' ? BINGO_CARD_B : BINGO_CARD_A;
  const flat = grid.flat();

  const startGame = (choice: 'A' | 'B') => {
    setCard(choice);
    setQueue(shuffle(BINGO_CALLER));
    setCalled([]);
    setMarked([]);
    setMisses(0);
    setWon(false);
    setCurrent(null);
    setRevealed(false);
    setConfirmSwitch(false);
  };

  const callNext = () => {
    if (!queue.length) return;
    const [word, ...rest] = queue;
    setQueue(rest);
    setCurrent(word);
    setRevealed(false);
    setCalled((items) => [...items, word]);
    if (speakTimer.current !== null) window.clearTimeout(speakTimer.current);
    speakTimer.current = window.setTimeout(() => speak(word), 150);
  };

  const markCell = (next: number[]) => {
    setMarked(next);
    if (LINES.some((line) => line.every((cell) => next.includes(cell)))) {
      setWon(true);
      onComplete();
    }
  };

  const mark = (index: number) => {
    if (!current || marked.includes(index) || won) return;
    setRevealed(true);
    if (flat[index] === current) {
      cue('correct');
      haptic('success', state.settings.haptics);
      markCell([...marked, index]);
      return;
    }
    cue('wrong');
    haptic('error', state.settings.haptics);
    setMisses((value) => value + 1);
    // Auto-mark the called cell so a missed word can never deadlock a line.
    const correctIndex = flat.indexOf(current);
    if (correctIndex >= 0 && !marked.includes(correctIndex)) markCell([...marked, correctIndex]);
  };

  const notOnCard = () => {
    if (!current) return;
    setRevealed(true);
    if (!flat.includes(current)) {
      cue('correct');
      return;
    }
    cue('wrong');
    setMisses((value) => value + 1);
    // The word was on the card: mark it so the board stays winnable.
    const correctIndex = flat.indexOf(current);
    if (correctIndex >= 0 && !marked.includes(correctIndex)) markCell([...marked, correctIndex]);
  };

  if (!card) {
    return (
      <div className="game-layout game-layout--single">
        <Card className="bingo-pick">
          <div className="eyebrow">Elige tu cartilla</div>
          <p>
            Las dos cartillas son pares de contraste: la misma casilla tiene <em lang="en">ship</em> en una y <em lang="en">sheep</em> en la otra.
            El locutor (la plataforma) dice una palabra; si está en tu cartilla, la tocas.
          </p>
          <div className="bingo-pick__cards">
            {(['A', 'B'] as const).map((choice) => (
              <button key={choice} className="bingo-pick__card" onClick={() => startGame(choice)}>
                <strong>Cartilla {choice}</strong>
                <span className="bingo-mini" lang="en">
                  {(choice === 'A' ? BINGO_CARD_A : BINGO_CARD_B).flat().map((word) => <i key={word}>{word}</i>)}
                </span>
              </button>
            ))}
          </div>
          <p className="game-extra"><Sparkles size={13} aria-hidden="true" /> Regla de oro: {BINGO_GOLDEN_RULE}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="game-layout">
      <Card className="bingo-board">
        <div className="bingo-board__head">
          <Badge tone="ink">Cartilla {card}</Badge>
          <span>{marked.length} marcadas · {misses} fallos · {called.length}/{BINGO_CALLER.length} llamadas</span>
        </div>
        <div className="bingo-grid" lang="en">
          {flat.map((word, index) => (
            <button
              key={word}
              className={`bingo-cell ${marked.includes(index) ? 'is-marked' : ''}`}
              onClick={() => mark(index)}
              disabled={!current || revealed || won}
              aria-pressed={marked.includes(index)}
            >
              {word}
            </button>
          ))}
        </div>
        {won && (
          <div className="game-done" role="status"><Conny pose="balloons" className="game-done__conny" decorative /> ¡Cuatro en línea! La precisión es el juego.</div>
        )}
      </Card>

      <Card className="bingo-caller">
        <div className="eyebrow">Locutor · 32 palabras</div>
        <div className="bingo-caller__word">
          {current ? (
            <>
              <button className="audio-orb audio-orb--sm" onClick={() => speak(current)} aria-label="Escuchar de nuevo"><Volume2 size={26} /></button>
              <strong className={revealed ? '' : 'is-hidden'} lang="en">{revealed ? current : '• • •'}</strong>
              {revealed && WORD_BY_TEXT[current] && <em className="ipa">{WORD_BY_TEXT[current].ipa}</em>}
            </>
          ) : (
            <p>Pulsa “Empezar”. Escucha, decide y toca la casilla si la tienes.</p>
          )}
        </div>
        <div className="bingo-caller__actions">
          {current && !revealed && (
            <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={notOnCard}>No está en mi cartilla</Button>
          )}
          <Button variant="lime" size="sm" iconRight={<ArrowRight size={14} />} onClick={callNext} disabled={queue.length === 0 || (Boolean(current) && !revealed) || won}>
            {current ? 'Siguiente palabra' : 'Empezar'}
          </Button>
        </div>
        {revealed && current && (
          <p className="bingo-caller__feedback" role="status">
            {flat.includes(current)
              ? <>“<span lang="en">{current}</span>” está en tu cartilla. Su pareja de contraste en la otra: “<span lang="en">{other.flat()[flat.indexOf(current)]}</span>”.</>
              : <>“<span lang="en">{current}</span>” no está en tu cartilla: era la pareja de “<span lang="en">{flat[other.flat().indexOf(current)]}</span>”.</>}
          </p>
        )}
        {called.length > 0 && (
          <div className="bingo-called" lang="en">
            {called.map((word) => <span key={word}>{word}</span>)}
          </div>
        )}
        {confirmSwitch ? (
          <span className="bingo-switch" role="alertdialog" aria-label="Cambiar de cartilla">
            ¿Cambiar de cartilla? Se pierde esta partida.
            <button className="text-link" onClick={() => setConfirmSwitch(false)}>No</button>
            <button className="text-link text-link--danger" onClick={() => setCard(null)}>Sí, cambiar</button>
          </span>
        ) : (
          <button className="text-link" onClick={() => (marked.length && !won ? setConfirmSwitch(true) : setCard(null))}>
            <RotateCcw size={13} aria-hidden="true" /> Cambiar de cartilla
          </button>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Juego 4 · Ruta de la voz                                            */
/* ------------------------------------------------------------------ */

/** Seconds to say the prompt, counted after the model finishes (the book's 3 s assume a live partner). */
const ROUTE_SECONDS = 6;

function RouteGame({ onComplete, onVoiceLab }: { onComplete: () => void; onVoiceLab: () => void }) {
  const { speak, cue } = useApp();
  const [position, setPosition] = useState(0);
  const [coin, setCoin] = useState<'cara' | 'cruz' | null>(null);
  const [pending, setPending] = useState(false);
  const [counting, setCounting] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [timer, setTimer] = useState(0);
  const timeouts = useRef<number[]>([]);
  const last = VOICE_ROUTE.length - 1;
  const cell = VOICE_ROUTE[position];
  const finished = position >= last;

  const later = (callback: () => void, ms: number) => {
    timeouts.current.push(window.setTimeout(callback, ms));
  };

  useEffect(() => () => timeouts.current.forEach((id) => window.clearTimeout(id)), []);

  // The countdown only ticks; running out is handled below, outside the updater.
  useEffect(() => {
    if (!pending || !counting) return;
    const id = window.setInterval(() => setTimer((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(id);
  }, [pending, counting]);

  useEffect(() => {
    if (!pending || !counting || timer > 0) return;
    cue('wrong');
    const back = Math.max(0, position - 1);
    setLog((items) => [...items, `Tiempo agotado en ${String(VOICE_ROUTE[position].cell)} → retrocedo a ${String(VOICE_ROUTE[back].cell)}`]);
    setPosition(back);
    setPending(false);
    setCounting(false);
  }, [pending, counting, timer, position, cue]);

  useEffect(() => {
    if (finished) onComplete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const startCountdown = () => {
    setTimer(ROUTE_SECONDS);
    setCounting(true);
  };

  /** Land on a cell: apply chained effects, then wait for the spoken task. */
  const landOn = (index: number) => {
    const target = VOICE_ROUTE[index];
    setPosition(index);
    setCounting(false);
    if (index >= last) {
      setPending(false);
      return;
    }
    if (target.effect && 'move' in target.effect) {
      const moved = Math.min(last, Math.max(0, index + target.effect.move));
      setLog((items) => [...items, `${target.prompt} → casilla ${String(VOICE_ROUTE[moved].cell)}`]);
      later(() => landOn(moved), 650);
      return;
    }
    if (target.effect && 'skip' in target.effect) {
      setPending(false);
      return;
    }
    setPending(true);
    // The clock starts when the model has been heard (or right away without a model).
    if (target.model) later(() => speak(target.model as string, { onEnd: startCountdown }), 400);
    else startCountdown();
  };

  const flip = () => {
    if (pending || finished) return;
    const result = Math.random() < 0.5 ? 'cara' : 'cruz';
    setCoin(result);
    const steps = result === 'cara' ? 2 : 1;
    const next = Math.min(last, position + steps);
    setLog((items) => [...items, `${result === 'cara' ? 'Cara' : 'Cruz'} → casilla ${String(VOICE_ROUTE[next].cell)}`]);
    landOn(next);
  };

  const resolve = (said: boolean) => {
    setCounting(false);
    setPending(false);
    if (said) {
      cue('correct');
      return;
    }
    cue('wrong');
    const back = Math.max(0, position - 1);
    setPosition(back);
    setLog((items) => [...items, `Dudé → retrocedo a ${String(VOICE_ROUTE[back].cell)}`]);
  };

  const restart = () => {
    timeouts.current.forEach((id) => window.clearTimeout(id));
    timeouts.current = [];
    setPosition(0);
    setCoin(null);
    setPending(false);
    setCounting(false);
    setLog([]);
    setTimer(0);
  };

  return (
    <div className="game-layout">
      <Card className="route-board">
        <ol className="route-track">
          {VOICE_ROUTE.map((item, index) => (
            <li
              key={String(item.cell)}
              className={`route-cell ${index === position ? 'is-here' : ''} ${index < position ? 'is-passed' : ''} ${item.effect ? 'is-special' : ''} ${item.cell === 'SALIDA' || item.cell === 'META' ? 'is-end' : ''}`}
              aria-current={index === position ? 'step' : undefined}
            >
              <i>{item.cell}</i>
              <span>{item.prompt}</span>
            </li>
          ))}
        </ol>
      </Card>

      <Card className="route-panel">
        <div className="eyebrow">Casilla {String(cell.cell)}</div>
        <h3 className="route-panel__prompt">{cell.prompt}</h3>
        {cell.model && (
          <button className="text-link" onClick={() => speak(cell.model as string)}>
            <Volume2 size={13} aria-hidden="true" /> Escuchar modelo: “<span lang="en">{cell.model}</span>”
          </button>
        )}
        {pending ? (
          <div className="route-panel__actions">
            <span className={`route-timer ${counting && timer === 0 ? 'is-over' : ''}`} role="timer" aria-live="off">
              {counting ? `${timer}s` : 'Escucha…'}
            </span>
            {counting && (
              <Button variant="soft" size="sm" icon={<Plus size={14} />} onClick={() => setTimer((value) => value + 5)}>
                Más tiempo
              </Button>
            )}
            <Button variant="lime" size="sm" icon={<Check size={14} />} onClick={() => resolve(true)}>Lo dije en voz alta</Button>
            <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => resolve(false)}>Dudé · retrocedo 1</Button>
          </div>
        ) : finished ? (
          <div className="route-panel__actions">
            <div className="game-done" role="status"><Conny pose="balloons" className="game-done__conny" decorative /> ¡Meta! {VOICE_ROUTE_CLOSING}</div>
            <Button variant="lime" size="sm" icon={<Mic size={14} />} onClick={onVoiceLab}>Grabar mi saludo en el Voice Lab</Button>
            <Button variant="ghost" size="sm" icon={<RotateCcw size={14} />} onClick={restart}>Jugar otra vez</Button>
          </div>
        ) : (
          <div className="route-panel__actions">
            <Button variant="primary" size="sm" icon={<Coins size={14} />} onClick={flip}>Lanzar moneda</Button>
            {coin && <span className="route-coin" role="status">{coin === 'cara' ? 'Cara · avanza 2' : 'Cruz · avanza 1'}</span>}
          </div>
        )}
        {log.length > 0 && (
          <ul className="route-log">
            {log.slice(-6).map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
          </ul>
        )}
        <p className="game-extra">
          <Sparkles size={13} aria-hidden="true" /> En la app tienes {ROUTE_SECONDS} segundos después del modelo (y puedes pedir más). En grupo, la regla del libro es
          tres segundos: si dudas, retrocedes una casilla.
        </p>
      </Card>
    </div>
  );
}
