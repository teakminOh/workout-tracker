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
