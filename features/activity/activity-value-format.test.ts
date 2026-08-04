import assert from 'node:assert/strict';
import test from 'node:test';

import { formatCompactActivityValue } from '@/features/activity/activity-value-format';

test('keeps short activity values exact and compacts thousands and millions', () => {
  assert.equal(formatCompactActivityValue(0), '0');
  assert.equal(formatCompactActivityValue(999), '999');
  assert.equal(formatCompactActivityValue(1_000), '1k');
  assert.equal(formatCompactActivityValue(9_999), '10k');
  assert.equal(formatCompactActivityValue(10_000), '10k');
  assert.equal(formatCompactActivityValue(10_432), '10.4k');
  assert.equal(formatCompactActivityValue(15_000), '15k');
  assert.equal(formatCompactActivityValue(1_000_000), '1m');
});

test('normalizes invalid and negative activity values for display', () => {
  assert.equal(formatCompactActivityValue(-10), '0');
  assert.equal(formatCompactActivityValue(Number.NaN), '0');
});
