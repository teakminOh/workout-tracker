export const ESTIMATED_STRIDE_METERS = 0.75;
export const ESTIMATED_WALKING_STEPS_PER_MINUTE = 100;

export type DailyActivityDisplayMetrics = {
  activeCalories: number;
  distanceKilometers: number;
  distanceIsEstimated: boolean;
  moveMinutes: number;
};

export function resolveDailyActivityDisplayMetrics({
  activeCalories,
  externalExerciseMinutes,
  healthDistanceMeters,
  localWorkoutSeconds,
  steps,
}: {
  activeCalories: number;
  externalExerciseMinutes?: number | null;
  healthDistanceMeters?: number | null;
  localWorkoutSeconds: number;
  steps: number;
}): DailyActivityDisplayMetrics {
  const safeSteps = Number.isFinite(steps) ? Math.max(0, steps) : 0;
  const nativeDistance = Number.isFinite(healthDistanceMeters) && (healthDistanceMeters ?? 0) > 0
    ? Math.max(0, healthDistanceMeters as number)
    : null;
  const walkingMinutes = safeSteps / ESTIMATED_WALKING_STEPS_PER_MINUTE;
  const externalMinutes = Number.isFinite(externalExerciseMinutes)
    ? Math.max(0, externalExerciseMinutes ?? 0)
    : 0;
  const workoutMinutes = Number.isFinite(localWorkoutSeconds)
    ? Math.max(0, localWorkoutSeconds) / 60
    : 0;

  return {
    activeCalories: Math.max(0, Math.round(Number.isFinite(activeCalories) ? activeCalories : 0)),
    distanceKilometers: (nativeDistance ?? safeSteps * ESTIMATED_STRIDE_METERS) / 1000,
    distanceIsEstimated: nativeDistance === null,
    moveMinutes: Math.max(0, Math.round(Math.max(walkingMinutes, externalMinutes) + workoutMinutes)),
  };
}

export function formatDistanceKilometers(distance: number) {
  const digits = distance < 10 ? 2 : 1;
  return Math.max(0, distance).toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
