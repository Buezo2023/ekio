import type { AppState } from '../types';
import { daysBetween, localDayKey } from './utils';

/**
 * The streak to show right now. `state.streak` is only recomputed when the
 * learner studies, so a broken streak would keep showing its old value: it is
 * 0 once the gap since the last study day can no longer be bridged by freezes.
 */
export function displayStreak(state: Pick<AppState, 'streak' | 'lastStudyDay' | 'freezes'>, today = localDayKey()): number {
  const { streak, lastStudyDay, freezes } = state;
  if (!lastStudyDay || streak <= 0) return 0;
  const gap = daysBetween(lastStudyDay, today);
  if (gap <= 1) return streak;
  return gap - 1 <= freezes ? streak : 0;
}
