import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, FileUp, KeyRound, LogOut, Printer, ShieldCheck, Users, X } from 'lucide-react';
import type { AppState, VoiceLabEntry } from '../types';
import { useApp } from '../context/AppContext';
import { DIAGNOSTIC, ROUTE_BY_ID, RUBRIC } from '../data/book';
import { MODULES, UNIT_BY_ID, UNITS } from '../data/curriculum';
import { accessCodeConfusion, formatAccessCode, isValidAccessCode, makeAccessCode } from '../lib/access';
import { parseBackup, type BackupContents } from '../lib/backup';
import { BOSS_PASS_MARK, MIN_EVIDENCE_SECONDS, badgeEarned, countsAsEvidence, lessonDone, voiceLabDone } from '../lib/engine';
import { buildReportHtml, certificationStatus, lastActivity } from '../lib/report';
import { audioExtension, saveFile } from '../lib/download';
import { formatMinutes, localDayKey, percent, uid } from '../lib/utils';
import { Badge, Button, Card, Stars, Toggle } from '../components/ui';
import { PageHeader } from '../components/shell';
import { PrintReport } from '../components/PrintReport';

const formatDate = (timestamp: number) => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' }).format(timestamp);
const formatDuration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Codes come from the browser's cryptographic generator when it exists. */
const secureRandom = () =>
  typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] / 4_294_967_296 : Math.random();

/** A spreadsheet-safe CSV cell: quoted when needed and never read as a formula. */
const csvCell = (value: string) => {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

const fileSlug = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);

/* ------------------------------------------------------------------ */
/*  Recordings of opened backups: one object URL per blob, freed when   */
/*  the backup is closed or the panel is left.                          */
/* ------------------------------------------------------------------ */

const recordingUrls = new Map<Blob, string>();

function recordingUrl(blob: Blob): string {
  let url = recordingUrls.get(blob);
  if (!url) {
    url = URL.createObjectURL(blob);
    recordingUrls.set(blob, url);
  }
  return url;
}

function releaseRecordings(blobs: Iterable<Blob>) {
  for (const blob of blobs) {
    const url = recordingUrls.get(blob);
    if (url) URL.revokeObjectURL(url);
    recordingUrls.delete(blob);
  }
}

/* ------------------------------------------------------------------ */
/*  Screen                                                             */
/* ------------------------------------------------------------------ */

export function AdminScreen() {
  const { state, saveProfile, toast } = useApp();
  const [confirmExit, setConfirmExit] = useState(false);
  const [reportHtml, setReportHtml] = useState<string | null>(null);
  const unlockAll = state.profile.unlockAll !== false;

  const exitAdmin = () => {
    saveProfile({ role: undefined, unlockAll: undefined });
    toast('Saliste del modo administrador. Este dispositivo vuelve a ser un perfil de estudiante.', 'success');
  };

  return (
    <div className="page page--admin">
      <PageHeader
        eyebrow="Administración · solo en este dispositivo"
        title={<>Panel de <em>administración.</em></>}
        description="Revisa todo el contenido, genera códigos de acceso y abre los respaldos de tus estudiantes para ver su avance y escuchar sus grabaciones. Nada de lo que hagas aquí sale de este navegador."
      />

      <div className="admin-grid">
        <Card className="admin-card">
          <div className="admin-card__head">
            <h2><ShieldCheck size={18} aria-hidden="true" /> Tu acceso</h2>
            <Badge tone="gold">Administrador</Badge>
          </div>
          <Toggle
            checked={unlockAll}
            onChange={(value) => saveProfile({ unlockAll: value })}
            label="Todo desbloqueado"
            hint="Abre las 12 unidades, los juegos y los exámenes de bloque. Desactívalo para ver la app como la ve un estudiante."
          />
          <p className="admin-card__note">
            Lo que practiques con este perfil son datos de prueba: no afectan a ningún estudiante, porque cada uno guarda su progreso en su
            propio dispositivo.
          </p>
          {confirmExit ? (
            <div className="settings-confirm" role="alertdialog" aria-label="Confirmar salida del modo administrador">
              <div>
                <AlertTriangle size={18} aria-hidden="true" />
                <span>Este dispositivo volverá a ser un perfil de estudiante. Para volver necesitarás el código de administrador.</span>
              </div>
              <div className="settings-confirm__actions">
                <Button variant="ghost" size="sm" onClick={() => setConfirmExit(false)}>Cancelar</Button>
                <Button variant="coral" size="sm" icon={<LogOut size={14} />} onClick={exitAdmin}>Salir</Button>
              </div>
            </div>
          ) : (
            <button className="text-link text-link--danger" onClick={() => setConfirmExit(true)}>
              <LogOut size={14} aria-hidden="true" /> Salir del modo administrador
            </button>
          )}
        </Card>

        <CodeTools />
      </div>

      <BackupReview onPrint={(student) => setReportHtml(buildReportHtml(student, Date.now()))} />

      <PrintReport html={reportHtml} onDone={() => setReportHtml(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Access codes                                                       */
/* ------------------------------------------------------------------ */

function CodeTools() {
  const { toast } = useApp();
  const [cohort, setCohort] = useState('');
  const [count, setCount] = useState('30');
  const [codes, setCodes] = useState<string[]>([]);
  const [codesCohort, setCodesCohort] = useState('');
  const [check, setCheck] = useState('');

  const generate = () => {
    const total = Math.min(200, Math.max(1, Math.round(Number(count)) || 1));
    const seen = new Set<string>();
    while (seen.size < total) seen.add(makeAccessCode(secureRandom));
    setCodes([...seen]);
    setCodesCohort(cohort.trim());
    setCount(String(total));
  };

  const download = () => {
    const csv = ['codigo,cohorte', ...codes.map((code) => `${code},${csvCell(codesCohort)}`)].join('\n');
    saveFile(new Blob([`${csv}\n`], { type: 'text/csv;charset=utf-8' }), `wca-codigos-${fileSlug(codesCohort) || 'cohorte'}-${localDayKey()}.csv`);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      toast(`${codes.length} ${codes.length === 1 ? 'código copiado' : 'códigos copiados'}.`, 'success');
    } catch {
      toast('No pudimos copiar. Descarga el archivo CSV.', 'info');
    }
  };

  const checked = check.trim();
  const valid = checked ? isValidAccessCode(checked) : null;
  const confusion = checked && !valid ? accessCodeConfusion(checked) : null;

  return (
    <Card className="admin-card">
      <div className="admin-card__head">
        <h2><KeyRound size={18} aria-hidden="true" /> Códigos de acceso</h2>
      </div>
      <form
        className="admin-codes__form"
        onSubmit={(event) => {
          event.preventDefault();
          generate();
        }}
      >
        <div className="field">
          <label htmlFor="admin-cohort">Cohorte</label>
          <input id="admin-cohort" className="input" value={cohort} onChange={(event) => setCohort(event.target.value)} placeholder="Ej. 2026-A" maxLength={24} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="admin-count">Cantidad</label>
          <input id="admin-count" className="input" type="number" inputMode="numeric" min={1} max={200} value={count} onChange={(event) => setCount(event.target.value)} />
        </div>
        <Button type="submit" variant="primary">Generar</Button>
      </form>

      {codes.length > 0 && (
        <div className="admin-codes">
          <div className="admin-codes__head">
            <span>
              {codes.length} {codes.length === 1 ? 'código' : 'códigos'}
              {codesCohort ? ` · cohorte ${codesCohort}` : ''}
            </span>
            <div>
              <Button variant="ghost" size="sm" icon={<Copy size={14} />} onClick={copy}>Copiar</Button>
              <Button variant="soft" size="sm" icon={<Download size={14} />} onClick={download}>Descargar CSV</Button>
            </div>
          </div>
          <ol className="admin-codes__list">
            {codes.map((code) => (
              <li key={code}>{code}</li>
            ))}
          </ol>
        </div>
      )}

      <div className="field admin-codes__check">
        <label htmlFor="admin-check">Comprobar un código</label>
        <input
          id="admin-check"
          className="input"
          value={check}
          onChange={(event) => setCheck(event.target.value.slice(0, 20))}
          placeholder="WCA-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-describedby="admin-check-result"
        />
        <small id="admin-check-result" className={valid ? 'field__ok' : undefined} aria-live="polite">
          {valid === null
            ? 'Útil cuando un estudiante no puede entrar: te dice si su código está bien escrito.'
            : valid
              ? `Código válido: ${formatAccessCode(checked)}`
              : confusion ?? 'Ese código no es válido.'}
        </small>
      </div>

      <p className="admin-card__note">
        Los códigos solo detectan errores de tipeo: alguien con conocimientos técnicos podría inventar uno válido, y no se pueden anular.
        Para eso hace falta el panel con servidor.
      </p>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/*  Student backups                                                    */
/* ------------------------------------------------------------------ */

interface OpenedBackup {
  id: string;
  fileName: string;
  contents: BackupContents;
  /** The student's state, with entries whose audio is not in the file marked as such. */
  state: AppState;
}

function withAudioFlags(contents: BackupContents): AppState {
  return {
    ...contents.state,
    voiceLab: contents.state.voiceLab.map((entry) =>
      entry.audioSaved === false || contents.recordings[entry.id] ? entry : { ...entry, audioSaved: false },
    ),
  };
}

function BackupReview({ onPrint }: { onPrint: (student: AppState) => void }) {
  const { toast } = useApp();
  const [items, setItems] = useState<OpenedBackup[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);

  // Leaving the panel forgets the backups and frees their recordings.
  useEffect(() => () => releaseRecordings([...recordingUrls.keys()]), []);

  useEffect(() => {
    if (selectedId) detailRef.current?.scrollIntoView({ block: 'start' });
  }, [selectedId]);

  const open = async (files: File[]) => {
    if (!files.length || reading) return;
    setReading(true);
    const opened: OpenedBackup[] = [];
    const failed: string[] = [];
    for (const file of files) {
      try {
        const contents = parseBackup(await file.text());
        opened.push({ id: uid('backup'), fileName: file.name, contents, state: withAudioFlags(contents) });
      } catch {
        failed.push(file.name);
      }
    }
    setReading(false);
    if (opened.length) {
      setItems((current) => {
        const known = new Set(current.map((item) => `${item.fileName}|${item.contents.exportedAt ?? ''}`));
        return [...current, ...opened.filter((item) => !known.has(`${item.fileName}|${item.contents.exportedAt ?? ''}`))];
      });
      if (opened.length === 1) setSelectedId(opened[0].id);
    }
    if (failed.length) {
      toast(failed.length === 1 ? `${failed[0]} no es un respaldo de ekio.` : `${failed.length} archivos no son respaldos de ekio.`, 'info');
    }
  };

  const close = (item: OpenedBackup) => {
    releaseRecordings(Object.values(item.contents.recordings));
    setItems((current) => current.filter((candidate) => candidate.id !== item.id));
    if (selectedId === item.id) setSelectedId(null);
  };

  const sorted = [...items].sort((a, b) => (a.state.profile.name || '').localeCompare(b.state.profile.name || '', 'es'));
  const selected = items.find((item) => item.id === selectedId) ?? null;

  return (
    <section className="admin-section">
      <div className="admin-section__head">
        <div>
          <div className="eyebrow">Revisión de estudiantes</div>
          <h2>Respaldos de tus estudiantes</h2>
          <p>
            Pide a cada estudiante que vaya a Ajustes → Exportar progreso y te envíe el archivo. Ábrelos aquí, varios a la vez: verás su avance,
            su certificación y sus grabaciones. Se leen solo en este navegador, no reemplazan tu progreso y se olvidan al salir de esta pantalla.
          </p>
        </div>
        <Button variant="primary" icon={<FileUp size={16} />} onClick={() => fileRef.current?.click()} disabled={reading}>
          {reading ? 'Leyendo…' : 'Abrir respaldos'}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          multiple
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            void open([...(event.target.files ?? [])]);
            event.target.value = '';
          }}
        />
      </div>

      {items.length === 0 ? (
        <Card className="admin-empty">
          <Users size={22} aria-hidden="true" />
          <p>Todavía no abriste ningún respaldo.</p>
        </Card>
      ) : (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Estudiante</th>
                <th scope="col">Unidades</th>
                <th scope="col">Insignias</th>
                <th scope="col">Grabaciones válidas</th>
                <th scope="col">Certificación</th>
                <th scope="col">Última actividad</th>
                <th scope="col"><span className="visually-hidden">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((item) => {
                const student = item.state;
                const cert = certificationStatus(student);
                const valid = student.voiceLab.filter(countsAsEvidence).length;
                const last = lastActivity(student);
                return (
                  <tr key={item.id} className={item.id === selectedId ? 'is-selected' : undefined}>
                    <th scope="row">
                      <strong>{student.profile.name || 'Estudiante'}</strong>
                      <small>{student.profile.cohort ? `Cohorte ${student.profile.cohort}` : item.fileName}</small>
                    </th>
                    <td>{cert.completedUnits}/12</td>
                    <td>{cert.badges}/12</td>
                    <td>{valid} de {student.voiceLab.length}</td>
                    <td>
                      <Badge tone={cert.readyForInstructor ? 'gold' : 'outline'}>
                        {cert.appVerifiedDone}/{cert.appVerifiedTotal}
                        {cert.readyForInstructor ? ' · lista' : ''}
                      </Badge>
                    </td>
                    <td>{last ? formatDate(last) : '—'}</td>
                    <td className="admin-table__actions">
                      <Button variant={item.id === selectedId ? 'soft' : 'ghost'} size="sm" onClick={() => setSelectedId(item.id === selectedId ? null : item.id)} aria-expanded={item.id === selectedId}>
                        {item.id === selectedId ? 'Ocultar' : 'Ver'}
                      </Button>
                      <button className="icon-btn icon-btn--sm" onClick={() => close(item)} aria-label={`Cerrar el respaldo de ${student.profile.name || 'Estudiante'}`}>
                        <X size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div ref={detailRef} className="admin-detail-anchor">
          <StudentDetail key={selected.id} item={selected} onPrint={() => onPrint(selected.state)} onClose={() => setSelectedId(null)} />
        </div>
      )}
    </section>
  );
}

const entryLabel = (entry: VoiceLabEntry) => {
  switch (entry.kind) {
    case 'diagnostic':
      return 'Diagnóstico inicial';
    case 'checkpoint':
      return 'Checkpoint de mitad de curso';
    case 'final':
      return 'Proyecto final';
    default: {
      const unit = entry.unitId ? UNIT_BY_ID[entry.unitId] : undefined;
      return unit ? `Unidad ${unit.week} · ${unit.badge}` : 'Entrega de unidad';
    }
  }
};

const scoreLabels = (entry: VoiceLabEntry): string[] =>
  entry.kind === 'diagnostic' ? DIAGNOSTIC.selfAssessment.skills : entry.kind === 'final' ? RUBRIC : [];

function evidenceStatus(entry: VoiceLabEntry, hasAudio: boolean): { ok: boolean; label: string } {
  if (!hasAudio) return { ok: false, label: 'Sin audio en el respaldo' };
  const minimum = MIN_EVIDENCE_SECONDS[entry.kind];
  if (entry.duration < minimum) return { ok: false, label: `Muy corta (mínimo ${minimum} s)` };
  return { ok: true, label: 'Evidencia válida' };
}

function StudentDetail({ item, onPrint, onClose }: { item: OpenedBackup; onPrint: () => void; onClose: () => void }) {
  const student = item.state;
  const profile = student.profile;
  const cert = certificationStatus(student);
  const last = lastActivity(student);
  const entries = [...student.voiceLab].sort((a, b) => b.createdAt - a.createdAt);
  const meta = [
    profile.cohort && `Cohorte ${profile.cohort}`,
    profile.instructor && `Instructor: ${profile.instructor}`,
    profile.accessCode && `Código ${profile.accessCode}`,
    `Ruta ${ROUTE_BY_ID[profile.route ?? 'core'].label}`,
  ].filter(Boolean);

  return (
    <Card className="admin-student">
      <header className="admin-student__head">
        <div>
          <div className="eyebrow">
            {item.fileName}
            {item.contents.exportedAt ? ` · respaldo del ${formatDate(item.contents.exportedAt)}` : ''}
          </div>
          <h3>{profile.name || 'Estudiante'}</h3>
          <p>{meta.join(' · ')}</p>
          {profile.role === 'admin' && <Badge tone="outline">Perfil de administrador: datos de prueba</Badge>}
        </div>
        <div className="admin-student__actions">
          <Button variant="primary" size="sm" icon={<Printer size={14} />} onClick={onPrint}>Imprimir informe</Button>
          <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={onClose}>Ocultar</Button>
        </div>
      </header>

      <dl className="admin-student__stats">
        <div><dt>XP</dt><dd>{student.xp.toLocaleString('es')}</dd></div>
        <div><dt>Sesiones</dt><dd>{student.totals.sessions}</dd></div>
        <div><dt>Precisión</dt><dd>{percent(student.totals.correct, student.totals.exercises)}%</dd></div>
        <div><dt>Práctica</dt><dd>{formatMinutes(student.totals.minutes)}</dd></div>
        <div><dt>Racha</dt><dd>{student.streak} días</dd></div>
        <div><dt>Última actividad</dt><dd>{last ? formatDate(last) : '—'}</dd></div>
      </dl>

      <div className="admin-student__cols">
        <section>
          <h4>Unidades</h4>
          <div className="admin-table-scroll">
            <table className="admin-units">
              <thead>
                <tr>
                  <th scope="col">Unidad</th>
                  <th scope="col">Build</th>
                  <th scope="col">Voice Lab</th>
                  <th scope="col">Insignia</th>
                </tr>
              </thead>
              <tbody>
                {UNITS.map((unit) => {
                  const progress = student.units[unit.id];
                  return (
                    <tr key={unit.id}>
                      <th scope="row">
                        <span>U{String(unit.week).padStart(2, '0')}</span> {unit.titleEs}
                      </th>
                      <td>
                        {lessonDone(unit.id, student) ? (
                          <span className="admin-units__stars">
                            <Stars value={progress?.stars ?? 0} size={12} /> {progress?.bestAccuracy ?? 0}%
                          </span>
                        ) : (
                          <span className="admin-muted">—</span>
                        )}
                      </td>
                      <td>{voiceLabDone(unit.id, student) ? <Check size={15} aria-label="Guardado" /> : <span className="admin-muted">—</span>}</td>
                      <td>{badgeEarned(unit.id, student) ? <Badge tone="gold">{unit.badge}</Badge> : <span className="admin-muted">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <h4>Exámenes de bloque</h4>
          <ul className="admin-list">
            {MODULES.map((module) => {
              const score = student.bossDone[module.id];
              return (
                <li key={module.id}>
                  <span>Bloque {module.numeral} · {module.title}</span>
                  {score === undefined ? (
                    <span className="admin-muted">Pendiente</span>
                  ) : (
                    <Badge tone={score >= BOSS_PASS_MARK ? 'teal' : 'outline'}>{score}% · {score >= BOSS_PASS_MARK ? 'aprobado' : 'no aprobado'}</Badge>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <h4>
            Certificación · {cert.appVerifiedDone}/{cert.appVerifiedTotal} requisitos verificables
          </h4>
          <ul className="admin-list">
            {cert.items.map((requirement) => (
              <li key={requirement.id} className={requirement.done ? 'is-done' : undefined}>
                <span>
                  {requirement.done ? <Check size={14} aria-hidden="true" /> : <span className="admin-dot" aria-hidden="true" />} {requirement.label}
                  <small>Mínimo: {requirement.minimum}</small>
                </span>
                <strong>{requirement.id === 'instructor' ? 'Tú decides' : requirement.value}</strong>
              </li>
            ))}
          </ul>
          {cert.readyForInstructor && (
            <p className="admin-card__note">Cumple todo lo que la app puede verificar. Falta tu validación: escucha su proyecto final antes de aprobar.</p>
          )}
        </section>
      </div>

      <section className="admin-student__recordings">
        <h4>Grabaciones del Voice Lab · {entries.length}</h4>
        {entries.length ? (
          <ul className="admin-entries">
            {entries.map((entry) => (
              <EntryRow key={entry.id} entry={entry} blob={item.contents.recordings[entry.id]} studentName={profile.name} />
            ))}
          </ul>
        ) : (
          <p className="admin-muted">Este respaldo no tiene grabaciones.</p>
        )}
      </section>
    </Card>
  );
}

function EntryRow({ entry, blob, studentName }: { entry: VoiceLabEntry; blob?: Blob; studentName: string }) {
  const status = evidenceStatus(entry, Boolean(blob));
  const labels = scoreLabels(entry);
  const scores = entry.selfAssessment ?? [];
  return (
    <li className="admin-entry">
      <div className="admin-entry__head">
        <div>
          <strong>{entryLabel(entry)}</strong>
          <span>
            {formatDate(entry.createdAt)} · {formatDuration(entry.duration)}
          </span>
        </div>
        <Badge tone={status.ok ? 'teal' : 'outline'}>
          {status.ok ? <Check size={11} aria-hidden="true" /> : <AlertTriangle size={11} aria-hidden="true" />} {status.label}
        </Badge>
      </div>
      {blob && (
        <div className="admin-entry__player">
          <audio controls preload="metadata" src={recordingUrl(blob)} aria-label={`Grabación: ${entryLabel(entry)}`} />
          <Button
            variant="ghost"
            size="sm"
            icon={<Download size={14} />}
            onClick={() => saveFile(blob, `${fileSlug(studentName) || 'estudiante'}-${entry.unitId ?? entry.kind}-${localDayKey(new Date(entry.createdAt))}.${audioExtension(blob.type)}`)}
          >
            Descargar
          </Button>
        </div>
      )}
      {scores.some((value) => value > 0) && (
        <dl className="admin-entry__scores">
          {scores.map((value, index) => (
            <div key={labels[index] ?? index}>
              <dt>{labels[index] ?? `Criterio ${index + 1}`}</dt>
              <dd>{value > 0 ? `${value}/5` : '—'}</dd>
            </div>
          ))}
        </dl>
      )}
      {entry.evidence.length > 0 && (
        <ul className="admin-entry__evidence" aria-label="Lista de evidencia marcada por el estudiante">
          {entry.evidence.map((step) => (
            <li key={step}><Check size={11} aria-hidden="true" /> {step}</li>
          ))}
        </ul>
      )}
      {entry.note && <p className="admin-entry__note">{entry.note}</p>}
    </li>
  );
}
