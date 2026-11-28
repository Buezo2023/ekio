import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info, Sparkles, X } from 'lucide-react';
import type { Exercise, ExerciseResult, GameId, Screen, SessionConfig, SessionSummary } from './types';
import { AppProvider, useApp } from './context/AppContext';
import { buildSession, commitSession, isUnitUnlocked, nextUnit, syncBadges } from './lib/engine';
import { Sidebar, MobileTop, MobileNav } from './components/shell';
import { SettingsModal } from './components/Settings';
import { HomeScreen } from './screens/Home';
import { MapScreen } from './screens/Map';
import { LessonScreen } from './screens/Lesson';
import { ResultsScreen } from './screens/Results';
import { PracticeScreen } from './screens/Practice';
import { FlashcardsScreen } from './screens/Flashcards';
import { ProgressScreen } from './screens/Progress';
import { LabScreen } from './screens/Lab';
import { VoiceLabScreen } from './screens/VoiceLab';
import { DiagnosticScreen } from './screens/Diagnostic';
import { PosterScreen } from './screens/Poster';
import { GameScreen } from './screens/Games';
import { OnboardingScreen } from './screens/Onboarding';
import { AdminScreen } from './screens/Admin';
import { BOOK } from './data/book';
import { UNIT_BY_ID } from './data/curriculum';
import { isAdmin } from './lib/admin';

interface ActiveSession {
  config: SessionConfig;
  exercises: Exercise[];
  origin: Screen;
}

interface LabSeed {
  text?: string;
  sound?: string;
}

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Screens that need in-memory data (a session or a summary) and can't be restored from history. */
const TRANSIENT: Screen[] = ['onboarding', 'lesson', 'results'];

function Toasts() {
  const { toasts, dismissToast } = useApp();
  // The live region stays mounted so screen readers announce the first toast too.
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast--${toast.tone}`}>
          <span className="toast__icon" aria-hidden="true">
            {toast.tone === 'success' ? <CheckCircle2 size={16} /> : toast.tone === 'achievement' ? <Sparkles size={16} /> : <Info size={16} />}
          </span>
          <span>{toast.message}</span>
          <button onClick={() => dismissToast(toast.id)} aria-label="Cerrar aviso"><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}

function WcaApp() {
  const { state, setState, toast } = useApp();
  const [screen, setScreen] = useState<Screen>(state.profile.onboarded ? 'home' : 'onboarding');
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [labSeed, setLabSeed] = useState<LabSeed>({});
  const [voiceLabUnit, setVoiceLabUnit] = useState<string>('u01');
  const [gameId, setGameId] = useState<GameId>('sopa');

  // A reset (here or in another tab) or a finished onboarding moves the screen
  // during render, so the wrong screen never paints.
  if (!state.profile.onboarded && screen !== 'onboarding') setScreen('onboarding');
  else if (state.profile.onboarded && screen === 'onboarding') setScreen('home');
  // The panel is for administrators only (also after leaving admin mode in another tab).
  else if (screen === 'admin' && !isAdmin(state)) setScreen('home');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [screen]);

  useEffect(() => {
    document.title =
      screen === 'lesson'
        ? `Build · ${BOOK.program}`
        : screen === 'results'
          ? `Resultados · ${BOOK.program}`
          : screen === 'voicelab'
            ? `Voice Lab · ${BOOK.program}`
            : screen === 'admin'
              ? `Administración · ${BOOK.program}`
              : `${BOOK.program} · Entrena tu voz en inglés`;
  }, [screen]);

  // Browser / Android back button: move between the app's screens instead of
  // leaving the app (there is no router, so each screen change adds an entry).
  const screenRef = useRef(screen);
  const sessionRef = useRef(session);
  const fromHistory = useRef(false);
  const firstScreen = useRef(true);
  useEffect(() => {
    screenRef.current = screen;
    sessionRef.current = session;
  });
  useEffect(() => {
    if (firstScreen.current) {
      firstScreen.current = false;
      window.history.replaceState({ screen }, '');
      return;
    }
    if (fromHistory.current) {
      fromHistory.current = false;
      return;
    }
    window.history.pushState({ screen }, '');
  }, [screen]);
  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const current = screenRef.current;
      if (current === 'onboarding') return;
      if (current === 'lesson' && sessionRef.current) {
        if (!window.confirm('¿Salir de la sesión? Se perderán las respuestas de esta sesión.')) {
          window.history.pushState({ screen: current }, '');
          return;
        }
        setSession(null);
      }
      const requested = (event.state as { screen?: Screen } | null)?.screen ?? 'home';
      const target = TRANSIENT.includes(requested) ? 'home' : requested;
      if (target !== current) {
        fromHistory.current = true;
        setScreen(target);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const startSession = useCallback(
    (config: SessionConfig, origin: Screen = 'home') => {
      const exercises = buildSession(config, state);
      if (!exercises.length) {
        toast('No pudimos preparar esta sesión. Prueba con otra unidad.', 'info');
        return;
      }
      setSummary(null);
      setSession({ config, exercises, origin });
      setScreen('lesson');
    },
    [state, toast],
  );

  const completeSession = useCallback(
    (results: ExerciseResult[], durationMs: number) => {
      if (!session) return;
      const { next, summary: nextSummary } = commitSession(state, session.config, session.exercises, results, durationMs);
      const synced = syncBadges(next);
      setState(synced);
      setSummary(nextSummary);
      setSession(null);
      setScreen('results');
      const unitId = session.config.unitId;
      const badgeNow = unitId && synced.units[unitId]?.badgeAt && !state.units[unitId]?.badgeAt;
      if (nextSummary.boss) {
        toast(
          nextSummary.boss.passed
            ? `Examen del bloque aprobado con ${nextSummary.boss.accuracy}%. +60 XP y 25 gemas.`
            : 'Examen no aprobado. Repasa el bloque y vuelve a intentarlo.',
          nextSummary.boss.passed ? 'achievement' : 'info',
        );
      } else if (badgeNow && unitId) {
        toast(`Insignia desbloqueada: ${UNIT_BY_ID[unitId].badge}. Revisa tu progreso.`, 'achievement');
      } else if (nextSummary.newAchievements.length) {
        toast('Nuevo logro desbloqueado. Revisa tus insignias.', 'achievement');
      } else if (nextSummary.levelAfter > nextSummary.levelBefore) {
        toast(`Subiste al nivel ${nextSummary.levelAfter}. Sigue así.`, 'success');
      } else if (nextSummary.stars === 3) {
        toast('Misión perfecta. Sonido limpio.', 'success');
      }
    },
    [session, state, setState, toast],
  );

  const startUnitLesson = (unitId: string, origin: Screen) => {
    const unit = UNIT_BY_ID[unitId] ?? nextUnit(state);
    if (!isUnitUnlocked(unit.id, state)) {
      toast(`La Unidad ${unit.week} todavía está bloqueada. Completa primero las unidades anteriores.`, 'info');
      return;
    }
    startSession({ mode: 'lesson', unitId: unit.id, title: unit.title, subtitle: `Unidad ${unit.week} · Build`, count: unit.drills.length }, origin);
  };

  const openLab = (text?: string, sound?: string) => {
    setLabSeed({ text, sound });
    setScreen('lab');
  };

  const openVoiceLab = (unitId: string) => {
    if (!UNIT_BY_ID[unitId]) return;
    setVoiceLabUnit(unitId);
    setScreen('voicelab');
  };

  const openGame = (id: GameId) => {
    setGameId(id);
    setScreen('game');
  };

  const handleNavigate = (nextScreen: Screen) => {
    if (nextScreen === 'lab' && !labSeed.text && !labSeed.sound) {
      const unit = nextUnit(state);
      setLabSeed({ sound: unit.phoneme.startsWith('/') ? unit.phoneme : unit.hear.cards.find((item) => item.ipa.startsWith('/'))?.ipa, text: unit.hear.cards[0]?.example });
    }
    setScreen(nextScreen);
  };

  if (screen === 'onboarding') {
    return (
      <>
        <OnboardingScreen onFinish={(admin) => setScreen(admin ? 'admin' : 'home')} />
        <Toasts />
      </>
    );
  }

  if (screen === 'lesson' && session) {
    return (
      <>
        <LessonScreen
          config={session.config}
          exercises={session.exercises}
          onComplete={completeSession}
          onExit={() => {
            const origin = session.origin;
            setSession(null);
            setScreen(TRANSIENT.includes(origin) ? 'home' : origin);
          }}
        />
        <Toasts />
      </>
    );
  }

  if (screen === 'results' && summary) {
    const resultUnitId = summary.config.mode !== 'boss' && summary.config.unitId && UNIT_BY_ID[summary.config.unitId] ? summary.config.unitId : null;
    return (
      <>
        <ResultsScreen
          summary={summary}
          onRepeat={() => startSession(summary.config, 'home')}
          onContinue={() => {
            const next = nextUnit(state);
            startUnitLesson(next.id, 'home');
          }}
          onVoiceLab={resultUnitId ? () => openVoiceLab(resultUnitId) : undefined}
          onHome={() => {
            setSummary(null);
            setScreen('home');
          }}
        />
        <Toasts />
      </>
    );
  }

  const main = screen === 'lesson' || screen === 'results' ? 'home' : screen;

  return (
    <div className="app-shell">
      <Sidebar screen={main} onNavigate={handleNavigate} onSettings={() => setSettingsOpen(true)} />
      <div className="app-main">
        <MobileTop onSettings={() => setSettingsOpen(true)} />
        {main === 'home' && (
          <HomeScreen
            onStart={(config) => startSession(config, 'home')}
            onNavigate={(next) => {
              if (next === 'lab') {
                const unit = nextUnit(state);
                openLab(unit.hear.cards[0]?.example, unit.phoneme.startsWith('/') ? unit.phoneme : unit.hear.cards.find((item) => item.ipa.startsWith('/'))?.ipa);
                return;
              }
              setScreen(next);
            }}
            onVoiceLab={openVoiceLab}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
        {main === 'map' && (
          <MapScreen onStart={(config) => startSession(config, 'map')} onOpenLab={openLab} onVoiceLab={openVoiceLab} onGame={openGame} onPoster={() => setScreen('poster')} />
        )}
        {main === 'practice' && <PracticeScreen onStart={(config) => startSession(config, 'practice')} onOpenLab={openLab} onNavigate={(next) => setScreen(next)} />}
        {main === 'flashcards' && <FlashcardsScreen onExit={() => setScreen('practice')} />}
        {main === 'progress' && (
          <ProgressScreen
            onStart={(config) => startSession(config, 'progress')}
            onNavigate={(next) => setScreen(next)}
            onVoiceLab={openVoiceLab}
            onDiagnostic={() => setScreen('diagnostic')}
          />
        )}
        {main === 'lab' && <LabScreen initialText={labSeed.text} initialSound={labSeed.sound} onBack={() => setScreen('map')} />}
        {main === 'voicelab' && (
          <VoiceLabScreen
            unitId={voiceLabUnit}
            onBack={() => setScreen('map')}
            onStartLesson={() => startUnitLesson(voiceLabUnit, 'map')}
            onDiagnostic={() => setScreen('diagnostic')}
          />
        )}
        {main === 'diagnostic' && <DiagnosticScreen onBack={() => setScreen('progress')} onDone={() => setScreen('progress')} />}
        {main === 'poster' && (
          <PosterScreen
            onBack={() => setScreen('map')}
            onPractice={(sound, guideWord) => startSession({ mode: 'practice', sound, title: `Gimnasio ${sound}`, subtitle: `${guideWord} · práctica enfocada`, count: 7 }, 'poster')}
          />
        )}
        {main === 'game' && <GameScreen gameId={gameId} onBack={() => setScreen('map')} onVoiceLab={() => openVoiceLab('u12')} />}
        {main === 'admin' && <AdminScreen />}
        <MobileNav screen={main} onNavigate={handleNavigate} />
      </div>
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onOpenAdmin={() => {
          setSettingsOpen(false);
          setScreen('admin');
        }}
      />
      <Toasts />
    </div>
  );
}

function App() {
  return (
    <AppProvider>
      <WcaApp />
    </AppProvider>
  );
}

export default App;
