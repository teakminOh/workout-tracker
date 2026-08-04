import type { Exercise, MuscleGroup, WorkoutSet, WorkoutState } from '@/types/workout';

type ExerciseMuscleData = Pick<Exercise, 'muscleContributions' | 'muscleGroups'>;
type NamingSet = Pick<WorkoutSet, 'exerciseId'>;

export const WORKOUT_CATEGORIES = [
  'push',
  'pull',
  'legs',
  'upper',
  'full_body',
  'sharms',
  'shoulders',
  'arms',
  'core',
  'other',
] as const;

export type WorkoutCategory = (typeof WORKOUT_CATEGORIES)[number];

export const WORKOUT_CATEGORY_LABELS: Record<WorkoutCategory, string> = {
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  upper: 'Upper',
  full_body: 'Full Body',
  sharms: 'Shoulders & Arms',
  shoulders: 'Shoulders',
  arms: 'Arms',
  core: 'Core',
  other: 'Other',
};

const workoutNames: Record<WorkoutCategory, string> = {
  push: 'Push Day',
  pull: 'Pull Day',
  legs: 'Leg Day',
  upper: 'Upper Body',
  full_body: 'Full Body',
  sharms: 'Sharms',
  shoulders: 'Shoulder Day',
  arms: 'Arm Day',
  core: 'Core Workout',
  other: 'Quick Workout',
};

export const QUICK_WORKOUT_NAME_BACKFILL_VERSION = 1;

const lowerMuscles = new Set<MuscleGroup>([
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'adductors',
  'hip_flexors',
]);

const coreMuscles = new Set<MuscleGroup>(['abs', 'obliques', 'lower_back']);
const backMuscles = new Set<MuscleGroup>(['lats', 'upper_back', 'traps']);
const shoulderMuscles = new Set<MuscleGroup>([
  'front_delts',
  'side_delts',
  'rear_delts',
  'rotator_cuff',
]);
const armMuscles = new Set<MuscleGroup>(['biceps', 'triceps', 'forearms']);
const pushMuscles = new Set<MuscleGroup>(['chest', 'front_delts', 'side_delts', 'triceps']);
const pullMuscles = new Set<MuscleGroup>([
  'lats',
  'upper_back',
  'traps',
  'rear_delts',
  'rotator_cuff',
  'biceps',
  'forearms',
]);

const sumMuscles = (scores: Map<MuscleGroup, number>, muscles: Set<MuscleGroup>) => {
  let total = 0;

  muscles.forEach((muscle) => {
    total += scores.get(muscle) ?? 0;
  });

  return total;
};

export function inferWorkoutCategory(
  sets: NamingSet[],
  exercises: Record<string, ExerciseMuscleData | undefined>
): WorkoutCategory {
  const scores = new Map<MuscleGroup, number>();

  sets.forEach((set) => {
    const exercise = exercises[set.exerciseId];
    const contributions =
      exercise?.muscleContributions ??
      exercise?.muscleGroups?.map((muscleGroup) => ({
        muscleGroup,
        coefficient: 1,
      })) ??
      [];

    contributions.forEach(({ muscleGroup, coefficient }) => {
      if (!Number.isFinite(coefficient) || coefficient <= 0) {
        return;
      }

      scores.set(muscleGroup, (scores.get(muscleGroup) ?? 0) + coefficient);
    });
  });

  const chest = scores.get('chest') ?? 0;
  const lower = sumMuscles(scores, lowerMuscles);
  const core = sumMuscles(scores, coreMuscles);
  const back = sumMuscles(scores, backMuscles);
  const shoulders = sumMuscles(scores, shoulderMuscles);
  const arms = sumMuscles(scores, armMuscles);
  const upper = chest + back + shoulders + arms;
  const body = upper + lower;
  const total = body + core;

  if (total <= 0) {
    return 'other';
  }

  if (body > 0 && upper / body >= 0.25 && lower / body >= 0.25) {
    return 'full_body';
  }

  if (body > 0 && lower / body >= 0.65) {
    return 'legs';
  }

  if (core / total >= 0.6) {
    return 'core';
  }

  if (upper <= 0) {
    return 'other';
  }

  const torso = chest + back;

  if (
    torso / upper >= 0.3 &&
    chest / torso >= 0.25 &&
    back / torso >= 0.25
  ) {
    return 'upper';
  }

  if (torso / upper <= 0.3) {
    if (shoulders / upper >= 0.25 && arms / upper >= 0.25) {
      return 'sharms';
    }

    return shoulders >= arms ? 'shoulders' : 'arms';
  }

  const push = sumMuscles(scores, pushMuscles);
  const pull = sumMuscles(scores, pullMuscles);

  if (push >= pull * 1.25) {
    return 'push';
  }

  if (pull >= push * 1.25) {
    return 'pull';
  }

  return 'upper';
}

export function inferQuickWorkoutName(
  sets: NamingSet[],
  exercises: Record<string, ExerciseMuscleData | undefined>
): string {
  return workoutNames[inferWorkoutCategory(sets, exercises)];
}

const getSessionTime = (value: string) => {
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : 0;
};

export function backfillRecentQuickWorkoutNames(
  state: WorkoutState,
  limit = 10
): number {
  if (
    (state.quickWorkoutNamingVersion ?? 0) >=
    QUICK_WORKOUT_NAME_BACKFILL_VERSION
  ) {
    return 0;
  }

  const sessions = Object.values(state.workoutSessions)
    .filter(
      (session) =>
        session.status === 'completed' &&
        !session.workoutDayTemplateId &&
        session.name.trim() === 'Quick Workout'
    )
    .sort(
      (a, b) =>
        getSessionTime(b.endedAt ?? b.startedAt) -
        getSessionTime(a.endedAt ?? a.startedAt)
    )
    .slice(0, Math.max(0, limit));

  let renamed = 0;

  sessions.forEach((session) => {
    const sets = session.setIds
      .map((setId) => state.workoutSets[setId])
      .filter((set): set is WorkoutSet => Boolean(set));
    const inferredName = inferQuickWorkoutName(sets, state.exercises);

    if (inferredName !== 'Quick Workout') {
      session.name = inferredName;
      renamed += 1;
    }
  });

  state.quickWorkoutNamingVersion = QUICK_WORKOUT_NAME_BACKFILL_VERSION;
  return renamed;
}
