import {
  EXERCISE_CATALOG_VERSION,
  PERSONAL_EXERCISE_CATALOG,
} from '@/features/workouts/exercise-catalog';
import { EXERCISE_BEST_SET_CALCULATION_VERSION } from '@/features/workouts/workout-best-set';
import { QUICK_WORKOUT_NAME_BACKFILL_VERSION } from '@/features/workouts/workout-name';
import type { WorkoutState } from '@/types/workout';

const defaultProgressionRuleId = 'rule-double-progression-5-10';
const strengthProgressionRuleId = 'rule-double-progression-3-5';

export const initialWorkoutState: WorkoutState = {
  exercises: PERSONAL_EXERCISE_CATALOG,
  programs: {},
  workoutDayTemplates: {},
  programExercises: {},
  workoutSessions: {},
  workoutSets: {},
  exerciseBestSets: {},
  exerciseBestSetCalculationVersion: EXERCISE_BEST_SET_CALCULATION_VERSION,
  progressionRules: {
    [defaultProgressionRuleId]: {
      id: defaultProgressionRuleId,
      name: 'Double Progression 5-10',
      type: 'doubleProgression',
      repMin: 5,
      repMax: 10,
      weightIncrement: 2.5,
      unit: 'kg',
    },
    [strengthProgressionRuleId]: {
      id: strengthProgressionRuleId,
      name: 'Double Progression 3-5',
      type: 'doubleProgression',
      repMin: 3,
      repMax: 5,
      weightIncrement: 2.5,
      unit: 'kg',
    },
  },
  activeWorkoutSessionId: null,
  exerciseCatalogReviewVersion: EXERCISE_CATALOG_VERSION,
  quickWorkoutNamingVersion: QUICK_WORKOUT_NAME_BACKFILL_VERSION,
  dismissedExerciseMergePairs: [],
};
