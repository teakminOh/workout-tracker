import { toLocalDateKey } from '@/features/activity/activity-calories';
import type { StepHistoryResult } from '@/features/steps/step-tracker-provider';
import type { WorkoutSession } from '@/types/workout';

export type ActivityStreakSummary = {
  current: number;
  longest: number;
  isCurrentComplete: boolean;
  isLongestComplete: boolean;
};

type StreakSession = Pick<WorkoutSession, 'endedAt' | 'startedAt' | 'status'>;

function dateFromKey(key: string) {
  return new Date(`${key}T12:00:00`);
}

function shiftDateKey(key: string, days: number) {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + days);
  return toLocalDateKey(date);
}

function isConsecutive(previous: string, current: string) {
  return shiftDateKey(previous, 1) === current;
}

export function formatActivityStreakValue(value: number, isComplete: boolean) {
  return `${value}${isComplete ? '' : '+'}`;
}

export function calculateActivityStreak({
  dailyStepGoal,
  hasStepSource,
  sessions,
  stepHistory,
  today,
}: {
  dailyStepGoal: number;
  hasStepSource: boolean;
  sessions: StreakSession[];
  stepHistory: StepHistoryResult;
  today: string;
}): ActivityStreakSummary {
  const workoutDays = new Set(
    sessions
      .filter((session) => session.status === 'completed')
      .map((session) => toLocalDateKey(new Date(session.endedAt ?? session.startedAt)))
      .filter((date) => date <= today)
  );
  const stepDays = new Set(
    stepHistory.days
      .filter((day) => day.date <= today && day.steps >= dailyStepGoal)
      .map((day) => day.date)
  );
  const activeDays = new Set([...workoutDays, ...stepDays]);

  const isStepDayKnown = (date: string) =>
    !hasStepSource ||
    (stepHistory.coverageStart !== null && date >= stepHistory.coverageStart && date <= today);

  const currentStart = activeDays.has(today) ? today : shiftDateKey(today, -1);
  let current = 0;
  let currentCursor = currentStart;
  while (activeDays.has(currentCursor)) {
    current += 1;
    currentCursor = shiftDateKey(currentCursor, -1);
  }
  const isCurrentComplete = isStepDayKnown(currentCursor);

  const sortedActiveDays = [...activeDays].sort();
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  sortedActiveDays.forEach((date) => {
    run = previous !== null && isConsecutive(previous, date) ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  });

  return {
    current,
    longest,
    isCurrentComplete,
    isLongestComplete: !hasStepSource || stepHistory.isComplete,
  };
}
