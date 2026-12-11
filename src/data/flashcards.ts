import { ALL_WORDS, WORD_BY_TEXT } from './curriculum.ts';
import { FLASHCARD_CATEGORIES, FLASHCARD_UNITS, FLASHCARD_WORDS } from './flashcards-list.ts';
import type { Word } from '../types';

/**
 * Banco del juego "What is this?": cada palabra con su foto, su significado en español
 * y su categoría. Las palabras se resuelven contra el currículo para que IPA y glosa
 * nunca se desincronicen.
 */
export interface Flashcard extends Word {
  /** Foto 4:3 de `public/img/vocab/`. */
  image: string;
  /** Unidades cuyo "Vocabulario ilustrado" incluye la palabra. */
  units: string[];
  /** Id de la categoría temática (animals, food…). */
  category: string;
}

export interface FlashcardCategory {
  id: string;
  en: string;
  es: string;
  /** Foto de portada del mosaico de categorías. */
  cover: string;
  count: number;
}

/** Glosas de palabras con foto que las unidades no trabajan como fonema. */
const FALLBACK: Record<string, Word> = {
  clock: { word: 'clock', ipa: '/klɑk/', es: 'reloj', sound: '/ɑ/' },
  microphone: { word: 'microphone', ipa: '/ˈmaɪkrəfoʊn/', es: 'micrófono', sound: '/aɪ/' },
  headphones: { word: 'headphones', ipa: '/ˈhɛdfoʊnz/', es: 'audífonos', sound: '/ɛ/' },
  laptop: { word: 'laptop', ipa: '/ˈlæptɑp/', es: 'portátil', sound: '/æ/' },
  star: { word: 'star', ipa: '/stɑr/', es: 'estrella', sound: '/ɑr/' },
  cow: { word: 'cow', ipa: '/kaʊ/', es: 'vaca', sound: '/aʊ/' },
  rabbit: { word: 'rabbit', ipa: '/ˈræbɪt/', es: 'conejo', sound: '/æ/' },
  elephant: { word: 'elephant', ipa: '/ˈɛləfənt/', es: 'elefante', sound: '/ɛ/' },
  apple: { word: 'apple', ipa: '/ˈæpəl/', es: 'manzana', sound: '/æ/' },
  bread: { word: 'bread', ipa: '/brɛd/', es: 'pan', sound: '/ɛ/' },
  egg: { word: 'egg', ipa: '/ɛɡ/', es: 'huevo', sound: '/ɛ/' },
  pizza: { word: 'pizza', ipa: '/ˈpiːtsə/', es: 'pizza', sound: '/iː/' },
  lamp: { word: 'lamp', ipa: '/læmp/', es: 'lámpara', sound: '/æ/' },
  shirt: { word: 'shirt', ipa: '/ʃɝt/', es: 'camisa', sound: '/ɝ/' },
  jacket: { word: 'jacket', ipa: '/ˈdʒækɪt/', es: 'chaqueta', sound: '/æ/' },
  glasses: { word: 'glasses', ipa: '/ˈɡlæsɪz/', es: 'lentes', sound: '/æ/' },
  bike: { word: 'bike', ipa: '/baɪk/', es: 'bicicleta', sound: '/aɪ/' },
  plane: { word: 'plane', ipa: '/pleɪn/', es: 'avión', sound: '/eɪ/' },
  train: { word: 'train', ipa: '/treɪn/', es: 'tren', sound: '/eɪ/' },
  truck: { word: 'truck', ipa: '/trʌk/', es: 'camión', sound: '/ʌ/' },
  flower: { word: 'flower', ipa: '/ˈflaʊɚ/', es: 'flor', sound: '/aʊ/' },
  mountain: { word: 'mountain', ipa: '/ˈmaʊntən/', es: 'montaña', sound: '/aʊ/' },
  keyboard: { word: 'keyboard', ipa: '/ˈkiːbɔrd/', es: 'teclado', sound: '/iː/' },
  printer: { word: 'printer', ipa: '/ˈprɪntɚ/', es: 'impresora', sound: '/ɪ/' },
  notebook: { word: 'notebook', ipa: '/ˈnoʊtbʊk/', es: 'cuaderno', sound: '/oʊ/' },
  hand: { word: 'hand', ipa: '/hænd/', es: 'mano', sound: '/æ/' },
  foot: { word: 'foot', ipa: '/fʊt/', es: 'pie', sound: '/ʊ/' },
  eye: { word: 'eye', ipa: '/aɪ/', es: 'ojo', sound: '/aɪ/' },
  nose: { word: 'nose', ipa: '/noʊz/', es: 'nariz', sound: '/oʊ/' },
  ear: { word: 'ear', ipa: '/ɪr/', es: 'oreja', sound: '/ɪr/' },
};

const withGloss = (word: string): Word | null => {
  const phoneme = ALL_WORDS.find((entry) => entry.word === word && entry.es && entry.sound?.startsWith('/'));
  if (phoneme) return phoneme;
  if (FALLBACK[word]) return FALLBACK[word];
  return WORD_BY_TEXT[word]?.es ? WORD_BY_TEXT[word] : null;
};

const CATEGORY_OF = new Map<string, string>(
  FLASHCARD_CATEGORIES.flatMap((category) => category.words.map((word) => [word, category.id] as const)),
);

export const FLASHCARDS: Flashcard[] = FLASHCARD_WORDS.flatMap((word) => {
  const entry = withGloss(word);
  if (!entry) return [];
  const units = Object.entries(FLASHCARD_UNITS)
    .filter(([, words]) => words.includes(word))
    .map(([unitId]) => unitId);
  return [{ ...entry, image: `/img/vocab/${word}.webp`, units, category: CATEGORY_OF.get(word) ?? 'home' }];
});

const CARD_COUNT = new Map<string, number>();
for (const card of FLASHCARDS) CARD_COUNT.set(card.category, (CARD_COUNT.get(card.category) ?? 0) + 1);

/** Categorías con suficientes fotos para una ronda completa de variedad. */
export const MIN_CATEGORY_CARDS = 6;

export const FLASHCARD_CATEGORY_LIST: FlashcardCategory[] = FLASHCARD_CATEGORIES.map((category) => ({
  id: category.id,
  en: category.en,
  es: category.es,
  cover: `/img/vocab/${category.cover}.webp`,
  count: CARD_COUNT.get(category.id) ?? 0,
})).filter((category) => category.count >= MIN_CATEGORY_CARDS);

/** Cuántas tarjetas juega una ronda. */
export const FLASHCARD_ROUND = 10;
