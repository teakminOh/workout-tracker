import {
  NativeModule,
  requireOptionalNativeModule,
  type EventSubscription,
} from 'expo-modules-core';
import { Platform } from 'react-native';

export type DailyStepTotal = {
  date: string;
  steps: number;
};

export type DailyHealthActivity = {
  date: string;
  distanceMeters: number | null;
  externalExerciseMinutes: number | null;
};

export type SensorStepHistory = Record<string, number>;

export type StepTrackerStatus = {
  isSupported: boolean;
  isPermissionGranted: boolean;
  isTrackingEnabled: boolean;
  isServiceRunning: boolean;
};

export type HealthConnectAvailability = 'available' | 'updateRequired' | 'unavailable';

export type HealthConnectStatus = {
  availability: HealthConnectAvailability;
  canReadHistory: boolean;
  canReadDistance: boolean;
  canReadExercise: boolean;
  canReadSteps: boolean;
  canReadWeight: boolean;
  canWriteActiveCalories: boolean;
  canWriteExercise: boolean;
  isPermissionGranted: boolean;
  supportsOnDeviceSteps: boolean;
};

export type HealthConnectWeight = {
  kilograms: number;
  measuredAt: string;
};

export type HealthConnectWorkout = {
  activeCalories?: number;
  endedAt: string;
  sessionId: string;
  startedAt: string;
  title: string;
  revision?: number;
};

type StepTrackerEvents = {
  onStepCountChanged(event: DailyStepTotal): void;
};

declare class StepTrackerNativeModule extends NativeModule<StepTrackerEvents> {
  getStatusAsync(): Promise<StepTrackerStatus>;
  startTrackingAsync(): Promise<StepTrackerStatus>;
  stopTrackingAsync(): Promise<StepTrackerStatus>;
  getDailyStepsAsync(startDate: string, endDate: string): Promise<DailyStepTotal[]>;
  clearHistoryAsync(): Promise<void>;
  exportSensorHistoryAsync?(): Promise<SensorStepHistory>;
  replaceSensorHistoryAsync?(totals: SensorStepHistory): Promise<void>;
  getHealthConnectStatusAsync(): Promise<HealthConnectStatus>;
  requestHealthConnectPermissionAsync(): Promise<HealthConnectStatus>;
  getHealthConnectDailyStepsAsync(
    startDate: string,
    endDate: string
  ): Promise<DailyStepTotal[]>;
  getHealthConnectDailyActivityAsync(
    startDate: string,
    endDate: string
  ): Promise<DailyHealthActivity[]>;
  getLatestHealthConnectWeightAsync(): Promise<HealthConnectWeight | null>;
  writeHealthConnectWorkoutAsync(
    sessionId: string,
    title: string,
    startedAt: string,
    endedAt: string,
    activeCalories?: number,
    revision?: number
  ): Promise<boolean>;
  deleteHealthConnectWorkoutAsync(sessionId: string): Promise<boolean>;
  openHealthConnectSettingsAsync(): Promise<void>;
}

const nativeModule =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<StepTrackerNativeModule>('StepTracker')
    : null;

const unsupportedStatus: StepTrackerStatus = {
  isSupported: false,
  isPermissionGranted: false,
  isTrackingEnabled: false,
  isServiceRunning: false,
};

export const isStepTrackerNativeModuleAvailable = nativeModule !== null;

export async function getStepTrackerStatus() {
  return nativeModule?.getStatusAsync() ?? unsupportedStatus;
}

export async function startStepTracking() {
  return nativeModule?.startTrackingAsync() ?? unsupportedStatus;
}

export async function stopStepTracking() {
  return nativeModule?.stopTrackingAsync() ?? unsupportedStatus;
}

export async function getDailySteps(startDate: string, endDate: string) {
  return nativeModule?.getDailyStepsAsync(startDate, endDate) ?? [];
}

export async function clearStepHistory() {
  await nativeModule?.clearHistoryAsync();
}

export async function exportSensorHistory(): Promise<SensorStepHistory> {
  return (await nativeModule?.exportSensorHistoryAsync?.()) ?? {};
}

export async function replaceSensorHistory(totals: SensorStepHistory) {
  await nativeModule?.replaceSensorHistoryAsync?.(totals);
}

export async function getHealthConnectStatus(): Promise<HealthConnectStatus> {
  return (
    (await nativeModule?.getHealthConnectStatusAsync()) ?? {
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
    }
  );
}

export async function requestHealthConnectPermission() {
  return (
    (await nativeModule?.requestHealthConnectPermissionAsync()) ?? {
      availability: 'unavailable' as const,
      canReadHistory: false,
      canReadDistance: false,
      canReadExercise: false,
      canReadSteps: false,
      canReadWeight: false,
      canWriteActiveCalories: false,
      canWriteExercise: false,
      isPermissionGranted: false,
      supportsOnDeviceSteps: false,
    }
  );
}

export async function getHealthConnectDailySteps(startDate: string, endDate: string) {
  return nativeModule?.getHealthConnectDailyStepsAsync(startDate, endDate) ?? [];
}

export async function getHealthConnectDailyActivity(startDate: string, endDate: string) {
  return nativeModule?.getHealthConnectDailyActivityAsync(startDate, endDate) ?? [];
}

export async function getLatestHealthConnectWeight() {
  return nativeModule?.getLatestHealthConnectWeightAsync() ?? null;
}

export async function writeHealthConnectWorkout(workout: HealthConnectWorkout) {
  return (
    nativeModule?.writeHealthConnectWorkoutAsync(
      workout.sessionId,
      workout.title,
      workout.startedAt,
      workout.endedAt,
      workout.activeCalories,
      workout.revision
    ) ?? false
  );
}

export async function deleteHealthConnectWorkout(sessionId: string) {
  return nativeModule?.deleteHealthConnectWorkoutAsync(sessionId) ?? false;
}

export async function openHealthConnectSettings() {
  await nativeModule?.openHealthConnectSettingsAsync();
}

export function addStepCountListener(
  listener: (event: DailyStepTotal) => void
): EventSubscription | null {
  return nativeModule?.addListener('onStepCountChanged', listener) ?? null;
}
