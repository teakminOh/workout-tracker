import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MetricDial } from '@/components/activity/metric-dial';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { Icon } from '@/components/ui/icon';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Palette } from '@/constants/theme';
import { useDailyActiveCalories } from '@/features/activity/use-daily-active-calories';
import { DEFAULT_DAILY_STEP_GOAL, useStepTracker } from '@/features/steps/step-tracker-provider';
import { EXERCISE_CATALOG_VERSION } from '@/features/workouts/exercise-catalog';
import {
  selectActiveProgram,
  selectActiveProgramWeeklyProgress,
  selectActiveWorkoutSession,
  selectExerciseMergeReview,
  selectNextProgramDay,
  selectProgramSummaries,
  selectWorkoutHistory,
} from '@/features/workouts/workout-selectors';
import {
  completeExerciseCatalogReview,
  startFreestyleWorkoutSession,
  startWorkoutSession,
} from '@/features/workouts/workout-slice';
import { isWorkoutPaused } from '@/features/workouts/workout-timing';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { formatDuration } from '@/utils/workout-formatters';

const cardStyle = { borderCurve: 'continuous' } as const;
const STEP_COLOR = '#49B8FF';
const CALORIE_COLOR = '#FFB547';

export default function HomeScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [isRefreshingSteps, setIsRefreshingSteps] = useState(false);
  const activeSession = useAppSelector(selectActiveWorkoutSession);
  const activeProgram = useAppSelector(selectActiveProgram);
  const nextProgramDay = useAppSelector(selectNextProgramDay);
  const trainingProgress = useAppSelector(selectActiveProgramWeeklyProgress);
  const programs = useAppSelector(selectProgramSummaries);
  const recentWorkouts = useAppSelector(selectWorkoutHistory).slice(0, 3);
  const mergeReview = useAppSelector(selectExerciseMergeReview);
  const profileBodyweightKg = useAppSelector((state) => state.workout.profile?.bodyweightKg);
  const dailyStepGoal =
    useAppSelector((state) => state.workout.profile?.dailyStepGoal) ?? DEFAULT_DAILY_STEP_GOAL;
  const { today: todayCalories } = useDailyActiveCalories();
  const {
    connectHealthConnect,
    enableSensorTracking,
    error: stepTrackerError,
    healthConnectStatus,
    isLoading: isStepTrackerLoading,
    refresh: refreshStepTracker,
    sensorStatus,
    source: stepSource,
    todaySteps,
  } = useStepTracker();

  const dateLabel = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'long',
        weekday: 'long',
      }),
    []
  );
  const caloriesValue = todayCalories.isComplete
    ? todayCalories.activeCalories.toLocaleString()
    : todayCalories.workoutCalories > 0
      ? `${todayCalories.workoutCalories}+`
      : '—';
  const trainingValue = activeProgram
    ? `${trainingProgress.completedWorkouts}/${trainingProgress.plannedWorkouts}`
    : '—';
  const canRefreshHealthConnect =
    healthConnectStatus.availability === 'available' && healthConnectStatus.canReadSteps;

  useEffect(() => {
    if (mergeReview.isPending && mergeReview.suggestions.length === 0) {
      dispatch(completeExerciseCatalogReview(EXERCISE_CATALOG_VERSION));
    }
  }, [dispatch, mergeReview.isPending, mergeReview.suggestions.length]);

  const handleRefreshSteps = async () => {
    if (isRefreshingSteps || !canRefreshHealthConnect) return;
    setIsRefreshingSteps(true);
    try {
      await refreshStepTracker();
    } finally {
      setIsRefreshingSteps(false);
    }
  };

  const startQuickWorkout = () => {
    if (!activeSession) dispatch(startFreestyleWorkoutSession());
    router.push('/start-workout' as Href);
  };

  const startNextWorkout = () => {
    if (activeSession) {
      router.push('/start-workout' as Href);
      return;
    }
    if (activeProgram && nextProgramDay) {
      dispatch(
        startWorkoutSession({
          programId: activeProgram.id,
          workoutDayTemplateId: nextProgramDay.id,
        })
      );
      router.push('/start-workout' as Href);
    }
  };

  return (
    <ThemedView className="flex-1">
      <SafeAreaView className="flex-1" edges={['top']}>
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-7 px-5 pb-10 pt-3"
          showsVerticalScrollIndicator={false}>
          <View className="flex-row items-center justify-between gap-4">
            <View className="gap-0.5">
              <ThemedText type="label" style={{ color: Palette.accent }}>
                Today
              </ThemedText>
              <ThemedText type="title" style={{ fontSize: 24, lineHeight: 30 }}>
                {dateLabel}
              </ThemedText>
            </View>
            <PressableScale
              accessibilityLabel="Open profile"
              accessibilityRole="button"
              className="h-11 w-11 items-center justify-center rounded-full bg-raised"
              onPress={() => router.push('/profile' as Href)}>
              <Icon name="user" color={Palette.cream} size={20} />
            </PressableScale>
          </View>

          <View className="gap-5 rounded-10 bg-surface px-3 py-5" style={cardStyle}>
            <View className="flex-row">
              <MetricDial
                color={STEP_COLOR}
                label="Steps"
                progress={stepSource === 'none' ? null : todaySteps / dailyStepGoal}
                value={stepSource === 'none' ? '—' : todaySteps.toLocaleString()}
              />
              <MetricDial color={CALORIE_COLOR} label="Calories" progress={null} value={caloriesValue} />
              <MetricDial
                color={Palette.accent}
                label="Training"
                progress={
                  activeProgram && trainingProgress.plannedWorkouts > 0
                    ? trainingProgress.completedWorkouts / trainingProgress.plannedWorkouts
                    : null
                }
                value={trainingValue}
              />
            </View>
            <View className="flex-row justify-between border-t border-line px-2 pt-4">
              <ThemedText className="text-[12px] opacity-60">
                Goal {dailyStepGoal.toLocaleString()}
              </ThemedText>
              <ThemedText className="text-[12px] opacity-60">Active kcal</ThemedText>
              <ThemedText className="text-[12px] opacity-60">Last 7 days</ThemedText>
            </View>
          </View>

          {(Platform.OS === 'android' && stepSource === 'none') || !profileBodyweightKg ? (
            <View className="gap-3 rounded-10 bg-surface p-5" style={cardStyle}>
              <ThemedText type="label">Complete today&apos;s picture</ThemedText>
              {Platform.OS === 'android' && stepSource === 'none' && !isStepTrackerLoading ? (
                <>
                  <ThemedText className="opacity-60">
                    Connect activity data to fill your Steps dial.
                  </ThemedText>
                  {healthConnectStatus.availability === 'available' &&
                  !healthConnectStatus.canReadSteps ? (
                    <AppButton title="Connect Health Connect" onPress={() => void connectHealthConnect()} />
                  ) : sensorStatus.isSupported ? (
                    <AppButton
                      title="Use Phone Step Tracker"
                      variant="secondary"
                      onPress={() => void enableSensorTracking()}
                    />
                  ) : healthConnectStatus.availability === 'updateRequired' ? (
                    <AppButton
                      title="Update Health Connect"
                      variant="secondary"
                      onPress={() =>
                        void Linking.openURL('market://details?id=com.google.android.apps.healthdata')
                      }
                    />
                  ) : null}
                </>
              ) : null}
              {!profileBodyweightKg ? (
                <AppButton
                  title="Add Bodyweight for Calorie Estimates"
                  variant="secondary"
                  onPress={() => router.push('/profile' as Href)}
                />
              ) : null}
              {stepTrackerError ? (
                <ThemedText className="text-[13px]" style={{ color: Palette.danger }}>
                  {stepTrackerError}
                </ThemedText>
              ) : null}
            </View>
          ) : canRefreshHealthConnect ? (
            <PressableScale
              accessibilityLabel="Refresh steps from Health Connect"
              accessibilityState={{ busy: isRefreshingSteps }}
              className="flex-row items-center justify-center gap-2 self-center"
              disabled={isRefreshingSteps}
              onPress={() => void handleRefreshSteps()}>
              <Icon name="refresh-cw" color={Palette.muted} size={14} />
              <ThemedText className="text-[13px] opacity-60">
                {isRefreshingSteps ? 'Refreshing activity…' : 'Refresh activity'}
              </ThemedText>
            </PressableScale>
          ) : null}

          <View className="gap-3">
            <ThemedText type="label">Up next</ThemedText>
            <View className="gap-5 rounded-10 bg-surface p-5" style={cardStyle}>
              <View className="flex-row items-start gap-3">
                <View className="h-11 w-11 items-center justify-center rounded-full bg-accent-soft">
                  <Icon name={activeSession ? 'activity' : 'zap'} color={Palette.accent} size={20} />
                </View>
                <View className="flex-1 gap-1">
                  <ThemedText type="subtitle">
                    {activeSession?.name ?? nextProgramDay?.name ?? 'Build your first program'}
                  </ThemedText>
                  <ThemedText className="opacity-60">
                    {activeSession
                      ? isWorkoutPaused(activeSession)
                        ? 'Workout paused and ready to resume'
                        : 'Workout currently in progress'
                      : activeProgram && nextProgramDay
                        ? `${activeProgram.name} · ${trainingProgress.completedWorkouts} completed this week`
                        : 'Create a training plan or start a quick workout.'}
                  </ThemedText>
                </View>
              </View>
              {activeSession ? (
                <AppButton title="Resume Workout" icon="play" onPress={startNextWorkout} />
              ) : activeProgram && nextProgramDay ? (
                <View className="gap-2">
                  <AppButton title={`Start ${nextProgramDay.name}`} icon="play" onPress={startNextWorkout} />
                  <AppButton title="Quick Workout" variant="secondary" onPress={startQuickWorkout} />
                </View>
              ) : (
                <View className="gap-2">
                  <AppButton title="Create Program" onPress={() => router.push('/create-program' as Href)} />
                  <AppButton title="Quick Workout" variant="secondary" onPress={startQuickWorkout} />
                </View>
              )}
            </View>
          </View>

          {mergeReview.isPending && mergeReview.suggestions.length > 0 ? (
            <PressableScale
              accessibilityRole="button"
              className="gap-2 rounded-10 bg-accent-soft p-5"
              style={cardStyle}
              onPress={() => router.push('/merge-exercises' as Href)}>
              <View className="flex-row items-center justify-between">
                <ThemedText type="subtitle" style={{ color: Palette.accent }}>
                  Match your exercises
                </ThemedText>
                <Icon name="chevron-right" color={Palette.accent} />
              </View>
              <ThemedText className="opacity-70">
                Review {mergeReview.suggestions.length} possible catalog matches.
              </ThemedText>
            </PressableScale>
          ) : null}

          <View className="gap-3">
            <View className="flex-row items-center justify-between">
              <ThemedText type="label">Recent activity</ThemedText>
              {recentWorkouts.length > 0 ? (
                <PressableScale onPress={() => router.push('/history' as Href)}>
                  <ThemedText type="defaultSemiBold" style={{ color: Palette.accent, fontSize: 13 }}>
                    View all
                  </ThemedText>
                </PressableScale>
              ) : null}
            </View>
            <View className="rounded-10 bg-surface px-5" style={cardStyle}>
              {recentWorkouts.length > 0 ? (
                recentWorkouts.map((workout, index) => (
                  <PressableScale
                    key={workout.id}
                    accessibilityRole="button"
                    className={`flex-row items-center gap-4 py-4 ${index > 0 ? 'border-t border-line' : ''}`}
                    onPress={() =>
                      router.push({
                        pathname: '/session/[sessionId]',
                        params: { sessionId: workout.id },
                      } as Href)
                    }>
                    <View className="items-center">
                      <View className="h-2.5 w-2.5 rounded-full bg-accent" />
                      {index < recentWorkouts.length - 1 ? (
                        <View className="absolute top-7 h-8 w-px bg-line" />
                      ) : null}
                    </View>
                    <View className="flex-1">
                      <ThemedText type="defaultSemiBold">{workout.name}</ThemedText>
                      <ThemedText className="text-[13px] opacity-60">
                        {workout.dateLabel} · {workout.sets} sets · {formatDuration(workout.durationSeconds)}
                      </ThemedText>
                    </View>
                    <Icon name="chevron-right" size={18} />
                  </PressableScale>
                ))
              ) : (
                <ThemedText className="py-5 opacity-60">
                  Finish a workout to begin your activity timeline.
                </ThemedText>
              )}
            </View>
          </View>

          <View className="gap-3">
            <View className="flex-row items-center justify-between">
              <ThemedText type="label">Programs</ThemedText>
              <PressableScale
                accessibilityLabel="Create workout program"
                onPress={() => router.push('/create-program' as Href)}>
                <Icon name="plus" color={Palette.accent} size={22} />
              </PressableScale>
            </View>
            {programs.map((program) => (
              <PressableScale
                key={program.id}
                className="flex-row items-center gap-3 rounded-10 bg-surface p-4"
                style={cardStyle}
                onPress={() =>
                  router.push({ pathname: '/program/[programId]', params: { programId: program.id } } as Href)
                }>
                <View className={`h-2.5 w-2.5 rounded-full ${program.isActive ? 'bg-accent' : 'bg-line'}`} />
                <View className="flex-1">
                  <ThemedText type="defaultSemiBold">{program.name}</ThemedText>
                  <ThemedText className="text-[13px] opacity-60">
                    {program.dayCount} days · {program.exerciseCount} exercises
                  </ThemedText>
                </View>
                {program.isActive ? (
                  <ThemedText type="label" style={{ color: Palette.accent }}>Active</ThemedText>
                ) : null}
                <Icon name="chevron-right" size={18} />
              </PressableScale>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}
