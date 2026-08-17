import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { useAppDialog } from '@/components/ui/app-dialog';
import { AppTextInput } from '@/components/ui/app-text-input';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Palette } from '@/constants/theme';
import { DEFAULT_DAILY_ACTIVE_CALORIE_GOAL } from '@/features/activity/activity-calories';
import {
  DEFAULT_DAILY_STEP_GOAL,
  useStepTracker,
} from '@/features/steps/step-tracker-provider';
import { useDataSafety } from '@/features/workouts/data-safety-provider';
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
  const {
    exportBackup,
    persistence,
    pickBackup,
    restoreBackup,
    retrySave,
  } = useDataSafety();
  const { profile } = useAppSelector(selectStrengthProfile);
  const {
    sensorDays,
    source: stepSource,
    sensorStatus,
    healthConnectStatus,
    healthConnectHasStepData,
    healthConnectSyncError,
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
  const [dailyActiveCalorieGoal, setDailyActiveCalorieGoal] = useState(
    `${profile?.dailyActiveCalorieGoal ?? DEFAULT_DAILY_ACTIVE_CALORIE_GOAL}`
  );
  const [isBackupWorking, setIsBackupWorking] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  const parsedBodyweight = parseWorkoutNumberInput(bodyweight);
  const canSave = Number.isFinite(parsedBodyweight) && parsedBodyweight > 0 && sex !== null;
  const parsedDailyStepGoal = Number(dailyStepGoal);
  const canSaveDailyStepGoal =
    Number.isInteger(parsedDailyStepGoal) &&
    parsedDailyStepGoal >= 1_000 &&
    parsedDailyStepGoal <= 100_000;
  const parsedDailyActiveCalorieGoal = Number(dailyActiveCalorieGoal);
  const canSaveDailyActiveCalorieGoal =
    Number.isInteger(parsedDailyActiveCalorieGoal) &&
    parsedDailyActiveCalorieGoal >= 50 &&
    parsedDailyActiveCalorieGoal <= 5_000;
  const hasSensorHistory = sensorDays.some((day) => day.steps > 0);
  const healthConnectWorkoutSharingEnabled =
    healthConnectStatus.canWriteExercise &&
    healthConnectStatus.canWriteActiveCalories;
  const hasAnyHealthConnectAccess =
    healthConnectStatus.canReadSteps ||
    healthConnectStatus.canReadDistance ||
    healthConnectStatus.canReadExercise ||
    healthConnectStatus.canReadWeight ||
    healthConnectStatus.canWriteExercise ||
    healthConnectStatus.canWriteActiveCalories;

  useEffect(() => {
    if (profile?.bodyweightKg) {
      setBodyweight(`${profile.bodyweightKg}`);
    }
  }, [profile?.bodyweightKg, profile?.bodyweightUpdatedAt]);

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

  const handleSaveDailyActiveCalorieGoal = () => {
    if (!canSaveDailyActiveCalorieGoal) return;
    dispatch(updateProfile({ dailyActiveCalorieGoal: parsedDailyActiveCalorieGoal }));
  };

  const handleClearStepHistory = () => {
    showDialog({
      title: 'Clear step history?',
      message:
        'This permanently deletes the daily step totals stored by MinimalFit. Continuous tracking stays enabled and starts a fresh baseline.',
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

  const handleExportBackup = async () => {
    setIsBackupWorking(true);
    setBackupMessage(null);
    try {
      const result = await exportBackup();
      setBackupMessage(
        result === 'share-sheet-closed'
          ? 'Share sheet closed. Confirm that the backup exists in the destination you selected.'
          : 'Backup download started. Confirm that the file appears in your downloads.'
      );
    } catch (error) {
      setBackupMessage(error instanceof Error ? error.message : 'Unable to create backup.');
    } finally {
      setIsBackupWorking(false);
    }
  };

  const handlePickBackup = async () => {
    setIsBackupWorking(true);
    setBackupMessage(null);
    try {
      const backup = await pickBackup();
      if (!backup) {
        return;
      }

      const { preview } = backup;
      showDialog({
        title: 'Replace current app data?',
        message: `Backup from ${new Date(preview.createdAt).toLocaleString()} contains ${preview.completedWorkouts} completed workouts, ${preview.programs} programs, ${preview.customExercises} custom exercises, and ${preview.sensorStepDays} phone-step days. Your current data will be saved as a recovery copy first.`,
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Restore Backup',
            style: 'destructive',
            onPress: () => {
              setIsBackupWorking(true);
              void restoreBackup(backup)
                .then(() => setBackupMessage('Backup restored successfully.'))
                .catch((error) =>
                  setBackupMessage(error instanceof Error ? error.message : 'Restore failed.')
                )
                .finally(() => setIsBackupWorking(false));
            },
          },
        ],
      });
    } catch (error) {
      setBackupMessage(error instanceof Error ? error.message : 'Unable to read backup.');
    } finally {
      setIsBackupWorking(false);
    }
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
          {profile?.bodyweightSource === 'healthConnect' &&
          profile.bodyweightUpdatedAt ? (
            <ThemedText className="text-[13px] opacity-60">
              Latest measurement imported from Health Connect ·{' '}
              {new Date(profile.bodyweightUpdatedAt).toLocaleDateString()}
            </ThemedText>
          ) : null}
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

            <View className="gap-3 rounded-10 border border-line bg-surface p-4">
              <View className="gap-1">
                <ThemedText type="subtitle">Step data source</ThemedText>
                <ThemedText className="opacity-60">
                  {stepSource === 'healthConnect'
                    ? 'Health Connect supplies steps and can keep bodyweight and completed workouts in sync.'
                    : stepSource === 'sensor'
                      ? 'MinimalFit is counting this phone’s steps with an ongoing Android notification.'
                      : stepSource === 'preview'
                        ? 'Expo Go is showing temporary preview activity. It is never saved, synced, backed up, or used in production.'
                      : healthConnectStatus.canReadSteps
                        ? 'Health Connect is connected but has no usable step data yet. The phone sensor remains available.'
                        : 'Health Connect is preferred. The phone sensor remains available as a fallback.'}
                </ThemedText>
              </View>

              {stepSource !== 'preview' && healthConnectStatus.availability === 'available' &&
              hasAnyHealthConnectAccess ? (
                <View className="gap-1 rounded-10 bg-raised p-3">
                  <ThemedText className="text-[13px] opacity-70">
                    Steps · {healthConnectStatus.canReadSteps ? 'Allowed' : 'Not allowed'}
                  </ThemedText>
                  <ThemedText className="text-[13px] opacity-70">
                    Weight · {healthConnectStatus.canReadWeight ? 'Allowed' : 'Not allowed'}
                  </ThemedText>
                  <ThemedText className="text-[13px] opacity-70">
                    Distance · {healthConnectStatus.canReadDistance ? 'Allowed' : 'Not allowed'}
                  </ThemedText>
                  <ThemedText className="text-[13px] opacity-70">
                    Exercise time · {healthConnectStatus.canReadExercise ? 'Allowed' : 'Not allowed'}
                  </ThemedText>
                  <ThemedText className="text-[13px] opacity-70">
                    New workouts ·{' '}
                    {healthConnectWorkoutSharingEnabled ? 'Shared' : 'Not shared'}
                  </ThemedText>
                </View>
              ) : null}

              {stepSource !== 'preview' && healthConnectStatus.canReadSteps &&
              !healthConnectStatus.supportsOnDeviceSteps &&
              !healthConnectHasStepData &&
              stepSource !== 'healthConnect' ? (
                <ThemedText className="text-[13px]" style={{ color: Palette.accent }}>
                  No recent Health Connect steps were found. Connect a fitness app that writes
                  steps, or use the phone tracker below.
                </ThemedText>
              ) : null}

              {stepSource !== 'preview' &&
              healthConnectStatus.availability === 'available' &&
              (!healthConnectStatus.canReadDistance || !healthConnectStatus.canReadExercise) ? (
                <AppButton
                  title="Allow Distance & Exercise Time"
                  variant="secondary"
                  onPress={() => void connectHealthConnect()}
                />
              ) : null}

              {stepSource !== 'preview' && healthConnectStatus.availability === 'available' &&
              hasAnyHealthConnectAccess ? (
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

              {stepSource !== 'healthConnect' && stepSource !== 'preview' && sensorStatus.isSupported ? (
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

              {stepSource !== 'healthConnect' && stepSource !== 'preview' && sensorStatus.isSupported ? (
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

              {healthConnectSyncError ? (
                <ThemedText className="text-[13px]" style={{ color: Palette.accent }}>
                  Workout sharing will retry automatically: {healthConnectSyncError}
                </ThemedText>
              ) : null}

              {stepTrackerError ? (
                <ThemedText style={{ color: Palette.danger }}>{stepTrackerError}</ThemedText>
              ) : null}
            </View>
          </View>
        ) : null}

        <View className="gap-2">
          <ThemedText type="label">Daily active calorie goal</ThemedText>
          <AppTextInput
            placeholder="500"
            keyboardType="number-pad"
            keyboardAppearance="dark"
            value={dailyActiveCalorieGoal}
            onChangeText={setDailyActiveCalorieGoal}
          />
          <ThemedText className="text-[13px] opacity-60">
            Choose between 50 and 5,000 active kcal.
          </ThemedText>
          <AppButton
            title="Save Calorie Goal"
            variant="secondary"
            disabled={!canSaveDailyActiveCalorieGoal}
            onPress={handleSaveDailyActiveCalorieGoal}
          />
        </View>

        <View className="gap-4 rounded-10 border border-line bg-surface p-4">
          <View className="gap-1">
            <ThemedText type="subtitle">Data & backups</ThemedText>
            <ThemedText className="opacity-60">
              Automatic local recovery protects against damaged saves. Backup files protect you
              after uninstalling, resetting, losing, or replacing your phone.
            </ThemedText>
          </View>

          <View className="gap-1">
            <ThemedText className="text-[13px] opacity-60">
              {persistence.isSaving
                ? 'Saving changes…'
                : persistence.lastSavedAt
                  ? `Last saved ${new Date(persistence.lastSavedAt).toLocaleString()}`
                  : 'Waiting for the first local save'}
            </ThemedText>
            {persistence.recoveredFrom ? (
              <ThemedText className="text-[13px]" style={{ color: Palette.accent }}>
                Your latest valid local recovery copy was restored automatically.
              </ThemedText>
            ) : null}
          </View>

          {persistence.error ? (
            <View className="gap-2">
              <ThemedText className="text-[13px]" style={{ color: Palette.danger }}>
                Changes are not currently saved: {persistence.error}
              </ThemedText>
              <AppButton
                title="Retry Save"
                variant="danger"
                onPress={() => void retrySave()}
              />
            </View>
          ) : null}

          <ThemedText className="text-[13px] opacity-60">
            Backup files are readable JSON and contain your profile, workouts, programs, and
            app-owned phone step history. Store them privately.
          </ThemedText>

          {backupMessage ? (
            <ThemedText className="text-[13px] opacity-60">{backupMessage}</ThemedText>
          ) : null}

          <AppButton
            title="Create Backup File"
            icon="download"
            disabled={isBackupWorking}
            onPress={() =>
              showDialog({
                title: 'Create readable backup?',
                message:
                  'The file contains personal workout and profile information. Save it somewhere private.',
                buttons: [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Create Backup', onPress: () => void handleExportBackup() },
                ],
              })
            }
          />
          <AppButton
            title="Restore From Backup"
            icon="upload"
            variant="secondary"
            disabled={isBackupWorking}
            onPress={() => void handlePickBackup()}
          />
        </View>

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
