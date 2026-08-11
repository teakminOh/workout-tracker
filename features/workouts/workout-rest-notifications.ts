import type * as Notifications from 'expo-notifications';

import type { WorkoutRestTimer } from '@/types/workout';

export const REST_NOTIFICATION_CHANNEL_ID = 'workout-rest';
export const REST_NOTIFICATION_TYPE = 'workout-rest-complete';

export type RestNotificationPermission =
  | 'granted'
  | 'denied'
  | 'undetermined'
  | 'unavailable';

type RestNotificationScheduler = Pick<
  typeof Notifications,
  'cancelScheduledNotificationAsync' | 'scheduleNotificationAsync'
>;

export type RestNotificationPlatform = 'android' | 'ios' | 'macos' | 'web' | 'windows';

const iosAuthorizationStatus = {
  denied: 1,
  authorized: 2,
  provisional: 3,
  ephemeral: 4,
} as const;

export const getRestNotificationPermission = (
  permissions: Notifications.NotificationPermissionsStatus,
  platform: RestNotificationPlatform
): RestNotificationPermission => {
  if (platform === 'ios' && permissions.ios) {
    if (
      permissions.ios.status === iosAuthorizationStatus.authorized ||
      permissions.ios.status === iosAuthorizationStatus.provisional ||
      permissions.ios.status === iosAuthorizationStatus.ephemeral
    ) {
      return 'granted';
    }

    return permissions.ios.status === iosAuthorizationStatus.denied
      ? 'denied'
      : 'undetermined';
  }

  if (permissions.granted) {
    return 'granted';
  }

  return permissions.canAskAgain ? 'undetermined' : 'denied';
};

const getLegacyRestNotificationIdentifier = (sessionId: string) =>
  `${REST_NOTIFICATION_TYPE}:${sessionId}`;

export const getRestNotificationIdentifier = (
  sessionId: string,
  timer: Pick<WorkoutRestTimer, 'endsAt' | 'sourceSetId'>
) =>
  `${getLegacyRestNotificationIdentifier(sessionId)}:${encodeURIComponent(
    timer.sourceSetId
  )}:${encodeURIComponent(timer.endsAt)}`;

export const cancelRestNotification = (
  sessionId: string,
  timer: Pick<WorkoutRestTimer, 'endsAt' | 'sourceSetId'>,
  scheduler: RestNotificationScheduler
) =>
  Promise.all([
    scheduler.cancelScheduledNotificationAsync(
      getRestNotificationIdentifier(sessionId, timer)
    ),
    // Clean up notifications created before timer-specific identifiers shipped.
    scheduler.cancelScheduledNotificationAsync(getLegacyRestNotificationIdentifier(sessionId)),
  ]).then(() => undefined);

export const scheduleRestNotification = async ({
  exerciseName,
  now = Date.now(),
  platform,
  scheduler,
  sessionId,
  timer,
}: {
  exerciseName: string;
  now?: number;
  platform: RestNotificationPlatform;
  scheduler: RestNotificationScheduler;
  sessionId: string;
  timer: WorkoutRestTimer;
}) => {
  const identifier = getRestNotificationIdentifier(sessionId, timer);
  const endsAtTime = new Date(timer.endsAt).getTime();

  await Promise.all([
    scheduler.cancelScheduledNotificationAsync(identifier),
    scheduler.cancelScheduledNotificationAsync(getLegacyRestNotificationIdentifier(sessionId)),
  ]);
  if (!Number.isFinite(endsAtTime) || endsAtTime <= now) {
    return false;
  }

  await scheduler.scheduleNotificationAsync({
    identifier,
    content: {
      title: 'Rest complete',
      body: `${exerciseName} — ready for your next set.`,
      data: {
        type: REST_NOTIFICATION_TYPE,
        sessionId,
        url: '/start-workout',
      },
      sound: 'default',
    },
    trigger: {
      type: 'date' as Notifications.SchedulableTriggerInputTypes.DATE,
      date: endsAtTime,
      channelId: platform === 'android' ? REST_NOTIFICATION_CHANNEL_ID : undefined,
    },
  });

  return true;
};
