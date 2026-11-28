/**
 * IPA helpers that work on phoneme tokens instead of characters, so an
 * affricate (tʃ), a diphthong (eɪ), a long vowel (iː) or an R-coloured vowel
 * (ɑr) is never split by a replacement or a gap.
 */

const MULTI = new Set(['tʃ', 'dʒ', 'eɪ', 'aɪ', 'ɔɪ', 'aʊ', 'oʊ', 'iː', 'uː', 'ɔː', 'ɑː', 'ɜː']);
/** Vowels that combine with a following r into one R-coloured sound (car, here, care, more). */
const R_VOWELS = new Set(['ɪ', 'ɛ', 'ɑ', 'ɔ', 'ʊ']);
const VOWEL = /[iɪeɛæaɑɒɔoʊuʌəɝɚɜ]/;
const MARK = /[ˈˌ.·‿\s/()\-,]/;

export const isIpaMark = (token: string) => MARK.test(token);

const inner = (sound: string) => sound.replace(/^\/|\/$/g, '');

/** Tokens of a transcription, stress marks and slashes included as separate tokens. */
export function ipaTokens(ipa: string): string[] {
  const chars = [...ipa];
  const tokens: string[] = [];
  let index = 0;
  while (index < chars.length) {
    const char = chars[index];
    const next = chars[index + 1] ?? '';
    if (MARK.test(char)) {
      tokens.push(char);
      index += 1;
      continue;
    }
    // V + r is R-coloured only when the r closes the syllable ("care", not "very").
    if (R_VOWELS.has(char) && next === 'r' && !VOWEL.test(chars[index + 2] ?? '')) {
      tokens.push(`${char}r`);
      index += 2;
      continue;
    }
    if (MULTI.has(char + next)) {
      tokens.push(char + next);
      index += 2;
      continue;
    }
    tokens.push(char);
    index += 1;
  }
  return tokens;
}

/** Phoneme tokens only (no stress marks, slashes or syllable dots). */
export function ipaPhonemes(ipa: string): string[] {
  return ipaTokens(ipa).filter((token) => !isIpaMark(token));
}

/** Position of `sound` (e.g. "/tʃ/" or the two-token "/ɪd/") in the token list, or -1. */
function findSound(tokens: string[], sound: string): { start: number; length: number } {
  const target = ipaPhonemes(inner(sound));
  if (!target.length) return { start: -1, length: 0 };
  for (let start = 0; start + target.length <= tokens.length; start += 1) {
    if (target.every((token, offset) => tokens[start + offset] === token)) return { start, length: target.length };
  }
  return { start: -1, length: 0 };
}

export function ipaHasSound(ipa: string, sound: string): boolean {
  return sound.startsWith('/') && findSound(ipaTokens(ipa), sound).start >= 0;
}

/** Replaces the first occurrence of `sound` with `replacement` (both like "/ɪ/"). Unchanged when absent. */
export function replaceIpaSound(ipa: string, sound: string, replacement: string): string {
  if (!sound.startsWith('/')) return ipa;
  const tokens = ipaTokens(ipa);
  const { start, length } = findSound(tokens, sound);
  if (start < 0) return ipa;
  tokens.splice(start, length, inner(replacement));
  return tokens.join('');
}

/** The transcription with `sound` replaced by a gap, e.g. /___ɛkt/ for /tʃ/ in "checked". */
export function blankIpaSound(ipa: string, sound: string, blank = '___'): string {
  const tokens = ipaTokens(ipa);
  const { start, length } = findSound(tokens, sound);
  if (start < 0) return ipa;
  tokens.splice(start, length, blank);
  return tokens.join('');
}
