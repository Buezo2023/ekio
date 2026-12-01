import type { AppState } from '../types';
import { ACCESS_ALPHABET } from './access';
import { ADMIN_CODE_SHA256 } from '../data/admin-code';

/**
 * Administrator mode, on this device only.
 *
 * The app has no server, so this is not a lock: the check runs in the
 * browser, and someone with technical knowledge can skip it (exactly like the
 * student codes). It keeps the owner's tools out of the students' way and
 * lets the owner review every unit without completing them in order.
 *
 * Only a SHA-256 hash of the code ships with the app, never the code.
 * Rotate it with `npm run admin:code` (then rebuild and redeploy).
 */

const PREFIX = 'ADM';
const BODY_LENGTH = 12;

/** Letters and digits of the code, uppercase, without the optional "ADM" prefix. */
export function adminCodeBody(raw: string): string {
  const chars = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return chars.startsWith(PREFIX) ? chars.slice(PREFIX.length) : chars;
}

/** Display form, e.g. "ADM-7Q4M-X9KD-T2PW". */
export function formatAdminCode(body: string): string {
  return `${PREFIX}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

/** Cheap shape check, so ordinary student codes are never hashed. */
export function looksLikeAdminCode(raw: string): boolean {
  const body = adminCodeBody(raw);
  return body.length === BODY_LENGTH && [...body].every((char) => ACCESS_ALPHABET.includes(char));
}

/** A new random code. Its body never starts with "ADM", which would read as the prefix. */
export function makeAdminCode(random: () => number): string {
  for (;;) {
    let body = '';
    for (let index = 0; index < BODY_LENGTH; index += 1) body += ACCESS_ALPHABET[Math.floor(random() * ACCESS_ALPHABET.length)];
    if (!body.startsWith(PREFIX)) return formatAdminCode(body);
  }
}

/** Web Crypto only exists on https pages (and localhost). */
export const adminCheckAvailable = (): boolean => typeof crypto !== 'undefined' && Boolean(crypto.subtle);

export async function hashAdminCode(raw: string): Promise<string> {
  const data = new TextEncoder().encode(`wca-admin:${adminCodeBody(raw)}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function verifyAdminCode(raw: string, expected = ADMIN_CODE_SHA256): Promise<boolean> {
  if (!looksLikeAdminCode(raw) || !adminCheckAvailable()) return false;
  return (await hashAdminCode(raw)) === expected;
}

export const isAdmin = (state: Pick<AppState, 'profile'>): boolean => state.profile.role === 'admin';

/** Admin with "todo desbloqueado" on: every unit, game and block exam is open. */
export const unlocksEverything = (state: Pick<AppState, 'profile'>): boolean => isAdmin(state) && state.profile.unlockAll !== false;

/**
 * Administrator mode belongs to the device: importing a backup never brings
 * it in (a student cannot become admin with a file) and never takes it away.
 */
export function keepDeviceRole(imported: AppState, current: Pick<AppState, 'profile'>): AppState {
  const profile = { ...imported.profile };
  delete profile.wcaAccountId;
  delete profile.role;
  delete profile.unlockAll;
  if (isAdmin(current)) {
    profile.role = 'admin';
    if (current.profile.unlockAll !== undefined) profile.unlockAll = current.profile.unlockAll;
  }
  return { ...imported, profile };
}
