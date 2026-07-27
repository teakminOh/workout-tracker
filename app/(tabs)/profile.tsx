import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { useAppDialog } from '@/components/ui/app-dialog';
import { AppTextInput } from '@/components/ui/app-text-input';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Palette } from '@/constants/theme';
import {
  DEFAULT_DAILY_STEP_GOAL,
  useStepTracker,
} from '@/features/steps/step-tracker-provider';
import { selectStrengthProfile } from '@/features/workouts/workout-selectors';
import { updateProfile } from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import type { BiologicalSex } from '@/types/workout';
import { parseWorkoutNumberInput } from '@/utils/workout-formatters';

const sexOptions: { label: string; value: BiologicalSex }[] = [
  { label: 'Male', value: 'male' },
  { label: 'Female', value: 'female' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const showDialog = useAppDialog();
  const { profile } = useAppSelector(selectStrengthProfile);
  const {
    sensorDays,
    source: stepSource,
    sensorStatus,
    healthConnectStatus,
    error: stepTrackerError,
    notificationPermissionGranted,
    connectHealthConnect,
    manageHealthConnect,
    enableSensorTracking,
    disableSensorTracking,
    clearSensorHistory,
  } = useStepTracker();

  const [bodyweight, setBodyweight] = useState(
    profile?.bodyweightKg ? `${profile.bodyweightKg}` : ''
  );
  const [sex, setSex] = useState<BiologicalSex | null>(profile?.sex ?? null);
  const [dailyStepGoal, setDailyStepGoal] = useState(
    `${profile?.dailyStepGoal ?? DEFAULT_DAILY_STEP_GOAL}`
  );

  const parsedBodyweight = parseWorkoutNumberInput(bodyweight);
  const canSave = Number.isFinite(parsedBodyweight) && parsedBodyweight > 0 && sex !== null;
  const parsedDailyStepGoal = Number(dailyStepGoal);
  const canSaveDailyStepGoal =
    Number.isInteger(parsedDailyStepGoal) &&
    parsedDailyStepGoal >= 1_000 &&
    parsedDailyStepGoal <= 100_000;
  const hasSensorHistory = sensorDays.some((day) => day.steps > 0);

  const handleSave = () => {
    if (!canSave || sex === null) {
      return;
    }

    dispatch(updateProfile({ bodyweightKg: parsedBodyweight, sex }));
    router.back();
  };

  const handleSaveDailyStepGoal = () => {
    if (!canSaveDailyStepGoal) {
      return;
    }
    dispatch(updateProfile({ dailyStepGoal: parsedDailyStepGoal }));
  };

  const handleClearStepHistory = () => {
    showDialog({
      title: 'Clear step history?',
      message:
        'This permanently deletes the daily step totals stored by Workout Tracker. Continuous tracking stays enabled and starts a fresh baseline.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear History',
          style: 'destructive',
          onPress: () => void clearSensorHistory(),
        },
      ],
    });
  };

  return (
    <ThemedView className="flex-1">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-7 px-5 py-8"
        keyboardShouldPersistTaps="handled">
        <View className="gap-2">
          <ThemedText type="title">Your Profile</ThemedText>
          <ThemedText className="opacity-60">
            Bodyweight and sex let us score your lifts against population strength
            standards. These are approximate, motivational estimates.
          </ThemedText>
        </View>

        <View className="gap-2">
          <ThemedText type="label">Bodyweight (kg)</ThemedText>
          <AppTextInput
            placeholder="80"
            keyboardType="decimal-pad"
            keyboardAppearance="dark"
            value={bodyweight}
            onChangeText={setBodyweight}
          />
        </View>

        <View className="gap-2">
          <ThemedText type="label">Sex</ThemedText>
          <View className="flex-row gap-2">
            {sexOptions.map((option) => {
              const isSelected = sex === option.value;

              return (
                <PressableScale
                  key={option.value}
                  accessibilityRole="button"
                  scaleTo={0.96}
                  className={`flex-1 items-center rounded-10 px-4 py-3 ${
                    isSelected ? 'bg-accent' : 'bg-raised'
                  }`}
                  onPress={() => setSex(option.value)}>
                  <ThemedText
                    type="defaultSemiBold"
                    style={{ color: isSelected ? Palette.onAccent : Palette.muted }}>
                    {option.label}
                  </ThemedText>
                </PressableScale>
              );
            })}
          </View>
        </View>

        {Platform.OS === 'android' ? (
          <View className="gap-4">
            <View className="gap-2">
              <ThemedText type="label">Daily step goal</ThemedText>
              <AppTextInput
                placeholder="10000"
                keyboardType="number-pad"
                keyboardAppearance="dark"
                value={dailyStepGoal}
                onChangeText={setDailyStepGoal}
              />
              <ThemedText className="text-[13px] opacity-60">
                Choose between 1,000 and 100,000 steps.
              </ThemedText>
              <AppButton
                title="Save Step Goal"
                variant="secondary"
                disabled={!canSaveDailyStepGoal}
                onPress={handleSaveDailyStepGoal}
              />
            </View>

            <View className="gap-3 rounded-10 bg-surface p-5">
              <View className="gap-1">
                <ThemedText type="subtitle">Step data source</ThemedText>
                <ThemedText className="opacity-60">
                  {stepSource === 'healthConnect'
                    ? 'Health Connect supplies steps from your approved phone, watch, and fitness apps.'
                    : stepSource === 'sensor'
                      ? 'Workout Tracker is counting this phone’s steps with an ongoing Android notification.'
                      : 'Health Connect is preferred. The phone sensor remains available as a fallback.'}
                </ThemedText>
              </View>

              {healthConnectStatus.availability === 'available' &&
              healthConnectStatus.isPermissionGranted ? (
                <AppButton
                  title="Manage Health Connect Access"
                  variant="secondary"
                  onPress={() => void manageHealthConnect()}
                />
              ) : healthConnectStatus.availability === 'available' ? (
                <AppButton
                  title="Connect Health Connect"
                  icon="activity"
                  onPress={() => void connectHealthConnect()}
                />
              ) : healthConnectStatus.availability === 'updateRequired' ? (
                <ThemedText className="text-[13px] opacity-60">
                  Install or update Health Connect to use it as your preferred source.
                </ThemedText>
              ) : null}

              {stepSource !== 'healthConnect' && sensorStatus.isSupported ? (
                sensorStatus.isTrackingEnabled ? (
                  <AppButton
                    title="Stop Phone Step Tracker"
                    variant="secondary"
                    onPress={() => void disableSensorTracking()}
                  />
                ) : (
                  <AppButton
                    title="Use Phone Step Tracker"
                    variant="secondary"
                    onPress={() => void enableSensorTracking()}
                  />
                )
              ) : null}

              {stepSource !== 'healthConnect' && sensorStatus.isSupported ? (
                <AppButton
                  title="Clear Phone Sensor History"
                  variant="danger"
                  disabled={!hasSensorHistory}
                  onPress={handleClearStepHistory}
                />
              ) : null}

              {stepSource === 'sensor' && notificationPermissionGranted === false ? (
                <View className="gap-2">
                  <ThemedText className="text-[13px] opacity-60">
                    Notification permission is off, so the live count may only appear in Android’s
                    active-apps controls.
                  </ThemedText>
                  <AppButton
                    title="Open Android Settings"
                    variant="ghost"
                    onPress={() => void Linking.openSettings()}
                  />
                </View>
              ) : null}

              {stepTrackerError ? (
                <ThemedText style={{ color: Palette.danger }}>{stepTrackerError}</ThemedText>
              ) : null}
            </View>
          </View>
        ) : null}

        <AppButton title="Save Profile" disabled={!canSave} onPress={handleSave} />
        <AppButton
          title="View Strength Level"
          variant="ghost"
          onPress={() => router.replace('/stats' as Href)}
        />
      </ScrollView>
    </ThemedView>
  );
}
