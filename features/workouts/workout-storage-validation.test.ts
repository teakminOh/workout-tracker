import assert from 'node:assert/strict';
import test from 'node:test';

import { initialWorkoutState } from '@/features/workouts/seed-data';
import { removeRetiredWorkoutStateFields } from '@/features/workouts/workout-storage-migrations';
import {
  hasStoredRecoveryData,
  validateWorkoutState,
} from '@/features/workouts/workout-storage-validation';

test('accepts the current workout state structure', () => {
  assert.equal(validateWorkoutState(initialWorkoutState), true);
});

test('accepts legacy achievement data and removes it during migration', () => {
  const state = structuredClone(initialWorkoutState) as typeof initialWorkoutState & {
    earnedAchievementIds?: string[];
  };
  state.earnedAchievementIds = ['first-workout', 'streak-7'];

  assert.equal(validateWorkoutState(state), true);
  const migrated = removeRetiredWorkoutStateFields(state);
  assert.equal('earnedAchievementIds' in migrated, false);
});

test('validates optional daily activity goals', () => {
  const state = structuredClone(initialWorkoutState);
  state.profile = { dailyStepGoal: 10_000, dailyActiveCalorieGoal: 500 };
  assert.equal(validateWorkoutState(state), true);

  state.profile.dailyActiveCalorieGoal = Number.NaN;
  assert.equal(validateWorkoutState(state), false);
});

test('accepts legacy workout state without the best-set cache', () => {
  const state = structuredClone(initialWorkoutState);

  delete state.exerciseBestSets;
  delete state.exerciseBestSetCalculationVersion;

  assert.equal(validateWorkoutState(state), true);
});

test('validates best-set cache references', () => {
  const state = structuredClone(initialWorkoutState);
  state.workoutSessions.session = {
    id: 'session',
    name: 'Workout',
    startedAt: '2026-07-27T10:00:00.000Z',
    endedAt: '2026-07-27T11:00:00.000Z',
    setIds: ['best', 'tested'],
    status: 'completed',
  };
  state.workoutSets.best = {
    id: 'best',
    workoutSessionId: 'session',
    exerciseId: 'bench-press',
    setNumber: 1,
    reps: 4,
    weight: 40,
    unit: 'kg',
    completedAt: '2026-07-27T10:10:00.000Z',
  };
  state.workoutSets.tested = {
    id: 'tested',
    workoutSessionId: 'session',
    exerciseId: 'bench-press',
    setNumber: 2,
    reps: 1,
    weight: 42,
    unit: 'kg',
    completedAt: '2026-07-27T10:15:00.000Z',
  };
  state.exerciseBestSets = {
    'bench-press': {
      bestSetId: 'best',
      testedOneRepMaxSetId: 'tested',
    },
  };

  assert.equal(validateWorkoutState(state), true);

  state.exerciseBestSets['bench-press'].testedOneRepMaxSetId = 'best';
  assert.equal(validateWorkoutState(state), false);

  state.exerciseBestSets['bench-press'].testedOneRepMaxSetId = 'tested';
  state.exerciseBestSets['bench-press'].bestSetId = 'missing';
  assert.equal(validateWorkoutState(state), false);
});

test('rejects a session that references a missing set', () => {
  const state = structuredClone(initialWorkoutState);
  state.workoutSessions.session = {
    id: 'session',
    name: 'Workout',
    startedAt: '2026-07-27T10:00:00.000Z',
    setIds: ['missing-set'],
    status: 'completed',
  };

  assert.equal(validateWorkoutState(state), false);
});

test('rejects an active-session id that does not exist', () => {
  const state = structuredClone(initialWorkoutState);
  state.activeWorkoutSessionId = 'missing-session';

  assert.equal(validateWorkoutState(state), false);
});

test('validates persisted rest timers against their source set', () => {
  const state = structuredClone(initialWorkoutState);
  state.workoutSessions.active = {
    id: 'active',
    name: 'Workout',
    startedAt: '2026-08-11T10:00:00.000Z',
    setIds: ['source-set'],
    status: 'active',
    restTimer: {
      sourceSetId: 'source-set',
      exerciseId: 'bench-press',
      startedAt: '2026-08-11T10:05:00.000Z',
      endsAt: '2026-08-11T10:06:30.000Z',
    },
  };
  state.workoutSets['source-set'] = {
    id: 'source-set',
    workoutSessionId: 'active',
    exerciseId: 'bench-press',
    setNumber: 1,
    reps: 5,
    weight: 40,
    unit: 'kg',
    completedAt: '2026-08-11T10:05:00.000Z',
  };
  state.activeWorkoutSessionId = 'active';

  assert.equal(validateWorkoutState(state), true);

  state.workoutSessions.active.restTimer!.sourceSetId = 'missing';
  assert.equal(validateWorkoutState(state), false);

  state.workoutSessions.active.restTimer!.sourceSetId = 'source-set';
  state.workoutSessions.active.restTimer!.exerciseId = 'squat';
  assert.equal(validateWorkoutState(state), false);
});

test('detects recovery data even when every stored snapshot is invalid', () => {
  assert.equal(
    hasStoredRecoveryData([
      ['recovery-0', '{broken'],
      ['recovery-1', null],
      ['recovery-2', ''],
    ]),
    true
  );
  assert.equal(
    hasStoredRecoveryData([
      ['recovery-0', null],
      ['recovery-1', null],
    ]),
    false
  );
});

test('rejects malformed entities in every normalized collection', () => {
  const collectionFixtures = [
    ['exercises', 'exercise'],
    ['programs', 'program'],
    ['workoutDayTemplates', 'template'],
    ['programExercises', 'program-exercise'],
    ['workoutSessions', 'session'],
    ['workoutSets', 'set'],
    ['progressionRules', 'rule'],
  ] as const;

  collectionFixtures.forEach(([collection, id]) => {
    const state = structuredClone(initialWorkoutState) as unknown as Record<
      string,
      unknown
    >;
    (state[collection] as Record<string, unknown>)[id] = null;
    assert.equal(validateWorkoutState(state), false, collection);
  });
});

test('requires Health Connect sync metadata to be complete', () => {
  const state = structuredClone(initialWorkoutState);
  state.workoutSessions.session = {
    id: 'session',
    name: 'Workout',
    startedAt: '2026-07-27T10:00:00.000Z',
    endedAt: '2026-07-27T11:00:00.000Z',
    setIds: [],
    status: 'completed',
    healthConnectSyncVersion: 1,
  };

  assert.equal(validateWorkoutState(state), false);
  state.workoutSessions.session.healthConnectSyncedAt = '2026-07-27T11:01:00.000Z';
  assert.equal(validateWorkoutState(state), true);
});
