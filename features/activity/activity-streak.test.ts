import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateActivityStreak,
  formatActivityStreakValue,
} from '@/features/activity/activity-streak';

const session = (startedAt: string, endedAt = startedAt) => ({
  endedAt,
  startedAt,
  status: 'completed' as const,
});

test('combines workouts and step-goal days without double counting', () => {
  const result = calculateActivityStreak({
    dailyStepGoal: 10_000,
    hasStepSource: true,
    sessions: [
      session('2026-08-14T08:00:00', '2026-08-14T09:00:00'),
      session('2026-08-16T23:30:00', '2026-08-17T00:15:00'),
    ],
    stepHistory: {
      coverageStart: '2026-08-13',
      days: [
        { date: '2026-08-13', steps: 4_000 },
        { date: '2026-08-14', steps: 12_000 },
        { date: '2026-08-15', steps: 10_000 },
        { date: '2026-08-16', steps: 10_500 },
        { date: '2026-08-17', steps: 500 },
      ],
      isComplete: true,
    },
    today: '2026-08-17',
  });

  assert.deepEqual(result, {
    current: 4,
    longest: 4,
    isCurrentComplete: true,
    isLongestComplete: true,
  });
});

test('keeps yesterday streak during todays grace period', () => {
  const result = calculateActivityStreak({
    dailyStepGoal: 8_000,
    hasStepSource: true,
    sessions: [],
    stepHistory: {
      coverageStart: '2026-08-14',
      days: [
        { date: '2026-08-14', steps: 1_000 },
        { date: '2026-08-15', steps: 8_000 },
        { date: '2026-08-16', steps: 9_000 },
        { date: '2026-08-17', steps: 100 },
      ],
      isComplete: true,
    },
    today: '2026-08-17',
  });

  assert.equal(result.current, 2);
  assert.equal(result.isCurrentComplete, true);
});

test('marks a streak as a lower bound when it reaches incomplete coverage', () => {
  const result = calculateActivityStreak({
    dailyStepGoal: 10_000,
    hasStepSource: true,
    sessions: [],
    stepHistory: {
      coverageStart: '2026-08-15',
      days: [
        { date: '2026-08-15', steps: 10_000 },
        { date: '2026-08-16', steps: 11_000 },
        { date: '2026-08-17', steps: 12_000 },
      ],
      isComplete: false,
    },
    today: '2026-08-17',
  });

  assert.equal(result.current, 3);
  assert.equal(result.isCurrentComplete, false);
  assert.equal(result.isLongestComplete, false);
  assert.equal(formatActivityStreakValue(result.current, result.isCurrentComplete), '3+');
});

test('a missed yesterday resets the current streak', () => {
  const result = calculateActivityStreak({
    dailyStepGoal: 10_000,
    hasStepSource: true,
    sessions: [session('2026-08-15T10:00:00')],
    stepHistory: {
      coverageStart: '2026-08-14',
      days: [
        { date: '2026-08-14', steps: 0 },
        { date: '2026-08-15', steps: 0 },
        { date: '2026-08-16', steps: 9_999 },
        { date: '2026-08-17', steps: 0 },
      ],
      isComplete: true,
    },
    today: '2026-08-17',
  });

  assert.equal(result.current, 0);
  assert.equal(result.longest, 1);
});
