import assert from 'node:assert/strict';
import test from 'node:test';

import { initialWorkoutState } from '@/features/workouts/seed-data';
import workoutReducer, {
  deleteCompletedWorkout,
  markWorkoutHealthConnectSynced,
  replaceCompletedWorkout,
} from '@/features/workouts/workout-slice';
import { validateWorkoutState } from '@/features/workouts/workout-storage-validation';
import type { WorkoutState } from '@/types/workout';

const makeState = (): { state: WorkoutState; exerciseId: string } => {
  const state = structuredClone(initialWorkoutState);
  const exerciseId = Object.keys(state.exercises)[0];
  state.workoutSessions.session = {
    id: 'session', name: 'Old workout', startedAt: '2026-08-10T10:00:00.000Z',
    endedAt: '2026-08-10T11:00:00.000Z', setIds: ['set'], status: 'completed',
    contentRevision: 1, healthConnectSyncVersion: 1, healthConnectSyncedAt: '2026-08-10T11:01:00.000Z',
  };
  state.workoutSets.set = {
    id: 'set', workoutSessionId: 'session', exerciseId, setNumber: 1,
    reps: 5, weight: 100, unit: 'kg', completedAt: '2026-08-10T10:30:00.000Z',
  };
  return { state, exerciseId };
};

test('atomically replaces a completed workout and invalidates its sync revision', () => {
  const { state, exerciseId } = makeState();
  const next = workoutReducer(state, replaceCompletedWorkout({
    sessionId: 'session', name: 'Corrected workout', notes: 'Strong day',
    startedAt: '2026-08-09T09:00:00.000Z', endedAt: '2026-08-09T10:00:00.000Z',
    activeCalories: 200,
    sets: [
      { id: 'set', exerciseId, reps: 6, weight: 102.5, unit: 'kg', completedAt: '2026-08-09T09:20:00.000Z' },
      { exerciseId, reps: 5, weight: 102.5, unit: 'kg', completedAt: '2026-08-09T09:40:00.000Z' },
    ],
  }));
  assert.equal(next.workoutSessions.session.name, 'Corrected workout');
  assert.equal(next.workoutSessions.session.notes, 'Strong day');
  assert.equal(next.workoutSessions.session.contentRevision, 2);
  assert.equal(next.workoutSessions.session.setIds.length, 2);
  assert.deepEqual(next.workoutSessions.session.setIds.map((id) => next.workoutSets[id].setNumber), [1, 2]);
  assert.equal(validateWorkoutState(next), true);

  const stale = workoutReducer(next, markWorkoutHealthConnectSynced({ sessionId: 'session', revision: 1, syncedAt: '2026-08-09T10:01:00.000Z' }));
  assert.equal(stale.workoutSessions.session.healthConnectSyncVersion, 1);
  const synced = workoutReducer(next, markWorkoutHealthConnectSynced({ sessionId: 'session', revision: 2, syncedAt: '2026-08-09T10:01:00.000Z' }));
  assert.equal(synced.workoutSessions.session.healthConnectSyncVersion, 2);
});

test('permanently deletes a completed workout and queues Health Connect cleanup', () => {
  const { state } = makeState();
  const next = workoutReducer(state, deleteCompletedWorkout({ sessionId: 'session' }));
  assert.equal(next.workoutSessions.session, undefined);
  assert.equal(next.workoutSets.set, undefined);
  assert.equal(typeof next.pendingHealthConnectWorkoutDeletions?.session, 'string');
  assert.equal(validateWorkoutState(next), true);
});
