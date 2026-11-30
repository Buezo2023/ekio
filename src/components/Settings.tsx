import { useRef, useState } from 'react';
import { AlertTriangle, Check, Database, Download, Info, KeyRound, RotateCcw, ShieldCheck, Upload, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { createBackup, parseBackup, restoreBackup, type BackupContents } from '../lib/backup';
import { saveSnapshot } from '../lib/storage';
import { saveFile } from '../lib/download';
import { adminCheckAvailable, isAdmin, keepDeviceRole, verifyAdminCode } from '../lib/admin';
import { localDayKey } from '../lib/utils';
import { Badge, Button, Modal, Segmented, Toggle } from './ui';
import { PrivacyContent } from './Privacy';
import { SupabaseAuth } from './SupabaseAuth';

const GOALS = [50, 100, 150, 250];

const formatDate = (timestamp: number) => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' }).format(timestamp);

export function SettingsModal({ open, onClose, onOpenAdmin }: { open: boolean; onClose: () => void; onOpenAdmin?: () => void }) {
  const { state, setState, saveProfile, saveSettings, resetAll, toast } = useApp();
  const [confirmReset, setConfirmReset] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pendingImport, setPendingImport] = useState<BackupContents | null>(null);
  const [importing, setImporting] = useState(false);
  const [adminCode, setAdminCode] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const admin = isAdmin(state);

  // Closing the window drops any half-made decision (reset, import, admin code).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) {
      setConfirmReset(false);
      setPendingImport(null);
      setAdminCode('');
      setAdminError(null);
    }
  }

  const activateAdmin = async () => {
    if (checkingAdmin || !adminCode.trim()) return;
    if (!adminCheckAvailable()) {
      setAdminError('Abre la plataforma con una dirección https para activar el modo administrador.');
      return;
    }
    setCheckingAdmin(true);
    const valid = await verifyAdminCode(adminCode);
    setCheckingAdmin(false);
    if (!valid) {
      setAdminError('Ese código de administrador no es válido.');
      return;
    }
    setAdminCode('');
    setAdminError(null);
    saveProfile({ role: 'admin', unlockAll: true });
    toast('Modo administrador activado en este dispositivo.', 'success');
    onOpenAdmin?.();
  };

  const download = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, recordings, missing } = await createBackup(state);
      saveFile(blob, `wca-phonics-respaldo-${localDayKey()}.json`);
      setState((current) => ({ ...current, lastBackupAt: Date.now() }));
      toast(recordings ? `Respaldo descargado con ${recordings} ${recordings === 1 ? 'grabación' : 'grabaciones'}.` : 'Respaldo descargado.', 'success');
      if (missing) toast(`${missing} ${missing === 1 ? 'entrega no tiene' : 'entregas no tienen'} audio en este navegador y se guardan sin grabación.`, 'info');
    } catch {
      toast('No pudimos preparar el respaldo. Intenta de nuevo.', 'info');
    } finally {
      setExporting(false);
    }
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      setPendingImport(parseBackup(await file.text()));
      setConfirmReset(false);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'No pudimos leer ese archivo.', 'info');
    }
  };

  const confirmImport = async () => {
    if (!pendingImport || importing) return;
    setImporting(true);
    try {
      saveSnapshot(state);
      const restored = await restoreBackup(pendingImport);
      // Administrator mode belongs to this device, never to the file.
      setState((current) => keepDeviceRole(restored, current));
      setPendingImport(null);
      toast('Progreso importado. Bienvenido de vuelta.', 'success');
    } catch {
      toast('No pudimos importar ese respaldo.', 'info');
    } finally {
      setImporting(false);
    }
  };

  const importRecordings = pendingImport ? Object.keys(pendingImport.recordings).length : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ajustes"
      eyebrow="Tu espacio"
      size="md"
      footer={
        <div className="modal-actions">
          <span className="settings-footer-note"><Database size={13} aria-hidden="true" /> Guardado en este navegador</span>
          <Button variant="primary" onClick={onClose}>Listo</Button>
        </div>
      }
    >
      <div className="settings">
        <section className="settings__section">
          <div className="settings__head">
            <h3>Perfil</h3>
            <span className="eyebrow">Cómo te llamamos</span>
          </div>
          <div className="field">
            <label htmlFor="settings-name">Nombre</label>
            <input
              id="settings-name"
              className="input"
              value={state.profile.name}
              onChange={(event) => saveProfile({ name: event.target.value.slice(0, 40) })}
              placeholder="Tu nombre"
              autoComplete="given-name"
            />
          </div>
          <div className="field">
            <span className="field__label">Tu ruta del libro</span>
            <Segmented
              value={state.profile.route ?? 'core'}
              options={[
                { value: 'starter', label: 'Starter', hint: 'A1–A2' },
                { value: 'core', label: 'Core', hint: 'todos' },
                { value: 'pro', label: 'Pro Voice', hint: 'B1–B2' },
              ]}
              onChange={(route) => saveProfile({ route })}
              label="Ruta"
            />
          </div>
          <div className="field">
            <span className="field__label">Voz del modelo</span>
            <p className="settings__copy">
              General American, la del libro. Para escuchar la versión británica de una frase, usa «Comparar con británico» en el Laboratorio.
            </p>
          </div>
          <div className="field">
            <span className="field__label">Acceso</span>
            <div className="settings-access">
              <span><strong>Código</strong> {state.profile.accessCode || '—'}</span>
              <span><strong>Cohorte</strong> {state.profile.cohort || '—'}</span>
              <span><strong>Instructor</strong> {state.profile.instructor || '—'}</span>
            </div>
          </div>
          <div className="field">
            <span className="field__label" id="settings-goal-label">Meta diaria</span>
            <div className="settings-goals" role="radiogroup" aria-labelledby="settings-goal-label">
              {GOALS.map((goal) => (
                <button
                  key={goal}
                  role="radio"
                  aria-checked={state.profile.goal === goal}
                  className={state.profile.goal === goal ? 'settings-goal is-active' : 'settings-goal'}
                  onClick={() => saveProfile({ goal })}
                >
                  <strong>{goal}</strong>
                  <span>XP</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="settings__section">
          <div className="settings__head">
            <h3>Sonido y voz</h3>
            <Badge tone="outline"><Volume2 size={11} aria-hidden="true" /> Audio del curso</Badge>
          </div>
          <div className="field">
            <div className="range-label">
              <label className="field__label" htmlFor="settings-speed">Velocidad del modelo</label>
              <strong>{state.settings.speed.toFixed(2)}×</strong>
            </div>
            <input
              id="settings-speed"
              className="range"
              type="range"
              min="0.6"
              max="1.1"
              step="0.02"
              value={state.settings.speed}
              onChange={(event) => saveSettings({ speed: Number(event.target.value) })}
            />
            <div className="range-marks" aria-hidden="true"><span>Lento</span><span>Natural</span><span>Rápido</span></div>
          </div>
          <Toggle
            checked={state.settings.sound}
            onChange={(sound) => saveSettings({ sound })}
            label="Efectos de sonido"
            hint="Pequeños tonos al acertar, fallar o completar."
          />
          <Toggle
            checked={state.settings.haptics}
            onChange={(haptics) => saveSettings({ haptics })}
            label="Vibración táctil"
            hint="Al comprobar respuestas, en teléfonos Android. iPhone no permite vibrar desde una página web."
          />
          <Toggle
            checked={state.settings.translations}
            onChange={(translations) => saveSettings({ translations })}
            label="Mostrar traducciones"
            hint="Significado en español junto a las palabras y frases en inglés."
          />
        </section>

        <section className="settings__section">
          <div className="settings__head">
            <h3>Datos</h3>
            <span className="eyebrow">Solo en este navegador</span>
          </div>
          <p className="settings__copy">
            Tu progreso y tus grabaciones se guardan en este navegador. Si tienes acceso conectado, WCAHub recibe una copia del avance
            sin las grabaciones. Descarga un respaldo antes de
            limpiar el navegador o de cambiar de dispositivo, y otra cada semana.
          </p>
          <p className="settings__copy">
            <strong>Último respaldo:</strong> {state.lastBackupAt ? formatDate(state.lastBackupAt) : 'todavía ninguno'}
          </p>
          <div className="settings-data">
            <button className="data-action" onClick={download} disabled={exporting}>
              <span><Download size={17} aria-hidden="true" /> {exporting ? 'Preparando…' : 'Exportar progreso'}</span>
              <small>Un archivo con tu avance y tus grabaciones</small>
            </button>
            <button className="data-action" onClick={() => fileRef.current?.click()} disabled={importing}>
              <span><Upload size={17} aria-hidden="true" /> Importar respaldo</span>
              <small>Restaura un respaldo de ekio</small>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="visually-hidden"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                void pickFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </div>
          {pendingImport && (
            <div className="settings-confirm" role="alertdialog" aria-label="Confirmar importación">
              <div>
                <AlertTriangle size={18} aria-hidden="true" />
                <span>
                  Este respaldo{pendingImport.exportedAt ? ` del ${formatDate(pendingImport.exportedAt)}` : ''} tiene {pendingImport.state.xp} XP,{' '}
                  {pendingImport.state.totals.sessions} sesiones y {importRecordings} {importRecordings === 1 ? 'grabación' : 'grabaciones'}. Reemplazará
                  tu progreso actual en este navegador ({state.xp} XP). Si quieres conservarlo, expórtalo antes.
                </span>
              </div>
              <div className="settings-confirm__actions">
                <Button variant="ghost" size="sm" onClick={() => setPendingImport(null)}>Cancelar</Button>
                <Button variant="coral" size="sm" icon={<Upload size={14} />} onClick={confirmImport} disabled={importing}>
                  {importing ? 'Importando…' : 'Importar y reemplazar'}
                </Button>
              </div>
            </div>
          )}
          <div className="settings-stats">
            <span><strong>{state.totals.sessions}</strong> {state.totals.sessions === 1 ? 'sesión' : 'sesiones'}</span>
            <span><strong>{state.totals.exercises}</strong> ejercicios</span>
            <span><strong>{state.xp.toLocaleString('es')}</strong> XP</span>
            <span><strong>{state.voiceLab.length}</strong> {state.voiceLab.length === 1 ? 'grabación' : 'grabaciones'}</span>
          </div>
        </section>

        {admin && (
          <section className="settings__section">
            <div className="settings__head">
              <h3>Administración</h3>
              <Badge tone="gold"><ShieldCheck size={11} aria-hidden="true" /> Administrador</Badge>
            </div>
            <p className="settings__copy">
              Este dispositivo está en modo administrador
              {state.profile.unlockAll !== false ? ': todas las unidades, los juegos y los exámenes están abiertos.' : '. Ahora ves la app como la ve un estudiante.'}
            </p>
            {onOpenAdmin && (
              <Button variant="primary" size="sm" icon={<ShieldCheck size={14} />} onClick={onOpenAdmin}>
                Abrir panel de administración
              </Button>
            )}
          </section>
        )}

        <SupabaseAuth />

        <section className="settings__section">
          <div className="settings__head">
            <h3>Privacidad</h3>
            <span className="eyebrow"><ShieldCheck size={12} aria-hidden="true" /> Tus datos</span>
          </div>
          <details className="settings-privacy">
            <summary>Leer el aviso de privacidad</summary>
            <PrivacyContent />
          </details>
        </section>

        <section className="settings__section settings__section--danger">
          <div className="settings__head">
            <h3>Zona de reinicio</h3>
            <span className="eyebrow">Piensa dos veces</span>
          </div>
          {confirmReset ? (
            <div className="settings-confirm" role="alertdialog" aria-label="Confirmar reinicio">
              <div>
                <AlertTriangle size={18} aria-hidden="true" />
                <span>
                  Se borrarán de este dispositivo tu XP, niveles, logros, rachas y todas tus grabaciones del Voice Lab. No se puede deshacer:
                  exporta antes un respaldo si quieres conservarlas.
                </span>
              </div>
              <div className="settings-confirm__actions">
                <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>Cancelar</Button>
                <Button
                  variant="coral"
                  size="sm"
                  icon={<RotateCcw size={14} />}
                  onClick={() => {
                    resetAll();
                    setConfirmReset(false);
                    onClose();
                    toast('Progreso reiniciado. Tu perfil sigue aquí.', 'success');
                  }}
                >
                  Sí, borrar todo
                </Button>
              </div>
            </div>
          ) : (
            <div className="settings-danger-row">
              <div>
                <strong>Empezar de cero</strong>
                <small>Mantiene tu nombre y tus ajustes; borra el progreso y las grabaciones.</small>
              </div>
              <Button variant="ghost" size="sm" icon={<RotateCcw size={14} />} onClick={() => setConfirmReset(true)}>
                Reiniciar
              </Button>
            </div>
          )}
        </section>

        {!admin && (
          <details className="settings-admin">
            <summary><KeyRound size={13} aria-hidden="true" /> Acceso de administrador</summary>
            <form
              className="settings-admin__form"
              onSubmit={(event) => {
                event.preventDefault();
                void activateAdmin();
              }}
            >
              <div className="field">
                <label htmlFor="settings-admin-code">Código de administrador</label>
                <input
                  id="settings-admin-code"
                  className={`input ${adminError ? 'is-invalid' : ''}`}
                  type="password"
                  value={adminCode}
                  onChange={(event) => {
                    setAdminCode(event.target.value.slice(0, 24));
                    setAdminError(null);
                  }}
                  placeholder="ADM-XXXX-XXXX-XXXX"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-invalid={Boolean(adminError)}
                  aria-describedby="settings-admin-hint"
                />
                <small id="settings-admin-hint" aria-live="polite">
                  {adminError ?? 'Solo para administradores de ekio. Activa el panel en este dispositivo.'}
                </small>
              </div>
              <Button type="submit" variant="soft" size="sm" disabled={!adminCode.trim() || checkingAdmin}>
                {checkingAdmin ? 'Comprobando…' : 'Activar'}
              </Button>
            </form>
          </details>
        )}

        <div className="settings__about">
          <span><Info size={13} aria-hidden="true" /> ekio · {admin ? 'modo administrador' : 'edición del estudiante'} v2</span>
          <span>Basado en <em>Fonética del Inglés para Hispanohablantes</em></span>
          <span><Check size={12} aria-hidden="true" /> Sin anuncios ni rastreadores</span>
        </div>
      </div>
    </Modal>
  );
}
