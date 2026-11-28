import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Award, Check, Download, Lock, Mic, Play, Square, Trash2, Volume2 } from 'lucide-react';
import type { VoiceLabEntry } from '../types';
import { useApp } from '../context/AppContext';
import { CHECKPOINT, DIAGNOSTIC, RUBRIC, VOICE_LAB_FLOW } from '../data/book';
import { UNIT_BY_ID } from '../data/curriculum';
import { MIN_EVIDENCE_SECONDS, badgeEarned, commitVoiceLab, countsAsEvidence, isUnitUnlocked, lessonDone, removeVoiceLabEntry } from '../lib/engine';
import { deleteRecording, loadRecording, saveRecording } from '../lib/vault';
import { audioExtension, saveFile } from '../lib/download';
import { localDayKey, uid } from '../lib/utils';
import { Badge, Button, Card } from '../components/ui';
import { PageHeader } from '../components/shell';
import { VoiceRecorder } from '../components/VoiceRecorder';

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const formatDate = (timestamp: number) => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' }).format(timestamp);


/**
 * PROVE step of a unit: the Voice Lab challenge printed at the end of every
 * unit, plus the Week 6 checkpoint (U06) and the final project (U12).
 * Submissions stay on this device; the learner can download each one to share it.
 */
export function VoiceLabScreen({
  unitId,
  onBack,
  onStartLesson,
  onDiagnostic,
}: {
  unitId: string;
  onBack: () => void;
  onStartLesson: () => void;
  onDiagnostic?: () => void;
}) {
  const { state, setState, speak, toast } = useApp();
  const unit = UNIT_BY_ID[unitId];
  const isCheckpointUnit = unitId === CHECKPOINT.unitId;
  const isFinal = unit?.kind === 'project';
  const [checked, setChecked] = useState<string[]>([]);
  const [recording, setRecording] = useState<{ blob: Blob; duration: number; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [rubric, setRubric] = useState<number[]>(() => RUBRIC.map(() => 0));
  const [script, setScript] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [recorderKey, setRecorderKey] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  /** Bumped on every play/stop: a slow IndexedDB read for an older click must not start playing. */
  const playToken = useRef(0);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const entries = useMemo(
    () => state.voiceLab.filter((entry) => entry.unitId === unitId || (isCheckpointUnit && entry.kind === 'checkpoint') || (isFinal && entry.kind === 'final')).sort((a, b) => b.createdAt - a.createdAt),
    [state.voiceLab, unitId, isCheckpointUnit, isFinal],
  );
  const baseline = useMemo(() => state.voiceLab.find((entry) => entry.kind === 'diagnostic' && countsAsEvidence(entry)), [state.voiceLab]);

  const stopPlayback = () => {
    playToken.current += 1;
    audioRef.current?.pause();
    audioRef.current = null;
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setPlayingId(null);
  };

  // Leaving the screen stops the audio and releases the last object URL.
  useEffect(
    () => () => {
      playToken.current += 1;
      audioRef.current?.pause();
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    },
    [],
  );

  if (!unit) return null;

  const done = lessonDone(unit.id, state);
  const earned = badgeEarned(unit.id, state);
  const locked = !isUnitUnlocked(unit.id, state);
  const allChecked = unit.challenge.steps.every((step) => checked.includes(step));
  const kind: VoiceLabEntry['kind'] = isFinal ? 'final' : isCheckpointUnit ? 'checkpoint' : 'unit';
  const minSeconds = MIN_EVIDENCE_SECONDS[kind];
  const tooShort = Boolean(recording && recording.duration < minSeconds);

  const toggle = (step: string) => setChecked((current) => (current.includes(step) ? current.filter((item) => item !== step) : [...current, step]));

  const submit = async () => {
    if (!recording || saving || tooShort || locked) return;
    setSaving(true);
    const entry: VoiceLabEntry = {
      id: uid('vl'),
      kind,
      unitId: unit.id,
      title: isFinal ? 'Proyecto final de pronunciación' : isCheckpointUnit ? `${unit.challenge.title} + ${CHECKPOINT.title}` : unit.challenge.title,
      createdAt: Date.now(),
      duration: recording.duration,
      evidence: checked,
      selfAssessment: isFinal ? rubric : undefined,
      note: script.trim() || undefined,
    };
    let evidenceSaved = true;
    try {
      await saveRecording(entry.id, recording.blob);
    } catch {
      evidenceSaved = false;
    }
    const { next, earnedXp, badge } = commitVoiceLab(stateRef.current, entry, { evidenceSaved });
    setState(next);
    setSaving(false);
    setChecked([]);
    setRecording(null);
    setRecorderKey((current) => current + 1);
    if (!evidenceSaved) {
      toast('No pudimos guardar el audio en este navegador. La entrega queda registrada sin audio y no cuenta como evidencia.', 'info');
      return;
    }
    if (badge) toast(`Insignia desbloqueada: ${badge}. +${earnedXp} XP`, 'achievement');
    else if (earnedXp) toast(`Entrega guardada en el Voice Lab. +${earnedXp} XP`, 'success');
    else toast('Entrega guardada. Esta unidad ya recibió XP hoy: tu nueva toma queda como evidencia.', 'success');
  };

  const play = async (entry: VoiceLabEntry) => {
    if (playingId === entry.id) {
      stopPlayback();
      return;
    }
    stopPlayback();
    const token = playToken.current;
    const blob = await loadRecording(entry.id);
    if (token !== playToken.current) return;
    if (!blob) {
      toast('Esta grabación no está disponible en este navegador.', 'info');
      return;
    }
    const url = URL.createObjectURL(blob);
    audioUrlRef.current = url;
    const element = new Audio(url);
    element.onended = () => {
      if (token === playToken.current) stopPlayback();
    };
    audioRef.current = element;
    setPlayingId(entry.id);
    element.play().catch(() => {
      if (token === playToken.current) stopPlayback();
      toast('No pudimos reproducir esta grabación.', 'info');
    });
  };

  const download = async (entry: VoiceLabEntry) => {
    const blob = await loadRecording(entry.id);
    if (!blob) {
      toast('Esta grabación no está disponible en este navegador.', 'info');
      return;
    }
    saveFile(blob, `wca-voicelab-${entry.unitId ?? entry.kind}-${localDayKey(new Date(entry.createdAt))}.${audioExtension(blob.type)}`);
  };

  const remove = async (entry: VoiceLabEntry) => {
    if (playingId === entry.id) stopPlayback();
    setConfirmDelete(null);
    await deleteRecording(entry.id);
    setState((current) => removeVoiceLabEntry(current, entry.id));
    toast('Entrega borrada.', 'info');
  };

  return (
    <div className="page page--voicelab">
      <button className="text-link voicelab-back" onClick={onBack}><ArrowLeft size={14} aria-hidden="true" /> Volver a la ruta</button>
      <PageHeader
        eyebrow={`Paso 5 · Prove · Demuestra · Unidad ${String(unit.week).padStart(2, '0')}`}
        title={<>Reto <em>{unit.badge}.</em></>}
        description={unit.challenge.prompt}
        action={
          <ol className="voicelab-flow" aria-label="Flujo del Voice Lab">
            {VOICE_LAB_FLOW.map((step, index) => {
              const stepDone = index === 0 || (index === 2 && Boolean(recording)) || (index === 3 && entries.length > 0);
              return (
                <li key={step} className={`voicelab-flow__step ${stepDone ? 'is-done' : ''}`}>
                  <i aria-hidden="true">{index + 1}</i>
                  <span lang="en">{step}</span>
                  {stepDone && <span className="visually-hidden"> (hecho)</span>}
                </li>
              );
            })}
          </ol>
        }
      />

      <div className="voicelab-grid">
        <div className="voicelab-main">
          {locked && (
            <Card className="voicelab-note">
              <Lock size={18} aria-hidden="true" />
              <div>
                <strong>La Unidad {unit.week} todavía está bloqueada.</strong>
                <span>Completa la misión Build de la unidad anterior con al menos una estrella para abrir este reto.</span>
              </div>
            </Card>
          )}

          {!done && !locked && (
            <Card className="voicelab-note">
              <Mic size={18} aria-hidden="true" />
              <div>
                <strong>Completa también la misión Build de esta unidad.</strong>
                <span>La insignia {unit.badge} necesita la lección con al menos una estrella y tu entrega del Voice Lab. Puedes grabar ya; la insignia se desbloquea cuando ambas estén listas.</span>
              </div>
              <Button variant="soft" size="sm" onClick={onStartLesson} iconRight={<ArrowRight size={14} />}>Ir a Build</Button>
            </Card>
          )}

          {isCheckpointUnit && (
            <Card className="voicelab-checkpoint">
              <div className="eyebrow">{CHECKPOINT.title} · Semana 6</div>
              <p>{CHECKPOINT.text}</p>
              <div className="diagnostic-words" lang="en">
                {DIAGNOSTIC.wordTable.flatMap((row) => row.words).map((word) => (
                  <button key={word} className="diagnostic-word" onClick={() => speak(word)} aria-label={`Escuchar ${word}`}>{word}</button>
                ))}
              </div>
              <div className="diagnostic-words" lang="en">
                {DIAGNOSTIC.pairs.map(([a, b]) => (
                  <span key={a} className="diagnostic-pair">
                    <button className="diagnostic-word" onClick={() => speak(a)} aria-label={`Escuchar ${a}`}>{a}</button>
                    <em aria-hidden="true">/</em>
                    <button className="diagnostic-word" onClick={() => speak(b)} aria-label={`Escuchar ${b}`}>{b}</button>
                  </span>
                ))}
              </div>
              {baseline ? (
                <button className="text-link" onClick={() => play(baseline)}>
                  {playingId === baseline.id ? <Square size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />} {playingId === baseline.id ? 'Detener' : 'Escuchar'} mi diagnóstico inicial ({formatTime(baseline.duration)})
                </button>
              ) : (
                <div className="voicelab-baseline-missing">
                  <small>Todavía no tienes un diagnóstico inicial guardado: lo necesitas para comparar.</small>
                  {onDiagnostic && (
                    <Button variant="soft" size="sm" icon={<Mic size={14} />} onClick={onDiagnostic}>Grabar mi diagnóstico</Button>
                  )}
                </div>
              )}
            </Card>
          )}

          {isFinal && (
            <Card className="voicelab-script">
              <div className="eyebrow"><label htmlFor="final-script">Constructor de guion final · 1–2 minutos</label></div>
              <p>Presentación → mi progreso → palabras difíciles que dominé → frase profesional → cierre.</p>
              <textarea
                id="final-script"
                className="input input--area"
                rows={6}
                value={script}
                onChange={(event) => setScript(event.target.value)}
                lang="en"
                placeholder={'Hello, my name is … and this is my final recording.\nTwelve weeks ago, my English sounded different.\nNow I can pronounce words like invoice, world and checked.\n…\nMy accent is my identity. My clarity is my opportunity.'}
              />
              <div className="voicelab-phrases" lang="en">
                {unit.connect.phrases.map((item) => (
                  <button key={item.text} onClick={() => speak(item.text)}><Volume2 size={13} aria-hidden="true" /> {item.text}</button>
                ))}
              </div>
              {baseline && (
                <button className="text-link" onClick={() => play(baseline)}>
                  {playingId === baseline.id ? <Square size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />} {playingId === baseline.id ? 'Detener' : 'Escuchar'} mi diagnóstico de la Semana 1 ({formatTime(baseline.duration)})
                </button>
              )}
            </Card>
          )}

          {!locked && (
            <>
              <Card className="voicelab-record">
                <div className="voicelab-record__head">
                  <div>
                    <div className="eyebrow">Graba tu intento</div>
                    <h2>{isFinal ? 'Tu proyecto final' : isCheckpointUnit ? 'Reto + checkpoint' : `Reto ${unit.badge}`}</h2>
                  </div>
                  {unit.challenge.duration && <Badge tone="outline">{unit.challenge.duration}</Badge>}
                </div>
                <div className="voicelab-models">
                  <span className="eyebrow">Modelos de esta unidad</span>
                  <div className="voicelab-phrases" lang="en">
                    {[...unit.hear.cards.slice(0, 4).map((item) => item.example), ...unit.connect.phrases.slice(0, 2).map((item) => item.text)].map((text) => (
                      <button key={text} onClick={() => speak(text)}><Volume2 size={13} aria-hidden="true" /> {text}</button>
                    ))}
                  </div>
                </div>
                <VoiceRecorder maxSeconds={isFinal ? 180 : 120} onChange={setRecording} resetKey={recorderKey} />
                {tooShort && (
                  <p className="voicelab-warning" role="status">
                    Tu toma dura {Math.round(recording?.duration ?? 0)} s. Para contar como evidencia necesita al menos {minSeconds} s.
                  </p>
                )}
              </Card>

              <Card className="voicelab-evidence">
                <div className="eyebrow" id="evidence-heading">Evidencia de la Unidad {unit.week} · marca cada una antes de guardar tu entrega</div>
                <ul className="evidence-checks" aria-labelledby="evidence-heading">
                  {unit.challenge.steps.map((step) => (
                    <li key={step}>
                      <label>
                        <input type="checkbox" checked={checked.includes(step)} onChange={() => toggle(step)} />
                        <span>{step}</span>
                      </label>
                    </li>
                  ))}
                </ul>
                {isFinal && (
                  <div className="rubric">
                    <div className="eyebrow">Rúbrica · califícate con honestidad</div>
                    {RUBRIC.map((criterion, index) => (
                      <div key={criterion} className="self-assessment__row">
                        <span id={`rubric-${index}`}>{criterion}</span>
                        <div className="self-assessment__scale" role="radiogroup" aria-labelledby={`rubric-${index}`}>
                          {[1, 2, 3, 4, 5].map((value) => (
                            <button
                              key={value}
                              role="radio"
                              aria-checked={rubric[index] === value}
                              aria-label={`${value} de 5`}
                              className={rubric[index] === value ? 'is-active' : ''}
                              onClick={() => setRubric((current) => current.map((item, i) => (i === index ? value : item)))}
                            >
                              {value}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="voicelab-submit">
                  <span>{allChecked ? 'Evidencia completa.' : `${checked.length}/${unit.challenge.steps.length} marcadas`}</span>
                  <Button variant="lime" size="lg" icon={<Check size={16} />} disabled={!recording || !allChecked || saving || tooShort} onClick={submit}>
                    {saving ? 'Guardando…' : 'Guardar como mi entrega'}
                  </Button>
                </div>
              </Card>
            </>
          )}
        </div>

        <aside className="voicelab-side">
          <Card tone={earned ? 'lime' : 'paper'} className="voicelab-badge">
            <Award size={28} aria-hidden="true" />
            <div>
              <div className="eyebrow">Insignia de la unidad</div>
              <strong>{unit.badge}</strong>
              <span>{earned ? 'Desbloqueada: misión Build y entrega del Voice Lab listas.' : 'Se desbloquea con la misión Build (≥ 1 estrella) y tu entrega del Voice Lab.'}</span>
            </div>
          </Card>

          <Card className="voicelab-history">
            <div className="eyebrow">Mis entregas · Unidad {unit.week}</div>
            <p className="voicelab-history__note">Se guardan solo en este dispositivo. Descárgalas para compartirlas con tu instructor.</p>
            {entries.length === 0 ? (
              <p className="voicelab-history__empty">Todavía no hay entregas. Tu primera toma no necesita ser perfecta: necesita existir.</p>
            ) : (
              <ul>
                {entries.map((entry) => {
                  const label = `${entry.title}, ${formatDate(entry.createdAt)}`;
                  const playable = entry.audioSaved !== false;
                  return (
                    <li key={entry.id}>
                      <button
                        className="play-btn"
                        onClick={() => play(entry)}
                        disabled={!playable}
                        aria-label={`${playingId === entry.id ? 'Pausar' : 'Reproducir'} ${label}`}
                      >
                        {playingId === entry.id ? <Square size={13} /> : <Play size={13} />}
                      </button>
                      <div>
                        <strong>{entry.title}</strong>
                        <small>
                          {formatDate(entry.createdAt)} · {formatTime(entry.duration)} · {entry.evidence.length} evidencias
                          {!playable ? ' · sin audio (no se pudo guardar)' : !countsAsEvidence(entry) ? ' · demasiado corta para contar' : ''}
                        </small>
                      </div>
                      {confirmDelete === entry.id ? (
                        <span className="voicelab-history__confirm" role="alertdialog" aria-label="Confirmar borrado">
                          <span>¿Borrar? No se puede deshacer.</span>
                          <button className="text-link" onClick={() => setConfirmDelete(null)}>No</button>
                          <button className="text-link text-link--danger" onClick={() => void remove(entry)}>Sí, borrar</button>
                        </span>
                      ) : (
                        <span className="voicelab-history__actions">
                          {playable && (
                            <button className="icon-btn" onClick={() => void download(entry)} aria-label={`Descargar ${label}`}>
                              <Download size={14} />
                            </button>
                          )}
                          <button className="icon-btn" onClick={() => setConfirmDelete(entry.id)} aria-label={`Borrar ${label}`}>
                            <Trash2 size={14} />
                          </button>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
