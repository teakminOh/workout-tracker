import type { WorkoutState } from '@/types/workout';

type LegacyWorkoutState = WorkoutState & {
  earnedAchievementIds?: string[];
};

export function removeRetiredWorkoutStateFields(state: WorkoutState): WorkoutState {
  // Achievement IDs were stored by older releases. They are safe to discard
  // now that achievements are no longer part of MinimalFit.
  delete (state as LegacyWorkoutState).earnedAchievementIds;
  return state;
}
