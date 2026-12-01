import { clamp, levenshtein, normalizeText } from './utils';
import { ALL_PAIRS, ALL_WORDS, SOUND_META } from '../data/curriculum';
import { LEXICON } from './lexicon';
import { ipaPhonemes } from './ipa';

/**
 * Pronunciation-aware similarity for the voice lab.
 *
 * Browser speech recognition returns *spelling*, so a perfectly pronounced word
 * can come back written as a homophone ("eye" for "I", "write" for "right",
 * "two" for "to"). Scoring that spelling with a plain character distance
 * punishes the learner for the recognizer's choice, not for their mouth.
 *
 * The scorer works in three layers, each more precise than the last:
 *
 * 1. True homophones fold to a match — saying either one is correct.
 * 2. When both words are in the curriculum, they are compared phoneme by
 *    phoneme using their IPA, and a *vowel* mismatch costs far more than a
 *    consonant one. That is deliberate: the lab teaches vowels, and every
 *    minimal pair (ship/sheep, cat/cut, full/fool) differs in the vowel, so a
 *    wrong vowel has to score low enough to fail — while an incidental
 *    consonant slip from the recognizer stays forgiving.
 * 3. Anything outside the curriculum falls back to character distance, where
 *    two spellings with the same consonants and different vowel letters
 *    (ship/shop, cat/coat) still count as a vowel slip.
 *
 * Model accent: General American, so the cot–caught merger is accepted (a
 * learner who says "caught" like "cot" is not wrong).
 *
 * Phrases are aligned word by word on top of this, so one shaky word in a
 * sentence no longer tanks the whole score.
 */

/* ------------------------------------------------------------------ */
/*  Homophones                                                         */
/* ------------------------------------------------------------------ */

/**
 * Words that are pronounced identically in standard US/GB English. Only true
 * homophones belong here, never minimal pairs. Heteronyms (read, lead, sow…)
 * are left out on purpose: their pronunciation depends on meaning.
 */
const HOMOPHONE_GROUPS: readonly string[][] = [
  ['i', 'eye', 'aye'],
  ['to', 'too', 'two'],
  ['for', 'four', 'fore'],
  ['no', 'know'],
  ['knot', 'not'],
  ['knows', 'nose'],
  ['right', 'write', 'rite', 'wright'],
  ['sea', 'see'],
  ['be', 'bee'],
  ['by', 'buy', 'bye'],
  ['hour', 'our'],
  ['hole', 'whole'],
  ['son', 'sun'],
  ['one', 'won'],
  ['none', 'nun'],
  ['meat', 'meet', 'mete'],
  ['week', 'weak'],
  ['flower', 'flour'],
  ['their', 'there', "they're"],
  ['your', "you're"],
  ['its', "it's"],
  ['wear', 'where', 'ware'],
  ['here', 'hear'],
  ['heard', 'herd'],
  ['wait', 'weight'],
  ['way', 'weigh'],
  ['would', 'wood'],
  ['new', 'knew'],
  ['blue', 'blew'],
  ['threw', 'through'],
  ['peace', 'piece'],
  ['plain', 'plane'],
  ['pair', 'pear', 'pare'],
  ['bear', 'bare'],
  ['break', 'brake'],
  ['cent', 'scent', 'sent'],
  ['cell', 'sell'],
  ['mail', 'male'],
  ['made', 'maid'],
  ['tail', 'tale'],
  ['sail', 'sale'],
  ['board', 'bored'],
  ['die', 'dye'],
  ['fair', 'fare'],
  ['grate', 'great'],
  ['heal', 'heel', "he'll"],
  ['hi', 'high'],
  ['knight', 'night'],
  ['oar', 'or', 'ore'],
  ['pour', 'pore'],
  ['rain', 'reign', 'rein'],
  ['road', 'rode', 'rowed'],
  ['role', 'roll'],
  ['scene', 'seen'],
  ['sew', 'so'],
  ['some', 'sum'],
  ['stair', 'stare'],
  ['steal', 'steel'],
  ['sweet', 'suite'],
  ['toe', 'tow'],
  ['waist', 'waste'],
  ['weather', 'whether'],
  ['which', 'witch'],
  ['whine', 'wine'],
  ['cereal', 'serial'],
  ['in', 'inn'],
  ['ate', 'eight'],
  ['profit', 'prophet'],
  ['sight', 'site', 'cite'],
  ['principal', 'principle'],
  // Spelling variants the recognizer may return: same word, same sound.
  ['gray', 'grey'],
  ['color', 'colour'],
  ['center', 'centre'],
  ['favorite', 'favourite'],
  ['okay', 'ok'],
];

/** Normalized word -> indices of every homophone group it belongs to. */
const groupsByWord = new Map<string, Set<number>>();
HOMOPHONE_GROUPS.forEach((group, index) => {
  for (const raw of group) {
    const word = normalizeText(raw);
    if (!word) continue;
    const set = groupsByWord.get(word) ?? new Set<number>();
    set.add(index);
    groupsByWord.set(word, set);
  }
});

/** True when two already-normalized words share a homophone group. */
function areHomophones(a: string, b: string): boolean {
  const groupsA = groupsByWord.get(a);
  const groupsB = groupsByWord.get(b);
  if (!groupsA || !groupsB) return false;
  for (const group of groupsA) {
    if (groupsB.has(group)) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/*  Phoneme model                                                      */
/* ------------------------------------------------------------------ */

/** Base characters that start a vowel phoneme (monophthongs + diphthongs). */
const VOWEL_CHARS = new Set([
  'i', 'ɪ', 'e', 'ɛ', 'æ', 'ə', 'ʌ', 'ɜ', 'ɚ', 'ɝ',
  'ɑ', 'ɒ', 'ɔ', 'ʊ', 'u', 'o', 'a', 'y',
]);

/** Markers that carry no sound distinction for scoring. */
const IPA_NOISE = /[/ˈˌˑ.|()[\]\s‿]/g;

const isVowelPhoneme = (token: string): boolean => VOWEL_CHARS.has(token[0]);

/**
 * Split an IPA transcription into comparable phonemes, with the same tokens
 * as the drills: affricates, diphthongs, long vowels and R-coloured vowels
 * (car, more, here) are one phoneme each.
 */
function toPhonemes(ipa: string): string[] {
  return ipaPhonemes(ipa.replace(IPA_NOISE, ''));
}

/**
 * Vowels that General American speakers commonly merge (cot–caught): saying
 * one for the other is accepted, never marked as a slip.
 */
const MERGED_VOWELS = new Set(['ɑ', 'ɑː', 'ɔ', 'ɔː']);

const sameVowelSound = (a: string, b: string): boolean => a === b || (MERGED_VOWELS.has(a) && MERGED_VOWELS.has(b));

const VOWEL_WEIGHT = 1;
const CONSONANT_WEIGHT = 0.5;

const phonemeWeight = (token: string): number => (isVowelPhoneme(token) ? VOWEL_WEIGHT : CONSONANT_WEIGHT);
const sumWeight = (tokens: string[]): number => tokens.reduce((total, token) => total + phonemeWeight(token), 0);

/** Cost of turning phoneme `a` into `b`. Vowel confusions dominate. */
function substitutionCost(a: string, b: string): number {
  if (sameVowelSound(a, b)) return 0;
  const aVowel = isVowelPhoneme(a);
  const bVowel = isVowelPhoneme(b);
  if (aVowel && bVowel) return VOWEL_WEIGHT;
  if (!aVowel && !bVowel) return CONSONANT_WEIGHT;
  return VOWEL_WEIGHT;
}

/** Weighted edit distance between two phoneme sequences. */
function phonemeDistance(a: string[], b: string[]): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = 1; i < rows; i += 1) matrix[i][0] = matrix[i - 1][0] + phonemeWeight(a[i - 1]);
  for (let j = 1; j < cols; j += 1) matrix[0][j] = matrix[0][j - 1] + phonemeWeight(b[j - 1]);
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      matrix[i][j] = Math.min(
        matrix[i - 1][j - 1] + substitutionCost(a[i - 1], b[j - 1]),
        matrix[i - 1][j] + phonemeWeight(a[i - 1]),
        matrix[i][j - 1] + phonemeWeight(b[j - 1]),
      );
    }
  }
  return matrix[a.length][b.length];
}

/** Similarity of two IPA strings, 0..1, or null when it cannot be computed. */
function phonemeSimilarity(ipaA: string, ipaB: string): number | null {
  const a = toPhonemes(ipaA);
  const b = toPhonemes(ipaB);
  if (!a.length || !b.length) return null;
  const denom = Math.max(sumWeight(a), sumWeight(b));
  if (!denom) return null;
  return clamp(1 - phonemeDistance(a, b) / denom, 0, 1);
}

/* ------------------------------------------------------------------ */
/*  Curriculum pronunciation dictionary                                */
/* ------------------------------------------------------------------ */

/**
 * Words a learner aiming at a book word is likely to be heard as: the other
 * half of common minimal pairs that the book itself does not teach.
 */
const CONFUSABLES: Record<string, string> = {
  beat: 'biːt',
  bid: 'bɪd',
  boot: 'buːt',
  bud: 'bʌd',
  cheap: 'tʃiːp',
  coat: 'koʊt',
  cool: 'kuːl',
  cop: 'kɑp',
  cope: 'koʊp',
  cot: 'kɑt',
  court: 'kɔrt',
  fall: 'fɔːl',
  far: 'fɑr',
  feel: 'fiːl',
  feet: 'fiːt',
  fill: 'fɪl',
  fit: 'fɪt',
  foot: 'fʊt',
  free: 'friː',
  fur: 'fɝ',
  heart: 'hɑrt',
  heat: 'hiːt',
  hit: 'hɪt',
  hurt: 'hɝt',
  luck: 'lʌk',
  men: 'mɛn',
  net: 'nɛt',
  nut: 'nʌt',
  port: 'pɔrt',
  pot: 'pɑt',
  sack: 'sæk',
  seek: 'siːk',
  shop: 'ʃɑp',
  shot: 'ʃɑt',
  should: 'ʃʊd',
  shut: 'ʃʌt',
  sick: 'sɪk',
  soak: 'soʊk',
  sock: 'sɑk',
  suck: 'sʌk',
  tank: 'tæŋk',
  walk: 'wɔːk',
  ward: 'wɔrd',
};

/** Normalized word -> General American IPA: the book's words and pairs, the sentence lexicon, the confusables. */
const ipaByWord = new Map<string, string>();
const addIpa = (text: string, ipa: string | undefined) => {
  const key = normalizeText(text);
  if (key && ipa && !ipaByWord.has(key)) ipaByWord.set(key, ipa);
};
for (const word of ALL_WORDS) addIpa(word.word, word.ipa);
for (const pair of ALL_PAIRS) {
  addIpa(pair.a.word, pair.a.ipa);
  addIpa(pair.b.word, pair.b.ipa);
}
for (const [text, forms] of Object.entries(LEXICON)) addIpa(text, Array.isArray(forms) ? forms[0] : forms);
for (const [text, ipa] of Object.entries(CONFUSABLES)) addIpa(text, ipa);

/** Bare vowel phoneme ("iː") -> a short guide word the learner already knows. */
const guideByVowel = new Map<string, string>();
for (const meta of SOUND_META) {
  guideByVowel.set(meta.sound.replace(/\//g, ''), meta.guideWord);
}

const vowelLabel = (phoneme: string): string => {
  const guide = guideByVowel.get(phoneme);
  return guide ? `/${phoneme}/ (como en “${guide}”)` : `/${phoneme}/`;
};

/* ------------------------------------------------------------------ */
/*  Word & phrase similarity                                           */
/* ------------------------------------------------------------------ */

/** Score of a vowel slip in an unknown word: always below the pass mark (60). */
const VOWEL_SLIP = 0.5;

/** Consonant letters in order, doubled letters collapsed: "full" → "fl", "feel" → "fl". */
const consonantSkeleton = (word: string): string => word.replace(/[^a-z]/g, '').replace(/[aeiou]/g, '').replace(/(.)\1+/g, '$1');
const vowelLetters = (word: string): string => word.replace(/[^aeiou]/g, '');

/**
 * Character similarity, the fallback for words outside the dictionary. Same
 * consonants with different vowel letters (ship/shop, cup/cop, cat/coat) is a
 * vowel slip and never passes, however small the spelling change.
 */
function charSimilarity(a: string, b: string): number {
  const plain = clamp(1 - levenshtein(a, b) / Math.max(a.length, b.length), 0, 1);
  const skeleton = consonantSkeleton(a);
  if (skeleton && skeleton === consonantSkeleton(b) && vowelLetters(a) !== vowelLetters(b)) return Math.min(plain, VOWEL_SLIP);
  return plain;
}

/** Similarity of two single normalized words, 0..1. */
function wordSimilarity(a: string, b: string): number {
  if (!a && !b) return 0;
  if (a === b) return 1;
  if (areHomophones(a, b)) return 1;
  const ipaA = ipaByWord.get(a);
  const ipaB = ipaByWord.get(b);
  if (ipaA && ipaB) {
    const phonetic = phonemeSimilarity(ipaA, ipaB);
    if (phonetic !== null) return phonetic;
  }
  return charSimilarity(a, b);
}

/**
 * How close the recognized speech is to the target text, 0..1.
 *
 * Single words use the layered word scorer (homophones, then phonemes, then
 * characters). Phrases are aligned word by word — a substitution costs
 * `1 - wordSimilarity`, so near-right words earn partial credit and a missed
 * word only costs its share.
 */
/** Drops provider event tags such as `[laughs]` and squeezes extra whitespace. */
export function cleanTranscript(text: string): string {
  return text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speechSimilarity(heard: string, target: string): number {
  const h = normalizeText(cleanTranscript(heard));
  const t = normalizeText(cleanTranscript(target));
  if (!h && !t) return 0;
  if (h === t) return 1;

  const heardWords = h ? h.split(' ') : [];
  const targetWords = t ? t.split(' ') : [];
  if (heardWords.length <= 1 && targetWords.length <= 1) {
    return wordSimilarity(h, t);
  }

  const rows = heardWords.length + 1;
  const cols = targetWords.length + 1;
  const matrix = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i += 1) matrix[i][0] = i;
  for (let j = 0; j < cols; j += 1) matrix[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const substitution = matrix[i - 1][j - 1] + (1 - wordSimilarity(heardWords[i - 1], targetWords[j - 1]));
      matrix[i][j] = Math.min(substitution, matrix[i - 1][j] + 1, matrix[i][j - 1] + 1);
    }
  }
  const cost = matrix[heardWords.length][targetWords.length];
  return clamp(1 - cost / Math.max(heardWords.length, targetWords.length), 0, 1);
}

/**
 * A short Spanish hint when the recognizer heard a single vowel swapped for
 * another — the classic minimal-pair slip. Returns null unless the difference
 * is exactly one vowel between two known words, so the advice is always precise
 * (no guesses on complex or out-of-curriculum words).
 */
export function pronunciationHint(heard: string, target: string): string | null {
  const h = normalizeText(heard);
  const t = normalizeText(target);
  if (!h || !t || h === t || areHomophones(h, t)) return null;

  const ipaH = ipaByWord.get(h);
  const ipaT = ipaByWord.get(t);
  if (!ipaH || !ipaT) return null;

  const heardPhonemes = toPhonemes(ipaH);
  const targetPhonemes = toPhonemes(ipaT);
  if (heardPhonemes.length !== targetPhonemes.length) return null;

  let diff = -1;
  for (let i = 0; i < targetPhonemes.length; i += 1) {
    if (heardPhonemes[i] === targetPhonemes[i]) continue;
    if (diff !== -1) return null; // more than one difference: stay quiet
    diff = i;
  }
  if (diff === -1) return null;

  const heardVowel = heardPhonemes[diff];
  const targetVowel = targetPhonemes[diff];
  if (!isVowelPhoneme(heardVowel) || !isVowelPhoneme(targetVowel) || sameVowelSound(heardVowel, targetVowel)) return null;

  return `Tu vocal sonó más como ${vowelLabel(heardVowel)}. Apunta a ${vowelLabel(targetVowel)}.`;
}
