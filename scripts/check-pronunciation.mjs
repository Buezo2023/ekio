/**
 * Guards the voice-lab pronunciation scorer. The app marks a spoken answer
 * correct at >= 60, so this pins the behavior that matters around that line:
 *   - true homophones and correct answers pass (100),
 *   - vowel minimal pairs (what the lab teaches) fail (< 60),
 *   - an incidental consonant slip stays forgiving (>= 60),
 *   - phrases earn partial credit instead of collapsing.
 * Run after touching the homophone table, the phoneme model or the IPA dict.
 *
 *   npm run pronunciation:check
 */
import { createServer } from 'vite';

const PASS = 60; // mirrors `correct = score >= 60` in Lesson.tsx
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });

try {
  const { speechSimilarity, pronunciationHint } = await server.ssrLoadModule('/src/lib/pronunciation.ts');
  const pct = (a, b) => Math.round(speechSimilarity(a, b) * 100);

  const cases = [
    // Correct answers and true homophones must pass.
    ['I', 'I', 'exact', (v) => v === 100],
    ['eye', 'I', 'homophone eye/I', (v) => v === 100],
    ['write', 'right', 'homophone write/right', (v) => v === 100],
    ['sea', 'see', 'homophone sea/see', (v) => v === 100],
    ['two', 'to', 'homophone two/to', (v) => v === 100],
    ['flour', 'flower', 'homophone flour/flower', (v) => v === 100],
    ["they're", 'their', 'homophone theyre/their', (v) => v === 100],
    // Vowel minimal pairs — the whole point of the lab — must fail.
    ['sheep', 'ship', 'vowel pair sheep/ship', (v) => v < PASS],
    ['beat', 'bit', 'vowel pair beat/bit', (v) => v < PASS],
    ['feel', 'fill', 'vowel pair feel/fill', (v) => v < PASS],
    ['fool', 'full', 'vowel pair fool/full', (v) => v < PASS],
    ['boot', 'book', 'vowel pair boot/book', (v) => v < PASS],
    ['port', 'pot', 'vowel pair port/pot', (v) => v < PASS],
    ['shop', 'ship', 'vowel pair shop/ship', (v) => v < PASS],
    ['cop', 'cup', 'vowel pair cop/cup', (v) => v < PASS],
    ['coat', 'cat', 'vowel pair coat/cat', (v) => v < PASS],
    ['fall', 'full', 'vowel pair fall/full', (v) => v < PASS],
    ['pet', 'pit', 'unknown words, vowel slip pet/pit', (v) => v < PASS],
    // General American merges cot and caught: either is correct.
    ['cot', 'caught', 'GA merger cot≈caught', (v) => v === 100],
    // A consonant-only slip should stay forgiving on a vowel-focused lab.
    ['cot', 'pot', 'consonant slip cot/pot', (v) => v >= PASS],
    ['pit', 'bit', 'unknown word, consonant slip pit/bit', (v) => v >= PASS],
    // Phrases: partial credit, not collapse.
    ['the sun is hot', 'the son is hot', 'phrase w/ homophone', (v) => v === 100],
    ['I see the sheep', 'I see the ship', 'phrase, 1 vowel slip', (v) => v >= PASS && v < 100],
    ['hello world', 'goodbye everyone', 'totally different phrase', (v) => v < 40],
  ];

  let failures = 0;
  for (const [heard, target, label, ok] of cases) {
    const value = pct(heard, target);
    const pass = ok(value);
    if (!pass) failures += 1;
    console.log(`${pass ? 'ok  ' : 'FAIL'}  ${String(value).padStart(3)}%  ${label}  ("${heard}" vs "${target}")`);
  }

  // Vowel-slip hints: precise on minimal pairs, silent everywhere else.
  const hintCases = [
    ['ship', 'sheep', 'hint on vowel slip', (hint) => hint?.includes('/ɪ/') && hint.includes('/iː/')],
    ['sheep', 'sheep', 'no hint when correct', (hint) => hint === null],
    ['cot', 'pot', 'no hint on consonant slip', (hint) => hint === null],
    ['cot', 'caught', 'no hint on the GA merger', (hint) => hint === null],
    ['pot', 'port', 'hint on an R-coloured vowel', (hint) => hint?.includes('/ɔr/')],
    ['eye', 'I', 'no hint on homophone', (hint) => hint === null],
    ['hello', 'world', 'no hint on unknown words', (hint) => hint === null],
  ];
  for (const [heard, target, label, ok] of hintCases) {
    const hint = pronunciationHint(heard, target);
    const pass = ok(hint);
    if (!pass) failures += 1;
    console.log(`${pass ? 'ok  ' : 'FAIL'}  ${label}  → ${hint ? `"${hint}"` : 'null'}`);
  }

  console.log(failures ? `\n${failures} failing case(s)` : '\nall cases pass');
  process.exitCode = failures ? 1 : 0;
} finally {
  await server.close();
}
