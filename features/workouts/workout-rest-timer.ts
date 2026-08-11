import type { WorkoutRestTimer, WorkoutSet } from '@/types/workout';

export const DEFAULT_REST_SECONDS = 90;
export const REST_TIMER_EXTENSION_SECONDS = 30;

export const normalizeRestSeconds = (value?: number) =>
  Number.isFinite(value) && (value ?? 0) > 0
    ? Math.max(1, Math.round(value as number))
    : DEFAULT_REST_SECONDS;

export const createWorkoutRestTimer = (
  set: WorkoutSet,
  restSeconds?: number
): WorkoutRestTimer => {
  const startedAtTime = new Date(set.completedAt).getTime();
  const safeStartedAtTime = Number.isFinite(startedAtTime) ? startedAtTime : Date.now();

  return {
    sourceSetId: set.id,
    exerciseId: set.exerciseId,
    startedAt: new Date(safeStartedAtTime).toISOString(),
    endsAt: new Date(
      safeStartedAtTime + normalizeRestSeconds(restSeconds) * 1000
    ).toISOString(),
  };
};

export const getRestTimerRemainingSeconds = (
  timer: WorkoutRestTimer,
  now: string | number | Date = Date.now()
) => {
  const endsAtTime = new Date(timer.endsAt).getTime();
  const nowTime = now instanceof Date ? now.getTime() : new Date(now).getTime();

  if (!Number.isFinite(endsAtTime) || !Number.isFinite(nowTime)) {
    return 0;
  }

  return Math.max(0, Math.ceil((endsAtTime - nowTime) / 1000));
};

export const isRestTimerReady = (
  timer: WorkoutRestTimer,
  now: string | number | Date = Date.now()
) => getRestTimerRemainingSeconds(timer, now) === 0;
