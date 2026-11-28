import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { ArrowLeft, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { POSTER_COLORS, POSTER_SOUNDS, SOUND_META, UNIT_BY_ID } from '../data/curriculum';
import { masteryColor } from '../lib/progress';
import { Badge } from '../components/ui';
import { PageHeader } from '../components/shell';

const CONSONANT_GROUPS = ['Oclusivas', 'Fricativas', 'Postalveolares y africadas', 'Nasales y aproximantes'];
const VOWEL_GROUPS = ['Vocales cortas', 'Vocales largas', 'Diptongos', 'Con R'];

const GROUP_HINT: Record<string, string> = {
  Oclusivas: 'El aire se corta',
  Fricativas: 'El aire pasa estrecho',
  'Postalveolares y africadas': 'Cierre, fricción y voz',
  'Nasales y aproximantes': 'El aire sale por la nariz o se desliza',
  'Vocales cortas': 'Breves y relajadas',
  'Vocales largas': 'Sostén el sonido',
  Diptongos: 'La vocal se mueve',
  'Con R': 'La vocal se colorea',
};

const consonantCount = POSTER_SOUNDS.filter((meta) => CONSONANT_GROUPS.includes(meta.group)).length;
const vowelCount = POSTER_SOUNDS.filter((meta) => VOWEL_GROUPS.includes(meta.group)).length;

/** Póster central · los 44 sonidos (p.110–111). Each card plays its audio. */
export function PosterScreen({ onBack, onPractice }: { onBack: () => void; onPractice: (sound: string, guideWord: string) => void }) {
  const { state, speak } = useApp();
  const byGroup = useMemo(() => {
    const map: Record<string, typeof POSTER_SOUNDS> = {};
    for (const meta of POSTER_SOUNDS) {
      (map[meta.group] ??= []).push(meta);
    }
    return map;
  }, []);

  const renderGroup = (group: string) => {
    const sounds = byGroup[group] ?? [];
    return (
      <section key={group} className="poster-group" style={{ '--group-color': POSTER_COLORS[group] } as CSSProperties}>
        <header className="poster-group__head">
          <h3>{group}</h3>
          <span>{GROUP_HINT[group]}</span>
        </header>
        <div className="poster-grid">
          {sounds.map((meta) => {
            const unit = UNIT_BY_ID[meta.unitId];
            const score = state.mastery[meta.sound]?.score ?? 18;
            const variants = SOUND_META.filter((item) => item.variantOf === meta.sound);
            return (
              <article
                key={meta.sound}
                className="poster-card"
                style={{ '--card-color': meta.color, '--mastery': masteryColor(score) } as CSSProperties}
              >
                <button
                  className="poster-card__play"
                  onClick={() => speak(meta.guideWord)}
                  aria-label={`Escuchar ${meta.guideWord}, sonido ${meta.sound}. Unidad ${unit.week}: ${unit.title}`}
                />
                <span className="poster-card__ipa ipa">
                  {meta.sound}
                  {variants.map((variant) => ` · ${variant.sound}`)}
                </span>
                <span className="poster-card__word" lang="en">{meta.guideWord}</span>
                {state.settings.translations && <span className="poster-card__es">{meta.es}</span>}
                {variants.map((variant) => (
                  <button key={variant.sound} className="poster-card__variant" onClick={() => speak(variant.guideWord)} aria-label={`Escuchar ${variant.guideWord}, sonido ${variant.sound}`}>
                    <span className="ipa">{variant.sound}</span> <span lang="en">{variant.guideWord}</span> <span className="poster-card__variant-note">sin acento</span>
                  </button>
                ))}
                <span className="poster-card__unit" aria-hidden="true">U{String(unit.week).padStart(2, '0')}</span>
                <span className="poster-card__mastery" aria-hidden="true" />
                <Volume2 size={13} className="poster-card__icon" aria-hidden="true" />
                <button className="poster-card__practice" onClick={() => onPractice(meta.sound, meta.guideWord)} aria-label={`Practicar ${meta.sound}`}>
                  Practicar
                </button>
              </article>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="page page--poster">
      <button className="text-link voicelab-back" onClick={onBack}><ArrowLeft size={14} aria-hidden="true" /> Volver a la ruta</button>
      <PageHeader
        eyebrow="Póster central · p. 110–111"
        title={<>Los <em>{POSTER_SOUNDS.length} sonidos</em> del inglés.</>}
        description="El modelo es el inglés general americano. El color de cada ficha indica la familia del sonido. Toca una ficha para escucharla y usa «Practicar» para entrenarla. El español tiene cinco vocales; el inglés, muchas más: ahí está la diferencia."
        action={
          <div className="poster-legend">
            <Badge tone="lime">{consonantCount} consonantes</Badge>
            <Badge tone="teal">{vowelCount} vocales</Badge>
          </div>
        }
      />

      <div className="poster-sheet">
        <div className="poster-sheet__label">Pliego 1 de 2 · Los {consonantCount} sonidos consonánticos</div>
        {CONSONANT_GROUPS.map(renderGroup)}
        <p className="poster-tip">
          Los que más cuestan a los hispanohablantes: /v/ (no es /b/), /θ/ y /ð/ (la lengua asoma entre los dientes), /z/ (con voz), /ʃ/ y /ʒ/,
          y la R inglesa /r/, que no vibra.
        </p>
      </div>

      <div className="poster-sheet">
        <div className="poster-sheet__label">Pliego 2 de 2 · Las {vowelCount} vocales: cortas, largas, diptongos y con R</div>
        {VOWEL_GROUPS.map(renderGroup)}
        <p className="poster-tip">Este pliego central se desprende del libro y se cuelga junto a tu estación de trabajo. En la edición digital, cada ficha reproduce su audio al tocarla.</p>
      </div>
    </div>
  );
}
