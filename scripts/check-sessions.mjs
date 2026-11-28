/**
 * Builds thousands of sessions (every unit × route, practice per poster sound,
 * block exams, daily and review sessions) and fails on any broken exercise:
 * answer missing or duplicated, duplicate option labels, malformed IPA, a sound
 * hunt whose answer is not in the sentence, or a timeout that doesn't count.
 *
 *   node --import ./tests/register.mjs scripts/check-sessions.mjs
 */
import { UNITS, MODULES, POSTER_SOUNDS, SOUND_META } from '../src/data/curriculum.ts';
import { buildSession, commitSession } from '../src/lib/engine.ts';
import { createInitialState } from '../src/lib/progress.ts';

const ROUNDS = Number(process.argv[2] ?? 40);
const MALFORMED = /tʃʃ|dʒʒ|ʃʃ|ʒʒ|dʃ|tʒ|ːː|\/\//;
const problems = [];
const counts = {};
let total = 0;

const state = createInitialState();
for (const unit of UNITS) state.units[unit.id] = { unitId: unit.id, stars: 1, bestAccuracy: 80, sessions: 1 };
state.mistakes = [
  { word: 'ship', ipa: '/ʃɪp/', sound: '/ɪ/', unitId: 'u03', due: 0, box: 0, lapses: 1 },
  { word: 'cat', ipa: '/kæt/', sound: '/æ/', unitId: 'u03', due: 0, box: 1, lapses: 1 },
];

function inspect(exercise, where) {
  total += 1;
  counts[exercise.type] = (counts[exercise.type] ?? 0) + 1;
  const fail = (message) => problems.push(`${where} · ${exercise.type} · ${message} · ${exercise.prompt}`);
  if (exercise.type === 'sentence') {
    const tokens = exercise.prompt.replace(/[.,!?;:]/g, '').split(/\s+/).map((token) => token.toLowerCase());
    const required = exercise.answer.split('|').filter(Boolean).map((word) => word.toLowerCase());
    if (!required.length) fail('sound hunt without answer');
    for (const word of required) if (!tokens.includes(word)) fail(`answer "${word}" not in sentence`);
    for (const word of exercise.optionalWords ?? []) if (required.includes(word.toLowerCase())) fail(`"${word}" both required and optional`);
    if (process.env.SHOW_HUNTS && exercise.sentence?.kind === 'target') {
      console.log(`${where} | ${exercise.prompt} | ${exercise.instruction} | → ${exercise.answer} | opcional: ${(exercise.optionalWords ?? []).join(',')}`);
    }
    return;
  }
  if (exercise.type === 'speak') return;
  const labels = exercise.options.map((option) => option.label);
  if (exercise.options.length < 2) fail('fewer than 2 options');
  if (new Set(labels).size !== labels.length) fail(`duplicate labels: ${labels.join(' | ')}`);
  if (exercise.options.filter((option) => option.id === exercise.answer).length !== 1) fail('answer not exactly once');
  for (const label of labels) if (MALFORMED.test(label)) fail(`malformed IPA option ${label}`);
  if (MALFORMED.test(exercise.instruction)) fail(`malformed IPA in instruction ${exercise.instruction}`);
  if (exercise.type === 'odd-one-out' && exercise.audioWord) fail('odd-one-out plays a single word');
  if (exercise.type === 'ed-ending' && !/ed$/i.test(exercise.prompt)) fail('-ed drill on a non -ed word');
}

for (let round = 0; round < ROUNDS; round += 1) {
  for (const route of ['starter', 'core', 'pro']) {
    state.profile.route = route;
    for (const unit of UNITS) {
      const exercises = buildSession({ mode: 'lesson', unitId: unit.id, title: unit.title, subtitle: '', count: unit.drills.length }, state);
      if (!exercises.length) problems.push(`${unit.id} · empty lesson`);
      exercises.forEach((exercise) => inspect(exercise, `${unit.id}/${route}`));
    }
  }
  for (const meta of POSTER_SOUNDS) {
    const exercises = buildSession({ mode: 'practice', sound: meta.sound, title: '', subtitle: '', count: 7 }, state);
    if (!exercises.length) problems.push(`${meta.sound} · empty practice`);
    exercises.forEach((exercise) => inspect(exercise, `practice ${meta.sound}`));
    // Practising one sound must stay on that sound (its variants included).
    const focus = [meta.sound, ...SOUND_META.filter((item) => item.variantOf === meta.sound).map((item) => item.sound)];
    for (const exercise of exercises) {
      if (exercise.type === 'speak' || exercise.type === 'sentence') continue;
      const onFocus = exercise.pair
        ? focus.includes(exercise.pair.a.sound) || focus.includes(exercise.pair.b.sound)
        : focus.includes(exercise.sound);
      if (!onFocus) problems.push(`practice ${meta.sound} · ${exercise.type} drifted to ${exercise.sound} · ${exercise.prompt}`);
    }
    const words = new Set(exercises.map((exercise) => exercise.word?.word).filter(Boolean));
    if (words.size < 3) problems.push(`practice ${meta.sound} · only ${words.size} different words`);
  }
  for (const module of MODULES) buildSession({ mode: 'boss', unitId: module.id, title: '', subtitle: '', count: 8 }, state).forEach((exercise) => inspect(exercise, `boss ${module.id}`));
  buildSession({ mode: 'daily', title: '', subtitle: '', count: 10 }, state).forEach((exercise) => inspect(exercise, 'daily'));
  buildSession({ mode: 'review', title: '', subtitle: '', count: 8 }, state).forEach((exercise) => inspect(exercise, 'review'));
}

// A block-exam timeout is a wrong answer.
const boss = buildSession({ mode: 'boss', unitId: MODULES[0].id, title: '', subtitle: '', count: 8 }, state);
const results = boss.map((exercise, index) => (index === 0 ? { exerciseId: exercise.id, correct: true, xp: 10 } : { exerciseId: exercise.id, correct: false, xp: 0, timedOut: true }));
const { summary } = commitSession(state, { mode: 'boss', unitId: MODULES[0].id, title: '', subtitle: '', count: 8 }, boss, results, 60_000);
if (summary.accuracy > 20 || summary.boss?.passed) problems.push(`boss: 1 correct + ${boss.length - 1} timeouts scored ${summary.accuracy}% (passed: ${summary.boss?.passed})`);

console.log(`${total} exercises · ${Object.entries(counts).map(([type, n]) => `${type}=${n}`).join(' ')}`);
if (problems.length) {
  const unique = [...new Set(problems)];
  console.error(`${unique.length} problems:\n${unique.slice(0, 40).join('\n')}`);
  process.exit(1);
}
console.log('OK: no broken exercises');
