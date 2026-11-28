import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, Exercise, ExerciseResult, SessionConfig, VoiceLabEntry } from '../src/types.ts';
import { BOSS_PASS_MARK, MIN_EVIDENCE_SECONDS, buildSession, commitSession, commitVoiceLab, removeVoiceLabEntry } from '../src/lib/engine.ts';
import { createInitialState } from '../src/lib/progress.ts';
import { displayStreak } from '../src/lib/streak.ts';
import { MODULES, POSTER_SOUNDS, SOUND_META, UNITS } from '../src/data/curriculum.ts';

const studied = (): AppState => {
  const state = createInitialState();
  for (const unit of UNITS) state.units[unit.id] = { unitId: unit.id, stars: 1, bestAccuracy: 80, sessions: 1 };
  return state;
};

const answerAll = (exercises: Exercise[], correct: (index: number) => boolean): ExerciseResult[] =>
  exercises.map((exercise, index) => ({ exerciseId: exercise.id, correct: correct(index), xp: correct(index) ? 10 : 0 }));

test('every exercise has exactly one right answer and distinct options', () => {
  const state = studied();
  for (let round = 0; round < 5; round += 1) {
    for (const unit of UNITS) {
      const exercises = buildSession({ mode: 'lesson', unitId: unit.id, title: unit.title, subtitle: '', count: unit.drills.length }, state);
      assert.ok(exercises.length > 0, `${unit.id} has no exercises`);
      for (const exercise of exercises) {
        if (exercise.type === 'speak' || exercise.type === 'sentence') continue;
        const labels = exercise.options.map((option) => option.label);
        assert.equal(new Set(labels).size, labels.length, `${unit.id} ${exercise.type}: ${labels.join(' | ')}`);
        assert.equal(exercise.options.filter((option) => option.id === exercise.answer).length, 1, `${unit.id} ${exercise.type}`);
      }
    }
  }
});

test('practising a poster sound stays on that sound', () => {
  const state = studied();
  for (const meta of POSTER_SOUNDS) {
    const focus = [meta.sound, ...SOUND_META.filter((item) => item.variantOf === meta.sound).map((item) => item.sound)];
    for (let round = 0; round < 3; round += 1) {
      const exercises = buildSession({ mode: 'practice', sound: meta.sound, title: '', subtitle: '', count: 7 }, state);
      assert.ok(exercises.length >= 5, `${meta.sound}: ${exercises.length} exercises`);
      for (const exercise of exercises) {
        if (exercise.type === 'speak' || exercise.type === 'sentence') continue;
        const onFocus = exercise.pair
          ? focus.includes(exercise.pair.a.sound ?? '') || focus.includes(exercise.pair.b.sound ?? '')
          : focus.includes(exercise.sound);
        assert.ok(onFocus, `${meta.sound}: ${exercise.type} drifted to ${exercise.sound}`);
      }
    }
  }
});

test('a block-exam timeout counts as a wrong answer', () => {
  const state = studied();
  const config: SessionConfig = { mode: 'boss', unitId: MODULES[0].id, title: '', subtitle: '', count: 8 };
  const exercises = buildSession(config, state);
  assert.ok(exercises.length >= 4);
  const results: ExerciseResult[] = exercises.map((exercise, index) =>
    index === 0 ? { exerciseId: exercise.id, correct: true, xp: 10 } : { exerciseId: exercise.id, correct: false, xp: 0, skipped: true, timedOut: true },
  );
  const { summary, next } = commitSession(state, config, exercises, results, 60_000);
  assert.ok(summary.accuracy < BOSS_PASS_MARK, `${summary.accuracy}%`);
  assert.equal(summary.boss?.passed, false);
  assert.equal(next.bossDone[MODULES[0].id], undefined);
});

test('a block exam passes at the pass mark', () => {
  const state = studied();
  const config: SessionConfig = { mode: 'boss', unitId: MODULES[0].id, title: '', subtitle: '', count: 8 };
  const exercises = buildSession(config, state);
  const { summary } = commitSession(state, config, exercises, answerAll(exercises, () => true), 60_000);
  assert.equal(summary.boss?.passed, true);
});

test('voice lab: only stored recordings that are long enough count, and XP is paid once per cooldown', () => {
  const state = createInitialState();
  const entry: VoiceLabEntry = { id: 'v1', kind: 'unit', unitId: 'u01', title: 'Unidad 1', createdAt: Date.now(), duration: MIN_EVIDENCE_SECONDS.unit - 1, evidence: [] };

  const tooShort = commitVoiceLab(state, entry);
  assert.equal(tooShort.earnedXp, 0);
  assert.equal(tooShort.next.units.u01?.voiceLabAt, undefined);

  const unsaved = commitVoiceLab(state, { ...entry, id: 'v2', duration: 30 }, { evidenceSaved: false });
  assert.equal(unsaved.earnedXp, 0);

  const saved = commitVoiceLab(state, { ...entry, id: 'v3', duration: 30 });
  assert.ok(saved.earnedXp > 0);
  assert.ok(saved.next.units.u01?.voiceLabAt);

  const again = commitVoiceLab(saved.next, { ...entry, id: 'v4', duration: 30 });
  assert.equal(again.earnedXp, 0, 'a second take the same day earns no XP');

  const locked = commitVoiceLab(state, { ...entry, id: 'v5', unitId: 'u05', duration: 30 });
  assert.equal(locked.earnedXp, 0, 'a locked unit earns nothing');

  const removed = removeVoiceLabEntry(saved.next, 'v3');
  assert.equal(removed.units.u01?.voiceLabAt, undefined, 'deleting the only evidence withdraws it');
});

test('the streak shown survives gaps covered by freezes only', () => {
  assert.equal(displayStreak({ streak: 5, lastStudyDay: '2026-11-19', freezes: 0 }, '2026-11-20'), 5);
  assert.equal(displayStreak({ streak: 5, lastStudyDay: '2026-11-17', freezes: 0 }, '2026-11-20'), 0);
  assert.equal(displayStreak({ streak: 5, lastStudyDay: '2026-11-17', freezes: 2 }, '2026-11-20'), 5);
  assert.equal(displayStreak({ streak: 0, lastStudyDay: null, freezes: 3 }, '2026-11-20'), 0);
});
