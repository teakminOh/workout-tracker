import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getNearestChartIndex,
  getActivityBarGeometry,
  getActivityChartDomain,
  getActivityGoalY,
  hasReachedActivityGoal,
  normalizeChartValue,
  scaleChartPoints,
} from '@/components/charts/chart-geometry';

test('normalizes invalid and negative chart values', () => {
  assert.equal(normalizeChartValue(Number.NaN), 0);
  assert.equal(normalizeChartValue(-5), 0);
  assert.equal(normalizeChartValue(12), 12);
});

test('activity bars remain visible and include reference values in the domain', () => {
  assert.equal(getActivityChartDomain([100, 200], 300), 324);
  const geometry = getActivityBarGeometry({ count: 7, height: 100, maxValue: 1000, minimumHeight: 3, value: 0, width: 280 });
  assert.equal(geometry.barHeight, 3);
  assert.ok(geometry.barWidth >= 4 && geometry.barWidth <= 28);
  assert.equal(getActivityGoalY({ height: 100, maxValue: 200, value: 100 }), 50);
});

test('marks only finite positive goals as reached', () => {
  assert.equal(hasReachedActivityGoal(9_999, 10_000), false);
  assert.equal(hasReachedActivityGoal(10_000, 10_000), true);
  assert.equal(hasReachedActivityGoal(12_000, 10_000), true);
  assert.equal(hasReachedActivityGoal(0, 0), false);
  assert.equal(hasReachedActivityGoal(Number.NaN, 10_000), false);
});

test('selects and clamps the nearest chart point', () => {
  assert.equal(getNearestChartIndex({ count: 5, inset: 10, location: 50, width: 100 }), 2);
  assert.equal(getNearestChartIndex({ count: 5, inset: 10, location: -100, width: 100 }), 0);
  assert.equal(getNearestChartIndex({ count: 5, inset: 10, location: 500, width: 100 }), 4);
});

test('scales flat and varied values into chart bounds', () => {
  const flat = scaleChartPoints({ values: [4, 4], width: 100, height: 80, inset: 10 });
  assert.deepEqual(flat.map(({ x }) => x), [10, 90]);
  assert.ok(flat.every(({ y }) => y >= 10 && y <= 70));
  const varied = scaleChartPoints({ values: [0, 10], width: 100, height: 80, inset: 10 });
  assert.deepEqual(varied.map(({ y }) => y), [70, 10]);
});
