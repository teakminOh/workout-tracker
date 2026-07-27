import assert from 'node:assert/strict';
import test from 'node:test';

import { calculateWorkoutActiveCalories } from '@/features/workouts/workout-calories';
import type { Exercise } from '@/types/workout';

const startedAt = '2026-07-27T10:00:00.000Z';

const exercise = (overrides: Partial<Exercise> = {}): Exercise => ({
  id: 'bench',
  name: 'Bench Press',
  defaultUnit: 'kg',
  trainingGoal: 'strength',
  createdAt: startedAt,
  updatedAt: startedAt,
  ...overrides,
});

test('estimates repetition work and recovery as active calories', () => {
  const bench = exercise();

  assert.equal(
    calculateWorkoutActiveCalories({
      bodyweightKg: 80,
      startedAt,
      endedAt: '2026-07-27T10:02:00.000Z',
      exercises: { bench },
      sets: [
        {
          exerciseId: bench.id,
          reps: 10,
          completedAt: '2026-07-27T10:01:00.000Z',
        },
      ],
    }),
    7
  );
});

test('uses recorded duration and the compound power MET cap', () => {
  const jump = exercise({
    id: 'jump',
    trainingGoal: 'power',
    muscleGroups: ['quads', 'glutes', 'calves'],
  });

  assert.equal(
    calculateWorkoutActiveCalories({
      bodyweightKg: 80,
      startedAt,
      endedAt: '2026-07-27T10:01:00.000Z',
      exercises: { jump },
      sets: [
        {
          exerciseId: jump.id,
          durationSeconds: 60,
          completedAt: '2026-07-27T10:01:00.000Z',
        },
      ],
    }),
    10
  );
});

test('caps set work to the time available before its completion', () => {
  const bench = exercise();

  assert.equal(
    calculateWorkoutActiveCalories({
      bodyweightKg: 80,
      startedAt,
      endedAt: '2026-07-27T10:01:00.000Z',
      exercises: { bench },
      sets: [
        {
          exerciseId: bench.id,
          durationSeconds: 600,
          completedAt: '2026-07-27T10:01:00.000Z',
        },
      ],
    }),
    7
  );
});

test('caps recovery before and after a set at ten minutes each', () => {
  const bench = exercise();

  assert.equal(
    calculateWorkoutActiveCalories({
      bodyweightKg: 80,
      startedAt,
      endedAt: '2026-07-27T12:00:00.000Z',
      exercises: { bench },
      sets: [
        {
          exerciseId: bench.id,
          reps: 10,
          completedAt: '2026-07-27T11:00:00.000Z',
        },
      ],
    }),
    33
  );
});

test('excludes pauses and treats recovery on either side as separate active stretches', () => {
  const bench = exercise();

  assert.equal(
    calculateWorkoutActiveCalories({
      bodyweightKg: 80,
      startedAt,
      endedAt: '2026-07-27T10:25:00.000Z',
      exercises: { bench },
      pausePeriods: [
        {
          pausedAt: '2026-07-27T10:10:00.000Z',
          resumedAt: '2026-07-27T10:20:00.000Z',
        },
      ],
      sets: [
        {
          exerciseId: bench.id,
          reps: 10,
          completedAt: '2026-07-27T10:25:00.000Z',
        },
      ],
    }),
    25
  );
});

test('requires a valid bodyweight and safe session boundaries', () => {
  assert.equal(
    calculateWorkoutActiveCalories({
      startedAt,
      endedAt: '2026-07-27T10:01:00.000Z',
      exercises: {},
      sets: [],
    }),
    null
  );
  assert.equal(
    calculateWorkoutActiveCalories({
      bodyweightKg: 80,
      startedAt,
      endedAt: startedAt,
      exercises: {},
      sets: [],
    }),
    null
  );
});

test('returns zero for a valid session without logged sets', () => {
  assert.equal(
    calculateWorkoutActiveCalories({
      bodyweightKg: 80,
      startedAt,
      endedAt: '2026-07-27T10:01:00.000Z',
      exercises: {},
      sets: [],
    }),
    0
  );
});
