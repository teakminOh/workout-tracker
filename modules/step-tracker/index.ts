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
  isPermissionGranted: boolean;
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
  requestHealthConnectPermissionAsync(): Promise<boolean>;
  getHealthConnectDailyStepsAsync(
    startDate: string,
    endDate: string
  ): Promise<DailyStepTotal[]>;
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
      isPermissionGranted: false,
    }
  );
}

export async function requestHealthConnectPermission() {
  return nativeModule?.requestHealthConnectPermissionAsync() ?? false;
}

export async function getHealthConnectDailySteps(startDate: string, endDate: string) {
  return nativeModule?.getHealthConnectDailyStepsAsync(startDate, endDate) ?? [];
}

export async function openHealthConnectSettings() {
  await nativeModule?.openHealthConnectSettingsAsync();
}

export function addStepCountListener(
  listener: (event: DailyStepTotal) => void
): EventSubscription | null {
  return nativeModule?.addListener('onStepCountChanged', listener) ?? null;
}
