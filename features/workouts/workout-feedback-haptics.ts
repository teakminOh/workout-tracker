import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const ignoreHapticFailure = (promise: Promise<void>) => {
  void promise.catch(() => undefined);
};

export const triggerSetConfirmationHaptic = () => {
  if (Platform.OS === 'android') {
    ignoreHapticFailure(
      Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
    );
    return;
  }

  ignoreHapticFailure(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
};

export const triggerRecordHaptic = () => {
  if (Platform.OS === 'android') {
    ignoreHapticFailure(
      Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
    );
    return;
  }

  ignoreHapticFailure(
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  );
};

export const triggerRestReadyHaptic = triggerRecordHaptic;
