import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanTranscript, pronunciationHint, speechSimilarity } from '../src/lib/pronunciation.ts';

/** A spoken answer is marked correct at 60 or more (Lesson, Lab, Arcade). */
const PASS = 60;
const score = (heard: string, target: string) => Math.round(speechSimilarity(heard, target) * 100);

test('correct answers and true homophones score 100', () => {
  for (const [heard, target] of [
    ['I', 'I'],
    ['eye', 'I'],
    ['write', 'right'],
    ['two', 'to'],
    ["they're", 'their'],
    ['the sun is hot', 'the son is hot'],
  ]) {
    assert.equal(score(heard, target), 100, `${heard} / ${target}`);
  }
});

test('a wrong vowel never passes, in book words and unknown words alike', () => {
  for (const [heard, target] of [
    ['sheep', 'ship'],
    ['fool', 'full'],
    ['shop', 'ship'],
    ['cop', 'cup'],
    ['coat', 'cat'],
    ['fall', 'full'],
    ['port', 'pot'],
    ['boot', 'book'],
    ['pet', 'pit'],
  ]) {
    assert.ok(score(heard, target) < PASS, `${heard} / ${target}: ${score(heard, target)}`);
  }
});

test('General American merges cot and caught', () => {
  assert.equal(score('cot', 'caught'), 100);
  assert.equal(pronunciationHint('cot', 'caught'), null);
});

test('a consonant slip stays forgiving; phrases earn partial credit', () => {
  assert.ok(score('cot', 'pot') >= PASS);
  const phrase = score('I see the sheep', 'I see the ship');
  assert.ok(phrase >= PASS && phrase < 100, String(phrase));
  assert.ok(score('hello world', 'goodbye everyone') < 40);
});

test('provider event tags do not count as words', () => {
  assert.equal(cleanTranscript('  [laughs]  leaf [noise] '), 'leaf');
  assert.equal(score('[laughs] leaf', 'leaf'), 100);
  assert.equal(cleanTranscript('I have got to go.'), 'I have got to go.');
});

test('hints name the vowel only when exactly one vowel slipped', () => {
  const hint = pronunciationHint('ship', 'sheep') ?? '';
  assert.match(hint, /\/ɪ\//);
  assert.match(hint, /\/iː\//);
  assert.equal(pronunciationHint('cot', 'pot'), null);
  assert.equal(pronunciationHint('eye', 'I'), null);
  assert.equal(pronunciationHint('sheep', 'sheep'), null);
});
