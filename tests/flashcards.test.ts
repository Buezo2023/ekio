import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { FLASHCARD_CATEGORIES, FLASHCARD_UNITS, FLASHCARD_WORDS } from '../src/data/flashcards-list.ts';
import { FLASHCARDS, FLASHCARD_CATEGORY_LIST, FLASHCARD_ROUND, MIN_CATEGORY_CARDS } from '../src/data/flashcards.ts';

const photo = (word: string) => new URL(`../public/img/vocab/${word}.webp`, import.meta.url);

test('every game word has a photo, an IPA and a Spanish gloss', () => {
  assert.equal(FLASHCARDS.length, FLASHCARD_WORDS.length, 'a word lost its gloss');
  for (const card of FLASHCARDS) {
    assert.ok(existsSync(photo(card.word)), `missing photo for ${card.word}`);
    assert.equal(card.image, `/img/vocab/${card.word}.webp`);
    assert.match(card.ipa, /^\/.+\/$/, `${card.word}: IPA`);
    assert.ok(card.es, `${card.word}: Spanish gloss`);
    assert.ok(card.sound?.startsWith('/'), `${card.word}: sound key`);
  }
});

test('every word belongs to exactly one theme', () => {
  const seen = new Map<string, string>();
  for (const category of FLASHCARD_CATEGORIES) {
    for (const word of category.words) {
      assert.equal(seen.has(word), false, `${word} is in ${seen.get(word)} and ${category.id}`);
      seen.set(word, category.id);
    }
  }
  for (const word of FLASHCARD_WORDS) assert.ok(seen.has(word), `${word} has no theme`);
});

test('the book units keep their six illustrated words', () => {
  for (const [unit, words] of Object.entries(FLASHCARD_UNITS)) {
    assert.equal(words.length, 6, unit);
    for (const word of words) assert.ok(FLASHCARDS.some((card) => card.word === word), `${unit}: ${word}`);
  }
});

test('the picker only offers themes that fill a varied round', () => {
  assert.ok(FLASHCARD_CATEGORY_LIST.length >= 6);
  for (const category of FLASHCARD_CATEGORY_LIST) {
    assert.ok(category.count >= MIN_CATEGORY_CARDS, category.id);
    assert.ok(existsSync(new URL(`../public${category.cover}`, import.meta.url)), `${category.id} cover`);
  }
  assert.ok(FLASHCARDS.length >= FLASHCARD_ROUND * 3, 'Mix needs enough words to feel random');
});
