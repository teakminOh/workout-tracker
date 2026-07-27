import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getWorkoutActiveDurationSeconds,
  getWorkoutAutoPauseTime,
  isWorkoutPaused,
} from '@/features/workouts/workout-timing';
import type { WorkoutSession } from '@/types/workout';

const startedAt = '2026-07-27T10:00:00.000Z';

const session = (overrides: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id: 'session',
  name: 'Workout',
  startedAt,
  setIds: [],
  status: 'active',
  ...overrides,
});

test('detects an open pause period', () => {
  assert.equal(
    isWorkoutPaused(
      session({
        pausePeriods: [{ pausedAt: '2026-07-27T10:10:00.000Z' }],
      })
    ),
    true
  );
  assert.equal(
    isWorkoutPaused(
      session({
        pausePeriods: [
          {
            pausedAt: '2026-07-27T10:10:00.000Z',
            resumedAt: '2026-07-27T10:20:00.000Z',
          },
        ],
      })
    ),
    false
  );
});

test('subtracts completed and open pause periods from active duration', () => {
  assert.equal(
    getWorkoutActiveDurationSeconds(
      session({
        pausePeriods: [
          {
            pausedAt: '2026-07-27T10:10:00.000Z',
            resumedAt: '2026-07-27T10:20:00.000Z',
          },
          { pausedAt: '2026-07-27T10:25:00.000Z' },
        ],
      }),
      '2026-07-27T11:00:00.000Z'
    ),
    15 * 60
  );
});

test('derives legacy inactivity from the latest set and prefers lastActivityAt', () => {
  const legacySession = session();
  const latestSetAt = '2026-07-27T10:05:00.000Z';

  assert.equal(
    getWorkoutAutoPauseTime(legacySession, [{ completedAt: latestSetAt }]),
    new Date('2026-07-27T10:15:00.000Z').getTime()
  );
  assert.equal(
    getWorkoutAutoPauseTime(
      session({ lastActivityAt: '2026-07-27T10:20:00.000Z' }),
      [{ completedAt: latestSetAt }]
    ),
    new Date('2026-07-27T10:30:00.000Z').getTime()
  );
});
