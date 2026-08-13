import assert from 'node:assert/strict';
import test from 'node:test';

import { clampMetricProgress } from '@/features/activity/metric-progress';

test('clamps metric rings while preserving unavailable values', () => {
  assert.equal(clampMetricProgress(null), null);
  assert.equal(clampMetricProgress(Number.NaN), null);
  assert.equal(clampMetricProgress(-0.2), 0);
  assert.equal(clampMetricProgress(0.45), 0.45);
  assert.equal(clampMetricProgress(1.4), 1);
});
