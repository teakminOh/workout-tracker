import type { WorkoutPausePeriod, WorkoutSession, WorkoutSet } from '@/types/workout';

export const WORKOUT_INACTIVITY_TIMEOUT_SECONDS = 10 * 60;

const toTimestamp = (value: string | number | Date) => new Date(value).getTime();

export const isWorkoutPaused = (session: WorkoutSession) => {
  const latestPause = session.pausePeriods?.at(-1);
  return Boolean(latestPause && !latestPause.resumedAt);
};

export const getWorkoutInactivityAnchor = (
  session: WorkoutSession,
  sets: Pick<WorkoutSet, 'completedAt'>[]
) => {
  if (session.lastActivityAt) {
    return toTimestamp(session.lastActivityAt);
  }

  return sets.reduce(
    (latest, set) => Math.max(latest, toTimestamp(set.completedAt)),
    toTimestamp(session.startedAt)
  );
};

export const getWorkoutAutoPauseTime = (
  session: WorkoutSession,
  sets: Pick<WorkoutSet, 'completedAt'>[]
) => getWorkoutInactivityAnchor(session, sets) + WORKOUT_INACTIVITY_TIMEOUT_SECONDS * 1000;

export const getWorkoutPausedMilliseconds = (
  pausePeriods: WorkoutPausePeriod[] | undefined,
  through: string | number | Date
) => {
  const throughTime = toTimestamp(through);

  if (!Number.isFinite(throughTime)) {
    return 0;
  }

  return (pausePeriods ?? []).reduce((total, period) => {
    const pausedAt = toTimestamp(period.pausedAt);
    const resumedAt = period.resumedAt ? toTimestamp(period.resumedAt) : throughTime;

    if (!Number.isFinite(pausedAt) || !Number.isFinite(resumedAt)) {
      return total;
    }

    return total + Math.max(0, Math.min(throughTime, resumedAt) - Math.min(throughTime, pausedAt));
  }, 0);
};

export const getWorkoutActiveDurationSeconds = (
  session: WorkoutSession,
  through: string | number | Date
) => {
  const startedAt = toTimestamp(session.startedAt);
  const throughTime = toTimestamp(through);

  if (!Number.isFinite(startedAt) || !Number.isFinite(throughTime) || throughTime <= startedAt) {
    return 0;
  }

  const elapsedMilliseconds = throughTime - startedAt;
  const pausedMilliseconds = getWorkoutPausedMilliseconds(session.pausePeriods, throughTime);

  return Math.max(0, Math.floor((elapsedMilliseconds - pausedMilliseconds) / 1000));
};
