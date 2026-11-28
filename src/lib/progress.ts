import type { AppState, DynamicLevel, Quest, SoundMastery, VoiceLabEntry } from '../types';
import { ALL_WORDS, POSTER_SOUNDS, SOUND_META, UNITS } from '../data/curriculum';
import { clamp, hashString, localDayKey, seededRandom } from './utils';

/** Passing score for a block exam. */
export const BOSS_PASS_MARK = 70;

/** Shortest recording (seconds) that counts as evidence for each kind of submission. */
export const MIN_EVIDENCE_SECONDS: Record<VoiceLabEntry['kind'], number> = {
  diagnostic: 15,
  unit: 5,
  checkpoint: 15,
  final: 30,
};

/** Whether a Voice Lab entry is valid evidence: its audio was stored and it is long enough. */
export function countsAsEvidence(entry: VoiceLabEntry): boolean {
  return entry.audioSaved !== false && entry.duration >= MIN_EVIDENCE_SECONDS[entry.kind];
}

/** The four games printed in the book (the arcade challenges are digital extras). */
export const BOOK_GAMES = ['sopa', 'crucigrama', 'bingo', 'ruta'];

/**
 * Poster sounds with enough vocabulary (≥3 words, variants included) to build
 * a meaningful practice session: the only ones the app may recommend.
 */
export const PRACTICABLE_SOUNDS = POSTER_SOUNDS.filter((meta) => {
  const sounds = [meta.sound, ...SOUND_META.filter((item) => item.variantOf === meta.sound).map((item) => item.sound)];
  return ALL_WORDS.filter((word) => word.sound && sounds.includes(word.sound)).length >= 3;
}).map((meta) => meta.sound);

/* ------------------------------------------------------------------ */
/*  XP & player level                                                  */
/* ------------------------------------------------------------------ */

export function xpNeededForLevel(level: number): number {
  const n = Math.max(0, level - 1);
  return 150 * n + 20 * n * n;
}

export function levelFromXp(xp: number): { level: number; into: number; needed: number; progress: number } {
  let level = 1;
  while (xpNeededForLevel(level + 1) <= xp) level += 1;
  const base = xpNeededForLevel(level);
  const next = xpNeededForLevel(level + 1);
  const into = xp - base;
  const needed = next - base;
  return { level, into, needed, progress: clamp((into / needed) * 100) };
}

/* ------------------------------------------------------------------ */
/*  Dynamic English level                                              */
/* ------------------------------------------------------------------ */

export const DYNAMIC_LEVELS: DynamicLevel[] = [
  {
    index: 0,
    code: 'Pre-A1',
    name: 'Explorador de sonidos',
    short: 'Explorador',
    description: 'Estás aprendiendo a distinguir los sonidos. Cada intento afina el oído.',
    color: '#8AA8B2',
    min: 0,
    max: 17,
  },
  {
    index: 1,
    code: 'Pre-A1+',
    name: 'Oído despierto',
    short: 'Oído despierto',
    description: 'Ya reconoces varios sonidos. Empieza a notar los contrastes que antes se escapaban.',
    color: '#FFBB23',
    min: 18,
    max: 34,
  },
  {
    index: 2,
    code: 'A1',
    name: 'Navegante de vocales',
    short: 'Navegante',
    description: 'Distingues vocales cortas y largas en contexto. Tu pronunciación gana claridad.',
    color: '#FFBB23',
    min: 35,
    max: 51,
  },
  {
    index: 3,
    code: 'A1+',
    name: 'Arquitecto de sonidos',
    short: 'Arquitecto',
    description: 'Construyes sonidos con intención: labios, lengua y duración trabajan juntos.',
    color: '#FFBB23',
    min: 52,
    max: 68,
  },
  {
    index: 4,
    code: 'A2',
    name: 'Comunicador claro',
    short: 'Comunicador',
    description: 'Tu inglés se entiende con poco esfuerzo. Ahora pulimos acento y naturalidad.',
    color: '#FFBB23',
    min: 69,
    max: 84,
  },
  {
    index: 5,
    code: 'A2+',
    name: 'Acento seguro',
    short: 'Acento seguro',
    description: 'Dominas vocales, consonantes y ritmo. Tu pronunciación es una herramienta, no un obstáculo.',
    color: '#FFBB23',
    min: 85,
    max: 100,
  },
];

export function getDynamicLevel(mastery: Record<string, SoundMastery>): DynamicLevel {
  const scores = POSTER_SOUNDS.map((meta) => mastery[meta.sound]?.score ?? 18);
  const avg = scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : 18;
  return [...DYNAMIC_LEVELS].reverse().find((level) => avg >= level.min) ?? DYNAMIC_LEVELS[0];
}

export function getAverageMastery(mastery: Record<string, SoundMastery>): number {
  const scores = POSTER_SOUNDS.map((meta) => mastery[meta.sound]?.score ?? 18);
  return scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : 0;
}

export function masteryLabel(score: number): string {
  if (score < 20) return 'Nuevo';
  if (score < 45) return 'En progreso';
  if (score < 70) return 'Afinando';
  if (score < 88) return 'Dominado';
  return 'Automático';
}

export function masteryColor(score: number): string {
  if (score < 20) return '#C5D5DA';
  if (score < 45) return '#8AA8B2';
  if (score < 70) return '#FFBB23';
  if (score < 88) return '#1F6F87';
  return '#155266';
}

export function weakSounds(mastery: Record<string, SoundMastery>, limit = 3): string[] {
  return [...PRACTICABLE_SOUNDS]
    .sort((a, b) => (mastery[a]?.score ?? 18) - (mastery[b]?.score ?? 18))
    .slice(0, limit);
}

/* ------------------------------------------------------------------ */
/*  Initial state                                                      */
/* ------------------------------------------------------------------ */

export function createInitialMastery(): Record<string, SoundMastery> {
  return Object.fromEntries(
    SOUND_META.map((meta) => [
      meta.sound,
      { sound: meta.sound, score: 18, attempts: 0, correct: 0, lastSeen: 0, streak: 0 },
    ]),
  );
}

export function createInitialState(): AppState {
  const today = localDayKey();
  return {
    version: 2,
    profile: {
      name: '',
      goal: 150,
      accent: 'en-US',
      route: 'core',
      accessCode: '',
      cohort: '',
      instructor: '',
      consent: false,
      placementDone: false,
      onboarded: false,
    },
    xp: 0,
    gems: 30,
    streak: 0,
    bestStreak: 0,
    lastStudyDay: null,
    freezes: 1,
    mastery: createInitialMastery(),
    units: {},
    mistakes: [],
    daily: {},
    achievements: {},
    questDate: today,
    quests: makeQuests(today),
    settings: { sound: true, haptics: true, translations: true, speed: 0.82 },
    totals: { exercises: 0, correct: 0, sessions: 0, minutes: 0, bestCombo: 0, speaks: 0 },
    challenges: {},
    voiceLab: [],
    games: {},
    bossDone: {},
    inventory: { skins: [], skin: null, boosterUntil: null },
  };
}

/* ------------------------------------------------------------------ */
/*  Daily quests                                                       */
/* ------------------------------------------------------------------ */

interface QuestTemplate {
  id: string;
  label: string;
  hint: string;
  target: number;
  kind: 'sessions' | 'correct' | 'xp' | 'speaks' | 'combo' | 'review';
  reward: number;
}

const QUEST_TEMPLATES: QuestTemplate[] = [
  { id: 'q-session', label: 'Completa una sesión', hint: 'Lección, repaso o práctica', target: 1, kind: 'sessions', reward: 20 },
  { id: 'q-correct', label: 'Acierta 12 ejercicios', hint: 'La precisión también suma', target: 12, kind: 'correct', reward: 25 },
  { id: 'q-xp', label: 'Gana 120 XP', hint: 'Hoy el objetivo es el ritmo', target: 120, kind: 'xp', reward: 20 },
  { id: 'q-speak', label: 'Graba una práctica de voz', hint: 'Tu voz también entrena', target: 1, kind: 'speaks', reward: 20 },
  { id: 'q-combo', label: 'Consigue un combo de 5', hint: 'Cinco aciertos seguidos', target: 5, kind: 'combo', reward: 20 },
  { id: 'q-review', label: 'Repasa 5 palabras difíciles', hint: 'La repetición espaciada funciona', target: 5, kind: 'review', reward: 25 },
];

export function makeQuests(dateKey: string): Quest[] {
  const random = seededRandom(hashString(`quests|${dateKey}`));
  // Seeded shuffle: 3 distinct templates, stable for the whole day.
  const pool = [...QUEST_TEMPLATES];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3).map((template) => ({
    id: template.id,
    label: template.label,
    hint: template.hint,
    target: template.target,
    progress: 0,
    claimed: false,
    reward: template.reward,
  }));
}

export function questKind(id: string): QuestTemplate['kind'] | null {
  return QUEST_TEMPLATES.find((template) => template.id === id)?.kind ?? null;
}

/* ------------------------------------------------------------------ */
/*  Achievement definitions                                            */
/* ------------------------------------------------------------------ */

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  group: 'inicio' | 'racha' | 'dominio' | 'jefes' | 'voz';
  check: (state: AppState, accuracy: number, maxCombo: number) => boolean;
}

const mastered = (state: AppState, sounds: string[]) =>
  sounds.every((sound) => (state.mastery[sound]?.score ?? 0) >= 80);

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-sound',
    name: 'Primer sonido',
    description: 'Completa tu primera sesión.',
    icon: 'spark',
    group: 'inicio',
    check: (state) => state.totals.sessions >= 1,
  },
  {
    id: 'baseline',
    name: 'Línea base',
    description: 'Graba tu diagnóstico inicial de voz.',
    icon: 'mic',
    group: 'voz',
    check: (state) => state.voiceLab.some((entry) => entry.kind === 'diagnostic' && countsAsEvidence(entry)),
  },
  {
    id: 'ten-sessions',
    name: 'Ritmo constante',
    description: 'Completa 10 sesiones.',
    icon: 'repeat',
    group: 'inicio',
    check: (state) => state.totals.sessions >= 10,
  },
  {
    id: 'xp-1000',
    name: 'Mil de XP',
    description: 'Acumula 1,000 XP.',
    icon: 'bolt',
    group: 'inicio',
    check: (state) => state.xp >= 1000,
  },
  {
    id: 'perfect',
    name: 'Oído absoluto',
    description: 'Termina una sesión sin errores.',
    icon: 'target',
    group: 'dominio',
    check: (_state, accuracy) => accuracy === 100,
  },
  {
    id: 'combo-10',
    name: 'En racha',
    description: 'Consigue un combo de 10 aciertos.',
    icon: 'flame',
    group: 'inicio',
    check: (_state, _accuracy, maxCombo) => maxCombo >= 10,
  },
  {
    id: 'streak-3',
    name: 'Tres días',
    description: 'Mantén una racha de 3 días.',
    icon: 'calendar',
    group: 'racha',
    check: (state) => state.streak >= 3,
  },
  {
    id: 'streak-7',
    name: 'Semana sonora',
    description: 'Mantén una racha de 7 días.',
    icon: 'calendar',
    group: 'racha',
    check: (state) => state.streak >= 7,
  },
  {
    id: 'streak-30',
    name: 'Mes de oído',
    description: 'Mantén una racha de 30 días.',
    icon: 'crown',
    group: 'racha',
    check: (state) => state.streak >= 30,
  },
  {
    id: 'short-master',
    name: 'Seis cortas',
    description: 'Domina las seis vocales cortas.',
    icon: 'waves',
    group: 'dominio',
    check: (state) => mastered(state, ['/ɪ/', '/ɛ/', '/æ/', '/ɑ/', '/ʌ/', '/ʊ/']),
  },
  {
    id: 'long-master',
    name: 'Vocales largas',
    description: 'Domina las tres vocales largas: /iː/, /uː/ y /ɔː/.',
    icon: 'waves',
    group: 'dominio',
    check: (state) => mastered(state, ['/iː/', '/uː/', '/ɔː/']),
  },
  {
    id: 'diph-master',
    name: 'Vocales en movimiento',
    description: 'Domina los cinco diptongos: /eɪ/, /aɪ/, /ɔɪ/, /oʊ/ y /aʊ/.',
    icon: 'waves',
    group: 'dominio',
    check: (state) => mastered(state, ['/eɪ/', '/aɪ/', '/ɔɪ/', '/oʊ/', '/aʊ/']),
  },
  {
    id: 'consonant-master',
    name: 'Finales limpios',
    description: 'Domina las oclusivas, F/V/TH y SH/CH/J.',
    icon: 'shield',
    group: 'dominio',
    check: (state) => mastered(state, ['/p/', '/b/', '/t/', '/d/', '/k/', '/ɡ/', '/f/', '/v/', '/θ/', '/ð/', '/ʃ/', '/tʃ/', '/dʒ/']),
  },
  {
    id: 'checkpoint',
    name: 'Mitad de curso',
    description: 'Graba el checkpoint de la Semana 6.',
    icon: 'shield',
    group: 'jefes',
    check: (state) => state.voiceLab.some((entry) => entry.kind === 'checkpoint' && countsAsEvidence(entry)),
  },
  {
    id: 'final-project',
    name: 'ekio Voice Ready',
    description: 'Guarda tu proyecto final de pronunciación.',
    icon: 'crown',
    group: 'jefes',
    check: (state) => state.voiceLab.some((entry) => entry.kind === 'final' && countsAsEvidence(entry)),
  },
  {
    id: 'games-4',
    name: 'Cuatro juegos',
    description: 'Completa los cuatro juegos del libro.',
    icon: 'spark',
    group: 'jefes',
    check: (state) => BOOK_GAMES.every((id) => Boolean(state.games[id])),
  },
  {
    id: 'voice-10',
    name: 'Voz entrenada',
    description: 'Graba 10 prácticas de pronunciación.',
    icon: 'mic',
    group: 'voz',
    check: (state) => state.totals.speaks >= 10,
  },
  {
    id: 'badges-12',
    name: 'Doce insignias',
    description: 'Desbloquea las 12 insignias del libro.',
    icon: 'crown',
    group: 'jefes',
    check: (state) => UNITS.every((unit) => Boolean(state.units[unit.id]?.badgeAt)),
  },
  {
    id: 'explorer',
    name: 'Cartógrafo',
    description: 'Practica al menos una vez los 44 sonidos del póster.',
    icon: 'compass',
    group: 'dominio',
    check: (state) => PRACTICABLE_SOUNDS.every((sound) => (state.mastery[sound]?.attempts ?? 0) > 0),
  },
  {
    id: 'exams-4',
    name: 'Oído certificado',
    description: 'Aprueba los cuatro exámenes de bloque.',
    icon: 'crown',
    group: 'jefes',
    check: (state) => Object.values(state.bossDone).filter((score) => score >= BOSS_PASS_MARK).length >= 4,
  },
];

export function newAchievements(state: AppState, accuracy: number, maxCombo: number): string[] {
  return ACHIEVEMENTS.filter(
    (achievement) => !state.achievements[achievement.id] && achievement.check(state, accuracy, maxCombo),
  ).map((achievement) => achievement.id);
}
