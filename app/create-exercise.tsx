import { Stack, useLocalSearchParams, useNavigation, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { useAppDialog } from '@/components/ui/app-dialog';
import { AppTextInput } from '@/components/ui/app-text-input';
import { BottomSafeAreaView } from '@/components/ui/bottom-safe-area-view';
import { IconButton } from '@/components/ui/icon-button';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Palette } from '@/constants/theme';
import {
  createExercise,
  setExerciseHidden,
  updateExercise,
} from '@/features/workouts/workout-slice';
import { selectExerciseById } from '@/features/workouts/workout-selectors';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import type {
  ExerciseTrackingMode,
  MuscleGroup,
  TrainingGoal,
  WeightUnit,
} from '@/types/workout';

const cardStyle = { borderCurve: 'continuous' } as const;

const muscleOptions: { label: string; value: MuscleGroup }[] = [
  { label: 'Chest', value: 'chest' },
  { label: 'Lats', value: 'lats' },
  { label: 'Upper Back', value: 'upper_back' },
  { label: 'Traps', value: 'traps' },
  { label: 'Front Delts', value: 'front_delts' },
  { label: 'Side Delts', value: 'side_delts' },
  { label: 'Rear Delts', value: 'rear_delts' },
  { label: 'Rotator Cuff', value: 'rotator_cuff' },
  { label: 'Biceps', value: 'biceps' },
  { label: 'Triceps', value: 'triceps' },
  { label: 'Forearms', value: 'forearms' },
  { label: 'Quads', value: 'quads' },
  { label: 'Hamstrings', value: 'hamstrings' },
  { label: 'Glutes', value: 'glutes' },
  { label: 'Calves', value: 'calves' },
  { label: 'Adductors', value: 'adductors' },
  { label: 'Hip Flexors', value: 'hip_flexors' },
  { label: 'Abs', value: 'abs' },
  { label: 'Obliques', value: 'obliques' },
  { label: 'Lower Back', value: 'lower_back' },
];

const unitOptions: { label: string; value: WeightUnit }[] = [
  { label: 'kg', value: 'kg' },
  { label: 'lb', value: 'lb' },
  { label: 'BW', value: 'bodyweight' },
];

const trackingOptions: { label: string; value: ExerciseTrackingMode }[] = [
  { label: 'Reps', value: 'reps' },
  { label: 'Time', value: 'time' },
];

const categoryOptions: { label: string; value: TrainingGoal; description: string }[] = [
  {
    label: 'Strength',
    value: 'strength',
    description: 'Tracks estimated 1-rep max and max weight. Heavy lifts — bench, squat.',
  },
  {
    label: 'Hypertrophy',
    value: 'hypertrophy',
    description: 'Tracks total volume and max reps in a set. Building size — curls, leg press.',
  },
  {
    label: 'Power',
    value: 'power',
    description: 'Tracks max weight only. Explosive moves — cleans, kettlebell swings.',
  },
  {
    label: 'Do not track',
    value: 'untracked',
    description: 'No analytics — just check it off. Warm-ups, jumps, stretching.',
  },
];

export default function CreateExerciseScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const dispatch = useAppDispatch();
  const showDialog = useAppDialog();
  const params = useLocalSearchParams<{ exerciseId?: string | string[] }>();
  const exerciseId = Array.isArray(params.exerciseId) ? params.exerciseId[0] : params.exerciseId;
  const existing = useAppSelector((state) =>
    exerciseId ? selectExerciseById(state, exerciseId) : null
  );

  const [name, setName] = useState(existing?.name ?? '');
  const initialPrimaryMuscles =
    existing?.muscleContributions
      ?.filter((item) => item.role === 'primary')
      .map((item) => item.muscleGroup) ?? existing?.muscleGroups?.slice(0, 1) ?? [];
  const initialSecondaryMuscles =
    existing?.muscleContributions
      ?.filter((item) => item.role === 'secondary')
      .map((item) => item.muscleGroup) ?? existing?.muscleGroups?.slice(1) ?? [];
  const [primaryMuscleGroups, setPrimaryMuscleGroups] =
    useState<MuscleGroup[]>(initialPrimaryMuscles);
  const [secondaryMuscleGroups, setSecondaryMuscleGroups] =
    useState<MuscleGroup[]>(initialSecondaryMuscles);

  const togglePrimaryMuscle = (value: MuscleGroup) => {
    setSecondaryMuscleGroups((current) => current.filter((group) => group !== value));
    setPrimaryMuscleGroups((current) =>
      current.includes(value) ? current.filter((group) => group !== value) : [...current, value]
    );
  };

  const toggleSecondaryMuscle = (value: MuscleGroup) => {
    setPrimaryMuscleGroups((current) => current.filter((group) => group !== value));
    setSecondaryMuscleGroups((current) =>
      current.includes(value) ? current.filter((group) => group !== value) : [...current, value]
    );
  };
  const [unit, setUnit] = useState<WeightUnit>(existing?.defaultUnit ?? 'kg');
  const [trackingMode, setTrackingMode] = useState<ExerciseTrackingMode>(
    existing?.trackingMode ?? 'reps'
  );
  const [trainingGoal, setTrainingGoal] = useState<TrainingGoal>(
    existing?.trainingGoal ?? 'strength'
  );

  const canSave = name.trim().length > 0;

  // Snapshot of the saved exercise (or create-mode defaults) to diff against.
  const initial = {
    name: existing?.name ?? '',
    primaryMuscleGroups: initialPrimaryMuscles,
    secondaryMuscleGroups: initialSecondaryMuscles,
    unit: existing?.defaultUnit ?? ('kg' as WeightUnit),
    trackingMode: existing?.trackingMode ?? ('reps' as ExerciseTrackingMode),
    trainingGoal: existing?.trainingGoal ?? ('strength' as TrainingGoal),
  };

  const sameMuscleGroups = (a: MuscleGroup[], b: MuscleGroup[]) =>
    a.length === b.length && a.every((group) => b.includes(group));

  const isDirty =
    name.trim() !== initial.name.trim() ||
    unit !== initial.unit ||
    trackingMode !== initial.trackingMode ||
    trainingGoal !== initial.trainingGoal ||
    !sameMuscleGroups(primaryMuscleGroups, initial.primaryMuscleGroups) ||
    !sameMuscleGroups(secondaryMuscleGroups, initial.secondaryMuscleGroups);

  const persist = () => {
    const payload = {
      name,
      muscleGroups: [...primaryMuscleGroups, ...secondaryMuscleGroups],
      primaryMuscleGroups,
      secondaryMuscleGroups,
      defaultUnit: unit,
      trainingGoal,
      trackingMode,
    };

    if (existing) {
      dispatch(updateExercise({ exerciseId: existing.id, ...payload }));
    } else {
      dispatch(createExercise(payload));
    }
  };

  // Latest-value refs so the one-time beforeRemove listener reads current state.
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;
  const canSaveRef = useRef(canSave);
  canSaveRef.current = canSave;
  const persistRef = useRef(persist);
  persistRef.current = persist;
  const bypassRef = useRef(false);

  const handleSave = () => {
    if (!canSave) {
      return;
    }

    bypassRef.current = true;
    persist();
    router.back();
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (bypassRef.current || !isDirtyRef.current) {
        return;
      }

      event.preventDefault();

      const buttons: {
        text: string;
        style?: 'default' | 'cancel' | 'destructive';
        onPress?: () => void;
      }[] = [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            bypassRef.current = true;
            navigation.dispatch(event.data.action);
          },
        },
      ];

      if (canSaveRef.current) {
        buttons.push({
          text: 'Save',
          onPress: () => {
            bypassRef.current = true;
            persistRef.current();
            navigation.dispatch(event.data.action);
          },
        });
      }

      showDialog({
        title: 'Unsaved changes',
        message: 'You have unsaved changes to this exercise.',
        buttons,
      });
    });

    return unsubscribe;
  }, [navigation, showDialog]);

  if (existing?.source === 'built_in') {
    const totalContribution = (existing.muscleContributions ?? []).reduce(
      (total, item) => total + item.coefficient,
      0
    );

    return (
      <ThemedView className="flex-1">
        <Stack.Screen options={{ title: existing.name }} />
        <BottomSafeAreaView>
          <ScrollView contentContainerClassName="gap-7 px-5 py-8">
          <View className="gap-2">
            <ThemedText type="title">{existing.name}</ThemedText>
            <ThemedText className="opacity-60">
              Built-in exercise · {existing.loadMode === 'bodyweight_plus_added' ? 'Bodyweight + added load' : existing.defaultUnit}
            </ThemedText>
          </View>

          <View className="gap-3">
            <ThemedText type="label">Estimated muscle contribution</ThemedText>
            {(existing.muscleContributions ?? []).map((item) => (
              <View key={item.muscleGroup} className="flex-row justify-between rounded-10 bg-surface p-4">
                <ThemedText type="defaultSemiBold">
                  {muscleOptions.find((option) => option.value === item.muscleGroup)?.label}
                </ThemedText>
                <ThemedText className="opacity-60">
                  {totalContribution > 0
                    ? `${Math.round((item.coefficient / totalContribution) * 100)}% · ${item.role}`
                    : item.role}
                </ThemedText>
              </View>
            ))}
            <ThemedText className="text-[13px] leading-5 opacity-60">
              Estimates describe relative training contribution and vary with technique, load, and range of motion.
            </ThemedText>
          </View>

            <AppButton
              title="Hide Exercise"
              variant="ghost"
              onPress={() => {
                dispatch(setExerciseHidden({ exerciseId: existing.id, isHidden: true }));
                router.back();
              }}
            />
          </ScrollView>
        </BottomSafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView className="flex-1">
      <Stack.Screen
        options={{
          headerRight: () => (
            <IconButton
              name="check"
              accessibilityLabel="Save exercise"
              size={22}
              color={isDirty && canSave ? Palette.accent : Palette.muted}
              disabled={!isDirty || !canSave}
              onPress={handleSave}
            />
          ),
        }}
      />
      <BottomSafeAreaView>
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.select({ ios: 'padding', default: undefined })}>
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-7 px-5 py-8"
            keyboardShouldPersistTaps="handled">
          <View className="gap-3">
            <ThemedText type="title">{existing ? 'Edit Exercise' : 'New Exercise'}</ThemedText>
            <AppTextInput placeholder="Exercise name" value={name} onChangeText={setName} />
          </View>

          <View className="gap-2">
            <ThemedText type="label">Primary muscles</ThemedText>
            <View className="flex-row flex-wrap gap-2">
              {muscleOptions.map((option) => (
                <AppButton
                  key={option.value}
                  title={option.label}
                  variant={primaryMuscleGroups.includes(option.value) ? 'primary' : 'secondary'}
                  className="min-h-10 px-3 py-2"
                  onPress={() => togglePrimaryMuscle(option.value)}
                />
              ))}
            </View>
          </View>

          <View className="gap-2">
            <ThemedText type="label">Secondary muscles</ThemedText>
            <View className="flex-row flex-wrap gap-2">
              {muscleOptions.map((option) => (
                <AppButton
                  key={option.value}
                  title={option.label}
                  variant={secondaryMuscleGroups.includes(option.value) ? 'primary' : 'secondary'}
                  className="min-h-10 px-3 py-2"
                  onPress={() => toggleSecondaryMuscle(option.value)}
                />
              ))}
            </View>
          </View>

          <View className="gap-2">
            <ThemedText type="label">Unit</ThemedText>
            <View className="flex-row gap-2">
              {unitOptions.map((option) => (
                <AppButton
                  key={option.value}
                  title={option.label}
                  variant={unit === option.value ? 'primary' : 'secondary'}
                  className="min-h-10 flex-1 px-2 py-2"
                  onPress={() => setUnit(option.value)}
                />
              ))}
            </View>
          </View>

          <View className="gap-2">
            <ThemedText type="label">Logged in</ThemedText>
            <View className="flex-row gap-2">
              {trackingOptions.map((option) => (
                <AppButton
                  key={option.value}
                  title={option.label}
                  variant={trackingMode === option.value ? 'primary' : 'secondary'}
                  className="min-h-10 flex-1 px-2 py-2"
                  onPress={() => setTrackingMode(option.value)}
                />
              ))}
            </View>
          </View>

          <View className="gap-3">
            <ThemedText type="label">Analytics</ThemedText>
            {categoryOptions.map((option) => {
              const isSelected = trainingGoal === option.value;
              return (
                <PressableScale
                  key={option.value}
                  style={[cardStyle, isSelected ? { backgroundColor: Palette.accentSoft } : null]}
                  className={`gap-1 rounded-10 p-4 ${isSelected ? '' : 'bg-surface'}`}
                  onPress={() => setTrainingGoal(option.value)}>
                  <ThemedText
                    type="defaultSemiBold"
                    style={{ color: isSelected ? Palette.accent : Palette.cream }}>
                    {option.label}
                  </ThemedText>
                  <ThemedText className="opacity-60">{option.description}</ThemedText>
                </PressableScale>
              );
            })}
          </View>

          <AppButton
            title={existing ? 'Save Exercise' : 'Create Exercise'}
            disabled={!canSave}
            onPress={handleSave}
          />
          {existing?.source === 'custom' ? (
            <AppButton
              title="Merge into built-in exercise"
              variant="secondary"
              onPress={() =>
                router.push({
                  pathname: '/merge-exercises',
                  params: { sourceExerciseId: existing.id },
                } as Href)
              }
            />
          ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </BottomSafeAreaView>
    </ThemedView>
  );
}
