import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeActiveProgram, setActiveProgram } from '@/features/workouts/active-program';
import workoutReducer, {
  createWorkoutProgram,
  deleteWorkoutProgram,
  setActiveWorkoutProgram,
  startWorkoutSession,
} from '@/features/workouts/workout-slice';
import type { WorkoutProgram, WorkoutState } from '@/types/workout';

const program = (id: string, updatedAt: string, isActive = false): WorkoutProgram => ({
  id,
  name: id,
  dayIds: [],
  isActive,
  createdAt: updatedAt,
  updatedAt,
});

const state = (): WorkoutState => ({
  exercises: {}, programs: {}, workoutDayTemplates: {}, programExercises: {},
  workoutSessions: {}, workoutSets: {}, progressionRules: {}, activeWorkoutSessionId: null,
});

test('normalizes legacy programs to one deterministic active program', () => {
  const value = state();
  value.programs.old = program('old', '2026-01-01T00:00:00.000Z');
  value.programs.new = program('new', '2026-02-01T00:00:00.000Z');

  assert.equal(normalizeActiveProgram(value), 'new');
  assert.equal(value.programs.new.isActive, true);
  assert.equal(value.programs.old.isActive, false);
});

test('prefers the most recently completed program when flags conflict', () => {
  const value = state();
  value.programs.one = program('one', '2026-03-01T00:00:00.000Z', true);
  value.programs.two = program('two', '2026-02-01T00:00:00.000Z', true);
  value.workoutSessions.latest = {
    id: 'latest', programId: 'two', name: 'Two', startedAt: '2026-04-01T00:00:00.000Z',
    endedAt: '2026-04-01T01:00:00.000Z', setIds: [], status: 'completed',
  };

  assert.equal(normalizeActiveProgram(value), 'two');
  assert.equal(value.programs.one.isActive, false);
});

test('switching programs keeps exactly one active', () => {
  const value = state();
  value.programs.one = program('one', '2026-01-01T00:00:00.000Z', true);
  value.programs.two = program('two', '2026-02-01T00:00:00.000Z');

  setActiveProgram(value, 'two');
  assert.deepEqual(
    Object.values(value.programs).filter((item) => item.isActive).map((item) => item.id),
    ['two']
  );
});

test('creation, explicit switching, workout start, and deletion preserve one active program', () => {
  let value = state();
  value = workoutReducer(
    value,
    createWorkoutProgram({ name: 'First', days: [{ name: 'Push', exercises: [] }] })
  );
  value = workoutReducer(
    value,
    createWorkoutProgram({ name: 'Second', days: [{ name: 'Pull', exercises: [] }] })
  );
  const [first, second] = Object.values(value.programs);

  assert.equal(first.isActive, true);
  assert.equal(second.isActive, false);

  value = workoutReducer(value, setActiveWorkoutProgram({ programId: second.id }));
  assert.equal(value.programs[second.id].isActive, true);

  value = workoutReducer(
    value,
    startWorkoutSession({
      programId: first.id,
      workoutDayTemplateId: first.dayIds[0],
    })
  );
  assert.equal(value.programs[first.id].isActive, true);
  assert.equal(value.programs[second.id].isActive, false);

  value = workoutReducer(value, deleteWorkoutProgram({ programId: first.id }));
  assert.equal(value.programs[second.id].isActive, true);
});
