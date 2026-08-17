import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { calculateActivityStreak } from '@/features/activity/activity-streak';
import {
  DEFAULT_DAILY_STEP_GOAL,
  type StepHistoryResult,
  useStepTracker,
} from '@/features/steps/step-tracker-provider';
import { selectAllCompletedSessions } from '@/features/workouts/workout-selectors';
import { useAppSelector } from '@/store/hooks';

function shiftDateKey(key: string, days: number) {
  const date = new Date(`${key}T12:00:00`);
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function useActivityStreak({
  requestLifetimeHistory = false,
  today,
}: {
  requestLifetimeHistory?: boolean;
  today: string;
}) {
  const sessions = useAppSelector(selectAllCompletedSessions);
  const dailyStepGoal =
    useAppSelector((state) => state.workout.profile?.dailyStepGoal) ??
    DEFAULT_DAILY_STEP_GOAL;
  const {
    days,
    healthConnectStatus,
    loadStepHistory,
    requestHealthHistoryAccess,
    source,
  } = useStepTracker();
  const [history, setHistory] = useState<StepHistoryResult>({
    coverageStart: days[0]?.date ?? null,
    days,
    isComplete: source === 'none',
  });
  const [isLoading, setIsLoading] = useState(source !== 'none');
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const historyPermissionAttempted = useRef(false);

  useEffect(() => {
    if (
      requestLifetimeHistory &&
      source === 'healthConnect' &&
      healthConnectStatus.canReadSteps &&
      !healthConnectStatus.canReadHistory &&
      !historyPermissionAttempted.current
    ) {
      historyPermissionAttempted.current = true;
      void requestHealthHistoryAccess();
    }
  }, [
    healthConnectStatus.canReadHistory,
    healthConnectStatus.canReadSteps,
    requestHealthHistoryAccess,
    requestLifetimeHistory,
    source,
  ]);

  useEffect(() => {
    if (source === 'none') {
      setHistory({ coverageStart: null, days: [], isComplete: true });
      setIsLoading(false);
      setError(null);
      return;
    }

    const id = ++requestId.current;
    const requestedStart = requestLifetimeHistory
      ? null
      : source === 'preview'
        ? null
        : shiftDateKey(today, -29);
    setIsLoading(true);
    setError(null);
    void loadStepHistory(requestedStart, today)
      .then((nextHistory) => {
        if (id === requestId.current) setHistory(nextHistory);
      })
      .catch((caughtError) => {
        if (id === requestId.current) {
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : 'Unable to load streak history.'
          );
        }
      })
      .finally(() => {
        if (id === requestId.current) setIsLoading(false);
      });

    return () => {
      requestId.current += 1;
    };
  }, [
    healthConnectStatus.canReadHistory,
    loadStepHistory,
    requestLifetimeHistory,
    source,
    today,
  ]);

  const streak = useMemo(
    () =>
      calculateActivityStreak({
        dailyStepGoal,
        hasStepSource: source !== 'none',
        sessions,
        stepHistory: history,
        today,
      }),
    [dailyStepGoal, history, sessions, source, today]
  );

  const requestFullHistory = useCallback(
    () => requestHealthHistoryAccess(),
    [requestHealthHistoryAccess]
  );

  return {
    ...streak,
    canRequestFullHistory:
      source === 'healthConnect' &&
      healthConnectStatus.canReadSteps &&
      !healthConnectStatus.canReadHistory,
    error,
    isLoading,
    requestFullHistory,
  };
}
