import { useRouter, type Href } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { useAppDialog } from '@/components/ui/app-dialog';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { PressableScale } from '@/components/ui/pressable-scale';
import { categoryLabels, muscleLabels } from '@/components/workout/exercise-picker';
import { Palette } from '@/constants/theme';
import {
  selectExerciseLibrary,
  selectHiddenBuiltInExercises,
} from '@/features/workouts/workout-selectors';
import { deleteExercise, setExerciseHidden } from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';

const cardStyle = { borderCurve: 'continuous' } as const;

export default function ExercisesScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const showDialog = useAppDialog();
  const library = useAppSelector(selectExerciseLibrary);
  const hiddenBuiltIns = useAppSelector(selectHiddenBuiltInExercises);

  const confirmRemove = (exerciseId: string, name: string, isBuiltIn: boolean) => {
    showDialog({
      title: `${isBuiltIn ? 'Hide' : 'Delete'} ${name}?`,
      message: isBuiltIn
        ? 'This removes it from exercise pickers. Existing programs and workout history are kept, and you can restore it later.'
        : 'This permanently removes it from your library, any programs using it, and all logged history and analytics. This can’t be undone.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isBuiltIn ? 'Hide' : 'Delete',
          style: 'destructive',
          onPress: () => dispatch(deleteExercise({ exerciseId })),
        },
      ],
    });
  };

  return (
    <ThemedView className="flex-1">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-7 px-5 pb-28 pt-8"
        showsVerticalScrollIndicator={false}>
        <View className="gap-3">
          {library.length > 0 ? (
            library.map((exercise) => (
              <View
                key={exercise.id}
                style={cardStyle}
                className="flex-row items-center gap-3 rounded-10 bg-surface p-4">
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={`View ${exercise.name} history`}
                  className="flex-1 gap-1"
                  onPress={() =>
                    router.push({
                      pathname: '/exercise/[exerciseId]',
                      params: { exerciseId: exercise.id },
                    } as Href)
                  }>
                  <ThemedText type="defaultSemiBold">{exercise.name}</ThemedText>
                  <ThemedText className="opacity-60">
                    {exercise.muscleGroups && exercise.muscleGroups.length > 0
                      ? `${exercise.muscleGroups.map((group) => muscleLabels[group]).join(', ')} · `
                      : ''}
                    {categoryLabels[exercise.trainingGoal]}
                  </ThemedText>
                </PressableScale>
                <IconButton
                  name={exercise.source === 'built_in' ? 'info' : 'edit-2'}
                  accessibilityLabel={`${exercise.source === 'built_in' ? 'View' : 'Edit'} ${exercise.name}`}
                  size={16}
                  onPress={() =>
                    router.push({
                      pathname: '/create-exercise',
                      params: { exerciseId: exercise.id },
                    } as Href)
                  }
                />
                <IconButton
                  name="trash-2"
                  accessibilityLabel={`${exercise.source === 'built_in' ? 'Hide' : 'Delete'} ${exercise.name}`}
                  size={16}
                  color={Palette.danger}
                  onPress={() =>
                    confirmRemove(
                      exercise.id,
                      exercise.name,
                      exercise.source === 'built_in'
                    )
                  }
                />
              </View>
            ))
          ) : (
            <View style={cardStyle} className="rounded-10 bg-surface p-5">
              <ThemedText className="opacity-60">
                No exercises yet. Tap + to create your first one.
              </ThemedText>
            </View>
          )}
        </View>

        {hiddenBuiltIns.length > 0 ? (
          <View className="gap-3">
            <ThemedText type="label">Hidden exercises</ThemedText>
            {hiddenBuiltIns.map((exercise) => (
              <View
                key={exercise.id}
                style={cardStyle}
                className="flex-row items-center justify-between gap-3 rounded-10 bg-surface p-4">
                <ThemedText type="defaultSemiBold" className="flex-1">
                  {exercise.name}
                </ThemedText>
                <AppButton
                  title="Restore"
                  variant="secondary"
                  className="min-h-10 px-3 py-2"
                  onPress={() =>
                    dispatch(setExerciseHidden({ exerciseId: exercise.id, isHidden: false }))
                  }
                />
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View pointerEvents="box-none" className="absolute bottom-5 left-0 right-0 items-center">
        <PressableScale
          accessibilityLabel="Create new exercise"
          accessibilityRole="button"
          className="h-16 w-16 items-center justify-center rounded-full bg-accent"
          onPress={() => router.push('/create-exercise' as Href)}>
          <Icon name="plus" size={30} color={Palette.onAccent} />
        </PressableScale>
      </View>
    </ThemedView>
  );
}
