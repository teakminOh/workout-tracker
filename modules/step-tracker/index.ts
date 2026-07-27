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

export type StepTrackerStatus = {
  isSupported: boolean;
  isPermissionGranted: boolean;
  isTrackingEnabled: boolean;
  isServiceRunning: boolean;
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

export function addStepCountListener(
  listener: (event: DailyStepTotal) => void
): EventSubscription | null {
  return nativeModule?.addListener('onStepCountChanged', listener) ?? null;
}
