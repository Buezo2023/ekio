import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCESS_ALPHABET,
  DEMO_ACCESS_CODE,
  accessCodeConfusion,
  formatAccessCode,
  isValidAccessCode,
  makeAccessCode,
  normalizeAccessCode,
} from '../src/lib/access.ts';

/** Codes generated before launch (some may already be printed): the algorithm must never change. */
const ISSUED = ['WCA-C4TB-JXKZ', 'WCA-6AKS-LYEY', 'WCA-FY29-RDXW'];

test('codes issued before launch stay valid', () => {
  for (const code of ISSUED) assert.equal(isValidAccessCode(code), true, code);
  assert.equal(DEMO_ACCESS_CODE, 'WCA-CZU9-CKEP');
  assert.equal(isValidAccessCode(DEMO_ACCESS_CODE), true);
});

test('accepts the ways students type a code', () => {
  assert.equal(normalizeAccessCode('WCA-6AKS-LYEY'), '6AKSLYEY');
  for (const typed of ['wca-6aks-lyey', 'WCA 6AKS LYEY', 'WCA6AKSLYEY', '6AKS-LYEY', ' 6aks lyey ', 'WCA–6AKS–LYEY']) {
    assert.equal(isValidAccessCode(typed), true, typed);
  }
});

test('typing the prefix by hand never shifts the code (regression)', () => {
  // The old field inserted "WCA-" on the first keystroke, so the student's own
  // "WCA" became part of the body: "WCA-6AKS-LYEY" turned into "WCA-WCA6-AKSL".
  assert.equal(formatAccessCode('WCA-6AKS-LYEY'), 'WCA-6AKS-LYEY');
  assert.equal(formatAccessCode('wca6aks'), 'WCA-6AKS');
  assert.equal(formatAccessCode('W'), 'WCA-W');
});

test('rejects typos and wrong lengths', () => {
  const body = normalizeAccessCode(ISSUED[1]);
  const wrongCheck = ACCESS_ALPHABET[(ACCESS_ALPHABET.indexOf(body[7]) + 1) % ACCESS_ALPHABET.length];
  assert.equal(isValidAccessCode(body.slice(0, 7) + wrongCheck), false);
  assert.equal(isValidAccessCode(body.slice(0, 7)), false);
  assert.equal(isValidAccessCode(`${body}A`), false);
  assert.equal(isValidAccessCode(''), false);
  assert.equal(isValidAccessCode('WCA-AAAA-AAAA'), false);
});

test('generated codes are valid and their body never starts with WCA', () => {
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let index = 0; index < 3000; index += 1) {
    const code = makeAccessCode(random);
    assert.match(code, /^WCA-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.equal(isValidAccessCode(code), true, code);
    assert.equal(normalizeAccessCode(code).startsWith('WCA'), false, code);
  }
});

test('explains characters that codes never use', () => {
  assert.match(accessCodeConfusion('WCA-0AKS-LYEY') ?? '', /nunca usan I, O, 1 ni 0/);
  assert.equal(accessCodeConfusion('WCA-6AKS-LYEY'), null);
});
