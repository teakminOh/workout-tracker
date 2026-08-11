import * as Notifications from 'expo-notifications';
import { useRouter, type Href } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { Palette } from '@/constants/theme';
import { triggerRestReadyHaptic } from '@/features/workouts/workout-feedback-haptics';
import {
  cancelRestNotification,
  getRestNotificationPermission,
  REST_NOTIFICATION_CHANNEL_ID,
  REST_NOTIFICATION_TYPE,
  scheduleRestNotification,
  type RestNotificationPermission,
} from '@/features/workouts/workout-rest-notifications';
import { getRestTimerRemainingSeconds } from '@/features/workouts/workout-rest-timer';
import { selectActiveWorkoutSession } from '@/features/workouts/workout-selectors';
import { markCurrentRestTimerHandled } from '@/features/workouts/workout-slice';
import {
  canScheduleExactAlarmsAsync,
  openExactAlarmSettingsAsync,
} from '@/modules/workout-alarm';
import { useAppDispatch, useAppSelector } from '@/store/hooks';

export type ExactAlarmAccess =
  | 'checking'
  | 'granted'
  | 'denied'
  | 'not_required'
  | 'unavailable';

type WorkoutFeedbackContextValue = {
  permission: RestNotificationPermission;
  exactAlarmAccess: ExactAlarmAccess;
  isRequestingPermission: boolean;
  isRequestingExactAlarmAccess: boolean;
  requestRestNotificationPermission: () => Promise<RestNotificationPermission>;
  requestExactAlarmAccess: () => Promise<ExactAlarmAccess>;
  openNotificationSettings: () => Promise<void>;
};

const WorkoutFeedbackContext = createContext<WorkoutFeedbackContextValue>({
  permission: 'unavailable',
  exactAlarmAccess: 'unavailable',
  isRequestingPermission: false,
  isRequestingExactAlarmAccess: false,
  requestRestNotificationPermission: async () => 'unavailable',
  requestExactAlarmAccess: async () => 'unavailable',
  openNotificationSettings: async () => undefined,
});

const ensureRestNotificationChannel = async () => {
  if (Platform.OS !== 'android') {
    return;
  }

  await Notifications.setNotificationChannelAsync(REST_NOTIFICATION_CHANNEL_ID, {
    name: 'Workout rest timers',
    description: 'Alerts when a workout rest period is complete.',
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: Palette.accent,
    sound: 'default',
    vibrationPattern: [0, 180, 100, 220],
  });
};

const getExactAlarmAccess = async (): Promise<ExactAlarmAccess> => {
  if (Platform.OS !== 'android') {
    return 'not_required';
  }

  try {
    const canScheduleExactly = await canScheduleExactAlarmsAsync();

    if (canScheduleExactly === null) {
      return 'unavailable';
    }

    return canScheduleExactly ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
};

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const isRestNotification =
        notification.request.content.data?.type === REST_NOTIFICATION_TYPE;
      const shouldPresent = !(isRestNotification && AppState.currentState === 'active');

      return {
        shouldPlaySound: shouldPresent,
        shouldSetBadge: false,
        shouldShowBanner: shouldPresent,
        shouldShowList: shouldPresent,
      };
    },
  });
}

export function WorkoutFeedbackProvider({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const activeSession = useAppSelector(selectActiveWorkoutSession);
  const exercises = useAppSelector((state) => state.workout.exercises);
  const timer = activeSession?.restTimer;
  const [permission, setPermission] = useState<RestNotificationPermission>(() =>
    Platform.OS === 'web' ? 'unavailable' : 'undetermined'
  );
  const [exactAlarmAccess, setExactAlarmAccess] = useState<ExactAlarmAccess>(() =>
    Platform.OS === 'android' ? 'checking' : 'not_required'
  );
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [isRequestingExactAlarmAccess, setIsRequestingExactAlarmAccess] =
    useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    let isMounted = true;
    const refreshPermission = async () => {
      try {
        await ensureRestNotificationChannel();
        const [permissions, nextExactAlarmAccess] = await Promise.all([
          Notifications.getPermissionsAsync(),
          getExactAlarmAccess(),
        ]);
        if (isMounted) {
          setPermission(getRestNotificationPermission(permissions, Platform.OS));
          setExactAlarmAccess(nextExactAlarmAccess);
        }
      } catch {
        if (isMounted) {
          setPermission('unavailable');
          setExactAlarmAccess('unavailable');
        }
      }
    };

    void refreshPermission();
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshPermission();
      }
    });

    return () => {
      isMounted = false;
      appStateSubscription.remove();
    };
  }, []);

  const requestRestNotificationPermission = useCallback(async () => {
    if (Platform.OS === 'web') {
      return 'unavailable' as const;
    }

    setIsRequestingPermission(true);
    try {
      await ensureRestNotificationChannel();
      const permissions = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: false, allowSound: true },
      });
      const nextPermission = getRestNotificationPermission(permissions, Platform.OS);
      setPermission(nextPermission);

      if (nextPermission === 'granted' && Platform.OS === 'android') {
        const nextExactAlarmAccess = await getExactAlarmAccess();
        setExactAlarmAccess(nextExactAlarmAccess);

        if (nextExactAlarmAccess === 'denied') {
          await openExactAlarmSettingsAsync();
          setExactAlarmAccess(await getExactAlarmAccess());
        }
      }

      return nextPermission;
    } catch {
      setPermission('unavailable');
      return 'unavailable' as const;
    } finally {
      setIsRequestingPermission(false);
    }
  }, []);

  const openNotificationSettings = useCallback(async () => {
    await Linking.openSettings();
  }, []);

  const requestExactAlarmAccess = useCallback(async () => {
    if (Platform.OS !== 'android') {
      return 'not_required' as const;
    }

    setIsRequestingExactAlarmAccess(true);
    try {
      const didOpenSettings = await openExactAlarmSettingsAsync();
      const nextExactAlarmAccess = didOpenSettings
        ? await getExactAlarmAccess()
        : 'unavailable';
      setExactAlarmAccess(nextExactAlarmAccess);
      return nextExactAlarmAccess;
    } catch {
      setExactAlarmAccess('unavailable');
      return 'unavailable' as const;
    } finally {
      setIsRequestingExactAlarmAccess(false);
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    const openActiveWorkout = (response: Notifications.NotificationResponse | null) => {
      if (response?.notification.request.content.data?.type !== REST_NOTIFICATION_TYPE) {
        return;
      }

      if (activeSession) {
        router.push('/start-workout' as Href);
      } else {
        router.replace('/' as Href);
      }
      try {
        Notifications.clearLastNotificationResponse();
      } catch {
        // Native response clearing is best-effort.
      }
    };

    try {
      openActiveWorkout(Notifications.getLastNotificationResponse());
    } catch {
      // The response API is unavailable on web and a few non-native test runtimes.
    }

    const subscription = Notifications.addNotificationResponseReceivedListener(
      openActiveWorkout
    );
    return () => subscription.remove();
  }, [activeSession, router]);

  useEffect(() => {
    if (
      Platform.OS === 'web' ||
      permission !== 'granted' ||
      !activeSession ||
      !timer
    ) {
      return;
    }

    let disposed = false;

    void (async () => {
      const didSchedule = await scheduleRestNotification({
        exerciseName: exercises[timer.exerciseId]?.name ?? 'Exercise',
        platform: Platform.OS,
        scheduler: Notifications,
        sessionId: activeSession.id,
        timer,
      });
      if (disposed && didSchedule) {
        await cancelRestNotification(activeSession.id, timer, Notifications);
      }
    })().catch(() => undefined);

    return () => {
      disposed = true;
      void cancelRestNotification(activeSession.id, timer, Notifications).catch(
        () => undefined
      );
    };
  }, [activeSession, exercises, permission, timer]);

  useEffect(() => {
    if (!timer || timer.handledAt) {
      return;
    }

    let wasInactive = AppState.currentState !== 'active';
    let previousRemainingSeconds = getRestTimerRemainingSeconds(timer);

    const handleTick = () => {
      if (AppState.currentState !== 'active') {
        wasInactive = true;
        return;
      }

      const remainingSeconds = getRestTimerRemainingSeconds(timer);
      if (remainingSeconds > 0) {
        previousRemainingSeconds = remainingSeconds;
        wasInactive = false;
        return;
      }

      const handledAt = new Date().toISOString();
      if (!wasInactive && previousRemainingSeconds > 0) {
        triggerRestReadyHaptic();
      }
      dispatch(markCurrentRestTimerHandled({ handledAt }));
    };

    handleTick();
    const interval = setInterval(handleTick, 500);
    return () => clearInterval(interval);
  }, [dispatch, timer]);

  const value = useMemo<WorkoutFeedbackContextValue>(
    () => ({
      permission,
      exactAlarmAccess,
      isRequestingPermission,
      isRequestingExactAlarmAccess,
      requestRestNotificationPermission,
      requestExactAlarmAccess,
      openNotificationSettings,
    }),
    [
      exactAlarmAccess,
      isRequestingExactAlarmAccess,
      isRequestingPermission,
      openNotificationSettings,
      permission,
      requestExactAlarmAccess,
      requestRestNotificationPermission,
    ]
  );

  return (
    <WorkoutFeedbackContext.Provider value={value}>
      {children}
    </WorkoutFeedbackContext.Provider>
  );
}

export const useWorkoutFeedback = () => useContext(WorkoutFeedbackContext);
