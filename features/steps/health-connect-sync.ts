import type {
  DailyStepTotal,
  HealthConnectStatus,
  HealthConnectWeight,
} from '@/modules/step-tracker';
import type { UserProfile, WorkoutSession } from '@/types/workout';

export function canUseHealthConnectSteps(
  status: HealthConnectStatus,
  days: DailyStepTotal[]
) {
  return (
    status.canReadSteps &&
    (status.supportsOnDeviceSteps || days.some((day) => day.steps > 0))
  );
}

export function shouldImportHealthConnectWeight(
  weight: HealthConnectWeight | null,
  profile?: UserProfile
) {
  if (
    !weight ||
    !Number.isFinite(weight.kilograms) ||
    weight.kilograms <= 0
  ) {
    return false;
  }

  const measuredAt = new Date(weight.measuredAt).getTime();
  const currentWeightTime = profile?.bodyweightUpdatedAt
    ? new Date(profile.bodyweightUpdatedAt).getTime()
    : Number.NEGATIVE_INFINITY;

  return Number.isFinite(measuredAt) && measuredAt > currentWeightTime;
}

export function getWorkoutsEligibleForHealthConnectSync(
  sessions: WorkoutSession[],
  syncEnabledAt?: string
) {
  if (!syncEnabledAt) {
    return [];
  }

  const enabledTime = new Date(syncEnabledAt).getTime();
  if (!Number.isFinite(enabledTime)) {
    return [];
  }

  return sessions.filter((session) => {
    const endedTime = session.endedAt ? new Date(session.endedAt).getTime() : NaN;
    return (
      session.status === 'completed' &&
      session.healthConnectSyncVersion !== (session.contentRevision ?? 1) &&
      Number.isFinite(endedTime) &&
      (session.healthConnectSyncVersion !== undefined || endedTime >= enabledTime)
    );
  });
}
