import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateDailyActiveCalories,
  estimateStepActiveCalories,
  getRecentLocalDateKeys,
} from '@/features/activity/activity-calories';

test('estimates active step calories from steps and bodyweight', () => {
  assert.equal(estimateStepActiveCalories(10_000, 80), 400);
  assert.equal(estimateStepActiveCalories(0, 80), 0);
  assert.equal(estimateStepActiveCalories(10_000, undefined), null);
  assert.equal(estimateStepActiveCalories(-1, 80), null);
});

test('builds an ordered local seven-day range', () => {
  assert.deepEqual(
    getRecentLocalDateKeys(3, new Date('2026-07-28T14:00:00')),
    ['2026-07-26', '2026-07-27', '2026-07-28']
  );
});

test('combines step and completed workout active calories by local start date', () => {
  const days = calculateDailyActiveCalories({
    bodyweightKg: 80,
    hasStepData: true,
    now: new Date('2026-07-28T14:00:00'),
    sessions: [
      {
        activeCalories: 200,
        startedAt: '2026-07-28T10:00:00',
        status: 'completed',
      },
      {
        activeCalories: 100,
        startedAt: '2026-07-28T23:55:00',
        status: 'completed',
      },
      {
        activeCalories: 999,
        startedAt: '2026-07-28T12:00:00',
        status: 'active',
      },
    ],
    stepDays: [{ date: '2026-07-28', steps: 10_000 }],
  });

  assert.deepEqual(days.at(-1), {
    date: '2026-07-28',
    steps: 10_000,
    stepCalories: 400,
    workoutCalories: 300,
    activeCalories: 700,
    isComplete: true,
  });
});

test('keeps known workout calories but marks totals incomplete without step inputs', () => {
  const [day] = calculateDailyActiveCalories({
    bodyweightKg: 80,
    dayCount: 1,
    hasStepData: false,
    now: new Date('2026-07-28T14:00:00'),
    sessions: [
      {
        activeCalories: 250,
        startedAt: '2026-07-28T10:00:00',
        status: 'completed',
      },
    ],
    stepDays: [],
  });

  assert.equal(day.activeCalories, 250);
  assert.equal(day.stepCalories, null);
  assert.equal(day.isComplete, false);
});
