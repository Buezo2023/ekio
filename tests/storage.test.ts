import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

/** In-memory stand-in for the browser's localStorage. */
class MemoryStorage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  clear() {
    this.items.clear();
  }
}

const store = new MemoryStorage();
Object.assign(globalThis, { window: { localStorage: store } });

const { STORAGE_KEY, loadState, parseStoredState, readRestorePoints, sanitizeState, saveSnapshot, saveState } = await import('../src/lib/storage.ts');
const { createInitialState } = await import('../src/lib/progress.ts');
const { localDayKey } = await import('../src/lib/utils.ts');

beforeEach(() => store.clear());

test('rejects anything that is not a version-2 state', () => {
  for (const value of [null, undefined, 'x', 42, [], {}, { version: 1 }, { version: '2' }]) {
    assert.equal(sanitizeState(value), null, JSON.stringify(value));
  }
  assert.equal(parseStoredState('{oops'), null);
  assert.equal(parseStoredState(null), null);
});

test('a malformed import is cleaned field by field instead of breaking the app', () => {
  const initial = createInitialState();
  const state = sanitizeState({
    version: 2,
    xp: 'lots',
    gems: -5,
    streak: 1e12,
    bestStreak: 2,
    profile: { name: 'A'.repeat(500), accent: 'en-GB', goal: 999, route: 'hacker', consent: 'yes' },
    mastery: { '/ɪ/': { score: 400, attempts: -3 }, '/x/': 'bad' },
    units: { u01: { stars: 9, bestAccuracy: 300 }, u02: null },
    mistakes: [{ word: 'ship', due: 'soon' }, { word: '' }, 42],
    daily: { '2026-11-01': { xp: 10 }, yesterday: { xp: 5 } },
    voiceLab: [
      { id: 'a', kind: 'unit', createdAt: 5, duration: 99999 },
      { id: 'b', kind: 'hack', createdAt: 5 },
      { id: 'c', kind: 'unit' },
    ],
    settings: { speed: 9 },
    achievements: { first: 'today', second: 123 },
  });
  assert.ok(state);
  assert.equal(state.xp, 0);
  assert.equal(state.gems, 0);
  assert.equal(state.streak, 100_000);
  assert.equal(state.bestStreak, 100_000);
  assert.equal(state.profile.name.length, 40);
  assert.equal(state.profile.accent, 'en-US');
  assert.equal(state.profile.goal, initial.profile.goal);
  assert.equal(state.profile.route, initial.profile.route);
  assert.equal(state.profile.consent, initial.profile.consent);
  assert.equal(state.mastery['/ɪ/'].score, 100);
  assert.equal(state.mastery['/ɪ/'].attempts, 0);
  assert.equal('/x/' in state.mastery, false);
  assert.equal(state.units.u01.stars, 3);
  assert.equal(state.units.u01.bestAccuracy, 100);
  assert.equal('u02' in state.units, false);
  assert.equal(state.mistakes.length, 1);
  assert.deepEqual(Object.keys(state.daily), ['2026-11-01']);
  assert.equal(state.voiceLab.length, 1);
  assert.equal(state.voiceLab[0].duration, 3600);
  assert.equal(state.settings.speed, 1.1);
  assert.deepEqual(Object.keys(state.achievements), ['second']);
});

test('saving trims the daily history and the review queue', () => {
  const state = createInitialState();
  for (let day = 0; day < 300; day += 1) {
    const date = localDayKey(new Date(Date.now() - day * 86_400_000));
    state.daily[date] = { date, xp: 1, exercises: 1, correct: 1, minutes: 1, sessions: 1 };
  }
  state.mistakes = Array.from({ length: 400 }, (_, index) => ({
    word: `w${index}`,
    ipa: '/x/',
    sound: '/ɪ/',
    unitId: 'u03',
    due: index,
    box: 0,
    lapses: 0,
  }));
  assert.equal(saveState(state), 'ok');
  const saved = JSON.parse(store.getItem(STORAGE_KEY) ?? '{}');
  assert.ok(Object.keys(saved.daily).length <= 121, `${Object.keys(saved.daily).length} days kept`);
  assert.equal(saved.mistakes.length, 250);
  assert.equal(saved.mistakes[0].word, 'w0', 'the most overdue word stays');
});

test('a corrupted save falls back to the previous copy', () => {
  const first = createInitialState();
  first.xp = 10;
  saveState(first);
  const second = createInitialState();
  second.xp = 20;
  saveState(second);
  store.setItem(STORAGE_KEY, '{corrupted');
  assert.equal(loadState()?.xp, 10);
});

test('data from another version is kept aside, never overwritten', () => {
  const old = JSON.stringify({ version: 1, xp: 5 });
  store.setItem(STORAGE_KEY, old);
  assert.equal(loadState(), null);
  assert.equal(store.getItem('wca_phonics_state_incompatible'), old);
});

test('an import leaves a restore point', () => {
  const before = createInitialState();
  before.xp = 77;
  saveSnapshot(before);
  const points = readRestorePoints();
  assert.equal(points[0]?.state.xp, 77);
});
