import assert from 'node:assert/strict';
import test from 'node:test';

import { WORKOUT_CATEGORY_COLORS } from '@/constants/workout-category-colors';
import {
  backfillRecentQuickWorkoutNames,
  inferQuickWorkoutName,
  inferWorkoutCategory,
  QUICK_WORKOUT_NAME_BACKFILL_VERSION,
} from '@/features/workouts/workout-name';
import workoutReducer, { finishCurrentWorkout } from '@/features/workouts/workout-slice';
import type { Exercise, MuscleGroup, WorkoutSet, WorkoutState } from '@/types/workout';

const timestamp = '2026-07-29T10:00:00.000Z';

const exercise = (
  id: string,
  primary: MuscleGroup[],
  secondary: MuscleGroup[] = []
): Exercise => ({
  id,
  name: id,
  defaultUnit: 'kg',
  muscleGroups: [...primary, ...secondary],
  muscleContributions: [
    ...primary.map((muscleGroup) => ({
      muscleGroup,
      role: 'primary' as const,
      coefficient: 1,
    })),
    ...secondary.map((muscleGroup) => ({
      muscleGroup,
      role: 'secondary' as const,
      coefficient: 0.5,
    })),
  ],
  source: 'custom',
  createdAt: timestamp,
  updatedAt: timestamp,
});

const namingSet = (exerciseId: string): Pick<WorkoutSet, 'exerciseId'> => ({ exerciseId });

test('assigns every workout category a distinct stable chart color', () => {
  assert.equal(WORKOUT_CATEGORY_COLORS.upper, '#4A90E2');
  assert.equal(Object.keys(WORKOUT_CATEGORY_COLORS).length, 10);
  assert.equal(new Set(Object.values(WORKOUT_CATEGORY_COLORS)).size, 10);
});

test('infers common gym-style workout names from logged muscle contributions', () => {
  const exercises = {
    bench: exercise('bench', ['chest'], ['triceps', 'front_delts']),
    row: exercise('row', ['upper_back', 'lats'], ['biceps']),
    squat: exercise('squat', ['quads', 'glutes'], ['hamstrings']),
    abs: exercise('abs', ['abs', 'obliques']),
    raise: exercise('raise', ['side_delts']),
    curl: exercise('curl', ['biceps']),
    pushdown: exercise('pushdown', ['triceps']),
  };

  assert.equal(
    inferQuickWorkoutName(
      [namingSet('bench'), namingSet('bench'), namingSet('pushdown')],
      exercises
    ),
    'Push Day'
  );
  assert.equal(
    inferQuickWorkoutName([namingSet('row'), namingSet('row'), namingSet('curl')], exercises),
    'Pull Day'
  );
  assert.equal(
    inferQuickWorkoutName([namingSet('squat'), namingSet('squat')], exercises),
    'Leg Day'
  );
  assert.equal(
    inferQuickWorkoutName([namingSet('bench'), namingSet('row')], exercises),
    'Upper Body'
  );
  assert.equal(
    inferQuickWorkoutName(
      [namingSet('bench'), namingSet('row'), namingSet('squat'), namingSet('squat')],
      exercises
    ),
    'Full Body'
  );
  assert.equal(
    inferQuickWorkoutName(
      [namingSet('raise'), namingSet('curl'), namingSet('pushdown')],
      exercises
    ),
    'Sharms'
  );
  assert.equal(inferQuickWorkoutName([namingSet('raise')], exercises), 'Shoulder Day');
  assert.equal(inferQuickWorkoutName([namingSet('curl')], exercises), 'Arm Day');
  assert.equal(
    inferQuickWorkoutName([namingSet('abs'), namingSet('abs')], exercises),
    'Core Workout'
  );
});

test('supports legacy custom exercises and ignores exercises without logged sets', () => {
  const exercises = {
    legacyPull: {
      muscleGroups: ['lats', 'biceps'] as MuscleGroup[],
    },
    unloggedLegs: exercise('unloggedLegs', ['quads', 'glutes']),
  };

  assert.equal(inferQuickWorkoutName([namingSet('legacyPull')], exercises), 'Pull Day');
  assert.equal(inferWorkoutCategory([namingSet('legacyPull')], exercises), 'pull');
});

test('falls back when logged exercises have no usable muscle data', () => {
  assert.equal(
    inferQuickWorkoutName([namingSet('unknown')], { unknown: { muscleGroups: [] } }),
    'Quick Workout'
  );
  assert.equal(
    inferWorkoutCategory([namingSet('unknown')], { unknown: { muscleGroups: [] } }),
    'other'
  );
});

const activeState = (isProgramWorkout: boolean): WorkoutState => ({
  exercises: {},
  programs: {},
  workoutDayTemplates: {},
  programExercises: {},
  workoutSessions: {
    session: {
      id: 'session',
      workoutDayTemplateId: isProgramWorkout ? 'day' : undefined,
      name: isProgramWorkout ? 'Configured Day' : 'Quick Workout',
      startedAt: timestamp,
      lastActivityAt: timestamp,
      setIds: [],
      status: 'active',
    },
  },
  workoutSets: {},
  progressionRules: {},
  activeWorkoutSessionId: 'session',
});

test('persists inferred names only for freestyle sessions', () => {
  const action = finishCurrentWorkout({
    endedAt: '2026-07-29T10:05:00.000Z',
    inferredName: 'Push Day',
  });

  const freestyle = workoutReducer(activeState(false), action);
  const programmed = workoutReducer(activeState(true), action);

  assert.equal(freestyle.workoutSessions.session.name, 'Push Day');
  assert.equal(programmed.workoutSessions.session.name, 'Configured Day');
});

test('backfills only the ten most recent unnamed freestyle workouts once', () => {
  const state = activeState(false);
  state.activeWorkoutSessionId = null;
  state.workoutSessions = {};
  state.exercises = {
    bench: exercise('bench', ['chest'], ['triceps', 'front_delts']),
  };

  for (let index = 0; index < 12; index += 1) {
    const sessionId = `quick-${index}`;
    const setId = `set-${index}`;
    const day = String(index + 1).padStart(2, '0');

    state.workoutSessions[sessionId] = {
      id: sessionId,
      name: 'Quick Workout',
      startedAt: `2026-07-${day}T10:00:00.000Z`,
      endedAt: `2026-07-${day}T10:30:00.000Z`,
      setIds: [setId],
      status: 'completed',
    };
    state.workoutSets[setId] = {
      id: setId,
      workoutSessionId: sessionId,
      exerciseId: 'bench',
      setNumber: 1,
      reps: 10,
      weight: 80,
      unit: 'kg',
      completedAt: `2026-07-${day}T10:10:00.000Z`,
    };
  }

  state.workoutSessions.named = {
    id: 'named',
    name: 'My Workout',
    startedAt: '2026-07-20T10:00:00.000Z',
    endedAt: '2026-07-20T10:30:00.000Z',
    setIds: [],
    status: 'completed',
  };
  state.workoutSessions.programmed = {
    id: 'programmed',
    workoutDayTemplateId: 'day',
    name: 'Quick Workout',
    startedAt: '2026-07-21T10:00:00.000Z',
    endedAt: '2026-07-21T10:30:00.000Z',
    setIds: [],
    status: 'completed',
  };

  assert.equal(backfillRecentQuickWorkoutNames(state), 10);
  assert.equal(state.quickWorkoutNamingVersion, QUICK_WORKOUT_NAME_BACKFILL_VERSION);
  assert.equal(state.workoutSessions['quick-0'].name, 'Quick Workout');
  assert.equal(state.workoutSessions['quick-1'].name, 'Quick Workout');
  assert.equal(state.workoutSessions['quick-2'].name, 'Push Day');
  assert.equal(state.workoutSessions['quick-11'].name, 'Push Day');
  assert.equal(state.workoutSessions.named.name, 'My Workout');
  assert.equal(state.workoutSessions.programmed.name, 'Quick Workout');

  state.workoutSessions['quick-0'].name = 'Changed after migration';
  assert.equal(backfillRecentQuickWorkoutNames(state), 0);
  assert.equal(state.workoutSessions['quick-0'].name, 'Changed after migration');
});
