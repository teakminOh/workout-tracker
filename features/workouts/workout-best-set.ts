import {
  getEstimatedOneRepMaxKg,
  getSetEffectiveLoadKg,
} from '@/features/workouts/workout-selector-helpers';
import type { ExerciseBestSetRecord, WorkoutSet, WorkoutState } from '@/types/workout';

export const EXERCISE_BEST_SET_CALCULATION_VERSION = 1;

type ExerciseBestSetIndex = Record<string, ExerciseBestSetRecord>;

export type WorkoutSetBestFeedback =
  | { kind: 'none' }
  | {
      kind: 'baseline';
      estimatedOneRepMaxKg: number;
    }
  | {
      kind: 'tested_1rm_baseline';
      estimatedOneRepMaxKg: number;
      testedOneRepMaxKg: number;
    }
  | {
      kind: 'e1rm_pb';
      estimatedOneRepMaxKg: number;
      previousEstimatedOneRepMaxKg: number;
      recordedFirstTestedOneRepMax: boolean;
    }
  | {
      kind: 'tested_1rm_pb';
      estimatedOneRepMaxKg: number;
      improvedEstimatedOneRepMax: boolean;
      previousEstimatedOneRepMaxKg: number;
      previousTestedOneRepMaxKg: number;
      testedOneRepMaxKg: number;
    };

const getCompletedAtTime = (set: WorkoutSet) => {
  const time = new Date(set.completedAt).getTime();
  return Number.isFinite(time) ? time : 0;
};

export const isWorkoutSetEligibleForBest = (state: WorkoutState, set: WorkoutSet) => {
  const session = state.workoutSessions[set.workoutSessionId];

  return Boolean(
    state.exercises[set.exerciseId] &&
      session &&
      (session.status === 'active' || session.status === 'completed') &&
      !set.excludedFromAnalytics &&
      Number.isFinite(set.reps) &&
      (set.reps ?? 0) > 0 &&
      getEstimatedOneRepMaxKg(set) > 0
  );
};

const compareBestSets = (candidate: WorkoutSet, current: WorkoutSet) => {
  const scoreDifference =
    getEstimatedOneRepMaxKg(candidate) - getEstimatedOneRepMaxKg(current);
  if (scoreDifference !== 0) {
    return scoreDifference;
  }

  const actualDifference = Number(candidate.reps === 1) - Number(current.reps === 1);
  if (actualDifference !== 0) {
    return actualDifference;
  }

  const loadDifference = getSetEffectiveLoadKg(candidate) - getSetEffectiveLoadKg(current);
  if (loadDifference !== 0) {
    return loadDifference;
  }

  const timeDifference = getCompletedAtTime(candidate) - getCompletedAtTime(current);
  return timeDifference !== 0 ? timeDifference : candidate.id.localeCompare(current.id);
};

const compareTestedOneRepMaxes = (candidate: WorkoutSet, current: WorkoutSet) => {
  const loadDifference = getSetEffectiveLoadKg(candidate) - getSetEffectiveLoadKg(current);
  if (loadDifference !== 0) {
    return loadDifference;
  }

  const timeDifference = getCompletedAtTime(candidate) - getCompletedAtTime(current);
  return timeDifference !== 0 ? timeDifference : candidate.id.localeCompare(current.id);
};

/**
 * Classifies one not-yet-saved candidate against the materialized all-time index.
 * This must run before `addSet`, because the reducer updates the index synchronously.
 */
export const getWorkoutSetBestFeedback = (
  state: WorkoutState,
  candidate: WorkoutSet
): WorkoutSetBestFeedback => {
  if (!isWorkoutSetEligibleForBest(state, candidate)) {
    return { kind: 'none' };
  }

  const estimatedOneRepMaxKg = getEstimatedOneRepMaxKg(candidate);
  const record = state.exerciseBestSets?.[candidate.exerciseId];
  const previousBest = record ? state.workoutSets[record.bestSetId] : null;

  if (!previousBest || !isWorkoutSetEligibleForBest(state, previousBest)) {
    return { kind: 'baseline', estimatedOneRepMaxKg };
  }

  const previousEstimatedOneRepMaxKg = getEstimatedOneRepMaxKg(previousBest);
  const improvedEstimatedOneRepMax = estimatedOneRepMaxKg > previousEstimatedOneRepMaxKg;
  const isTestedOneRepMax = candidate.reps === 1;
  const testedOneRepMaxKg = isTestedOneRepMax ? getSetEffectiveLoadKg(candidate) : 0;
  const previousTested = record?.testedOneRepMaxSetId
    ? state.workoutSets[record.testedOneRepMaxSetId]
    : null;
  const eligiblePreviousTested =
    previousTested && isWorkoutSetEligibleForBest(state, previousTested)
      ? previousTested
      : null;

  if (isTestedOneRepMax && eligiblePreviousTested) {
    const previousTestedOneRepMaxKg = getSetEffectiveLoadKg(eligiblePreviousTested);

    if (testedOneRepMaxKg > previousTestedOneRepMaxKg) {
      return {
        kind: 'tested_1rm_pb',
        estimatedOneRepMaxKg,
        improvedEstimatedOneRepMax,
        previousEstimatedOneRepMaxKg,
        previousTestedOneRepMaxKg,
        testedOneRepMaxKg,
      };
    }
  }

  if (improvedEstimatedOneRepMax) {
    return {
      kind: 'e1rm_pb',
      estimatedOneRepMaxKg,
      previousEstimatedOneRepMaxKg,
      recordedFirstTestedOneRepMax: isTestedOneRepMax && !eligiblePreviousTested,
    };
  }

  if (isTestedOneRepMax && !eligiblePreviousTested) {
    return {
      kind: 'tested_1rm_baseline',
      estimatedOneRepMaxKg,
      testedOneRepMaxKg,
    };
  }

  return { kind: 'none' };
};

const buildExerciseBestSetRecord = (
  state: WorkoutState,
  exerciseId: string
): ExerciseBestSetRecord | null => {
  let bestSet: WorkoutSet | null = null;
  let testedOneRepMaxSet: WorkoutSet | null = null;

  for (const set of Object.values(state.workoutSets)) {
    if (set.exerciseId !== exerciseId || !isWorkoutSetEligibleForBest(state, set)) {
      continue;
    }

    if (!bestSet || compareBestSets(set, bestSet) > 0) {
      bestSet = set;
    }

    if (
      set.reps === 1 &&
      (!testedOneRepMaxSet || compareTestedOneRepMaxes(set, testedOneRepMaxSet) > 0)
    ) {
      testedOneRepMaxSet = set;
    }
  }

  return bestSet
    ? {
        bestSetId: bestSet.id,
        ...(testedOneRepMaxSet ? { testedOneRepMaxSetId: testedOneRepMaxSet.id } : {}),
      }
    : null;
};

export const rebuildExerciseBestSets = (state: WorkoutState) => {
  const bestSets = new Map<string, WorkoutSet>();
  const testedOneRepMaxSets = new Map<string, WorkoutSet>();

  Object.values(state.workoutSets).forEach((set) => {
    if (!isWorkoutSetEligibleForBest(state, set)) {
      return;
    }

    const currentBest = bestSets.get(set.exerciseId);
    if (!currentBest || compareBestSets(set, currentBest) > 0) {
      bestSets.set(set.exerciseId, set);
    }

    const currentTested = testedOneRepMaxSets.get(set.exerciseId);
    if (
      set.reps === 1 &&
      (!currentTested || compareTestedOneRepMaxes(set, currentTested) > 0)
    ) {
      testedOneRepMaxSets.set(set.exerciseId, set);
    }
  });

  const index: ExerciseBestSetIndex = {};
  bestSets.forEach((bestSet, exerciseId) => {
    const testedOneRepMaxSet = testedOneRepMaxSets.get(exerciseId);
    index[exerciseId] = {
      bestSetId: bestSet.id,
      ...(testedOneRepMaxSet ? { testedOneRepMaxSetId: testedOneRepMaxSet.id } : {}),
    };
  });

  state.exerciseBestSets = index;
  state.exerciseBestSetCalculationVersion = EXERCISE_BEST_SET_CALCULATION_VERSION;
};

export const needsExerciseBestSetRebuild = (state: WorkoutState) =>
  !(
    state.exerciseBestSetCalculationVersion === EXERCISE_BEST_SET_CALCULATION_VERSION &&
    state.exerciseBestSets
  );

export const ensureCurrentExerciseBestSets = (state: WorkoutState) => {
  if (!needsExerciseBestSetRebuild(state)) {
    return false;
  }

  rebuildExerciseBestSets(state);
  return true;
};

export const considerWorkoutSetForExerciseBests = (
  state: WorkoutState,
  setId: string
) => {
  if (ensureCurrentExerciseBestSets(state)) {
    return;
  }

  const candidate = state.workoutSets[setId];
  if (!candidate || !isWorkoutSetEligibleForBest(state, candidate)) {
    return;
  }

  const index = state.exerciseBestSets as ExerciseBestSetIndex;
  const current = index[candidate.exerciseId];
  if (!current) {
    index[candidate.exerciseId] = {
      bestSetId: candidate.id,
      ...(candidate.reps === 1 ? { testedOneRepMaxSetId: candidate.id } : {}),
    };
    return;
  }

  const currentBest = state.workoutSets[current.bestSetId];
  if (
    !currentBest ||
    !isWorkoutSetEligibleForBest(state, currentBest) ||
    compareBestSets(candidate, currentBest) > 0
  ) {
    current.bestSetId = candidate.id;
  }

  if (candidate.reps === 1) {
    const currentTested = current.testedOneRepMaxSetId
      ? state.workoutSets[current.testedOneRepMaxSetId]
      : null;
    if (
      !currentTested ||
      !isWorkoutSetEligibleForBest(state, currentTested) ||
      compareTestedOneRepMaxes(candidate, currentTested) > 0
    ) {
      current.testedOneRepMaxSetId = candidate.id;
    }
  }
};

export const recalculateExerciseBestSets = (state: WorkoutState, exerciseId: string) => {
  if (ensureCurrentExerciseBestSets(state)) {
    return;
  }

  const record = buildExerciseBestSetRecord(state, exerciseId);
  if (record) {
    (state.exerciseBestSets as ExerciseBestSetIndex)[exerciseId] = record;
  } else {
    delete (state.exerciseBestSets as ExerciseBestSetIndex)[exerciseId];
  }
};

export const isWorkoutSetCachedAsBest = (state: WorkoutState, setId: string) => {
  const set = state.workoutSets[setId];
  const record = set ? state.exerciseBestSets?.[set.exerciseId] : null;

  return Boolean(
    record && (record.bestSetId === setId || record.testedOneRepMaxSetId === setId)
  );
};

export const deleteExerciseBestSets = (state: WorkoutState, exerciseId: string) => {
  if (state.exerciseBestSets) {
    delete state.exerciseBestSets[exerciseId];
  }
};

export const clearExerciseBestSets = (state: WorkoutState) => {
  state.exerciseBestSets = {};
  state.exerciseBestSetCalculationVersion = EXERCISE_BEST_SET_CALCULATION_VERSION;
};
