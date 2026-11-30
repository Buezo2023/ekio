import type {
  AppState,
  DayStats,
  InventoryState,
  MistakeItem,
  Quest,
  Route,
  Settings,
  SoundMastery,
  UnitProgress,
  UserProfile,
  VoiceLabEntry,
} from '../types';
import { createInitialState, makeQuests } from './progress';
import { localDayKey } from './utils';

/** Version 2 = WCA Phonics Workbook curriculum (12 units). Older states are not compatible. */
export const STORAGE_KEY = 'wca_phonics_state_v2';
const BACKUP_KEY = 'wca_phonics_state_v2_backup';
/** Restore point written before an import replaces the progress. */
const SNAPSHOT_KEY = 'wca_phonics_state_v2_snapshot';
const INCOMPATIBLE_KEY = 'wca_phonics_state_incompatible';
const LEGACY_KEYS = ['sonora_state_v1'];

/** Daily history kept: older DayStats entries are pruned on save. */
const DAILY_RETENTION_DAYS = 120;
/** Mistake items kept: the spaced-repetition queue never needs more. */
const MISTAKE_LIMIT = 250;
/** Upper bound for counters: keeps a hand-edited backup from freezing level maths. */
const MAX_COUNTER = 10_000_000;

const GOALS = [50, 100, 150, 250];
const ROUTES: Route[] = ['starter', 'core', 'pro'];
const VOICE_LAB_KINDS: VoiceLabEntry['kind'][] = ['diagnostic', 'unit', 'checkpoint', 'final'];

/* ------------------------------------------------------------------ */
/*  Field validation                                                   */
/* ------------------------------------------------------------------ */

type Loose = Record<string, unknown>;

const isRecord = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value);

const num = (value: unknown, fallback: number, min = 0, max = MAX_COUNTER): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

const int = (value: unknown, fallback: number, min = 0, max = MAX_COUNTER): number => Math.round(num(value, fallback, min, max));

const str = (value: unknown, fallback = '', maxLength = 200): string => (typeof value === 'string' ? value.slice(0, maxLength) : fallback);

const bool = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);

const timestamp = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;

const isDayKey = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Keeps the entries of a record whose value passes `clean`; drops the rest. */
function cleanRecord<T>(value: unknown, clean: (item: unknown, key: string) => T | null): Record<string, T> {
  if (!isRecord(value)) return {};
  const result: Record<string, T> = {};
  for (const [key, item] of Object.entries(value)) {
    const cleaned = clean(item, key);
    if (cleaned !== null) result[key] = cleaned;
  }
  return result;
}

function cleanList<T>(value: unknown, clean: (item: unknown) => T | null, limit = 5000): T[] {
  if (!Array.isArray(value)) return [];
  const result: T[] = [];
  for (const item of value.slice(0, limit)) {
    const cleaned = clean(item);
    if (cleaned !== null) result.push(cleaned);
  }
  return result;
}

function cleanProfile(value: unknown, initial: UserProfile): UserProfile {
  const raw = isRecord(value) ? value : {};
  const profile: UserProfile = {
    name: str(raw.name, initial.name, 40),
    goal: GOALS.includes(raw.goal as number) ? (raw.goal as number) : initial.goal,
    // The course model is General American; British audio is a compare button only.
    accent: 'en-US',
    route: ROUTES.includes(raw.route as Route) ? (raw.route as Route) : initial.route,
    accessCode: str(raw.accessCode, initial.accessCode, 20),
    cohort: str(raw.cohort, initial.cohort, 24),
    instructor: str(raw.instructor, initial.instructor, 40),
    consent: bool(raw.consent, initial.consent),
    placementDone: bool(raw.placementDone, initial.placementDone),
    onboarded: bool(raw.onboarded, initial.onboarded),
  };
  // Kept for this device's own saves; imports drop it (see keepDeviceRole).
  if (typeof raw.wcaAccountId === 'string' && /^[0-9a-f-]{36}$/i.test(raw.wcaAccountId)) {
    profile.wcaAccountId = raw.wcaAccountId;
  }
  if (raw.role === 'admin') profile.role = 'admin';
  if (typeof raw.unlockAll === 'boolean') profile.unlockAll = raw.unlockAll;
  return profile;
}

const cleanMastery = (item: unknown, key: string): SoundMastery | null => {
  if (!isRecord(item)) return null;
  return {
    sound: key,
    score: num(item.score, 18, 0, 100),
    attempts: int(item.attempts, 0),
    correct: int(item.correct, 0),
    lastSeen: num(item.lastSeen, 0),
    streak: int(item.streak, 0),
  };
};

const cleanUnit = (item: unknown, key: string): UnitProgress | null => {
  if (!isRecord(item)) return null;
  const unit: UnitProgress = {
    unitId: key,
    stars: int(item.stars, 0, 0, 3),
    bestAccuracy: num(item.bestAccuracy, 0, 0, 100),
    sessions: int(item.sessions, 0),
  };
  const completedAt = timestamp(item.completedAt);
  const voiceLabAt = timestamp(item.voiceLabAt);
  const badgeAt = timestamp(item.badgeAt);
  if (completedAt) unit.completedAt = completedAt;
  if (voiceLabAt) unit.voiceLabAt = voiceLabAt;
  if (badgeAt) unit.badgeAt = badgeAt;
  return unit;
};

const cleanMistake = (item: unknown): MistakeItem | null => {
  if (!isRecord(item) || typeof item.word !== 'string' || !item.word.trim()) return null;
  return {
    word: str(item.word, '', 80),
    ipa: str(item.ipa, '', 80),
    sound: str(item.sound, '', 20),
    unitId: str(item.unitId, '', 20),
    due: num(item.due, Date.now(), 0, Number.MAX_SAFE_INTEGER),
    box: int(item.box, 0, 0, 4),
    lapses: int(item.lapses, 0),
  };
};

const cleanDay = (item: unknown, key: string): DayStats | null => {
  if (!isDayKey(key) || !isRecord(item)) return null;
  return {
    date: key,
    xp: int(item.xp, 0),
    exercises: int(item.exercises, 0),
    correct: int(item.correct, 0),
    minutes: int(item.minutes, 0),
    sessions: int(item.sessions, 0),
  };
};

const cleanQuest = (item: unknown): Quest | null => {
  if (!isRecord(item) || typeof item.id !== 'string') return null;
  return {
    id: item.id,
    label: str(item.label, '', 80),
    hint: str(item.hint, '', 120),
    target: int(item.target, 1, 1),
    progress: int(item.progress, 0),
    claimed: bool(item.claimed, false),
    reward: int(item.reward, 0, 0, 1000),
  };
};

const cleanVoiceLabEntry = (item: unknown): VoiceLabEntry | null => {
  if (!isRecord(item) || typeof item.id !== 'string' || !VOICE_LAB_KINDS.includes(item.kind as VoiceLabEntry['kind'])) return null;
  const createdAt = timestamp(item.createdAt);
  if (!createdAt) return null;
  const entry: VoiceLabEntry = {
    id: item.id.slice(0, 80),
    kind: item.kind as VoiceLabEntry['kind'],
    title: str(item.title, 'Entrega del Voice Lab', 160),
    createdAt,
    duration: num(item.duration, 0, 0, 3600),
    evidence: cleanList(item.evidence, (value) => (typeof value === 'string' ? value.slice(0, 300) : null), 40),
  };
  if (typeof item.unitId === 'string') entry.unitId = item.unitId.slice(0, 20);
  if (Array.isArray(item.selfAssessment)) entry.selfAssessment = cleanList(item.selfAssessment, (value) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(5, Math.max(0, Math.round(value))) : null), 10);
  if (typeof item.note === 'string') entry.note = item.note.slice(0, 4000);
  if (typeof item.audioSaved === 'boolean') entry.audioSaved = item.audioSaved;
  return entry;
};

const cleanTimestampMap = (value: unknown) => cleanRecord(value, (item) => timestamp(item) ?? null);

function cleanSettings(value: unknown, initial: Settings): Settings {
  const raw = isRecord(value) ? value : {};
  return {
    sound: bool(raw.sound, initial.sound),
    haptics: bool(raw.haptics, initial.haptics),
    translations: bool(raw.translations, initial.translations),
    speed: num(raw.speed, initial.speed, 0.6, 1.1),
  };
}

function cleanInventory(value: unknown): InventoryState {
  const raw = isRecord(value) ? value : {};
  return {
    skins: cleanList(raw.skins, (item) => (typeof item === 'string' ? item.slice(0, 40) : null), 50),
    skin: typeof raw.skin === 'string' ? raw.skin.slice(0, 40) : null,
    boosterUntil: timestamp(raw.boosterUntil) ?? null,
  };
}

/**
 * Turns anything that claims to be a version-2 state (localStorage, another
 * tab, an imported backup) into a well-formed AppState: every field is type
 * checked, out-of-range numbers are clamped and malformed entries dropped, so
 * no screen can crash on persisted data.
 */
export function sanitizeState(parsed: unknown): AppState | null {
  if (!isRecord(parsed) || parsed.version !== 2) return null;
  const initial = createInitialState();
  const today = localDayKey();
  const totals = isRecord(parsed.totals) ? parsed.totals : {};
  const questDate = isDayKey(parsed.questDate) ? parsed.questDate : today;
  const quests = cleanList(parsed.quests, cleanQuest, 10);
  const state: AppState = {
    version: 2,
    profile: cleanProfile(parsed.profile, initial.profile),
    xp: int(parsed.xp, 0),
    gems: int(parsed.gems, initial.gems),
    streak: int(parsed.streak, 0, 0, 100_000),
    bestStreak: int(parsed.bestStreak, 0, 0, 100_000),
    lastStudyDay: isDayKey(parsed.lastStudyDay) ? parsed.lastStudyDay : null,
    freezes: int(parsed.freezes, initial.freezes, 0, 99),
    mastery: { ...initial.mastery, ...cleanRecord(parsed.mastery, cleanMastery) },
    units: cleanRecord(parsed.units, cleanUnit),
    mistakes: cleanList(parsed.mistakes, cleanMistake),
    daily: cleanRecord(parsed.daily, cleanDay),
    achievements: cleanTimestampMap(parsed.achievements),
    questDate: today,
    quests: questDate === today && quests.length ? quests : makeQuests(today),
    settings: cleanSettings(parsed.settings, initial.settings),
    totals: {
      exercises: int(totals.exercises, 0),
      correct: int(totals.correct, 0),
      sessions: int(totals.sessions, 0),
      minutes: int(totals.minutes, 0),
      bestCombo: int(totals.bestCombo, 0),
      speaks: int(totals.speaks, 0),
    },
    challenges: cleanTimestampMap(parsed.challenges),
    voiceLab: cleanList(parsed.voiceLab, cleanVoiceLabEntry, 500),
    games: cleanTimestampMap(parsed.games),
    bossDone: cleanRecord(parsed.bossDone, (item) => (typeof item === 'number' && Number.isFinite(item) ? Math.min(100, Math.max(0, item)) : null)),
    inventory: cleanInventory(parsed.inventory),
    voiceLabRewards: cleanTimestampMap(parsed.voiceLabRewards),
    lastBackupAt: timestamp(parsed.lastBackupAt) ?? null,
  };
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  return state;
}

/* ------------------------------------------------------------------ */
/*  Persistence                                                        */
/* ------------------------------------------------------------------ */

/** Trim unbounded collections (daily history, mistakes) before persisting. */
function prune(state: AppState): AppState {
  const cutoff = localDayKey(new Date(Date.now() - DAILY_RETENTION_DAYS * 86_400_000));
  let daily = state.daily;
  const dailyKeys = Object.keys(daily);
  if (dailyKeys.length > DAILY_RETENTION_DAYS) {
    daily = Object.fromEntries(dailyKeys.filter((key) => key >= cutoff).map((key) => [key, daily[key]]));
  }
  let mistakes = state.mistakes;
  if (mistakes.length > MISTAKE_LIMIT) {
    // Keep the words that most need review: learned items (top box, not due)
    // go first, then the ones due latest. The most overdue words always stay.
    const now = Date.now();
    const learned = (item: MistakeItem) => (item.box >= 4 && item.due > now ? 1 : 0);
    mistakes = [...mistakes].sort((a, b) => learned(a) - learned(b) || a.due - b.due).slice(0, MISTAKE_LIMIT);
  }
  if (daily === state.daily && mistakes === state.mistakes) return state;
  return { ...state, daily, mistakes };
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Parses a stored JSON string; null when it is not a usable version-2 state. */
export function parseStoredState(raw: string | null): AppState | null {
  if (!raw) return null;
  try {
    return sanitizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function loadState(): AppState | null {
  const store = storage();
  if (!store) return null;
  try {
    for (const key of LEGACY_KEYS) store.removeItem(key);
    const raw = store.getItem(STORAGE_KEY);
    const primary = parseStoredState(raw);
    if (primary) return primary;
    const backup = parseStoredState(store.getItem(BACKUP_KEY));
    if (backup) return backup;
    // Unreadable or from another version: keep a copy before a fresh state overwrites it.
    if (raw && !store.getItem(INCOMPATIBLE_KEY)) store.setItem(INCOMPATIBLE_KEY, raw);
    return null;
  } catch {
    return null;
  }
}

export type SaveOutcome = 'ok' | 'quota';

/**
 * Persist the state, keeping a one-generation backup so a partially written
 * save can never destroy the learner's progress. Returns `quota` when the
 * browser refused the write (storage full or disabled).
 */
export function saveState(state: AppState): SaveOutcome {
  const store = storage();
  if (!store) return 'quota';
  try {
    const previous = store.getItem(STORAGE_KEY);
    if (previous) store.setItem(BACKUP_KEY, previous);
    store.setItem(STORAGE_KEY, JSON.stringify(prune(state)));
    return 'ok';
  } catch {
    // Storage may be full or disabled; the session still works in memory.
    return 'quota';
  }
}

/** Restore point taken before an import replaces everything. */
export function saveSnapshot(state: AppState): void {
  try {
    storage()?.setItem(SNAPSHOT_KEY, JSON.stringify(state));
  } catch {
    // Best effort: the import confirmation already warned the learner.
  }
}

/** Raw copies kept on this device, newest restore point first (used by the recovery screen). */
export function readRestorePoints(): { key: string; label: string; state: AppState }[] {
  const store = storage();
  if (!store) return [];
  const points: { key: string; label: string; state: AppState }[] = [];
  for (const [key, label] of [
    [SNAPSHOT_KEY, 'Estado anterior a tu última importación'],
    [BACKUP_KEY, 'Copia automática anterior'],
  ] as const) {
    const state = parseStoredState(store.getItem(key));
    if (state) points.push({ key, label, state });
  }
  return points;
}

/** Everything the app stored, for a manual download when the app cannot start. */
export function rawStoredData(): Record<string, string | null> {
  const store = storage();
  if (!store) return {};
  return Object.fromEntries(
    [STORAGE_KEY, BACKUP_KEY, SNAPSHOT_KEY, INCOMPATIBLE_KEY].map((key) => [key, store.getItem(key)]),
  );
}

export function replaceStoredState(state: AppState): void {
  const store = storage();
  if (!store) return;
  store.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function clearState() {
  const store = storage();
  if (!store) return;
  store.removeItem(STORAGE_KEY);
  store.removeItem(BACKUP_KEY);
}
