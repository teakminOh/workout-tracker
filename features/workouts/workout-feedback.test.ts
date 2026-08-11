import assert from 'node:assert/strict';
import test from 'node:test';
import type * as Notifications from 'expo-notifications';

import {
  ensureCurrentExerciseBestSets,
  getWorkoutSetBestFeedback,
} from '@/features/workouts/workout-best-set';
import {
  createWorkoutProgramDraftExercise,
  parseWorkoutProgramExerciseDraft,
} from '@/features/workouts/workout-form-helpers';
import {
  createWorkoutRestTimer,
  DEFAULT_REST_SECONDS,
  getRestTimerRemainingSeconds,
} from '@/features/workouts/workout-rest-timer';
import {
  cancelRestNotification,
  getRestNotificationIdentifier,
  getRestNotificationPermission,
  scheduleRestNotification,
} from '@/features/workouts/workout-rest-notifications';
import { initialWorkoutState } from '@/features/workouts/seed-data';
import { validateWorkoutState } from '@/features/workouts/workout-storage-validation';
import workoutReducer, {
  addSet,
  deleteExercise,
  deleteSet,
  extendCurrentRestTimer,
  finishCurrentWorkout,
  markCurrentRestTimerHandled,
  mergeExercise,
  skipCurrentRestTimer,
  startFreestyleWorkoutSession,
} from '@/features/workouts/workout-slice';
import type { WorkoutSet, WorkoutState } from '@/types/workout';

const addSession = (
  state: WorkoutState,
  id: string,
  status: 'active' | 'completed',
  startedAt = '2026-08-10T10:00:00.000Z'
) => {
  state.workoutSessions[id] = {
    id,
    name: status === 'active' ? 'Active' : 'History',
    startedAt,
    setIds: [],
    status,
    ...(status === 'completed' ? { endedAt: '2026-08-10T11:00:00.000Z' } : {}),
  };
  if (status === 'active') {
    state.activeWorkoutSessionId = id;
  }
};

const addFixtureSet = (
  state: WorkoutState,
  sessionId: string,
  set: Pick<WorkoutSet, 'id' | 'reps' | 'weight'> & Partial<WorkoutSet>
) => {
  const session = state.workoutSessions[sessionId];
  const fixture: WorkoutSet = {
    ...set,
    id: set.id,
    workoutSessionId: sessionId,
    exerciseId: set.exerciseId ?? 'bench-press',
    setNumber: session.setIds.length + 1,
    reps: set.reps,
    weight: set.weight,
    unit: 'kg',
    completedAt: '2026-08-10T10:10:00.000Z',
  };
  state.workoutSets[fixture.id] = fixture;
  session.setIds.push(fixture.id);
  return fixture;
};

const createCandidate = (
  state: WorkoutState,
  updates: Partial<WorkoutSet> = {}
): WorkoutSet => ({
  id: 'candidate',
  workoutSessionId: state.activeWorkoutSessionId ?? 'active',
  exerciseId: 'bench-press',
  setNumber: 1,
  reps: 4,
  weight: 40,
  unit: 'kg',
  completedAt: '2026-08-11T10:10:00.000Z',
  ...updates,
});

test('classifies a first eligible set as a baseline instead of a PB', () => {
  const state = structuredClone(initialWorkoutState);
  addSession(state, 'active', 'active');
  ensureCurrentExerciseBestSets(state);

  const feedback = getWorkoutSetBestFeedback(state, createCandidate(state));

  assert.equal(feedback.kind, 'baseline');
});

test('classifies strict e1RM and tested 1RM improvements without scanning history', () => {
  const state = structuredClone(initialWorkoutState);
  addSession(state, 'history', 'completed');
  addSession(state, 'active', 'active', '2026-08-11T10:00:00.000Z');
  addFixtureSet(state, 'history', { id: 'estimated-best', reps: 4, weight: 40 });
  addFixtureSet(state, 'history', { id: 'tested-best', reps: 1, weight: 42 });
  delete state.exerciseBestSets;
  delete state.exerciseBestSetCalculationVersion;
  ensureCurrentExerciseBestSets(state);

  const estimatedFeedback = getWorkoutSetBestFeedback(
    state,
    createCandidate(state, { reps: 4, weight: 42 })
  );
  assert.equal(estimatedFeedback.kind, 'e1rm_pb');

  const testedOnlyFeedback = getWorkoutSetBestFeedback(
    state,
    createCandidate(state, { reps: 1, weight: 43 })
  );
  assert.equal(testedOnlyFeedback.kind, 'tested_1rm_pb');
  if (testedOnlyFeedback.kind === 'tested_1rm_pb') {
    assert.equal(testedOnlyFeedback.improvedEstimatedOneRepMax, false);
  }

  const bothFeedback = getWorkoutSetBestFeedback(
    state,
    createCandidate(state, { reps: 1, weight: 50 })
  );
  assert.equal(bothFeedback.kind, 'tested_1rm_pb');
  if (bothFeedback.kind === 'tested_1rm_pb') {
    assert.equal(bothFeedback.improvedEstimatedOneRepMax, true);
  }
});

test('does not celebrate equal, lower, or timed candidates', () => {
  const state = structuredClone(initialWorkoutState);
  addSession(state, 'history', 'completed');
  addSession(state, 'active', 'active', '2026-08-11T10:00:00.000Z');
  addFixtureSet(state, 'history', { id: 'tested-best', reps: 1, weight: 42 });
  delete state.exerciseBestSets;
  delete state.exerciseBestSetCalculationVersion;
  ensureCurrentExerciseBestSets(state);

  assert.equal(
    getWorkoutSetBestFeedback(state, createCandidate(state, { reps: 1, weight: 42 })).kind,
    'none'
  );
  assert.equal(
    getWorkoutSetBestFeedback(state, createCandidate(state, { reps: 5, weight: 20 })).kind,
    'none'
  );
  assert.equal(
    getWorkoutSetBestFeedback(
      state,
      createCandidate(state, { durationSeconds: 120, reps: undefined, weight: 0 })
    ).kind,
    'none'
  );
});

test('creates a deterministic 90-second rest timer and calculates remaining time', () => {
  const set = createCandidate(
    { activeWorkoutSessionId: 'active' } as WorkoutState,
    { completedAt: '2026-08-11T10:00:00.000Z' }
  );
  const timer = createWorkoutRestTimer(set);

  assert.equal(timer.endsAt, '2026-08-11T10:01:30.000Z');
  assert.equal(getRestTimerRemainingSeconds(timer, '2026-08-11T10:00:30.000Z'), 60);
  assert.equal(getRestTimerRemainingSeconds(timer, '2026-08-11T10:02:00.000Z'), 0);
});

test('set reducer starts, extends, handles, skips, and clears the rest timer', () => {
  let state = workoutReducer(undefined, { type: 'test/init' });
  state = workoutReducer(state, startFreestyleWorkoutSession());

  const addAction = addSet({ exerciseId: 'bench-press', reps: 5, weight: 40 });
  state = workoutReducer(state, addAction);
  const sessionId = state.activeWorkoutSessionId;
  assert.ok(sessionId);
  assert.equal(state.workoutSessions[sessionId].restTimer?.sourceSetId, addAction.payload.setId);
  assert.equal(
    new Date(state.workoutSessions[sessionId].restTimer?.endsAt ?? 0).getTime() -
      new Date(addAction.payload.completedAt).getTime(),
    DEFAULT_REST_SECONDS * 1000
  );

  const firstEnd = state.workoutSessions[sessionId].restTimer?.endsAt;
  assert.ok(firstEnd);
  state = workoutReducer(
    state,
    extendCurrentRestTimer({ extendedAt: addAction.payload.completedAt })
  );
  assert.equal(
    new Date(state.workoutSessions[sessionId].restTimer?.endsAt ?? 0).getTime() -
      new Date(firstEnd).getTime(),
    30_000
  );

  const extendedEnd = state.workoutSessions[sessionId].restTimer?.endsAt;
  assert.ok(extendedEnd);
  state = workoutReducer(
    state,
    markCurrentRestTimerHandled({ handledAt: extendedEnd })
  );
  assert.equal(state.workoutSessions[sessionId].restTimer?.handledAt, extendedEnd);

  state = workoutReducer(state, skipCurrentRestTimer());
  assert.equal(state.workoutSessions[sessionId].restTimer, undefined);

  const secondAdd = addSet({ exerciseId: 'bench-press', reps: 5, weight: 40 });
  state = workoutReducer(state, secondAdd);
  state = workoutReducer(state, deleteSet({ setId: secondAdd.payload.setId }));
  assert.equal(state.workoutSessions[sessionId].restTimer, undefined);

  const thirdAdd = addSet({ exerciseId: 'bench-press', reps: 5, weight: 40 });
  state = workoutReducer(state, thirdAdd);
  state = workoutReducer(
    state,
    finishCurrentWorkout({ endedAt: new Date(Date.now() + 1000).toISOString() })
  );
  assert.equal(state.workoutSessions[sessionId].restTimer, undefined);
});

test('exercise merge remaps an active rest timer and keeps storage valid', () => {
  let state = structuredClone(initialWorkoutState);
  state.exercises['custom-press'] = {
    id: 'custom-press',
    name: 'Custom Press',
    source: 'custom',
    defaultUnit: 'kg',
    createdAt: '2026-08-11T09:00:00.000Z',
    updatedAt: '2026-08-11T09:00:00.000Z',
  };
  addSession(state, 'active', 'active');
  const sourceSet = addFixtureSet(state, 'active', {
    id: 'custom-set',
    exerciseId: 'custom-press',
    reps: 5,
    weight: 40,
  });
  state.workoutSessions.active.exerciseIds = ['custom-press'];
  state.workoutSessions.active.restTimer = createWorkoutRestTimer(sourceSet);

  state = workoutReducer(
    state,
    mergeExercise({
      sourceExerciseId: 'custom-press',
      targetExerciseId: 'bench-press',
    })
  );

  assert.equal(state.workoutSets['custom-set'].exerciseId, 'bench-press');
  assert.equal(state.workoutSessions.active.restTimer?.exerciseId, 'bench-press');
  assert.deepEqual(state.workoutSessions.active.exerciseIds, ['bench-press']);
  assert.equal(validateWorkoutState(state), true);
});

test('exercise deletion clears a removed source timer and keeps storage valid', () => {
  let state = structuredClone(initialWorkoutState);
  state.exercises['custom-press'] = {
    id: 'custom-press',
    name: 'Custom Press',
    source: 'custom',
    defaultUnit: 'kg',
    createdAt: '2026-08-11T09:00:00.000Z',
    updatedAt: '2026-08-11T09:00:00.000Z',
  };
  addSession(state, 'active', 'active');
  addFixtureSet(state, 'active', { id: 'bench-set', reps: 5, weight: 40 });
  const sourceSet = addFixtureSet(state, 'active', {
    id: 'custom-set',
    exerciseId: 'custom-press',
    reps: 5,
    weight: 30,
  });
  state.workoutSessions.active.exerciseIds = ['bench-press', 'custom-press'];
  state.workoutSessions.active.restTimer = createWorkoutRestTimer(sourceSet);

  state = workoutReducer(state, deleteExercise({ exerciseId: 'custom-press' }));

  assert.equal(state.workoutSessions.active.restTimer, undefined);
  assert.deepEqual(state.workoutSessions.active.setIds, ['bench-set']);
  assert.deepEqual(state.workoutSessions.active.exerciseIds, ['bench-press']);
  assert.equal(validateWorkoutState(state), true);
});

test('programmed sets use their exercise-specific rest duration', () => {
  let state = structuredClone(initialWorkoutState);
  addSession(state, 'active', 'active', new Date().toISOString());
  state.programExercises['program-bench'] = {
    id: 'program-bench',
    workoutDayTemplateId: 'day',
    exerciseId: 'bench-press',
    order: 1,
    targetSets: 3,
    targetRepMin: 3,
    targetRepMax: 5,
    trackingMode: 'reps',
    trainingGoal: 'strength',
    restSeconds: 150,
  };

  const action = addSet({
    exerciseId: 'bench-press',
    programExerciseId: 'program-bench',
    reps: 5,
    weight: 40,
  });
  state = workoutReducer(state, action);

  assert.equal(
    new Date(state.workoutSessions.active.restTimer?.endsAt ?? 0).getTime() -
      new Date(action.payload.completedAt).getTime(),
    150_000
  );
});

test('program exercise drafts round-trip a positive rest duration', () => {
  const draft = createWorkoutProgramDraftExercise();
  draft.exerciseId = 'bench-press';
  draft.exerciseName = 'Bench Press';
  draft.restSeconds = '120';

  assert.equal(parseWorkoutProgramExerciseDraft(draft)?.restSeconds, 120);
  assert.equal(createWorkoutProgramDraftExercise().restSeconds, '90');

  draft.restSeconds = '0';
  assert.equal(parseWorkoutProgramExerciseDraft(draft), null);
});

test('maps notification permission states on Android and iOS', () => {
  const base = {
    canAskAgain: true,
    expires: 'never',
    granted: false,
    status: 'undetermined',
  } as Notifications.NotificationPermissionsStatus;

  assert.equal(getRestNotificationPermission(base, 'android'), 'undetermined');
  assert.equal(
    getRestNotificationPermission({ ...base, canAskAgain: false }, 'android'),
    'denied'
  );
  assert.equal(
    getRestNotificationPermission({ ...base, granted: true }, 'android'),
    'granted'
  );
  assert.equal(
    getRestNotificationPermission(
      {
        ...base,
        ios: {
          status: 3,
        } as Notifications.NotificationPermissionsStatus['ios'],
      },
      'ios'
    ),
    'granted'
  );
});

test('schedules one timer-specific rest notification and cancels expired timers', async () => {
  const canceled: string[] = [];
  const scheduled: Notifications.NotificationRequestInput[] = [];
  const scheduler = {
    cancelScheduledNotificationAsync: async (identifier: string) => {
      canceled.push(identifier);
    },
    scheduleNotificationAsync: async (request: Notifications.NotificationRequestInput) => {
      scheduled.push(request);
      return request.identifier ?? 'generated';
    },
  };
  const timer = {
    sourceSetId: 'set-1',
    exerciseId: 'bench-press',
    startedAt: '2026-08-11T10:00:00.000Z',
    endsAt: '2026-08-11T10:01:30.000Z',
  };

  assert.equal(
    await scheduleRestNotification({
      exerciseName: 'Bench Press',
      now: new Date('2026-08-11T10:00:30.000Z').getTime(),
      platform: 'android',
      scheduler,
      sessionId: 'active',
      timer,
    }),
    true
  );
  assert.equal(canceled[0], getRestNotificationIdentifier('active', timer));
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0].identifier, getRestNotificationIdentifier('active', timer));
  assert.equal(scheduled[0].content.title, 'Rest complete');

  assert.equal(
    await scheduleRestNotification({
      exerciseName: 'Bench Press',
      now: new Date('2026-08-11T10:02:00.000Z').getTime(),
      platform: 'android',
      scheduler,
      sessionId: 'active',
      timer,
    }),
    false
  );
  assert.equal(scheduled.length, 1);

  await cancelRestNotification('active', timer, scheduler);
  assert.ok(canceled.includes(getRestNotificationIdentifier('active', timer)));
});

test('stale timer cancellation cannot cancel a replacement notification', async () => {
  const canceled: string[] = [];
  const scheduled: Notifications.NotificationRequestInput[] = [];
  const scheduler = {
    cancelScheduledNotificationAsync: async (identifier: string) => {
      canceled.push(identifier);
    },
    scheduleNotificationAsync: async (request: Notifications.NotificationRequestInput) => {
      scheduled.push(request);
      return request.identifier ?? 'generated';
    },
  };
  const oldTimer = {
    sourceSetId: 'set-1',
    exerciseId: 'bench-press',
    startedAt: '2026-08-11T10:00:00.000Z',
    endsAt: '2026-08-11T10:01:30.000Z',
  };
  const replacementTimer = {
    sourceSetId: 'set-2',
    exerciseId: 'bench-press',
    startedAt: '2026-08-11T10:00:30.000Z',
    endsAt: '2026-08-11T10:02:00.000Z',
  };

  await Promise.all([
    scheduleRestNotification({
      exerciseName: 'Bench Press',
      now: new Date('2026-08-11T10:00:45.000Z').getTime(),
      platform: 'android',
      scheduler,
      sessionId: 'active',
      timer: oldTimer,
    }),
    scheduleRestNotification({
      exerciseName: 'Bench Press',
      now: new Date('2026-08-11T10:00:45.000Z').getTime(),
      platform: 'android',
      scheduler,
      sessionId: 'active',
      timer: replacementTimer,
    }),
  ]);
  await cancelRestNotification('active', oldTimer, scheduler);

  const oldIdentifier = getRestNotificationIdentifier('active', oldTimer);
  const replacementIdentifier = getRestNotificationIdentifier(
    'active',
    replacementTimer
  );
  assert.notEqual(oldIdentifier, replacementIdentifier);
  assert.ok(canceled.includes(oldIdentifier));
  assert.equal(canceled.filter((identifier) => identifier === replacementIdentifier).length, 1);
  assert.ok(scheduled.some((request) => request.identifier === replacementIdentifier));
});
