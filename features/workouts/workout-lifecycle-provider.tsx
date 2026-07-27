import { type PropsWithChildren, useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import {
  selectActiveSessionSets,
  selectActiveWorkoutSession,
} from '@/features/workouts/workout-selectors';
import {
  getWorkoutAutoPauseTime,
  isWorkoutPaused,
} from '@/features/workouts/workout-timing';
import { pauseCurrentWorkout } from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';

export function WorkoutLifecycleProvider({ children }: PropsWithChildren) {
  const dispatch = useAppDispatch();
  const activeSession = useAppSelector(selectActiveWorkoutSession);
  const activeSets = useAppSelector(selectActiveSessionSets);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');

  const checkForAutoPause = useCallback(() => {
    if (!activeSession || isWorkoutPaused(activeSession)) {
      return;
    }

    const autoPauseTime = getWorkoutAutoPauseTime(activeSession, activeSets);

    if (Number.isFinite(autoPauseTime) && Date.now() >= autoPauseTime) {
      dispatch(pauseCurrentWorkout({ pausedAt: new Date(autoPauseTime).toISOString() }));
    }
  }, [activeSession, activeSets, dispatch]);

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      setIsAppActive(nextState === 'active');
    });

    return () => appStateSubscription.remove();
  }, []);

  useEffect(() => {
    if (!isAppActive) {
      return;
    }

    checkForAutoPause();

    if (!activeSession || isWorkoutPaused(activeSession)) {
      return;
    }

    const timer = setInterval(checkForAutoPause, 1000);

    return () => clearInterval(timer);
  }, [activeSession, checkForAutoPause, isAppActive]);

  return children;
}
