import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState } from '../src/types.ts';
import { ADMIN_CODE_SHA256 } from '../src/data/admin-code.ts';
import { hashAdminCode, isAdmin, keepDeviceRole, looksLikeAdminCode, makeAdminCode, unlocksEverything, verifyAdminCode } from '../src/lib/admin.ts';
import { bossReady, isUnitUnlocked } from '../src/lib/engine.ts';
import { createInitialState } from '../src/lib/progress.ts';
import { buildReportHtml, certificationStatus } from '../src/lib/report.ts';
import { sanitizeState } from '../src/lib/storage.ts';

const seeded = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

const asAdmin = (unlockAll?: boolean): AppState => {
  const state = createInitialState();
  state.profile = { ...state.profile, role: 'admin', ...(unlockAll === undefined ? {} : { unlockAll }) };
  return state;
};

test('a code has been generated and only its hash ships with the app', () => {
  assert.match(ADMIN_CODE_SHA256, /^[0-9a-f]{64}$/);
});

test('generated admin codes have the expected shape and verify against their own hash', async () => {
  const random = seeded(42);
  for (let index = 0; index < 200; index += 1) {
    const code = makeAdminCode(random);
    assert.match(code, /^ADM-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.equal(code.slice(4, 7) === 'ADM', false, code);
    assert.equal(looksLikeAdminCode(code), true);
  }
  const code = makeAdminCode(random);
  const hash = await hashAdminCode(code);
  assert.equal(await verifyAdminCode(code, hash), true);
  assert.equal(await verifyAdminCode(code.toLowerCase().replace(/-/g, ' '), hash), true, 'case and separators do not matter');
  assert.equal(await verifyAdminCode(code.slice(4), hash), true, 'the ADM prefix is optional');
  assert.equal(await verifyAdminCode(makeAdminCode(random), hash), false);
});

test('student codes are never taken for an admin code', async () => {
  assert.equal(looksLikeAdminCode('WCA-6AKS-LYEY'), false);
  assert.equal(await verifyAdminCode('WCA-6AKS-LYEY'), false);
  assert.equal(await verifyAdminCode(''), false);
});

test('admin mode opens every unit and block exam; switching it off shows the student view', () => {
  const student = createInitialState();
  assert.equal(isUnitUnlocked('u12', student), false);
  assert.equal(bossReady('m4', student), false);

  const admin = asAdmin();
  assert.equal(isAdmin(admin), true);
  assert.equal(unlocksEverything(admin), true);
  assert.equal(isUnitUnlocked('u12', admin), true);
  assert.equal(bossReady('m4', admin), true);

  const studentView = asAdmin(false);
  assert.equal(isUnitUnlocked('u12', studentView), false);
  assert.equal(bossReady('m4', studentView), false);
  assert.equal(isUnitUnlocked('nope', admin), false);
});

test('an imported backup never grants or removes admin mode', () => {
  const fromAdmin = asAdmin(true);
  const imported = keepDeviceRole(fromAdmin, createInitialState());
  assert.equal(imported.profile.role, undefined);
  assert.equal(unlocksEverything(imported), false);

  const kept = keepDeviceRole(createInitialState(), asAdmin(false));
  assert.equal(kept.profile.role, 'admin');
  assert.equal(kept.profile.unlockAll, false);
});

test('saved data keeps the admin role and drops anything else', () => {
  const base = createInitialState();
  const admin = sanitizeState({ ...base, profile: { ...base.profile, role: 'admin', unlockAll: false } });
  assert.equal(admin?.profile.role, 'admin');
  assert.equal(admin?.profile.unlockAll, false);
  const forged = sanitizeState({ ...base, profile: { ...base.profile, role: 'superadmin', unlockAll: 'yes' } });
  assert.equal(forged?.profile.role, undefined);
  assert.equal(forged?.profile.unlockAll, undefined);
});

test('the report escapes what the student typed and flags admin test data', () => {
  const state = createInitialState();
  state.profile.name = '<script>alert(1)</script>';
  const html = buildReportHtml(state, Date.UTC(2026, 10, 21));
  assert.equal(html.includes('<script>'), false);
  assert.match(html, /&lt;script&gt;/);
  assert.equal(html.includes('Perfil de administrador'), false);
  assert.match(buildReportHtml(asAdmin(), Date.UTC(2026, 10, 21)), /Perfil de administrador/);

  const status = certificationStatus(state);
  assert.equal(status.completedUnits, 0);
  assert.equal(status.readyForInstructor, false);
  assert.equal(status.items.length, 7);
});
