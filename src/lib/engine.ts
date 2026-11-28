import type {
  AppState,
  Exercise,
  ExerciseResult,
  ExerciseType,
  Pair,
  Route,
  Sentence,
  SessionConfig,
  SessionSummary,
  Unit,
  VoiceLabEntry,
  Word,
} from '../types';
import {
  ALL_PAIRS,
  ALL_SENTENCES,
  ALL_WORDS,
  PHONEMES,
  SOUND_META,
  UNIT_BY_ID,
  UNITS,
  WORD_BY_TEXT,
} from '../data/curriculum';
import { daysBetween, localDayKey, pick, sample, shuffle, uid, uniqueBy } from './utils';
import { BOSS_PASS_MARK, MIN_EVIDENCE_SECONDS, countsAsEvidence, levelFromXp, makeQuests, newAchievements, questKind, weakSounds } from './progress';
import { blankIpaSound, ipaHasSound, ipaPhonemes, replaceIpaSound } from './ipa';
import { LEXICON } from './lexicon';
import { unlocksEverything } from './admin';

export { BOSS_PASS_MARK, MIN_EVIDENCE_SECONDS, countsAsEvidence };

/* ------------------------------------------------------------------ */
/*  Sound relationships (General American)                             */
/* ------------------------------------------------------------------ */

/*
 * Distractors never pair sounds that General American speakers may legitimately
 * merge or use interchangeably: /ɑ/–/ɔː/ (cot–caught: "log" is /lɑɡ/ or /lɔːɡ/),
 * /ʌ/–/ə/ and /ɝ/–/ɚ/ (stressed and unstressed forms of the same vowel).
 */
const SIMILAR: Record<string, string[]> = {
  '/ɪ/': ['/iː/', '/ɛ/', '/æ/'],
  '/ɛ/': ['/æ/', '/eɪ/', '/ɪ/'],
  '/æ/': ['/ɛ/', '/ʌ/', '/ɑ/'],
  '/ɑ/': ['/ʌ/', '/æ/', '/oʊ/'],
  '/ʌ/': ['/æ/', '/ɑ/', '/ʊ/'],
  '/ʊ/': ['/uː/', '/ɔː/', '/oʊ/'],
  '/iː/': ['/ɪ/', '/eɪ/', '/ɛ/'],
  '/uː/': ['/ʊ/', '/oʊ/', '/ɔː/'],
  '/ɔː/': ['/oʊ/', '/ɔɪ/', '/ʊ/'],
  '/ɝ/': ['/ɔr/', '/ʌ/', '/ɑr/'],
  '/ə/': ['/æ/', '/ɑ/', '/ɪ/'],
  '/eɪ/': ['/ɛ/', '/aɪ/', '/iː/'],
  '/aɪ/': ['/eɪ/', '/ɔɪ/', '/æ/'],
  '/ɔɪ/': ['/aɪ/', '/oʊ/', '/ɔː/'],
  '/oʊ/': ['/ɔː/', '/aʊ/', '/ʊ/'],
  '/aʊ/': ['/oʊ/', '/aɪ/', '/ɑ/'],
  '/ɪr/': ['/ɛr/', '/ɝ/', '/ɪ/'],
  '/ɛr/': ['/ɪr/', '/ɑr/', '/ɛ/'],
  '/ɑr/': ['/ɔr/', '/ɑ/', '/ɝ/'],
  '/ɔr/': ['/ɑr/', '/ɔː/', '/ɝ/'],
  '/ɚ/': ['/ə/', '/ɔr/', '/ɑr/'],
  '/p/': ['/b/', '/f/', '/t/'],
  '/b/': ['/p/', '/v/', '/d/'],
  '/t/': ['/d/', '/θ/', '/tʃ/'],
  '/d/': ['/t/', '/ð/', '/dʒ/'],
  '/k/': ['/ɡ/', '/t/', '/h/'],
  '/ɡ/': ['/k/', '/d/', '/ŋ/'],
  '/f/': ['/v/', '/θ/', '/p/'],
  '/v/': ['/b/', '/f/', '/ð/'],
  '/θ/': ['/t/', '/s/', '/f/'],
  '/ð/': ['/d/', '/θ/', '/z/'],
  '/s/': ['/z/', '/θ/', '/ʃ/'],
  '/z/': ['/s/', '/ð/', '/ʒ/'],
  '/ʃ/': ['/tʃ/', '/s/', '/ʒ/'],
  '/ʒ/': ['/ʃ/', '/dʒ/', '/z/'],
  '/tʃ/': ['/ʃ/', '/dʒ/', '/t/'],
  '/dʒ/': ['/tʃ/', '/ʒ/', '/j/'],
  '/h/': ['/k/', '/f/', '/j/'],
  '/j/': ['/dʒ/', '/l/', '/h/'],
  '/m/': ['/n/', '/b/', '/ŋ/'],
  '/n/': ['/m/', '/ŋ/', '/d/'],
  '/ŋ/': ['/n/', '/ɡ/', '/m/'],
  '/l/': ['/r/', '/n/', '/w/'],
  '/r/': ['/l/', '/w/', '/ɝ/'],
  '/w/': ['/v/', '/r/', '/uː/'],
  '/ɪd/': ['/t/', '/d/', '/ɪ/'],
};

const ALL_SOUNDS = PHONEMES.map((meta) => meta.sound);
const VOICED = new Map(SOUND_META.map((meta) => [meta.sound, meta.voiced]));
/** Sounds a learner may legitimately confuse with each other in GA: never offered as each other's wrong answer. */
const INTERCHANGEABLE = [['/ɑ/', '/ɔː/'], ['/ʌ/', '/ə/'], ['/ɝ/', '/ɚ/']];
const interchangeable = (a: string, b: string) => INTERCHANGEABLE.some((group) => group.includes(a) && group.includes(b));

const similarSounds = (sound: string, count: number): string[] => {
  const preferred = SIMILAR[sound] ?? [];
  const rest = shuffle(ALL_SOUNDS.filter((candidate) => candidate !== sound && !preferred.includes(candidate) && !interchangeable(sound, candidate)));
  return [...preferred, ...rest].slice(0, count);
};

const replaceSound = replaceIpaSound;

const ipaHas = ipaHasSound;

const isPhoneme = (sound: string | undefined): sound is string => Boolean(sound && sound.startsWith('/'));

/** A poster sound plus the variants shown inside its tile (/ɝ/ also brings /ɚ/ words). */
const withVariants = (sounds: string[]): string[] => [
  ...new Set(sounds.flatMap((sound) => [sound, ...SOUND_META.filter((meta) => meta.variantOf === sound).map((meta) => meta.sound)])),
];

/* ------------------------------------------------------------------ */
/*  Option helpers                                                     */
/* ------------------------------------------------------------------ */

type OptionSeed = Omit<Exercise['options'][number], 'id'>;

function makeOptions(correct: OptionSeed, wrong: OptionSeed[]): { options: Exercise['options']; answer: string } {
  const unique = uniqueBy(wrong, (option) => option.label).filter((option) => option.label !== correct.label);
  const all = shuffle([{ ...correct, correct: true }, ...unique.map((option) => ({ ...option, correct: false }))]);
  const options = all.map((option, index) => ({ ...option, id: `opt_${index}` }));
  const answer = options.find((option) => option.correct)?.id ?? options[0].id;
  return { options, answer };
}

const wrongIpaOptions = (word: Word, pool: Word[], count: number): OptionSeed[] => {
  const target = word.sound;
  if (isPhoneme(target) && ipaHas(word.ipa, target)) {
    const variants = similarSounds(target, count + 2)
      .map((sound) => replaceSound(word.ipa, target, sound))
      .filter((ipa) => ipa !== word.ipa);
    const unique = [...new Set(variants)];
    if (unique.length >= count) return unique.slice(0, count).map((ipa) => ({ label: ipa }));
  }
  return sample(
    [...new Set(pool.filter((candidate) => candidate.ipa !== word.ipa).map((candidate) => candidate.ipa))],
    count,
  ).map((ipa) => ({ label: ipa }));
};

/** Homophones (right/write) share the transcription, so they can never be a wrong answer for it. */
const wrongWordOptions = (word: Word, pool: Word[], count: number): OptionSeed[] => {
  const sameSound = new Set(pool.filter((candidate) => candidate.ipa === word.ipa).map((candidate) => candidate.word));
  return sample(
    [...new Set(pool.filter((candidate) => candidate.word !== word.word && !sameSound.has(candidate.word)).map((candidate) => candidate.word))],
    count,
  ).map((text) => ({ label: text }));
};

/* ------------------------------------------------------------------ */
/*  Word selection                                                     */
/* ------------------------------------------------------------------ */

const poolForUnit = (unit: Unit): Word[] =>
  uniqueBy([...unit.keywords, ...unit.practice, ...unit.extra], (word) => `${word.word}|${word.ipa}`);

const wordKey = (word: Word) => `${word.word}|${word.ipa}`;

/** What the voice says for a word: the context override, or the word without its printed gloss. */
export const spokenWord = (word: Word): string => word.audio ?? word.word.replace(/\s*\(.*?\)\s*$/, '').trim();

/**
 * Prefers unused words with a focus sound. A strict pick (practice of one
 * sound) repeats a focus word rather than drifting to another sound.
 */
const pickWord = (pool: Word[], used: Set<string>, focus?: string[], filter?: (word: Word) => boolean, strict = false): Word | null => {
  const matches = (word: Word) => !focus || focus.length === 0 || (word.sound ? focus.includes(word.sound) : false);
  const passes = (word: Word) => (filter ? filter(word) : true);
  let candidates = pool.filter((word) => !used.has(wordKey(word)) && matches(word) && passes(word));
  if (!candidates.length && !strict) candidates = pool.filter((word) => !used.has(wordKey(word)) && passes(word));
  if (!candidates.length) candidates = pool.filter((word) => matches(word) && passes(word));
  if (!candidates.length && !strict) candidates = pool.filter(passes);
  if (!candidates.length) return null;
  const word = pick(candidates);
  used.add(wordKey(word));
  return word;
};

const pickPair = (pairs: Pair[], used: Set<string>, focus?: string[], strict = false): Pair | null => {
  const matches = (pair: Pair) =>
    !focus || focus.length === 0 || focus.includes(pair.a.sound ?? '') || focus.includes(pair.b.sound ?? '');
  let candidates = pairs.filter((pair) => !used.has(`pair|${pair.a.word}|${pair.b.word}`) && matches(pair));
  if (!candidates.length && !strict) candidates = pairs.filter((pair) => !used.has(`pair|${pair.a.word}|${pair.b.word}`));
  if (!candidates.length) candidates = pairs.filter(matches);
  if (!candidates.length && !strict) candidates = pairs;
  if (!candidates.length) return null;
  const pair = pick(candidates);
  used.add(`pair|${pair.a.word}|${pair.b.word}`);
  return pair;
};

const pickSentence = (sentences: Sentence[], used: Set<string>, filter?: (sentence: Sentence) => boolean): Sentence | null => {
  const passes = (sentence: Sentence) => (filter ? filter(sentence) : true);
  const key = (sentence: Sentence) => `sentence|${sentence.text}|${sentence.focus ?? ''}`;
  let candidates = sentences.filter((sentence) => !used.has(key(sentence)) && passes(sentence));
  if (!candidates.length) candidates = sentences.filter(passes);
  if (!candidates.length) return null;
  const sentence = pick(candidates);
  used.add(key(sentence));
  return sentence;
};

const chooseFocus = (sounds: string[], state: AppState): string => {
  if (!sounds.length) return '/ɪ/';
  const ranked = [...sounds].sort((a, b) => (state.mastery[a]?.score ?? 18) - (state.mastery[b]?.score ?? 18));
  if (ranked.length > 1 && Math.random() < 0.55) return ranked[Math.floor(Math.random() * Math.min(2, ranked.length))];
  return pick(ranked);
};

const soundLabel = (sound: string) => {
  const meta = SOUND_META.find((item) => item.sound === sound);
  if (!meta) return sound;
  return sound.startsWith('/') ? sound : meta.es;
};

/* ------------------------------------------------------------------ */
/*  Exercise builders                                                  */
/* ------------------------------------------------------------------ */

interface BuildContext {
  unit: Unit;
  pool: Word[];
  pairs: Pair[];
  sentences: Sentence[];
  used: Set<string>;
  state: AppState;
  focus?: string[];
  /** Practice of a single sound: never fall back to words or pairs of another sound. */
  strict?: boolean;
}

const base = (ctx: BuildContext, type: ExerciseType, sound: string, difficulty: 1 | 2 | 3) => ({
  id: uid('ex'),
  type,
  unitId: ctx.unit.id,
  sound,
  difficulty,
});

function buildWordIpa(ctx: BuildContext, sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const word = pickWord(ctx.pool, ctx.used, ctx.focus, (candidate) => candidate.ipa.startsWith('/'), ctx.strict);
  if (!word) return null;
  const wrong = wrongIpaOptions(word, ctx.pool, difficulty === 3 ? 3 : 2);
  const { options, answer } = makeOptions({ label: word.ipa }, wrong);
  return {
    ...base(ctx, 'word-ipa', isPhoneme(word.sound) ? word.sound : sound, difficulty),
    prompt: word.word,
    instruction: '¿Cuál es la transcripción correcta?',
    options,
    answer,
    explanation: `“${word.word}” se escribe ${word.ipa} y significa “${word.es}”.`,
    hint: ctx.unit.mouth.tip,
    audioWord: spokenWord(word),
    word,
  };
}

function buildIpaWord(ctx: BuildContext, sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const word = pickWord(ctx.pool, ctx.used, ctx.focus, (candidate) => candidate.ipa.startsWith('/'), ctx.strict);
  if (!word) return null;
  const wrong = wrongWordOptions(word, ctx.pool, difficulty === 3 ? 3 : 2);
  const { options, answer } = makeOptions({ label: word.word }, wrong);
  return {
    ...base(ctx, 'ipa-word', isPhoneme(word.sound) ? word.sound : sound, difficulty),
    prompt: word.ipa,
    instruction: '¿Qué palabra corresponde a esta transcripción?',
    options,
    answer,
    explanation: `${word.ipa} es “${word.word}” (${word.es}).`,
    hint: `Pista de significado: ${word.es}.`,
    audioWord: spokenWord(word),
    word,
  };
}

function buildListenIpa(ctx: BuildContext, sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const word = pickWord(ctx.pool, ctx.used, ctx.focus, (candidate) => candidate.ipa.startsWith('/'), ctx.strict);
  if (!word) return null;
  const wrong = wrongIpaOptions(word, ctx.pool, difficulty === 3 ? 3 : 2);
  const { options, answer } = makeOptions({ label: word.ipa }, wrong);
  return {
    ...base(ctx, 'listen-ipa', isPhoneme(word.sound) ? word.sound : sound, difficulty),
    prompt: 'Escucha la palabra',
    instruction: 'Toca el altavoz y elige su transcripción.',
    options,
    answer,
    explanation: `Escuchaste “${word.word}” ${word.ipa}: ${word.es}.`,
    hint: 'Escucha primero. No leas primero.',
    audioWord: spokenWord(word),
    word,
  };
}

function buildMinimalPair(ctx: BuildContext, sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const pair = pickPair(ctx.pairs, ctx.used, ctx.focus, ctx.strict);
  if (!pair) return null;
  const chosen = Math.random() < 0.5 ? pair.a : pair.b;
  const other = chosen === pair.a ? pair.b : pair.a;
  const { options, answer } = makeOptions({ label: chosen.word, ipa: chosen.ipa }, [{ label: other.word, ipa: other.ipa }]);
  const chosenSound = chosen.sound ?? sound;
  const otherSound = other.sound ?? 'otro sonido';
  return {
    ...base(ctx, 'minimal-pair', isPhoneme(chosenSound) ? chosenSound : sound, difficulty),
    prompt: 'Escucha y marca',
    instruction: '¿Cuál de las dos palabras oíste? Después repite las dos.',
    options,
    answer,
    explanation: `Escuchaste “${chosen.word}” ${chosen.ipa}. La otra opción era “${other.word}” ${other.ipa}.${pair.note ? ` ${pair.note}` : ''}`,
    hint: pair.note ?? `La diferencia está en ${soundLabel(chosenSound)} frente a ${soundLabel(otherSound)}.`,
    audioWord: spokenWord(chosen),
    pair,
  };
}

function buildOddOneOut(ctx: BuildContext, sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const phonemeFocus = (ctx.focus ?? ctx.unit.sounds).filter(isPhoneme);
  const target = isPhoneme(sound) ? sound : chooseFocus(phonemeFocus, ctx.state);
  if (!isPhoneme(target)) return null;
  const sameSound = shuffle(ctx.pool.filter((word) => word.sound === target)).slice(0, 3);
  if (sameSound.length < 2) return null;
  const distractors = shuffle(
    ALL_WORDS.filter(
      (word) =>
        isPhoneme(word.sound) &&
        word.sound !== target &&
        !ipaHas(word.ipa, target) &&
        !sameSound.some((candidate) => candidate.word === word.word) &&
        (SIMILAR[target]?.includes(word.sound) || Math.random() < 0.3),
    ),
  );
  const distractor = distractors[0];
  if (!distractor) return null;
  const { options, answer } = makeOptions(
    { label: distractor.word, ipa: distractor.ipa },
    sameSound.map((word) => ({ label: word.word, ipa: word.ipa })),
  );
  const byLabel = new Map([distractor, ...sameSound].map((word) => [word.word, word]));
  return {
    ...base(ctx, 'odd-one-out', target, difficulty),
    prompt: target,
    instruction: `¿Cuál palabra NO tiene el sonido ${target}?`,
    options,
    answer,
    explanation: `“${distractor.word}” ${distractor.ipa} tiene ${distractor.sound}. Las otras comparten ${target}.`,
    hint: 'Di las palabras en voz alta: una se coló.',
    // Every option, in screen order: playing only one word would give the answer away.
    audioSequence: options.map((option) => spokenWord(byLabel.get(option.label) ?? distractor)),
  };
}

function buildMouth(ctx: BuildContext, sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const phonemeFocus = (ctx.focus ?? ctx.unit.sounds).filter(isPhoneme);
  const target = isPhoneme(sound) ? sound : chooseFocus(phonemeFocus, ctx.state);
  const meta = SOUND_META.find((item) => item.sound === target);
  if (!meta) return null;
  const wrong = similarSounds(target, 2).map((candidate) => {
    const candidateMeta = SOUND_META.find((item) => item.sound === candidate);
    return { label: candidateMeta?.mouth.tip ?? candidate, sound: candidate };
  });
  const { options, answer } = makeOptions({ label: meta.mouth.tip, sound: target }, wrong);
  return {
    ...base(ctx, 'mouth', target, difficulty),
    prompt: target,
    instruction: `¿Qué posición de boca produce ${target} como en “${meta.guideWord}”?`,
    options,
    answer,
    explanation: `Para ${target}: ${meta.mouth.tip}`,
    hint: 'Piensa en labios, lengua, aire y voz.',
    audioWord: meta.guideWord,
  };
}

function buildIpaFill(ctx: BuildContext, _sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const word = pickWord(ctx.pool, ctx.used, ctx.focus, (candidate) => isPhoneme(candidate.sound) && ipaHas(candidate.ipa, candidate.sound), ctx.strict);
  if (!word) return null;
  const target = word.sound as string;
  const gapped = blankIpaSound(word.ipa, target);
  const wrong = similarSounds(target, 2).map((candidate) => ({ label: candidate }));
  const { options, answer } = makeOptions({ label: target }, wrong);
  return {
    ...base(ctx, 'ipa-fill', target, difficulty),
    prompt: word.word,
    instruction: `Completa la transcripción: ${gapped}`,
    options,
    answer,
    explanation: `“${word.word}” es ${word.ipa}. El sonido que faltaba es ${target}.`,
    hint: ctx.unit.mouth.tip,
    audioWord: spokenWord(word),
    word,
  };
}

function buildSpeak(ctx: BuildContext, sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const useSentence =
    ctx.sentences.length > 0 && (difficulty === 3 || ctx.pool.length === 0 || Math.random() < 0.35);
  if (useSentence) {
    const sentence = pickSentence(ctx.sentences, ctx.used, (candidate) => candidate.kind !== 'dialogue');
    if (sentence) {
      const text = sentence.kind === 'reduction' && sentence.spoken && Math.random() < 0.5 ? sentence.spoken : sentence.text;
      return {
        ...base(ctx, 'speak', sound, difficulty),
        prompt: 'Tu turno de hablar',
        instruction: 'Escucha el modelo, repite y graba tu voz. Habla despacio primero y luego con naturalidad.',
        options: [],
        answer: text,
        explanation:
          'La práctica de voz no se corrige sola: compara tu grabación con el modelo y busca claridad, no imitación perfecta.',
        hint: sentence.focus ? `Foco: ${sentence.focus}.` : 'No corras. Haz una pausa entre frases y articula bien.',
        audioWord: text,
        sentence,
        speakText: text,
        speakIpa: sentence.spoken && sentence.spoken.startsWith('/') ? sentence.spoken : '',
        speakEs: sentence.es,
      };
    }
  }
  const word = pickWord(ctx.pool, ctx.used, ctx.focus, undefined, ctx.strict);
  if (!word) return null;
  return {
    ...base(ctx, 'speak', word.sound ?? sound, difficulty),
    prompt: 'Tu turno de hablar',
    instruction: 'Escucha el modelo, repite y graba tu voz.',
    options: [],
    answer: spokenWord(word),
    explanation: `El modelo es “${word.word}” ${word.ipa}. Compara tu grabación y repite si algo no suena claro.`,
    hint: word.note ?? ctx.unit.mouth.tip,
    audioWord: spokenWord(word),
    word,
    speakText: spokenWord(word),
    speakIpa: word.ipa.startsWith('/') ? word.ipa : '',
    speakEs: word.es,
  };
}

/* ---- Sentence sound hunt ------------------------------------------- */

const sentenceTokens = (text: string) => text.replace(/[.,!?;:]/g, '').split(/\s+/).filter(Boolean);
const tokenKey = (token: string) => token.toLowerCase().replace(/[“”"¿¡]/g, '').replace(/’/g, "'").replace(/^'+|'+$/g, '');

/** First vocabulary entry for each lowercase spelling (gloss such as "(nombre)" removed). */
const WORD_BY_KEY: Map<string, Word> = (() => {
  const map = new Map<string, Word>();
  for (const word of ALL_WORDS) {
    const key = word.word.replace(/\s*\(.*?\)\s*$/, '').toLowerCase();
    if (!map.has(key)) map.set(key, word);
  }
  return map;
})();

/** Every General American form known for a sentence word: the book's vocabulary, then the function-word lexicon. */
const PRONUNCIATIONS: Map<string, string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const word of ALL_WORDS) {
    const key = word.word.replace(/\s*\(.*?\)\s*$/, '').toLowerCase();
    if (/\s/.test(key) || !word.ipa.startsWith('/')) continue;
    const forms = map.get(key) ?? [];
    if (!forms.includes(word.ipa)) forms.push(word.ipa);
    map.set(key, forms);
  }
  for (const [key, value] of Object.entries(LEXICON)) {
    if (!map.has(key)) map.set(key, Array.isArray(value) ? value : [value]);
  }
  return map;
})();

/** A regular past tense taught in the book (checked, played, wanted), never "bed" or "need". */
export function isPastTense(word: Word | undefined): boolean {
  if (!word || !/ed$/i.test(word.word) || word.word.length < 5 || !['/t/', '/d/', '/ɪd/'].includes(word.sound ?? '')) return false;
  const phonemes = ipaPhonemes(word.ipa);
  const ending = word.sound === '/ɪd/' ? ['ɪ', 'd'] : [word.sound === '/t/' ? 't' : 'd'];
  return ending.every((token, offset) => phonemes[phonemes.length - ending.length + offset] === token);
}

interface SoundHunt {
  /** Hunted sounds (empty for the -ed hunt). */
  sounds: string[];
  /** Words that contain a hunted sound in every pronunciation. */
  required: string[];
  /** Words whose forms disagree (weak/strong "can"): right either way. */
  either: string[];
  /** Words without a known pronunciation: never judged. */
  unknown: string[];
  ed: boolean;
}

/**
 * Decides, from the pronunciation of every word, which words contain the
 * hunted sounds, so the instruction and the expected answer always agree.
 */
function huntSentence(sentence: Sentence, focus: string[]): SoundHunt | null {
  const tokens = sentenceTokens(sentence.text);
  const targetWords = sentence.targets.map((target) => WORD_BY_KEY.get(target.toLowerCase()));
  // Unit 9: a sentence built around past tenses hunts the -ed ending.
  if (targetWords.length && targetWords.every(isPastTense)) {
    const required = tokens.filter((token) => isPastTense(WORD_BY_KEY.get(tokenKey(token))));
    const unknown = tokens.filter((token) => /ed$/.test(tokenKey(token)) && !WORD_BY_KEY.has(tokenKey(token)));
    return required.length ? { sounds: [], required, either: [], unknown, ed: true } : null;
  }
  const sounds = [...new Set(focus.filter(isPhoneme))];
  if (!sounds.length) return null;
  const hunt: SoundHunt = { sounds, required: [], either: [], unknown: [], ed: false };
  for (const token of tokens) {
    const forms = PRONUNCIATIONS.get(tokenKey(token));
    if (!forms) {
      hunt.unknown.push(token);
      continue;
    }
    const hits = forms.map((ipa) => sounds.some((sound) => ipaHas(ipa, sound)));
    if (hits.every(Boolean)) hunt.required.push(token);
    else if (hits.some(Boolean)) hunt.either.push(token);
  }
  // Too many unjudged words would make the drill meaningless.
  return hunt.required.length && hunt.unknown.length <= 1 ? hunt : null;
}

const listSounds = (sounds: string[]) => (sounds.length > 1 ? `${sounds.slice(0, -1).join(', ')} o ${sounds[sounds.length - 1]}` : sounds[0] ?? '');

function buildSentenceExercise(ctx: BuildContext, sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  // Hunt the sounds of the sentence's key words (within the session focus):
  // hunting all eight sounds of a unit at once would make every word an answer.
  const huntFocus = (candidate: Sentence) => {
    const focus = (ctx.focus ?? []).filter(isPhoneme);
    const tags = candidate.targets.map((target) => WORD_BY_KEY.get(target.toLowerCase())?.sound).filter(isPhoneme);
    const narrowed = [...new Set(focus.length ? tags.filter((tag) => focus.includes(tag)) : tags)];
    return narrowed.length ? narrowed.slice(0, 3) : focus.slice(0, 3);
  };
  const usable = (candidate: Sentence) =>
    candidate.targets.length > 0 &&
    (candidate.kind === 'content' || (candidate.kind === 'target' && huntSentence(candidate, huntFocus(candidate)) !== null));
  const sentence = pickSentence(ctx.sentences, ctx.used, usable);
  if (!sentence || !usable(sentence)) return null;
  const tokens = sentenceTokens(sentence.text);
  const options = tokens.map((token, index) => ({ id: `opt_${index}`, label: token }));

  if (sentence.kind === 'content') {
    return {
      ...base(ctx, 'sentence', 'RHYTHM', difficulty),
      prompt: sentence.text,
      instruction: 'Toca las palabras de contenido: las que llevan el acento de la oración.',
      options,
      answer: sentence.targets.join('|'),
      explanation: `Las palabras fuertes son: ${sentence.targets.join(', ')}. Las de función se relajan. ${sentence.es}`,
      hint: 'Verbos, sustantivos y adjetivos llevan la información.',
      audioWord: sentence.text,
      sentence,
    };
  }

  const hunt = huntSentence(sentence, huntFocus(sentence)) as SoundHunt;
  const present = hunt.sounds.filter((candidate) => hunt.required.some((token) => (PRONUNCIATIONS.get(tokenKey(token)) ?? []).some((ipa) => ipaHas(ipa, candidate))));
  const exerciseSound = hunt.ed ? WORD_BY_KEY.get(tokenKey(hunt.required[0]))?.sound ?? sound : present[0] ?? hunt.sounds[0] ?? sound;
  const instruction = hunt.ed
    ? 'Toca los verbos en pasado: su terminación -ed suena /t/, /d/ o /ɪd/.'
    : `Toca todas las palabras que contienen ${listSounds(hunt.sounds)}.`;
  const either = hunt.either.length ? ` ${hunt.either.join(', ')} ${hunt.either.length === 1 ? 'tiene' : 'tienen'} una forma fuerte y una débil: marcarlas o no, vale.` : '';
  return {
    ...base(ctx, 'sentence', exerciseSound, difficulty),
    prompt: sentence.text,
    instruction,
    options,
    answer: hunt.required.join('|'),
    optionalWords: [...hunt.either, ...hunt.unknown],
    explanation: `${hunt.ed ? 'Verbos en pasado' : `Con ${listSounds(present.length ? present : hunt.sounds)}`}: ${hunt.required.join(', ')}.${either} ${sentence.es}`,
    hint: 'Puede haber más de una palabra. Lee la frase en voz alta y escucha cada palabra antes de elegir.',
    audioWord: sentence.text,
    sentence,
  };
}

/* ---- Book-specific drills ------------------------------------------ */

function buildCountSounds(ctx: BuildContext, sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const word = pickWord(ctx.pool, ctx.used, undefined, (candidate) => typeof candidate.sounds === 'number');
  if (!word || typeof word.sounds !== 'number') return null;
  const letters = word.word.replace(/[^a-z]/gi, '').length;
  const wrongCounts = [...new Set([letters, word.sounds + 1, word.sounds - 1, word.sounds + 2])].filter(
    (count) => count !== word.sounds && count > 0,
  );
  const { options, answer } = makeOptions(
    { label: `${word.sounds} sonidos` },
    wrongCounts.slice(0, difficulty === 1 ? 1 : 2).map((count) => ({ label: `${count} sonidos` })),
  );
  return {
    ...base(ctx, 'count-sounds', isPhoneme(word.sound) ? word.sound : sound, difficulty),
    prompt: word.word,
    instruction: `“${word.word}” tiene ${letters} letras. ¿Cuántos sonidos oyes al decirla?`,
    options,
    answer,
    explanation: `${word.word}: ${letters} letras · ${word.sounds} sonidos. ${word.note ?? 'Las letras se ven; los sonidos se oyen.'}`,
    hint: 'Di la palabra despacio frente a un espejo y cuenta lo que se oye, no lo que se escribe.',
    audioWord: spokenWord(word),
    word,
  };
}

function buildSyllables(ctx: BuildContext, sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const word = pickWord(ctx.pool, ctx.used, undefined, (candidate) => Boolean(candidate.syllables && candidate.syllables.includes('·')));
  if (!word || !word.syllables) return null;
  const parts = word.syllables.split('·');
  const count = parts.length;
  const wrong = [count - 1, count + 1, count + 2].filter((candidate) => candidate >= 1 && candidate !== count);
  const { options, answer } = makeOptions(
    { label: `${count} palmadas` },
    wrong.slice(0, difficulty === 1 ? 1 : 2).map((candidate) => ({ label: `${candidate} palmadas` })),
  );
  return {
    ...base(ctx, 'syllables', ctx.unit.kind === 'stress' ? 'STRESS' : sound, difficulty),
    prompt: word.word,
    instruction: 'Aplaude las sílabas. ¿Cuántas palmadas?',
    options,
    answer,
    explanation: `${word.syllables.replace(/·/g, '-')} → ${count} sílabas. La fuerte es ${parts.find((part) => part === part.toUpperCase()) ?? parts[0]}.`,
    hint: 'Una palmada por bloque de sonido.',
    audioWord: spokenWord(word),
    word,
  };
}

function buildSoundIdea(ctx: BuildContext, _sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const cards = ctx.unit.hear.cards;
  if (cards.length < 2) return null;
  const unusedCards = cards.filter((card) => !ctx.used.has(`idea|${card.example}`));
  const chosen = pick(unusedCards.length ? unusedCards : cards);
  ctx.used.add(`idea|${chosen.example}`);
  const idea = (card: typeof chosen) => card.note.split('La idea: ')[1] ?? card.note;
  const wrong = cards.filter((card) => card !== chosen).map((card) => ({ label: idea(card) }));
  const { options, answer } = makeOptions({ label: idea(chosen) }, wrong.slice(0, difficulty === 1 ? 2 : 3));
  const word = WORD_BY_TEXT[chosen.example];
  return {
    ...base(ctx, 'sound-idea', chosen.ipa, difficulty),
    prompt: chosen.example,
    instruction: 'Une la palabra con su idea de pronunciación.',
    options,
    answer,
    explanation: `${chosen.example}: ${idea(chosen)}`,
    hint: chosen.note.split('. La idea')[0],
    audioWord: chosen.example,
    word,
  };
}

function buildVoiced(ctx: BuildContext, _sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const word = pickWord(ctx.pool, ctx.used, ctx.focus, (candidate) => isPhoneme(candidate.sound) && VOICED.get(candidate.sound as string) !== undefined, ctx.strict);
  if (!word || !word.sound) return null;
  const voiced = VOICED.get(word.sound) === true;
  const { options, answer } = makeOptions(
    { label: voiced ? 'Con voz · la garganta vibra' : 'Sin voz · solo aire', sub: voiced ? 'Aire: sí · Vibración: sí' : 'Aire: sí · Vibración: no' },
    [{ label: voiced ? 'Sin voz · solo aire' : 'Con voz · la garganta vibra', sub: voiced ? 'Aire: sí · Vibración: no' : 'Aire: sí · Vibración: sí' }],
  );
  return {
    ...base(ctx, 'voiced', word.sound, difficulty),
    prompt: word.word,
    instruction: `El sonido ${word.sound} de “${word.word}”: ¿usa solo aire o aire más vibración?`,
    options,
    answer,
    explanation: `${word.sound} es ${voiced ? 'CON VOZ: se siente vibración en la garganta.' : 'SIN VOZ: se siente una ráfaga de aire, sin vibración.'} Ejemplo: ${word.word} ${word.ipa}.`,
    hint: 'Pon dos dedos en tu garganta y compruébalo.',
    audioWord: spokenWord(word),
    word,
  };
}

function buildSilentE(ctx: BuildContext, _sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const silentPairs = ctx.pairs.filter((pair) => pair.b.word.toLowerCase() === `${pair.a.word.toLowerCase()}e`);
  const pair = pickPair(silentPairs, ctx.used);
  if (!pair) return null;
  const a = pair.a.sound ?? '?';
  const b = pair.b.sound ?? '?';
  const wrongSounds = similarSounds(b, 3).filter((candidate) => candidate !== a && candidate !== b);
  const { options, answer } = makeOptions(
    { label: `${a} → ${b}`, sub: 'se alarga y se mueve' },
    [
      { label: `${a} → ${a}`, sub: 'no cambia' },
      ...wrongSounds.slice(0, difficulty === 1 ? 1 : 2).map((candidate) => ({ label: `${a} → ${candidate}` })),
    ],
  );
  return {
    ...base(ctx, 'silent-e', b, difficulty),
    prompt: `${pair.a.word} → ${pair.b.word}`,
    instruction: 'Añades la e muda. ¿Qué pasa con la vocal?',
    options,
    answer,
    explanation: `${pair.a.word} ${pair.a.ipa} → ${pair.b.word} ${pair.b.ipa}. ${pair.note ?? 'La e final no se pronuncia, pero cambia la vocal anterior de corta a larga.'}`,
    hint: 'La e es silenciosa pero poderosa: no suena, y aun así cambia toda la palabra.',
    audioWord: spokenWord(pair.b),
    pair,
  };
}

function buildEdEnding(ctx: BuildContext, _sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const word = pickWord(ctx.pool, ctx.used, undefined, isPastTense);
  if (!word || !word.sound || !isPastTense(word)) return null;
  const all = ['/t/', '/d/', '/ɪd/'];
  const { options, answer } = makeOptions(
    { label: word.sound },
    all.filter((candidate) => candidate !== word.sound).map((candidate) => ({ label: candidate })),
  );
  return {
    ...base(ctx, 'ed-ending', word.sound, difficulty),
    prompt: word.word,
    instruction: '¿Cómo suena la terminación -ed?',
    options,
    answer,
    explanation: `${word.word} ${word.ipa}: ${word.note ?? `-ed suena ${word.sound}.`}`,
    hint: 'Sordo → /t/ · sonoro → /d/ · después de t o d → /ɪd/.',
    audioWord: spokenWord(word),
    word,
  };
}

const stressVariants = (syllables: string): string[] => {
  const parts = syllables.split('·');
  if (parts.length < 2) return [];
  const variants: string[] = [];
  parts.forEach((_, index) => {
    const variant = parts.map((part, i) => (i === index ? part.toUpperCase() : part.toLowerCase())).join('·');
    if (variant !== syllables) variants.push(variant);
  });
  return variants;
};

function buildStress(ctx: BuildContext, _sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const word = pickWord(ctx.pool, ctx.used, undefined, (candidate) => Boolean(candidate.syllables && candidate.syllables.includes('·')));
  if (!word || !word.syllables) return null;
  const variants = shuffle(stressVariants(word.syllables)).slice(0, difficulty === 1 ? 1 : 2);
  const { options, answer } = makeOptions({ label: word.syllables }, variants.map((variant) => ({ label: variant })));
  const strong = word.syllables.split('·').find((part) => part === part.toUpperCase()) ?? '';
  return {
    ...base(ctx, 'stress', 'STRESS', difficulty),
    prompt: word.word,
    instruction: '¿Dónde cae la sílaba fuerte?',
    options,
    answer,
    explanation: `${word.syllables}: la sílaba fuerte es ${strong}. Es más alta, más larga y más clara.`,
    hint: 'Golpea la mesa en la sílaba fuerte.',
    audioWord: spokenWord(word),
    word,
  };
}

function buildEmphasis(ctx: BuildContext, _sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const sentence = pickSentence(ctx.sentences, ctx.used, (candidate) => candidate.kind === 'emphasis' && Boolean(candidate.focus && candidate.meaning));
  if (!sentence || !sentence.focus || !sentence.meaning) return null;
  const siblings = ctx.sentences.filter((candidate) => candidate.kind === 'emphasis' && candidate.text === sentence.text && candidate !== sentence && candidate.meaning);
  const others = ctx.sentences.filter((candidate) => candidate.kind === 'emphasis' && candidate.text !== sentence.text && candidate.meaning);
  const wrong = [...siblings, ...others].map((candidate) => ({ label: candidate.meaning as string }));
  const { options, answer } = makeOptions({ label: sentence.meaning }, wrong.slice(0, difficulty === 1 ? 2 : 3));
  // The screen marks the emphasised word (Lesson renders `sentence.focus`); the
  // audio is the neutral reading, so the answer must come from the text.
  return {
    ...base(ctx, 'emphasis', 'RHYTHM', difficulty),
    prompt: sentence.text,
    instruction: `Si dices esta frase poniendo el énfasis en “${sentence.focus}”, ¿qué quieres decir?`,
    options,
    answer,
    explanation: `Énfasis en “${sentence.focus}” → ${sentence.meaning}`,
    hint: 'La palabra con énfasis es la información nueva o la que corriges.',
    audioWord: sentence.text,
    sentence,
  };
}

function buildIntonation(ctx: BuildContext, _sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const sentence = pickSentence(ctx.sentences, ctx.used, (candidate) => candidate.kind === 'intonation' && Boolean(candidate.pattern));
  if (!sentence || !sentence.pattern) return null;
  const rising = sentence.pattern === '↗';
  const { options, answer } = makeOptions(
    { label: rising ? '↗ Sube' : '↘ Baja', sub: rising ? 'pregunta de sí/no' : 'afirmación o pregunta wh-' },
    [{ label: rising ? '↘ Baja' : '↗ Sube', sub: rising ? 'afirmación o pregunta wh-' : 'pregunta de sí/no' }],
  );
  return {
    ...base(ctx, 'intonation', 'INTONATION', difficulty),
    prompt: sentence.text,
    instruction: '¿La voz sube o baja al final?',
    options,
    answer,
    explanation: `${sentence.text} ${sentence.pattern} · ${rising ? 'Ascendente: preguntas de sí/no.' : 'Descendente: afirmaciones y preguntas con wh-.'} ${sentence.es}`,
    hint: 'Escucha la dirección, no las palabras.',
    audioWord: sentence.text,
    sentence,
  };
}

function buildLinking(ctx: BuildContext, _sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const sentence = pickSentence(ctx.sentences, ctx.used, (candidate) => candidate.kind === 'linking' && Boolean(candidate.spoken));
  if (!sentence || !sentence.spoken) return null;
  const others = ctx.sentences.filter((candidate) => candidate.kind === 'linking' && candidate.spoken && candidate.spoken !== sentence.spoken);
  const separated = sentence.targets.join(' · ');
  const wrong = [{ label: separated, sub: 'sin conexión' }, ...sample(others, 2).map((candidate) => ({ label: candidate.spoken as string }))];
  const { options, answer } = makeOptions({ label: sentence.spoken, sub: 'consonante + vocal se unen' }, wrong.slice(0, difficulty === 1 ? 1 : 3));
  return {
    ...base(ctx, 'linking', 'LINKING', difficulty),
    prompt: sentence.text,
    instruction: `¿Cómo se conectan “${sentence.targets.join(' ')}” en el habla natural?`,
    options,
    answer,
    explanation: `${sentence.targets.join(' ')} → ${sentence.spoken} · Cuando una palabra termina en consonante y la siguiente empieza en vocal, se conectan. ${sentence.es}`,
    hint: 'Conectar no es correr: las palabras se toman de la mano.',
    audioWord: sentence.text,
    sentence,
  };
}

function buildReduction(ctx: BuildContext, _sound: string, difficulty: 1 | 2 | 3): Exercise | null {
  const sentence = pickSentence(ctx.sentences, ctx.used, (candidate) => candidate.kind === 'reduction' && Boolean(candidate.spoken));
  if (!sentence || !sentence.spoken) return null;
  const others = ctx.sentences.filter((candidate) => candidate.kind === 'reduction' && candidate.spoken && candidate.spoken !== sentence.spoken);
  const wrong = sample(others, difficulty === 1 ? 1 : 3).map((candidate) => ({ label: candidate.spoken as string }));
  const { options, answer } = makeOptions({ label: sentence.spoken }, wrong);
  return {
    ...base(ctx, 'reduction', 'REDUCTION', difficulty),
    prompt: sentence.text,
    instruction: 'Habla cuidada → habla natural. ¿Cuál es la versión reducida?',
    options,
    answer,
    explanation: `${sentence.text} → ${sentence.spoken} · La reducción es una opción de fluidez, no una obligación. ${sentence.es}`,
    hint: 'going to → gonna · want to → wanna · let me → lemme.',
    audioWord: sentence.text,
    sentence,
  };
}

/* ------------------------------------------------------------------ */
/*  Session builders                                                   */
/* ------------------------------------------------------------------ */

type Builder = (ctx: BuildContext, sound: string, difficulty: 1 | 2 | 3) => Exercise | null;

const BUILDERS: Record<ExerciseType, Builder> = {
  'word-ipa': buildWordIpa,
  'ipa-word': buildIpaWord,
  'listen-ipa': buildListenIpa,
  'minimal-pair': buildMinimalPair,
  'odd-one-out': buildOddOneOut,
  mouth: buildMouth,
  'ipa-fill': buildIpaFill,
  speak: buildSpeak,
  sentence: buildSentenceExercise,
  'count-sounds': buildCountSounds,
  syllables: buildSyllables,
  'sound-idea': buildSoundIdea,
  voiced: buildVoiced,
  'silent-e': buildSilentE,
  'ed-ending': buildEdEnding,
  stress: buildStress,
  emphasis: buildEmphasis,
  intonation: buildIntonation,
  linking: buildLinking,
  reduction: buildReduction,
};

/** Fallback order when a drill cannot be built from the available material. */
const FALLBACKS: ExerciseType[] = ['word-ipa', 'listen-ipa', 'minimal-pair', 'speak', 'sentence', 'stress', 'intonation', 'reduction'];

function buildFromTypes(ctx: BuildContext, types: ExerciseType[], sounds: string[], difficulties: (1 | 2 | 3)[]): Exercise[] {
  const exercises: Exercise[] = [];
  types.forEach((type, index) => {
    const sound = sounds.length ? sounds[index % sounds.length] : ctx.unit.phoneme;
    const difficulty = difficulties[index] ?? 2;
    let exercise = BUILDERS[type](ctx, sound, difficulty);
    if (!exercise) {
      for (const fallback of FALLBACKS) {
        if (fallback === type) continue;
        exercise = BUILDERS[fallback](ctx, sound, difficulty);
        if (exercise) break;
      }
    }
    if (exercise) exercises.push(exercise);
  });
  return exercises;
}

const difficultyFor = (route: Route, count: number): (1 | 2 | 3)[] =>
  Array.from({ length: count }, (_, index) => {
    const progress = index / Math.max(1, count - 1);
    if (route === 'starter') return progress < 0.5 ? 1 : 2;
    if (route === 'pro') return progress < 0.3 ? 2 : 3;
    return progress < 0.3 ? 1 : progress < 0.7 ? 2 : 3;
  });

const contextFor = (unit: Unit, state: AppState, focus?: string[]): BuildContext => {
  const review = unit.kind === 'project';
  return {
    unit,
    pool: review ? ALL_WORDS.filter((word) => isPhoneme(word.sound) || word.syllables) : poolForUnit(unit),
    pairs: review ? ALL_PAIRS : unit.pairs.length ? unit.pairs : ALL_PAIRS,
    sentences: review ? ALL_SENTENCES : [...unit.sentences, ...unit.connect.phrases],
    used: new Set(),
    state,
    focus: focus ?? (unit.sounds.some(isPhoneme) ? unit.sounds : undefined),
  };
};

export function buildSession(config: SessionConfig, state: AppState): Exercise[] {
  const route = state.profile.route ?? 'core';

  if (config.mode === 'boss' && config.unitId) {
    return buildBossSession(state, config.unitId);
  }

  if (config.mode === 'lesson' || config.mode === 'boss') {
    const unit = config.unitId ? UNIT_BY_ID[config.unitId] : null;
    if (!unit) return [];
    const ctx = contextFor(unit, state);
    const types = unit.drills.slice(0, config.count || unit.drills.length);
    const phonemes = unit.sounds.filter(isPhoneme);
    const sounds = phonemes.length ? shuffle(phonemes) : unit.sounds;
    return buildFromTypes(ctx, types, sounds, difficultyFor(route, types.length));
  }

  if (config.mode === 'practice' && config.sound) {
    const meta = SOUND_META.find((item) => item.sound === config.sound);
    const unit = meta ? UNIT_BY_ID[meta.unitId] : null;
    if (!unit) return [];
    const ctx = contextFor(unit, state, withVariants([config.sound]));
    if (isPhoneme(config.sound)) {
      // Every word of the book with this sound (the unit may barely teach it), the unit's words as distractors.
      const focusWords = ALL_WORDS.filter((word) => word.sound && ctx.focus?.includes(word.sound));
      ctx.pool = uniqueBy([...focusWords, ...ctx.pool], wordKey);
      ctx.strict = true;
    }
    const types: ExerciseType[] = isPhoneme(config.sound)
      ? ['listen-ipa', 'word-ipa', 'minimal-pair', 'ipa-fill', 'odd-one-out', 'mouth', 'speak']
      : [...unit.drills.filter((type) => type !== 'speak').slice(0, 6), 'speak'];
    return buildFromTypes(ctx, types.slice(0, config.count || types.length), [config.sound], difficultyFor(route, types.length));
  }

  // Adaptive daily / review session across the whole book.
  const focus = withVariants(config.sound ? [config.sound] : weakSounds(state.mastery, 3).filter(isPhoneme));
  const focusPool = ALL_WORDS.filter((word) => word.sound && focus.includes(word.sound));
  const pool = focusPool.length >= 10 ? focusPool : ALL_WORDS.filter((word) => isPhoneme(word.sound));
  const anchorUnit = UNIT_BY_ID[SOUND_META.find((meta) => meta.sound === focus[0])?.unitId ?? 'u03'] ?? UNITS[2];
  const ctx: BuildContext = {
    unit: anchorUnit,
    pool,
    pairs: ALL_PAIRS,
    sentences: ALL_SENTENCES,
    used: new Set(),
    state,
    focus,
  };

  const avg = focus.reduce((sum, sound) => sum + (state.mastery[sound]?.score ?? 18), 0) / Math.max(1, focus.length);
  const types: ExerciseType[] =
    avg < 40
      ? ['word-ipa', 'listen-ipa', 'ipa-word', 'mouth', 'ipa-fill', 'listen-ipa', 'minimal-pair', 'odd-one-out', 'speak', 'word-ipa']
      : avg < 66
        ? ['listen-ipa', 'word-ipa', 'minimal-pair', 'ipa-fill', 'odd-one-out', 'ipa-word', 'mouth', 'listen-ipa', 'speak', 'sentence']
        : ['listen-ipa', 'ipa-fill', 'minimal-pair', 'odd-one-out', 'sentence', 'word-ipa', 'speak', 'listen-ipa', 'ipa-word', 'ipa-fill'];
  const difficulties = avg < 40 ? difficultyFor('starter', 10) : avg < 66 ? difficultyFor('core', 10) : difficultyFor('pro', 10);

  const exercises = buildFromTypes(ctx, types, shuffle([...focus, ...focus]), difficulties);

  // Due mistakes first, most overdue first: repetition beats random review.
  // A review session is made of them; a daily session keeps half its slots for new work.
  const reviewSlots = config.mode === 'review' ? config.count : Math.ceil(config.count / 2);
  const dueMistakes = state.mistakes
    .filter((mistake) => mistake.due <= Date.now())
    .sort((a, b) => a.due - b.due)
    .slice(0, reviewSlots);
  if (dueMistakes.length) {
    const reviewExercises = dueMistakes
      .map((mistake) => {
        const word =
          ALL_WORDS.find((candidate) => candidate.word === mistake.word && candidate.ipa === mistake.ipa) ??
          WORD_BY_TEXT[mistake.word] ?? { word: mistake.word, ipa: mistake.ipa, es: '', sound: mistake.sound };
        const others = sample(pool.filter((candidate) => wordKey(candidate) !== wordKey(word)), 6);
        const reviewCtx: BuildContext = {
          unit: UNIT_BY_ID[mistake.unitId] ?? anchorUnit,
          pool: [word, ...others],
          pairs: [],
          sentences: [],
          // The other words only feed the distractors: the exercise is about the mistake itself.
          used: new Set(others.map(wordKey)),
          state,
          focus: [mistake.sound],
        };
        return Math.random() < 0.5 ? buildWordIpa(reviewCtx, mistake.sound, 2) : buildListenIpa(reviewCtx, mistake.sound, 2);
      })
      .filter((exercise): exercise is Exercise => Boolean(exercise));
    return [...reviewExercises, ...exercises].slice(0, config.count);
  }

  return exercises.slice(0, config.count);
}

/* ------------------------------------------------------------------ */
/*  Completion                                                         */
/* ------------------------------------------------------------------ */

const BOX_DAYS = [1, 3, 7, 14, 30];

/**
 * Streak after studying today. Yesterday continues it; a longer gap is bridged
 * when the learner owns enough freezes (they are consumed), even if the app
 * stayed open across the missed days.
 */
function advanceStreak(state: AppState, today: string): { streak: number; freezes: number } {
  const { lastStudyDay, streak, freezes } = state;
  if (!lastStudyDay || streak <= 0) return { streak: 1, freezes };
  const gap = daysBetween(lastStudyDay, today);
  if (gap <= 0) return { streak: Math.max(1, streak), freezes };
  if (gap === 1) return { streak: streak + 1, freezes };
  const misses = gap - 1;
  return misses <= freezes ? { streak: streak + 1, freezes: freezes - misses } : { streak: 1, freezes };
}

export function commitSession(
  state: AppState,
  config: SessionConfig,
  exercises: Exercise[],
  results: ExerciseResult[],
  durationMs: number,
): { next: AppState; summary: SessionSummary } {
  const exerciseById = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  // A block-exam timeout is a wrong answer, never a skip: letting the clock run
  // out must not remove the question from the score.
  const counts = (result: ExerciseResult) => !result.skipped || Boolean(result.timedOut);
  const answered = results.filter(counts);
  const correctCount = results.filter((result) => result.correct).length;
  const accuracy = answered.length ? Math.round((correctCount / answered.length) * 100) : 0;

  let maxCombo = 0;
  let combo = 0;
  for (const result of results) {
    if (!counts(result)) continue;
    if (result.correct) {
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
    } else {
      combo = 0;
    }
  }

  const stars = accuracy >= 90 ? 3 : accuracy >= 75 ? 2 : accuracy >= 50 ? 1 : 0;
  const completionBonus = config.mode === 'boss' ? 40 : 25;
  const perfectBonus = accuracy === 100 && answered.length >= 5 ? 20 : 0;
  const starsBonus = stars === 3 ? 15 : 0;
  let earnedXp = results.reduce((sum, result) => sum + result.xp, 0) + completionBonus + perfectBonus + starsBonus;
  let earnedGems = 5 + stars * 2;

  const now = Date.now();
  const today = localDayKey();

  // XP booster from the gem shop (one day, ×1.5).
  const boosterActive = (state.inventory?.boosterUntil ?? 0) > now;
  if (boosterActive) earnedXp = Math.round(earnedXp * 1.5);
  const beforeMastery: Record<string, number> = {};
  const nextMastery = { ...state.mastery };

  for (const result of results) {
    if (!counts(result)) continue;
    const exercise = exerciseById.get(result.exerciseId);
    if (!exercise) continue;
    const sound = exercise.sound;
    const current = nextMastery[sound];
    if (!current) continue;
    if (!(sound in beforeMastery)) beforeMastery[sound] = current.score;
    const delta = result.correct ? 4 + exercise.difficulty * 2 : -(3 + exercise.difficulty * 2);
    nextMastery[sound] = {
      ...current,
      score: Math.max(0, Math.min(100, current.score + delta)),
      attempts: current.attempts + 1,
      correct: current.correct + (result.correct ? 1 : 0),
      lastSeen: now,
      streak: result.correct ? current.streak + 1 : 0,
    };
  }

  // Units (only real lessons update unit progress).
  const nextUnits = { ...state.units };
  if (config.mode === 'lesson' && config.unitId) {
    const previous = nextUnits[config.unitId] ?? {
      unitId: config.unitId,
      stars: 0,
      bestAccuracy: 0,
      sessions: 0,
    };
    nextUnits[config.unitId] = {
      ...previous,
      stars: Math.max(previous.stars, stars),
      bestAccuracy: Math.max(previous.bestAccuracy, accuracy),
      sessions: previous.sessions + 1,
      completedAt: previous.completedAt ?? (stars >= 1 ? now : undefined),
    };
  }

  // Block exam (boss): pass at 70% accuracy; best score is kept.
  let bossResult: SessionSummary['boss'] | undefined;
  const nextBossDone = { ...state.bossDone };
  if (config.mode === 'boss' && config.unitId) {
    const passed = accuracy >= BOSS_PASS_MARK;
    if (passed) {
      nextBossDone[config.unitId] = Math.max(nextBossDone[config.unitId] ?? 0, accuracy);
      earnedXp += 60;
      earnedGems += 25;
    }
    bossResult = { moduleId: config.unitId, passed, accuracy };
  }

  // Mistakes & spaced repetition.
  const nextMistakes = [...state.mistakes];
  for (const result of results) {
    if (!counts(result)) continue;
    const exercise = exerciseById.get(result.exerciseId);
    const word = exercise?.word;
    if (!exercise || !word) continue;
    const index = nextMistakes.findIndex((item) => item.word === word.word && item.ipa === word.ipa);
    if (result.correct) {
      // Only a review that was due moves the word up a box: answering it again
      // the same afternoon must not send it straight to the 30-day interval.
      if (index >= 0 && nextMistakes[index].due <= now) {
        const item = nextMistakes[index];
        const box = Math.min(item.box + 1, BOX_DAYS.length - 1);
        nextMistakes[index] = { ...item, box, due: now + BOX_DAYS[box] * 86_400_000 };
      }
    } else {
      if (index >= 0) {
        nextMistakes[index] = {
          ...nextMistakes[index],
          box: 0,
          lapses: nextMistakes[index].lapses + 1,
          due: now + 86_400_000,
        };
      } else {
        nextMistakes.push({
          word: word.word,
          ipa: word.ipa,
          sound: exercise.sound,
          unitId: exercise.unitId,
          due: now + 86_400_000,
          box: 0,
          lapses: 1,
        });
      }
    }
  }

  // Daily stats.
  const previousDay = state.daily[today] ?? {
    date: today,
    xp: 0,
    exercises: 0,
    correct: 0,
    minutes: 0,
    sessions: 0,
  };
  const minutes = Math.max(1, Math.round(durationMs / 60_000));
  const nextDaily = {
    ...state.daily,
    [today]: {
      ...previousDay,
      xp: previousDay.xp + earnedXp,
      exercises: previousDay.exercises + answered.length,
      correct: previousDay.correct + correctCount,
      minutes: previousDay.minutes + minutes,
      sessions: previousDay.sessions + 1,
    },
  };

  const { streak, freezes } = advanceStreak(state, today);

  // Quests.
  const quests = state.questDate === today ? state.quests : makeQuests(today);
  const speakCount = results.filter((result) => result.speakScore !== undefined && !result.skipped).length;
  const updatedQuests = quests.map((quest) => {
    const kind = questKind(quest.id);
    let delta = 0;
    if (kind === 'sessions') delta = 1;
    if (kind === 'correct') delta = correctCount;
    if (kind === 'xp') delta = earnedXp;
    if (kind === 'speaks') delta = speakCount;
    if (kind === 'review') delta = config.mode === 'review' || config.mode === 'daily' ? answered.length : 0;
    if (kind === 'combo') {
      return { ...quest, progress: Math.max(quest.progress, maxCombo) };
    }
    return { ...quest, progress: Math.min(quest.target, quest.progress + delta) };
  });

  const next: AppState = {
    ...state,
    xp: state.xp + earnedXp,
    gems: state.gems + earnedGems,
    streak,
    freezes,
    bestStreak: Math.max(state.bestStreak, streak),
    lastStudyDay: today,
    mastery: nextMastery,
    units: syncBadges({ ...state, units: nextUnits }).units,
    bossDone: nextBossDone,
    mistakes: nextMistakes,
    daily: nextDaily,
    questDate: today,
    quests: updatedQuests,
    totals: {
      ...state.totals,
      exercises: state.totals.exercises + answered.length,
      correct: state.totals.correct + correctCount,
      sessions: state.totals.sessions + 1,
      minutes: state.totals.minutes + minutes,
      bestCombo: Math.max(state.totals.bestCombo, maxCombo),
      speaks: state.totals.speaks + speakCount,
    },
  };

  const unlocked = newAchievements(next, accuracy, maxCombo);
  for (const id of unlocked) {
    next.achievements = { ...next.achievements, [id]: now };
  }
  if (unlocked.length) {
    earnedGems += unlocked.length * 10;
    next.gems += unlocked.length * 10;
  }

  const masteryDelta = Object.keys(beforeMastery)
    .map((sound) => ({
      sound,
      before: beforeMastery[sound],
      after: next.mastery[sound]?.score ?? beforeMastery[sound],
    }))
    .filter((entry) => entry.before !== entry.after);

  const levelBefore = levelFromXp(state.xp).level;
  const levelAfter = levelFromXp(next.xp).level;
  const note =
    bossResult
      ? bossResult.passed
        ? 'Examen del bloque aprobado. El siguiente módulo te espera.'
        : 'Examen no aprobado: repasa las unidades del bloque y vuelve a intentarlo.'
      : stars === 3
        ? 'Sesión perfecta. Tu oído está afinado.'
        : levelAfter > levelBefore
          ? 'Subiste de nivel. El siguiente sonido te espera.'
          : stars >= 1
            ? 'Progreso guardado. La constancia hace el acento.'
            : 'Sigue practicando: el oído se entrena con repetición.';

  return {
    next,
    summary: {
      config,
      results,
      accuracy,
      xp: earnedXp,
      gems: earnedGems,
      maxCombo,
      duration: Math.round(durationMs / 1000),
      stars,
      mastery: masteryDelta,
      newAchievements: unlocked,
      levelBefore,
      levelAfter,
      boss: bossResult,
      note,
    },
  };
}

/* ------------------------------------------------------------------ */
/*  Image cards ("¿Qué es esto?")                                      */
/* ------------------------------------------------------------------ */

export interface FlashcardResult {
  word: string;
  ipa: string;
  sound: string;
  known: boolean;
  /** Guessed by typing the word before the reveal (harder, better paid). */
  typed?: boolean;
}

/**
 * Commits a round of image flashcards: XP, gems, streak, daily goal,
 * quests, mastery and spaced repetition for the words you missed.
 */
export function commitFlashcards(
  state: AppState,
  results: FlashcardResult[],
  durationMs: number,
): { next: AppState; earnedXp: number; unlocked: string[] } {
  const knownCount = results.filter((result) => result.known).length;
  const total = results.length;
  const accuracy = total ? Math.round((knownCount / total) * 100) : 0;

  let maxCombo = 0;
  let combo = 0;
  for (const result of results) {
    if (result.known) {
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
    } else {
      combo = 0;
    }
  }

  const completionBonus = total >= 10 ? 15 : 0;
  // Typing the answer is harder than self-reporting: it pays 15 XP instead of 10.
  const baseXp = results.reduce((sum, result) => sum + (result.known ? (result.typed ? 15 : 10) : 2), 0) + completionBonus;
  const earnedXp = (state.inventory?.boosterUntil ?? 0) > Date.now() ? Math.round(baseXp * 1.5) : baseXp;
  const earnedGems = 3 + Math.round(knownCount / 3);

  const now = Date.now();
  const today = localDayKey();

  const nextMastery = { ...state.mastery };
  for (const result of results) {
    const current = nextMastery[result.sound];
    if (!current) continue;
    const delta = result.known ? 3 : -1;
    nextMastery[result.sound] = {
      ...current,
      score: Math.max(0, Math.min(100, current.score + delta)),
      attempts: current.attempts + 1,
      correct: current.correct + (result.known ? 1 : 0),
      lastSeen: now,
      streak: result.known ? current.streak + 1 : 0,
    };
  }

  // Spaced repetition: words you missed come back tomorrow.
  const nextMistakes = [...state.mistakes];
  for (const result of results) {
    const index = nextMistakes.findIndex((item) => item.word === result.word && item.ipa === result.ipa);
    if (result.known) {
      if (index >= 0) {
        const item = nextMistakes[index];
        const box = Math.min(item.box + 1, BOX_DAYS.length - 1);
        nextMistakes[index] = { ...item, box, due: now + BOX_DAYS[box] * 86_400_000 };
      }
    } else if (index >= 0) {
      const item = nextMistakes[index];
      nextMistakes[index] = { ...item, box: 0, lapses: item.lapses + 1, due: now + 86_400_000 };
    } else {
      nextMistakes.push({
        word: result.word,
        ipa: result.ipa,
        sound: result.sound,
        unitId: SOUND_META.find((meta) => meta.sound === result.sound)?.unitId ?? 'u03',
        due: now + 86_400_000,
        box: 0,
        lapses: 1,
      });
    }
  }

  const previousDay = state.daily[today] ?? {
    date: today,
    xp: 0,
    exercises: 0,
    correct: 0,
    minutes: 0,
    sessions: 0,
  };
  const minutes = Math.max(1, Math.round(durationMs / 60_000));

  const { streak, freezes } = advanceStreak(state, today);

  const quests = state.questDate === today ? state.quests : makeQuests(today);
  const updatedQuests = quests.map((quest) => {
    const kind = questKind(quest.id);
    if (kind === 'combo') return { ...quest, progress: Math.max(quest.progress, maxCombo) };
    let delta = 0;
    if (kind === 'sessions') delta = 1;
    else if (kind === 'correct') delta = knownCount;
    else if (kind === 'xp') delta = earnedXp;
    else if (kind === 'review') delta = total - knownCount;
    return { ...quest, progress: Math.min(quest.target, quest.progress + delta) };
  });

  const next: AppState = {
    ...state,
    xp: state.xp + earnedXp,
    gems: state.gems + earnedGems,
    streak,
    freezes,
    bestStreak: Math.max(state.bestStreak, streak),
    lastStudyDay: today,
    mastery: nextMastery,
    mistakes: nextMistakes,
    daily: {
      ...state.daily,
      [today]: {
        ...previousDay,
        xp: previousDay.xp + earnedXp,
        exercises: previousDay.exercises + total,
        correct: previousDay.correct + knownCount,
        minutes: previousDay.minutes + minutes,
        sessions: previousDay.sessions + 1,
      },
    },
    questDate: today,
    quests: updatedQuests,
    totals: {
      ...state.totals,
      exercises: state.totals.exercises + total,
      correct: state.totals.correct + knownCount,
      sessions: state.totals.sessions + 1,
      minutes: state.totals.minutes + minutes,
      bestCombo: Math.max(state.totals.bestCombo, maxCombo),
    },
  };

  const unlocked = newAchievements(next, accuracy, maxCombo);
  for (const id of unlocked) {
    next.achievements = { ...next.achievements, [id]: now };
    next.gems += 10;
  }

  return { next, earnedXp, unlocked };
}

/* ------------------------------------------------------------------ */
/*  Block exams ("Examen del bloque")                                  */
/* ------------------------------------------------------------------ */

/** All three units of the module have at least one star (or an administrator opened everything): the exam is open. */
export function bossReady(moduleId: string, state: AppState): boolean {
  const units = moduleUnits(moduleId);
  if (!units.length) return false;
  return unlocksEverything(state) || units.every((unit) => (state.units[unit.id]?.stars ?? 0) >= 1);
}

export function bossPassed(moduleId: string, state: AppState): boolean {
  return (state.bossDone?.[moduleId] ?? 0) >= BOSS_PASS_MARK;
}

/** First module whose exam is available and not yet passed (null when none). */
export function nextBossModule(state: AppState): string | null {
  const modules = [...new Set(UNITS.map((unit) => unit.moduleId))];
  return modules.find((moduleId) => bossReady(moduleId, state) && !bossPassed(moduleId, state)) ?? null;
}

/**
 * Block exam: eight mixed exercises drawn from the module's three units,
 * pro-level difficulty, no mic required (fair for classrooms without headsets).
 */
export function buildBossSession(state: AppState, moduleId: string): Exercise[] {
  const units = moduleUnits(moduleId);
  if (!units.length) return [];
  const perUnit = Math.max(2, Math.ceil(8 / units.length));
  const grouped = units.map((unit) => {
    const ctx = contextFor(unit, state);
    const types = unit.drills.filter((type) => type !== 'speak').slice(0, perUnit);
    const phonemes = unit.sounds.filter(isPhoneme);
    const sounds = phonemes.length ? shuffle(phonemes) : unit.sounds;
    return buildFromTypes(ctx, types, sounds, difficultyFor('pro', types.length));
  });
  // Interleave one exercise per unit so the exam feels varied, not sequential.
  const balanced: Exercise[] = [];
  for (let index = 0; index < perUnit; index += 1) {
    for (const group of grouped) {
      if (group[index]) balanced.push(group[index]);
    }
  }
  return balanced.slice(0, 8);
}

/* ------------------------------------------------------------------ */
/*  Progression helpers                                                */
/* ------------------------------------------------------------------ */

export function isUnitUnlocked(unitId: string, state: AppState): boolean {
  const unit = UNIT_BY_ID[unitId];
  if (!unit) return false;
  if (unit.order === 0 || unlocksEverything(state)) return true;
  const previous = UNITS.find((candidate) => candidate.order === unit.order - 1);
  if (!previous) return true;
  return (state.units[previous.id]?.stars ?? 0) >= 1;
}

export function nextUnit(state: AppState): Unit {
  const next = UNITS.find((unit) => (state.units[unit.id]?.stars ?? 0) < 1 && isUnitUnlocked(unit.id, state));
  if (next) return next;
  const unlocked = UNITS.filter((unit) => isUnitUnlocked(unit.id, state));
  return unlocked[unlocked.length - 1] ?? UNITS[0];
}

export function completedCount(state: AppState): number {
  return UNITS.filter((unit) => (state.units[unit.id]?.stars ?? 0) >= 1).length;
}

/* ------------------------------------------------------------------ */
/*  Voice Lab (PROVE) and badges                                       */
/* ------------------------------------------------------------------ */

/** A unit badge needs the lesson (LMS mission) with ≥1 star and a Voice Lab submission. */
export function badgeEarned(unitId: string, state: AppState): boolean {
  const progress = state.units[unitId];
  return Boolean(progress && progress.stars >= 1 && progress.voiceLabAt);
}

export function lessonDone(unitId: string, state: AppState): boolean {
  return (state.units[unitId]?.stars ?? 0) >= 1;
}

export function voiceLabDone(unitId: string, state: AppState): boolean {
  return Boolean(state.units[unitId]?.voiceLabAt);
}

const VOICE_LAB_XP: Record<VoiceLabEntry['kind'], number> = { diagnostic: 40, unit: 60, checkpoint: 80, final: 120 };
/** A submission of the same kind for the same unit pays again only after this pause. */
const VOICE_LAB_COOLDOWN_MS = 20 * 60 * 60 * 1000;

/**
 * Records a Voice Lab submission: XP, daily stats, badge and (for U06/U12) the course milestones.
 * The entry is always kept, but it only counts as evidence (badge, certification)
 * when its audio was stored and it is long enough, and it only pays XP once per
 * cooldown, for an unlocked unit.
 */
export function commitVoiceLab(
  state: AppState,
  entry: VoiceLabEntry,
  options: { evidenceSaved?: boolean } = {},
): { next: AppState; earnedXp: number; badge: string | null } {
  const now = Date.now();
  const today = localDayKey();
  const minutes = Math.max(1, Math.round(entry.duration / 60));
  const stored: VoiceLabEntry = { ...entry, audioSaved: options.evidenceSaved !== false && entry.audioSaved !== false };
  const evidence = countsAsEvidence(stored) && (!stored.unitId || isUnitUnlocked(stored.unitId, state));

  const rewardKey = `${stored.kind}:${stored.unitId ?? 'none'}`;
  const rewards = state.voiceLabRewards ?? {};
  const lastRewardAt = rewards[rewardKey] ?? 0;
  const alreadyPaid = stored.kind === 'diagnostic' ? lastRewardAt > 0 : now - lastRewardAt < VOICE_LAB_COOLDOWN_MS;
  const rewarded = evidence && !alreadyPaid;
  const earnedXp = rewarded ? VOICE_LAB_XP[stored.kind] : 0;

  const nextUnits = { ...state.units };
  let badge: string | null = null;
  if (stored.unitId && evidence) {
    const previous = nextUnits[stored.unitId] ?? { unitId: stored.unitId, stars: 0, bestAccuracy: 0, sessions: 0 };
    const updated = { ...previous, voiceLabAt: previous.voiceLabAt ?? now };
    if (updated.stars >= 1 && !updated.badgeAt) {
      updated.badgeAt = now;
      badge = UNIT_BY_ID[stored.unitId]?.badge ?? null;
    }
    nextUnits[stored.unitId] = updated;
  }
  const earnedGems = rewarded ? (badge ? 15 : 5) : 0;

  const previousDay = state.daily[today] ?? { date: today, xp: 0, exercises: 0, correct: 0, minutes: 0, sessions: 0 };
  const { streak, freezes } = advanceStreak(state, today);
  const quests = state.questDate === today ? state.quests : makeQuests(today);
  const updatedQuests = quests.map((quest) => {
    const kind = questKind(quest.id);
    if (kind === 'speaks' && evidence) return { ...quest, progress: Math.min(quest.target, quest.progress + 1) };
    if (kind === 'xp') return { ...quest, progress: Math.min(quest.target, quest.progress + earnedXp) };
    return quest;
  });

  const next: AppState = {
    ...state,
    xp: state.xp + earnedXp,
    gems: state.gems + earnedGems,
    streak,
    freezes,
    bestStreak: Math.max(state.bestStreak, streak),
    lastStudyDay: today,
    units: syncBadges({ ...state, units: nextUnits }).units,
    voiceLab: [...state.voiceLab.filter((item) => item.id !== stored.id), stored],
    voiceLabRewards: rewarded ? { ...rewards, [rewardKey]: now } : rewards,
    daily: {
      ...state.daily,
      [today]: { ...previousDay, xp: previousDay.xp + earnedXp, minutes: previousDay.minutes + minutes },
    },
    questDate: today,
    quests: updatedQuests,
    totals: { ...state.totals, speaks: state.totals.speaks + 1, minutes: state.totals.minutes + minutes },
    profile: stored.kind === 'diagnostic' && evidence ? { ...state.profile, placementDone: true } : state.profile,
  };

  // No session accuracy here: -1 keeps "perfect session" achievements out of reach.
  const unlocked = newAchievements(next, -1, 0);
  for (const id of unlocked) {
    next.achievements = { ...next.achievements, [id]: now };
    next.gems += 10;
  }

  return { next, earnedXp, badge };
}

/**
 * Deletes a Voice Lab entry. When no valid evidence is left for that unit, the
 * unit is no longer "Voice Lab saved" and its badge is withdrawn.
 */
export function removeVoiceLabEntry(state: AppState, entryId: string): AppState {
  const entry = state.voiceLab.find((item) => item.id === entryId);
  if (!entry) return state;
  const voiceLab = state.voiceLab.filter((item) => item.id !== entryId);
  const unitId = entry.unitId;
  if (!unitId || voiceLab.some((item) => item.unitId === unitId && countsAsEvidence(item))) return { ...state, voiceLab };
  const progress = state.units[unitId];
  if (!progress) return { ...state, voiceLab };
  const updated = { ...progress };
  delete updated.voiceLabAt;
  delete updated.badgeAt;
  return { ...state, voiceLab, units: { ...state.units, [unitId]: updated } };
}

/** Lesson completion can also unlock the badge if the Voice Lab was recorded first. */
export function syncBadges(state: AppState): AppState {
  let changed = false;
  const units = { ...state.units };
  for (const unit of UNITS) {
    const progress = units[unit.id];
    if (progress && progress.stars >= 1 && progress.voiceLabAt && !progress.badgeAt) {
      units[unit.id] = { ...progress, badgeAt: Date.now() };
      changed = true;
    }
  }
  return changed ? { ...state, units } : state;
}

export function completeGame(state: AppState, gameId: string): { next: AppState; earnedXp: number } {
  if (state.games[gameId]) return { next: state, earnedXp: 0 };
  const earnedXp = 50;
  const now = Date.now();
  const next: AppState = { ...state, games: { ...state.games, [gameId]: now }, xp: state.xp + earnedXp, gems: state.gems + 8 };
  const unlocked = newAchievements(next, 0, 0);
  for (const id of unlocked) {
    next.achievements = { ...next.achievements, [id]: now };
    next.gems += 10;
  }
  return { next, earnedXp };
}

export function moduleUnits(moduleId: string): Unit[] {
  return UNITS.filter((unit) => unit.moduleId === moduleId);
}
