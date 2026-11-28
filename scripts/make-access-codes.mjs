/**
 * Generates student access codes for a cohort (to print in the "Licencia y
 * acceso del estudiante" table, p.2 of the workbook).
 *
 *   npm run codes -- 30 2026-A        → 30 codes for cohort 2026-A (CSV on stdout)
 *   npm run codes -- 1                → one code
 */
import { makeAccessCode, isValidAccessCode, DEMO_ACCESS_CODE } from '../src/lib/access.ts';

const count = Math.max(1, Number(process.argv[2] ?? 1));
const cohort = process.argv[3] ?? '';
const seen = new Set();

console.log('codigo,cohorte');
while (seen.size < count) {
  const code = makeAccessCode();
  if (seen.has(code) || !isValidAccessCode(code)) continue;
  seen.add(code);
  console.log(`${code},${cohort}`);
}
console.error(`\n${count} códigos generados. Código de demostración del instructor: ${DEMO_ACCESS_CODE}`);
