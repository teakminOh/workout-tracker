import type {
  Exercise,
  TrainingGoal,
  WorkoutPausePeriod,
  WorkoutSet,
} from '@/types/workout';

export const WORKOUT_CALORIE_CALCULATION_VERSION = 1 as const;

const MAX_IDLE_GAP_SECONDS = 10 * 60;
const RECOVERY_MET = 2;

const secondsPerRep: Record<TrainingGoal, number> = {
  power: 2,
  hypertrophy: 3,
  untracked: 3,
  strength: 4,
};

const activeMet: Record<TrainingGoal, number> = {
  power: 8,
  strength: 6,
  hypertrophy: 5,
  untracked: 5,
};

type WorkoutCalorieSet = Pick<
  WorkoutSet,
  'completedAt' | 'durationSeconds' | 'exerciseId' | 'reps'
>;

type CalculateWorkoutCaloriesInput = {
  bodyweightKg?: number;
  endedAt: string | number | Date;
  exercises: Record<string, Exercise>;
  pausePeriods?: WorkoutPausePeriod[];
  sets: WorkoutCalorieSet[];
  startedAt: string | number | Date;
};

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, value));

const toTimestamp = (value: string | number | Date) => new Date(value).getTime();

const getSetWorkSeconds = (set: WorkoutCalorieSet, exercise?: Exercise) => {
  if (set.durationSeconds !== undefined) {
    return clamp(set.durationSeconds, 1, 600);
  }

  const goal = exercise?.trainingGoal ?? 'untracked';
  return clamp((set.reps ?? 0) * secondsPerRep[goal], 5, 120);
};

const getSetMet = (exercise?: Exercise) => {
  const goal = exercise?.trainingGoal ?? 'untracked';
  const compoundAdjustment = (exercise?.muscleGroups?.length ?? 0) >= 3 ? 0.5 : 0;

  return Math.min(8, activeMet[goal] + compoundAdjustment);
};

const getActiveCalories = (met: number, bodyweightKg: number, seconds: number) =>
  ((met - 1) * 3.5 * bodyweightKg * (seconds / 60)) / 200;

const getUnpausedSegments = (
  startTime: number,
  endTime: number,
  pausePeriods: WorkoutPausePeriod[] | undefined
) => {
  const pauses = (pausePeriods ?? [])
    .map((period) => ({
      start: toTimestamp(period.pausedAt),
      end: period.resumedAt ? toTimestamp(period.resumedAt) : endTime,
    }))
    .filter(
      (period) =>
        Number.isFinite(period.start) &&
        Number.isFinite(period.end) &&
        period.end > startTime &&
        period.start < endTime &&
        period.end > period.start
    )
    .sort((a, b) => a.start - b.start);
  const segments: { start: number; end: number }[] = [];
  let cursor = startTime;

  pauses.forEach((pause) => {
    const pauseStart = Math.max(startTime, pause.start);
    const pauseEnd = Math.min(endTime, pause.end);

    if (pauseStart > cursor) {
      segments.push({ start: cursor, end: pauseStart });
    }
    cursor = Math.max(cursor, pauseEnd);
  });

  if (cursor < endTime) {
    segments.push({ start: cursor, end: endTime });
  }

  return segments;
};

const getRecoverySeconds = (
  segments: { start: number; end: number }[],
  workSeconds: number
) => {
  const remainingSeconds = segments.map((segment) => (segment.end - segment.start) / 1000);
  let workRemaining = workSeconds;

  for (let index = remainingSeconds.length - 1; index >= 0 && workRemaining > 0; index -= 1) {
    const consumed = Math.min(remainingSeconds[index], workRemaining);
    remainingSeconds[index] -= consumed;
    workRemaining -= consumed;
  }

  return remainingSeconds.reduce(
    (total, seconds) => total + Math.min(MAX_IDLE_GAP_SECONDS, seconds),
    0
  );
};

/**
 * Estimates active energy above rest from logged work and capped recovery.
 * Long gaps stop contributing after ten minutes so an abandoned open session
 * cannot produce an inflated calorie total.
 */
export function calculateWorkoutActiveCalories({
  bodyweightKg,
  endedAt,
  exercises,
  pausePeriods,
  sets,
  startedAt,
}: CalculateWorkoutCaloriesInput): number | null {
  if (!bodyweightKg || !Number.isFinite(bodyweightKg) || bodyweightKg <= 0) {
    return null;
  }

  const startTime = toTimestamp(startedAt);
  const endTime = toTimestamp(endedAt);

  if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime) {
    return null;
  }

  const validSets = sets
    .map((set) => ({ set, completedAt: toTimestamp(set.completedAt) }))
    .filter(
      ({ completedAt }) =>
        Number.isFinite(completedAt) && completedAt >= startTime && completedAt <= endTime
    )
    .sort((a, b) => a.completedAt - b.completedAt);

  if (validSets.length === 0) {
    return 0;
  }

  let calories = 0;
  let previousTime = startTime;

  validSets.forEach(({ set, completedAt }) => {
    const activeSegments = getUnpausedSegments(previousTime, completedAt, pausePeriods);
    const intervalSeconds = activeSegments.reduce(
      (total, segment) => total + (segment.end - segment.start) / 1000,
      0
    );
    const workSeconds = Math.min(
      intervalSeconds,
      getSetWorkSeconds(set, exercises[set.exerciseId])
    );
    const recoverySeconds = getRecoverySeconds(activeSegments, workSeconds);

    calories += getActiveCalories(RECOVERY_MET, bodyweightKg, recoverySeconds);
    calories += getActiveCalories(
      getSetMet(exercises[set.exerciseId]),
      bodyweightKg,
      workSeconds
    );
    previousTime = completedAt;
  });

  const trailingRecoverySeconds = getRecoverySeconds(
    getUnpausedSegments(previousTime, endTime, pausePeriods),
    0
  );
  calories += getActiveCalories(RECOVERY_MET, bodyweightKg, trailingRecoverySeconds);

  return Math.max(0, Math.round(calories));
}
