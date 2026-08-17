import { useMemo } from 'react';

import {
  calculateDailyActiveCalories,
  type DailyActiveCalories,
} from '@/features/activity/activity-calories';
import { useStepTracker } from '@/features/steps/step-tracker-provider';
import { PREVIEW_BODYWEIGHT_KG } from '@/features/steps/expo-go-activity-preview';
import { selectAllCompletedSessions } from '@/features/workouts/workout-selectors';
import { useAppSelector } from '@/store/hooks';

type DailyActivityCalories = {
  averageCalories: number;
  days: DailyActiveCalories[];
  isComplete: boolean;
  today: DailyActiveCalories;
  totalCalories: number;
};

export function useDailyActiveCalories(): DailyActivityCalories {
  const { days: stepDays, source } = useStepTracker();
  const bodyweightKg = useAppSelector((state) => state.workout.profile?.bodyweightKg);
  const completedSessions = useAppSelector(selectAllCompletedSessions);

  const days = useMemo(
    () =>
      calculateDailyActiveCalories({
        bodyweightKg: source === 'preview' ? (bodyweightKg ?? PREVIEW_BODYWEIGHT_KG) : bodyweightKg,
        hasStepData: source !== 'none',
        sessions: completedSessions,
        stepDays,
      }),
    [bodyweightKg, completedSessions, source, stepDays]
  );
  const totalCalories = days.reduce((total, day) => total + day.activeCalories, 0);
  const completeDays = days.filter((day) => day.isComplete);

  return {
    averageCalories:
      completeDays.length > 0
        ? Math.round(
            completeDays.reduce((total, day) => total + day.activeCalories, 0) /
              completeDays.length
          )
        : 0,
    days,
    isComplete: days.every((day) => day.isComplete),
    today: days[days.length - 1],
    totalCalories,
  };
}
