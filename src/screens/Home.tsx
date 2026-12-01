import { useState, type CSSProperties } from 'react';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Download,
  Flame,
  Gem,
  Mic,
  Play,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import type { SessionConfig, Unit } from '../types';
import { useApp } from '../context/AppContext';
import { MODULES, MODULE_BY_ID, SOUND_META, UNITS } from '../data/curriculum';
import { FLASHCARDS } from '../data/flashcards';
import { nextUnit, spokenWord, voiceLabDone } from '../lib/engine';
import { BOOK } from '../data/book';
import { getAverageMastery, getDynamicLevel, masteryColor, weakSounds } from '../lib/progress';
import { dayKeyFromOffset, localDayKey } from '../lib/utils';
import { displayStreak } from '../lib/streak';
import { Badge, Bar, Button, Card, ProgressRing, Stars } from '../components/ui';
import { Conny } from '../components/brand';

const BACKUP_REMINDER_MS = 14 * 86_400_000;

const moduleProgress = (units: Unit[], state: ReturnType<typeof useApp>['state']) => {
  const done = units.filter((unit) => (state.units[unit.id]?.stars ?? 0) >= 1).length;
  return { done, total: units.length, percent: Math.round((done / units.length) * 100) };
};

export function HomeScreen({
  onStart,
  onNavigate,
  onVoiceLab,
  onOpenSettings,
}: {
  onStart: (config: SessionConfig) => void;
  onNavigate: (screen: 'map' | 'practice' | 'progress' | 'lab' | 'flashcards') => void;
  onVoiceLab: (unitId: string) => void;
  onOpenSettings?: () => void;
}) {
  const { state, speak, claimQuest } = useApp();
  const [now] = useState(() => new Date());
  const [backupDismissed, setBackupDismissed] = useState(false);
  const today = localDayKey(now);
  const streak = displayStreak(state, today);
  const todayXp = state.daily[today]?.xp ?? 0;
  const goal = state.profile.goal;
  const goalPct = Math.min(100, Math.round((todayXp / goal) * 100));
  const level = getDynamicLevel(state.mastery);
  const avg = getAverageMastery(state.mastery);
  const current = nextUnit(state);
  const currentModule = MODULE_BY_ID[current.moduleId];
  const currentStars = state.units[current.id]?.stars ?? 0;
  const weak = weakSounds(state.mastery, 3);
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const firstName = state.profile.name.trim().split(/\s+/)[0] || 'Estudiante';
  const completed = UNITS.filter((unit) => (state.units[unit.id]?.stars ?? 0) >= 1).length;
  const nextChallenge = current;
  const hasProgress = state.voiceLab.length > 0 || state.totals.sessions >= 3;
  const backupDue = hasProgress && (!state.lastBackupAt || now.getTime() - state.lastBackupAt > BACKUP_REMINDER_MS);

  const proved = voiceLabDone(current.id, state);
  const vocab = FLASHCARDS.filter((card) => card.units.includes(current.id)).slice(0, 6);

  const startCurrent = () => {
    const unit = current;
    onStart({
      mode: 'lesson',
      unitId: unit.id,
      title: unit.title,
      subtitle: `Unidad ${unit.week} · Build`,
      count: unit.drills.length,
    });
  };

  const startDaily = () => {
    onStart({
      mode: 'daily',
      title: 'Sesión adaptativa',
      subtitle: 'Tu oído, recalibrado en vivo',
      count: 10,
    });
  };

  const startPractice = (sound: string) => {
    const meta = SOUND_META.find((item) => item.sound === sound);
    if (!meta) return;
    onStart({
      mode: 'practice',
      sound,
      title: `Gimnasio ${sound}`,
      subtitle: `${meta.guideWord} · práctica enfocada`,
      count: 6,
    });
  };

  return (
    <div className="page page--home">
      <header className="home-head">
        <div>
          <div className="eyebrow">{new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)}</div>
          <h1>{greeting}, <em>{firstName}.</em></h1>
          <p>Semana {current.week} de {UNITS.length} · {BOOK.tagline}</p>
        </div>
        <div className="home-head__stats">
          <div className="head-stat">
            <Flame size={18} aria-hidden="true" />
            <strong>{streak}</strong>
            <span>{streak === 1 ? 'día de racha' : 'días de racha'}</span>
          </div>
          <div className="head-stat">
            <Gem size={18} aria-hidden="true" />
            <strong>{state.gems}</strong>
            <span>gemas</span>
          </div>
          <button className="avatar avatar--lg" onClick={() => onNavigate('progress')} aria-label="Ver progreso">
            {firstName.slice(0, 2).toUpperCase()}
          </button>
        </div>
      </header>

      {backupDue && !backupDismissed && (
        <Card className="backup-reminder" role="note">
          <Download size={18} aria-hidden="true" />
          <div>
            <strong>Guarda una copia de tu progreso y tus grabaciones</strong>
            <span>Todo vive solo en este navegador. Si lo limpias o cambias de dispositivo, el respaldo te lo devuelve.</span>
          </div>
          {onOpenSettings && (
            <Button variant="soft" size="sm" onClick={onOpenSettings}>
              Hacer respaldo
            </Button>
          )}
          <button className="icon-btn icon-btn--sm" onClick={() => setBackupDismissed(true)} aria-label="Ocultar recordatorio de respaldo">
            <X size={15} />
          </button>
        </Card>
      )}

      <section className="home-hero">
        <div className="continue-card">
          <div className="continue-card__top">
            <Badge tone="lime">
              Unidad {String(current.week).padStart(2, '0')} · Semana {current.week} · {currentModule.title}
            </Badge>
            <span className="continue-card__stars">
              <Stars value={currentStars} size={15} />
            </span>
          </div>
          <div className="continue-card__body">
            <div className="continue-card__copy">
              <span className="eyebrow">Tu misión de esta semana</span>
              <h2>{current.title}</h2>
              <p>{current.titleEs} · insignia {current.badge}</p>
              <div className="continue-card__words">
                {current.hear.cards.slice(0, 3).map((item) => (
                  <button key={`${item.ipa}-${item.example}`} onClick={() => speak(item.example)} className="word-pill" aria-label={`Escuchar ${item.example}${item.title ? '' : `, ${item.ipa}`}`}>
                    <span lang="en">{item.example}</span>
                    {!item.title && <span className="ipa">{item.ipa}</span>}
                  </button>
                ))}
              </div>
            </div>
            <div className={`continue-card__glyph ${current.phoneme.startsWith('/') ? 'ipa' : 'continue-card__glyph--week'}`} aria-hidden="true">
              {current.phoneme.startsWith('/') ? current.phoneme : String(current.week).padStart(2, '0')}
            </div>
          </div>
          <div className="continue-card__footer">
            <div className="continue-card__meta">
              <span><Target size={15} /> {currentStars > 0 ? `${currentStars}/3 estrellas` : 'Build pendiente'}</span>
              <span><Mic size={15} aria-hidden="true" /> {proved ? 'Voice Lab guardado' : 'Voice Lab pendiente'}</span>
            </div>
            <div className="continue-card__buttons">
              <Button variant="lime" size="lg" icon={<Play size={17} />} onClick={startCurrent}>
                {currentStars > 0 ? 'Repetir Build' : 'Empezar Build'}
              </Button>
              <Button variant="dark" size="lg" icon={<Mic size={17} />} onClick={() => onVoiceLab(current.id)}>
                Voice Lab
              </Button>
            </div>
          </div>
        </div>

        <Card className="level-card">
          <div className="level-card__head">
            <div>
              <div className="eyebrow">Nivel dinámico</div>
              <Badge tone="teal">{level.code}</Badge>
            </div>
            <button className="text-link" onClick={() => onNavigate('progress')}>
              Detalle <ArrowRight size={14} />
            </button>
          </div>
          <div className="level-card__body">
            <ProgressRing value={avg} size={132} stroke={10} color="var(--wca-blue)" track="rgba(138,168,178,.28)">
              <strong>{avg}</strong>
              <small>dominio</small>
            </ProgressRing>
            <div className="level-card__copy">
              <h3>{level.name}</h3>
              <p>{level.description}</p>
            </div>
          </div>
          <div className="level-card__foot">
            <span className="pulse-dot" />
            Se ajusta con cada respuesta
          </div>
        </Card>
      </section>

      {vocab.length > 0 && (
        <section className="home-vocab">
          <div className="section-head">
            <div>
              <div className="eyebrow">Vocabulario visual · reto de 3 segundos</div>
              <h2>Mira la imagen. Nombra la palabra.</h2>
              <p>Sin escribir: tu ojo y tu oído hacen el trabajo.</p>
            </div>
            <button className="text-link" onClick={() => onNavigate('flashcards')}>
              Abrir tarjetas <ArrowRight size={14} />
            </button>
          </div>
          <div className="vocab-rail">
            {vocab.map((item, i) => (
              <button
                key={item.word}
                className={`vocab-tile vocab-tile--${i % 3}`}
                onClick={() => speak(spokenWord(item))}
                aria-label={`Escuchar ${item.word}, ${item.es}`}
              >
                <span className="vocab-tile__img">
                  <img src={item.image} alt="" loading="lazy" decoding="async" />
                </span>
                <span className="vocab-tile__copy">
                  <strong lang="en">{item.word}</strong>
                  <small>{item.es}</small>
                </span>
                <span className="vocab-tile__sound"><Volume2 size={14} aria-hidden="true" /></span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="home-grid">
        <Card className="plan-card">
          <div className="plan-card__head">
            <div>
              <div className="eyebrow">Plan de hoy</div>
              <h2>Tu meta: {goal} XP</h2>
              <p>{goalPct >= 100 ? 'Meta cumplida. Ahora es puro gusto.' : `Te faltan ${Math.max(0, goal - todayXp)} XP para cerrar el día.`}</p>
            </div>
            <ProgressRing value={goalPct} size={92} stroke={8} color="var(--wca-gold)" track="rgba(138,168,178,.28)">
              <strong>{goalPct}%</strong>
            </ProgressRing>
          </div>
          <div className="quest-list">
            {state.quests.map((quest) => {
              const done = quest.progress >= quest.target;
              return (
                <div key={quest.id} className={`quest ${done ? 'is-done' : ''}`}>
                  <span className="quest__check">{quest.claimed ? <Check size={14} /> : done ? <Sparkles size={14} /> : null}</span>
                  <div className="quest__copy">
                    <strong>{quest.label}</strong>
                    <span>{quest.hint}</span>
                  </div>
                  <div className="quest__right">
                    <span>{Math.min(quest.progress, quest.target)}/{quest.target}</span>
                    {done && !quest.claimed ? (
                      <button className="quest__claim" onClick={() => claimQuest(quest.id)}>+{quest.reward} XP</button>
                    ) : (
                      <Bar value={(quest.progress / quest.target) * 100} height={5} color={done ? 'var(--wca-gold)' : 'var(--wca-blue)'} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <Button variant="primary" full icon={<Sparkles size={17} />} onClick={startDaily}>
            Sesión adaptativa · 10 retos
          </Button>
        </Card>

        <Card className="weak-card">
          <div className="eyebrow">Sonidos que piden refuerzo</div>
          <h2>Tu oído tiene prioridades.</h2>
          <p className="muted">El motor adaptativo elige los sonidos donde más puedes ganar.</p>
          <div className="weak-list">
            {weak.map((sound) => {
              const meta = SOUND_META.find((item) => item.sound === sound);
              const score = state.mastery[sound]?.score ?? 18;
              return (
                <div key={sound} className="weak-item">
                  <button className="weak-item__sound ipa" onClick={() => startPractice(sound)} aria-label={`Practicar el sonido ${sound}, como en ${meta?.guideWord ?? ''}`}>
                    {sound}
                  </button>
                  <div className="weak-item__copy">
                    <strong lang="en">{meta?.guideWord}</strong>
                    <div className="weak-item__bar">
                      <span style={{ width: `${score}%`, background: masteryColor(score) }} />
                    </div>
                  </div>
                  <button className="icon-btn icon-btn--sm" onClick={() => speak(meta?.guideWord ?? '')} aria-label={`Escuchar ${meta?.guideWord}`}>
                    <Volume2 size={16} />
                  </button>
                </div>
              );
            })}
          </div>
          <Button variant="soft" full icon={<Target size={16} />} onClick={startDaily}>
            Entrenar mi oído
          </Button>
        </Card>
      </section>

      <section className="module-strip">
        <div className="section-head">
          <div>
            <div className="eyebrow">El recorrido</div>
            <h2>Cuatro bloques. Doce semanas. Un acento más claro.</h2>
          </div>
          <button className="text-link" onClick={() => onNavigate('map')}>
            Ver ruta completa <ArrowRight size={14} />
          </button>
        </div>
        <div className="module-grid">
          {MODULES.map((module) => {
            const units = UNITS.filter((unit) => unit.moduleId === module.id);
            const progress = moduleProgress(units, state);
            const active = module.id === current.moduleId;
            return (
              <button
                key={module.id}
                className={`module-tile ${active ? 'is-active' : ''}`}
                style={{ '--module-color': module.color } as CSSProperties}
                onClick={() => onNavigate('map')}
              >
                <div className="module-tile__numeral">{module.numeral}</div>
                <div className="module-tile__body">
                  <span className="eyebrow">{progress.done}/{progress.total} unidades</span>
                  <h3>{module.title}</h3>
                  <p>{module.kicker}</p>
                  <div className="module-tile__bar">
                    <span style={{ width: `${progress.percent}%`, background: module.color }} />
                  </div>
                </div>
                <ChevronRight size={18} className="module-tile__arrow" />
              </button>
            );
          })}
        </div>
      </section>

      <section className="home-bottom">
        <Card tone="lime" className="challenge-card">
          <div className="challenge-card__icon"><Trophy size={22} /></div>
          <div>
            <div className="eyebrow">Paso 5 · Prove · Unidad {nextChallenge.week}</div>
            <h3>{nextChallenge.challenge.title}</h3>
            <p>{nextChallenge.challenge.prompt}</p>
          </div>
          <Button variant="primary" icon={<ArrowRight size={16} />} onClick={() => onVoiceLab(nextChallenge.id)}>
            Abrir Voice Lab
          </Button>
          <Conny pose="wave" className="challenge-card__conny" decorative />
        </Card>

        <Card className="streak-card">
          <div className="streak-card__head">
            <div>
              <div className="eyebrow">Constancia</div>
              <h3>Tu semana de práctica</h3>
            </div>
            <Badge tone="lime"><Flame size={13} aria-hidden="true" /> {streak} {streak === 1 ? 'día' : 'días'}</Badge>
          </div>
          <div className="week-strip">
            {[6, 5, 4, 3, 2, 1, 0].map((offset) => {
              const key = dayKeyFromOffset(-offset);
              const active = (state.daily[key]?.xp ?? 0) > 0;
              const date = new Date(`${key}T12:00:00`);
              const label = new Intl.DateTimeFormat('es', { weekday: 'narrow' }).format(date);
              return (
                <div key={key} className={`week-day ${active ? 'is-active' : ''} ${offset === 0 ? 'is-today' : ''}`}>
                  <span>{label}</span>
                  <div className="week-day__dot">{active ? <Flame size={15} /> : <span />}</div>
                </div>
              );
            })}
          </div>
          <div className="streak-card__foot">
            <span>{completed} de {UNITS.length} unidades completadas</span>
            <button className="text-link" onClick={() => onNavigate('progress')}>Ver progreso <ArrowRight size={14} /></button>
          </div>
        </Card>
      </section>
    </div>
  );
}
