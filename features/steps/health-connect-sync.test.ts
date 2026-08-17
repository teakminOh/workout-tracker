import assert from 'node:assert/strict';
import test from 'node:test';

import {
  canUseHealthConnectSteps,
  getWorkoutsEligibleForHealthConnectSync,
  shouldImportHealthConnectWeight,
} from '@/features/steps/health-connect-sync';
import type { HealthConnectStatus } from '@/modules/step-tracker';
import type { WorkoutSession } from '@/types/workout';

const healthStatus = (
  overrides: Partial<HealthConnectStatus> = {}
): HealthConnectStatus => ({
  availability: 'available',
  canReadHistory: false,
  canReadDistance: false,
  canReadExercise: false,
  canReadSteps: true,
  canReadWeight: false,
  canWriteActiveCalories: false,
  canWriteExercise: false,
  isPermissionGranted: true,
  supportsOnDeviceSteps: false,
  ...overrides,
});

test('uses Health Connect only when permission has a usable step source', () => {
  assert.equal(canUseHealthConnectSteps(healthStatus(), []), false);
  assert.equal(
    canUseHealthConnectSteps(healthStatus(), [{ date: '2026-07-28', steps: 100 }]),
    true
  );
  assert.equal(
    canUseHealthConnectSteps(healthStatus({ supportsOnDeviceSteps: true }), []),
    true
  );
  assert.equal(
    canUseHealthConnectSteps(healthStatus({ canReadSteps: false }), [
      { date: '2026-07-28', steps: 100 },
    ]),
    false
  );
});

test('imports only a valid newer Health Connect weight', () => {
  const profile = {
    bodyweightKg: 80,
    bodyweightSource: 'manual' as const,
    bodyweightUpdatedAt: '2026-07-27T10:00:00.000Z',
  };

  assert.equal(
    shouldImportHealthConnectWeight(
      { kilograms: 79, measuredAt: '2026-07-28T10:00:00.000Z' },
      profile
    ),
    true
  );
  assert.equal(
    shouldImportHealthConnectWeight(
      { kilograms: 79, measuredAt: '2026-07-26T10:00:00.000Z' },
      profile
    ),
    false
  );
  assert.equal(
    shouldImportHealthConnectWeight(
      { kilograms: 0, measuredAt: '2026-07-28T10:00:00.000Z' },
      profile
    ),
    false
  );
});

test('syncs only unsynced workouts completed after sharing was enabled', () => {
  const session = (overrides: Partial<WorkoutSession>): WorkoutSession => ({
    id: 'session',
    name: 'Workout',
    setIds: [],
    startedAt: '2026-07-28T10:00:00.000Z',
    status: 'completed',
    endedAt: '2026-07-28T11:00:00.000Z',
    ...overrides,
  });
  const sessions = [
    session({ id: 'before', endedAt: '2026-07-27T11:00:00.000Z' }),
    session({ id: 'eligible' }),
    session({ id: 'synced', healthConnectSyncVersion: 1 }),
    session({ id: 'edited-before', endedAt: '2026-07-27T11:00:00.000Z', contentRevision: 2, healthConnectSyncVersion: 1 }),
    session({ id: 'active', status: 'active', endedAt: undefined }),
  ];

  assert.deepEqual(
    getWorkoutsEligibleForHealthConnectSync(
      sessions,
      '2026-07-28T09:00:00.000Z'
    ).map(({ id }) => id),
    ['eligible', 'edited-before']
  );
  assert.deepEqual(getWorkoutsEligibleForHealthConnectSync(sessions), []);
});
