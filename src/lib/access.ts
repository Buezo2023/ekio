/**
 * Student access codes printed in the "Licencia y acceso del estudiante" table
 * of the WCA Phonics Workbook (p.2). Format: WCA-XXXX-XXXX with a check
 * character, so a mistyped code is rejected offline.
 *
 * This is a typo check, not a lock: the algorithm ships with the app, so it
 * cannot stop someone determined from making up a code. Real access control
 * needs a server that validates (and can revoke) each code.
 *
 * Generate codes for a cohort with `npm run codes -- 30 COHORTE`.
 */

export const ACCESS_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const ALPHABET_INDEX = new Map([...ACCESS_ALPHABET].map((char, index) => [char, index]));

const PREFIX = 'WCA';

/**
 * The alphabet never contains I, O, 0 or 1 (they are printed identically in
 * many typefaces), so rewriting them would be a no-op that hides a typo.
 * Instead, detect them and tell the student what the character probably is.
 */
const CONFUSION_HINTS: Record<string, string> = {
  O: 'D o Q',
  '0': 'D o Q',
  I: 'J, L o T',
  '1': 'J, L o T',
};

/** Letters and digits only, uppercase: what the student meant to type. */
const compact = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function accessCodeConfusion(raw: string): string | null {
  const found = [...normalizeAccessCode(raw)].filter((char) => char === 'O' || char === '0' || char === 'I' || char === '1');
  if (!found.length) return null;
  const hints = [...new Set(found.map((char) => CONFUSION_HINTS[char] ?? ''))].filter(Boolean);
  return `Los códigos nunca usan I, O, 1 ni 0. Si ves ${found.join(' ')}, seguramente es ${hints.join(' o ')}.`;
}

/**
 * The code body without the printed prefix. Accepts "WCA-ABCD-EFGH",
 * "abcd efgh" or "WCAABCDEFGH". The input field must not reformat while the
 * student types: inserting "WCA-" on the first keystroke made the student's
 * own "WCA" part of the body.
 */
export function normalizeAccessCode(raw: string): string {
  const chars = compact(raw);
  return chars.startsWith(PREFIX) ? chars.slice(PREFIX.length) : chars;
}

/** FNV-1a hash of the 7-character body → one check character. */
export function checkChar(body7: string): string {
  let hash = 0x811c9dc5;
  [...body7].forEach((char, index) => {
    hash ^= ((ALPHABET_INDEX.get(char) ?? 0) + 1) * (index + 1);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  });
  return ACCESS_ALPHABET[hash % ACCESS_ALPHABET.length];
}

export function isValidAccessCode(raw: string): boolean {
  const body = normalizeAccessCode(raw);
  if (body.length !== 8) return false;
  if ([...body].some((char) => !ALPHABET_INDEX.has(char))) return false;
  // A body made of one repeated character is never issued.
  if (new Set(body.slice(0, 7)).size === 1) return false;
  return checkChar(body.slice(0, 7)) === body[7];
}

/** Canonical display form, e.g. "WCA-ABCD-EFGH" (partial input is shown as typed so far). */
export function formatAccessCode(raw: string): string {
  const body = normalizeAccessCode(raw).slice(0, 8);
  if (!body) return '';
  return body.length <= 4 ? `${PREFIX}-${body}` : `${PREFIX}-${body.slice(0, 4)}-${body.slice(4)}`;
}

export function makeAccessCode(random: () => number = Math.random): string {
  for (;;) {
    let body = '';
    for (let i = 0; i < 7; i += 1) {
      body += ACCESS_ALPHABET[Math.floor(random() * ACCESS_ALPHABET.length)];
    }
    // A body starting with "WCA" would be read as the prefix when typed without it.
    if (body.startsWith(PREFIX) || new Set(body).size === 1) continue;
    return formatAccessCode(body + checkChar(body));
  }
}

/** Instructor / demo code printed in the instructor edition (deterministic). */
export const DEMO_ACCESS_CODE = (() => {
  let seed = 20260101;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return makeAccessCode(random);
})();
