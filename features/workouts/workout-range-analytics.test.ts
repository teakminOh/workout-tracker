import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateWorkoutRangeAnalytics,
  filterPointsToWorkoutRange,
} from '@/features/workouts/workout-range-analytics';
import type { Exercise, WorkoutSession, WorkoutSet } from '@/types/workout';

const exercise: Exercise = {
  id: 'bench',
  name: 'Bench',
  defaultUnit: 'kg',
  trainingGoal: 'strength',
  muscleContributions: [
    { muscleGroup: 'chest', role: 'primary', coefficient: 1 },
    { muscleGroup: 'triceps', role: 'secondary', coefficient: 0.5 },
  ],
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
};

const session = (
  id: string,
  startedAt: string,
  activeCalories?: number
): WorkoutSession => ({
  id,
  name: 'Push Day',
  startedAt,
  endedAt: new Date(new Date(startedAt).getTime() + 60 * 60 * 1000).toISOString(),
  setIds: [`${id}-set`],
  status: 'completed',
  activeCalories,
});

const set = (sessionId: string): WorkoutSet => ({
  id: `${sessionId}-set`,
  workoutSessionId: sessionId,
  exerciseId: exercise.id,
  setNumber: 1,
  reps: 10,
  weight: 80,
  unit: 'kg',
  completedAt: '2026-07-29T10:10:00.000Z',
});

test('uses inclusive rolling ranges and aggregates workout metrics', () => {
  const sessions = [
    session('inside', '2026-07-23T09:00:00.000Z', 300),
    session('today', '2026-07-29T09:00:00.000Z'),
    session('outside', '2026-07-22T09:00:00.000Z', 200),
  ];
  sessions[0].pausePeriods = [
    {
      pausedAt: '2026-07-23T09:15:00.000Z',
      resumedAt: '2026-07-23T09:45:00.000Z',
    },
  ];
  const workoutSets = Object.fromEntries(sessions.map((item) => [item.setIds[0], set(item.id)]));
  const result = calculateWorkoutRangeAnalytics({
    range: '7d',
    sessions,
    workoutSets,
    exercises: { bench: exercise },
    programExercises: {},
    now: new Date('2026-07-29T12:00:00'),
  });

  assert.equal(result.startDateKey, '2026-07-23');
  assert.equal(result.endDateKey, '2026-07-29');
  assert.equal(result.workouts, 2);
  assert.equal(result.sets, 2);
  assert.equal(result.durationSeconds, 5400);
  assert.equal(result.workoutCalories, 300);
  assert.equal(result.workoutsWithCalories, 1);
  assert.equal(result.buckets.length, 7);
  assert.equal(result.buckets.reduce((total, bucket) => total + bucket.workouts, 0), 2);
  assert.equal(result.buckets.reduce((total, bucket) => total + bucket.sets, 0), 2);
  assert.equal(result.buckets.filter((bucket) => bucket.sets === 0).length, 5);
  assert.deepEqual(
    result.buckets
      .filter((bucket) => bucket.sets > 0)
      .map(({ key, sets: bucketSets, segments }) => ({ key, sets: bucketSets, segments })),
    [
      {
        key: '2026-07-23',
        sets: 1,
        segments: [{ category: 'push', label: 'Push', sets: 1 }],
      },
      {
        key: '2026-07-29',
        sets: 1,
        segments: [{ category: 'push', label: 'Push', sets: 1 }],
      },
    ]
  );
  assert.deepEqual(
    result.muscleGroups.map(({ muscleGroup, sets: setCount }) => [muscleGroup, setCount]),
    [
      ['chest', 2],
      ['triceps', 1],
    ]
  );
  assert.equal(result.focus.dominant?.goal, 'strength');
});

test('filters dated trend points to the selected workout range', () => {
  const analytics = calculateWorkoutRangeAnalytics({
    range: '7d',
    sessions: [],
    workoutSets: {},
    exercises: {},
    programExercises: {},
    now: new Date('2026-07-29T12:00:00'),
  });

  assert.deepEqual(
    filterPointsToWorkoutRange(
      [
        { dateKey: '2026-07-22', value: 1 },
        { dateKey: '2026-07-23', value: 2 },
        { dateKey: '2026-07-29', value: 3 },
        { dateKey: '2026-07-30', value: 4 },
      ],
      analytics
    ),
    [
      { dateKey: '2026-07-23', value: 2 },
      { dateKey: '2026-07-29', value: 3 },
    ]
  );
});

test('uses weekly, monthly, and adaptive all-time buckets', () => {
  const recent = session('recent', '2026-07-29T09:00:00.000Z');
  const old = session('old', '2023-01-05T09:00:00.000Z');
  const workoutSets = {
    [recent.setIds[0]]: set(recent.id),
    [old.setIds[0]]: set(old.id),
  };
  const input = {
    sessions: [recent, old],
    workoutSets,
    exercises: { bench: exercise },
    programExercises: {},
    now: new Date('2026-07-29T12:00:00'),
  };

  assert.equal(calculateWorkoutRangeAnalytics({ ...input, range: '30d' }).buckets.length, 5);
  assert.ok(calculateWorkoutRangeAnalytics({ ...input, range: '1y' }).buckets.length >= 12);
  assert.ok(
    calculateWorkoutRangeAnalytics({ ...input, range: 'all' }).buckets.every(
      (bucket) => bucket.key.length === 4
    )
  );
});

test('stacks set-weighted splits from programmed and custom workouts in one time bucket', () => {
  const legs: Exercise = {
    ...exercise,
    id: 'custom-legs',
    name: 'My Lower Movement',
    source: 'custom',
    muscleContributions: [
      { muscleGroup: 'quads', role: 'primary', coefficient: 1 },
      { muscleGroup: 'glutes', role: 'secondary', coefficient: 0.5 },
    ],
  };
  const pushSession = session('push', '2026-07-28T09:00:00.000Z');
  pushSession.setIds.push('push-set-2');
  const legSession = session('legs', '2026-07-29T09:00:00.000Z');
  legSession.name = 'Configured Day A';
  legSession.workoutDayTemplateId = 'day-a';
  const legSet = set(legSession.id);
  legSet.exerciseId = legs.id;

  const result = calculateWorkoutRangeAnalytics({
    range: '30d',
    sessions: [legSession, pushSession],
    workoutSets: {
      [pushSession.setIds[0]]: set(pushSession.id),
      'push-set-2': {
        ...set(pushSession.id),
        id: 'push-set-2',
        setNumber: 2,
      },
      [legSession.setIds[0]]: legSet,
    },
    exercises: { bench: exercise, [legs.id]: legs },
    programExercises: {},
    now: new Date('2026-07-29T12:00:00'),
  });

  const activeBucket = result.buckets.find((bucket) => bucket.sets > 0);
  assert.equal(activeBucket?.workouts, 2);
  assert.equal(activeBucket?.sets, 3);
  assert.deepEqual(activeBucket?.segments, [
    { category: 'push', label: 'Push', sets: 2 },
    { category: 'legs', label: 'Legs', sets: 1 },
  ]);
});

test('keeps zero-set legacy workouts out of the visible split segments', () => {
  const empty = session('empty', '2026-07-29T09:00:00.000Z');
  empty.setIds = [];

  const result = calculateWorkoutRangeAnalytics({
    range: '7d',
    sessions: [empty],
    workoutSets: {},
    exercises: {},
    programExercises: {},
    now: new Date('2026-07-29T12:00:00'),
  });

  assert.equal(result.workouts, 1);
  assert.equal(result.sets, 0);
  assert.equal(result.buckets.length, 7);
  assert.ok(result.buckets.every((bucket) => bucket.sets === 0));
  assert.ok(result.buckets.every((bucket) => bucket.segments.length === 0));
});
