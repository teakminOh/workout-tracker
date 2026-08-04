import assert from 'node:assert/strict';
import test from 'node:test';

import { fillDailyStepRange } from '@/features/steps/step-history';

test('fills sparse Health Connect results into the complete requested range', () => {
  assert.deepEqual(
    fillDailyStepRange('2026-08-01', '2026-08-03', [
      { date: '2026-08-02', steps: 4_000 },
    ]),
    [
      { date: '2026-08-01', steps: 0 },
      { date: '2026-08-02', steps: 4_000 },
      { date: '2026-08-03', steps: 0 },
    ]
  );
});
