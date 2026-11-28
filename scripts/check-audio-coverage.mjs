/**
 * Verifies that every audio reference the exercise engine can produce has a
 * pre-rendered clip (course audio). Builds hundreds of sessions across all units,
 * the adaptive mode and every practice sound, then resolves each spoken text
 * against the generated manifest.
 *
 *   npm run audio:coverage
 */
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });

try {
  const engine = await server.ssrLoadModule('/src/lib/engine.ts');
  const curriculum = await server.ssrLoadModule('/src/data/curriculum.ts');
  const audioFiles = await server.ssrLoadModule('/src/lib/audio-files.ts');
  const { RECORDED_FILES } = await server.ssrLoadModule('/src/data/audio-manifest.ts');

  const { UNITS, SOUND_META } = curriculum;
  const { buildSession } = engine;
  const { audioFile } = audioFiles;

  const state = {
    version: 1,
    xp: 99999,
    gems: 999,
    streak: 10,
    bestStreak: 10,
    lastStudyDay: null,
    questDate: '',
    profile: { name: 'X', onboarded: true, placementDone: true, accent: 'en-US', goal: 150, route: 'core', accessCode: '', cohort: '', instructor: '', consent: true },
    voiceLab: [],
    games: {},
    settings: { sound: true, haptics: true, translations: true, speed: 0.82 },
    units: {},
    mastery: {},
    achievements: {},
    quests: [],
    challenges: {},
    daily: {},
    mistakes: [],
    totals: { sessions: 0, exercises: 0, correct: 0, minutes: 0, speaks: 0, bestCombo: 0 },
    freezes: 1,
  };
  for (const meta of SOUND_META) {
    state.mastery[meta.sound] = { sound: meta.sound, score: 90, attempts: 10, correct: 9, lastSeen: Date.now(), streak: 5 };
  }
  for (const unit of UNITS) state.units[unit.id] = { stars: 3, sessions: 3, bestAccuracy: 95, completions: 3 };

  const configs = [];
  for (const unit of UNITS) configs.push({ mode: 'lesson', unitId: unit.id, count: unit.drills.length });
  for (const meta of SOUND_META) configs.push({ mode: 'practice', sound: meta.sound, count: 7 });
  configs.push({ mode: 'review', count: 8 });
  configs.push({ mode: 'daily', count: 10 });
  // Route variants change difficulty and selection.
  const routes = ['starter', 'core', 'pro'];

  const missing = new Map();
  const noAudio = new Map();
  let exercises = 0;
  let audioRefs = 0;

  const typeCounts = new Map();
  for (let round = 0; round < 60; round += 1) {
    state.profile.route = routes[round % routes.length];
    for (const config of configs) {
      let list = [];
      try {
        list = buildSession(config, state);
        if (config.mode === 'lesson' && list.length < config.count) {
          const key = `short session :: ${config.unitId} ${list.length}/${config.count}`;
          noAudio.set(key, (noAudio.get(key) ?? 0) + 1);
        }
        for (const exercise of list) typeCounts.set(exercise.type, (typeCounts.get(exercise.type) ?? 0) + 1);
      } catch (error) {
        console.log('BUILD FAIL', JSON.stringify(config), error.message);
        continue;
      }
      for (const exercise of list) {
        exercises += 1;
        const text = exercise.type === 'speak' ? exercise.speakText || exercise.audioWord : exercise.audioWord;
        // Odd-one-out plays every option in turn instead of a single word.
        const texts = exercise.audioSequence?.length ? exercise.audioSequence : text ? [text] : [];
        if (!texts.length) {
          if (!['ipa-word', 'mouth'].includes(exercise.type)) {
            const key = `${exercise.type} :: ${String(exercise.prompt).slice(0, 40)}`;
            noAudio.set(key, (noAudio.get(key) ?? 0) + 1);
          }
          continue;
        }
        for (const item of texts) {
          audioRefs += 1;
          if (!audioFile(item)) {
            const key = `${exercise.type} :: ${item}`;
            missing.set(key, (missing.get(key) ?? 0) + 1);
          }
        }
      }
    }
  }

  console.log(`sessions: ${configs.length} configs × 60 rounds`);
  console.log(`exercises: ${exercises} · audio references: ${audioRefs}`);
  console.log(`manifest entries: ${Object.keys(RECORDED_FILES).length}`);
  console.log(`missing recordings: ${missing.size}`);
  for (const [key, count] of [...missing].slice(0, 30)) console.log(`  - ${key} ×${count}`);
  console.log(`exercise types: ${[...typeCounts].map(([type, count]) => `${type}=${count}`).join(' ')}`);
  console.log(`exercises without any audio text: ${noAudio.size}`);
  for (const [key, count] of [...noAudio].slice(0, 20)) console.log(`  - ${key} ×${count}`);

  process.exitCode = missing.size ? 1 : 0;
} finally {
  await server.close();
}
