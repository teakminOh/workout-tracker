import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Linking, ScrollView, View } from 'react-native';

import { NestedActivityRing } from '@/components/activity/nested-activity-ring';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { AddButton } from '@/components/ui/add-button';
import { Icon } from '@/components/ui/icon';
import { PressableScale } from '@/components/ui/pressable-scale';
import { WorkoutFrequencyChart } from '@/components/workout/workout-frequency-chart';
import { Palette } from '@/constants/theme';
import {
  DEFAULT_DAILY_ACTIVE_CALORIE_GOAL,
  toLocalDateKey,
} from '@/features/activity/activity-calories';
import { resolveDailyActivityDisplayMetrics } from '@/features/activity/daily-activity-display';
import { useActivityStreak } from '@/features/activity/use-activity-streak';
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
import {
  getWorkoutActiveDurationSeconds,
  isWorkoutPaused,
} from '@/features/workouts/workout-timing';
import { EXERCISE_CATALOG_VERSION } from '@/features/workouts/exercise-catalog';
import {
  completeExerciseCatalogReview,
  startFreestyleWorkoutSession,
} from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { formatDuration } from '@/utils/workout-formatters';

const cardStyle = { borderCurve: 'continuous' } as const;

export default function HomeScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const programs = useAppSelector(selectProgramSummaries);
  const activeSession = useAppSelector(selectActiveWorkoutSession);
  const currentLocalDay = useCurrentLocalDay();
  const completedSessions = useAppSelector(selectAllCompletedSessions);
  const mergeReview = useAppSelector(selectExerciseMergeReview);
  const workoutSets = useAppSelector((state) => state.workout.workoutSets);
  const exercises = useAppSelector((state) => state.workout.exercises);
  const programExercises = useAppSelector((state) => state.workout.programExercises);
  const { today: todayCalories } = useDailyActiveCalories();
  const dailyStepGoal =
    useAppSelector((state) => state.workout.profile?.dailyStepGoal) ??
    DEFAULT_DAILY_STEP_GOAL;
  const dailyActiveCalorieGoal =
    useAppSelector((state) => state.workout.profile?.dailyActiveCalorieGoal) ??
    DEFAULT_DAILY_ACTIVE_CALORIE_GOAL;
  const {
    todaySteps,
    healthActivityDays,
    source: stepSource,
    sensorStatus,
    healthConnectStatus,
    isLoading: isStepTrackerLoading,
    error: stepTrackerError,
    connectHealthConnect,
    enableSensorTracking,
  } = useStepTracker();
  const todayHealthActivity = healthActivityDays.find((day) => day.date === currentLocalDay);
  const todayWorkoutSeconds = completedSessions.reduce((total, session) => {
    if (!session.endedAt || toLocalDateKey(new Date(session.startedAt)) !== currentLocalDay) return total;
    return total + getWorkoutActiveDurationSeconds(session, session.endedAt);
  }, 0);
  const activityDisplayMetrics = resolveDailyActivityDisplayMetrics({
    activeCalories: todayCalories.activeCalories,
    externalExerciseMinutes: todayHealthActivity?.externalExerciseMinutes,
    healthDistanceMeters: todayHealthActivity?.distanceMeters,
    localWorkoutSeconds: todayWorkoutSeconds,
    steps: stepSource === 'none' ? 0 : todaySteps,
  });
  const activityStreak = useActivityStreak({ today: currentLocalDay });

  useEffect(() => {
    if (mergeReview.isPending && mergeReview.suggestions.length === 0) {
      dispatch(completeExerciseCatalogReview(EXERCISE_CATALOG_VERSION));
    }
  }, [dispatch, mergeReview.isPending, mergeReview.suggestions.length]);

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
        <View className="w-full items-center gap-4">
          <NestedActivityRing
            calories={todayCalories.activeCalories}
            calorieGoal={dailyActiveCalorieGoal}
            isPreview={stepSource === 'preview'}
            metrics={activityDisplayMetrics}
            streak={activityStreak.current}
            streakIsComplete={activityStreak.isCurrentComplete}
            steps={stepSource === 'none' ? 0 : todaySteps}
            stepGoal={dailyStepGoal}
          />

          {!isStepTrackerLoading && stepSource === 'none' ? (
            healthConnectStatus.availability === 'available' ? (
              <AppButton
                title="Connect steps"
                variant="ghost"
                icon="activity"
                className="min-h-0 py-2"
                onPress={() => void connectHealthConnect()}
              />
            ) : healthConnectStatus.availability === 'updateRequired' ? (
              <AppButton
                title="Update Health Connect"
                variant="ghost"
                className="min-h-0 py-2"
                onPress={() => void Linking.openURL('market://details?id=com.google.android.apps.healthdata')}
              />
            ) : sensorStatus.isSupported ? (
              <AppButton
                title="Connect steps"
                variant="ghost"
                icon="activity"
                className="min-h-0 py-2"
                onPress={() => void enableSensorTracking()}
              />
            ) : null
          ) : null}

          {stepTrackerError ? (
            <ThemedText className="text-center text-[12px]" style={{ color: Palette.danger }}>
              {stepTrackerError}
            </ThemedText>
          ) : null}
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
          className="gap-4 rounded-10 border border-line bg-surface p-4"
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
              className="gap-3 rounded-10 border border-line bg-surface p-4"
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
            <View style={cardStyle} className="rounded-10 border border-line bg-surface p-5">
              <ThemedText className="opacity-60">
                No programs yet. Tap + to create your first one.
              </ThemedText>
            </View>
          )}

          <AddButton
            accessibilityLabel="Create workout program"
            className="mt-1 self-center"
            onPress={() => router.push('/create-program' as Href)}
          />
        </View>
      </ScrollView>
    </ThemedView>
  );
}
