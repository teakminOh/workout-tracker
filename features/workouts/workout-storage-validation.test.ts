import assert from 'node:assert/strict';
import test from 'node:test';

import { initialWorkoutState } from '@/features/workouts/seed-data';
import {
  hasStoredRecoveryData,
  validateWorkoutState,
} from '@/features/workouts/workout-storage-validation';

test('accepts the current workout state structure', () => {
  assert.equal(validateWorkoutState(initialWorkoutState), true);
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
