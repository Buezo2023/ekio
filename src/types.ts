export type Accent = 'en-US' | 'en-GB';

/** Module families of the WCA Phonics Workbook (12 weeks, 4 blocks). */
export type Family = 'foundations' | 'vowels' | 'consonants' | 'prosody';

/** What a unit trains, used to choose exercise recipes and visuals. */
export type UnitKind = 'phonics' | 'mouth' | 'vowel' | 'consonant' | 'stress' | 'intonation' | 'project';

/** Learning routes printed in the book (p.10). */
export type Route = 'starter' | 'core' | 'pro';

export type Screen =
  | 'onboarding'
  | 'home'
  | 'map'
  | 'practice'
  | 'flashcards'
  | 'progress'
  | 'lab'
  | 'voicelab'
  | 'diagnostic'
  | 'poster'
  | 'game'
  | 'admin'
  | 'lesson'
  | 'results';

export type ExerciseType =
  | 'word-ipa'
  | 'ipa-word'
  | 'listen-ipa'
  | 'minimal-pair'
  | 'odd-one-out'
  | 'mouth'
  | 'ipa-fill'
  | 'speak'
  | 'sentence'
  /* Book-specific drills */
  | 'count-sounds'
  | 'syllables'
  | 'sound-idea'
  | 'voiced'
  | 'silent-e'
  | 'ed-ending'
  | 'stress'
  | 'emphasis'
  | 'intonation'
  | 'linking'
  | 'reduction';

export interface Word {
  word: string;
  ipa: string;
  es: string;
  emoji?: string;
  sound?: string;
  /** Syllable split with the strong syllable in capitals, e.g. "ba·NA·na". */
  syllables?: string;
  /** Number of sounds the book counts for the word (letters vs. sounds drills). */
  sounds?: number;
  /** Short teaching note printed next to the word. */
  note?: string;
  /** Text to play when the printed word needs context (e.g. "to record"). */
  audio?: string;
}

export interface Pair {
  a: Word;
  b: Word;
  note?: string;
}

export type SentenceKind = 'target' | 'content' | 'emphasis' | 'intonation' | 'linking' | 'reduction' | 'dialogue' | 'phrase';

export interface Sentence {
  text: string;
  targets: string[];
  es: string;
  kind?: SentenceKind;
  /** ↗ or ↘ for intonation drills. */
  pattern?: '↗' | '↘';
  /** Printed emphasis word for meaning-shift drills. */
  focus?: string;
  /** What the emphasised version means (Spanish). */
  meaning?: string;
  /** Reduced / linked spoken form, e.g. "gonna" or "tur‿non". */
  spoken?: string;
  /** Speaker role for dialogues. */
  role?: string;
}

export type MouthContact = 'bilabial' | 'labiodental' | 'interdental' | 'alveolar' | 'palatal' | 'velar';

export interface MouthSpec {
  jaw: number;
  lips: 'spread' | 'round' | 'neutral';
  tongueX: number;
  tongueY: number;
  tip: string;
  glide?: { x: number; y: number };
  /** Where the tongue or lip touches — gold "punto de contacto" in the workbook legend. */
  contact?: MouthContact;
  /** The air escapes through the nose (m, n, ŋ). */
  nasal?: boolean;
  /** The vocal cords vibrate; derived from the tip text when omitted. */
  voiced?: boolean;
}

/** PROVE step: the Voice Lab challenge printed at the end of every unit. */
export interface Challenge {
  title: string;
  prompt: string;
  steps: string[];
  hashtag?: string;
  /** Suggested recording length, e.g. "30–45 s". */
  duration?: string;
}

/** HEAR step card: one sound with its example and practice words. */
export interface SoundCard {
  ipa: string;
  /** Spanish heading for review cards (Unit 12); the example stays in English and is the one spoken. */
  title?: string;
  example: string;
  note: string;
  practice: string[];
  voiced?: boolean;
}

export interface CanDo {
  objective: string;
  evidence: string;
}

export interface DialogueLine {
  role: string;
  text: string;
  answer?: string;
}

export interface Unit {
  id: string;
  order: number;
  number: number | null;
  week: number;
  moduleId: string;
  family: Family;
  kind: UnitKind;
  title: string;
  titleEs: string;
  subtitle: string;
  badge: string;
  phoneme: string;
  guideWord: string;
  description: string;
  promise: string;
  canDo: CanDo[];
  errors: string;
  hear: { title: string; intro: string; cards: SoundCard[] };
  see: { title: string; intro: string; notes: string[] };
  build: { title: string; intro: string };
  connect: { title: string; intro: string; phrases: Sentence[]; dialogue: DialogueLine[]; wordBank: string[] };
  lmsMission: { title: string; text: string; tags: string[] };
  mouth: MouthSpec;
  keywords: Word[];
  practice: Word[];
  extra: Word[];
  pairs: Pair[];
  sentences: Sentence[];
  challenge: Challenge;
  sounds: string[];
  drills: ExerciseType[];
  /** Game printed right after this unit in the book. */
  gameId?: string;
  isBoss?: boolean;
  bossOf?: string;
}

export interface Module {
  id: string;
  numeral: string;
  title: string;
  kicker: string;
  description: string;
  family: Family;
  color: string;
  soft: string;
  weeks: string;
}

export interface SoundMeta {
  sound: string;
  unitId: string;
  family: Family;
  guideWord: string;
  es: string;
  group: string;
  mouth: MouthSpec;
  color: string;
  voiced?: boolean;
  /**
   * Set when the sound is a variant shown inside another poster tile (e.g. /ɚ/,
   * the unstressed form of /ɝ/). Variants keep their own mastery but are not
   * counted among the 44 poster sounds.
   */
  variantOf?: string;
}

export type GameId = 'sopa' | 'crucigrama' | 'bingo' | 'ruta' | 'duelo' | 'dictado' | 'karaoke';

export interface Game {
  id: GameId;
  number: number;
  title: string;
  units: string;
  afterUnitId: string;
  rules: string;
  page: number;
  /** Digital-only challenges (not printed in the workbook). */
  arcade?: boolean;
}

export interface Option {
  id: string;
  label: string;
  sub?: string;
  ipa?: string;
  sound?: string;
  correct?: boolean;
}

export interface Exercise {
  id: string;
  type: ExerciseType;
  unitId: string;
  sound: string;
  prompt: string;
  instruction: string;
  options: Option[];
  answer: string;
  explanation: string;
  hint: string;
  difficulty: 1 | 2 | 3;
  audioWord?: string;
  /** Played one after another instead of `audioWord` (e.g. every option of "odd one out"). */
  audioSequence?: string[];
  /** Sentence drill: words that are right whether or not they are tapped (their pronunciation varies). */
  optionalWords?: string[];
  word?: Word;
  pair?: Pair;
  sentence?: Sentence;
  speakText?: string;
  speakIpa?: string;
  speakEs?: string;
}

export type SessionMode = 'lesson' | 'review' | 'daily' | 'boss' | 'practice';

export interface SessionConfig {
  mode: SessionMode;
  /** Unit id for lessons; module id for boss sessions. */
  unitId?: string;
  sound?: string;
  title: string;
  subtitle: string;
  count: number;
}

export interface ExerciseResult {
  exerciseId: string;
  correct: boolean;
  xp: number;
  skipped?: boolean;
  /** The block-exam timer ran out: counts as a wrong answer. */
  timedOut?: boolean;
  response?: string;
  speakScore?: number;
}

export interface SessionSummary {
  config: SessionConfig;
  results: ExerciseResult[];
  accuracy: number;
  xp: number;
  gems: number;
  maxCombo: number;
  duration: number;
  stars: number;
  mastery: { sound: string; before: number; after: number }[];
  newAchievements: string[];
  levelBefore: number;
  levelAfter: number;
  /** Set for block exams: module id, whether it was passed and the score. */
  boss?: { moduleId: string; passed: boolean; accuracy: number };
  /** A short, human-readable note about what changed. */
  note: string;
}

export interface UserProfile {
  name: string;
  goal: number;
  accent: Accent;
  route: Route;
  accessCode: string;
  /** Account that verified this device's local learning profile. */
  wcaAccountId?: string;
  cohort: string;
  instructor: string;
  consent: boolean;
  placementDone: boolean;
  onboarded: boolean;
  /** Administrator mode on this device (activated with the admin code; a backup never brings it in). */
  role?: 'student' | 'admin';
  /** Admin only: every unit, game and block exam open. Off = see the app as a student. */
  unlockAll?: boolean;
}

export interface SoundMastery {
  sound: string;
  score: number;
  attempts: number;
  correct: number;
  lastSeen: number;
  streak: number;
}

export interface UnitProgress {
  unitId: string;
  stars: number;
  bestAccuracy: number;
  sessions: number;
  completedAt?: number;
  /** Voice Lab evidence submitted for this unit (timestamp). */
  voiceLabAt?: number;
  /** Badge unlocked (timestamp). */
  badgeAt?: number;
}

/** Metadata of a Voice Lab recording kept in IndexedDB. */
export interface VoiceLabEntry {
  id: string;
  kind: 'diagnostic' | 'unit' | 'checkpoint' | 'final';
  unitId?: string;
  title: string;
  createdAt: number;
  duration: number;
  evidence: string[];
  /** Self-assessment 1–5 per skill (diagnostic / checkpoint / final). */
  selfAssessment?: number[];
  note?: string;
  /** False when the browser refused to store the audio: the entry is kept but does not count as evidence. */
  audioSaved?: boolean;
}

export interface MistakeItem {
  word: string;
  ipa: string;
  sound: string;
  unitId: string;
  due: number;
  box: number;
  lapses: number;
}

export interface DayStats {
  date: string;
  xp: number;
  exercises: number;
  correct: number;
  minutes: number;
  sessions: number;
}

export interface Quest {
  id: string;
  label: string;
  hint: string;
  target: number;
  progress: number;
  claimed: boolean;
  reward: number;
}

export interface Settings {
  sound: boolean;
  haptics: boolean;
  translations: boolean;
  speed: number;
}

/** Gem-shop purchases (digital extras, not printed in the workbook). */
export interface InventoryState {
  /** Owned card skin ids; `null` = default notebook style. */
  skins: string[];
  /** Currently active card skin. */
  skin: string | null;
  /** Timestamp (ms) until the XP booster is active. */
  boosterUntil: number | null;
}

export interface AppState {
  version: number;
  profile: UserProfile;
  xp: number;
  gems: number;
  streak: number;
  bestStreak: number;
  lastStudyDay: string | null;
  freezes: number;
  mastery: Record<string, SoundMastery>;
  units: Record<string, UnitProgress>;
  mistakes: MistakeItem[];
  daily: Record<string, DayStats>;
  achievements: Record<string, number>;
  questDate: string;
  quests: Quest[];
  settings: Settings;
  totals: {
    exercises: number;
    correct: number;
    sessions: number;
    minutes: number;
    bestCombo: number;
    speaks: number;
  };
  challenges: Record<string, number>;
  /** Voice Lab recordings (metadata; audio lives in IndexedDB). */
  voiceLab: VoiceLabEntry[];
  /** Games completed (timestamp by game id). */
  games: Record<string, number>;
  /** Block exams passed: best accuracy (%) by module id. */
  bossDone: Record<string, number>;
  /** Gem-shop inventory. */
  inventory: InventoryState;
  /** Last time a Voice Lab submission paid XP, by `${kind}:${unitId}` (anti-farming cooldown). */
  voiceLabRewards?: Record<string, number>;
  /** Last time the learner downloaded a backup (ms). */
  lastBackupAt?: number | null;
}

export interface DynamicLevel {
  index: number;
  code: string;
  name: string;
  short: string;
  description: string;
  color: string;
  min: number;
  max: number;
}
