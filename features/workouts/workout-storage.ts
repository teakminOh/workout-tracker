import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  PERSONAL_EXERCISE_CATALOG,
  PERSONAL_EXERCISE_IDS,
} from '@/features/workouts/exercise-catalog';
import type { MuscleGroup, WorkoutState } from '@/types/workout';

const workoutStorageKey = 'workout-tracker:workout-state:v1';

// Older persisted exercises stored a single `muscleGroup`; the model now uses
// `muscleGroups: MuscleGroup[]`. Convert on load so existing installs keep working.
const legacyMuscleGroups: Record<string, MuscleGroup[]> = {
  back: ['lats', 'upper_back'],
  shoulders: ['front_delts', 'side_delts', 'rear_delts'],
  core: ['abs', 'obliques'],
  full_body: ['quads', 'glutes', 'upper_back'],
};

const legacyBuiltInIds = new Set([
  'barbell-row',
  'lateral-raises',
  'leg-press',
  'romanian-deadlift',
]);

const normalizeMuscleGroups = (groups: string[] = []): MuscleGroup[] =>
  [...new Set(groups.flatMap((group) => legacyMuscleGroups[group] ?? [group as MuscleGroup]))];

function migrateWorkoutState(state: WorkoutState): WorkoutState {
  const exercises = state.exercises ?? {};
  const referencedExerciseIds = new Set<string>();

  Object.values(state.programExercises ?? {}).forEach((exercise) =>
    referencedExerciseIds.add(exercise.exerciseId)
  );
  Object.values(state.workoutSets ?? {}).forEach((set) => referencedExerciseIds.add(set.exerciseId));
  Object.values(state.workoutSessions ?? {}).forEach((session) =>
    session.exerciseIds?.forEach((exerciseId) => referencedExerciseIds.add(exerciseId))
  );

  Object.entries(exercises).forEach(([exerciseId, exercise]) => {
    const legacy = exercise as typeof exercise & {
      muscleGroup?: string;
      muscleGroups?: string[];
    };

    if (PERSONAL_EXERCISE_IDS.has(exerciseId)) {
      exercises[exerciseId] = {
        ...legacy,
        ...PERSONAL_EXERCISE_CATALOG[exerciseId],
        isHidden: legacy.isHidden,
      };
      delete (exercises[exerciseId] as typeof legacy).muscleGroup;
      return;
    }

    const normalizedGroups = normalizeMuscleGroups(
      legacy.muscleGroups ?? (legacy.muscleGroup ? [legacy.muscleGroup] : [])
    );
    exercise.muscleGroups = normalizedGroups;
    legacy.muscleContributions ??= normalizedGroups.map((muscleGroup, index) => ({
      muscleGroup,
      role: index === 0 ? 'primary' : 'secondary',
      coefficient: index === 0 ? 1 : 0.5,
    }));
    legacy.source ??= legacyBuiltInIds.has(exerciseId) ? 'built_in' : 'custom';
    legacy.loadMode ??= legacy.defaultUnit === 'bodyweight' ? 'bodyweight' : 'external';
    if (legacyBuiltInIds.has(exerciseId) && !referencedExerciseIds.has(exerciseId)) {
      legacy.isHidden = true;
    }

    delete legacy.muscleGroup;
  });

  Object.entries(PERSONAL_EXERCISE_CATALOG).forEach(([exerciseId, exercise]) => {
    exercises[exerciseId] ??= exercise;
  });

  Object.values(state.workoutSets ?? {}).forEach((set) => {
    if (set.unit === 'bodyweight' && set.bodyweightKg === undefined) {
      set.bodyweightKg = set.weight;
      set.addedWeight = 0;
    }
  });

  // Persisted users predate the catalog review. Fresh installs receive the
  // current version from initialWorkoutState and never enter this migration.
  state.exerciseCatalogReviewVersion ??= 0;
  state.dismissedExerciseMergePairs ??= [];

  return state;
}

export async function loadWorkoutState() {
  try {
    const rawState = await AsyncStorage.getItem(workoutStorageKey);

    return rawState ? migrateWorkoutState(JSON.parse(rawState) as WorkoutState) : null;
  } catch {
    return null;
  }
}

export async function saveWorkoutState(workoutState: WorkoutState) {
  try {
    await AsyncStorage.setItem(workoutStorageKey, JSON.stringify(workoutState));
  } catch {
    // Storage failures should not block a workout in progress.
  }
}
