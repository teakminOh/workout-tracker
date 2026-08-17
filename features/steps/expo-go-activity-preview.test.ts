import assert from 'node:assert/strict';
import test from 'node:test';

import { calculateDailyActiveCalories } from '@/features/activity/activity-calories';
import {
  getExpoGoPreviewStartDate,
  getExpoGoPreviewStepHistory,
  shouldUseExpoGoActivityPreview,
} from '@/features/steps/expo-go-activity-preview';

test('enables activity preview only in development Expo Go', () => {
  assert.equal(shouldUseExpoGoActivityPreview({ isDevelopment: true, executionEnvironment: 'storeClient' }), true);
  assert.equal(shouldUseExpoGoActivityPreview({ isDevelopment: false, executionEnvironment: 'storeClient' }), false);
  assert.equal(shouldUseExpoGoActivityPreview({ isDevelopment: true, executionEnvironment: 'standalone' }), false);
  assert.equal(shouldUseExpoGoActivityPreview({ isDevelopment: true, executionEnvironment: 'bare' }), false);
});

test('builds deterministic nonzero preview history for an inclusive range', () => {
  const first = getExpoGoPreviewStepHistory('2026-08-07', '2026-08-13');
  const second = getExpoGoPreviewStepHistory('2026-08-07', '2026-08-13');
  assert.deepEqual(first, second);
  assert.equal(first.length, 7);
  assert.ok(first.every((day) => day.steps > 0));
  assert.equal(getExpoGoPreviewStartDate('2026-08-13', 7), '2026-08-07');
});

test('combines preview walking calories with real completed-workout calories', () => {
  const stepDays = getExpoGoPreviewStepHistory('2026-08-13', '2026-08-13');
  const [day] = calculateDailyActiveCalories({
    bodyweightKg: 75,
    dayCount: 1,
    hasStepData: true,
    now: new Date('2026-08-13T12:00:00'),
    stepDays,
    sessions: [{
      activeCalories: 240,
      startedAt: '2026-08-13T09:00:00',
      status: 'completed',
    }],
  });

  assert.ok(day.stepCalories && day.stepCalories > 0);
  assert.equal(day.activeCalories, day.stepCalories + 240);
  assert.equal(day.workoutCalories, 240);
});
