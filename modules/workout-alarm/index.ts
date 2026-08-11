import { NativeModule, requireOptionalNativeModule } from 'expo';

declare class WorkoutAlarmNativeModule extends NativeModule {
  canScheduleExactAlarmsAsync(): Promise<boolean>;
  openExactAlarmSettingsAsync(): Promise<void>;
}

const nativeModule = requireOptionalNativeModule<WorkoutAlarmNativeModule>('WorkoutAlarm');

export const isWorkoutAlarmNativeModuleAvailable = nativeModule !== null;

export const canScheduleExactAlarmsAsync = async () =>
  nativeModule ? nativeModule.canScheduleExactAlarmsAsync() : null;

export const openExactAlarmSettingsAsync = async () => {
  if (!nativeModule) {
    return false;
  }

  await nativeModule.openExactAlarmSettingsAsync();
  return true;
};
