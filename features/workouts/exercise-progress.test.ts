import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildExerciseProgress,
  filterExerciseProgressTrend,
  getExerciseProgressMetric,
} from '@/features/workouts/exercise-progress';
import { initialWorkoutState } from '@/features/workouts/seed-data';
import { rebuildExerciseBestSets } from '@/features/workouts/workout-best-set';
import type {
  WorkoutSession,
  WorkoutSet,
  WorkoutState,
} from '@/types/workout';

const addSession = (state: WorkoutState, session: WorkoutSession) => {
  state.workoutSessions[session.id] = session;
};

const addSet = (
  state: WorkoutState,
  sessionId: string,
  set: Omit<WorkoutSet, 'exerciseId' | 'setNumber' | 'workoutSessionId'> & {
    exerciseId?: string;
  }
) => {
  const session = state.workoutSessions[sessionId];
  if (!session) {
    throw new Error(`Missing fixture session ${sessionId}`);
  }

  state.workoutSets[set.id] = {
    exerciseId: set.exerciseId ?? 'bench-press',
    setNumber: session.setIds.length + 1,
    workoutSessionId: sessionId,
    ...set,
  };
  session.setIds.push(set.id);
};

test('builds records, trends, visible history, and a live workout entry', () => {
  const state = structuredClone(initialWorkoutState);

  addSession(state, {
    id: 'older',
    name: 'Older Strength',
    startedAt: '2026-08-01T10:00:00.000Z',
    endedAt: '2026-08-01T11:00:00.000Z',
    setIds: [],
    status: 'completed',
  });
  addSession(state, {
    id: 'hidden',
    name: 'Hidden Strength',
    startedAt: '2026-08-02T10:00:00.000Z',
    endedAt: '2026-08-02T11:00:00.000Z',
    setIds: [],
    status: 'completed',
    hiddenFromHistory: true,
  });
  addSession(state, {
    id: 'excluded',
    name: 'Excluded Strength',
    startedAt: '2026-08-03T10:00:00.000Z',
    endedAt: '2026-08-03T11:00:00.000Z',
    setIds: [],
    status: 'completed',
  });
  addSession(state, {
    id: 'discarded',
    name: 'Discarded Strength',
    startedAt: '2026-08-04T10:00:00.000Z',
    endedAt: '2026-08-04T11:00:00.000Z',
    setIds: [],
    status: 'discarded',
  });
  addSession(state, {
    id: 'active',
    name: 'Current Strength',
    startedAt: '2026-08-10T10:00:00.000Z',
    lastActivityAt: '2026-08-10T10:00:00.000Z',
    setIds: [],
    status: 'active',
  });
  state.activeWorkoutSessionId = 'active';

  addSet(state, 'older', {
    id: 'estimated',
    reps: 4,
    weight: 40,
    unit: 'kg',
    completedAt: '2026-08-01T10:10:00.000Z',
  });
  addSet(state, 'older', {
    id: 'tested',
    reps: 1,
    weight: 42,
    unit: 'kg',
    completedAt: '2026-08-01T10:15:00.000Z',
  });
  addSet(state, 'hidden', {
    id: 'hidden-best',
    reps: 2,
    weight: 45,
    unit: 'kg',
    completedAt: '2026-08-02T10:10:00.000Z',
  });
  addSet(state, 'excluded', {
    id: 'excluded-set',
    reps: 1,
    weight: 100,
    unit: 'kg',
    completedAt: '2026-08-03T10:10:00.000Z',
    excludedFromAnalytics: true,
  });
  addSet(state, 'discarded', {
    id: 'discarded-set',
    reps: 1,
    weight: 200,
    unit: 'kg',
    completedAt: '2026-08-04T10:10:00.000Z',
  });
  addSet(state, 'active', {
    id: 'live-set',
    reps: 5,
    weight: 40,
    unit: 'kg',
    completedAt: '2026-08-10T10:10:00.000Z',
  });
  rebuildExerciseBestSets(state);

  const detail = buildExerciseProgress(state, 'bench-press');

  assert.ok(detail);
  assert.equal(detail.totalWorkouts, 3);
  assert.equal(detail.totalSets, 4);
  assert.equal(detail.hasHiddenHistory, true);
  assert.equal(detail.lastTrainedAt, '2026-08-10T10:00:00.000Z');
  assert.equal(detail.metric?.kind, 'estimatedOneRepMax');
  assert.equal(detail.records.bestSet?.id, 'hidden-best');
  assert.equal(detail.records.bestEstimatedOneRepMax, 48);
  assert.equal(detail.records.testedOneRepMaxSet?.id, 'tested');
  assert.equal(detail.records.testedOneRepMax, 42);
  assert.equal(detail.records.heaviestSet?.id, 'hidden-best');
  assert.equal(detail.records.mostReps, 5);
  assert.deepEqual(
    detail.sessions.map((entry) => [
      entry.sessionId,
      entry.isCurrent,
      entry.excludedFromAnalytics,
    ]),
    [
      ['active', true, false],
      ['excluded', false, true],
      ['older', false, false],
    ]
  );
  assert.deepEqual(
    detail.trend.map((point) => [point.sessionId, point.value]),
    [
      ['older', 45.3],
      ['hidden', 48],
      ['active', 46.7],
    ]
  );
});

test('selects an adaptive chart metric for each exercise type', () => {
  const state = structuredClone(initialWorkoutState);
  const exercise = state.exercises['bench-press'];

  exercise.trainingGoal = 'strength';
  exercise.trackingMode = 'reps';
  assert.equal(getExerciseProgressMetric(exercise)?.kind, 'estimatedOneRepMax');

  exercise.trainingGoal = 'hypertrophy';
  assert.equal(getExerciseProgressMetric(exercise)?.kind, 'volume');

  exercise.trainingGoal = 'power';
  assert.equal(getExerciseProgressMetric(exercise)?.kind, 'maxLoad');

  exercise.trackingMode = 'time';
  assert.equal(getExerciseProgressMetric(exercise)?.kind, 'duration');

  exercise.trainingGoal = 'untracked';
  assert.equal(getExerciseProgressMetric(exercise), null);
});

test('normalizes mixed units and bodyweight loads for displayed records', () => {
  const state = structuredClone(initialWorkoutState);
  state.exercises['bench-press'].defaultUnit = 'lb';
  addSession(state, {
    id: 'mixed',
    name: 'Mixed Units',
    startedAt: '2026-08-01T10:00:00.000Z',
    endedAt: '2026-08-01T11:00:00.000Z',
    setIds: [],
    status: 'completed',
  });
  addSet(state, 'mixed', {
    id: 'kilogram-set',
    reps: 1,
    weight: 45.359237,
    unit: 'kg',
    completedAt: '2026-08-01T10:10:00.000Z',
  });
  addSet(state, 'mixed', {
    id: 'bodyweight-set',
    exerciseId: 'pull-up',
    reps: 1,
    weight: 80,
    bodyweightKg: 80,
    addedWeight: 20,
    unit: 'bodyweight',
    completedAt: '2026-08-01T10:15:00.000Z',
  });
  rebuildExerciseBestSets(state);

  const mixed = buildExerciseProgress(state, 'bench-press');
  const bodyweight = buildExerciseProgress(state, 'pull-up');

  assert.ok(mixed);
  assert.equal(mixed.records.bestEstimatedOneRepMax, 100);
  assert.equal(mixed.records.heaviestLoad, 100);
  assert.ok(bodyweight);
  assert.equal(bodyweight.records.bestEstimatedOneRepMax, 100);
  assert.equal(bodyweight.records.heaviestLoad, 100);
});

test('tracks duration records and keeps untracked history without PR claims', () => {
  const state = structuredClone(initialWorkoutState);
  const exercise = state.exercises['bench-press'];
  exercise.trackingMode = 'time';
  addSession(state, {
    id: 'timed',
    name: 'Timed Work',
    startedAt: '2026-08-01T10:00:00.000Z',
    endedAt: '2026-08-01T11:00:00.000Z',
    setIds: [],
    status: 'completed',
  });
  addSet(state, 'timed', {
    id: 'timed-1',
    durationSeconds: 30,
    weight: 0,
    unit: 'kg',
    completedAt: '2026-08-01T10:10:00.000Z',
  });
  addSet(state, 'timed', {
    id: 'timed-2',
    durationSeconds: 45,
    weight: 0,
    unit: 'kg',
    completedAt: '2026-08-01T10:15:00.000Z',
  });

  const timed = buildExerciseProgress(state, 'bench-press');
  assert.ok(timed);
  assert.equal(timed.metric?.kind, 'duration');
  assert.equal(timed.records.longestDurationSeconds, 45);
  assert.equal(timed.records.totalDurationSeconds, 75);
  assert.equal(timed.trend[0].value, 45);

  exercise.trainingGoal = 'untracked';
  const untracked = buildExerciseProgress(state, 'bench-press');
  assert.ok(untracked);
  assert.equal(untracked.metric, null);
  assert.equal(untracked.totalWorkouts, 1);
  assert.equal(untracked.totalSets, 2);
  assert.equal(untracked.records.longestDurationSeconds, undefined);
  assert.equal(untracked.sessions.length, 1);
});

test('only aggregates sets matching the exercise current tracking mode', () => {
  const state = structuredClone(initialWorkoutState);
  const exercise = state.exercises['bench-press'];

  ['reps-1', 'reps-2', 'timed'].forEach((sessionId, index) => {
    addSession(state, {
      id: sessionId,
      name: 'Tracking Change',
      startedAt: `2026-08-0${index + 1}T10:00:00.000Z`,
      endedAt: `2026-08-0${index + 1}T11:00:00.000Z`,
      setIds: [],
      status: 'completed',
    });
  });
  addSet(state, 'reps-1', {
    id: 'reps-set-1',
    reps: 8,
    weight: 40,
    unit: 'kg',
    completedAt: '2026-08-01T10:10:00.000Z',
  });
  addSet(state, 'reps-2', {
    id: 'reps-set-2',
    reps: 6,
    weight: 45,
    unit: 'kg',
    completedAt: '2026-08-02T10:10:00.000Z',
  });
  addSet(state, 'timed', {
    id: 'timed-set',
    durationSeconds: 45,
    weight: 0,
    unit: 'kg',
    completedAt: '2026-08-03T10:10:00.000Z',
  });
  rebuildExerciseBestSets(state);

  exercise.trackingMode = 'time';
  const timed = buildExerciseProgress(state, 'bench-press');
  assert.ok(timed);
  assert.equal(timed.totalWorkouts, 3);
  assert.equal(timed.totalSets, 3);
  assert.deepEqual(timed.trend.map((point) => point.sessionId), ['timed']);
  assert.equal(timed.records.longestDurationSeconds, 45);
  assert.equal(timed.records.mostReps, undefined);
  assert.equal(timed.sessions[0].primaryMetricValue, 45);
  assert.equal(timed.sessions[1].primaryMetricValue, undefined);
  assert.equal(timed.sessions[2].primaryMetricValue, undefined);

  exercise.trackingMode = 'reps';
  const reps = buildExerciseProgress(state, 'bench-press');
  assert.ok(reps);
  assert.deepEqual(
    reps.trend.map((point) => point.sessionId),
    ['reps-1', 'reps-2']
  );
  assert.equal(reps.records.longestDurationSeconds, undefined);
  assert.equal(reps.records.mostReps, 8);
});

test('reports hidden history separately from a never-used exercise', () => {
  const state = structuredClone(initialWorkoutState);
  addSession(state, {
    id: 'hidden-only',
    name: 'Hidden Workout',
    startedAt: '2026-08-01T10:00:00.000Z',
    endedAt: '2026-08-01T11:00:00.000Z',
    setIds: [],
    status: 'completed',
    hiddenFromHistory: true,
  });
  addSet(state, 'hidden-only', {
    id: 'hidden-set',
    reps: 5,
    weight: 40,
    unit: 'kg',
    completedAt: '2026-08-01T10:10:00.000Z',
  });
  rebuildExerciseBestSets(state);

  const hidden = buildExerciseProgress(state, 'bench-press');
  const unused = buildExerciseProgress(state, 'squat');

  assert.ok(hidden);
  assert.equal(hidden.hasHiddenHistory, true);
  assert.equal(hidden.sessions.length, 0);
  assert.equal(hidden.totalSets, 1);
  assert.equal(hidden.trend.length, 1);
  assert.ok(unused);
  assert.equal(unused.hasHiddenHistory, false);
  assert.equal(unused.sessions.length, 0);
  assert.equal(unused.totalSets, 0);
});

test('filters trend points by inclusive rolling ranges', () => {
  const points = [
    {
      sessionId: 'outside',
      dateKey: '2026-08-03',
      dateLabel: '3 Aug',
      isCurrent: false,
      value: 40,
    },
    {
      sessionId: 'boundary',
      dateKey: '2026-08-04',
      dateLabel: '4 Aug',
      isCurrent: false,
      value: 42,
    },
    {
      sessionId: 'today',
      dateKey: '2026-08-10',
      dateLabel: 'Now',
      isCurrent: true,
      value: 45,
    },
  ];

  assert.deepEqual(
    filterExerciseProgressTrend(points, '7d', new Date(2026, 7, 10, 12)).map(
      (point) => point.sessionId
    ),
    ['boundary', 'today']
  );
  assert.equal(filterExerciseProgressTrend(points, 'all').length, 3);
});

test('returns an empty detail for an unused exercise and null for a missing one', () => {
  const state = structuredClone(initialWorkoutState);
  const empty = buildExerciseProgress(state, 'bench-press');

  assert.ok(empty);
  assert.equal(empty.totalWorkouts, 0);
  assert.equal(empty.totalSets, 0);
  assert.equal(empty.hasHiddenHistory, false);
  assert.deepEqual(empty.sessions, []);
  assert.deepEqual(empty.trend, []);
  assert.equal(buildExerciseProgress(state, 'missing'), null);
});
