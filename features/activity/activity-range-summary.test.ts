import assert from 'node:assert/strict';
import test from 'node:test';

import { calculateActivityRangeSummary } from '@/features/activity/activity-range-summary';

test('averages steps and calories across tracked calendar days including zero days', () => {
  const summary = calculateActivityRangeSummary({
    bodyweightKg: 80,
    endDate: '2026-08-03',
    hasStepSource: true,
    requestedStart: '2026-08-01',
    sessions: [],
    stepHistory: {
      coverageStart: '2026-08-01',
      days: [
        { date: '2026-08-01', steps: 10_000 },
        { date: '2026-08-02', steps: 0 },
        { date: '2026-08-03', steps: 5_000 },
      ],
      isComplete: true,
    },
  });

  assert.deepEqual(summary.steps, {
    average: 5_000,
    coverageEnd: '2026-08-03',
    coverageStart: '2026-08-01',
    days: 3,
    isComplete: true,
    total: 15_000,
  });
  assert.equal(summary.calories?.total, 600);
  assert.equal(summary.calories?.average, 200);
  assert.equal(summary.calories?.isComplete, true);
});

test('reports partial known workout calories when step history is unavailable', () => {
  const summary = calculateActivityRangeSummary({
    bodyweightKg: 80,
    endDate: '2026-08-03',
    hasStepSource: false,
    requestedStart: '2026-08-01',
    sessions: [
      {
        activeCalories: 300,
        startedAt: '2026-08-01T10:00:00.000Z',
        status: 'completed',
      },
    ],
    stepHistory: { coverageStart: null, days: [], isComplete: false },
  });

  assert.equal(summary.steps, null);
  assert.equal(summary.calories?.total, 300);
  assert.equal(summary.calories?.average, 100);
  assert.equal(summary.calories?.isComplete, false);
});

test('keeps known workout calories from before partial step coverage', () => {
  const summary = calculateActivityRangeSummary({
    bodyweightKg: 80,
    endDate: '2026-08-03',
    hasStepSource: true,
    requestedStart: '2026-08-01',
    sessions: [
      {
        activeCalories: 300,
        startedAt: '2026-08-01T10:00:00.000Z',
        status: 'completed',
      },
    ],
    stepHistory: {
      coverageStart: '2026-08-02',
      days: [
        { date: '2026-08-02', steps: 10_000 },
        { date: '2026-08-03', steps: 0 },
      ],
      isComplete: false,
    },
  });

  assert.equal(summary.calories?.coverageStart, '2026-08-01');
  assert.equal(summary.calories?.total, 700);
  assert.equal(summary.calories?.average, 233);
  assert.equal(summary.calories?.isComplete, false);
});
