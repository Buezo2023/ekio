/**
 * Builds the audio manifest from the curriculum and checks that every clip exists.
 *
 * The clips are synthetic voices rendered with ElevenLabs (eleven_v4): call
 * them "audio del curso", never recordings of real people. The manifest assigns each
 * text a narrator from a small cast per accent, so the platform sounds like several
 * people instead of one reader. Rendering happens in ElevenLabs (see README, "Audio del
 * curso"): batches of texts are generated per voice, split on silence with
 * `scripts/audio-pack.py` and written to `public/audio/<accent>/<file>.mp3`.
 *
 * Usage:
 *   npm run audio:build   # regenerate manifest + src/data/audio-manifest.ts, list missing clips
 *   npm run audio:check   # verify only (CI): manifest up to date, no clip missing
 *
 * Output:
 *   public/audio/us/<file>.mp3       # en-US
 *   public/audio/gb/<file>.mp3       # en-GB
 *   src/data/audio-manifest.ts       # exact text -> file index used by the app
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { UNITS, ALL_PAIRS, ALL_SENTENCES, SOUND_META, POSTER_WORDS } from '../src/data/curriculum.ts';
import { DIAGNOSTIC_WORDS, DIAGNOSTIC_SENTENCES } from '../src/data/book.ts';
import { GAME_TEXTS } from '../src/data/games.ts';
import { FLASHCARD_WORDS } from '../src/data/flashcards-list.ts';
import { audioSlug } from '../src/lib/audio-slug.ts';

const projectRoot = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));

/** Every text the app can speak: words, pairs, sentences and guide words. */
const texts = new Set();
const seenKeys = new Set();
/** Role of each text ('word' | 'sentence'): decides which voices narrate it. */
const roles = new Map();
/** Lookups are case-insensitive, so two spellings of the same text share one clip. */
const add = (text, role = 'word') => {
  const clean = String(text ?? '').trim();
  if (!clean) return;
  const key = clean.toLowerCase();
  if (!roles.has(key)) roles.set(key, role);
  if (seenKeys.has(key)) return;
  seenKeys.add(key);
  texts.add(clean);
};

/** Word entries like "record (nombre)" are spoken without the gloss. */
const spoken = (word) => String(word).replace(/\s*\(.*?\)\s*$/, '').trim();

for (const unit of UNITS) {
  add(unit.guideWord);
  for (const word of [...unit.keywords, ...unit.practice, ...unit.extra]) add(word.audio ?? spoken(word.word), 'word');
  for (const card of unit.hear.cards) {
    add(card.example, 'sentence');
    for (const word of card.practice) add(word, 'word');
  }
  for (const line of unit.connect.dialogue)
    add(line.text.replace(/_{3,}/g, line.answer ?? '').replace(/\s+/g, ' ').trim(), 'sentence');
}
for (const pair of ALL_PAIRS) {
  add(pair.a.audio ?? spoken(pair.a.word), 'word');
  add(pair.b.audio ?? spoken(pair.b.word), 'word');
}
for (const sentence of ALL_SENTENCES) {
  add(sentence.text, 'sentence');
  if (sentence.spoken && !sentence.spoken.startsWith('/') && !sentence.spoken.includes('‿'))
    add(sentence.spoken, 'sentence');
}
for (const meta of SOUND_META) add(meta.guideWord, 'word');
for (const word of POSTER_WORDS) add(word.audio ?? spoken(word.word), 'word');

/**
 * Spoken strings that live outside the unit lists: the accent preview, the
 * diagnostic, the games and the image cards.
 */
const EXTRA_TEXTS = [
  ['Water, better, coffee.', 'sentence'],
  ...DIAGNOSTIC_WORDS.map((text) => [text, 'word']),
  ...DIAGNOSTIC_SENTENCES.map((text) => [text, 'sentence']),
  ...GAME_TEXTS.map((text) => [text, text.includes(' ') ? 'sentence' : 'word']),
  ...FLASHCARD_WORDS.map((text) => [text, 'word']),
];
for (const [text, role] of EXTRA_TEXTS) add(text, role);

/**
 * Voice cast — several narrators per accent so drills, dialogues and games are
 * read by different people. The first two of each accent (female + male
 * "anchors") narrate the vocabulary, where a consistent duet helps the learner;
 * sentences, dialogues and games rotate through the full cast, chosen from a
 * stable hash of the text so every rebuild assigns the same voice.
 */
const VOICE_CAST = {
  us: ['Bella', 'Christian', 'Matilda', 'Bill'],
  gb: ['Alice', 'Daniel', 'Lily', 'Adam'],
};

/** ElevenLabs voice ids for the cast (creative_list_voices, informative/educational). */
const VOICE_IDS = {
  Bella: 'hpp4J3VqNfWAUOO0d1Us',
  Christian: 'x5jKBpAQmZ4pPWHh3xl6',
  Matilda: 'XrExE9yKIg1WjnnlVkGX',
  Bill: 'qPESHlSSuE2QWQXMt6DT',
  Alice: 'Xb7hH8MSUJpSbSDYk0k2',
  Daniel: 'onwK4e9ZLuTAKqWW03F9',
  Lily: 'pFZP5JQG7iQjIQuC4Bku',
  Adam: 'mumDCbCfG9zoJn4OhNpS',
};

const hash = (text) => {
  let value = 5381;
  for (let index = 0; index < text.length; index += 1) value = (value * 33 + text.charCodeAt(index)) % 4294967296;
  return value;
};

const voiceFor = (role, seed, accent) => {
  const cast = VOICE_CAST[accent];
  return role === 'word' ? cast[seed % 2] : cast[seed % cast.length];
};

/** Resolve slug collisions by suffixing a stable short id. */
const bySlug = new Map();
for (const text of texts) {
  const base = audioSlug(text);
  const list = bySlug.get(base) ?? [];
  list.push(text);
  bySlug.set(base, list);
}

const files = new Map(); // exact text -> file name (no extension)
for (const [base, list] of bySlug) {
  if (list.length === 1) {
    files.set(list[0], base);
  } else {
    list.sort().forEach((text, index) => files.set(text, `${base}-${index + 1}`));
  }
}

const items = [...texts]
  .map((text) => {
    const key = text.toLowerCase();
    const role = roles.get(key) ?? 'sentence';
    const seed = hash(key);
    return {
      text,
      key,
      file: files.get(text),
      role,
      voice: { us: voiceFor(role, seed, 'us'), gb: voiceFor(role, seed, 'gb') },
    };
  })
  .sort((a, b) => a.file.localeCompare(b.file));

const distribution = { word: 0, sentence: 0 };
for (const item of items) distribution[item.role] += 1;

const manifest = {
  generatedAt: new Date().toISOString(),
  engine: 'elevenlabs/eleven_v4',
  voices: VOICE_CAST,
  voiceIds: VOICE_IDS,
  distribution,
  count: items.length,
  collisions: [...bySlug.entries()].filter(([, list]) => list.length > 1).length,
  items,
};

const checkOnly = process.argv.includes('--check');

const entries = items.map((item) => `  '${item.key.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}': '${item.file}',`).join('\n');
const manifestTs = `/* eslint-disable */
// Generated by scripts/generate-audio.mjs — do not edit by hand.
// ${manifest.count} clips · cast us: ${manifest.voices.us.join(', ')}
//             cast gb: ${manifest.voices.gb.join(', ')}

/** Exact (lowercased) spoken text -> audio file name, without extension. */
export const RECORDED_FILES: Record<string, string> = {
${entries}
};
`;
const manifestTsPath = path.join(projectRoot, 'src', 'data', 'audio-manifest.ts');

if (!checkOnly) {
  mkdirSync(path.join(projectRoot, 'public', 'audio', 'us'), { recursive: true });
  mkdirSync(path.join(projectRoot, 'public', 'audio', 'gb'), { recursive: true });
  writeFileSync(path.join(projectRoot, 'scripts', 'audio-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(manifestTsPath, manifestTs);
}

if (checkOnly) {
  // Verify only, without writing: the app's manifest matches the curriculum and
  // every entry exists on disk, in both accents.
  let missing = 0;
  const current = existsSync(manifestTsPath) ? readFileSync(manifestTsPath, 'utf8') : '';
  if (current !== manifestTs) {
    missing += 1;
    console.log('src/data/audio-manifest.ts is out of date: run `npm run audio:build`.');
  }
  for (const accent of ['us', 'gb']) {
    for (const item of items) {
      const file = path.join(projectRoot, 'public', 'audio', accent, `${item.file}.mp3`);
      if (!existsSync(file)) {
        missing += 1;
        console.log(`missing audio/${accent}/${item.file}.mp3  (${item.text})`);
      }
    }
  }
  const bytes = ['us', 'gb'].reduce(
    (total, accent) =>
      total +
      items.reduce((sum, item) => {
        const file = path.join(projectRoot, 'public', 'audio', accent, `${item.file}.mp3`);
        return sum + (existsSync(file) ? statSync(file).size : 0);
      }, 0),
    0,
  );
  console.log(
    `${items.length} texts × 2 accents · ${(bytes / 1024 / 1024).toFixed(1)} MB · ${missing} missing`,
  );
  process.exit(missing ? 1 : 0);
}

// Build mode: the manifest is written; list the clips still to render in ElevenLabs.
const todo = { us: 0, gb: 0 };
for (const accent of ['us', 'gb']) {
  for (const item of items) {
    if (!existsSync(path.join(projectRoot, 'public', 'audio', accent, `${item.file}.mp3`))) todo[accent] += 1;
  }
}
console.log(
  `${items.length} texts · manifest written · still to render: ${todo.us} us, ${todo.gb} gb` +
    (todo.us + todo.gb ? ' (see README, "Audio del curso")' : ''),
);
