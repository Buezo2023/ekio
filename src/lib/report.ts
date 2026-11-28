import type { AppState } from '../types';
import { CERTIFICATION, type CertificationRequirement } from '../data/book';
import { MODULES, SOUND_META, UNITS } from '../data/curriculum';
import { BOSS_PASS_MARK, badgeEarned, countsAsEvidence } from './engine';
import { getAverageMastery, getDynamicLevel } from './progress';
import { formatMinutes, percent } from './utils';

/**
 * The certification route (p.202) and the printable student report, computed
 * from any state: the learner's own (Progreso) or a student's backup opened in
 * the administration panel.
 */

export interface CertificationItem extends CertificationRequirement {
  done: boolean;
  value: string;
}

export interface CertificationStatus {
  items: CertificationItem[];
  done: number;
  /** Requirements the app can check: every one except the instructor's validation. */
  appVerifiedDone: number;
  appVerifiedTotal: number;
  /** Every app-verifiable requirement is met: only the instructor's validation is left. */
  readyForInstructor: boolean;
  completedUnits: number;
  badges: number;
  voiceLabUnits: number;
  hasDiagnostic: boolean;
  hasCheckpoint: boolean;
  hasFinal: boolean;
}

export function certificationStatus(state: AppState): CertificationStatus {
  const completedUnits = UNITS.filter((unit) => (state.units[unit.id]?.stars ?? 0) >= 1).length;
  const badges = UNITS.filter((unit) => badgeEarned(unit.id, state)).length;
  const voiceLabUnits = UNITS.filter((unit) => Boolean(state.units[unit.id]?.voiceLabAt)).length;
  // Only valid evidence counts: audio stored and long enough.
  const hasDiagnostic = state.voiceLab.some((entry) => entry.kind === 'diagnostic' && countsAsEvidence(entry));
  const hasCheckpoint = state.voiceLab.some((entry) => entry.kind === 'checkpoint' && countsAsEvidence(entry));
  const hasFinal = state.voiceLab.some((entry) => entry.kind === 'final' && countsAsEvidence(entry));
  const items = CERTIFICATION.map((requirement): CertificationItem => {
    switch (requirement.id) {
      case 'diagnostic':
        return { ...requirement, done: hasDiagnostic, value: hasDiagnostic ? 'Guardado' : 'Pendiente' };
      case 'workbook':
        // The physical notebook: the app counts the units completed digitally.
        return { ...requirement, done: completedUnits >= 10, value: `${completedUnits} de 12 unidades` };
      case 'lms': {
        // LMS missions live per module: all three units done closes the module.
        const modulesDone = MODULES.filter((module) => {
          const units = UNITS.filter((unit) => unit.moduleId === module.id);
          return units.length > 0 && units.every((unit) => (state.units[unit.id]?.stars ?? 0) >= 1);
        }).length;
        return { ...requirement, done: modulesDone >= 3, value: `${modulesDone} de ${MODULES.length} módulos` };
      }
      case 'voicelab':
        return { ...requirement, done: voiceLabUnits >= 8, value: `${voiceLabUnits} de 12` };
      case 'checkpoint':
        return { ...requirement, done: hasCheckpoint, value: hasCheckpoint ? 'Guardado' : 'Pendiente' };
      case 'final':
        return { ...requirement, done: hasFinal, value: hasFinal ? 'Guardado' : 'Pendiente' };
      default:
        return { ...requirement, done: false, value: 'Con tu instructor' };
    }
  });
  // The instructor validation can't be verified in-app: "ready" means every
  // app-verifiable requirement is met, not a perfect 7/7.
  const appVerified = items.filter((item) => item.id !== 'instructor');
  const appVerifiedDone = appVerified.filter((item) => item.done).length;
  return {
    items,
    done: items.filter((item) => item.done).length,
    appVerifiedDone,
    appVerifiedTotal: appVerified.length,
    readyForInstructor: appVerifiedDone === appVerified.length,
    completedUnits,
    badges,
    voiceLabUnits,
    hasDiagnostic,
    hasCheckpoint,
    hasFinal,
  };
}

/** Latest activity: the last study day or the last Voice Lab submission, whichever is newer (ms). */
export function lastActivity(state: AppState): number | null {
  const submissions = state.voiceLab.map((entry) => entry.createdAt);
  const studyDay = state.lastStudyDay ? new Date(`${state.lastStudyDay}T12:00:00`).getTime() : null;
  const all = [...submissions, ...(studyDay ? [studyDay] : [])];
  return all.length ? Math.max(...all) : null;
}

const MASTERY_GROUPS = [
  'Vocales cortas',
  'Vocales largas',
  'Diptongos',
  'Con R',
  'Oclusivas',
  'Fricativas',
  'Postalveolares y africadas',
  'Nasales y aproximantes',
  'Ritmo',
];

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);

/** The printable student report (HTML for the in-page `.print-report` container). */
export function buildReportHtml(state: AppState, now: number): string {
  const status = certificationStatus(state);
  const level = getDynamicLevel(state.mastery);
  const avg = getAverageMastery(state.mastery);
  const totalAccuracy = percent(state.totals.correct, state.totals.exercises);
  const groupRows = MASTERY_GROUPS.map((label) => {
    const metas = SOUND_META.filter((meta) => meta.group === label);
    const attempted = metas
      .map((meta) => state.mastery[meta.sound]?.score)
      .filter((score): score is number => typeof score === 'number');
    return {
      label,
      total: metas.length,
      attempted: attempted.length,
      avg: attempted.length ? Math.round(attempted.reduce((sum, score) => sum + score, 0) / attempted.length) : null,
    };
  });
  const bossRows = MODULES.map((module) => ({ numeral: module.numeral, title: module.title, score: state.bossDone[module.id] }));
  const unitEntries = state.voiceLab.filter((entry) => entry.kind === 'unit' && countsAsEvidence(entry)).length;
  const lastSubmission = state.voiceLab.reduce<number | null>(
    (latest, entry) => (latest === null || entry.createdAt > latest ? entry.createdAt : latest),
    null,
  );
  const formatDate = (timestamp: number) =>
    new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' }).format(timestamp);
  const generatedAt = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' }).format(now);
  const esc = escapeHtml;
  const profile = state.profile;

  return `
  <h1><span class="brand">ekio</span> · Informe del estudiante</h1>
  <p class="generated">Generado el ${esc(generatedAt)} · evidencia de la app, no reemplaza la observación en clase.</p>
  ${profile.role === 'admin' ? '<p class="generated">Perfil de administrador: datos de prueba, no de un estudiante.</p>' : ''}

  <h2>Estudiante</h2>
  <table class="meta-table">
    <tr><th>Estudiante</th><td>${esc(profile.name || 'Estudiante')}</td><th>Cohorte</th><td>${esc(profile.cohort || '—')}</td></tr>
    <tr><th>Instructor</th><td>${esc(profile.instructor || '—')}</td><th>Código</th><td>${esc(profile.accessCode || '—')}</td></tr>
    <tr><th>Ruta</th><td>${esc(profile.route === 'starter' ? 'Starter' : profile.route === 'pro' ? 'Pro Voice' : 'Core')}</td><th>Meta diaria</th><td>${profile.goal} XP</td></tr>
  </table>

  <h2>Resumen general</h2>
  <div class="grid">
    <div class="cell"><strong>${level.code}</strong><span>Nivel dinámico · ${esc(level.name)}</span></div>
    <div class="cell"><strong>${avg}%</strong><span>Dominio global de los 44 sonidos</span></div>
    <div class="cell"><strong>${totalAccuracy}%</strong><span>Precisión (${state.totals.correct}/${state.totals.exercises} respuestas)</span></div>
    <div class="cell"><strong>${esc(formatMinutes(state.totals.minutes))}</strong><span>Práctica en ${state.totals.sessions} sesiones</span></div>
    <div class="cell"><strong>${state.streak} días</strong><span>Racha actual (mejor: ${state.bestStreak})</span></div>
    <div class="cell"><strong>${status.completedUnits}/12</strong><span>Unidades con estrella · ${status.badges}/12 insignias</span></div>
  </div>

  <h2>Exámenes de bloque</h2>
  <table>
    <tr><th>Bloque</th><th>Módulo</th><th>Mejor resultado</th></tr>
    ${bossRows
      .map(
        (row) =>
          `<tr><td>${esc(row.numeral)}</td><td>${esc(row.title)}</td><td>${
            row.score !== undefined ? `<span class="${row.score >= BOSS_PASS_MARK ? 'done' : 'pending'}">${row.score}% · ${row.score >= BOSS_PASS_MARK ? 'aprobado' : 'no aprobado'}</span>` : 'Pendiente'
          }</td></tr>`,
      )
      .join('\n    ')}
  </table>

  <h2>Dominio por grupo de sonidos</h2>
  <table>
    <tr><th>Grupo</th><th>Promedio</th><th>Sonidos intentados</th></tr>
    ${groupRows
      .map(
        (row) =>
          `<tr><td>${esc(row.label)}</td><td>${row.avg !== null ? `${row.avg}%` : '—'}</td><td>${row.attempted} de ${row.total}</td></tr>`,
      )
      .join('\n    ')}
  </table>

  <h2>Certificación (p. 202)</h2>
  <ul>
    ${status.items
      .map(
        (item) =>
          `<li class="${item.done ? 'done' : 'pending'}">${item.done ? '✓' : '○'} ${esc(item.label)} — ${esc(item.value)}</li>`,
      )
      .join('\n    ')}
  </ul>

  <h2>Laboratorio de voz</h2>
  <ul>
    <li>${unitEntries} entregas de unidad · checkpoint: ${status.hasCheckpoint ? 'guardado' : 'pendiente'} · proyecto final: ${status.hasFinal ? 'guardado' : 'pendiente'}</li>
    <li>Diagnóstico inicial: ${status.hasDiagnostic ? 'guardado' : 'pendiente'} · última entrega: ${lastSubmission ? esc(formatDate(lastSubmission)) : '—'}</li>
  </ul>

  <footer>ekio · ${esc(generatedAt)} · Este informe resume la actividad digital del estudiante registrada en su dispositivo. Las grabaciones se revisan aparte.</footer>`;
}
