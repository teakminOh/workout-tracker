import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { Icon } from '@/components/ui/icon';
import { PressableScale } from '@/components/ui/pressable-scale';
import { ProgressBar } from '@/components/ui/progress-bar';
import { WorkoutFrequencyChart } from '@/components/workout/workout-frequency-chart';
import { Palette } from '@/constants/theme';
import { useDailyActiveCalories } from '@/features/activity/use-daily-active-calories';
import {
  DEFAULT_DAILY_STEP_GOAL,
  useStepTracker,
} from '@/features/steps/step-tracker-provider';
import {
  selectActiveWorkoutSession,
  selectAllCompletedSessions,
  selectExerciseMergeReview,
  selectProgramSummaries,
} from '@/features/workouts/workout-selectors';
import { calculateWorkoutRangeAnalytics } from '@/features/workouts/workout-range-analytics';
import {
  getDateForLocalDay,
  useCurrentLocalDay,
} from '@/features/workouts/use-current-local-day';
import { isWorkoutPaused } from '@/features/workouts/workout-timing';
import { EXERCISE_CATALOG_VERSION } from '@/features/workouts/exercise-catalog';
import {
  completeExerciseCatalogReview,
  startFreestyleWorkoutSession,
} from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { formatDuration } from '@/utils/workout-formatters';

const cardStyle = { borderCurve: 'continuous' } as const;

type StepRefreshButtonProps = {
  isRefreshing: boolean;
  onPress: () => void;
};

function StepRefreshButton({ isRefreshing, onPress }: StepRefreshButtonProps) {
  const rotation = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  useEffect(() => {
    if (isRefreshing) {
      rotation.value = 0;
      rotation.value = withRepeat(
        withTiming(360, { duration: 800, easing: Easing.linear }),
        -1,
        false
      );
    } else {
      cancelAnimation(rotation);
      rotation.value = 0;
    }

    return () => cancelAnimation(rotation);
  }, [isRefreshing, rotation]);

  return (
    <PressableScale
      accessibilityHint="Reads the latest step total available in Health Connect"
      accessibilityLabel={
        isRefreshing ? 'Refreshing steps from Health Connect' : 'Refresh steps from Health Connect'
      }
      accessibilityRole="button"
      accessibilityState={{ busy: isRefreshing, disabled: isRefreshing }}
      className="h-10 w-10 shrink-0 items-center justify-center rounded-full bg-raised"
      disabled={isRefreshing}
      scaleTo={0.85}
      onPress={onPress}>
      <Animated.View style={animatedStyle}>
        <Icon name="refresh-cw" size={18} color={Palette.accent} />
      </Animated.View>
    </PressableScale>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [isRefreshingSteps, setIsRefreshingSteps] = useState(false);
  const programs = useAppSelector(selectProgramSummaries);
  const activeSession = useAppSelector(selectActiveWorkoutSession);
  const currentLocalDay = useCurrentLocalDay();
  const completedSessions = useAppSelector(selectAllCompletedSessions);
  const mergeReview = useAppSelector(selectExerciseMergeReview);
  const workoutSets = useAppSelector((state) => state.workout.workoutSets);
  const exercises = useAppSelector((state) => state.workout.exercises);
  const programExercises = useAppSelector((state) => state.workout.programExercises);
  const profileBodyweightKg = useAppSelector((state) => state.workout.profile?.bodyweightKg);
  const { today: todayCalories } = useDailyActiveCalories();
  const dailyStepGoal =
    useAppSelector((state) => state.workout.profile?.dailyStepGoal) ??
    DEFAULT_DAILY_STEP_GOAL;
  const {
    todaySteps,
    source: stepSource,
    sensorStatus,
    healthConnectStatus,
    isLoading: isStepTrackerLoading,
    error: stepTrackerError,
    notificationPermissionGranted,
    connectHealthConnect,
    enableSensorTracking,
    refresh: refreshStepTracker,
  } = useStepTracker();
  const canRefreshHealthConnect =
    healthConnectStatus.availability === 'available' && healthConnectStatus.canReadSteps;

  useEffect(() => {
    if (mergeReview.isPending && mergeReview.suggestions.length === 0) {
      dispatch(completeExerciseCatalogReview(EXERCISE_CATALOG_VERSION));
    }
  }, [dispatch, mergeReview.isPending, mergeReview.suggestions.length]);

  const handleRefreshSteps = async () => {
    if (isRefreshingSteps || !canRefreshHealthConnect) {
      return;
    }

    setIsRefreshingSteps(true);
    try {
      await refreshStepTracker();
    } finally {
      setIsRefreshingSteps(false);
    }
  };

  const handleStartFreestyle = () => {
    if (activeSession) {
      router.push('/start-workout' as Href);
      return;
    }

    dispatch(startFreestyleWorkoutSession());
    router.push('/start-workout' as Href);
  };

  const workoutButtonTitle = activeSession
    ? activeSession.workoutDayTemplateId
      ? `${activeSession.name} · ${isWorkoutPaused(activeSession) ? 'Paused' : 'In Progress'}`
      : `Quick Workout · ${isWorkoutPaused(activeSession) ? 'Paused' : 'In Progress'}`
    : 'Quick Workout';
  const weeklyWorkouts = useMemo(
    () =>
      calculateWorkoutRangeAnalytics({
        range: '7d',
        sessions: completedSessions,
        workoutSets,
        exercises,
        programExercises,
        now: getDateForLocalDay(currentLocalDay),
      }),
    [completedSessions, currentLocalDay, exercises, programExercises, workoutSets]
  );

  return (
    <ThemedView className="flex-1">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-7 px-5 py-8"
        keyboardShouldPersistTaps="handled">
        {Platform.OS === 'android' ? (
          <View style={cardStyle} className="gap-4 rounded-10 bg-surface p-5">
            <View className="flex-row items-center gap-3">
              <View className="min-w-0 flex-1 gap-1">
                <View className="min-w-0 flex-row items-center gap-2">
                  <Icon name="activity" size={20} color={Palette.accent} />
                  <ThemedText type="label" className="min-w-0 flex-1">
                    Today&apos;s steps
                  </ThemedText>
                </View>
                {stepSource !== 'none' ? (
                  <View className="ml-7 min-w-0 flex-row items-center gap-1">
                    <View className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                    <ThemedText className="min-w-0 flex-1 text-[12px] opacity-60">
                      {stepSource === 'healthConnect' ? 'Health Connect' : 'Phone sensor'}
                    </ThemedText>
                  </View>
                ) : null}
              </View>
              {canRefreshHealthConnect ? (
                <StepRefreshButton
                  isRefreshing={isRefreshingSteps}
                  onPress={() => void handleRefreshSteps()}
                />
              ) : null}
            </View>

            {isStepTrackerLoading ? (
              <ThemedText className="opacity-60">Checking step tracker…</ThemedText>
            ) : !sensorStatus.isSupported &&
              healthConnectStatus.availability === 'unavailable' ? (
              <View className="gap-3">
                <ThemedText className="opacity-60">
                  Step tracking needs a supported Android phone and a fresh native development or
                  production build.
                </ThemedText>
              </View>
            ) : stepSource !== 'none' ? (
              <>
                <View className="flex-row items-end justify-between gap-3">
                  <ThemedText
                    type="title"
                    style={{ fontSize: 42, lineHeight: 46, fontVariant: ['tabular-nums'] }}>
                    {todaySteps.toLocaleString()}
                  </ThemedText>
                  <ThemedText className="pb-1 opacity-60">
                    of {dailyStepGoal.toLocaleString()}
                  </ThemedText>
                </View>
                <ProgressBar progress={todaySteps / dailyStepGoal} />
                {stepSource === 'sensor' && notificationPermissionGranted === false ? (
                  <ThemedText className="text-[13px] opacity-60">
                    Tracking is active, but Android notification permission is off. Enable it in
                    system settings to see the live count.
                  </ThemedText>
                ) : null}
              </>
            ) : (
              <View className="gap-3">
                {healthConnectStatus.availability === 'available' ? (
                  healthConnectStatus.canReadSteps ? (
                    <ThemedText className="opacity-60">
                      Health Connect is connected but has no recent step data. In Google Fit,
                      enable Sync Fit with Health Connect, then tap refresh above—or use the phone
                      tracker below.
                    </ThemedText>
                  ) : (
                    <>
                      <ThemedText className="opacity-60">
                        Connect Health Connect to use steps and bodyweight from compatible fitness
                        apps and share new completed workouts.
                      </ThemedText>
                      <AppButton
                        title="Connect Health Connect"
                        icon="activity"
                        onPress={() => void connectHealthConnect()}
                      />
                    </>
                  )
                ) : healthConnectStatus.availability === 'updateRequired' ? (
                  <>
                    <ThemedText className="opacity-60">
                      Health Connect must be installed or updated before Workout Tracker can use it.
                    </ThemedText>
                    <AppButton
                      title="Update Health Connect"
                      variant="secondary"
                      onPress={() =>
                        void Linking.openURL(
                          'market://details?id=com.google.android.apps.healthdata'
                        )
                      }
                    />
                  </>
                ) : null}

                {sensorStatus.isSupported ? (
                  <>
                    <ThemedText className="text-[13px] opacity-60">
                      Or use this phone&apos;s step sensor. Android will show an ongoing notification
                      while fallback tracking is active.
                    </ThemedText>
                    <AppButton
                      title="Use Phone Step Tracker"
                      variant={
                        healthConnectStatus.availability === 'available'
                          ? 'secondary'
                          : 'primary'
                      }
                      onPress={() => void enableSensorTracking()}
                    />
                  </>
                ) : null}
              </View>
            )}

            {stepTrackerError ? (
              <ThemedText style={{ color: Palette.danger }}>{stepTrackerError}</ThemedText>
            ) : null}
          </View>
        ) : null}

        <View style={cardStyle} className="gap-4 rounded-10 bg-surface p-5">
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-row items-center gap-2">
              <Icon name="zap" size={20} color={Palette.accent} />
              <ThemedText type="label">Today&apos;s active calories</ThemedText>
            </View>
            <ThemedText className="text-[12px] opacity-50">Estimated</ThemedText>
          </View>

          {todayCalories.isComplete ? (
            <>
              <View className="flex-row items-end gap-2">
                <ThemedText
                  type="title"
                  style={{ fontSize: 42, lineHeight: 46, fontVariant: ['tabular-nums'] }}>
                  {todayCalories.activeCalories.toLocaleString()}
                </ThemedText>
                <ThemedText className="pb-1 opacity-60">kcal</ThemedText>
              </View>
              <ThemedText className="opacity-60">
                {(todayCalories.stepCalories ?? 0).toLocaleString()} step kcal ·{' '}
                {todayCalories.workoutCalories.toLocaleString()} workout kcal
              </ThemedText>
            </>
          ) : (
            <View className="gap-3">
              {todayCalories.workoutCalories > 0 ? (
                <ThemedText type="title" style={{ fontVariant: ['tabular-nums'] }}>
                  {todayCalories.workoutCalories.toLocaleString()} workout kcal
                </ThemedText>
              ) : null}
              <ThemedText className="opacity-60">
                {!profileBodyweightKg
                  ? 'Add your bodyweight to estimate calories from today’s steps.'
                  : 'Connect a working step source to include walking calories in today’s total.'}
              </ThemedText>
              {!profileBodyweightKg ? (
                <AppButton
                  title="Add Bodyweight"
                  variant="secondary"
                  onPress={() => router.push('/profile' as Href)}
                />
              ) : null}
            </View>
          )}
        </View>

        <AppButton
          title={workoutButtonTitle}
          accessibilityLabel={
            activeSession ? `Resume ${activeSession.name}, in progress` : 'Start Quick Workout'
          }
          icon={activeSession ? 'play' : 'zap'}
          iconPosition="left"
          onPress={handleStartFreestyle}
        />

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="View this week's workout stats"
          style={cardStyle}
          className="gap-4 rounded-10 bg-surface p-5"
          onPress={() =>
            router.push({
              pathname: '/stats',
              params: { range: '7d' },
            } as Href)
          }>
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-row items-center gap-2">
              <Icon name="bar-chart-2" size={20} color={Palette.accent} />
              <ThemedText type="label">This week</ThemedText>
            </View>
            <View className="flex-row items-center gap-1">
              <ThemedText type="defaultSemiBold" style={{ color: Palette.accent }}>
                View stats
              </ThemedText>
              <Icon name="chevron-right" size={18} color={Palette.accent} />
            </View>
          </View>

          <View className="flex-row gap-2">
            {[
              { label: 'Workouts', value: weeklyWorkouts.workouts },
              { label: 'Sets', value: weeklyWorkouts.sets },
              { label: 'Time', value: formatDuration(weeklyWorkouts.durationSeconds) },
            ].map((metric) => (
              <View key={metric.label} className="flex-1 gap-1">
                <ThemedText
                  type="subtitle"
                  numberOfLines={1}
                  style={{ fontVariant: ['tabular-nums'] }}>
                  {metric.value}
                </ThemedText>
                <ThemedText type="label">{metric.label}</ThemedText>
              </View>
            ))}
          </View>

          <View className="gap-2">
            <ThemedText type="label" className="opacity-60">
              Training split
            </ThemedText>
            <WorkoutFrequencyChart buckets={weeklyWorkouts.buckets} compact />
          </View>
        </PressableScale>

        {mergeReview.isPending && mergeReview.suggestions.length > 0 ? (
          <PressableScale
            accessibilityRole="button"
            style={cardStyle}
            className="gap-2 rounded-10 bg-accent-soft p-5"
            onPress={() => router.push('/merge-exercises' as Href)}>
            <View className="flex-row items-center justify-between gap-3">
              <ThemedText type="subtitle" style={{ color: Palette.accent }}>
                Match your exercises
              </ThemedText>
              <Icon name="chevron-right" size={22} color={Palette.accent} />
            </View>
            <ThemedText className="opacity-70">
              We found {mergeReview.suggestions.length}{' '}
              {mergeReview.suggestions.length === 1 ? 'exercise' : 'exercises'} that may match new
              built-in exercises. Review them once to keep your history together.
            </ThemedText>
          </PressableScale>
        ) : null}

        <View className="gap-3">
          <ThemedText type="label">Programs</ThemedText>
          {programs.length > 0 ? (
            programs.map((program) => (
              <PressableScale
                key={program.id}
                accessibilityRole="button"
                style={cardStyle}
                className="gap-3 rounded-10 bg-surface p-5"
                onPress={() =>
                  router.push({
                    pathname: '/program/[programId]',
                    params: { programId: program.id },
                  } as Href)
                }>
                <View className="flex-row items-center justify-between gap-3">
                  <View className="flex-1 gap-1">
                    <ThemedText type="subtitle">{program.name}</ThemedText>
                    <ThemedText className="opacity-60">
                      {program.dayCount} {program.dayCount === 1 ? 'day' : 'days'} -{' '}
                      {program.exerciseCount}{' '}
                      {program.exerciseCount === 1 ? 'exercise' : 'exercises'}
                    </ThemedText>
                  </View>
                  <Icon name="chevron-right" size={24} color={Palette.muted} />
                </View>
              </PressableScale>
            ))
          ) : (
            <View style={cardStyle} className="rounded-10 bg-surface p-5">
              <ThemedText className="opacity-60">
                No programs yet. Tap + to create your first one.
              </ThemedText>
            </View>
          )}

          <PressableScale
            accessibilityLabel="Create workout program"
            accessibilityRole="button"
            className="mt-1 h-14 w-14 items-center justify-center self-center rounded-full bg-accent"
            onPress={() => router.push('/create-program' as Href)}>
            <Icon name="plus" size={28} color={Palette.onAccent} />
          </PressableScale>
        </View>
      </ScrollView>
    </ThemedView>
  );
}
