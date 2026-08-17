import assert from 'node:assert/strict';
import test from 'node:test';

import { getMetricRingProgress } from '@/components/ui/metric-ring-progress';

test('normalizes metric ring progress without hiding over-goal totals', () => {
  assert.deepEqual(getMetricRingProgress(Number.NaN), { visualProgress: 0, percentage: 0 });
  assert.deepEqual(getMetricRingProgress(-0.5), { visualProgress: 0, percentage: 0 });
  assert.deepEqual(getMetricRingProgress(0.42), { visualProgress: 0.42, percentage: 42 });
  assert.deepEqual(getMetricRingProgress(1), { visualProgress: 1, percentage: 100 });
  assert.deepEqual(getMetricRingProgress(1.25), { visualProgress: 1, percentage: 125 });
});
