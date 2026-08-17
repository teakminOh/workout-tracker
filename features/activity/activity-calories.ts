import type { DailyStepTotal } from '@/modules/step-tracker';
import type { WorkoutSession } from '@/types/workout';

export const STEP_CALORIE_CALCULATION_VERSION = 1 as const;
export const DEFAULT_ACTIVITY_TREND_DAYS = 7;
export const DEFAULT_DAILY_ACTIVE_CALORIE_GOAL = 500;

export type DailyActiveCalories = {
  date: string;
  steps: number;
  stepCalories: number | null;
  workoutCalories: number;
  activeCalories: number;
  isComplete: boolean;
};

type CalculateDailyActiveCaloriesInput = {
  bodyweightKg?: number;
  dayCount?: number;
  hasStepData: boolean;
  now?: Date;
  sessions: Pick<WorkoutSession, 'activeCalories' | 'startedAt' | 'status'>[];
  stepDays: DailyStepTotal[];
};

export function toLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getRecentLocalDateKeys(dayCount: number, now = new Date()) {
  return Array.from({ length: dayCount }, (_, index) => {
    const date = new Date(now);
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (dayCount - index - 1));
    return toLocalDateKey(date);
  });
}

export function estimateStepActiveCalories(steps: number, bodyweightKg?: number) {
  if (
    !Number.isFinite(steps) ||
    steps < 0 ||
    !bodyweightKg ||
    !Number.isFinite(bodyweightKg) ||
    bodyweightKg <= 0
  ) {
    return null;
  }

  return Math.max(0, Math.round(steps * bodyweightKg * 0.0005));
}

export function calculateDailyActiveCalories({
  bodyweightKg,
  dayCount = DEFAULT_ACTIVITY_TREND_DAYS,
  hasStepData,
  now = new Date(),
  sessions,
  stepDays,
}: CalculateDailyActiveCaloriesInput): DailyActiveCalories[] {
  const dateKeys = getRecentLocalDateKeys(dayCount, now);
  const stepsByDate = new Map(stepDays.map((day) => [day.date, Math.max(0, day.steps)]));
  const workoutCaloriesByDate = new Map<string, number>();

  sessions.forEach((session) => {
    if (
      session.status !== 'completed' ||
      session.activeCalories === undefined ||
      !Number.isFinite(session.activeCalories)
    ) {
      return;
    }

    const startedAt = new Date(session.startedAt);
    if (!Number.isFinite(startedAt.getTime())) {
      return;
    }

    const dateKey = toLocalDateKey(startedAt);
    workoutCaloriesByDate.set(
      dateKey,
      (workoutCaloriesByDate.get(dateKey) ?? 0) + Math.max(0, session.activeCalories)
    );
  });

  return dateKeys.map((date) => {
    const steps = stepsByDate.get(date) ?? 0;
    const stepCalories = hasStepData
      ? estimateStepActiveCalories(steps, bodyweightKg)
      : null;
    const workoutCalories = Math.round(workoutCaloriesByDate.get(date) ?? 0);

    return {
      date,
      steps,
      stepCalories,
      workoutCalories,
      activeCalories: workoutCalories + (stepCalories ?? 0),
      isComplete: stepCalories !== null,
    };
  });
}
