import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import type { AppState, Settings, UserProfile } from '../types';
import { createInitialState } from '../lib/progress';
import { STORAGE_KEY, loadState, parseStoredState, saveState } from '../lib/storage';
import { dayKeyFromOffset, daysBetween, localDayKey } from '../lib/utils';
import { useSpeech, type AudioSource, type SpeakOptions } from '../lib/speech';
import { hasRecordingFor } from '../lib/audio-files';
import { playCue } from '../lib/audio';
import { clearVault } from '../lib/vault';
import { syncEkioState } from '../lib/wcahub';

export type ToastTone = 'success' | 'info' | 'achievement';

export interface Toast {
  id: string;
  message: string;
  tone: ToastTone;
}

interface AppContextValue {
  state: AppState;
  setState: Dispatch<SetStateAction<AppState>>;
  update: (updater: (state: AppState) => AppState) => void;
  speak: (text: string, options?: SpeakOptions) => void;
  stopSpeech: () => void;
  speaking: boolean;
  speechSupported: boolean;
  /** Whether the last thing that played came from a human recording or from the Web Speech fallback. */
  audioSource: AudioSource;
  /** True when the app has a pre-rendered human recording for this exact text. */
  hasRecording: (text: string) => boolean;
  cue: (kind: 'correct' | 'wrong' | 'complete' | 'click' | 'record') => void;
  toasts: Toast[];
  toast: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
  claimQuest: (id: string) => void;
  saveSettings: (patch: Partial<Settings>) => void;
  saveProfile: (patch: Partial<UserProfile>) => void;
  markChallenge: (id: string) => void;
  resetAll: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

/** Minimum interval between localStorage writes (ms). */
const SAVE_THROTTLE_MS = 1500;

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadState() ?? createInitialState());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<number[]>([]);
  const { speak, cancel, speaking, supported, source } = useSpeech(state.profile.accent, state.settings.speed);

  const hasRecording = useCallback((text: string) => hasRecordingFor(text), []);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((current) => [...current.slice(-2), { id, message, tone }]);
      const timer = window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, 3800);
      timers.current.push(timer);
    },
    [],
  );

  // Throttled persistence: coalesce rapid state changes into one write, keep
  // the last pending value so nothing is lost, and warn once if quota fails.
  const pendingSave = useRef<AppState | null>(null);
  const saveTimer = useRef<number | null>(null);
  const lastSaveAt = useRef(0);
  const quotaWarned = useRef(false);
  /** Set when the state was just adopted from another tab: it is already on disk. */
  const adoptedExternal = useRef(false);
  useEffect(() => {
    if (adoptedExternal.current) {
      adoptedExternal.current = false;
      return;
    }
    pendingSave.current = state;
    const flush = () => {
      if (saveTimer.current !== null) {
        window.clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
      const pending = pendingSave.current;
      if (!pending) return;
      pendingSave.current = null;
      lastSaveAt.current = Date.now();
      if (saveState(pending) === 'quota' && !quotaWarned.current) {
        quotaWarned.current = true;
        addToast('El almacenamiento del navegador está lleno. Exporta tu respaldo desde Ajustes.', 'info');
      }
    };
    const elapsed = Date.now() - lastSaveAt.current;
    if (elapsed >= SAVE_THROTTLE_MS) {
      flush();
    } else if (saveTimer.current === null) {
      saveTimer.current = window.setTimeout(flush, SAVE_THROTTLE_MS - elapsed);
    }
  }, [state, addToast]);

  // Flush pending writes before the tab closes or goes to the background
  // (mobile browsers may kill a hidden tab without another event).
  useEffect(() => {
    const flushNow = () => {
      const pending = pendingSave.current;
      if (!pending) return;
      pendingSave.current = null;
      saveState(pending);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Another tab (or the installed app) saved: adopt its state instead of
  // overwriting it with this tab's older copy on the next save.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      const next = parseStoredState(event.newValue);
      if (!next) return;
      pendingSave.current = null;
      adoptedExternal.current = true;
      setState(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Streak freeze protection: bridge missed days with freezes on load.
  const freezeChecked = useRef(false);
  useEffect(() => {
    if (freezeChecked.current) return;
    freezeChecked.current = true;
    const { lastStudyDay, streak, freezes } = state;
    if (!lastStudyDay || streak <= 0 || freezes <= 0) return;
    const misses = daysBetween(lastStudyDay, localDayKey()) - 1;
    if (misses <= 0 || freezes < misses) return;
    setState((current) => ({ ...current, freezes: current.freezes - misses, lastStudyDay: dayKeyFromOffset(-1) }));
    addToast(`Congelador usado: tu racha de ${streak} días sigue viva`, 'info');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // EKIO-WCA-01 · keep the local-first experience, but mirror the portable
  // learning state to WCAHub once the account has redeemed an access code.
  // Keep the local profile (including the code) and voice evidence out of the
  // progress snapshot sent to WCAHub.
  const remoteSyncTimer = useRef<number | null>(null);
  useEffect(() => {
    const { onboarded, wcaAccountId } = state.profile;
    if (!onboarded || !wcaAccountId) return;
    if (remoteSyncTimer.current) window.clearTimeout(remoteSyncTimer.current);
    remoteSyncTimer.current = window.setTimeout(() => {
      void syncEkioState({
        xp: state.xp,
        gems: state.gems,
        streak: state.streak,
        progress: state.units,
        mastery: state.mastery,
        quests: state.quests,
        challenges: state.challenges,
        totals: { sessions: state.totals.sessions },
      }, wcaAccountId).catch(() => undefined);
    }, 1800);
    return () => {
      if (remoteSyncTimer.current) window.clearTimeout(remoteSyncTimer.current);
    };
  }, [state]);

  // Celebrate quest claims exactly once, derived from the state transition.
  const prevQuests = useRef(state.quests);
  useEffect(() => {
    const before = prevQuests.current;
    prevQuests.current = state.quests;
    for (const quest of state.quests) {
      const previous = before.find((item) => item.id === quest.id);
      if (quest.claimed && previous && !previous.claimed) {
        addToast(`+${quest.reward} XP · Recompensa reclamada`, 'success');
      }
    }
  }, [state.quests, addToast]);

  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
    },
    [],
  );

  const update = useCallback((updater: (current: AppState) => AppState) => {
    setState((current) => updater(current));
  }, []);

  const cue = useCallback(
    (kind: 'correct' | 'wrong' | 'complete' | 'click' | 'record') => {
      playCue(kind, state.settings.sound);
    },
    [state.settings.sound],
  );

  // Guard inside the updater: a second tap can never double-pay, even if the
  // closure captured a stale quest list.
  const claimQuest = useCallback(
    (id: string) => {
      setState((current) => {
        const quest = current.quests.find((item) => item.id === id);
        if (!quest || quest.claimed || quest.progress < quest.target) return current;
        return {
          ...current,
          xp: current.xp + quest.reward,
          gems: current.gems + 5,
          quests: current.quests.map((item) => (item.id === id ? { ...item, claimed: true } : item)),
        };
      });
    },
    [],
  );

  const saveSettings = useCallback((patch: Partial<Settings>) => {
    setState((current) => ({ ...current, settings: { ...current.settings, ...patch } }));
  }, []);

  const saveProfile = useCallback((patch: Partial<UserProfile>) => {
    setState((current) => ({ ...current, profile: { ...current.profile, ...patch } }));
  }, []);

  const markChallenge = useCallback((id: string) => {
    setState((current) => {
      const next = { ...current.challenges };
      if (next[id]) delete next[id];
      else next[id] = Date.now();
      return { ...current, challenges: next };
    });
  }, []);

  const resetAll = useCallback(() => {
    setState((current) => {
      const initial = createInitialState();
      return {
        ...initial,
        profile: {
          ...initial.profile,
          name: current.profile.name,
          goal: current.profile.goal,
          accent: current.profile.accent,
          route: current.profile.route,
          accessCode: current.profile.accessCode,
          cohort: current.profile.cohort,
          instructor: current.profile.instructor,
          consent: current.profile.consent,
          onboarded: true,
          ...(current.profile.role === 'admin' ? { role: 'admin' as const, unlockAll: current.profile.unlockAll } : {}),
        },
        settings: { ...current.settings },
        lastBackupAt: current.lastBackupAt ?? null,
      };
    });
    void clearVault();
    setToasts([]);
    cancel();
  }, [cancel]);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      setState,
      update,
      speak,
      stopSpeech: cancel,
      speaking,
      speechSupported: supported,
      audioSource: source,
      hasRecording,
      cue,
      toasts,
      toast: addToast,
      dismissToast,
      claimQuest,
      saveSettings,
      saveProfile,
      markChallenge,
      resetAll,
    }),
    [
      state,
      update,
      speak,
      cancel,
      speaking,
      supported,
      source,
      hasRecording,
      cue,
      toasts,
      addToast,
      dismissToast,
      claimQuest,
      saveSettings,
      saveProfile,
      markChallenge,
      resetAll,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
