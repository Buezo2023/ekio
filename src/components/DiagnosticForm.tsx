import { useState } from 'react';
import { ArrowRight, Volume2 } from 'lucide-react';
import type { VoiceLabEntry } from '../types';
import { useApp } from '../context/AppContext';
import { DIAGNOSTIC, DIAGNOSTIC_SENTENCES } from '../data/book';
import { commitVoiceLab } from '../lib/engine';
import { saveRecording } from '../lib/vault';
import { uid } from '../lib/utils';
import { Button, Card } from './ui';
import { VoiceRecorder } from './VoiceRecorder';

type Take = { blob: Blob; duration: number; url: string };

/**
 * Diagnóstico inicial de voz (p.12): word tables, contrasts, sentence reading,
 * one recording and a 1–5 self-assessment. Used by the onboarding and by the
 * standalone diagnostic screen (Progreso → Ruta de certificación).
 */
export function DiagnosticForm({
  readingName,
  onSaved,
  secondary,
  headingLevel = 1,
}: {
  readingName: string;
  onSaved: (audioSaved: boolean) => void;
  secondary?: { label: string; onClick: () => void };
  headingLevel?: 1 | 2;
}) {
  const { setState, speak, toast } = useApp();
  const [recording, setRecording] = useState<Take | null>(null);
  const [selfAssessment, setSelfAssessment] = useState<number[]>(() => DIAGNOSTIC.selfAssessment.skills.map(() => 0));
  const [saving, setSaving] = useState(false);
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const sentences = DIAGNOSTIC.reading.sentences.map((sentence) => sentence.replace('________', readingName));

  const speakList = (items: string[], index = 0) => {
    const item = items[index];
    if (!item) return;
    speak(item, { onEnd: () => (index + 1 < items.length ? window.setTimeout(() => speakList(items, index + 1), 140) : undefined) });
  };

  const save = async () => {
    if (!recording || saving) return;
    setSaving(true);
    let audioSaved = true;
    const entry: VoiceLabEntry = {
      id: uid('vl'),
      kind: 'diagnostic',
      title: DIAGNOSTIC.title,
      createdAt: Date.now(),
      duration: recording.duration,
      evidence: [],
      selfAssessment,
    };
    try {
      await saveRecording(entry.id, recording.blob);
    } catch {
      audioSaved = false;
      toast('No pudimos guardar el audio en este navegador; tu autoevaluación queda registrada, pero no cuenta como evidencia.', 'info');
    }
    setState((current) => commitVoiceLab(current, { ...entry, audioSaved }, { evidenceSaved: audioSaved }).next);
    setSaving(false);
    onSaved(audioSaved);
  };

  return (
    <>
      <div className="diagnostic-copy">
        <div className="eyebrow">{DIAGNOSTIC.kicker} · p. 12</div>
        <Heading>{DIAGNOSTIC.title}</Heading>
        <p>{DIAGNOSTIC.instructions}</p>
        <div className="diagnostic-tables">
          {DIAGNOSTIC.wordTable.map((row) => (
            <div key={row.area} className="diagnostic-row">
              <div className="diagnostic-row__head">
                <strong>{row.area}</strong>
                <button className="text-link" onClick={() => speakList(row.words)}>
                  <Volume2 size={13} /> Escuchar todo
                </button>
              </div>
              <div className="diagnostic-words" lang="en">
                {row.words.map((word) => (
                  <button key={word} className="diagnostic-word" onClick={() => speak(word)} aria-label={`Escuchar ${word}`}>
                    {word}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="diagnostic-row">
            <div className="diagnostic-row__head">
              <strong>Contrastes</strong>
              <button className="text-link" onClick={() => speakList(DIAGNOSTIC.pairs.flat())}>
                <Volume2 size={13} /> Escuchar todo
              </button>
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
          </div>
          <div className="diagnostic-row">
            <div className="diagnostic-row__head">
              <strong>{DIAGNOSTIC.reading.heading}</strong>
              {/* The model uses the pre-rendered reading (with the sample name "Ana"). */}
              <button className="text-link" onClick={() => speakList(DIAGNOSTIC_SENTENCES)}>
                <Volume2 size={13} /> Escuchar modelo
              </button>
            </div>
            <p className="diagnostic-reading" lang="en">{sentences.join(' ')}</p>
          </div>
        </div>
      </div>

      <Card className="diagnostic-card">
        <div className="eyebrow">Tu línea base</div>
        <h2>Graba las palabras, los contrastes y la lectura.</h2>
        <VoiceRecorder maxSeconds={180} onChange={setRecording} hint="Lee las tres tablas y la lectura de oraciones. Sin prisa: es tu punto de partida." />

        <div className="self-assessment">
          <div className="eyebrow" id="diagnostic-self-heading">{DIAGNOSTIC.selfAssessment.heading}</div>
          {DIAGNOSTIC.selfAssessment.skills.map((skill, index) => (
            <div key={skill} className="self-assessment__row">
              <span id={`diagnostic-skill-${index}`}>{skill}</span>
              <div className="self-assessment__scale" role="radiogroup" aria-labelledby={`diagnostic-skill-${index}`}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    role="radio"
                    aria-checked={selfAssessment[index] === value}
                    aria-label={`${value} de 5`}
                    className={selfAssessment[index] === value ? 'is-active' : ''}
                    onClick={() => setSelfAssessment((current) => current.map((item, i) => (i === index ? value : item)))}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="placement-intro__actions">
          {secondary && (
            <button className="text-link" onClick={secondary.onClick}>
              {secondary.label}
            </button>
          )}
          <Button variant="lime" size="lg" iconRight={<ArrowRight size={17} />} disabled={!recording || saving} onClick={save}>
            {saving ? 'Guardando…' : 'Guardar mi diagnóstico'}
          </Button>
        </div>
      </Card>
    </>
  );
}
