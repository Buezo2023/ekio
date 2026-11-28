import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Flame,
  Gem,
  Lock,
  Mic,
  Palette,
  Printer,
  RotateCcw,
  Rocket,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Volume2,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { SessionConfig } from '../types';
import { useApp } from '../context/AppContext';
import { MODULES, POSTER_SOUNDS, SOUND_META, UNIT_BY_ID, UNITS } from '../data/curriculum';
import { CERTIFICATION, CERTIFICATION_INTRO } from '../data/book';
import { badgeEarned, nextUnit } from '../lib/engine';
import { buildReportHtml, certificationStatus } from '../lib/report';
import { displayStreak } from '../lib/streak';
import {
  ACHIEVEMENTS,
  DYNAMIC_LEVELS,
  getAverageMastery,
  getDynamicLevel,
  levelFromXp,
  masteryColor,
  masteryLabel,
  weakSounds,
} from '../lib/progress';
import { dayKeyFromOffset, formatMinutes, percent } from '../lib/utils';
import { Badge, Bar, Button, Card, ProgressRing, Stars } from '../components/ui';
import { AchievementIcon } from '../components/achievement';
import { PageHeader } from '../components/shell';
import { PrintReport } from '../components/PrintReport';

interface ShopItem {
  id: string;
  name: string;
  cost: number;
  description: string;
  icon: LucideIcon;
  kind: 'freeze' | 'skin' | 'booster';
  skinId?: string;
}

/** Gem shop: digital extras only — they never replace practice. */
const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'freeze',
    name: 'Congelador de racha',
    cost: 25,
    description: 'Protege tu racha un día que no puedas practicar. Se consume solo.',
    icon: Snowflake,
    kind: 'freeze',
  },
  {
    id: 'skin-mar',
    name: 'Skin Mar',
    cost: 40,
    description: 'Tus tarjetas de imagen con un tono azul profundo.',
    icon: Palette,
    kind: 'skin',
    skinId: 'skin-mar',
  },
  {
    id: 'skin-oro',
    name: 'Skin Oro',
    cost: 40,
    description: 'Bordes dorados y brillo cálido para tus tarjetas.',
    icon: Palette,
    kind: 'skin',
    skinId: 'skin-oro',
  },
  {
    id: 'skin-noche',
    name: 'Skin Noche',
    cost: 40,
    description: 'Tarjetas en modo noche para estudiar sin luz.',
    icon: Palette,
    kind: 'skin',
    skinId: 'skin-noche',
  },
  {
    id: 'booster',
    name: 'Impulso de XP',
    cost: 50,
    description: 'Todas tus sesiones pagan 50% más XP durante 24 horas.',
    icon: Rocket,
    kind: 'booster',
  },
];

/** Mastery bands as coloured by `masteryColor` (a representative score per band). */
const MASTERY_LEGEND = [
  { label: 'Nuevo', score: 10 },
  { label: 'En progreso', score: 30 },
  { label: 'Afinando', score: 60 },
  { label: 'Dominado', score: 80 },
  { label: 'Automático', score: 95 },
];

export function ProgressScreen({
  onStart,
  onNavigate,
  onVoiceLab,
  onDiagnostic,
}: {
  onStart: (config: SessionConfig) => void;
  onNavigate: (screen: 'practice' | 'map') => void;
  onVoiceLab: (unitId: string) => void;
  onDiagnostic?: () => void;
}) {
  const { state, setState, speak, toast } = useApp();
  const streak = displayStreak(state);
  const [confirmItem, setConfirmItem] = useState<string | null>(null);
  const [reportHtml, setReportHtml] = useState<string | null>(null);
  const avg = getAverageMastery(state.mastery);
  const level = getDynamicLevel(state.mastery);
  const xpLevel = levelFromXp(state.xp);
  const totalAccuracy = percent(state.totals.correct, state.totals.exercises);
  const cert = certificationStatus(state);
  const { completedUnits, badges, hasDiagnostic, hasCheckpoint, hasFinal } = cert;
  const certification = cert.items;
  const certificationDone = cert.done;
  const certReadyForInstructor = cert.readyForInstructor;
  // Due counts go stale if the tab stays open: refresh the clock periodically.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    const wake = () => setNow(Date.now());
    document.addEventListener('visibilitychange', wake);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', wake);
    };
  }, []);
  const due = state.mistakes.filter((mistake) => mistake.due <= now);
  const next = nextUnit(state);
  const weak = weakSounds(state.mastery, 3);
  const unlockedAchievements = ACHIEVEMENTS.filter((achievement) => state.achievements[achievement.id]);

  const days = useMemo(() => {
    return Array.from({ length: 112 }, (_, index) => {
      const key = dayKeyFromOffset(index - 111);
      const stats = state.daily[key];
      const xp = stats?.xp ?? 0;
      const intensity = xp === 0 ? 0 : xp < 40 ? 1 : xp < 100 ? 2 : xp < 180 ? 3 : 4;
      return { key, xp, intensity, sessions: stats?.sessions ?? 0 };
    });
  }, [state.daily]);

  const reviewed = state.daily;
  const activeDays = Object.values(reviewed).filter((day) => day.xp > 0).length;

  const startSound = (sound: string, guideWord: string) =>
    onStart({
      mode: 'practice',
      sound,
      title: `Gimnasio ${sound}`,
      subtitle: `${guideWord} · refuerzo focal`,
      count: 6,
    });

  const startReview = () =>
    onStart({
      mode: 'review',
      title: 'Repaso espaciado',
      subtitle: 'Palabras que vuelven en el momento justo',
      count: 8,
    });

  // ---- Gem shop ----------------------------------------------------------

  const boosterUntil = state.inventory.boosterUntil ?? 0;
  const boosterHoursLeft = Math.max(0, Math.ceil((boosterUntil - now) / 3_600_000));

  /** Deduction happens inside the updater so a double tap can't double-spend. */
  const buyItem = (item: ShopItem) => {
    if (state.gems < item.cost) return;
    setState((current) => {
      if (current.gems < item.cost) return current;
      switch (item.kind) {
        case 'freeze':
          return { ...current, gems: current.gems - item.cost, freezes: current.freezes + 1 };
        case 'booster': {
          if ((current.inventory.boosterUntil ?? 0) > Date.now()) return current;
          return {
            ...current,
            gems: current.gems - item.cost,
            inventory: { ...current.inventory, boosterUntil: Date.now() + 24 * 60 * 60 * 1000 },
          };
        }
        case 'skin': {
          const skinId = item.skinId ?? item.id;
          if (current.inventory.skins.includes(skinId)) return current;
          return {
            ...current,
            gems: current.gems - item.cost,
            inventory: { ...current.inventory, skins: [...current.inventory.skins, skinId], skin: skinId },
          };
        }
        default:
          return current;
      }
    });
    if (item.kind === 'freeze') toast('Congelador comprado. Se usará solo si fallas un día.', 'success');
    else if (item.kind === 'booster') toast('Impulso activo: 50% más XP durante 24 horas.', 'success');
    else toast('Skin desbloqueada y equipada en tus tarjetas.', 'success');
  };

  const equipSkin = (skinId: string | null) =>
    setState((current) => ({ ...current, inventory: { ...current.inventory, skin: skinId } }));

  // ---- Printable instructor report ---------------------------------------

  const printReport = () => setReportHtml(buildReportHtml(state, now));

  return (
    <div className="page page--progress">
      <PageHeader
        eyebrow="Tu evolución"
        title={<>El progreso no se ve.<br /><em>Se escucha.</em></>}
        description="Cada respuesta mueve un sonido, y cada sonido mueve tu nivel. Aquí está la foto completa de tu oído hoy."
        action={
          <div className="progress-head-meta">
            <div className="progress-head-meta__level">
              <span className="eyebrow">Nivel dinámico</span>
              <Badge tone="teal">{level.code}</Badge>
            </div>
            <strong>{level.name}</strong>
            <span>{avg}% de dominio · {completedUnits} unidades · {badges} insignias</span>
          </div>
        }
      />

      <section className="progress-hero">
        <Card tone="ink" className="dynamic-card">
          <div className="dynamic-card__head">
            <div>
              <div className="eyebrow">Lectura de tus 44 sonidos</div>
              <Badge tone="lime">{level.code} · {level.short}</Badge>
            </div>
            <span className="dynamic-card__pulse"><span className="pulse-dot" /> En vivo</span>
          </div>
          <div className="dynamic-card__body">
            <ProgressRing value={avg} size={172} stroke={12} color={level.color} track="rgba(248,248,248,.16)">
              <strong>{avg}</strong>
              <small>dominio</small>
            </ProgressRing>
            <div className="dynamic-card__copy">
              <h2>{level.name}</h2>
              <p>{level.description}</p>
              <div className="dynamic-card__band">
                <span>{level.min}%</span>
                <Bar value={((avg - level.min) / Math.max(1, level.max - level.min)) * 100} color={level.color} height={6} />
                <span>{level.max}%</span>
              </div>
              <small className="dynamic-card__hint">
                {avg >= 85
                  ? 'Estás en la cima del sistema. Ahora toca naturalidad y velocidad.'
                  : `Te faltan ${Math.max(0, level.max + 1 - avg)} puntos para el siguiente nivel dinámico.`}
              </small>
            </div>
          </div>
          <div className="dynamic-card__foot">
            <span><Target size={15} /> Se recalcula con cada respuesta</span>
            <button className="text-link" onClick={() => onNavigate('practice')}>
              Entrenar sonidos débiles <ArrowRight size={14} />
            </button>
          </div>
        </Card>

        <Card className="level-ladder-card">
          <div className="section-head section-head--tight">
            <div>
              <div className="eyebrow">Escalera fonética</div>
              <h2>De explorador a acento seguro.</h2>
            </div>
            <TrendingUp size={19} />
          </div>
          <div className="level-ladder">
            {DYNAMIC_LEVELS.map((band) => {
              const active = band.index === level.index;
              const done = band.index < level.index;
              return (
                <div key={band.code} className={`level-step ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}`}>
                  <span className="level-step__dot">{done ? <Check size={11} /> : band.index + 1}</span>
                  <div className="level-step__copy">
                    <strong>{band.code} · {band.short}</strong>
                    <small>{band.name}</small>
                  </div>
                  <div className="level-step__meter">
                    <span style={{ width: `${band.index < level.index ? 100 : band.index === level.index ? ((avg - band.min) / Math.max(1, band.max - band.min)) * 100 : 0}%`, background: band.color }} />
                  </div>
                  <span className="level-step__range">{band.min}–{band.max}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </section>

      <section className="stat-grid">
        <div className="stat-card">
          <span className="stat-card__icon stat-card__icon--lime"><Zap size={17} /></span>
          <strong>{state.xp.toLocaleString('es')}</strong>
          <span>XP total</span>
          <small>Nivel {xpLevel.level} · {xpLevel.into}/{xpLevel.needed} XP</small>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon stat-card__icon--coral"><Target size={17} /></span>
          <strong>{totalAccuracy}%</strong>
          <span>precisión global</span>
          <small>{state.totals.correct} de {state.totals.exercises} respuestas</small>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon stat-card__icon--teal"><Clock3 size={17} /></span>
          <strong>{formatMinutes(state.totals.minutes)}</strong>
          <span>tiempo de práctica</span>
          <small>{state.totals.sessions} {state.totals.sessions === 1 ? 'sesión completada' : 'sesiones completadas'}</small>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon stat-card__icon--gold"><Flame size={17} /></span>
          <strong>{streak}</strong>
          <span>{streak === 1 ? 'día' : 'días'} de racha</span>
          <small>Mejor racha: {state.bestStreak} {state.bestStreak === 1 ? 'día' : 'días'}</small>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon stat-card__icon--coral"><Mic size={17} /></span>
          <strong>{state.totals.speaks}</strong>
          <span>prácticas de voz</span>
          <small>Grabaciones comparadas con el modelo</small>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon stat-card__icon--lime"><Sparkles size={17} /></span>
          <strong>{unlockedAchievements.length}/{ACHIEVEMENTS.length}</strong>
          <span>logros</span>
          <small>{completedUnits} {completedUnits === 1 ? 'nodo' : 'nodos'} · {activeDays} {activeDays === 1 ? 'día activo' : 'días activos'}</small>
        </div>
      </section>

      <section className="progress-main">
        <Card className="mastery-panel">
          <div className="section-head section-head--tight">
            <div>
              <div className="eyebrow">Los 44 sonidos del póster</div>
              <h2>Dominio sonido por sonido.</h2>
              <p>Cada acierto sube el dominio de un sonido y cada error lo baja. Las sesiones adaptativas eligen tus sonidos más débiles y suben la dificultad a medida que mejoras.</p>
            </div>
            <div className="mastery-legend">
              {MASTERY_LEGEND.map((band) => (
                <span key={band.label}><i style={{ background: masteryColor(band.score) }} aria-hidden="true" /> {band.label}</span>
              ))}
            </div>
          </div>
          <div className="mastery-groups">
            {['Vocales cortas', 'Vocales largas', 'Diptongos', 'Con R', 'Oclusivas', 'Fricativas', 'Postalveolares y africadas', 'Nasales y aproximantes', 'Ritmo'].map((label) => ({ id: label, label })).map((group) => (
              <div key={group.id} className="mastery-group">
                <div className="mastery-group__head">
                  <span>{group.label}</span>
                  <Badge tone="outline">
                    {SOUND_META.filter((meta) => meta.group === group.id && !meta.variantOf).length} {group.id === 'Ritmo' ? 'destrezas' : 'sonidos'}
                  </Badge>
                </div>
                {SOUND_META.filter((meta) => meta.group === group.id && !meta.variantOf).map((meta) => {
                  const score = state.mastery[meta.sound]?.score ?? 18;
                  const unit = UNIT_BY_ID[meta.unitId];
                  return (
                    <div key={meta.sound} className="mastery-row">
                      <button
                        className={`mastery-row__sound ${meta.sound.startsWith('/') ? 'ipa' : 'mastery-row__sound--skill'}`}
                        style={{ color: meta.color }}
                        onClick={() => speak(meta.guideWord)}
                        aria-label={`Escuchar ${meta.guideWord}`}
                      >
                        {meta.sound.startsWith('/') ? meta.sound : meta.es}
                      </button>
                      <div className="mastery-row__copy">
                        <div className="mastery-row__title">
                          <strong lang="en">{meta.guideWord}</strong>
                          <small>U{String(unit?.week ?? 0).padStart(2, '0')} · {unit?.title}</small>
                        </div>
                        <div className="mastery-row__bar">
                          <span style={{ width: `${score}%`, background: masteryColor(score) }} />
                        </div>
                      </div>
                      <div className="mastery-row__meta">
                        <strong>{score}</strong>
                        <small>{masteryLabel(score)}</small>
                      </div>
                      <button className="mastery-row__train" onClick={() => startSound(meta.sound, meta.guideWord)} aria-label={`Entrenar ${meta.sound}`}>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </Card>

        <div className="progress-side">
          <Card className="heatmap-card">
            <div className="section-head section-head--tight">
              <div>
                <div className="eyebrow">Últimas 16 semanas</div>
                <h2>Tu constancia.</h2>
              </div>
              <Badge tone="lime"><Flame size={12} aria-hidden="true" /> {streak} {streak === 1 ? 'día' : 'días'}</Badge>
            </div>
            <div className="heatmap">
              <div className="heatmap__grid">
                {days.map((day) => (
                  <span
                    key={day.key}
                    className={`heatmap__cell intensity-${day.intensity}`}
                    title={`${day.key}: ${day.xp} XP · ${day.sessions} sesiones`}
                  />
                ))}
              </div>
              <div className="heatmap__labels">
                <span>hace 16 semanas</span>
                <span><i className="intensity-0" /><i className="intensity-1" /><i className="intensity-2" /><i className="intensity-3" /><i className="intensity-4" /> más XP</span>
              </div>
            </div>
            <div className="heatmap__facts">
              <div><strong>{state.daily[dayKeyFromOffset(0)]?.xp ?? 0}</strong><span>XP hoy</span></div>
              <div><strong>{activeDays}</strong><span>{activeDays === 1 ? 'día activo' : 'días activos'}</span></div>
              <div><strong>{state.freezes}</strong><span>congeladores</span></div>
            </div>
          </Card>

          <Card className="module-progress-card">
            <div className="section-head section-head--tight">
              <div>
                <div className="eyebrow">Recorrido del libro</div>
                <h2>Módulos.</h2>
              </div>
              <CalendarDays size={18} />
            </div>
            {MODULES.map((module) => {
              const units = Object.values(UNIT_BY_ID).filter((unit) => unit.moduleId === module.id);
              const done = units.filter((unit) => (state.units[unit.id]?.stars ?? 0) >= 1).length;
              return (
                <button key={module.id} className="module-progress-row" onClick={() => onNavigate('map')}>
                  <span className="module-progress-row__numeral">{module.numeral}</span>
                  <span className="module-progress-row__copy">
                    <strong>{module.title}</strong>
                    <span><span className="module-progress-row__bar"><span style={{ width: `${percent(done, units.length)}%`, background: module.color }} /></span></span>
                    <small>{done}/{units.length} unidades · semanas {module.weeks}</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              );
            })}
            <Button variant="soft" size="sm" full iconRight={<ArrowRight size={14} />} onClick={() => onNavigate('map')}>
              Ver la ruta completa
            </Button>
          </Card>
        </div>
      </section>

      <section className="progress-lower">
        <Card className="mistakes-card">
          <div className="section-head section-head--tight">
            <div>
              <div className="eyebrow">Repetición espaciada</div>
              <h2>Palabras que piden otra vuelta.</h2>
            </div>
            <Badge tone={due.length ? 'gold' : 'teal'}><RotateCcw size={12} /> {due.length} para hoy</Badge>
          </div>
          {state.mistakes.length ? (
            <div className="mistake-list">
              {[...state.mistakes]
                .sort((a, b) => a.due - b.due)
                .slice(0, 5)
                .map((mistake) => {
                  const isDue = mistake.due <= now;
                  const daysUntil = Math.max(0, Math.ceil((mistake.due - now) / 86_400_000));
                  return (
                    <div key={`${mistake.word}-${mistake.ipa}`} className={`mistake-row ${isDue ? 'is-due' : ''}`}>
                      <button className="mistake-row__sound ipa" onClick={() => speak(mistake.word)} aria-label={`Escuchar ${mistake.word}, sonido ${mistake.sound}`}>{mistake.sound}</button>
                      <div className="mistake-row__copy">
                        <strong><span lang="en">{mistake.word}</span> <em className="ipa">{mistake.ipa}</em></strong>
                        <small>{isDue ? 'Lista para repasar' : `Vuelve en ${daysUntil} ${daysUntil === 1 ? 'día' : 'días'}`} · caja {mistake.box + 1}/5</small>
                      </div>
                      <span className="mistake-row__box">{[1, 2, 3, 4, 5].map((box) => <i key={box} className={box <= mistake.box + 1 ? 'is-on' : ''} />)}</span>
                      <button className="icon-btn icon-btn--sm" onClick={() => speak(mistake.word)} aria-label={`Escuchar ${mistake.word}`}>
                        <Volume2 size={15} />
                      </button>
                    </div>
                  );
                })}
            </div>
          ) : (
            <div className="progress-empty">
              <Check size={22} />
              <div>
                <strong>Sin errores pendientes.</strong>
                <span>Cuando falles una palabra, volverá aquí automáticamente en el momento justo.</span>
              </div>
            </div>
          )}
          <Button variant="primary" size="sm" icon={<RotateCcw size={15} />} onClick={startReview}>
            {due.length ? `Repasar ${due.length} pendientes` : 'Hacer un repaso preventivo'}
          </Button>
        </Card>

        <Card className="next-card">
          <div className={`next-card__glyph ${next.phoneme.startsWith('/') ? 'ipa' : ''}`}>{next.phoneme.startsWith('/') ? next.phoneme : String(next.week).padStart(2, '0')}</div>
          <div>
            <div className="eyebrow">Tu misión de esta semana</div>
            <h3>{next.title}</h3>
            <p>{next.titleEs} · insignia {next.badge}</p>
            <div className="next-card__meta">
              <Stars value={state.units[next.id]?.stars ?? 0} size={14} />
              <span>Unidad {next.week} · Semana {next.week}</span>
            </div>
          </div>
          <Button variant="lime" size="sm" iconRight={<ArrowRight size={14} />} onClick={() => onStart({ mode: 'lesson', unitId: next.id, title: next.title, subtitle: `Unidad ${next.week} · Build`, count: next.drills.length })}>
            Continuar
          </Button>
        </Card>
      </section>

      <section className="progress-section progress-section--cert">
        <div className="section-head">
          <div>
            <div className="eyebrow">Después de la Semana 12 · p. 202</div>
            <h2>Ruta de certificación.</h2>
            <p>{CERTIFICATION_INTRO}</p>
          </div>
          <Badge tone={certReadyForInstructor ? 'gold' : 'outline'}><ShieldCheck size={12} /> {certificationDone}/{CERTIFICATION.length} requisitos</Badge>
        </div>
        <div className="cert-grid">
          <Card className="cert-table">
            <div className="cert-table__head"><span>Requisito</span><span>Mínimo recomendado</span><span>Estado</span></div>
            {certification.map((item) => (
              <div key={item.id} className={`cert-row ${item.done ? 'is-done' : ''}`}>
                <span className="cert-row__label">{item.done ? <Check size={14} /> : <span className="cert-row__dot" />} {item.label}</span>
                <span className="cert-row__min">{item.minimum}</span>
                <span className="cert-row__value">{item.value}</span>
              </div>
            ))}
            <div className="cert-table__foot">
              {!hasDiagnostic && (
                <Button variant="soft" size="sm" icon={<Mic size={14} />} onClick={onDiagnostic ?? (() => onVoiceLab('u01'))}>Grabar diagnóstico inicial</Button>
              )}
              {!hasCheckpoint && (
                <Button variant="ghost" size="sm" icon={<Mic size={14} />} onClick={() => onVoiceLab('u06')}>Checkpoint · Semana 6</Button>
              )}
              {!hasFinal && (
                <Button variant="ghost" size="sm" icon={<Mic size={14} />} onClick={() => onVoiceLab('u12')}>Proyecto final · Semana 12</Button>
              )}
              {certReadyForInstructor && certificationDone < CERTIFICATION.length && (
                <small className="cert-note">Todo lo digital está listo. Solo falta la validación de tu instructor.</small>
              )}
            </div>
          </Card>

          <Card className="badge-wall">
            <div className="section-head section-head--tight">
              <div>
                <div className="eyebrow">12 semanas · 12 insignias</div>
                <h2>Tu pared de insignias.</h2>
              </div>
              <Badge tone="gold"><Award size={12} /> {badges}/12</Badge>
            </div>
            <div className="badge-grid">
              {UNITS.map((unit) => {
                const earned = badgeEarned(unit.id, state);
                const lesson = (state.units[unit.id]?.stars ?? 0) >= 1;
                const voice = Boolean(state.units[unit.id]?.voiceLabAt);
                return (
                  <button key={unit.id} className={`badge-tile ${earned ? 'is-earned' : ''}`} onClick={() => onVoiceLab(unit.id)} title={unit.title}>
                    <span className="badge-tile__shield"><Award size={18} /><i>{String(unit.week).padStart(2, '0')}</i></span>
                    <strong>{unit.badge}</strong>
                    <small>{earned ? 'Desbloqueada' : <>Build {lesson ? <Check size={10} /> : '·'} Prove {voice ? <Check size={10} /> : '·'}</>}</small>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>
      </section>

      <section className="progress-section">
        <div className="section-head">
          <div>
            <div className="eyebrow">Logros · {unlockedAchievements.length} de {ACHIEVEMENTS.length}</div>
            <h2>Pequeñas pruebas de que vas en serio.</h2>
            <p>Se desbloquean solos mientras practicas. No hay atajos, pero tampoco prisa.</p>
          </div>
          <Badge tone="gold"><Trophy size={12} /> {unlockedAchievements.length}/{ACHIEVEMENTS.length}</Badge>
        </div>
        <div className="achievements-grid">
          {ACHIEVEMENTS.map((achievement) => {
            const unlockedAt = state.achievements[achievement.id];
            return (
              <div key={achievement.id} className={`achievement ${unlockedAt ? 'is-unlocked' : 'is-locked'}`}>
                <span className="achievement__icon">
                  {unlockedAt ? <AchievementIcon icon={achievement.icon} size={20} /> : <Lock size={17} />}
                </span>
                <div className="achievement__copy">
                  <strong>{achievement.name}</strong>
                  <small>{achievement.description}</small>
                </div>
                {unlockedAt ? (
                  <span className="achievement__date">{new Date(unlockedAt).toLocaleDateString('es', { day: 'numeric', month: 'short' })}</span>
                ) : (
                  <span className="achievement__lock">Pendiente</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="progress-section">
        <div className="section-head">
          <div>
            <div className="eyebrow">Gemas ganadas practicando</div>
            <h2>Tienda de gemas.</h2>
            <p>Protege tu racha, viste tus tarjetas o acelera tu XP. Nada aquí reemplaza la práctica: todo se gana sonando.</p>
          </div>
          <Badge tone="gold"><Gem size={12} /> {state.gems} gemas</Badge>
        </div>
        <div className="shop-grid">
          {SHOP_ITEMS.map((item) => {
            const Icon = item.icon as LucideIcon;
            const skinId = item.skinId ?? item.id;
            const owned = item.kind === 'skin' && state.inventory.skins.includes(skinId);
            const active = item.kind === 'skin' && state.inventory.skin === skinId;
            const boosting = item.kind === 'booster' && boosterUntil > now;
            const affordable = state.gems >= item.cost;
            return (
              <Card key={item.id} className={`shop-item ${active ? 'is-active' : ''}`}>
                <span className="shop-item__icon"><Icon size={18} /></span>
                <div className="shop-item__copy">
                  <strong>{item.name}</strong>
                  <small>{item.description}</small>
                </div>
                {item.kind === 'skin' && owned ? (
                  <Button variant={active ? 'soft' : 'primary'} size="sm" onClick={() => equipSkin(active ? null : skinId)}>
                    {active ? 'Quitar' : 'Usar'}
                  </Button>
                ) : confirmItem === item.id ? (
                  <span className="shop-item__confirm" role="alertdialog" aria-label={`Confirmar compra de ${item.name}`}>
                    <Button variant="lime" size="sm" onClick={() => { setConfirmItem(null); buyItem(item); }}>
                      Gastar {item.cost} gemas
                    </Button>
                    <button className="text-link" onClick={() => setConfirmItem(null)}>Cancelar</button>
                  </span>
                ) : (
                  <Button
                    variant={affordable ? 'lime' : 'soft'}
                    size="sm"
                    disabled={!affordable || boosting}
                    onClick={() => setConfirmItem(item.id)}
                    aria-label={boosting ? `${item.name}: ${boosterHoursLeft} h activo` : `Comprar ${item.name} por ${item.cost} gemas`}
                  >
                    {boosting ? `${boosterHoursLeft} h activo` : <><Gem size={13} aria-hidden="true" /> {item.cost}</>}
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      </section>

      <section className="progress-section">
        <div className="section-head">
          <div>
            <div className="eyebrow">Evidencia para tu instructor</div>
            <h2>Informe imprimible.</h2>
            <p>Resumen con tu dominio por grupo de sonidos, exámenes de bloque, entregas de voz y requisitos de certificación.</p>
          </div>
        </div>
        <Card className="report-card">
          <div className="report-card__copy">
            <strong>Informe del estudiante · {state.profile.name || 'Estudiante'}</strong>
            <span>
              {level.code} · {avg}% de dominio · {completedUnits}/12 unidades · {badges}/12 insignias · {Object.keys(state.bossDone).length}/{MODULES.length} exámenes de bloque
            </span>
          </div>
          <Button variant="primary" icon={<Printer size={16} />} onClick={printReport}>
            Imprimir informe
          </Button>
        </Card>
      </section>

      {weak.length > 0 && (
        <section className="progress-footer">
          <div>
            <Gem size={16} aria-hidden="true" />
            <span>{state.gems} gemas guardadas · {weak.join(' · ')} son tus prioridades</span>
          </div>
          <Button variant="ghost" icon={<Target size={16} />} onClick={() => startSound(weak[0], POSTER_SOUNDS.find((meta) => meta.sound === weak[0])?.guideWord ?? 'sit')}>
            Entrenar prioridad
          </Button>
        </section>
      )}

      <PrintReport html={reportHtml} onDone={() => setReportHtml(null)} />
    </div>
  );
}
