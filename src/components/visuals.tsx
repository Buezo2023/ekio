import { useId } from 'react';
import type { MouthSpec } from '../types';
import { SOUND_META } from '../data/curriculum';

/**
 * Anatomical mouth diagram: half head in profile, drawn like the workbook
 * legend (p. 4) — sand palate, salmon tongue, berry lips, white teeth, teal air,
 * gold contact and voice. The parts move into position when the sound changes
 * and the air stream flows, so learners see the movement, not just the pose.
 */

/** Gold "punto de contacto" position for each contact type. */
const CONTACT_POINT: Record<NonNullable<MouthSpec['contact']>, [number, number]> = {
  bilabial: [231, 120],
  labiodental: [216, 119],
  interdental: [209, 121],
  alveolar: [196, 101],
  palatal: [166, 79],
  velar: [120, 86],
};

export function MouthDiagram({
  mouth,
  size = 220,
  color = '#e36f59',
  className = '',
  showGlide = true,
}: {
  mouth: MouthSpec;
  size?: number;
  color?: string;
  className?: string;
  showGlide?: boolean;
}) {
  const uid = useId().replace(/:/g, '_');
  const markerId = `air_${uid}`;
  const skinId = `skin_${uid}`;
  const tongueId = `tongue_${uid}`;
  const blushId = `blush_${uid}`;
  const shadowId = `shadow_${uid}`;
  const voiced = mouth.voiced ?? !/sin voz|solo aire/i.test(mouth.tip);
  const nasal = mouth.nasal ?? /nariz/i.test(mouth.tip);
  const contact = mouth.contact;
  const contactPoint = contact ? CONTACT_POINT[contact] : null;
  const labels = size >= 150;

  // Tongue anchors from the spec: x 0 = front (teeth) → 1 = back (throat);
  // y 0 = high (palate) → 1 = low (jaw floor).
  const peakX = 150 - mouth.tongueX * 30;
  const peakY = 116 - (1 - mouth.tongueY) * 46;
  const tipX = contact === 'interdental' ? 210 : 202 - mouth.tongueX * 32;
  const tipY = contact === 'interdental' ? 122 : 140 - (1 - mouth.tongueY) * 36;
  const tonguePath = `M 110 172 C 114 150 ${peakX - 26} ${peakY + 6} ${peakX} ${peakY} C ${peakX + 24} ${peakY + 2} ${tipX - 24} ${tipY - 8} ${tipX} ${tipY} C ${tipX - 2} ${tipY + 12} 176 181 150 183 C 130 185 112 184 110 172 Z`;
  const groovePath = `M 116 170 C ${peakX - 8} ${peakY + 15} ${tipX - 16} ${tipY + 9} ${tipX - 4} ${tipY + 4}`;

  // Jaw drop: baseline (0) keeps the lips closed; the drop opens the front.
  const jawDrop = Math.max(0, (mouth.jaw - 0.18) * 26);
  const lipPose =
    mouth.lips === 'spread'
      ? 'scale(1.12 0.82)'
      : mouth.lips === 'round'
        ? 'translate(5px 1px) scale(0.62 1.04)'
        : undefined;

  // Diphthong glide: same mapping applied to the glide target.
  const gX = mouth.glide ? 202 - mouth.glide.x * 32 : 0;
  const gY = mouth.glide ? 140 - (1 - mouth.glide.y) * 36 : 0;
  const glidePath = `M ${tipX} ${tipY} Q ${(tipX + gX) / 2} ${Math.min(tipY, gY) - 16} ${gX} ${gY}`;
  const blocked = contact === 'bilabial' && !nasal;
  // The air leaves just past the tongue blade and funnels out of the lip opening.
  const exitY = 116 + jawDrop * 0.5;
  const airPath = nasal
    ? 'M 120 156 C 110 122 120 98 146 88 C 170 79 198 92 214 99 C 232 105 250 103 260 102'
    : `M ${Math.max(150, tipX - 14)} ${tipY + 4} C ${(tipX + 218) / 2} ${tipY + 6} 216 ${exitY + 3} 232 ${exitY + 1} C 246 ${exitY} 254 ${exitY + 1} 262 ${exitY + 2}`;

  return (
    <svg
      className={`mouth-diagram ${className}`}
      width={size}
      height={Math.round((size * 210) / 264)}
      viewBox="0 0 264 210"
      role="img"
      aria-label={`Posición de la boca: ${mouth.tip}`}
    >
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#12657e" />
        </marker>
        <linearGradient id={skinId} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#f9e8d3" />
          <stop offset="0.55" stopColor="#f5dcc0" />
          <stop offset="1" stopColor="#e9c8a1" />
        </linearGradient>
        <linearGradient id={tongueId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ee8570" />
          <stop offset="1" stopColor="#d95b44" />
        </linearGradient>
        <radialGradient id={blushId}>
          <stop offset="0" stopColor="#e2826a" stopOpacity="0.45" />
          <stop offset="1" stopColor="#e2826a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={shadowId}>
          <stop offset="0" stopColor="#123a46" stopOpacity="0.16" />
          <stop offset="1" stopColor="#123a46" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* head + neck silhouette: forehead, nose, lips, chin */}
      <path
        className="mouth-skin"
        d="M 34 210 C 26 150 28 96 46 62 C 66 22 112 6 152 14 C 190 22 208 38 213 56 C 216 66 222 72 234 84 C 244 92 246 98 234 102 C 230 104 228 106 227 110 C 226 113 226 116 227 118 C 232 122 232 136 230 141 C 238 150 240 160 233 169 C 228 177 216 182 204 186 C 197 190 194 196 195 210 Z"
        style={{ fill: `url(#${skinId})` }}
      />

      {/* the human tells: ear, brow, closed eye, lashes, blush, nostril */}
      <path className="mouth-ear" d="M 90 97 C 72 89 56 97 55 113 C 54 130 65 143 80 141 C 85 140 87 137 85 134 C 75 131 69 123 71 113 C 73 104 80 99 90 97 Z" />
      <path className="mouth-ear-inner" d="M 82 107 C 73 106 68 113 71 121 C 73 126 78 128 82 127" />
      <path className="mouth-brow" d="M 197 67 C 205 62 214 62 221 67" />
      <path className="mouth-eye" d="M 200 80 C 206 84 214 84 220 79" />
      <path className="mouth-lash" d="M 220 79 C 222 78 224 77 226 77" />
      <ellipse className="mouth-blush" cx="218" cy="95" rx="9.5" ry="5.5" transform="rotate(-14 218 95)" style={{ fill: `url(#${blushId})` }} />
      <path className="mouth-nostril" d="M 235 101 C 231 102 228 105 227 108" />

      {/* nasal cavity (above the palate) and mouth cavity */}
      <path
        className="mouth-nasal"
        d="M 210 98 C 194 84 170 70 140 68 C 122 67 112 72 112 80 C 112 85 116 88 124 87 C 152 84 182 92 204 100 Z"
      />
      <path
        className="mouth-cavity"
        d="M 212 102 C 198 90 170 76 138 74 C 124 73 114 80 114 90 C 114 100 110 134 108 164 C 118 178 136 182 154 182 C 178 182 196 170 201 154 L 202 116 C 205 108 208 104 212 102 Z"
      />

      {/* palate: alveolar ridge → hard palate → soft palate → uvula */}
      <path
        className="mouth-palate"
        d="M 196 102 C 170 78 142 68 124 72 C 114 74 110 84 112 94"
      />
      <ellipse className="mouth-uvula" cx="112" cy="100" rx="3.5" ry="6.5" />

      {/* pharynx back wall */}
      <path className="mouth-wall" d="M 108 96 C 106 122 106 148 110 170" />

      {/* soft shadow grounding the tongue on the jaw floor */}
      <ellipse className="mouth-tongue-shadow" cx="152" cy="180" rx="44" ry="8" style={{ fill: `url(#${shadowId})` }} />

      {/* tongue — the shape itself morphs with the sound */}
      <g className="mouth-tongue-group">
        <path className="mouth-tongue" d={tonguePath} style={{ fill: `url(#${tongueId})` }} />
        <path className="mouth-tongue-groove" d={groovePath} />
      </g>

      {/* larynx with vibrating cords (voice) */}
      <ellipse className="mouth-larynx" cx="150" cy="191" rx="8" ry="5.5" />
      {voiced && (
        <g className="mouth-voice">
          <path d="M 134 184 A 15 15 0 0 1 134 202" />
          <path d="M 141 187 A 9.5 9.5 0 0 1 141 199" />
        </g>
      )}

      {/* upper teeth: two visible incisors under a gum line */}
      <g className="mouth-upper">
        <path className="mouth-gum" d="M 198.5 101 Q 207 98.5 214.5 101" />
        <rect className="mouth-teeth" x="199.5" y="101.5" width="6.4" height="13" rx="2.2" />
        <rect className="mouth-teeth" x="206.6" y="101.5" width="6.2" height="12.2" rx="2.2" />
      </g>

      {/* lower teeth + lower lip ride on the jaw */}
      <g className="mouth-jaw" style={{ transform: `translate(0px ${jawDrop}px)` }}>
        <path className="mouth-gum" d="M 198.5 131.5 Q 206 134 212.5 131.5" />
        <rect className="mouth-teeth" x="199" y="118" width="6.4" height="13.2" rx="2.2" />
        <rect className="mouth-teeth" x="206.2" y="118" width="6.2" height="12.6" rx="2.2" />
        <g className="mouth-lip-group" style={{ transform: lipPose, transformOrigin: '208px 118px' }}>
          <path className="mouth-lip mouth-lip--lower" d="M 204 114 C 214 112 228 113 240 120 C 242 122 241 126 237 128 C 228 131 214 130 206 124 C 204 120 204 116 204 114 Z" />
          <ellipse className="mouth-lip-shine" cx="222" cy="121.5" rx="6.5" ry="2" />
        </g>
      </g>
      <g className="mouth-lip-group" style={{ transform: lipPose, transformOrigin: '208px 112px' }}>
        <path className="mouth-lip mouth-lip--upper" d="M 204 103 C 210 99.5 216 97 221 98 C 226 99 234 102 240 106 C 243 108 242 112 238 113 C 228 111 214 112 206 112 C 203 110 202 105 204 103 Z" />
      </g>

      {/* voice: vibrating cords at the larynx */}
      {voiced && (
        <g className="mouth-voice">
          <path d="M 136 186 A 13 13 0 0 0 136 200" />
          <path d="M 142 189 A 8 8 0 0 0 142 197" />
        </g>
      )}

      {/* air stream: through the mouth, or through the nose for m · n · ŋ */}
      {!blocked && (
        <path className="mouth-air mouth-air-flow" d={airPath} markerEnd={`url(#${markerId})`} />
      )}
      {blocked && <rect className="mouth-blocked" x="230" y="111" width="4.5" height="19" rx="2" />}

      {/* gold contact point (workbook legend) with the sound family as halo */}
      {contactPoint && (
        <>
          <circle className="mouth-contact-halo" cx={contactPoint[0]} cy={contactPoint[1]} r="9" style={{ fill: color }} />
          <circle className="mouth-contact" cx={contactPoint[0]} cy={contactPoint[1]} r="4.2" />
        </>
      )}

      {/* diphthong glide: the tongue travels from here to the next sound */}
      {showGlide && mouth.glide && (
        <>
          <path className="mouth-glide" d={glidePath} markerEnd={`url(#${markerId})`} />
          <circle className="mouth-glide-dot" r="4" style={{ offsetPath: `path('${glidePath}')` }} />
        </>
      )}

      {/* labels, like the workbook legend */}
      {labels && (
        <g className="mouth-labels">
          <text className="mouth-label" x="56" y="48">PALADAR</text>
          <path className="mouth-leader" d="M 104 50 L 140 66" />
          <text className="mouth-label" x="256" y="36" textAnchor="end">DIENTES</text>
          <path className="mouth-leader" d="M 248 38 L 216 100" />
          {contactPoint && (
            <>
              <text className="mouth-label" x="256" y="58" textAnchor="end">CONTACTO</text>
              <path className="mouth-leader" d={`M 248 56 L ${contactPoint[0] + 5} ${contactPoint[1] - 7}`} />
            </>
          )}
          {!blocked && (
            <>
              <text className="mouth-label" x="256" y="140" textAnchor="end">AIRE</text>
              <path className="mouth-leader" d="M 250 137 L 246 123" />
            </>
          )}
          <text className="mouth-label" x="256" y="158" textAnchor="end">LABIOS</text>
          <path className="mouth-leader" d="M 250 155 L 238 134" />
          <text className="mouth-label" x="146" y="206" textAnchor="middle">LENGUA</text>
          <path className="mouth-leader" d="M 150 198 L 150 185" />
          {voiced && (
            <>
              <text className="mouth-label" x="56" y="196">VOZ</text>
              <path className="mouth-leader" d="M 82 194 L 134 191" />
            </>
          )}
        </g>
      )}
    </svg>
  );
}

const VOWELS = [
  { sound: '/iː/', x: 186, y: 78 },
  { sound: '/ɪ/', x: 218, y: 138 },
  { sound: '/ɛ/', x: 230, y: 204 },
  { sound: '/æ/', x: 248, y: 278 },
  { sound: '/ɑ/', x: 420, y: 330 },
  { sound: '/ɝ/', x: 358, y: 194 },
  { sound: '/ə/', x: 330, y: 230 },
  { sound: '/ʌ/', x: 338, y: 272 },
  { sound: '/uː/', x: 462, y: 86 },
  { sound: '/ʊ/', x: 442, y: 146 },
  { sound: '/ɔː/', x: 454, y: 222 },
];

/** The chip shows the poster's guide word: it is the word that plays when the chip is chosen. */
const DIPHTHONGS = [
  { sound: '/eɪ/', from: 'e', to: 'ɪ' },
  { sound: '/aɪ/', from: 'a', to: 'ɪ' },
  { sound: '/ɔɪ/', from: 'ɔ', to: 'ɪ' },
  { sound: '/aʊ/', from: 'a', to: 'ʊ' },
  { sound: '/oʊ/', from: 'o', to: 'ʊ' },
].map((diph) => ({ ...diph, word: SOUND_META.find((meta) => meta.sound === diph.sound)?.guideWord ?? '' }));

export function IPAChart({
  selected,
  onSelect,
  compact = false,
}: {
  selected?: string;
  onSelect?: (sound: string) => void;
  compact?: boolean;
}) {
  const meta = SOUND_META.find((item) => item.sound === selected);
  return (
    <div className={`ipa-chart ${compact ? 'ipa-chart--compact' : ''}`}>
      <div className="ipa-chart__canvas">
        <svg viewBox="0 0 600 400" role="group" aria-label="Mapa de vocales del inglés: elige un símbolo para escuchar su palabra guía">
          <polygon className="ipa-chart__frame" points="164,54 476,86 506,356 238,356" />
          <line className="ipa-chart__grid" x1="188" y1="118" x2="490" y2="146" />
          <line className="ipa-chart__grid" x1="205" y1="182" x2="498" y2="204" />
          <line className="ipa-chart__grid" x1="222" y1="246" x2="502" y2="262" />
          <line className="ipa-chart__grid" x1="238" y1="310" x2="506" y2="320" />
          <line className="ipa-chart__grid" x1="320" y1="66" x2="352" y2="356" />
          <text className="ipa-chart__axis" x="164" y="34">FRENTE</text>
          <text className="ipa-chart__axis" x="286" y="34">CENTRO</text>
          <text className="ipa-chart__axis" x="438" y="34">ATRÁS</text>
          <text className="ipa-chart__axis" x="82" y="80">ALTA</text>
          <text className="ipa-chart__axis" x="520" y="350">BAJA</text>
          {VOWELS.map((vowel) => {
            const info = SOUND_META.find((item) => item.sound === vowel.sound);
            const active = selected === vowel.sound;
            return (
              <g
                key={vowel.sound}
                className={`ipa-chart__node ${active ? 'is-active' : ''}`}
                onClick={() => onSelect?.(vowel.sound)}
                role="button"
                tabIndex={0}
                aria-label={`${vowel.sound}, como en ${info?.guideWord ?? ''}`}
                aria-pressed={active}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    // Space would also scroll the page.
                    event.preventDefault();
                    onSelect?.(vowel.sound);
                  }
                }}
              >
                <circle cx={vowel.x} cy={vowel.y} r={active ? 27 : 23} aria-hidden="true" />
                <text x={vowel.x} y={vowel.y + 1} aria-hidden="true">{vowel.sound}</text>
                <text className="ipa-chart__word" x={vowel.x} y={vowel.y + 38} aria-hidden="true">{info?.guideWord ?? ''}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="ipa-chart__diphs">
        <div className="eyebrow">Diptongos · la boca viaja</div>
        <div className="ipa-chart__chips">
          {DIPHTHONGS.map((diph) => (
            <button
              type="button"
              key={diph.sound}
              className={`diph-chip ${selected === diph.sound ? 'is-active' : ''}`}
              onClick={() => onSelect?.(diph.sound)}
              aria-pressed={selected === diph.sound}
              aria-label={`${diph.sound}, de ${diph.from} a ${diph.to}, como en ${diph.word}`}
            >
              <span className="ipa">{diph.sound}</span>
              <span className="diph-chip__path" aria-hidden="true">{diph.from} → {diph.to}</span>
              <span className="diph-chip__word" lang="en">{diph.word}</span>
            </button>
          ))}
        </div>
      </div>
      {meta && (
        <div className="ipa-chart__info">
          <div>
            <span className="eyebrow">Sonido seleccionado</span>
            <div className="ipa-chart__info-sound">
              <span className="ipa">{meta.sound}</span>
              <strong>{meta.guideWord}</strong>
            </div>
          </div>
          <p>{meta.mouth.tip}</p>
        </div>
      )}
    </div>
  );
}
