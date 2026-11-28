import { useMemo } from 'react';
import {
  ArrowRight,
  Mic,
  Check,
  Clock3,
  Crown,
  Flame,
  Gem,
  Home,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import type { SessionSummary } from '../types';
import { useApp } from '../context/AppContext';
import { nextUnit } from '../lib/engine';
import { masteryColor } from '../lib/progress';
import { Badge, Bar, Button, Card, Confetti, Logo, ProgressRing, Stars } from '../components/ui';
import { AchievementIcon, achievementDef } from '../components/achievement';
import { Conny } from '../components/brand';

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export function ResultsScreen({
  summary,
  onRepeat,
  onContinue,
  onVoiceLab,
  onHome,
}: {
  summary: SessionSummary;
  onRepeat: () => void;
  onContinue: () => void;
  onVoiceLab?: () => void;
  onHome: () => void;
}) {
  const { state } = useApp();
  const next = useMemo(() => nextUnit(state), [state]);
  const correct = summary.results.filter((result) => result.correct).length;
  const answered = summary.results.filter((result) => !result.skipped).length;
  const headline =
    summary.stars === 3
      ? 'Sonido limpio.'
      : summary.stars === 2
        ? 'Buen oído.'
        : summary.stars === 1
          ? 'Ya lo escuchas.'
          : 'Otra vuelta.';
  const levelUp = summary.levelAfter > summary.levelBefore;

  return (
    <div className="results-shell">
      {summary.stars >= 2 && <Confetti count={summary.stars === 3 ? 48 : 30} />}
      <header className="results-top">
        <Logo />
        <div className="results-top__actions">
          <span className="results-top__label">Sesión completada</span>
          <button className="icon-btn" onClick={onHome} aria-label="Volver al inicio">
            <Home size={18} />
          </button>
        </div>
      </header>

      <main className="results-main">
        <section className="result-hero">
          <div className="result-hero__copy">
            <div className="result-hero__badges">
              <Badge tone="lime">
                {summary.config.mode === 'lesson'
                  ? 'Misión Build registrada'
                  : summary.config.mode === 'boss'
                    ? 'Examen de bloque registrado'
                    : 'Práctica registrada'}
              </Badge>
              <span className="result-hero__config">{summary.config.title}</span>
            </div>
            <h1>{headline}</h1>
            <p className="result-hero__note">{summary.note}</p>
            <div className="result-stars">
              <Stars value={summary.stars} size={26} />
              <span>{summary.stars}/3 estrellas</span>
            </div>
            <div className="result-stats">
              <div className="result-stat">
                <Zap size={17} />
                <strong>+{summary.xp}</strong>
                <span>XP ganado</span>
              </div>
              <div className="result-stat">
                <Gem size={17} />
                <strong>+{summary.gems}</strong>
                <span>gemas</span>
              </div>
              <div className="result-stat">
                <Flame size={17} />
                <strong>{summary.maxCombo}</strong>
                <span>mejor combo</span>
              </div>
              <div className="result-stat">
                <Clock3 size={17} />
                <strong>{formatDuration(summary.duration)}</strong>
                <span>en foco</span>
              </div>
            </div>
          </div>

          <div className="result-hero__score">
            <ProgressRing value={summary.accuracy} size={196} stroke={13} color="var(--wca-gold)" track="rgba(248,248,248,.16)">
              <strong>{summary.accuracy}%</strong>
              <small>precisión</small>
            </ProgressRing>
            <div className="result-hero__answers">
              <span><Check size={14} /> {correct} correctas</span>
              <span>{answered} respondidas</span>
            </div>
          </div>
        </section>

        {levelUp && (
          <div className="level-up-banner">
            <span className="level-up-banner__icon"><Trophy size={20} /></span>
            <div>
              <strong>Subiste al nivel {summary.levelAfter}</strong>
              <span>Tu constancia está construyendo un oído nuevo.</span>
            </div>
            <Sparkles size={22} className="level-up-banner__spark" />
          </div>
        )}

        {summary.boss && (
          <div className={`boss-banner ${summary.boss.passed ? 'boss-banner--pass' : 'boss-banner--fail'}`}>
            <span className="boss-banner__icon"><Crown size={20} /></span>
            <div>
              <strong>{summary.boss.passed ? 'Examen del bloque superado' : 'Examen no superado'}</strong>
              <span>
                {summary.boss.passed
                  ? 'Bloque cerrado. El siguiente módulo ya aparece en tu mapa.'
                  : 'Necesitas 70% para aprobar. Repasa las unidades del bloque e inténtalo otra vez.'}
              </span>
            </div>
          </div>
        )}

        <div className="results-grid">
          <Card className="result-mastery">
            <div className="section-head section-head--tight">
              <div>
                <div className="eyebrow">Lo que cambió</div>
                <h2>Tu mapa de dominio</h2>
              </div>
              <Badge tone="outline">{summary.mastery.length} {summary.mastery.length === 1 ? 'sonido' : 'sonidos'}</Badge>
            </div>
            {summary.mastery.length ? (
              <div className="result-mastery__list">
                {summary.mastery.map((entry) => {
                  const delta = entry.after - entry.before;
                  return (
                    <div key={entry.sound} className="mastery-delta">
                      <span className="mastery-delta__sound ipa">{entry.sound}</span>
                      <div className="mastery-delta__bar">
                        <div className="mastery-delta__track">
                          <span
                            className="mastery-delta__before"
                            style={{ width: `${entry.before}%` }}
                          />
                          <span
                            className="mastery-delta__after"
                            style={{ width: `${entry.after}%`, background: masteryColor(entry.after) }}
                          />
                        </div>
                        <div className="mastery-delta__numbers">
                          <span>{entry.before}</span>
                          <ArrowRight size={12} />
                          <strong>{entry.after}</strong>
                        </div>
                      </div>
                      <span className={delta >= 0 ? 'mastery-delta__change is-up' : 'mastery-delta__change is-down'}>
                        {delta >= 0 ? '+' : ''}{delta}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="result-empty">
                <Target size={22} />
                <p>Esta sesión no movió sonidos del mapa. La próxima vez, busca precisión antes que velocidad.</p>
              </div>
            )}
            <div className="result-mastery__next">
              <span className="eyebrow">Siguiente parada</span>
              <button className="result-next" onClick={onContinue}>
                <span className={`result-next__glyph ${next.phoneme.startsWith('/') ? 'ipa' : ''}`}>{next.phoneme.startsWith('/') ? next.phoneme : String(next.week).padStart(2, '0')}</span>
                <span className="result-next__copy">
                  <strong>{next.title}</strong>
                  <small>{next.subtitle}</small>
                </span>
                <ArrowRight size={16} />
              </button>
            </div>
          </Card>

          <div className="results-side">
            <Card className="result-achievements">
              <div className="section-head section-head--tight">
                <div>
                  <div className="eyebrow">Logros</div>
                  <h2>Nuevas insignias</h2>
                </div>
                <Trophy size={19} />
              </div>
              {summary.newAchievements.length ? (
                <div className="achievement-unlocks">
                  {summary.newAchievements.map((id) => {
                    const def = achievementDef(id);
                    if (!def) return null;
                    return (
                      <div key={id} className="achievement-unlock">
                        <span className="achievement-unlock__icon">
                          <AchievementIcon icon={def.icon} size={20} />
                        </span>
                        <div>
                          <strong>{def.name}</strong>
                          <small>{def.description}</small>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="result-empty result-empty--compact">
                  <Star size={20} />
                  <p>Sin insignias nuevas esta vez. Las pequeñas rachas también cuentan.</p>
                </div>
              )}
            </Card>

            <Card tone="lime" className="result-tip">
              <Conny pose={summary.stars >= 2 ? 'balloons' : 'wave'} className="result-tip__conny" decorative />
              <div className="result-tip__icon"><Sparkles size={18} /></div>
              <div>
                <strong>Consejo de oído</strong>
                <p>
                  {summary.accuracy >= 80
                    ? 'Repite la sesión mañana, no hoy. El descanso consolida la discriminación de sonidos.'
                    : 'Antes de repetir, escucha el modelo y exagera la posición de la boca. La claridad nace del contraste.'}
                </p>
              </div>
            </Card>
          </div>
        </div>

        <div className="results-actions">
          <Button variant="ghost" size="lg" icon={<Home size={17} />} onClick={onHome}>
            Volver al inicio
          </Button>
          <div className="results-actions__right">
            <Button variant="soft" size="lg" icon={<RotateCcw size={17} />} onClick={onRepeat}>
              Repetir sesión
            </Button>
            {onVoiceLab && (
              <Button variant="primary" size="lg" icon={<Mic size={17} />} onClick={onVoiceLab}>
                Paso 5 · Grabar Voice Lab
              </Button>
            )}
            <Button variant="lime" size="lg" iconRight={<ArrowRight size={17} />} onClick={onContinue}>
              Ir a la siguiente unidad
            </Button>
          </div>
        </div>

        <div className="results-foot">
          <Bar value={summary.accuracy} height={3} color="var(--ink)" />
          <span>Progreso guardado en este dispositivo</span>
        </div>
      </main>
    </div>
  );
}
