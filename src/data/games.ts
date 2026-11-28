import type { Game, GameId } from '../types';

/* ------------------------------------------------------------------ */
/*  Los 4 juegos del libro                                              */
/* ------------------------------------------------------------------ */

export const GAMES: Game[] = [
  {
    id: 'sopa',
    number: 1,
    title: 'Sopa de sonidos',
    units: 'Unidades 1–3',
    afterUnitId: 'u03',
    rules:
      'Escribe en inglés cada palabra de la lista y búscala en la cuadrícula. Están en horizontal, vertical y diagonal. Al encontrarla, dila en voz alta y marca qué tipo de vocal tiene: corta, larga, diptongo o con R.',
    page: 59,
  },
  {
    id: 'crucigrama',
    number: 2,
    title: 'Crucigrama fónico',
    units: 'Unidades 4–6',
    afterUnitId: 'u06',
    rules:
      'Las pistas están en español; las respuestas se escriben en inglés, una letra por casilla. Al terminar, lee cada palabra en voz alta y marca si su vocal es corta, larga, diptongo o con R.',
    page: 109,
  },
  {
    id: 'bingo',
    number: 3,
    title: 'Bingo de sonidos',
    units: 'Unidades 7–9',
    afterUnitId: 'u09',
    rules:
      'Las dos cartillas son pares de contraste: cada casilla tiene en la otra cartilla una palabra que suena parecido. El locutor dice una palabra; si está en tu cartilla, la tachas. Cuatro en línea gana. Si el locutor no articula bien el sonido, los dos jugadores tachan y nadie gana. La precisión es el juego.',
    page: 157,
  },
  {
    id: 'ruta',
    number: 4,
    title: 'Ruta de la voz',
    units: 'Unidades 10–12',
    afterUnitId: 'u12',
    rules:
      'Juego de cierre. Usa una moneda: cara avanza dos casillas, cruz avanza una. En cada casilla cumples la consigna en voz alta; si dudas más de tres segundos, retrocedes una.',
    page: 201,
  },
  /* ---------------------------------------------------------------- */
  /*  Retos arcade · solo digitales                                    */
  /* ---------------------------------------------------------------- */
  {
    id: 'duelo',
    number: 5,
    title: 'Duelo de pares mínimos',
    units: 'Todas las unidades',
    afterUnitId: 'u03',
    rules:
      'Sesión de 60 segundos: escuchas una palabra y eliges cuál de las dos era. Cada acierto suma y el combo multiplica; fallar resta tres segundos.',
    page: 0,
    arcade: true,
  },
  {
    id: 'dictado',
    number: 6,
    title: 'Dictado relámpago',
    units: 'Todas las unidades',
    afterUnitId: 'u06',
    rules:
      'Escucha y escribe lo que oyes, una palabra a la vez. Ocho palabras por ronda; la ortografía correcta también entrena el oído.',
    page: 0,
    arcade: true,
  },
  {
    id: 'karaoke',
    number: 7,
    title: 'Karaoke fonético',
    units: 'Todas las unidades',
    afterUnitId: 'u09',
    rules:
      'Lee la palabra en voz alta. Si tu navegador tiene reconocimiento de voz, puntúa qué tan cerca quedó lo que entendió (80% o más es una pronunciación clara); si no, te autoevalúas.',
    page: 0,
    arcade: true,
  },
];

export const GAME_BY_ID: Record<GameId, Game> = Object.fromEntries(GAMES.map((game) => [game.id, game])) as Record<GameId, Game>;

/** Digital-only challenges, surfaced in their own map section. */
export const ARCADE_GAMES: Game[] = GAMES.filter((game) => game.arcade);

/* ------------------------------------------------------------------ */
/*  Juego 1 · Sopa de sonidos (p.59) — 13 × 13, exactly as printed      */
/* ------------------------------------------------------------------ */

export const SOPA_GRID: string[][] = [
  ['O', 'M', 'L', 'G', 'M', 'K', 'B', 'S', 'C', 'A', 'K', 'E', 'E'],
  ['F', 'C', 'U', 'O', 'O', 'O', 'W', 'F', 'L', 'I', 'O', 'P', 'F'],
  ['E', 'I', 'T', 'O', 'A', 'G', 'U', 'T', 'S', 'K', 'I', 'M', 'F'],
  ['G', 'T', 'S', 'H', 'U', 'G', 'O', 'S', 'B', 'V', 'R', 'K', 'D'],
  ['U', 'H', 'G', 'H', 'U', 'E', 'L', 'H', 'E', 'T', 'I', 'A', 'K'],
  ['C', 'R', 'Y', 'W', 'G', 'M', 'N', 'I', 'O', 'V', 'R', 'Y', 'F'],
  ['E', 'E', 'L', 'A', 'I', 'T', 'B', 'P', 'M', 'W', 'T', 'M', 'W'],
  ['I', 'E', 'N', 'T', 'B', 'V', 'L', 'H', 'S', 'V', 'V', 'D', 'F'],
  ['H', 'B', 'C', 'C', 'P', 'O', 'C', 'T', 'F', 'N', 'G', 'E', 'O'],
  ['P', 'W', 'W', 'H', 'F', 'P', 'O', 'H', 'C', 'U', 'H', 'G', 'R'],
  ['C', 'U', 'H', 'G', 'O', 'L', 'N', 'K', 'A', 'W', 'K', 'Y', 'B'],
  ['B', 'O', 'A', 'T', 'N', 'P', 'D', 'O', 'S', 'I', 'N', 'B', 'V'],
  ['L', 'K', 'U', 'S', 'D', 'V', 'H', 'C', 'E', 'B', 'R', 'S', 'S'],
];

/** Vowel families used by the games, the same groups as the poster. */
export type VowelKind = 'corta' | 'larga' | 'diptongo' | 'con R';
export const VOWEL_KINDS: VowelKind[] = ['corta', 'larga', 'diptongo', 'con R'];

export interface SopaWord {
  n: number;
  es: string;
  en: string;
  /** Number of sounds the student should count (an R-coloured vowel counts as one, like on the poster). */
  sounds: number;
  vowel: VowelKind;
  start: [number, number];
  dir: [number, number];
}

export const SOPA_WORDS: SopaWord[] = [
  { n: 1, es: 'barco', en: 'SHIP', sounds: 3, vowel: 'corta', start: [3, 7], dir: [1, 0] },
  { n: 2, es: 'silla', en: 'CHAIR', sounds: 2, vowel: 'con R', start: [8, 6], dir: [1, 1] },
  { n: 3, es: 'pulgar', en: 'THUMB', sounds: 3, vowel: 'corta', start: [2, 2], dir: [1, 1] },
  { n: 4, es: 'ratón', en: 'MOUSE', sounds: 3, vowel: 'diptongo', start: [0, 4], dir: [1, 1] },
  { n: 5, es: 'pastel', en: 'CAKE', sounds: 3, vowel: 'diptongo', start: [0, 8], dir: [0, 1] },
  { n: 6, es: 'bote', en: 'BOAT', sounds: 3, vowel: 'diptongo', start: [11, 0], dir: [0, 1] },
  { n: 7, es: 'pez', en: 'FISH', sounds: 3, vowel: 'corta', start: [1, 0], dir: [1, 1] },
  { n: 8, es: 'reloj', en: 'WATCH', sounds: 3, vowel: 'corta', start: [5, 3], dir: [1, 0] },
  { n: 9, es: 'libro', en: 'BOOK', sounds: 3, vowel: 'corta', start: [7, 4], dir: [1, 1] },
  { n: 10, es: 'tres', en: 'THREE', sounds: 3, vowel: 'larga', start: [3, 1], dir: [1, 0] },
];

export const SOPA_EXTRA = 'Reto extra: agrupa las diez palabras por tipo de vocal (corta, larga, diptongo o con R) y grábalas seguidas en el Voice Lab.';

/* ------------------------------------------------------------------ */
/*  Juego 2 · Crucigrama fónico (p.109)                                 */
/*  Same clues and answers as the book; the grid honours every cross.   */
/* ------------------------------------------------------------------ */

export interface CrosswordEntry {
  n: number;
  dir: 'H' | 'V';
  clue: string;
  answer: string;
  row: number;
  col: number;
  vowel: VowelKind;
}

/*
 *  Layout (row, col) — the crossings are the ones printed in the book:
 *  FISH·CHAIR (I) · FISH·SHOE (H) · CAKE·CHAIR (C) · CAKE·MOUSE (E) · THUMB·BOAT (T)
 *  THUMB·MOUSE (U) · THUMB·BANANA (B) · MOON·MOUSE (M) · WATCH·BANANA (A)
 *
 *       0 1 2 3 4 5 6 7 8 9 10
 *   0   . . . . . . . . F . .
 *   1   . . . . . C H A I R .
 *   2   B O A T . A . . S . .
 *   3   . . . H . K . S H O E
 *   4   . M O U S E . . . . .
 *   5   . O . M W . . . . . .
 *   6   . O . B A N A N A . .
 *   7   . N . . T . . . . . .
 *   8   . . . . C . . . . . .
 *   9   . . . . H . . . . . .
 */
export const CROSSWORD: CrosswordEntry[] = [
  { n: 1, dir: 'V', clue: 'pez', answer: 'FISH', row: 0, col: 8, vowel: 'corta' },
  { n: 2, dir: 'H', clue: 'silla', answer: 'CHAIR', row: 1, col: 5, vowel: 'con R' },
  { n: 2, dir: 'V', clue: 'pastel', answer: 'CAKE', row: 1, col: 5, vowel: 'diptongo' },
  { n: 3, dir: 'H', clue: 'bote', answer: 'BOAT', row: 2, col: 0, vowel: 'diptongo' },
  { n: 4, dir: 'V', clue: 'pulgar', answer: 'THUMB', row: 2, col: 3, vowel: 'corta' },
  { n: 5, dir: 'H', clue: 'zapato', answer: 'SHOE', row: 3, col: 7, vowel: 'larga' },
  { n: 6, dir: 'H', clue: 'ratón', answer: 'MOUSE', row: 4, col: 1, vowel: 'diptongo' },
  { n: 6, dir: 'V', clue: 'luna', answer: 'MOON', row: 4, col: 1, vowel: 'larga' },
  { n: 7, dir: 'V', clue: 'reloj', answer: 'WATCH', row: 5, col: 4, vowel: 'corta' },
  { n: 8, dir: 'H', clue: 'plátano', answer: 'BANANA', row: 6, col: 3, vowel: 'corta' },
];

export const CROSSWORD_ROWS = 10;
export const CROSSWORD_COLS = 11;

/* ------------------------------------------------------------------ */
/*  Juego 3 · Bingo de sonidos (p.157)                                  */
/* ------------------------------------------------------------------ */

export const BINGO_CARD_A: string[][] = [
  ['ship', 'chair', 'thumb', 'cup'],
  ['watch', 'cake', 'fish', 'boat'],
  ['dog', 'three', 'shoe', 'book'],
  ['van', 'moon', 'mouse', 'key'],
];

export const BINGO_CARD_B: string[][] = [
  ['sheep', 'share', 'tomb', 'cub'],
  ['wash', 'cat', 'fist', 'box'],
  ['dock', 'tree', 'choose', 'boot'],
  ['fan', 'man', 'moose', 'kit'],
];

export const BINGO_CALLER: string[] = [
  'boat', 'book', 'boot', 'box', 'cake', 'cat', 'chair', 'choose', 'cub', 'cup', 'dock', 'dog', 'fan', 'fish', 'fist', 'key',
  'kit', 'man', 'moon', 'moose', 'mouse', 'share', 'sheep', 'ship', 'shoe', 'three', 'thumb', 'tomb', 'tree', 'van', 'wash', 'watch',
];

export const BINGO_GOLDEN_RULE =
  'Las dos cartillas son pares de contraste. Si el locutor no articula bien el sonido, los dos jugadores tachan y nadie gana. La precisión es el juego.';

/* ------------------------------------------------------------------ */
/*  Juego 4 · Ruta de la voz (p.201)                                    */
/* ------------------------------------------------------------------ */

export interface RouteCell {
  cell: number | 'SALIDA' | 'META';
  prompt: string;
  /** Text the platform can play as a model for this cell, when there is one. */
  model?: string;
  effect?: { move: number } | { skip: true };
}

export const VOICE_ROUTE: RouteCell[] = [
  { cell: 'SALIDA', prompt: 'Di tu nombre y deletréalo' },
  { cell: 1, prompt: 'ship / sheep', model: 'ship' },
  { cell: 2, prompt: 'Saluda a un cliente', model: 'Good morning, World Connect Academy. How may I help you?' },
  { cell: 3, prompt: 'Cuenta los sonidos de "phone"', model: 'phone' },
  { cell: 4, prompt: 'thumb — 3 veces', model: 'thumb' },
  { cell: 5, prompt: 'Pierdes turno: respira', effect: { skip: true } },
  { cell: 6, prompt: 'banana con el acento correcto', model: 'banana' },
  { cell: 7, prompt: 'turn it on unido', model: 'turn it on' },
  { cell: 8, prompt: '/f/ o /v/: fan', model: 'fan' },
  { cell: 9, prompt: 'Avanza 2: buen ritmo', effect: { move: 2 } },
  { cell: 10, prompt: 'Pide repetir con cortesía', model: 'Could you repeat that, please?' },
  { cell: 11, prompt: 'watch / wash', model: 'watch' },
  { cell: 12, prompt: 'Deletrea tu apellido' },
  { cell: 13, prompt: 'cup, cat, back con aire', model: 'cup' },
  { cell: 14, prompt: 'Retrocede 1: vocal corta', effect: { move: -1 } },
  { cell: 15, prompt: 'Una frase con /θ/', model: 'I think so.' },
  { cell: 16, prompt: 'a cup of coffee unido', model: 'a cup of coffee' },
  { cell: 17, prompt: 'Ofrece ayuda al cliente', model: 'How can I assist you today?' },
  { cell: 18, prompt: 'sheep / ship / shape', model: 'sheep' },
  { cell: 19, prompt: 'Transfiere una llamada', model: 'One moment, please. I will transfer you.' },
  { cell: 20, prompt: 'Avanza 3: voz clara', effect: { move: 3 } },
  { cell: 21, prompt: 'Cierra la llamada', model: 'Thank you for calling. Have a good day.' },
  { cell: 22, prompt: 'Tu saludo profesional', model: 'Good afternoon, this is Ana. How may I help you?' },
  { cell: 'META', prompt: 'Graba tu saludo en el Voice Lab' },
];

export const VOICE_ROUTE_CLOSING =
  'Quien llega a la meta graba el saludo completo de atención al cliente y lo guarda como evidencia final. El grupo escucha y da una fortaleza y una corrección a cada compañero.';

/** Extra texts the games play aloud (for the audio build). */
export const GAME_TEXTS: string[] = [
  ...BINGO_CALLER,
  ...SOPA_WORDS.map((word) => word.en.toLowerCase()),
  ...CROSSWORD.map((entry) => entry.answer.toLowerCase()),
  ...VOICE_ROUTE.flatMap((cell) => (cell.model ? [cell.model] : [])),
  'shape',
  'sheep',
  'wash',
  'back',
];
