import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Check,
  Crown,
  Ear,
  Eye,
  Gamepad2,
  Hammer,
  Headphones,
  LayoutGrid,
  Link2,
  Lock,
  Mic,
  Play,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { GameId, SessionConfig, Unit } from '../types';
import { useApp } from '../context/AppContext';
import { MODULE_BY_ID, MODULES, SOUND_META, UNITS, unitKindLabel } from '../data/curriculum';
import { GAME_BY_ID, ARCADE_GAMES } from '../data/games';
import { badgeEarned, bossPassed, bossReady, isUnitUnlocked, lessonDone, voiceLabDone, spokenWord } from '../lib/engine';
import { Badge, Bar, Button, Card, Modal, ProgressRing, Stars } from '../components/ui';
import { MouthDiagram } from '../components/visuals';
import { PageHeader } from '../components/shell';

export function MapScreen({
  onStart,
  onOpenLab,
  onVoiceLab,
  onGame,
  onPoster,
}: {
  onStart: (config: SessionConfig) => void;
  onOpenLab: (text?: string, sound?: string) => void;
  onVoiceLab: (unitId: string) => void;
  onGame: (gameId: GameId) => void;
  onPoster: () => void;
}) {
  const { state, speak } = useApp();
  const [selected, setSelected] = useState<Unit | null>(null);
  const completed = UNITS.filter((unit) => (state.units[unit.id]?.stars ?? 0) >= 1).length;
  const badges = UNITS.filter((unit) => badgeEarned(unit.id, state)).length;

  const start = (unit: Unit) => {
    onStart({
      mode: 'lesson',
      unitId: unit.id,
      title: unit.title,
      subtitle: `Unidad ${unit.week} · Build`,
      count: unit.drills.length,
    });
  };

  const startPractice = (sound: string, guideWord: string) => {
    onStart({
      mode: 'practice',
      sound,
      title: `Gimnasio ${sound}`,
      subtitle: `${guideWord} · práctica enfocada`,
      count: 7,
    });
  };

  return (
    <div className="page page--map">
      <PageHeader
        eyebrow="ekio · 12 semanas"
        title={<>Tu ruta de <em>12 unidades.</em></>}
        description="Una unidad por semana. Cada una recorre los cinco pasos del libro —Hear, See, Build, Connect, Prove— y termina con una insignia. Entre bloques, un juego."
        action={
          <div className="map-progress">
            <ProgressRing value={(completed / UNITS.length) * 100} size={72} stroke={7} color="var(--wca-gold)" track="rgba(138,168,178,.28)">
              <strong>{Math.round((completed / UNITS.length) * 100)}%</strong>
            </ProgressRing>
            <div>
              <strong>{completed}/{UNITS.length}</strong>
              <span>unidades · {badges} insignias</span>
            </div>
          </div>
        }
      />

      <div className="map-legend">
        <span><span className="legend-dot legend-dot--done" /> Completada</span>
        <span><span className="legend-dot legend-dot--current" /> Esta semana</span>
        <span><span className="legend-dot legend-dot--locked" /> Bloqueada</span>
        <button className="map-legend__tip text-link" onClick={onPoster}><LayoutGrid size={14} /> Póster central · los 44 sonidos</button>
      </div>

      <div className="modules">
        {MODULES.map((module) => {
          const units = UNITS.filter((unit) => unit.moduleId === module.id);
          const done = units.filter((unit) => (state.units[unit.id]?.stars ?? 0) >= 1).length;
          const current = UNITS.find((unit) => (state.units[unit.id]?.stars ?? 0) < 1 && isUnitUnlocked(unit.id, state));
          const examOpen = bossReady(module.id, state);
          const examDone = bossPassed(module.id, state);
          const examScore = state.bossDone[module.id];
          return (
            <section
              key={module.id}
              className="module-section"
              style={{ '--module-color': module.color, '--module-soft': module.soft } as CSSProperties}
            >
              <header className="module-head">
                <div className="module-head__numeral">{module.numeral}</div>
                <div className="module-head__copy">
                  <div className="eyebrow">{module.kicker}</div>
                  <h2>{module.title}</h2>
                  <p>{module.description}</p>
                </div>
                <div className="module-head__progress">
                  <strong>{done}/{units.length}</strong>
                  <span>unidades</span>
                  <Bar value={(done / units.length) * 100} color={module.color} height={6} />
                </div>
              </header>

              <div className="path">
                {units.map((unit, index) => {
                  const unlocked = isUnitUnlocked(unit.id, state);
                  const stars = state.units[unit.id]?.stars ?? 0;
                  const isCurrent = current?.id === unit.id;
                  const earned = badgeEarned(unit.id, state);
                  const game = unit.gameId ? GAME_BY_ID[unit.gameId as GameId] : null;
                  const gameDone = unit.gameId ? Boolean(state.games[unit.gameId]) : false;
                  return (
                    <div key={unit.id} className="path-group">
                      <div className={`path-row ${index % 2 === 0 ? 'is-left' : 'is-right'}`}>
                        <button
                          className={`path-node ${!unlocked ? 'is-locked' : ''} ${stars >= 1 ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
                          onClick={() => setSelected(unit)}
                          aria-label={`${unit.title}${unlocked ? '' : ' bloqueada'}`}
                        >
                          {unlocked ? (
                            <span className={`path-node__glyph ${unit.phoneme.startsWith('/') ? 'ipa' : 'path-node__glyph--week'}`}>
                              {unit.phoneme.startsWith('/') ? unit.phoneme : String(unit.week).padStart(2, '0')}
                            </span>
                          ) : (
                            <Lock size={20} />
                          )}
                          {earned && <Award size={13} className="path-node__crown" />}
                        </button>

                        <Card className={`path-card ${!unlocked ? 'is-locked' : ''} ${isCurrent ? 'is-current' : ''}`} onClick={() => setSelected(unit)}>
                          <div className="path-card__top">
                            <span className="path-card__num">Unidad {String(unit.week).padStart(2, '0')} · Semana {unit.week}</span>
                            {earned ? (
                              <Badge tone="gold"><Award size={12} /> {unit.badge}</Badge>
                            ) : stars >= 1 ? (
                              <Badge tone="teal"><Check size={12} /> {stars}/3</Badge>
                            ) : isCurrent ? (
                              <Badge tone="lime"><Sparkles size={12} /> Esta semana</Badge>
                            ) : !unlocked ? (
                              <Badge tone="outline"><Lock size={11} /> Bloqueada</Badge>
                            ) : (
                              <Badge tone="neutral">Nueva</Badge>
                            )}
                          </div>
                          <h3>{unit.title}</h3>
                          <p className="path-card__subtitle">{unit.titleEs} · {unitKindLabel(unit.kind)}</p>
                          {unlocked ? (
                            <>
                              <div className="path-card__words">
                                {unit.hear.cards.slice(0, 3).map((item) => (
                                  <span key={`${item.ipa}-${item.example}`} className="mini-word">
                                    {item.title ?? <span lang="en">{item.example}</span>} {!item.title && <em className="ipa">{item.ipa}</em>}
                                  </span>
                                ))}
                              </div>
                              <div className="path-card__foot">
                                <Stars value={stars} size={14} />
                                <span className="path-card__steps">
                                  <i className={lessonDone(unit.id, state) ? 'is-done' : ''} title="Build">
                                    <span aria-hidden="true">B</span>
                                    <span className="visually-hidden">Build {lessonDone(unit.id, state) ? 'completado' : 'pendiente'}</span>
                                  </i>
                                  <i className={voiceLabDone(unit.id, state) ? 'is-done' : ''} title="Prove">
                                    <span aria-hidden="true">P</span>
                                    <span className="visually-hidden">Voice Lab {voiceLabDone(unit.id, state) ? 'guardado' : 'pendiente'}</span>
                                  </i>
                                </span>
                                <span className="path-card__cta">{stars >= 1 ? 'Abrir' : 'Empezar'} <ArrowRight size={14} /></span>
                              </div>
                            </>
                          ) : (
                            <div className="path-card__locked">
                              <Lock size={15} /> Completa la unidad anterior para desbloquear.
                            </div>
                          )}
                        </Card>
                      </div>

                      {game && (
                        <button
                          className={`game-node ${gameDone ? 'is-done' : ''} ${!unlocked ? 'is-locked' : ''}`}
                          onClick={() => unlocked && onGame(game.id)}
                          disabled={!unlocked}
                        >
                          <span className="game-node__icon"><Gamepad2 size={18} /></span>
                          <span className="game-node__copy">
                            <small>Juego {game.number} · {game.units} · p. {game.page}</small>
                            <strong>{game.title}</strong>
                          </span>
                          {gameDone ? <Badge tone="teal"><Check size={12} /> Jugado</Badge> : <ArrowRight size={16} />}
                        </button>
                      )}
                      {unit.id === 'u06' && (
                        <button className="game-node game-node--poster" onClick={onPoster}>
                          <span className="game-node__icon"><LayoutGrid size={18} /></span>
                          <span className="game-node__copy">
                            <small>Póster central · p. 110–111</small>
                            <strong>Los 44 sonidos</strong>
                          </span>
                          <ArrowRight size={16} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {(examOpen || examDone) && (
                <button
                  className={`boss-node ${examDone ? 'is-done' : ''}`}
                  onClick={() =>
                    onStart({
                      mode: 'boss',
                      unitId: module.id,
                      title: `Examen del bloque ${module.numeral}`,
                      subtitle: module.title,
                      count: 8,
                    })
                  }
                >
                  <span className="boss-node__icon"><Crown size={18} /></span>
                  <span className="boss-node__copy">
                    <small>Examen del bloque · {units.length} unidades · 8 retos mixtos</small>
                    <strong>{examDone ? `Aprobado con ${examScore}%` : 'Examen del bloque'}</strong>
                  </span>
                  {examDone ? (
                    <Badge tone="gold"><Award size={12} /> Superado</Badge>
                  ) : (
                    <Badge tone="gold"><Sparkles size={12} /> Disponible</Badge>
                  )}
                </button>
              )}
            </section>
          );
        })}
      </div>

      <section className="module-section module-section--arcade">
        <header className="module-head">
          <div className="module-head__numeral">+</div>
          <div className="module-head__copy">
            <div className="eyebrow">Retos digitales</div>
            <h2>Arcade fonético</h2>
            <p>Tres retos rápidos que no están en el libro: oído rápido, dictado y pronunciación puntuada por el micrófono.</p>
          </div>
        </header>
        <div className="arcade-row">
          {ARCADE_GAMES.map((game) => (
            <button key={game.id} className={`game-node game-node--arcade ${state.games[game.id] ? 'is-done' : ''}`} onClick={() => onGame(game.id)}>
              <span className="game-node__icon"><Gamepad2 size={18} /></span>
              <span className="game-node__copy">
                <small>Reto digital {game.number} · {game.units}</small>
                <strong>{game.title}</strong>
              </span>
              {state.games[game.id] ? <Badge tone="teal"><Check size={12} /> Jugado</Badge> : <ArrowRight size={16} />}
            </button>
          ))}
        </div>
      </section>

      <UnitSheet
        key={selected?.id ?? 'none'}
        unit={selected}
        onClose={() => setSelected(null)}
        onStart={(unit) => {
          setSelected(null);
          start(unit);
        }}
        onPractice={(sound, word) => {
          setSelected(null);
          startPractice(sound, word);
        }}
        onOpenLab={(unit) => {
          setSelected(null);
          onOpenLab(unit.hear.cards[0]?.example, unit.phoneme.startsWith('/') ? unit.phoneme : unit.hear.cards.find((item) => item.ipa.startsWith('/'))?.ipa);
        }}
        onVoiceLab={(unit) => {
          setSelected(null);
          onVoiceLab(unit.id);
        }}
        speak={speak}
        state={state}
      />
    </div>
  );
}

function UnitSheet({
  unit,
  state,
  onClose,
  onStart,
  onPractice,
  onOpenLab,
  onVoiceLab,
  speak,
}: {
  unit: Unit | null;
  state: ReturnType<typeof useApp>['state'];
  onClose: () => void;
  onStart: (unit: Unit) => void;
  onPractice: (sound: string, word: string) => void;
  onOpenLab: (unit: Unit) => void;
  onVoiceLab: (unit: Unit) => void;
  speak: (text: string) => void;
}) {
  const unlocked = useMemo(() => (unit ? isUnitUnlocked(unit.id, state) : false), [unit, state]);
  const [tab, setTab] = useState<'hear' | 'see' | 'build' | 'connect' | 'prove'>('hear');
  const [answersShown, setAnswersShown] = useState(false);
  if (!unit) return null;
  const translations = state.settings.translations;
  const studentName = state.profile.name.trim();
  const fillName = (text: string) => text.replace(/\[tu nombre\]/gi, studentName || '____');
  const module = MODULE_BY_ID[unit.moduleId];
  const stars = state.units[unit.id]?.stars ?? 0;
  const accuracy = state.units[unit.id]?.bestAccuracy ?? 0;
  const earned = badgeEarned(unit.id, state);
  const proved = voiceLabDone(unit.id, state);
  const phonemes = unit.sounds.filter((sound) => sound.startsWith('/'));
  const meta = SOUND_META.find((item) => item.sound === unit.phoneme);

  const tabs = [
    { id: 'hear' as const, label: 'Hear', es: 'Escucha', icon: Ear },
    { id: 'see' as const, label: 'See', es: 'Observa', icon: Eye },
    { id: 'build' as const, label: 'Build', es: 'Construye', icon: Hammer },
    { id: 'connect' as const, label: 'Connect', es: 'Conecta', icon: Link2 },
    { id: 'prove' as const, label: 'Prove', es: 'Demuestra', icon: Mic },
  ];

  return (
    <Modal open={Boolean(unit)} onClose={onClose} size="lg" eyebrow={`${module.title} · Unidad ${String(unit.week).padStart(2, '0')} · Semana ${unit.week}`} title={unit.title}>
      <div className="unit-sheet">
        <div className="unit-sheet__hero">
          <div className={`unit-sheet__glyph ${unit.phoneme.startsWith('/') ? 'ipa' : 'unit-sheet__glyph--week'}`} style={{ color: module.color }}>
            {unit.phoneme.startsWith('/') ? unit.phoneme : String(unit.week).padStart(2, '0')}
          </div>
          <div className="unit-sheet__hero-copy">
            <Badge tone={earned ? 'gold' : 'outline'}><Award size={12} /> {unit.badge}{earned ? ' · desbloqueada' : ''}</Badge>
            <p className="unit-sheet__promise"><strong>Promesa de la unidad.</strong> {unit.promise}</p>
            <div className="unit-sheet__facts">
              <span><Stars value={stars} size={14} /> {stars}/3 estrellas</span>
              <span>{accuracy ? `${accuracy}% mejor precisión` : 'Sin sesiones'}</span>
              <span>{proved ? 'Voice Lab guardado' : 'Voice Lab pendiente'}</span>
            </div>
          </div>
          {meta && unit.phoneme.startsWith('/') && (
            <div className="unit-sheet__mouth">
              <MouthDiagram mouth={unit.mouth} size={190} color={module.color} />
              <p>{unit.mouth.tip}</p>
            </div>
          )}
        </div>

        {!unlocked && (
          <div className="locked-banner">
            <Lock size={18} />
            <div>
              <strong>Esta unidad todavía está bloqueada.</strong>
              <span>Completa la unidad anterior con al menos una estrella para abrirla.</span>
            </div>
          </div>
        )}

        <div className="unit-sheet__block">
          <div className="eyebrow">Lo que serás capaz de hacer</div>
          <div className="cando-table">
            {unit.canDo.map((item) => (
              <div key={item.objective} className="cando-row">
                <span><Check size={13} /> {item.objective}</span>
                <small>{item.evidence}</small>
              </div>
            ))}
          </div>
          <p className="unit-sheet__errors"><strong>Errores típicos del hispanohablante:</strong> {unit.errors}</p>
        </div>

        <div className="method-tabs" role="tablist" aria-label="Pasos de la unidad">
          {tabs.map((item, index) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                id={`unit-tab-${item.id}`}
                role="tab"
                aria-selected={tab === item.id}
                aria-controls="unit-tabpanel"
                className={`method-tab ${tab === item.id ? 'is-active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                <span className="method-tab__num" aria-hidden="true">{index + 1}</span>
                <Icon size={15} aria-hidden="true" />
                <strong lang="en">{item.label}</strong>
                <small>{item.es}</small>
              </button>
            );
          })}
        </div>

        <div id="unit-tabpanel" role="tabpanel" aria-labelledby={`unit-tab-${tab}`}>
        {tab === 'hear' && (
          <div className="unit-sheet__block">
            <div className="eyebrow">Paso 1 · Hear · Escucha</div>
            <h3 className="unit-sheet__h3">{unit.hear.title}</h3>
            <p className="unit-sheet__intro">{unit.hear.intro}</p>
            <div className="hear-cards">
              {unit.hear.cards.map((item) => (
                <div key={`${item.ipa}-${item.example}`} className="hear-card">
                  <div className="hear-card__top">
                    <span className={`hear-card__ipa ${item.ipa.startsWith('/') ? 'ipa' : ''}`}>{item.ipa}</span>
                    {item.voiced !== undefined && (
                      <Badge tone={item.voiced ? 'teal' : 'outline'}>{item.voiced ? 'Con voz' : 'Sin voz'}</Badge>
                    )}
                  </div>
                  {item.title && <h4 className="hear-card__title">{item.title}</h4>}
                  <button className="hear-card__example" onClick={() => speak(item.example)} aria-label={`Escuchar ${item.example}`}>
                    <strong lang="en">{item.example}</strong> <Volume2 size={14} aria-hidden="true" />
                  </button>
                  <p>{item.note}</p>
                  <div className="hear-card__practice" lang="en">
                    {item.practice.map((word) => (
                      <button key={word} onClick={() => speak(word)} aria-label={`Escuchar ${word}`}>{word}</button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="unit-sheet__check"><Check size={13} aria-hidden="true" /> Comprueba cada ficha con tu propia voz, no solo al leerla: escucha, repite y compara.</p>
          </div>
        )}

        {tab === 'see' && (
          <div className="unit-sheet__block">
            <div className="eyebrow">Paso 2 · See · Observa</div>
            <h3 className="unit-sheet__h3">{unit.see.title}</h3>
            <p className="unit-sheet__intro">{unit.see.intro}</p>
            <ul className="see-notes">
              {unit.see.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            {phonemes.length > 1 && (
              <div className="see-mouths">
                {phonemes.map((sound) => {
                  const soundMeta = SOUND_META.find((item) => item.sound === sound);
                  if (!soundMeta) return null;
                  return (
                    <button key={sound} className="see-mouth" onClick={() => speak(soundMeta.guideWord)} aria-label={`Escuchar ${soundMeta.guideWord}, sonido ${sound}`}>
                      <MouthDiagram mouth={soundMeta.mouth} size={96} color={module.color} showGlide={false} />
                      <span className="ipa">{sound}</span>
                      <small lang="en">{soundMeta.guideWord}</small>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'build' && (
          <div className="unit-sheet__block">
            <div className="eyebrow">Paso 3 · Build · Construye</div>
            <h3 className="unit-sheet__h3">{unit.build.title}</h3>
            <p className="unit-sheet__intro">{unit.build.intro}</p>
            {unit.keywords.length > 0 && (
              <div className="word-grid word-grid--small">
                {[...unit.keywords, ...unit.practice].slice(0, 12).map((word) => (
                  <button key={`${word.word}-${word.ipa}-${word.sound}`} className="word-card word-card--small" onClick={() => speak(spokenWord(word))} aria-label={`Escuchar ${word.word}`}>
                    <span className="word-card__copy">
                      <strong lang="en">{word.syllables ?? word.word}</strong>
                      <em className="ipa">{word.ipa}</em>
                      {translations && <small>{word.es}</small>}
                    </span>
                    <Volume2 size={13} aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
            {unit.pairs.length > 0 && (
              <>
                <div className="eyebrow unit-sheet__sub">Pares mínimos · escucha A y B y repite los dos</div>
                <div className="pair-table">
                  {unit.pairs.slice(0, 6).map((pair) => (
                    <div key={`${pair.a.word}-${pair.b.word}`} className="pair-row">
                      <button onClick={() => speak(spokenWord(pair.a))} aria-label={`Escuchar ${pair.a.word}`}>
                        <span lang="en">{pair.a.word}</span>
                        <em className="ipa">{pair.a.ipa}</em>
                      </button>
                      <span className="pair-row__vs" aria-hidden="true">vs</span>
                      <button onClick={() => speak(spokenWord(pair.b))} aria-label={`Escuchar ${pair.b.word}`}>
                        <span lang="en">{pair.b.word}</span>
                        <em className="ipa">{pair.b.ipa}</em>
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
            {unit.kind === 'intonation' && (
              <div className="pair-table">
                {unit.sentences.filter((sentence) => sentence.kind === 'reduction').slice(0, 5).map((sentence) => (
                  <div key={sentence.text} className="pair-row pair-row--wide">
                    <button onClick={() => speak(sentence.text)}><span>{sentence.text}</span><em>cuidada</em></button>
                    <span className="pair-row__vs">→</span>
                    <button onClick={() => speak(sentence.spoken ?? sentence.text)}><span>{sentence.spoken}</span><em>natural</em></button>
                  </div>
                ))}
              </div>
            )}
            <div className="unit-sheet__mission">
              <BookOpenCheck size={16} />
              <div>
                <strong>Misión LMS · Unidad {unit.week}: {unit.lmsMission.title}</strong>
                <span>{unit.lmsMission.text}</span>
                <div className="unit-sheet__tags">{unit.lmsMission.tags.map((tag) => <em key={tag}>{tag}</em>)}</div>
              </div>
            </div>
          </div>
        )}

        {tab === 'connect' && (
          <div className="unit-sheet__block">
            <div className="eyebrow">Paso 4 · Connect · Conecta</div>
            <h3 className="unit-sheet__h3">{unit.connect.title}</h3>
            <p className="unit-sheet__intro">{unit.connect.intro}</p>
            <div className="phrase-table">
              <div className="phrase-table__head"><span>Frase</span><span>Foco</span><span>Práctica</span></div>
              {unit.connect.phrases.map((item) => (
                <div key={item.text} className="phrase-row">
                  <button className="phrase-row__text" onClick={() => speak(item.text)}>
                    <strong lang="en">{item.text}</strong>
                    {translations && <small>{item.es}</small>}
                  </button>
                  <span className="phrase-row__focus">{item.focus}</span>
                  <span className="phrase-row__practice">
                    <button className="icon-btn" onClick={() => speak(item.text)} aria-label={`Escuchar “${item.text}”`}><Volume2 size={14} /></button>
                  </span>
                </div>
              ))}
            </div>
            {unit.connect.dialogue.length > 0 && (
              <>
                <div className="eyebrow unit-sheet__sub">Diálogo con huecos · banco: <span lang="en">{unit.connect.wordBank.join(' · ')}</span></div>
                <div className="dialogue" lang="en">
                  {unit.connect.dialogue.map((line, index) => (
                    <div key={`${line.role}-${index}`} className={`dialogue-line dialogue-line--${line.role === 'AGENTE' ? 'a' : 'b'}`}>
                      <span className="dialogue-line__role" lang="es">{line.role}</span>
                      <p>{fillName(line.text)}</p>
                      {line.answer && answersShown && <em className="dialogue-line__answer">{line.answer}</em>}
                    </div>
                  ))}
                </div>
                {unit.connect.dialogue.some((line) => line.answer) && (
                  <button className="text-link dialogue-reveal" onClick={() => setAnswersShown((current) => !current)} aria-expanded={answersShown}>
                    {answersShown ? 'Ocultar respuestas' : 'Completa los huecos y luego comprueba: ver respuestas'}
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'prove' && (
          <div className="unit-sheet__block">
            <div className="eyebrow">Paso 5 · Prove · Demuestra</div>
            <h3 className="unit-sheet__h3">{unit.challenge.title}</h3>
            <p className="unit-sheet__intro">{unit.challenge.prompt}</p>
            <div className="eyebrow unit-sheet__sub">Evidencia de la Unidad {unit.week} · la marcarás en el Voice Lab antes de guardar tu entrega</div>
            <ul className="evidence-list">
              {unit.challenge.steps.map((step) => (
                <li key={step}><Check size={13} aria-hidden="true" /> {step}</li>
              ))}
            </ul>
            <p className="unit-sheet__ritual">Las grabaciones son evidencia, no juicio. Busca un lugar tranquilo, respira una vez y presiona grabar.</p>
          </div>
        )}
        </div>

        <div className="unit-sheet__actions">
          <Button variant="primary" size="lg" icon={<Play size={17} />} onClick={() => onStart(unit)} disabled={!unlocked}>
            {stars > 0 ? 'Repetir misión Build' : 'Empezar misión Build'}
          </Button>
          <Button variant={proved ? 'soft' : 'lime'} size="lg" icon={<Mic size={17} />} onClick={() => onVoiceLab(unit)} disabled={!unlocked}>
            {proved ? 'Ver mi Voice Lab' : 'Grabar reto Voice Lab'}
          </Button>
          {unit.phoneme.startsWith('/') && (
            <Button variant="ghost" size="lg" icon={<Headphones size={17} />} onClick={() => onPractice(unit.phoneme, unit.guideWord)}>
              Practicar {unit.phoneme}
            </Button>
          )}
          {!unit.phoneme.startsWith('/') && (
            <Button variant="ghost" size="lg" icon={<Headphones size={17} />} onClick={() => onOpenLab(unit)}>
              Laboratorio de voz
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
