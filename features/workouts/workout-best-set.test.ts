import assert from 'node:assert/strict';
import test from 'node:test';

import { initialWorkoutState } from '@/features/workouts/seed-data';
import {
  ensureCurrentExerciseBestSets,
  EXERCISE_BEST_SET_CALCULATION_VERSION,
  considerWorkoutSetForExerciseBests,
} from '@/features/workouts/workout-best-set';
import {
  getEstimatedOneRepMax,
  getEstimatedOneRepMaxKg,
} from '@/features/workouts/workout-selector-helpers';
import { selectActiveSessionExerciseReferences } from '@/features/workouts/workout-selectors';
import workoutReducer, {
  addSet,
  clearCurrentWorkout,
  deleteSet,
  startFreestyleWorkoutSession,
  updateSet,
} from '@/features/workouts/workout-slice';
import type { RootState } from '@/store';
import type { WorkoutSet, WorkoutState } from '@/types/workout';

const completedAt = '2026-07-27T10:10:00.000Z';

const addFixtureSet = (
  state: WorkoutState,
  set: Pick<WorkoutSet, 'id' | 'reps' | 'weight'> &
    Partial<Omit<WorkoutSet, 'id' | 'reps' | 'weight'>>
) => {
  const workoutSessionId = set.workoutSessionId ?? 'completed-session';
  const session = state.workoutSessions[workoutSessionId];

  if (!session) {
    throw new Error(`Missing fixture session ${workoutSessionId}`);
  }

  state.workoutSets[set.id] = {
    workoutSessionId,
    exerciseId: 'bench-press',
    setNumber: session.setIds.length + 1,
    unit: 'kg',
    completedAt,
    ...set,
  };
  session.setIds.push(set.id);
};

test('calculates e1RM from external, pound, and bodyweight loads', () => {
  assert.equal(getEstimatedOneRepMax({ reps: 1, weight: 50, unit: 'kg' }), 50);
  assert.equal(getEstimatedOneRepMax({ reps: 4, weight: 40, unit: 'kg' }), 40 * (1 + 4 / 30));
  assert.equal(
    getEstimatedOneRepMax({
      reps: 1,
      weight: 80,
      bodyweightKg: 80,
      addedWeight: 20,
      unit: 'bodyweight',
    }),
    100
  );
  assert.ok(
    Math.abs(
      getEstimatedOneRepMaxKg({ reps: 1, weight: 100, unit: 'lb' }) -
        45.359237
    ) < 0.000001
  );
});

test('backfills one all-time e1RM winner and retains a distinct tested 1RM', () => {
  const state = structuredClone(initialWorkoutState);
  state.workoutSessions['completed-session'] = {
    id: 'completed-session',
    name: 'Strength',
    startedAt: '2026-07-27T10:00:00.000Z',
    endedAt: '2026-07-27T11:00:00.000Z',
    setIds: [],
    status: 'completed',
  };
  state.workoutSessions['discarded-session'] = {
    id: 'discarded-session',
    name: 'Discarded',
    startedAt: '2026-07-28T10:00:00.000Z',
    endedAt: '2026-07-28T11:00:00.000Z',
    setIds: [],
    status: 'discarded',
  };

  addFixtureSet(state, { id: 'volume-set', reps: 12, weight: 20 });
  addFixtureSet(state, { id: 'estimated-best', reps: 4, weight: 40 });
  addFixtureSet(state, { id: 'tested-best', reps: 1, weight: 42 });
  addFixtureSet(state, {
    id: 'excluded-set',
    reps: 1,
    weight: 100,
    excludedFromAnalytics: true,
  });
  addFixtureSet(state, {
    id: 'discarded-set',
    reps: 1,
    weight: 120,
    workoutSessionId: 'discarded-session',
  });

  delete state.exerciseBestSets;
  delete state.exerciseBestSetCalculationVersion;

  assert.equal(ensureCurrentExerciseBestSets(state), true);
  assert.deepEqual(state.exerciseBestSets?.['bench-press'], {
    bestSetId: 'estimated-best',
    testedOneRepMaxSetId: 'tested-best',
  });
  assert.equal(
    state.exerciseBestSetCalculationVersion,
    EXERCISE_BEST_SET_CALCULATION_VERSION
  );
  assert.equal(ensureCurrentExerciseBestSets(state), false);
});

test('updates a current cache incrementally when a better set is logged', () => {
  const state = structuredClone(initialWorkoutState);
  state.workoutSessions['completed-session'] = {
    id: 'completed-session',
    name: 'Strength',
    startedAt: '2026-07-27T10:00:00.000Z',
    endedAt: '2026-07-27T11:00:00.000Z',
    setIds: [],
    status: 'completed',
  };
  addFixtureSet(state, { id: 'old-best', reps: 1, weight: 42 });
  delete state.exerciseBestSets;
  delete state.exerciseBestSetCalculationVersion;
  ensureCurrentExerciseBestSets(state);

  addFixtureSet(state, { id: 'new-best', reps: 4, weight: 40 });
  assert.equal(ensureCurrentExerciseBestSets(state), false);
  assert.deepEqual(state.exerciseBestSets?.['bench-press'], {
    bestSetId: 'old-best',
    testedOneRepMaxSetId: 'old-best',
  });

  considerWorkoutSetForExerciseBests(state, 'new-best');
  assert.deepEqual(state.exerciseBestSets?.['bench-press'], {
    bestSetId: 'new-best',
    testedOneRepMaxSetId: 'old-best',
  });
});

test('shows the all-time winner while keeping the most recent workout as the prefill', () => {
  const state = structuredClone(initialWorkoutState);
  state.workoutSessions['older-session'] = {
    id: 'older-session',
    name: 'Older Strength',
    startedAt: '2026-07-20T10:00:00.000Z',
    endedAt: '2026-07-20T11:00:00.000Z',
    setIds: [],
    status: 'completed',
  };
  state.workoutSessions['completed-session'] = {
    id: 'completed-session',
    name: 'Latest Strength',
    startedAt: '2026-07-27T10:00:00.000Z',
    endedAt: '2026-07-27T11:00:00.000Z',
    setIds: [],
    status: 'completed',
  };
  state.workoutSessions.active = {
    id: 'active',
    name: 'Quick Workout',
    startedAt: '2026-07-28T10:00:00.000Z',
    lastActivityAt: '2026-07-28T10:00:00.000Z',
    setIds: [],
    exerciseIds: ['bench-press'],
    status: 'active',
  };
  state.activeWorkoutSessionId = 'active';

  addFixtureSet(state, {
    id: 'all-time-best',
    reps: 4,
    weight: 40,
    workoutSessionId: 'older-session',
  });
  addFixtureSet(state, {
    id: 'tested-best',
    reps: 1,
    weight: 42,
    workoutSessionId: 'older-session',
  });
  addFixtureSet(state, { id: 'latest-set', reps: 12, weight: 20 });
  delete state.exerciseBestSets;
  delete state.exerciseBestSetCalculationVersion;
  ensureCurrentExerciseBestSets(state);

  const references = selectActiveSessionExerciseReferences({ workout: state } as RootState);

  assert.equal(references.length, 1);
  assert.equal(references[0].setsLabel, '20kg x 12 reps');
  assert.equal(
    references[0].bestSetLabel,
    '40kg x 4 reps · est. 1RM 45kg'
  );
  assert.equal(references[0].testedOneRepMaxLabel, '42kg');
  assert.deepEqual(references[0].suggestedSets, [
    {
      reps: 12,
      weight: 20,
      bodyweightKg: undefined,
      addedWeight: undefined,
      unit: 'kg',
    },
  ]);
});

test('active set add, edit, delete, and discard keep the persisted winners current', () => {
  let state = workoutReducer(undefined, { type: 'test/init' });

  state = workoutReducer(state, startFreestyleWorkoutSession());
  state = workoutReducer(
    state,
    addSet({ exerciseId: 'bench-press', reps: 1, weight: 42 })
  );

  const sessionId = state.activeWorkoutSessionId;
  assert.ok(sessionId);
  const testedSetId = state.workoutSessions[sessionId].setIds[0];
  assert.deepEqual(state.exerciseBestSets?.['bench-press'], {
    bestSetId: testedSetId,
    testedOneRepMaxSetId: testedSetId,
  });

  state = workoutReducer(
    state,
    addSet({ exerciseId: 'bench-press', reps: 4, weight: 40 })
  );
  const estimatedSetId = state.workoutSessions[sessionId].setIds[1];
  assert.deepEqual(state.exerciseBestSets?.['bench-press'], {
    bestSetId: estimatedSetId,
    testedOneRepMaxSetId: testedSetId,
  });

  state = workoutReducer(
    state,
    updateSet({ setId: estimatedSetId, reps: 2, weight: 20 })
  );
  assert.deepEqual(state.exerciseBestSets?.['bench-press'], {
    bestSetId: testedSetId,
    testedOneRepMaxSetId: testedSetId,
  });

  state = workoutReducer(state, deleteSet({ setId: testedSetId }));
  assert.deepEqual(state.exerciseBestSets?.['bench-press'], {
    bestSetId: estimatedSetId,
  });

  state = workoutReducer(state, clearCurrentWorkout());
  assert.equal(state.exerciseBestSets?.['bench-press'], undefined);
});
