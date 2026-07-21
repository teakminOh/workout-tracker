import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { Icon } from '@/components/ui/icon';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Palette } from '@/constants/theme';
import {
  selectActiveWorkoutSession,
  selectExerciseMergeReview,
  selectProgramSummaries,
} from '@/features/workouts/workout-selectors';
import { EXERCISE_CATALOG_VERSION } from '@/features/workouts/exercise-catalog';
import {
  completeExerciseCatalogReview,
  startFreestyleWorkoutSession,
} from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';

const cardStyle = { borderCurve: 'continuous' } as const;

export default function HomeScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const programs = useAppSelector(selectProgramSummaries);
  const activeSession = useAppSelector(selectActiveWorkoutSession);
  const mergeReview = useAppSelector(selectExerciseMergeReview);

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
      ? `${activeSession.name} · In Progress`
      : 'Quick Workout · In Progress'
    : 'Quick Workout';

  return (
    <ThemedView className="flex-1">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-7 px-5 py-8"
        keyboardShouldPersistTaps="handled">

        <AppButton
          title={workoutButtonTitle}
          accessibilityLabel={
            activeSession ? `Resume ${activeSession.name}, in progress` : 'Start Quick Workout'
          }
          icon={activeSession ? 'play' : 'zap'}
          iconPosition="left"
          onPress={handleStartFreestyle}
        />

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
