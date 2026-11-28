import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Copy, Download, RotateCcw, Undo2 } from 'lucide-react';
import { clearState, rawStoredData, readRestorePoints, replaceStoredState } from '../lib/storage';
import { errorReport, readErrors, recordError } from '../lib/errors';
import { saveFile } from '../lib/download';
import { Button } from './ui';

const download = (name: string, contents: string) => saveFile(new Blob([contents], { type: 'application/json' }), name);

const formatDate = (timestamp: number) =>
  new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(timestamp);

/** Shown instead of a blank page when rendering fails. Works without the app context. */
function RecoveryScreen({ error }: { error: Error }) {
  const [points] = useState(readRestorePoints);
  const [shownAt] = useState(() => Date.now());
  const [confirmReset, setConfirmReset] = useState(false);
  const [copied, setCopied] = useState(false);

  const restore = (state: Parameters<typeof replaceStoredState>[0]) => {
    replaceStoredState(state);
    window.location.reload();
  };

  const saveData = () =>
    download(
      `wca-phonics-datos-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify({ app: 'ekio', savedAt: Date.now(), stored: rawStoredData(), errors: readErrors() }, null, 2),
    );

  const copyDetails = async () => {
    try {
      await navigator.clipboard.writeText(errorReport(error));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="recovery">
      <div className="recovery__card" role="alert">
        <div className="eyebrow"><AlertTriangle size={14} aria-hidden="true" /> ekio</div>
        <h1>Algo salió mal al abrir la app.</h1>
        <p>
          Tu progreso sigue guardado en este navegador. Prueba primero a recargar. Si el problema sigue, restaura una copia anterior o
          descarga tus datos antes de empezar de nuevo.
        </p>
        <div className="recovery__actions">
          <Button variant="primary" icon={<RotateCcw size={16} />} onClick={() => window.location.reload()}>
            Recargar la app
          </Button>
          {points.map((point) => (
            <Button key={point.key} variant="soft" icon={<Undo2 size={16} />} onClick={() => restore(point.state)}>
              Restaurar: {point.label} · {point.state.xp} XP{point.state.lastStudyDay ? ` · ${point.state.lastStudyDay}` : ''}
            </Button>
          ))}
          <Button variant="ghost" icon={<Download size={16} />} onClick={saveData}>
            Descargar mis datos
          </Button>
          {confirmReset ? (
            <Button
              variant="coral"
              onClick={() => {
                clearState();
                window.location.reload();
              }}
            >
              Sí, empezar de nuevo (las grabaciones se conservan)
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => setConfirmReset(true)}>
              Empezar de nuevo en este navegador
            </Button>
          )}
        </div>
        <details className="recovery__details">
          <summary>Detalles para soporte · {formatDate(shownAt)}</summary>
          <pre>{error.message}</pre>
          <Button variant="ghost" size="sm" icon={<Copy size={14} />} onClick={copyDetails}>
            {copied ? 'Copiado' : 'Copiar detalles'}
          </Button>
        </details>
      </div>
    </main>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    recordError(error, `render${info.componentStack ? `:${info.componentStack.split('\n').find((line) => line.trim())?.trim() ?? ''}` : ''}`);
  }

  render() {
    return this.state.error ? <RecoveryScreen error={this.state.error} /> : this.props.children;
  }
}
