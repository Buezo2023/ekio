import { ArrowLeft, Info } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Card } from '../components/ui';
import { DiagnosticForm } from '../components/DiagnosticForm';

const formatDate = (timestamp: number) => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' }).format(timestamp);

/** Diagnóstico inicial outside the onboarding: for learners who chose "Grabar más tarde". */
export function DiagnosticScreen({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const { state, toast } = useApp();
  const previous = state.voiceLab.find((entry) => entry.kind === 'diagnostic' && entry.audioSaved !== false);

  return (
    <div className="page page--diagnostic">
      <button className="text-link voicelab-back" onClick={onBack}>
        <ArrowLeft size={14} /> Volver a tu progreso
      </button>
      {previous && (
        <Card className="diagnostic-previous">
          <Info size={18} aria-hidden="true" />
          <p>
            Ya guardaste un diagnóstico el {formatDate(previous.createdAt)}. Si grabas otro, ese primero sigue siendo tu línea base
            para comparar en la Semana 6 y en la Semana 12.
          </p>
        </Card>
      )}
      <div className="diagnostic-layout">
        <DiagnosticForm
          readingName={state.profile.name.trim() || 'Ana'}
          onSaved={(audioSaved) => {
            if (audioSaved) toast('Diagnóstico guardado. Lo compararás en la Semana 6 y en la Semana 12.', 'success');
            onDone();
          }}
          secondary={{ label: 'Ahora no', onClick: onBack }}
        />
      </div>
    </div>
  );
}
