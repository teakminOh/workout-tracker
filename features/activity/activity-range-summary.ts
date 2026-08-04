import { calculateDailyActiveCalories, toLocalDateKey } from '@/features/activity/activity-calories';
import type { StepHistoryResult } from '@/features/steps/step-tracker-provider';
import type { WorkoutSession } from '@/types/workout';

export type ActivityRangeMetric = {
  average: number;
  coverageEnd: string;
  coverageStart: string;
  days: number;
  isComplete: boolean;
  total: number;
};

export type ActivityRangeSummary = {
  calories: ActivityRangeMetric | null;
  steps: ActivityRangeMetric | null;
};

function dayCountBetween(startDate: string, endDate: string) {
  const start = new Date(`${startDate}T12:00:00`);
  const end = new Date(`${endDate}T12:00:00`);
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1);
}

function earliestWorkoutDate(
  sessions: Pick<WorkoutSession, 'activeCalories' | 'startedAt' | 'status'>[],
  requestedStart: string | null,
  endDate: string
) {
  return sessions
    .filter((session) => {
      if (session.status !== 'completed' || session.activeCalories === undefined) return false;
      const date = toLocalDateKey(new Date(session.startedAt));
      return date <= endDate && (requestedStart === null || date >= requestedStart);
    })
    .map((session) => toLocalDateKey(new Date(session.startedAt)))
    .sort()[0] ?? null;
}

export function calculateActivityRangeSummary({
  bodyweightKg,
  endDate,
  hasStepSource,
  requestedStart,
  sessions,
  stepHistory,
}: {
  bodyweightKg?: number;
  endDate: string;
  hasStepSource: boolean;
  requestedStart: string | null;
  sessions: Pick<WorkoutSession, 'activeCalories' | 'startedAt' | 'status'>[];
  stepHistory: StepHistoryResult;
}): ActivityRangeSummary {
  const stepStart = stepHistory.coverageStart;
  const stepDays = stepStart ? dayCountBetween(stepStart, endDate) : 0;
  const totalSteps = stepHistory.days.reduce((total, day) => total + Math.max(0, day.steps), 0);
  const steps = stepStart
    ? {
        average: Math.round(totalSteps / stepDays),
        coverageEnd: endDate,
        coverageStart: stepStart,
        days: stepDays,
        isComplete: stepHistory.isComplete,
        total: totalSteps,
      }
    : null;

  const workoutStart = earliestWorkoutDate(sessions, requestedStart, endDate);
  const caloriesStart = [stepStart, workoutStart]
    .filter((date): date is string => date !== null)
    .sort()[0] ?? null;
  if (!caloriesStart) {
    return { calories: null, steps };
  }

  const calorieDays = dayCountBetween(caloriesStart, endDate);
  const dailyCalories = calculateDailyActiveCalories({
    bodyweightKg,
    dayCount: calorieDays,
    hasStepData: hasStepSource && stepStart !== null,
    now: new Date(`${endDate}T12:00:00`),
    sessions,
    stepDays: stepHistory.days,
  });
  const totalCalories = dailyCalories.reduce((total, day) => total + day.activeCalories, 0);
  const isComplete =
    stepStart !== null &&
    stepHistory.isComplete &&
    dailyCalories.every((day) => day.isComplete);

  return {
    steps,
    calories: {
      average: Math.round(totalCalories / calorieDays),
      coverageEnd: endDate,
      coverageStart: caloriesStart,
      days: calorieDays,
      isComplete,
      total: totalCalories,
    },
  };
}
