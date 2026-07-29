import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { useAppDialog } from '@/components/ui/app-dialog';
import { AppTextInput } from '@/components/ui/app-text-input';
import { BottomSafeAreaView } from '@/components/ui/bottom-safe-area-view';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Palette } from '@/constants/theme';
import { EXERCISE_CATALOG_VERSION } from '@/features/workouts/exercise-catalog';
import {
  selectBuiltInExercises,
  selectExerciseById,
  selectExerciseMergeReview,
} from '@/features/workouts/workout-selectors';
import {
  completeExerciseCatalogReview,
  dismissExerciseMergeSuggestion,
  mergeExercise,
} from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import type { Exercise } from '@/types/workout';

const cardStyle = { borderCurve: 'continuous' } as const;

export default function MergeExercisesScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const showDialog = useAppDialog();
  const params = useLocalSearchParams<{ sourceExerciseId?: string | string[] }>();
  const sourceExerciseId = Array.isArray(params.sourceExerciseId)
    ? params.sourceExerciseId[0]
    : params.sourceExerciseId;
  const manualSource = useAppSelector((state) =>
    sourceExerciseId ? selectExerciseById(state, sourceExerciseId) : null
  );
  const workoutSets = useAppSelector((state) => state.workout.workoutSets);
  const programExercises = useAppSelector((state) => state.workout.programExercises);
  const manualCounts = useMemo(() => {
    if (!sourceExerciseId) {
      return null;
    }

    const sets = Object.values(workoutSets).filter(
      (set) => set.exerciseId === sourceExerciseId
    );

    return {
      setCount: sets.length,
      sessionCount: new Set(sets.map((set) => set.workoutSessionId)).size,
      programSlotCount: Object.values(programExercises).filter(
        (exercise) => exercise.exerciseId === sourceExerciseId
      ).length,
    };
  }, [programExercises, sourceExerciseId, workoutSets]);
  const builtIns = useAppSelector(selectBuiltInExercises);
  const review = useAppSelector(selectExerciseMergeReview);
  const [query, setQuery] = useState('');

  const filteredBuiltIns = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return normalizedQuery
      ? builtIns.filter((exercise) => exercise.name.toLowerCase().includes(normalizedQuery))
      : builtIns;
  }, [builtIns, query]);

  const finishReviewIfLast = () => {
    if (review.suggestions.length === 1) {
      dispatch(completeExerciseCatalogReview(EXERCISE_CATALOG_VERSION));
      router.back();
    }
  };

  const confirmMerge = (
    source: Exercise,
    target: Exercise,
    counts?: { setCount: number; sessionCount: number; programSlotCount: number }
  ) => {
    showDialog({
      title: `Merge ${source.name}?`,
      message: counts
        ? `${counts.setCount} sets across ${counts.sessionCount} workouts and ${counts.programSlotCount} program slots will move to ${target.name}. The custom exercise will be removed, but its history and logged values will be preserved.`
        : `All sets, workout history, analytics, and program slots will move to ${target.name}. The custom exercise will then be removed.`,
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Merge',
          onPress: () => {
            dispatch(
              mergeExercise({ sourceExerciseId: source.id, targetExerciseId: target.id })
            );
            if (sourceExerciseId) {
              router.back();
            } else {
              finishReviewIfLast();
            }
          },
        },
      ],
    });
  };

  if (sourceExerciseId) {
    return (
      <ThemedView className="flex-1">
        <Stack.Screen options={{ title: 'Choose Built-in Exercise' }} />
        <BottomSafeAreaView>
          <ScrollView
            contentContainerClassName="gap-5 px-5 py-8"
            keyboardShouldPersistTaps="handled">
          <View className="gap-2">
            <ThemedText type="title">Merge {manualSource?.name ?? 'exercise'}</ThemedText>
            <ThemedText className="opacity-60">
              Choose the built-in exercise that should own this exercise’s history and program
              entries.
            </ThemedText>
          </View>
          <AppTextInput
            placeholder="Search built-in exercises…"
            value={query}
            onChangeText={setQuery}
          />
          {manualCounts ? (
            <ThemedText className="opacity-60">
              {manualCounts.setCount} sets · {manualCounts.sessionCount} workouts ·{' '}
              {manualCounts.programSlotCount} program slots will be preserved
            </ThemedText>
          ) : null}
            <View className="gap-2">
              {filteredBuiltIns.map((exercise) => (
                <PressableScale
                  key={exercise.id}
                  style={cardStyle}
                  className="flex-row items-center justify-between gap-3 rounded-10 bg-surface p-4"
                  onPress={() =>
                    manualSource &&
                    confirmMerge(manualSource, exercise, manualCounts ?? undefined)
                  }>
                  <ThemedText type="defaultSemiBold" className="flex-1">
                    {exercise.name}
                  </ThemedText>
                  <ThemedText style={{ color: Palette.accent }}>Merge</ThemedText>
                </PressableScale>
              ))}
            </View>
          </ScrollView>
        </BottomSafeAreaView>
      </ThemedView>
    );
  }

  const suggestion = review.suggestions[0];

  if (!suggestion) {
    return (
      <ThemedView className="flex-1">
        <BottomSafeAreaView>
          <View className="flex-1 items-center justify-center gap-4 px-5">
            <ThemedText type="title">Review complete</ThemedText>
            <AppButton title="Done" onPress={() => router.back()} />
          </View>
        </BottomSafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView className="flex-1">
      <BottomSafeAreaView>
        <ScrollView contentContainerClassName="gap-6 px-5 py-8">
        <View className="gap-2">
          <ThemedText type="title">Possible duplicate</ThemedText>
          <ThemedText className="opacity-60">
            Review each suggestion. Nothing is merged without your confirmation.
          </ThemedText>
          <ThemedText className="text-[13px] opacity-50">
            {review.suggestions.length} remaining
          </ThemedText>
        </View>

        <View style={cardStyle} className="gap-4 rounded-10 bg-surface p-5">
          <View className="gap-1">
            <ThemedText className="opacity-60">Your exercise</ThemedText>
            <ThemedText type="subtitle">{suggestion.source.name}</ThemedText>
          </View>
          <View className="h-px bg-raised" />
          <View className="gap-1">
            <ThemedText className="opacity-60">Built-in match</ThemedText>
            <ThemedText type="subtitle" style={{ color: Palette.accent }}>
              {suggestion.target.name}
            </ThemedText>
          </View>
          <ThemedText className="opacity-60">
            {suggestion.setCount} sets · {suggestion.sessionCount} workouts ·{' '}
            {suggestion.programSlotCount} program slots
          </ThemedText>
        </View>

        <AppButton
          title="Merge and preserve history"
          onPress={() => confirmMerge(suggestion.source, suggestion.target, suggestion)}
        />
          <AppButton
            title="Keep separate"
            variant="secondary"
            onPress={() => {
              dispatch(
                dismissExerciseMergeSuggestion({
                  sourceExerciseId: suggestion.source.id,
                  targetExerciseId: suggestion.target.id,
                })
              );
              finishReviewIfLast();
            }}
          />
        </ScrollView>
      </BottomSafeAreaView>
    </ThemedView>
  );
}
