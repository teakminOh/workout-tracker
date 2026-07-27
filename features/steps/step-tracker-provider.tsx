import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';

import {
  addStepCountListener,
  clearStepHistory,
  getDailySteps,
  getStepTrackerStatus,
  isStepTrackerNativeModuleAvailable,
  startStepTracking,
  stopStepTracking,
  type DailyStepTotal,
  type StepTrackerStatus,
} from '@/modules/step-tracker';

export const DEFAULT_DAILY_STEP_GOAL = 10_000;

type StepTrackerContextValue = {
  days: DailyStepTotal[];
  todaySteps: number;
  status: StepTrackerStatus;
  isLoading: boolean;
  error: string | null;
  notificationPermissionGranted: boolean | null;
  refresh: () => Promise<void>;
  enableTracking: () => Promise<boolean>;
  disableTracking: () => Promise<void>;
  clearHistory: () => Promise<void>;
};

const initialStatus: StepTrackerStatus = {
  isSupported: false,
  isPermissionGranted: false,
  isTrackingEnabled: false,
  isServiceRunning: false,
};

const StepTrackerContext = createContext<StepTrackerContextValue | null>(null);

function toLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getRecentDateRange(dayCount: number) {
  const end = new Date();
  const start = new Date(end);
  start.setDate(end.getDate() - (dayCount - 1));
  return { start: toLocalDateKey(start), end: toLocalDateKey(end) };
}

function getAndroidApiLevel() {
  return typeof Platform.Version === 'number' ? Platform.Version : Number(Platform.Version);
}

async function hasNotificationPermission() {
  if (Platform.OS !== 'android' || getAndroidApiLevel() < 33) {
    return true;
  }
  return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
}

export function StepTrackerProvider({ children }: PropsWithChildren) {
  const [days, setDays] = useState<DailyStepTotal[]>([]);
  const [status, setStatus] = useState<StepTrackerStatus>(initialStatus);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notificationPermissionGranted, setNotificationPermissionGranted] = useState<
    boolean | null
  >(null);

  const refresh = useCallback(async () => {
    if (Platform.OS !== 'android' || !isStepTrackerNativeModuleAvailable) {
      setStatus(initialStatus);
      setDays([]);
      setNotificationPermissionGranted(null);
      setIsLoading(false);
      return;
    }

    try {
      const range = getRecentDateRange(7);
      const [nextStatus, nextDays, hasNotifications] = await Promise.all([
        getStepTrackerStatus(),
        getDailySteps(range.start, range.end),
        hasNotificationPermission(),
      ]);
      setStatus(nextStatus);
      setDays(nextDays);
      setNotificationPermissionGranted(hasNotifications);
      setError(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Unable to read step data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();

    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refresh();
      }
    });
    const stepSubscription = addStepCountListener((event) => {
      setDays((currentDays) => {
        const existingIndex = currentDays.findIndex((day) => day.date === event.date);
        if (existingIndex < 0) {
          void refresh();
          return currentDays;
        }

        return currentDays.map((day, index) => (index === existingIndex ? event : day));
      });
    });

    return () => {
      appStateSubscription.remove();
      stepSubscription?.remove();
    };
  }, [refresh]);

  const enableTracking = useCallback(async () => {
    if (Platform.OS !== 'android' || !isStepTrackerNativeModuleAvailable) {
      setError('Step tracking requires an Android development or production build.');
      return false;
    }

    setError(null);

    try {
      if (getAndroidApiLevel() >= 29) {
        const activityPermission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION,
          {
            title: 'Allow step tracking',
            message:
              'Workout Tracker uses physical activity access to count your steps while tracking is enabled.',
            buttonPositive: 'Allow',
            buttonNegative: 'Not now',
          }
        );

        if (activityPermission !== PermissionsAndroid.RESULTS.GRANTED) {
          setError('Physical activity permission is required to count steps.');
          await refresh();
          return false;
        }
      }

      if (getAndroidApiLevel() >= 33) {
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS, {
          title: 'Show your live step count',
          message:
            'Allow notifications to keep the required step-tracking status and today’s count visible.',
          buttonPositive: 'Allow',
          buttonNegative: 'Not now',
        });
      }

      await startStepTracking();
      await refresh();
      return true;
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Unable to start tracking.');
      await refresh();
      return false;
    }
  }, [refresh]);

  const disableTracking = useCallback(async () => {
    try {
      await stopStepTracking();
      setError(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Unable to stop tracking.');
    } finally {
      await refresh();
    }
  }, [refresh]);

  const clearHistory = useCallback(async () => {
    try {
      await clearStepHistory();
      setError(null);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error ? caughtError.message : 'Unable to clear step history.'
      );
    } finally {
      await refresh();
    }
  }, [refresh]);

  const todayKey = toLocalDateKey(new Date());
  const todaySteps = days.find((day) => day.date === todayKey)?.steps ?? 0;

  const value = useMemo(
    () => ({
      days,
      todaySteps,
      status,
      isLoading,
      error,
      notificationPermissionGranted,
      refresh,
      enableTracking,
      disableTracking,
      clearHistory,
    }),
    [
      days,
      todaySteps,
      status,
      isLoading,
      error,
      notificationPermissionGranted,
      refresh,
      enableTracking,
      disableTracking,
      clearHistory,
    ]
  );

  return <StepTrackerContext.Provider value={value}>{children}</StepTrackerContext.Provider>;
}

export function useStepTracker() {
  const value = useContext(StepTrackerContext);

  if (!value) {
    throw new Error('useStepTracker must be used within StepTrackerProvider.');
  }

  return value;
}
