import assert from 'node:assert/strict';
import test from 'node:test';

import workoutReducer, {
  addSet,
  finishCurrentWorkout,
  resumeCurrentWorkout,
} from '@/features/workouts/workout-slice';
import type { WorkoutState } from '@/types/workout';

const pausedAt = '2026-07-27T10:10:00.000Z';

const createPausedState = (): WorkoutState => ({
  exercises: {
    bench: {
      id: 'bench',
      name: 'Bench Press',
      defaultUnit: 'kg',
      createdAt: '2026-07-27T10:00:00.000Z',
      updatedAt: '2026-07-27T10:00:00.000Z',
    },
  },
  programs: {},
  workoutDayTemplates: {},
  programExercises: {},
  workoutSessions: {
    session: {
      id: 'session',
      name: 'Workout',
      startedAt: '2026-07-27T10:00:00.000Z',
      lastActivityAt: '2026-07-27T10:00:00.000Z',
      pausePeriods: [{ pausedAt }],
      setIds: [],
      status: 'active',
    },
  },
  workoutSets: {},
  progressionRules: {},
  activeWorkoutSessionId: 'session',
});

const createExpiredActiveState = (): WorkoutState => {
  const state = createPausedState();
  state.workoutSessions.session.pausePeriods = [];
  state.workoutSessions.session.lastActivityAt = '2000-01-01T00:00:00.000Z';
  state.workoutSessions.session.startedAt = '2000-01-01T00:00:00.000Z';
  return state;
};

test('pauses synchronously instead of accepting a set after the inactivity deadline', () => {
  const state = workoutReducer(
    createExpiredActiveState(),
    addSet({
      exerciseId: 'bench',
      reps: 10,
      weight: 80,
    })
  );

  assert.equal(Object.keys(state.workoutSets).length, 0);
  assert.equal(state.workoutSessions.session.restTimer, undefined);
  assert.equal(
    state.workoutSessions.session.pausePeriods?.[0].pausedAt,
    '2000-01-01T00:10:00.000Z'
  );
  assert.equal(state.workoutSessions.session.pausePeriods?.[0].resumedAt, undefined);
});

test('blocks set logging and finishing while paused', () => {
  let state = createPausedState();

  state = workoutReducer(
    state,
    addSet({
      exerciseId: 'bench',
      reps: 10,
      weight: 80,
    })
  );
  state = workoutReducer(
    state,
    finishCurrentWorkout({
      endedAt: '2026-07-27T10:20:00.000Z',
    })
  );

  assert.equal(Object.keys(state.workoutSets).length, 0);
  assert.equal(state.activeWorkoutSessionId, 'session');
  assert.equal(state.workoutSessions.session.status, 'active');
});

test('allows logging again only after an explicit resume', () => {
  let state = createPausedState();
  const resumedAt = new Date().toISOString();

  state = workoutReducer(
    state,
    resumeCurrentWorkout({
      resumedAt,
    })
  );
  state = workoutReducer(
    state,
    addSet({
      exerciseId: 'bench',
      reps: 10,
      weight: 80,
    })
  );

  assert.equal(Object.keys(state.workoutSets).length, 1);
  assert.ok(state.workoutSessions.session.restTimer);
  assert.equal(
    state.workoutSessions.session.pausePeriods?.[0].resumedAt,
    resumedAt
  );
});
