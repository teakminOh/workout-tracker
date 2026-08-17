import Constants, { ExecutionEnvironment } from 'expo-constants';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';

import {
  addStepCountListener,
  clearStepHistory,
  deleteHealthConnectWorkout,
  exportSensorHistory,
  getDailySteps,
  getHealthConnectDailySteps,
  getHealthConnectDailyActivity,
  getHealthConnectStatus,
  getLatestHealthConnectWeight,
  getStepTrackerStatus,
  isStepTrackerNativeModuleAvailable,
  openHealthConnectSettings,
  requestHealthConnectPermission,
  startStepTracking,
  stopStepTracking,
  writeHealthConnectWorkout,
  type DailyStepTotal,
  type DailyHealthActivity,
  type HealthConnectStatus,
  type StepTrackerStatus,
} from '@/modules/step-tracker';
import { selectAllCompletedSessions } from '@/features/workouts/workout-selectors';
import {
  markHealthConnectDeletionComplete,
  markWorkoutHealthConnectSynced,
  updateProfile,
} from '@/features/workouts/workout-slice';
import {
  canUseHealthConnectSteps,
  getWorkoutsEligibleForHealthConnectSync,
  shouldImportHealthConnectWeight,
} from '@/features/steps/health-connect-sync';
import { fillDailyStepRange } from '@/features/steps/step-history';
import {
  getExpoGoPreviewStartDate,
  getExpoGoPreviewStepHistory,
  shouldUseExpoGoActivityPreview,
} from '@/features/steps/expo-go-activity-preview';
import { useAppDispatch, useAppSelector } from '@/store/hooks';

export const DEFAULT_DAILY_STEP_GOAL = 10_000;
const emptyPendingWorkoutDeletions: Record<string, string> = {};

export type StepDataSource = 'healthConnect' | 'sensor' | 'preview' | 'none';

export type StepHistoryResult = {
  coverageStart: string | null;
  days: DailyStepTotal[];
  isComplete: boolean;
};

type StepTrackerContextValue = {
  days: DailyStepTotal[];
  healthActivityDays: DailyHealthActivity[];
  sensorDays: DailyStepTotal[];
  todaySteps: number;
  source: StepDataSource;
  sensorStatus: StepTrackerStatus;
  healthConnectStatus: HealthConnectStatus;
  healthConnectHasStepData: boolean;
  healthConnectSyncError: string | null;
  isLoading: boolean;
  error: string | null;
  notificationPermissionGranted: boolean | null;
  refresh: () => Promise<void>;
  loadStepHistory: (startDate: string | null, endDate: string) => Promise<StepHistoryResult>;
  requestHealthHistoryAccess: () => Promise<boolean>;
  connectHealthConnect: () => Promise<boolean>;
  manageHealthConnect: () => Promise<void>;
  enableSensorTracking: () => Promise<boolean>;
  disableSensorTracking: () => Promise<void>;
  clearSensorHistory: () => Promise<void>;
};

const initialSensorStatus: StepTrackerStatus = {
  isSupported: false,
  isPermissionGranted: false,
  isTrackingEnabled: false,
  isServiceRunning: false,
};

const initialHealthConnectStatus: HealthConnectStatus = {
  availability: 'unavailable',
  canReadHistory: false,
  canReadDistance: false,
  canReadExercise: false,
  canReadSteps: false,
  canReadWeight: false,
  canWriteActiveCalories: false,
  canWriteExercise: false,
  isPermissionGranted: false,
  supportsOnDeviceSteps: false,
};

const isExpoGoActivityPreview = shouldUseExpoGoActivityPreview({
  isDevelopment: __DEV__,
  executionEnvironment: Constants.executionEnvironment,
});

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
  const dispatch = useAppDispatch();
  const profile = useAppSelector((state) => state.workout.profile);
  const completedSessions = useAppSelector(selectAllCompletedSessions);
  const pendingWorkoutDeletions = useAppSelector(
    (state) =>
      state.workout.pendingHealthConnectWorkoutDeletions ?? emptyPendingWorkoutDeletions
  );
  const [days, setDays] = useState<DailyStepTotal[]>([]);
  const [healthActivityDays, setHealthActivityDays] = useState<DailyHealthActivity[]>([]);
  const [sensorDays, setSensorDays] = useState<DailyStepTotal[]>([]);
  const [source, setSource] = useState<StepDataSource>('none');
  const [sensorStatus, setSensorStatus] = useState<StepTrackerStatus>(initialSensorStatus);
  const [healthConnectStatus, setHealthConnectStatus] =
    useState<HealthConnectStatus>(initialHealthConnectStatus);
  const [healthConnectHasStepData, setHealthConnectHasStepData] = useState(false);
  const [healthConnectSyncError, setHealthConnectSyncError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notificationPermissionGranted, setNotificationPermissionGranted] = useState<
    boolean | null
  >(null);
  const refreshInProgress = useRef<Promise<void> | null>(null);

  const refresh = useCallback(async () => {
    if (refreshInProgress.current) {
      return refreshInProgress.current;
    }

    const operation = (async () => {
      if (isExpoGoActivityPreview) {
        const range = getRecentDateRange(7);
        setSensorStatus(initialSensorStatus);
        setHealthConnectStatus(initialHealthConnectStatus);
        setHealthConnectHasStepData(false);
        setHealthConnectSyncError(null);
        setDays(getExpoGoPreviewStepHistory(range.start, range.end));
        setHealthActivityDays([]);
        setSensorDays([]);
        setSource('preview');
        setNotificationPermissionGranted(null);
        setError(null);
        setIsLoading(false);
        return;
      }

      if (Platform.OS !== 'android' || !isStepTrackerNativeModuleAvailable) {
        setSensorStatus(initialSensorStatus);
        setHealthConnectStatus(initialHealthConnectStatus);
        setHealthConnectHasStepData(false);
        setHealthConnectSyncError(null);
        setDays([]);
        setHealthActivityDays([]);
        setSensorDays([]);
        setSource('none');
        setNotificationPermissionGranted(null);
        setIsLoading(false);
        return;
      }

      try {
        const range = getRecentDateRange(7);
        const [nextSensorStatus, nextHealthConnectStatus, nextSensorDays, hasNotifications] =
          await Promise.all([
            getStepTrackerStatus(),
            getHealthConnectStatus(),
            getDailySteps(range.start, range.end),
            hasNotificationPermission(),
          ]);

        setSensorStatus(nextSensorStatus);
        setHealthConnectStatus(nextHealthConnectStatus);
        setSensorDays(nextSensorDays);
        setNotificationPermissionGranted(hasNotifications);

        let nextHealthConnectDays: DailyStepTotal[] = [];
        let nextHealthActivityDays: DailyHealthActivity[] = [];
        if (
          nextHealthConnectStatus.availability === 'available' &&
          nextHealthConnectStatus.canReadSteps
        ) {
          const records = await getHealthConnectDailySteps(range.start, range.end);
          nextHealthConnectDays = fillDailyStepRange(range.start, range.end, records);
        }
        if (
          nextHealthConnectStatus.availability === 'available' &&
          (nextHealthConnectStatus.canReadDistance || nextHealthConnectStatus.canReadExercise)
        ) {
          nextHealthActivityDays = await getHealthConnectDailyActivity(range.start, range.end);
        }
        setHealthActivityDays(nextHealthActivityDays);
        const hasRecentHealthConnectSteps = nextHealthConnectDays.some((day) => day.steps > 0);
        const useHealthConnectSteps = canUseHealthConnectSteps(
          nextHealthConnectStatus,
          nextHealthConnectDays
        );
        setHealthConnectHasStepData(hasRecentHealthConnectSteps);

        if (useHealthConnectSteps) {
          setSource('healthConnect');
          if (nextSensorStatus.isTrackingEnabled) {
            await stopStepTracking();
            setSensorStatus(await getStepTrackerStatus());
          }
          setDays(nextHealthConnectDays);
        } else {
          setDays(nextSensorDays);
          setSource(nextSensorStatus.isTrackingEnabled ? 'sensor' : 'none');
        }

        if (nextHealthConnectStatus.canReadWeight) {
          try {
            const latestWeight = await getLatestHealthConnectWeight();
            if (
              latestWeight &&
              shouldImportHealthConnectWeight(latestWeight, profile)
            ) {
              dispatch(
                updateProfile({
                  bodyweightKg: latestWeight.kilograms,
                  bodyweightSource: 'healthConnect',
                  bodyweightUpdatedAt: latestWeight.measuredAt,
                })
              );
            }
          } catch {
            // Weight access is optional; a failed import must not disable steps.
          }
        }

        const canWriteWorkouts =
          nextHealthConnectStatus.canWriteExercise &&
          nextHealthConnectStatus.canWriteActiveCalories;
        let syncEnabledAt = profile?.healthConnectWorkoutSyncEnabledAt;

        if (canWriteWorkouts && !syncEnabledAt) {
          syncEnabledAt = new Date().toISOString();
          dispatch(updateProfile({ healthConnectWorkoutSyncEnabledAt: syncEnabledAt }));
        }

        if (canWriteWorkouts && syncEnabledAt) {
          let nextSyncError: string | null = null;
          for (const sessionId of Object.keys(pendingWorkoutDeletions)) {
            try {
              if (await deleteHealthConnectWorkout(sessionId)) {
                dispatch(markHealthConnectDeletionComplete({ sessionId }));
              }
            } catch (syncError) {
              nextSyncError = syncError instanceof Error
                ? syncError.message
                : 'Unable to delete a workout from Health Connect.';
              break;
            }
          }
          const sessionsToSync = getWorkoutsEligibleForHealthConnectSync(
            completedSessions,
            syncEnabledAt
          );

          for (const session of sessionsToSync) {
            try {
              const didWrite = await writeHealthConnectWorkout({
                activeCalories: session.activeCalories,
                endedAt: session.endedAt as string,
                sessionId: session.id,
                startedAt: session.startedAt,
                title: session.name,
                revision: session.contentRevision ?? 1,
              });
              if (didWrite) {
                dispatch(
                  markWorkoutHealthConnectSynced({
                    sessionId: session.id,
                    syncedAt: new Date().toISOString(),
                    revision: session.contentRevision ?? 1,
                  })
                );
              }
            } catch (syncError) {
              nextSyncError =
                syncError instanceof Error
                  ? syncError.message
                  : 'Unable to sync a completed workout to Health Connect.';
              break;
            }
          }
          setHealthConnectSyncError(nextSyncError);
        } else {
          setHealthConnectSyncError(null);
        }
        setError(null);
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : 'Unable to read step data.');
      } finally {
        setIsLoading(false);
      }
    })();

    refreshInProgress.current = operation;
    try {
      await operation;
    } finally {
      refreshInProgress.current = null;
    }
  }, [
    completedSessions,
    dispatch,
    profile?.bodyweightUpdatedAt,
    pendingWorkoutDeletions,
    profile?.healthConnectWorkoutSyncEnabledAt,
  ]);

  useEffect(() => {
    void refresh();

    let refreshInterval: ReturnType<typeof setInterval> | null = null;
    const updateRefreshInterval = (isActive: boolean) => {
      if (refreshInterval) {
        clearInterval(refreshInterval);
        refreshInterval = null;
      }
      if (isActive) {
        refreshInterval = setInterval(() => void refresh(), 60_000);
      }
    };

    updateRefreshInterval(AppState.currentState === 'active');
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      const isActive = nextState === 'active';
      updateRefreshInterval(isActive);
      if (isActive) {
        void refresh();
      }
    });
    const stepSubscription = addStepCountListener((event) => {
      setSensorDays((currentDays) =>
        currentDays.map((day) => (day.date === event.date ? event : day))
      );
      setDays((currentDays) =>
        source === 'sensor'
          ? currentDays.map((day) => (day.date === event.date ? event : day))
          : currentDays
      );
    });

    return () => {
      if (refreshInterval) {
        clearInterval(refreshInterval);
      }
      appStateSubscription.remove();
      stepSubscription?.remove();
    };
  }, [refresh, source]);

  const connectHealthConnect = useCallback(async () => {
    setError(null);
    try {
      const nextStatus = await requestHealthConnectPermission();
      if (
        nextStatus.canWriteExercise &&
        nextStatus.canWriteActiveCalories &&
        !profile?.healthConnectWorkoutSyncEnabledAt
      ) {
        dispatch(
          updateProfile({ healthConnectWorkoutSyncEnabledAt: new Date().toISOString() })
        );
      }
      await refresh();
      if (!nextStatus.canReadSteps) {
        setError('Health Connect step access was not granted. You can use the phone tracker.');
      }
      return nextStatus.canReadSteps;
    } catch (caughtError) {
      setError(
        caughtError instanceof Error ? caughtError.message : 'Unable to connect Health Connect.'
      );
      await refresh();
      return false;
    }
  }, [dispatch, profile?.healthConnectWorkoutSyncEnabledAt, refresh]);

  const requestHealthHistoryAccess = useCallback(async () => {
    try {
      const nextStatus = await requestHealthConnectPermission();
      await refresh();
      return nextStatus.canReadHistory;
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Unable to request Health Connect history access.'
      );
      return false;
    }
  }, [refresh]);

  const loadStepHistory = useCallback(
    async (requestedStart: string | null, endDate: string): Promise<StepHistoryResult> => {
      if (source === 'none') {
        return { coverageStart: null, days: [], isComplete: false };
      }

      if (source === 'preview') {
        const coverageStart = requestedStart ?? getExpoGoPreviewStartDate(endDate);
        return {
          coverageStart,
          days: getExpoGoPreviewStepHistory(coverageStart, endDate),
          isComplete: requestedStart !== null,
        };
      }

      if (source === 'sensor') {
        const history = await exportSensorHistory();
        const availableDates = Object.keys(history).sort();
        const firstAvailable = availableDates[0] ?? null;
        if (!firstAvailable) {
          return { coverageStart: null, days: [], isComplete: false };
        }
        const coverageStart = requestedStart
          ? requestedStart > firstAvailable
            ? requestedStart
            : firstAvailable
          : firstAvailable;
        return {
          coverageStart,
          days: fillDailyStepRange(
            coverageStart,
            endDate,
            Object.entries(history).map(([date, steps]) => ({ date, steps }))
          ),
          isComplete: requestedStart === null || firstAvailable <= requestedStart,
        };
      }

      const fallbackStart = getRecentDateRange(30).start;
      const queryStart = healthConnectStatus.canReadHistory
        ? (requestedStart ?? '2000-01-01')
        : requestedStart && requestedStart > fallbackStart
          ? requestedStart
          : fallbackStart;
      const records = await getHealthConnectDailySteps(queryStart, endDate);
      const firstRecord = records.map((day) => day.date).sort()[0] ?? null;
      const coverageStart = requestedStart
        ? healthConnectStatus.canReadHistory
          ? requestedStart
          : requestedStart > (firstRecord ?? queryStart)
            ? requestedStart
            : (firstRecord ?? queryStart)
        : firstRecord;
      if (!coverageStart) {
        return { coverageStart: null, days: [], isComplete: false };
      }
      return {
        coverageStart,
        days: fillDailyStepRange(coverageStart, endDate, records),
        isComplete:
          healthConnectStatus.canReadHistory &&
          (requestedStart === null || coverageStart <= requestedStart),
      };
    },
    [healthConnectStatus.canReadHistory, source]
  );

  const manageHealthConnect = useCallback(async () => {
    try {
      await openHealthConnectSettings();
      setError(null);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Unable to open Health Connect settings.'
      );
    }
  }, []);

  const enableSensorTracking = useCallback(async () => {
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
              'MinimalFit uses physical activity access to count your steps while tracking is enabled.',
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

  const disableSensorTracking = useCallback(async () => {
    try {
      await stopStepTracking();
      setError(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Unable to stop tracking.');
    } finally {
      await refresh();
    }
  }, [refresh]);

  const clearSensorHistory = useCallback(async () => {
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
      healthActivityDays,
      sensorDays,
      todaySteps,
      source,
      sensorStatus,
      healthConnectStatus,
      healthConnectHasStepData,
      healthConnectSyncError,
      isLoading,
      error,
      notificationPermissionGranted,
      refresh,
      loadStepHistory,
      requestHealthHistoryAccess,
      connectHealthConnect,
      manageHealthConnect,
      enableSensorTracking,
      disableSensorTracking,
      clearSensorHistory,
    }),
    [
      days,
      healthActivityDays,
      sensorDays,
      todaySteps,
      source,
      sensorStatus,
      healthConnectStatus,
      healthConnectHasStepData,
      healthConnectSyncError,
      isLoading,
      error,
      notificationPermissionGranted,
      refresh,
      loadStepHistory,
      requestHealthHistoryAccess,
      connectHealthConnect,
      manageHealthConnect,
      enableSensorTracking,
      disableSensorTracking,
      clearSensorHistory,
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
