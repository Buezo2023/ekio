import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ArrowRight,
  AudioLines,
  BookOpenCheck,
  CalendarClock,
  Check,
  ChevronRight,
  Clock3,
  Headphones,
  Layers3,
  Mic,
  Play,
  Shuffle,
  Sparkles,
  Target,
  Timer,
  Volume2,
  Waves,
} from 'lucide-react';
import type { SessionConfig } from '../types';
import { useApp } from '../context/AppContext';
import { MODULE_BY_ID, POSTER_SOUNDS, SOUND_META, UNIT_BY_ID, UNITS } from '../data/curriculum';
import { getAverageMastery, getDynamicLevel, masteryColor, masteryLabel, weakSounds } from '../lib/progress';
import { isUnitUnlocked, spokenWord, voiceLabDone } from '../lib/engine';
import { Badge, Button, Card, Modal, ProgressRing } from '../components/ui';
import { IPAChart } from '../components/visuals';
import { PageHeader } from '../components/shell';

const VOWEL_GROUPS = ['Vocales cortas', 'Vocales largas', 'Diptongos', 'Con R'];
const POSTER_VOWELS = POSTER_SOUNDS.filter((meta) => VOWEL_GROUPS.includes(meta.group));
const POSTER_CONSONANTS = POSTER_SOUNDS.filter((meta) => !VOWEL_GROUPS.includes(meta.group));

const FILTERS = [
  { id: 'all', label: 'Todos', hint: `${POSTER_SOUNDS.length} sonidos` },
  { id: 'vowels', label: 'Vocales', hint: `${POSTER_VOWELS.length} sonidos` },
  { id: 'consonants', label: 'Consonantes', hint: `${POSTER_CONSONANTS.length} sonidos` },
  { id: 'prosody', label: 'Ritmo', hint: 'acento · entonación' },
] as const;

/** A pair can be trained when one of its words is tagged with a poster sound. */
const pairSound = (sounds: (string | undefined)[]) => sounds.find((sound) => sound && SOUND_META.some((meta) => meta.sound === sound && sound.startsWith('/')));

type Filter = (typeof FILTERS)[number]['id'];

export function PracticeScreen({
  onStart,
  onOpenLab,
  onNavigate,
}: {
  onStart: (config: SessionConfig) => void;
  onOpenLab: (text?: string, sound?: string) => void;
  onNavigate: (screen: 'progress' | 'map' | 'flashcards') => void;
}) {
  const { state, speak, markChallenge } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const [chartOpen, setChartOpen] = useState(false);
  const [chartSound, setChartSound] = useState<string | undefined>('/æ/');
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

  const avg = getAverageMastery(state.mastery);
  const level = getDynamicLevel(state.mastery);
  const weak = weakSounds(state.mastery, 3);
  const due = state.mistakes.filter((mistake) => mistake.due <= now);
  const unlocked = UNITS.filter((unit) => isUnitUnlocked(unit.id, state));
  const pairUnits = UNITS.filter((unit) => unit.pairs.length > 0 && isUnitUnlocked(unit.id, state)).slice(-3).reverse();
  const challenges = unlocked.slice(-3).reverse();

  const sounds = useMemo(() => {
    if (filter === 'all') return POSTER_SOUNDS;
    if (filter === 'vowels') return POSTER_VOWELS;
    if (filter === 'consonants') return POSTER_CONSONANTS;
    return SOUND_META.filter((meta) => !meta.sound.startsWith('/'));
  }, [filter]);

  const startAdaptive = () =>
    onStart({
      mode: 'daily',
      title: 'Sesión adaptativa',
      subtitle: 'El motor elige lo que más te conviene',
      count: 10,
    });

  const startReview = () =>
    onStart({
      mode: 'review',
      title: due.length ? 'Repaso espaciado' : 'Repaso inteligente',
      subtitle: due.length ? `${due.length} palabras esperando` : 'Refuerzo de tus sonidos débiles',
      count: 8,
    });

  const startSound = (sound: string, guideWord: string) =>
    onStart({
      mode: 'practice',
      sound,
      title: `Gimnasio ${sound}`,
      subtitle: `${guideWord} · práctica enfocada`,
      count: 6,
    });

  const startPair = (sound: string, guideWord: string) =>
    onStart({
      mode: 'practice',
      sound,
      title: `Pares mínimos ${sound}`,
      subtitle: `Discrimina ${guideWord} y sus vecinos`,
      count: 6,
    });

  const openChart = () => {
    setChartSound(weak[0] ?? '/æ/');
    setChartOpen(true);
  };

  return (
    <div className="page page--practice">
      <PageHeader
        eyebrow="Gimnasio de pronunciación"
        title={<>Entrena el oído.<br /><em>No la memoria.</em></>}
        description="Sesiones cortas, sonidos concretos y repetición en el momento justo. Elige un sonido o deja que el motor adaptativo decida por ti."
        action={
          <div className="practice-head-meta">
            <Badge tone="teal">{level.code} · {level.short}</Badge>
            <span>{avg}% de dominio global</span>
          </div>
        }
      />

      <section className="practice-top">
        <Card tone="ink" className="adaptive-card">
          <div className="adaptive-card__head">
            <Badge tone="lime"><Sparkles size={12} /> Recomendado hoy</Badge>
            <span className="adaptive-card__live"><span className="pulse-dot" /> Motor adaptativo</span>
          </div>
          <div className="adaptive-card__body">
            <div>
              <h2>Una sesión hecha para tu oído de hoy.</h2>
              <p>
                Mezclamos tus sonidos más débiles, tus errores recientes y un poco de dificultad nueva.
                Diez retos, cero relleno.
              </p>
              <div className="adaptive-card__weak">
                {weak.map((sound) => {
                  const meta = SOUND_META.find((item) => item.sound === sound);
                  return (
                    <button key={sound} onClick={() => speak(meta?.guideWord ?? '')} className="weak-chip" aria-label={`Escuchar ${meta?.guideWord ?? ''}, sonido ${sound}`}>
                      <span className="ipa">{sound}</span>
                      <span lang="en">{meta?.guideWord}</span>
                      <Volume2 size={12} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>
            <ProgressRing value={avg} size={142} stroke={10} color="var(--wca-gold)" track="rgba(248,248,248,.16)">
              <strong>{avg}</strong>
              <small>dominio</small>
            </ProgressRing>
          </div>
          <div className="adaptive-card__foot">
            <span><Target size={15} /> 10 retos · ~4 min</span>
            <Button variant="lime" size="lg" icon={<Play size={16} />} onClick={startAdaptive}>
              Empezar sesión
            </Button>
          </div>
        </Card>

        <div className="practice-side">
          <Card className="drill-card">
            <div className="drill-card__icon drill-card__icon--coral"><CalendarClock size={20} /></div>
            <div className="drill-card__copy">
              <span className="eyebrow">Repetición espaciada</span>
              <h3>{due.length ? `${due.length} palabras te esperan` : 'Repaso sin deuda'}</h3>
              <p>{due.length ? 'Vuelven justo antes de que las olvides.' : 'Refuerza tus sonidos más frágiles con una sesión corta.'}</p>
            </div>
            <Button variant="soft" size="sm" full iconRight={<ArrowRight size={14} />} onClick={startReview}>
              {due.length ? 'Repasar ahora' : 'Repaso inteligente'}
            </Button>
          </Card>

          <Card className="drill-card drill-card--lime">
            <div className="drill-card__icon"><Mic size={20} /></div>
            <div className="drill-card__copy">
              <span className="eyebrow">Laboratorio de voz</span>
              <h3>Escúchate. Ajusta. Repite.</h3>
              <p>Graba tu voz junto al modelo y compara el resultado con calma.</p>
            </div>
            <Button variant="primary" size="sm" full iconRight={<ArrowRight size={14} />} onClick={() => onOpenLab(undefined, weak[0])}>
              Abrir laboratorio
            </Button>
          </Card>
        </div>
      </section>

      <section className="flash-banner">
        <button className="flash-banner__card" onClick={() => onNavigate('flashcards')}>
          <span className="flash-banner__art" aria-hidden="true">
            <span className="flash-banner__ghost flash-banner__ghost--back" />
            <span className="flash-banner__ghost flash-banner__ghost--mid" />
            <span className="flash-banner__face">
              <img src="/img/book/ship.webp" alt="" />
            </span>
            <span className="flash-banner__timer"><Timer size={12} /> 3 s</span>
          </span>
          <span className="flash-banner__copy">
            <span className="eyebrow">Reto visual · sin escribir</span>
            <strong>Mira. Adivina. Voltea.</strong>
            <small>Una imagen, 3 segundos y la respuesta con su IPA y audio. Vocabulario a velocidad mental.</small>
          </span>
          <span className="flash-banner__cta">
            Jugar <ChevronRight size={16} />
          </span>
        </button>
      </section>

      <section className="practice-strip">
        <button className="practice-chip" onClick={openChart}>
          <span className="practice-chip__icon"><Layers3 size={18} /></span>
          <span><strong>Mapa IPA</strong><small>Las vocales en una sola boca</small></span>
          <ChevronRight size={16} />
        </button>
        <button className="practice-chip" onClick={() => onNavigate('progress')}>
          <span className="practice-chip__icon"><Target size={18} /></span>
          <span><strong>Dónde estoy</strong><small>{avg}% de dominio · {level.name}</small></span>
          <ChevronRight size={16} />
        </button>
        <button className="practice-chip" onClick={() => onNavigate('map')}>
          <span className="practice-chip__icon"><BookOpenCheck size={18} /></span>
          <span><strong>Volver a la ruta</strong><small>Siguiente nodo y teoría del libro</small></span>
          <ChevronRight size={16} />
        </button>
      </section>

      <section className="practice-section">
        <div className="section-head">
          <div>
            <div className="eyebrow">Gimnasio de sonidos</div>
            <h2>Elige un sonido del póster. Seis retos.</h2>
            <p>Una sesión corta por sonido, con las palabras del libro y dificultad según tu ruta.</p>
          </div>
          <div className="filter-tabs" role="radiogroup" aria-label="Filtrar sonidos">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                role="radio"
                aria-checked={filter === item.id}
                className={filter === item.id ? 'filter-tab is-active' : 'filter-tab'}
                onClick={() => setFilter(item.id)}
              >
                {item.label} <small>{item.hint}</small>
              </button>
            ))}
          </div>
        </div>

        <div className="sound-gym">
          {sounds.map((meta) => {
            const score = state.mastery[meta.sound]?.score ?? 18;
            const unit = UNIT_BY_ID[meta.unitId];
            const module = unit ? MODULE_BY_ID[unit.moduleId] : undefined;
            return (
              <article
                key={meta.sound}
                className="sound-gym__card"
                style={{ '--sound-color': meta.color, '--module-color': module?.color ?? meta.color } as CSSProperties}
              >
                <div className="sound-gym__head">
                  <button className={`sound-gym__glyph ${meta.sound.startsWith('/') ? 'ipa' : 'sound-gym__glyph--skill'}`} onClick={() => speak(meta.guideWord)} aria-label={`Sonido ${meta.sound.startsWith('/') ? meta.sound : meta.es}: escuchar ${meta.guideWord}`}>
                    {meta.sound.startsWith('/') ? meta.sound : meta.es}
                  </button>
                  <span className="sound-gym__score">{score}</span>
                </div>
                <div className="sound-gym__copy">
                  <strong lang={meta.sound.startsWith('/') ? 'en' : undefined}>{meta.guideWord}</strong>
                  <span>{masteryLabel(score)} · U{String(unit?.week ?? 0).padStart(2, '0')} · {meta.group}</span>
                </div>
                <div className="sound-gym__bar">
                  <span style={{ width: `${score}%`, background: masteryColor(score) }} />
                </div>
                <div className="sound-gym__foot">
                  <button className="text-link" onClick={() => speak(meta.guideWord)} aria-label={`Escuchar ${meta.guideWord}`}>
                    <Headphones size={13} aria-hidden="true" /> Escuchar
                  </button>
                  <button className="sound-gym__play" onClick={() => startSound(meta.sound, meta.guideWord)} aria-label={`Entrenar ${meta.sound.startsWith('/') ? meta.sound : meta.es}`}>
                    Entrenar <ArrowRight size={13} aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="practice-two-col">
        <Card className="pairs-panel">
          <div className="section-head section-head--tight">
            <div>
              <div className="eyebrow">Pares mínimos</div>
              <h2>La diferencia está en un sonido.</h2>
            </div>
            <Badge tone="outline"><Waves size={12} /> Discriminación</Badge>
          </div>
          <p className="muted">Escucha los dos. Si no puedes nombrar la diferencia, ese es tu próximo entrenamiento.</p>
          <div className="pair-drills">
            {pairUnits.map((unit) => {
              const pair = unit.pairs[0];
              if (!pair) return null;
              // Units such as U01 have no single phoneme ("IPA"): train the pair's own sound.
              const sound = unit.phoneme.startsWith('/') ? unit.phoneme : pairSound([pair.a.sound, pair.b.sound]);
              return (
                <div key={unit.id} className="pair-drill">
                  <div className="pair-drill__words" lang="en">
                    <button onClick={() => speak(spokenWord(pair.a))} aria-label={`Escuchar ${pair.a.word}`}>{pair.a.word}<em className="ipa">{pair.a.ipa}</em></button>
                    <span aria-hidden="true">vs</span>
                    <button onClick={() => speak(spokenWord(pair.b))} aria-label={`Escuchar ${pair.b.word}`}>{pair.b.word}<em className="ipa">{pair.b.ipa}</em></button>
                  </div>
                  <div className="pair-drill__foot">
                    <span>{sound ?? `U${unit.week}`} · {unit.title}</span>
                    {sound && (
                      <button className="text-link" onClick={() => startPair(sound, pair.a.word)}>
                        Entrenar <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="ipa-panel">
          <div className="ipa-panel__copy">
            <div className="eyebrow">Brújula fonética</div>
            <h2>Tu boca también tiene mapa.</h2>
            <p>Altura, frente y redondeo. Toca cualquier símbolo para escuchar la palabra guía y ver la posición de la lengua.</p>
            <Button variant="primary" size="sm" icon={<Layers3 size={15} />} onClick={openChart}>
              Abrir mapa IPA
            </Button>
          </div>
          <div className="ipa-panel__glyphs ipa" aria-hidden="true">
            <span>/iː/</span><span>/ɪ/</span><span>/ɛ/</span><span>/æ/</span>
            <span>/ɑ/</span><span>/ʌ/</span><span>/ɔː/</span><span>/ʊ/</span>
            <span>/uː/</span><span>/ɝ/</span><span>/eɪ/</span><span>/aɪ/</span>
            <span>/ɔɪ/</span><span>/aʊ/</span><span>/oʊ/</span><span>/ə/</span>
          </div>
        </Card>
      </section>

      <section className="practice-section">
        <div className="section-head">
          <div>
            <div className="eyebrow">Paso 5 · Prove · Retos Voice Lab</div>
            <h2>Cuando el sonido sale del libro.</h2>
            <p>Cada unidad termina con un reto de grabación. Ensaya aquí y guarda tu intento más claro en el Voice Lab.</p>
          </div>
          <Badge tone="gold"><Sparkles size={12} aria-hidden="true" /> Evidencia, no juicio</Badge>
        </div>
        <div className="challenge-row">
          {challenges.map((unit) => {
            const rehearsed = Boolean(state.challenges[unit.id]);
            const saved = voiceLabDone(unit.id, state);
            return (
              <Card key={unit.id} className={`challenge-tile ${saved ? 'is-done' : ''}`}>
                <div className="challenge-tile__top">
                  <span className={`challenge-tile__sound ${unit.phoneme.startsWith('/') ? 'ipa' : ''}`}>{unit.phoneme.startsWith('/') ? unit.phoneme : `U${String(unit.week).padStart(2, '0')}`}</span>
                  <Badge tone={saved ? 'teal' : 'neutral'}>{saved ? <><Check size={11} aria-hidden="true" /> Voice Lab guardado</> : unit.badge}</Badge>
                </div>
                <h3>{unit.challenge.title}</h3>
                <p>{unit.challenge.prompt}</p>
                <div className="challenge-tile__foot">
                  <button className="text-link" onClick={() => onOpenLab(unit.hear.cards[0]?.example, unit.phoneme.startsWith('/') ? unit.phoneme : undefined)}>
                    <Mic size={13} aria-hidden="true" /> Ensayar en el laboratorio
                  </button>
                  <button className={rehearsed ? 'challenge-mark is-done' : 'challenge-mark'} onClick={() => markChallenge(unit.id)} aria-pressed={rehearsed}>
                    {rehearsed ? <><Check size={13} aria-hidden="true" /> Lo ensayé</> : 'Marcar como ensayado'}
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="practice-foot">
        <div>
          <Clock3 size={17} />
          <span>La práctica ideal dura entre 4 y 8 minutos. Mejor todos los días que una hora el domingo.</span>
        </div>
        <Button variant="ghost" icon={<AudioLines size={16} />} onClick={startAdaptive}>
          Sorpréndeme <Shuffle size={15} />
        </Button>
      </section>

      <Modal open={chartOpen} onClose={() => setChartOpen(false)} title="Mapa de vocales" eyebrow="IPA interactivo · General American" size="xl">
        <IPAChart
          selected={chartSound}
          onSelect={(sound) => {
            setChartSound(sound);
            const meta = SOUND_META.find((item) => item.sound === sound);
            if (meta) speak(meta.guideWord);
          }}
        />
      </Modal>
    </div>
  );
}
