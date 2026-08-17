import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { useAppDialog } from '@/components/ui/app-dialog';
import { BottomSafeAreaView } from '@/components/ui/bottom-safe-area-view';
import { Icon } from '@/components/ui/icon';
import { PressableScale } from '@/components/ui/pressable-scale';
import { WorkoutAnalyticsSummary } from '@/components/workout/analytics-summary';
import { FocusBreakdown } from '@/components/workout/focus-breakdown';
import { MuscleGroupBreakdown } from '@/components/workout/muscle-group-breakdown';
import { Palette } from '@/constants/theme';
import {
  selectActiveWorkoutSession,
  selectSessionDetailById,
} from '@/features/workouts/workout-selectors';
import {
  deleteCompletedWorkout,
  excludeExerciseFromAnalytics,
  repeatWorkoutSession,
  restoreExerciseToAnalytics,
} from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { formatDuration } from '@/utils/workout-formatters';

const cardStyle = { borderCurve: 'continuous' } as const;

export default function SessionDetailScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const showDialog = useAppDialog();
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = Array.isArray(params.sessionId) ? params.sessionId[0] : params.sessionId;
  const session = useAppSelector((state) =>
    sessionId ? selectSessionDetailById(state, sessionId) : null
  );
  const activeSession = useAppSelector(selectActiveWorkoutSession);

  if (!session) {
    return (
      <ThemedView className="flex-1">
        <Stack.Screen options={{ title: 'Workout' }} />
        <BottomSafeAreaView>
          <View className="flex-1 justify-center gap-6 px-5 py-10">
            <View className="gap-2">
              <ThemedText type="title">Workout not found</ThemedText>
              <ThemedText className="opacity-60">It may have been removed.</ThemedText>
            </View>
            <AppButton title="Back to History" onPress={() => router.replace('/history' as Href)} />
          </View>
        </BottomSafeAreaView>
      </ThemedView>
    );
  }

  const handleRepeat = () => {
    if (activeSession) {
      showDialog({
        title: 'Finish current workout first',
        message: 'You already have a workout in progress. Finish or clear it before repeating one.',
        buttons: [{ text: 'OK', style: 'cancel' }],
      });
      return;
    }

    dispatch(repeatWorkoutSession({ sessionId: session.id }));
    router.replace('/start-workout' as Href);
  };

  const handleExcludeExercise = (exerciseId: string, exerciseName: string) => {
    showDialog({
      title: 'Remove from analytics?',
      message: `"${exerciseName}" in this workout will stop counting toward your stats, PRs, and badges. You can restore it anytime.`,
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            dispatch(excludeExerciseFromAnalytics({ sessionId: session.id, exerciseId })),
        },
      ],
    });
  };

  const handleRestoreExercise = (exerciseId: string) => {
    dispatch(restoreExerciseToAnalytics({ sessionId: session.id, exerciseId }));
  };

  const handleDelete = () => {
    showDialog({
      title: 'Delete workout permanently?',
      message: `“${session.name}” and all of its sets will be removed from history, analytics, PRs, and Health Connect. Earned badges remain.`,
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => {
          dispatch(deleteCompletedWorkout({ sessionId: session.id }));
          router.replace('/history' as Href);
        } },
      ],
    });
  };

  return (
    <ThemedView className="flex-1">
      <Stack.Screen options={{ title: session.name }} />
      <BottomSafeAreaView>
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-7 px-5 py-8"
          showsVerticalScrollIndicator={false}>
        <View className="gap-1">
          <ThemedText type="title">{session.name}</ThemedText>
          <ThemedText className="opacity-60">
            {session.dateLabel}
            {session.isFreestyle ? ' · Freestyle' : ''}
          </ThemedText>
        </View>

        {session.notes ? (
          <View style={cardStyle} className="gap-1 rounded-10 border border-line bg-surface p-4">
            <ThemedText type="label">Notes</ThemedText>
            <ThemedText className="opacity-70">{session.notes}</ThemedText>
          </View>
        ) : null}

        <WorkoutAnalyticsSummary
          metrics={[
            { label: 'Sets', value: session.totalSets, tone: 'training' },
            { label: 'Volume', value: session.totalVolume, tone: 'strength' },
            { label: 'Time', value: formatDuration(session.durationSeconds), tone: 'activity' },
            ...(session.activeCalories !== undefined
              ? [{ label: 'Est. calories', value: `${session.activeCalories} kcal`, tone: 'calories' as const }]
              : []),
          ]}
        />

        <FocusBreakdown focus={session.focus} />
        <MuscleGroupBreakdown muscleGroups={session.muscleGroups} />

        <View className="gap-3">
          <ThemedText type="label">Exercises</ThemedText>
          {session.exercises.length > 0 ? (
            session.exercises.map((exercise) => (
              <View
                key={exercise.exerciseId}
                style={cardStyle}
                className={`gap-2 rounded-10 border border-line bg-surface p-4 ${
                  exercise.excludedFromAnalytics ? 'opacity-50' : ''
                }`}>
                <View className="flex-row items-center justify-between gap-3">
                  <ThemedText type="defaultSemiBold">{exercise.exerciseName}</ThemedText>
                  <ThemedText
                    className="opacity-60"
                    style={{ fontVariant: ['tabular-nums'] }}>
                    {exercise.setCount} {exercise.setCount === 1 ? 'set' : 'sets'}
                  </ThemedText>
                </View>
                <ThemedText className="text-[13px] leading-5 opacity-60">
                  {exercise.setsLabel}
                </ThemedText>
                {exercise.excludedFromAnalytics ? (
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={`Restore ${exercise.exerciseName} to analytics`}
                    className="flex-row items-center gap-1.5 self-start pt-1"
                    onPress={() => handleRestoreExercise(exercise.exerciseId)}>
                    <Icon name="rotate-ccw" size={14} color={Palette.muted} />
                    <ThemedText className="text-[13px]" style={{ color: Palette.muted }}>
                      Excluded from analytics · Restore
                    </ThemedText>
                  </PressableScale>
                ) : (
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${exercise.exerciseName} from analytics`}
                    className="flex-row items-center gap-1.5 self-start pt-1"
                    onPress={() => handleExcludeExercise(exercise.exerciseId, exercise.exerciseName)}>
                    <Icon name="slash" size={14} color={Palette.danger} />
                    <ThemedText className="text-[13px]" style={{ color: Palette.danger }}>
                      Remove from analytics
                    </ThemedText>
                  </PressableScale>
                )}
              </View>
            ))
          ) : (
            <View style={cardStyle} className="rounded-10 border border-line bg-surface p-5">
              <ThemedText className="opacity-60">No sets were logged.</ThemedText>
            </View>
          )}
        </View>

          <View className="gap-3">
            <AppButton title="Edit Workout" icon="edit-2" variant="secondary" onPress={() => router.push(`/session/${session.id}/edit` as unknown as Href)} />
            <AppButton title="Repeat Workout" icon="repeat" onPress={handleRepeat} />
            <AppButton title="Delete Workout" icon="trash-2" variant="danger" onPress={handleDelete} />
          </View>
        </ScrollView>
      </BottomSafeAreaView>
    </ThemedView>
  );
}
