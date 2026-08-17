import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveDailyActivityDisplayMetrics } from '@/features/activity/daily-activity-display';

test('prefers Health Connect distance and avoids double-counting walking exercise minutes', () => {
  assert.deepEqual(resolveDailyActivityDisplayMetrics({
    activeCalories: 345.4,
    externalExerciseMinutes: 72,
    healthDistanceMeters: 4_600,
    localWorkoutSeconds: 1_800,
    steps: 6_000,
  }), {
    activeCalories: 345,
    distanceKilometers: 4.6,
    distanceIsEstimated: false,
    moveMinutes: 102,
  });
});

test('falls back to stride and cadence estimates while adding local workout time', () => {
  assert.deepEqual(resolveDailyActivityDisplayMetrics({
    activeCalories: 120,
    healthDistanceMeters: null,
    externalExerciseMinutes: null,
    localWorkoutSeconds: 1_200,
    steps: 4_000,
  }), {
    activeCalories: 120,
    distanceKilometers: 3,
    distanceIsEstimated: true,
    moveMinutes: 60,
  });
});
