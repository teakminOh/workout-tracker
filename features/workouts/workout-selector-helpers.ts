import type { ProgramExercise, WorkoutProgram, WorkoutSession, WorkoutSet, WorkoutState } from '@/types/workout';
import { getWorkoutActiveDurationSeconds } from '@/features/workouts/workout-timing';

export type WorkoutSetSummaryItem = Pick<
  WorkoutSet,
  'addedWeight' | 'bodyweightKg' | 'durationSeconds' | 'reps' | 'unit' | 'weight'
>;

export const getSessionStartedAtTime = (session: WorkoutSession) => new Date(session.startedAt).getTime();

export const getSessionDurationSeconds = (session: WorkoutSession) => {
  if (!session.endedAt) {
    return 0;
  }

  return getWorkoutActiveDurationSeconds(session, session.endedAt);
};

export const getSessionSets = (session: WorkoutSession, workoutSets: WorkoutState['workoutSets']) =>
  session.setIds
    .map((setId) => workoutSets[setId])
    .filter((set): set is WorkoutSet => Boolean(set));

export const getSessionSummary = (
  session: WorkoutSession,
  workoutSets: WorkoutState['workoutSets']
) => {
  const sets = getSessionSets(session, workoutSets);

  return {
    durationSeconds: getSessionDurationSeconds(session),
    sets: sets.length,
    volume: sets.reduce((total, set) => total + getSetVolume(set), 0),
  };
};

export const getDateLabel = (date: Date) =>
  date.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    weekday: 'short',
  });

export const getDateRangeLabel = (startDate: Date, endDate: Date) =>
  `${getDateLabel(startDate)} - ${getDateLabel(endDate)}`;

export const formatWeight = (weight: number, unit: WorkoutSet['unit']) =>
  unit === 'bodyweight' ? 'BW' : `${weight}${unit}`;

export const formatSetWeight = (set: WorkoutSetSummaryItem) => {
  if (set.unit !== 'bodyweight') {
    return formatWeight(set.weight, set.unit);
  }

  return (set.addedWeight ?? 0) > 0 ? `BW + ${set.addedWeight}kg` : 'BW';
};

export const getTrackingMode = (programExercise: ProgramExercise) =>
  programExercise.trackingMode ?? 'reps';

export const getTargetMin = (programExercise: ProgramExercise) =>
  getTrackingMode(programExercise) === 'time'
    ? programExercise.targetSecondsMin ?? 30
    : programExercise.targetRepMin ?? 1;

export const getTargetMax = (programExercise: ProgramExercise) =>
  getTrackingMode(programExercise) === 'time'
    ? programExercise.targetSecondsMax ?? getTargetMin(programExercise)
    : programExercise.targetRepMax ?? getTargetMin(programExercise);

export const getTargetUnitLabel = (programExercise: ProgramExercise) =>
  getTrackingMode(programExercise) === 'time' ? 'sec' : 'reps';

export const getTargetRangeLabel = (programExercise: ProgramExercise) =>
  `${programExercise.targetSets} x ${getTargetMin(programExercise)}-${getTargetMax(
    programExercise
  )} ${getTargetUnitLabel(programExercise)}`;

export const getSetWorkAmount = (set: WorkoutSetSummaryItem) => set.reps ?? set.durationSeconds ?? 0;

export const getSetWorkLabel = (set: WorkoutSetSummaryItem) =>
  set.durationSeconds !== undefined
    ? `${set.durationSeconds}s`
    : `${set.reps ?? 0} ${(set.reps ?? 0) === 1 ? 'rep' : 'reps'}`;

export const getSetVolume = (set: WorkoutSetSummaryItem) => (set.reps ?? 0) * set.weight;

export const getSetEffectiveLoad = (set: WorkoutSetSummaryItem) => {
  const load =
    set.unit === 'bodyweight'
      ? (set.bodyweightKg ?? set.weight) + (set.addedWeight ?? 0)
      : set.weight;

  return Number.isFinite(load) ? Math.max(0, load) : 0;
};

/**
 * Epley estimated one-rep max in the set's native unit. A logged single is an
 * actual test, so its one-rep max is exactly the effective load.
 */
export const getEstimatedOneRepMax = (set: WorkoutSetSummaryItem) => {
  const reps = set.reps ?? 0;
  const load = getSetEffectiveLoad(set);

  if (!Number.isFinite(reps) || reps <= 0 || load <= 0) {
    return 0;
  }

  return reps === 1 ? load : load * (1 + reps / 30);
};

export const getEstimatedOneRepMaxKg = (set: WorkoutSetSummaryItem) => {
  const estimatedOneRepMax = getEstimatedOneRepMax(set);

  return set.unit === 'lb' ? estimatedOneRepMax * 0.45359237 : estimatedOneRepMax;
};

export const getSetEffectiveLoadKg = (set: WorkoutSetSummaryItem) => {
  const effectiveLoad = getSetEffectiveLoad(set);

  return set.unit === 'lb' ? effectiveLoad * 0.45359237 : effectiveLoad;
};

export const formatWorkoutSet = (set: WorkoutSetSummaryItem) =>
  `${formatSetWeight(set)} x ${getSetWorkLabel(set)}`;

export const formatWorkoutSetsSummary = (sets: WorkoutSetSummaryItem[]) => {
  if (sets.length === 0) {
    return '';
  }

  const firstSet = sets[0];
  const sameWeightAndUnit = sets.every(
    (set) =>
      set.weight === firstSet.weight &&
      set.unit === firstSet.unit &&
      set.bodyweightKg === firstSet.bodyweightKg &&
      set.addedWeight === firstSet.addedWeight
  );

  if (sameWeightAndUnit) {
    return `${formatSetWeight(firstSet)} x ${sets
      .map(getSetWorkLabel)
      .join(', ')}`;
  }

  return sets.map(formatWorkoutSet).join(', ');
};

export const getBestSet = (sets: WorkoutSet[]) =>
  [...sets].sort(
    (a, b) =>
      getSetVolume(b) - getSetVolume(a) ||
      b.weight - a.weight ||
      getSetWorkAmount(b) - getSetWorkAmount(a)
  )[0];

export const getProgramForWeekCalculations = (
  activeProgram: WorkoutProgram | null,
  completedSessions: WorkoutSession[],
  today: Date
) => {
  if (!activeProgram) {
    return null;
  }

  return {
    ...activeProgram,
    startDate: activeProgram.startDate ?? completedSessions[0]?.startedAt ?? today.toISOString(),
  };
};
