import {
  PERSONAL_EXERCISE_ALIASES,
  PERSONAL_EXERCISE_CATALOG,
} from '@/features/workouts/exercise-catalog';
import type { Exercise, WorkoutState } from '@/types/workout';

export const getExerciseMergePairKey = (sourceExerciseId: string, targetExerciseId: string) =>
  `${sourceExerciseId}:${targetExerciseId}`;

const normalizeExerciseName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(weighted|barbell|dumbbell|dumbell|machine)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
    .replace(/s$/, '');

const levenshteinDistance = (left: string, right: string) => {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1)
      );
    }
    previous.splice(0, previous.length, ...current);
  }

  return previous[right.length];
};

const getNameSimilarity = (left: string, right: string) => {
  const normalizedLeft = normalizeExerciseName(left);
  const normalizedRight = normalizeExerciseName(right);

  if (!normalizedLeft || !normalizedRight) {
    return 0;
  }
  if (normalizedLeft === normalizedRight) {
    return 1;
  }

  return (
    1 -
    levenshteinDistance(normalizedLeft, normalizedRight) /
      Math.max(normalizedLeft.length, normalizedRight.length)
  );
};

export type ExerciseMergeSuggestion = {
  source: Exercise;
  target: Exercise;
  score: number;
  setCount: number;
  sessionCount: number;
  programSlotCount: number;
};

export const getExerciseMergeSuggestions = (state: WorkoutState): ExerciseMergeSuggestion[] => {
  const dismissed = new Set(state.dismissedExerciseMergePairs ?? []);
  const builtIns = Object.values(PERSONAL_EXERCISE_CATALOG);

  return Object.values(state.exercises)
    .filter((exercise) => exercise.source === 'custom')
    .map((source) => {
      const ranked = builtIns
        .map((target) => ({
          target,
          score: Math.max(
            getNameSimilarity(source.name, target.name),
            ...(PERSONAL_EXERCISE_ALIASES[target.id] ?? []).map((alias) =>
              getNameSimilarity(source.name, alias)
            )
          ),
        }))
        .sort((a, b) => b.score - a.score);
      const best = ranked[0];
      const second = ranked[1];

      if (
        !best ||
        best.score < 0.72 ||
        (second && best.score - second.score < 0.08) ||
        dismissed.has(getExerciseMergePairKey(source.id, best.target.id))
      ) {
        return null;
      }

      const matchingSets = Object.values(state.workoutSets).filter(
        (set) => set.exerciseId === source.id
      );

      return {
        source,
        target: state.exercises[best.target.id] ?? best.target,
        score: best.score,
        setCount: matchingSets.length,
        sessionCount: new Set(matchingSets.map((set) => set.workoutSessionId)).size,
        programSlotCount: Object.values(state.programExercises).filter(
          (exercise) => exercise.exerciseId === source.id
        ).length,
      };
    })
    .filter((suggestion): suggestion is ExerciseMergeSuggestion => suggestion !== null)
    .sort((a, b) => b.score - a.score || a.source.name.localeCompare(b.source.name));
};
