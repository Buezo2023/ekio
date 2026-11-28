import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../src/lib/backup.ts';
import { createInitialState } from '../src/lib/progress.ts';

const INVALID = /no es un respaldo válido/;

test('rejects files that are not backups', () => {
  assert.throws(() => parseBackup('not json'), INVALID);
  assert.throws(() => parseBackup('{"hello":1}'), INVALID);
  assert.throws(() => parseBackup('[]'), INVALID);
  assert.throws(() => parseBackup(JSON.stringify({ format: 'wca-phonics-backup', state: { version: 2 } })), INVALID);
  assert.throws(() => parseBackup(JSON.stringify({ ...createInitialState(), version: 1 })), INVALID);
});

test('reads a backup with its recordings; a damaged recording is skipped', async () => {
  const state = createInitialState();
  state.voiceLab = [{ id: 'rec1', kind: 'unit', unitId: 'u01', title: 'Unidad 1', createdAt: Date.now(), duration: 12, evidence: [] }];
  const payload = {
    format: 'wca-phonics-backup',
    formatVersion: 1,
    exportedAt: 123,
    state,
    recordings: {
      rec1: { type: 'audio/webm', data: btoa('abc') },
      broken: { type: 'audio/webm', data: '***' },
      wrongShape: 'nope',
    },
  };
  const contents = parseBackup(JSON.stringify(payload));
  assert.equal(contents.exportedAt, 123);
  assert.equal(contents.state.voiceLab.length, 1);
  assert.equal(await contents.recordings.rec1.text(), 'abc');
  assert.equal(contents.recordings.rec1.type, 'audio/webm');
  assert.deepEqual(Object.keys(contents.recordings), ['rec1']);
});

test('reads an older progress-only file', () => {
  const contents = parseBackup(JSON.stringify(createInitialState()));
  assert.deepEqual(contents.recordings, {});
  assert.equal(contents.exportedAt, null);
});

test('a hand-edited backup is sanitized before it is used', () => {
  const state = { ...createInitialState(), xp: 'NaN', streak: -4, profile: { ...createInitialState().profile, accent: 'en-GB' } };
  const contents = parseBackup(JSON.stringify({ format: 'wca-phonics-backup', state, recordings: {} }));
  assert.equal(contents.state.xp, 0);
  assert.equal(contents.state.streak, 0);
  assert.equal(contents.state.profile.accent, 'en-US');
});
