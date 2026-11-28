import { ALL_WORDS, WORD_BY_TEXT } from './curriculum.ts';
import { FLASHCARD_UNITS, FLASHCARD_WORDS } from './flashcards-list.ts';
import type { Word } from '../types';

/**
 * Deck for the "¿Qué es esto?" image cards: the workbook's illustrated
 * vocabulary with its Spanish meaning and the book's own illustration.
 * Words are resolved against the curriculum so IPA and gloss never drift.
 */
export interface Flashcard extends Word {
  image: string;
  /** Units whose "Vocabulario ilustrado" shows this word. */
  units: string[];
}

/** Glosses for illustrated words that the units do not drill as phonemes. */
const FALLBACK: Record<string, Word> = {
  clock: { word: 'clock', ipa: '/klɑk/', es: 'reloj', sound: '/ɑ/' },
  microphone: { word: 'microphone', ipa: '/ˈmaɪkrəfoʊn/', es: 'micrófono', sound: '/aɪ/' },
  headphones: { word: 'headphones', ipa: '/ˈhɛdfoʊnz/', es: 'audífonos', sound: '/ɛ/' },
  laptop: { word: 'laptop', ipa: '/ˈlæptɑp/', es: 'portátil', sound: '/æ/' },
  star: { word: 'star', ipa: '/stɑr/', es: 'estrella', sound: '/ɑr/' },
};

const withGloss = (word: string): Word | null => {
  const phoneme = ALL_WORDS.find((entry) => entry.word === word && entry.es && entry.sound?.startsWith('/'));
  if (phoneme) return phoneme;
  if (FALLBACK[word]) return FALLBACK[word];
  return WORD_BY_TEXT[word]?.es ? WORD_BY_TEXT[word] : null;
};

export const FLASHCARDS: Flashcard[] = FLASHCARD_WORDS.flatMap((word) => {
  const entry = withGloss(word);
  if (!entry) return [];
  const units = Object.entries(FLASHCARD_UNITS)
    .filter(([, words]) => words.includes(word))
    .map(([unitId]) => unitId);
  return [{ ...entry, image: `/img/book/${word}.webp`, units }];
});

/** How many cards a single round plays. */
export const FLASHCARD_ROUND = 10;
