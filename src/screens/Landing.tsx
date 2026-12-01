import { useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Play, Square } from 'lucide-react';
import { BrandImagotipo } from '../components/brand';
import { useSpeech } from '../lib/speech';
import type { Accent } from '../types';
import '../styles/landing.css';

const EXAMPLES = [
  { word: 'ship', ipa: '/ʃɪp/', meaning: 'barco', waveform: 'M0 32h24l6-3 5 11 5-22 5 30 5-36 6 43 5-45 5 38 5-27 5 15 6-8 5 4 6-1 6 2 6-8 5 13 6-19 5 22 6-15 6 6h33' },
  { word: 'sheep', ipa: '/ʃiːp/', meaning: 'oveja', waveform: 'M0 32h17l5-2 5 8 5-15 5 24 5-34 5 43 5-49 5 47 5-43 5 40 5-34 5 28 5-23 5 19 6-14 5 11 5-9 6 8 5-5 6 3 6-1h35' },
] as const;

export function Landing({ onAccess, onAdmin, onPrivacy }: {
  onAccess: () => void;
  onAdmin: () => void;
  onPrivacy: () => void;
}) {
  const [accent, setAccent] = useState<Accent>('en-US');
  const [activeWord, setActiveWord] = useState<string | null>(null);
  const { speak, cancel } = useSpeech(accent, 1);

  const stopSample = () => {
    cancel();
    setActiveWord(null);
  };

  const playSample = (word: string) => {
    if (activeWord === word) {
      stopSample();
      return;
    }
    setActiveWord(word);
    speak(word, { onEnd: () => setActiveWord(null) });
  };

  return (
    <div className="ekio-landing">
      <header className="ekio-landing__header ekio-landing__wrap">
        <div className="ekio-landing__brand">
          <BrandImagotipo className="ekio-landing__logo" />
          <span lang="en">by World Connect Academy</span>
        </div>
        <nav aria-label="Navegación principal">
          <a className="ekio-landing__nav-course" href="#recorrido">El recorrido</a>
          <button className="ekio-landing__button ekio-landing__button--outline" type="button" onClick={onAccess}>
            Entrar <ArrowUpRight size={16} aria-hidden="true" />
          </button>
        </nav>
      </header>

      <main>
        <section className="ekio-landing__hero ekio-landing__wrap" aria-labelledby="ekio-hero-title">
          <div>
            <p className="ekio-landing__label ekio-landing__kicker"><span /> Phonics WCA <span aria-hidden="true">/</span> Pre-A1</p>
            <h1 id="ekio-hero-title">El inglés empieza <em>por el oído.</em></h1>
            <p className="ekio-landing__lede">Entrena tu pronunciación desde cero. Aprende a distinguir los sonidos del inglés, practica a tu ritmo y escucha cómo cambia tu propia voz.</p>
            <div className="ekio-landing__actions">
              <button className="ekio-landing__button ekio-landing__button--primary" type="button" onClick={onAccess}>
                Activar mi acceso <ArrowRight size={19} aria-hidden="true" />
              </button>
              <a href="#muestra">Escuchar una muestra <ArrowDown size={16} aria-hidden="true" /></a>
            </div>
          </div>

          <section id="muestra" className="ekio-landing__studio" aria-labelledby="ekio-sample-title">
            <div className="ekio-landing__studio-top ekio-landing__label"><span><i /> Muestra de audio</span><span>01 / Vocales</span></div>
            <h2 id="ekio-sample-title">Una vocal.<br />Dos palabras.</h2>
            <p>Escúchalas y nota cómo cambia el sonido <span lang="en">«i»</span>.</p>
            <div className="ekio-landing__tracks">
              {EXAMPLES.map(({ word, ipa, meaning, waveform }) => (
                <button key={word} type="button" className="ekio-landing__track" aria-label={`${activeWord === word ? 'Detener' : 'Escuchar'} ${word}, ${meaning}`} onClick={() => playSample(word)}>
                  <span className="ekio-landing__play">{activeWord === word ? <Square size={15} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}</span>
                  <span><strong lang="en">{word}</strong><small>{meaning}</small></span>
                  <svg viewBox="0 0 160 64" className="ekio-landing__wave" aria-hidden="true"><path d={waveform} /></svg>
                  <span className="ipa">{ipa}</span>
                </button>
              ))}
            </div>
            <div className="ekio-landing__accent" role="group" aria-label="Acento de la muestra">
              <span className="ekio-landing__label">Acento</span>
              {([['en-US', 'EE. UU.'], ['en-GB', 'Reino Unido']] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={accent === value} onClick={() => { stopSample(); setAccent(value); }}>{label}</button>
              ))}
            </div>
          </section>
        </section>

        <section className="ekio-landing__path" id="recorrido" aria-labelledby="ekio-path-title">
          <div className="ekio-landing__wrap">
            <div className="ekio-landing__path-head">
              <p className="ekio-landing__label">El recorrido / 12 unidades</p>
              <h2 id="ekio-path-title">De tu primer sonido a tu proyecto final.</h2>
            </div>
            <ol>
              <li><span className="ekio-landing__label">01—06 / El oído</span><h3>Afina el oído</h3><p>Articulación, vocales y contrastes que cambian lo que dices.</p></li>
              <li><span className="ekio-landing__label">07—09 / La boca</span><h3>Entrena la boca</h3><p>Practica consonantes y sonidos finales con ejemplos breves.</p></li>
              <li><span className="ekio-landing__label">10—12 / La voz</span><h3>Conecta tu voz</h3><p>Trabaja ritmo y entonación; compara tu diagnóstico con tu proyecto final.</p></li>
            </ol>
          </div>
        </section>

        <section className="ekio-landing__access ekio-landing__wrap" aria-labelledby="ekio-access-title">
          <h2 id="ekio-access-title">Tu acceso a ekio</h2>
          <p><strong>¿Ya tienes matrícula de Phonics?</strong> Entra con tu cuenta de WCAHub. <strong>¿Lo adquiriste por separado?</strong> Canjea tu código de acceso en ekio.</p>
          <button className="ekio-landing__button ekio-landing__button--primary" type="button" onClick={onAccess}>
            Entrar a ekio <ArrowRight size={19} aria-hidden="true" />
          </button>
        </section>
      </main>

      <footer className="ekio-landing__footer ekio-landing__wrap">
        <span>ekio · World Connect Academy</span>
        <div>
          <button type="button" onClick={onPrivacy}>Privacidad</button>
          <button type="button" onClick={onAdmin}>Acceso de administrador</button>
        </div>
      </footer>
    </div>
  );
}
