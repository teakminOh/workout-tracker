import { Stack, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextStyle,
} from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition, ZoomIn } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { useAppDialog } from '@/components/ui/app-dialog';
import { BottomSafeAreaView } from '@/components/ui/bottom-safe-area-view';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { MetricRing } from '@/components/ui/metric-ring';
import { PressableScale } from '@/components/ui/pressable-scale';
import { ProgressBar } from '@/components/ui/progress-bar';
import { WorkoutAnalyticsSummary } from '@/components/workout/analytics-summary';
import { ExercisePicker } from '@/components/workout/exercise-picker';
import { FocusBreakdown } from '@/components/workout/focus-breakdown';
import { MuscleGroupBreakdown } from '@/components/workout/muscle-group-breakdown';
import { SetFeedbackBanner } from '@/components/workout/set-feedback-banner';
import { Palette } from '@/constants/theme';
import { calculateWorkoutActiveCalories } from '@/features/workouts/workout-calories';
import { getWorkoutSetBestFeedback } from '@/features/workouts/workout-best-set';
import {
  triggerRecordHaptic,
  triggerSetConfirmationHaptic,
} from '@/features/workouts/workout-feedback-haptics';
import { useWorkoutFeedback } from '@/features/workouts/workout-feedback-provider';
import { inferQuickWorkoutName } from '@/features/workouts/workout-name';
import { getRestTimerRemainingSeconds } from '@/features/workouts/workout-rest-timer';
import {
  getEditedSetFeedback,
  getSavedSetFeedback,
  type SetFeedbackMessage,
} from '@/features/workouts/workout-set-feedback';
import {
  getWorkoutActiveDurationSeconds,
  isWorkoutPaused,
} from '@/features/workouts/workout-timing';
import {
  selectActiveProgram,
  selectActiveSessionDay,
  selectActiveSessionExerciseReferences,
  selectActiveSessionFocus,
  selectActiveSessionMuscleGroups,
  selectActiveSessionPersonalRecords,
  selectActiveSessionPlannedExercises,
  selectActiveSessionSets,
  selectActiveWorkoutSession,
  selectTotalSets,
  selectTotalVolume,
  type MuscleGroupBreakdownItem,
  type SessionPersonalRecord,
  type TrainingFocusBreakdown,
} from '@/features/workouts/workout-selectors';
import {
  addExerciseToActiveSession,
  addSet,
  clearCurrentWorkout,
  deleteSet,
  extendCurrentRestTimer,
  finishCurrentWorkout,
  removeExerciseFromActiveSession,
  resumeCurrentWorkout,
  skipCurrentRestTimer,
  updateSet,
  updateProfile,
} from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector, useAppStore } from '@/store/hooks';
import type {
  Exercise,
  PowerQuality,
  ProgramExercise,
  WeightUnit,
  WorkoutSession,
  WorkoutSet,
} from '@/types/workout';
import { formatDuration, parseWorkoutNumberInput } from '@/utils/workout-formatters';

const inputTextStyle: TextStyle = {
  fontSize: 22,
  fontWeight: '600',
  fontVariant: ['tabular-nums'],
  height: 40,
  paddingHorizontal: 0,
  paddingVertical: 0,
  textAlign: 'left',
  textAlignVertical: 'center',
  writingDirection: 'ltr',
};

const cardStyle = { borderCurve: 'continuous' } as const;

type CenteredNumberInputProps = {
  keyboardType: KeyboardTypeOptions;
  onChangeText: (value: string) => void;
  value: string;
};

function CenteredNumberInput({
  keyboardType,
  onChangeText,
  value,
}: CenteredNumberInputProps) {
  const inputRef = useRef<TextInput>(null);
  const inputWidth = value.length > 0 ? value.length * 15 + 6 : 4;

  const placeCaretAtEnd = () => {
    requestAnimationFrame(() => {
      inputRef.current?.setNativeProps({
        selection: { start: value.length, end: value.length },
      });
    });
  };

  return (
    <Pressable
      style={cardStyle}
      className="min-h-14 flex-1 items-center justify-center rounded-10 bg-raised px-4"
      onPress={() => {
        inputRef.current?.focus();
        placeCaretAtEnd();
      }}>
      <TextInput
        ref={inputRef}
        className="absolute text-cream"
        style={[inputTextStyle, { width: inputWidth }]}
        keyboardType={keyboardType}
        keyboardAppearance="dark"
        selectionColor={Palette.accent}
        value={value}
        onChangeText={onChangeText}
        onFocus={placeCaretAtEnd}
      />
    </Pressable>
  );
}

const weightStep = 2.5;

const powerQualityOptions: { label: string; value: PowerQuality }[] = [
  { label: 'Fast', value: 'fast' },
  { label: 'Good', value: 'good' },
  { label: 'Slow', value: 'slow' },
  { label: 'Failed', value: 'failed' },
];

const powerQualityLabels: Record<PowerQuality, string> = {
  failed: 'Failed',
  fast: 'Fast',
  good: 'Good',
  slow: 'Slow',
};

const getPlannedExerciseTargetText = (programExercise: ProgramExercise) => {
  if (programExercise.trackingMode === 'time') {
    return `${programExercise.targetSets} x ${programExercise.targetSecondsMin ?? 30}-${
      programExercise.targetSecondsMax ?? 60
    }s`;
  }

  return `${programExercise.targetSets} x ${programExercise.targetRepMin ?? 1}-${
    programExercise.targetRepMax ?? programExercise.targetRepMin ?? 1
  }`;
};

const getSetWorkLabel = (set: WorkoutSet) =>
  set.durationSeconds !== undefined ? `${set.durationSeconds}s` : `${set.reps ?? 0} reps`;

const getSetTotalLabel = (set: WorkoutSet) =>
  set.durationSeconds !== undefined ? `${set.durationSeconds}s` : `${(set.reps ?? 0) * set.weight}`;

const formatSetWeight = (set: WorkoutSet) => {
  if (set.unit !== 'bodyweight') {
    return `${set.weight} ${set.unit}`;
  }

  return (set.addedWeight ?? 0) > 0
    ? `BW + ${set.addedWeight} kg`
    : `BW${set.bodyweightKg ? ` (${set.bodyweightKg} kg)` : ''}`;
};

type CompletedWorkoutSummary = {
  name: string;
  programName: string;
  dayName?: string;
  totalSets: number;
  totalVolume: number;
  durationSeconds: number;
  activeCalories: number | null;
  personalRecords: SessionPersonalRecord[];
  muscleGroups: MuscleGroupBreakdownItem[];
  focus: TrainingFocusBreakdown;
};

type LoggedSetGroup = {
  exerciseId: string;
  exerciseName: string;
  sets: WorkoutSet[];
};

const personalRecordLabels: Record<SessionPersonalRecord['type'], string> = {
  weight: 'Heaviest weight',
  e1RM: 'Best e1RM',
  volume: 'Best set volume',
  reps: 'Most reps in a set',
};

const formatPersonalRecord = (record: SessionPersonalRecord) =>
  record.type === 'volume' || record.type === 'reps'
    ? `${record.value}`
    : `${record.value}${record.unit === 'bodyweight' ? '' : record.unit}`;

const formatNumberInputValue = (value: number) =>
  Number.isInteger(value) ? value.toString() : Number(value.toFixed(2)).toString();

type LiveWorkoutMetricsProps = {
  bodyweightKg?: number;
  exercises: Record<string, Exercise>;
  plannedTotalSets: number;
  session: WorkoutSession;
  sets: WorkoutSet[];
  totalSets: number;
  totalVolume: number;
};

function LiveWorkoutMetrics({
  bodyweightKg,
  exercises,
  plannedTotalSets,
  session,
  sets,
  totalSets,
  totalVolume,
}: LiveWorkoutMetricsProps) {
  const dispatch = useAppDispatch();
  const {
    exactAlarmAccess,
    isRequestingExactAlarmAccess,
    isRequestingPermission,
    openNotificationSettings,
    permission,
    requestExactAlarmAccess,
    requestRestNotificationPermission,
  } = useWorkoutFeedback();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const durationSeconds = getWorkoutActiveDurationSeconds(session, now);
  const restSeconds = session.restTimer
    ? getRestTimerRemainingSeconds(session.restTimer, now)
    : null;
  const restExerciseName = session.restTimer
    ? exercises[session.restTimer.exerciseId]?.name ?? 'Exercise'
    : null;
  const restDurationSeconds = session.restTimer
    ? Math.max(
        1,
        (new Date(session.restTimer.endsAt).getTime() -
          new Date(session.restTimer.startedAt).getTime()) /
          1000
      )
    : 1;
  const sessionProgress = plannedTotalSets > 0 ? totalSets / plannedTotalSets : 0;
  const activeCalories = calculateWorkoutActiveCalories({
    bodyweightKg,
    endedAt: now,
    exercises,
    pausePeriods: session.pausePeriods,
    sets,
    startedAt: session.startedAt,
  });

  return (
    <WorkoutAnalyticsSummary
      metrics={[
        { label: 'Sets', value: totalSets, tone: 'training' },
        { label: 'Volume', value: totalVolume, tone: 'strength' },
        { label: 'Time', value: formatDuration(durationSeconds), tone: 'activity' },
        {
          label: 'Rest',
          tone: 'activity',
          value:
            restSeconds === null ? '—' : restSeconds > 0 ? formatDuration(restSeconds) : 'Ready',
        },
        {
          label: 'Est. calories',
          tone: 'calories',
          value: activeCalories !== null ? `~${activeCalories} kcal` : '—',
        },
      ]}>
      <View className="gap-2">
        {plannedTotalSets > 0 ? (
          <>
            <ProgressBar progress={sessionProgress} />
            <ThemedText type="label" style={{ alignSelf: 'flex-end' }}>
              {totalSets}/{plannedTotalSets} target sets
            </ThemedText>
          </>
        ) : null}
        {activeCalories === null ? (
          <ThemedText className="text-[13px] opacity-60">
            Add your bodyweight in Profile to estimate calories.
          </ThemedText>
        ) : null}
        {session.restTimer ? (
          <View className="gap-3 rounded-10 border border-line bg-raised p-3" style={cardStyle}>
            <View className="items-center">
              <MetricRing
                progress={(restSeconds ?? 0) / restDurationSeconds}
                value={restSeconds !== null && restSeconds > 0 ? formatDuration(restSeconds) : 'READY'}
                label="rest timer"
                tone="activity"
                size={124}
              />
            </View>
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <View className="min-w-0 flex-1">
                <ThemedText type="defaultSemiBold">
                  {restSeconds !== null && restSeconds > 0
                    ? 'Resting'
                    : 'Ready for the next set'}
                </ThemedText>
                <ThemedText className="text-[13px] opacity-60" numberOfLines={2}>
                  {restExerciseName}
                </ThemedText>
              </View>
              <View className="flex-row items-center gap-3">
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel="Add 30 seconds to rest timer"
                  hitSlop={8}
                  onPress={() =>
                    dispatch(
                      extendCurrentRestTimer({ extendedAt: new Date().toISOString() })
                    )
                  }>
                  <ThemedText type="defaultSemiBold" style={{ color: Palette.accent }}>
                    +30 sec
                  </ThemedText>
                </PressableScale>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel="Skip rest timer"
                  hitSlop={8}
                  onPress={() => dispatch(skipCurrentRestTimer())}>
                  <ThemedText type="defaultSemiBold" style={{ color: Palette.muted }}>
                    Skip
                  </ThemedText>
                </PressableScale>
              </View>
            </View>
            {permission === 'undetermined' ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Enable background rest timer alerts"
                disabled={isRequestingPermission}
                className="max-w-full flex-row items-center gap-2 self-start"
                onPress={() => void requestRestNotificationPermission()}>
                <Icon name="bell" size={15} color={Palette.accent} />
                <ThemedText className="shrink text-[13px]" style={{ color: Palette.accent }}>
                  {isRequestingPermission ? 'Enabling alerts…' : 'Enable background alerts'}
                </ThemedText>
              </PressableScale>
            ) : permission === 'denied' ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Open notification settings"
                className="max-w-full flex-row items-center gap-2 self-start"
                onPress={() => void openNotificationSettings()}>
                <Icon name="bell-off" size={15} color={Palette.muted} />
                <ThemedText className="shrink text-[13px] opacity-60">
                  Background alerts are off · Open settings
                </ThemedText>
              </PressableScale>
            ) : permission === 'granted' && exactAlarmAccess === 'denied' ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Allow precise rest timer alerts"
                disabled={isRequestingExactAlarmAccess}
                className="max-w-full flex-row items-center gap-2 self-start"
                onPress={() => void requestExactAlarmAccess()}>
                <Icon name="clock" size={15} color={Palette.accent} />
                <ThemedText className="shrink text-[13px]" style={{ color: Palette.accent }}>
                  {isRequestingExactAlarmAccess
                    ? 'Opening Android settings…'
                    : 'Android may delay this alert · Allow precise timers'}
                </ThemedText>
              </PressableScale>
            ) : permission === 'granted' && exactAlarmAccess === 'unavailable' ? (
              <View className="max-w-full flex-row items-center gap-2 self-start">
                <Icon name="clock" size={15} color={Palette.muted} />
                <ThemedText className="shrink text-[13px] opacity-60">
                  Android may delay background alerts on this device.
                </ThemedText>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </WorkoutAnalyticsSummary>
  );
}

const getAdjustedNumberInput = ({
  delta,
  minimum,
  round,
  value,
}: {
  delta: number;
  minimum: number;
  round?: boolean;
  value: string;
}) => {
  const parsedValue = parseWorkoutNumberInput(value);
  const currentValue = Number.isFinite(parsedValue) ? parsedValue : minimum;
  const nextValue = Math.max(minimum, currentValue + delta);

  return formatNumberInputValue(round ? Math.round(nextValue) : nextValue);
};

export default function StartWorkoutScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const appStore = useAppStore();
  const showDialog = useAppDialog();
  const activeProgram = useAppSelector(selectActiveProgram);
  const activeSession = useAppSelector(selectActiveWorkoutSession);
  const activeDay = useAppSelector(selectActiveSessionDay);
  const plannedExercises = useAppSelector(selectActiveSessionPlannedExercises);
  const lastExerciseReferences = useAppSelector(selectActiveSessionExerciseReferences);
  const activeSets = useAppSelector(selectActiveSessionSets);
  const totalSets = useAppSelector(selectTotalSets);
  const totalVolume = useAppSelector(selectTotalVolume);
  const sessionPersonalRecords = useAppSelector(selectActiveSessionPersonalRecords);
  const sessionMuscleGroups = useAppSelector(selectActiveSessionMuscleGroups);
  const sessionFocus = useAppSelector(selectActiveSessionFocus);
  const exercisesById = useAppSelector((state) => state.workout.exercises);
  const profileBodyweightKg = useAppSelector((state) => state.workout.profile?.bodyweightKg);
  const activeSessionRef = useRef(activeSession);
  activeSessionRef.current = activeSession;

  const [selectedProgramExerciseId, setSelectedProgramExerciseId] = useState<string | null>(null);
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [completedSummary, setCompletedSummary] = useState<CompletedWorkoutSummary | null>(null);
  const [setFeedback, setSetFeedback] = useState<SetFeedbackMessage | null>(null);
  const [reps, setReps] = useState('');
  const [weight, setWeight] = useState('');
  const [addedWeight, setAddedWeight] = useState('0');
  const [powerQuality, setPowerQuality] = useState<PowerQuality | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);

  useEffect(() => {
    if (!setFeedback) {
      return;
    }

    const feedbackId = setFeedback.id;
    const timeout = setTimeout(
      () =>
        setSetFeedback((current) => (current?.id === feedbackId ? null : current)),
      setFeedback.tone === 'record' ? 4000 : 2000
    );

    return () => clearTimeout(timeout);
  }, [setFeedback]);

  const isFreestyle = activeSession ? !activeSession.workoutDayTemplateId : false;

  const getLoggedSetCountForPlannedExercise = useCallback(
    (programExerciseId: string, exerciseId?: string) =>
      activeSets.filter((set) =>
        set.programExerciseId
          ? set.programExerciseId === programExerciseId
          : set.exerciseId === exerciseId
      ).length,
    [activeSets]
  );

  const getDraftSetValues = useCallback(
    (
      programExerciseId: string,
      loggedSetCountOverride?: number,
      bodyweightOverride?: number,
      addedWeightOverride?: number
    ) => {
      const plannedExercise = plannedExercises.find(
        (exercise) => exercise.programExercise.id === programExerciseId
      );
      const lastExerciseReference = lastExerciseReferences.find(
        (reference) => reference.programExerciseId === programExerciseId
      );
      const loggedSetCount =
        loggedSetCountOverride ??
        getLoggedSetCountForPlannedExercise(
          programExerciseId,
          plannedExercise?.programExercise.exerciseId
        );
      const suggestedSet =
        lastExerciseReference && lastExerciseReference.suggestedSets.length > 0
          ? lastExerciseReference.suggestedSets[
              Math.min(loggedSetCount, lastExerciseReference.suggestedSets.length - 1)
            ]
          : null;

      const isTimeBasedExercise = plannedExercise?.programExercise.trackingMode === 'time';
      const fallbackWorkAmount = isTimeBasedExercise
        ? plannedExercise?.programExercise.targetSecondsMin
        : plannedExercise?.programExercise.targetRepMin;
      const isBodyweightExercise = plannedExercise?.unit === 'bodyweight';
      const bodyweightValue = bodyweightOverride ?? profileBodyweightKg;

      return {
        repsValue: suggestedSet
          ? formatNumberInputValue(
              isTimeBasedExercise
                ? suggestedSet.durationSeconds ?? fallbackWorkAmount ?? 30
                : suggestedSet.reps ?? fallbackWorkAmount ?? 1
            )
          : fallbackWorkAmount?.toString() ?? '',
        weightValue:
          isBodyweightExercise && bodyweightValue !== undefined
            ? formatNumberInputValue(bodyweightValue)
            : suggestedSet
              ? formatNumberInputValue(suggestedSet.weight)
              : plannedExercise?.programExercise.targetWeight?.toString() ?? '0',
        addedWeightValue: formatNumberInputValue(
          addedWeightOverride ?? suggestedSet?.addedWeight ?? 0
        ),
      };
    },
    [
      getLoggedSetCountForPlannedExercise,
      lastExerciseReferences,
      plannedExercises,
      profileBodyweightKg,
    ]
  );

  const setDraftSetValues = useCallback(
    (
      programExerciseId: string,
      loggedSetCountOverride?: number,
      bodyweightOverride?: number,
      addedWeightOverride?: number
    ) => {
      const { repsValue, weightValue, addedWeightValue } = getDraftSetValues(
        programExerciseId,
        loggedSetCountOverride,
        bodyweightOverride,
        addedWeightOverride
      );

      setReps(repsValue);
      setWeight(weightValue);
      setAddedWeight(addedWeightValue);
    },
    [getDraftSetValues]
  );

  useEffect(() => {
    if (activeSession) {
      setCompletedSummary(null);
    }
  }, [activeSession]);

  useEffect(() => {
    if (editingSetId) {
      return;
    }

    if (
      plannedExercises.length > 0 &&
      !plannedExercises.some((plannedExercise) => plannedExercise.programExercise.id === selectedProgramExerciseId)
    ) {
      const firstExercise = plannedExercises[0];

      setSelectedProgramExerciseId(firstExercise.programExercise.id);
      setDraftSetValues(firstExercise.programExercise.id);
      setPowerQuality(null);
    }
  }, [editingSetId, plannedExercises, selectedProgramExerciseId, setDraftSetValues]);

  const editingSet = editingSetId
    ? activeSets.find((set) => set.id === editingSetId) ?? null
    : null;
  const isEditingSet = editingSet !== null;
  const loggedSetGroups: LoggedSetGroup[] = [];
  const loggedSetGroupsByExerciseId = new Map<string, LoggedSetGroup>();

  activeSets.forEach((set) => {
    let group = loggedSetGroupsByExerciseId.get(set.exerciseId);

    if (!group) {
      group = {
        exerciseId: set.exerciseId,
        exerciseName: exercisesById[set.exerciseId]?.name ?? 'Exercise',
        sets: [],
      };
      loggedSetGroupsByExerciseId.set(set.exerciseId, group);
      loggedSetGroups.push(group);
    }

    group.sets.push(set);
  });

  const displayedSetNumberById = new Map<string, number>();
  loggedSetGroups.forEach((group) => {
    group.sets.forEach((set, index) => displayedSetNumberById.set(set.id, index + 1));
  });
  const explicitlySelectedPlannedExercise = selectedProgramExerciseId
    ? plannedExercises.find(
        (plannedExercise) => plannedExercise.programExercise.id === selectedProgramExerciseId
      ) ?? null
    : null;
  const selectedPlannedExercise =
    explicitlySelectedPlannedExercise ??
    (!selectedProgramExerciseId && !isEditingSet ? plannedExercises[0] ?? null : null);
  const selectedLastExerciseReference = selectedPlannedExercise
    ? lastExerciseReferences.find(
        (reference) =>
          reference.programExerciseId === selectedPlannedExercise.programExercise.id
      ) ?? null
    : null;
  const selectedLoggedSetCount = selectedPlannedExercise
    ? getLoggedSetCountForPlannedExercise(
        selectedPlannedExercise.programExercise.id,
        selectedPlannedExercise.programExercise.exerciseId
      )
    : 0;
  const selectedTrackingMode =
    selectedPlannedExercise?.programExercise.trackingMode ??
    (editingSet?.durationSeconds !== undefined ? 'time' : 'reps');
  const isTimeBasedExercise = selectedTrackingMode === 'time';
  const shouldShowPowerQualityPicker =
    selectedPlannedExercise?.programExercise.trainingGoal === 'power';
  const plannedTotalSets = plannedExercises.reduce(
    (total, plannedExercise) => total + Math.max(0, plannedExercise.programExercise.targetSets),
    0
  );

  const parsedWorkAmount = parseWorkoutNumberInput(reps);
  const parsedWeight = parseWorkoutNumberInput(weight);
  const parsedAddedWeight = parseWorkoutNumberInput(addedWeight);
  const selectedWeightUnit = isEditingSet
    ? editingSet.unit
    : (selectedPlannedExercise?.unit as WeightUnit | undefined);
  const isBodyweightSet = selectedWeightUnit === 'bodyweight';
  const selectedExercise = isEditingSet
    ? exercisesById[editingSet.exerciseId]
    : selectedPlannedExercise
      ? exercisesById[selectedPlannedExercise.programExercise.exerciseId]
      : undefined;
  const isAdaptiveBodyweightSet = selectedExercise?.loadMode === 'bodyweight_plus_added';
  const canSubmitSet =
    activeSession !== null &&
    (isEditingSet || selectedPlannedExercise !== null) &&
    Number.isFinite(parsedWorkAmount) &&
    parsedWorkAmount > 0 &&
    Number.isFinite(parsedWeight) &&
    (isBodyweightSet ? parsedWeight > 0 : parsedWeight >= 0) &&
    (!isAdaptiveBodyweightSet ||
      (Number.isFinite(parsedAddedWeight) && parsedAddedWeight >= 0)) &&
    (!shouldShowPowerQualityPicker || powerQuality !== null);

  const logCardLabel = isEditingSet
    ? `Edit set ${displayedSetNumberById.get(editingSet.id) ?? editingSet.setNumber}`
    : selectedPlannedExercise
      ? selectedLoggedSetCount < selectedPlannedExercise.programExercise.targetSets
        ? `Set ${selectedLoggedSetCount + 1} of ${selectedPlannedExercise.programExercise.targetSets}`
        : `Set ${selectedLoggedSetCount + 1}`
      : 'Log set';
  const logCardTitle = isEditingSet
    ? exercisesById[editingSet.exerciseId]?.name ?? 'Exercise'
    : selectedPlannedExercise?.exerciseName ?? 'No exercise selected';
  const logCardCaption = isEditingSet
    ? shouldShowPowerQualityPicker
      ? 'Update target, weight, or quality.'
      : 'Update target or weight.'
    : selectedPlannedExercise
      ? selectedPlannedExercise.progressionSuggestion
      : 'Choose an exercise above to start logging.';

  const weightLabel = (() => {
    if (!selectedWeightUnit) {
      return 'Weight';
    }

    return selectedWeightUnit === 'bodyweight'
      ? 'Bodyweight (kg)'
      : `Weight (${selectedWeightUnit})`;
  })();

  const handleAdjustReps = (delta: number) => {
    setReps((value) =>
      getAdjustedNumberInput({
        delta,
        minimum: 1,
        round: true,
        value,
      })
    );
  };

  const handleAdjustWeight = (delta: number) => {
    setWeight((value) =>
      getAdjustedNumberInput({
        delta,
        minimum: 0,
        value,
      })
    );
  };

  const handleAdjustAddedWeight = (delta: number) => {
    setAddedWeight((value) =>
      getAdjustedNumberInput({ delta, minimum: 0, value })
    );
  };

  const handleSelectExercise = (programExerciseId: string) => {
    if (isEditingSet) {
      return;
    }

    setSelectedProgramExerciseId(programExerciseId);
    setDraftSetValues(programExerciseId);
    setPowerQuality(null);
  };

  const handleAddFreestyleExercise = (exerciseId: string) => {
    dispatch(addExerciseToActiveSession({ exerciseId }));
    setPickerVisible(false);
  };

  const handleRemoveFreestyleExercise = (
    exerciseId: string,
    exerciseName: string,
    hasLoggedSets: boolean
  ) => {
    const remove = () => {
      if (selectedProgramExerciseId === `freestyle:${exerciseId}`) {
        setSelectedProgramExerciseId(null);
        setReps('');
        setWeight('');
        setAddedWeight('0');
        setPowerQuality(null);
      }

      dispatch(removeExerciseFromActiveSession({ exerciseId }));
    };

    if (!hasLoggedSets) {
      remove();
      return;
    }

    showDialog({
      title: `Remove ${exerciseName}?`,
      message: 'This also deletes the sets you logged for it in this workout.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: remove },
      ],
    });
  };

  const handleCancelEdit = () => {
    const programExerciseId = selectedProgramExerciseId;

    setEditingSetId(null);
    if (programExerciseId) {
      setDraftSetValues(programExerciseId);
    } else {
      setReps('');
      setWeight('');
      setAddedWeight('0');
    }
    setPowerQuality(null);
  };

  const handleEditSet = (setId: string) => {
    const set = activeSets.find((activeSet) => activeSet.id === setId);

    if (!set) {
      return;
    }

    const inferredPlannedExercises = set.programExerciseId
      ? plannedExercises.filter(
          (plannedExercise) => plannedExercise.programExercise.id === set.programExerciseId
        )
      : plannedExercises.filter(
          (plannedExercise) => plannedExercise.programExercise.exerciseId === set.exerciseId
        );
    const inferredPlannedExercise =
      inferredPlannedExercises.length === 1 ? inferredPlannedExercises[0] : null;

    setEditingSetId(set.id);
    setSelectedProgramExerciseId(inferredPlannedExercise?.programExercise.id ?? null);
    setReps((set.durationSeconds ?? set.reps ?? '').toString());
    setWeight((set.bodyweightKg ?? set.weight).toString());
    setAddedWeight((set.addedWeight ?? 0).toString());
    setPowerQuality(set.powerQuality ?? null);
  };

  const handleDeleteSet = (setId: string) => {
    showDialog({
      title: 'Delete set?',
      message: 'This removes the logged set from this workout.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (editingSetId === setId) {
              handleCancelEdit();
            }

            dispatch(deleteSet({ setId }));
          },
        },
      ],
    });
  };

  const handleSubmitSet = () => {
    if (!canSubmitSet) {
      return;
    }

    if (isBodyweightSet && profileBodyweightKg !== parsedWeight) {
      dispatch(updateProfile({ bodyweightKg: parsedWeight }));
    }

    const submittedWeight = isAdaptiveBodyweightSet
      ? parsedWeight + parsedAddedWeight
      : parsedWeight;
    const submittedBodyweightKg = isBodyweightSet ? parsedWeight : undefined;
    const submittedAddedWeight = isBodyweightSet
      ? isAdaptiveBodyweightSet
        ? parsedAddedWeight
        : 0
      : undefined;
    const bodyweightFields = isBodyweightSet
      ? {
          bodyweightKg: submittedBodyweightKg,
          addedWeight: submittedAddedWeight,
        }
      : {};

    if (editingSet) {
      const roundedWorkAmount = Math.round(parsedWorkAmount);
      const updateAction = updateSet({
        setId: editingSet.id,
        ...(isTimeBasedExercise
          ? { durationSeconds: roundedWorkAmount }
          : { reps: roundedWorkAmount }),
        weight: submittedWeight,
        ...bodyweightFields,
        powerQuality: shouldShowPowerQualityPicker ? powerQuality ?? undefined : undefined,
      });

      dispatch(updateAction);
      const nextWorkoutState = appStore.getState().workout;
      const updatedSet = nextWorkoutState.workoutSets[editingSet.id];
      const nextActiveSession = nextWorkoutState.activeWorkoutSessionId
        ? nextWorkoutState.workoutSessions[nextWorkoutState.activeWorkoutSessionId]
        : null;
      const didSave = Boolean(
        updatedSet &&
          nextActiveSession &&
          !isWorkoutPaused(nextActiveSession) &&
          updatedSet.weight === submittedWeight &&
          updatedSet.bodyweightKg === submittedBodyweightKg &&
          updatedSet.addedWeight === submittedAddedWeight &&
          (isTimeBasedExercise
            ? updatedSet.durationSeconds === roundedWorkAmount
            : updatedSet.reps === roundedWorkAmount)
      );

      if (!didSave) {
        return;
      }

      const feedback = getEditedSetFeedback(
        updatedSet,
        selectedExercise?.name ?? 'Exercise'
      );
      setSetFeedback(feedback);
      triggerSetConfirmationHaptic();
      setEditingSetId(null);
      if (selectedProgramExerciseId) {
        setDraftSetValues(
          selectedProgramExerciseId,
          undefined,
          isBodyweightSet ? parsedWeight : undefined,
          isAdaptiveBodyweightSet ? parsedAddedWeight : undefined
        );
      } else {
        setReps('');
        setWeight('');
        setAddedWeight('0');
      }
      setPowerQuality(null);
      return;
    }

    if (!selectedPlannedExercise) {
      return;
    }

    const currentProgramExerciseId = selectedPlannedExercise.programExercise.id;
    const nextLoggedSetCount = selectedLoggedSetCount + 1;
    const beforeWorkoutState = appStore.getState().workout;
    const currentSessionId = beforeWorkoutState.activeWorkoutSessionId;
    const currentSession = currentSessionId
      ? beforeWorkoutState.workoutSessions[currentSessionId]
      : null;
    const exercise =
      beforeWorkoutState.exercises[selectedPlannedExercise.programExercise.exerciseId];

    if (!currentSession || !exercise) {
      return;
    }

    const addSetAction = addSet({
      exerciseId: selectedPlannedExercise.programExercise.exerciseId,
      programExerciseId: selectedPlannedExercise.isFreestyle
        ? undefined
        : currentProgramExerciseId,
      ...(isTimeBasedExercise
        ? { durationSeconds: Math.round(parsedWorkAmount) }
        : { reps: Math.round(parsedWorkAmount) }),
      weight: submittedWeight,
      ...bodyweightFields,
      powerQuality: shouldShowPowerQualityPicker ? powerQuality ?? undefined : undefined,
    });
    const candidateSet: WorkoutSet = {
      id: addSetAction.payload.setId,
      workoutSessionId: currentSession.id,
      exerciseId: addSetAction.payload.exerciseId,
      programExerciseId: addSetAction.payload.programExerciseId,
      setNumber: nextLoggedSetCount,
      reps: addSetAction.payload.reps,
      durationSeconds: addSetAction.payload.durationSeconds,
      weight: addSetAction.payload.weight,
      bodyweightKg: addSetAction.payload.bodyweightKg,
      addedWeight: addSetAction.payload.addedWeight,
      unit: exercise.defaultUnit,
      powerQuality: addSetAction.payload.powerQuality,
      completedAt: addSetAction.payload.completedAt,
      notes: addSetAction.payload.notes,
    };
    const bestFeedback = getWorkoutSetBestFeedback(beforeWorkoutState, candidateSet);

    dispatch(addSetAction);
    const savedSet = appStore.getState().workout.workoutSets[candidateSet.id];
    if (!savedSet) {
      return;
    }

    const feedback = getSavedSetFeedback(savedSet, exercise.name, bestFeedback);
    setSetFeedback(feedback);
    if (feedback.tone === 'record') {
      triggerRecordHaptic();
    } else {
      triggerSetConfirmationHaptic();
    }

    // Flow shortcut: once an exercise hits its target sets, jump to the next
    // unfinished exercise with its suggested values prefilled. Freestyle exercises
    // have no target (targetSets 0), so they never auto-advance.
    if (
      selectedPlannedExercise.programExercise.targetSets > 0 &&
      nextLoggedSetCount >= selectedPlannedExercise.programExercise.targetSets
    ) {
      const currentIndex = plannedExercises.findIndex(
        (plannedExercise) => plannedExercise.programExercise.id === currentProgramExerciseId
      );
      const candidates = [
        ...plannedExercises.slice(currentIndex + 1),
        ...plannedExercises.slice(0, Math.max(0, currentIndex)),
      ];
      const nextExercise = candidates.find(
        (plannedExercise) =>
          getLoggedSetCountForPlannedExercise(
            plannedExercise.programExercise.id,
            plannedExercise.programExercise.exerciseId
          ) < plannedExercise.programExercise.targetSets
      );

      if (nextExercise) {
        setSelectedProgramExerciseId(nextExercise.programExercise.id);
        setDraftSetValues(
          nextExercise.programExercise.id,
          undefined,
          isBodyweightSet ? parsedWeight : undefined,
          isAdaptiveBodyweightSet ? parsedAddedWeight : undefined
        );
        setPowerQuality(null);
        return;
      }
    }

    setDraftSetValues(
      currentProgramExerciseId,
      nextLoggedSetCount,
      isBodyweightSet ? parsedWeight : undefined,
      isAdaptiveBodyweightSet ? parsedAddedWeight : undefined
    );
    setPowerQuality(null);
  };

  const completeWorkoutAt = (endedAt: string, finishAtPause = false) => {
    const currentActiveSession = activeSessionRef.current;

    if (
      !currentActiveSession ||
      (isWorkoutPaused(currentActiveSession) && !finishAtPause)
    ) {
      return;
    }

    const activeCalories = calculateWorkoutActiveCalories({
      bodyweightKg: profileBodyweightKg,
      endedAt,
      exercises: exercisesById,
      pausePeriods: currentActiveSession.pausePeriods,
      sets: activeSets,
      startedAt: currentActiveSession.startedAt,
    });
    const inferredName = currentActiveSession.workoutDayTemplateId
      ? undefined
      : inferQuickWorkoutName(activeSets, exercisesById);
    const completedName = inferredName ?? currentActiveSession.name;

    setCompletedSummary({
      name: completedName,
      programName: activeProgram?.name ?? 'Program',
      dayName: activeDay?.name,
      totalSets,
      totalVolume,
      durationSeconds: getWorkoutActiveDurationSeconds(currentActiveSession, endedAt),
      activeCalories,
      personalRecords: sessionPersonalRecords,
      muscleGroups: sessionMuscleGroups,
      focus: sessionFocus,
    });
    setSelectedProgramExerciseId(null);
    setEditingSetId(null);
    setReps('');
    setWeight('');
    setAddedWeight('0');
    setPowerQuality(null);
    dispatch(
      finishCurrentWorkout({
        activeCalories: activeCalories ?? undefined,
        endedAt,
        finishAtPause,
        inferredName,
      })
    );
  };

  const completeWorkout = () => completeWorkoutAt(new Date().toISOString());

  const exitWorkout = () => {
    if (activeSessionRef.current && isWorkoutPaused(activeSessionRef.current)) {
      return;
    }

    setSelectedProgramExerciseId(null);
    setEditingSetId(null);
    setCompletedSummary(null);
    setReps('');
    setWeight('');
    setAddedWeight('0');
    setPowerQuality(null);
    dispatch(clearCurrentWorkout());
    router.replace('/' as Href);
  };

  const handleFinishWorkout = () => {
    if (!activeSession) {
      return;
    }

    if (totalSets === 0) {
      showDialog({
        title: 'Exit empty workout?',
        message:
          "No sets have been logged. Exiting will discard this workout and it won't appear in History.",
        buttons: [
          { text: 'Continue Workout', style: 'cancel' },
          { text: 'Exit Workout', style: 'destructive', onPress: exitWorkout },
        ],
      });
      return;
    }

    const unloggedExerciseNames = plannedExercises
      .filter(
        (plannedExercise) =>
          getLoggedSetCountForPlannedExercise(
            plannedExercise.programExercise.id,
            plannedExercise.programExercise.exerciseId
          ) === 0
      )
      .map((plannedExercise) => plannedExercise.exerciseName);

    if (unloggedExerciseNames.length > 0) {
      showDialog({
        title: 'Finish with unlogged exercises?',
        message: `No sets were logged for: ${unloggedExerciseNames.join(
          ', '
        )}. These exercises won't be included in the workout history.`,
        buttons: [
          { text: 'Continue Workout', style: 'cancel' },
          { text: 'Finish Anyway', onPress: completeWorkout },
        ],
      });
      return;
    }

    showDialog({
      title: 'Finish workout?',
      message: 'Are you sure you want to finish this workout?',
      buttons: [
        { text: 'Continue Workout', style: 'cancel' },
        { text: 'Finish Workout', onPress: completeWorkout },
      ],
    });
  };

  const handleExitWorkout = () => {
    showDialog({
      title: 'Exit workout?',
      message:
        "All progress from this workout will be discarded and won't appear in History. Are you sure you want to leave?",
      buttons: [
        { text: 'Continue Workout', style: 'cancel' },
        { text: 'Exit Workout', style: 'destructive', onPress: exitWorkout },
      ],
    });
  };

  if (completedSummary) {
    return (
      <ThemedView className="flex-1">
        <Stack.Screen options={{ title: completedSummary.name }} />
        <BottomSafeAreaView>
          <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            contentContainerClassName="flex-grow justify-center gap-7 px-5 py-8">
            <Animated.View entering={ZoomIn.springify().damping(14)}>
              <View className="items-center gap-5">
                <View
                  className="h-20 w-20 items-center justify-center rounded-full"
                  style={{ backgroundColor: Palette.accentSoft }}>
                  <Icon name="check" size={36} color={Palette.accent} />
                </View>
                <View className="items-center gap-1">
                  <ThemedText type="title">Workout Complete</ThemedText>
                  <ThemedText className="opacity-60">
                    {completedSummary.dayName
                      ? `${completedSummary.programName} · ${completedSummary.dayName}`
                      : completedSummary.name}
                  </ThemedText>
                </View>
              </View>
            </Animated.View>

            {completedSummary.personalRecords.length > 0 ? (
              <Animated.View entering={ZoomIn.springify().damping(14)} className="gap-2">
                <ThemedText type="label" style={{ color: Palette.accent }}>
                  New personal records
                </ThemedText>
                {completedSummary.personalRecords.map((record) => (
                  <View
                    key={`${record.exerciseId}-${record.type}`}
                    style={{ borderCurve: 'continuous', backgroundColor: Palette.accentSoft }}
                    className="flex-row items-center gap-3 rounded-10 p-4">
                    <Icon name="award" size={20} color={Palette.accent} />
                    <View className="flex-1">
                      <ThemedText type="defaultSemiBold">{record.exerciseName}</ThemedText>
                      <ThemedText className="opacity-60">
                        {personalRecordLabels[record.type]}
                      </ThemedText>
                    </View>
                    <ThemedText
                      type="subtitle"
                      style={{ color: Palette.accent, fontVariant: ['tabular-nums'] }}>
                      {formatPersonalRecord(record)}
                    </ThemedText>
                  </View>
                ))}
              </Animated.View>
            ) : null}

            <WorkoutAnalyticsSummary
              metrics={[
                { label: 'Sets', value: completedSummary.totalSets },
                { label: 'Volume', value: completedSummary.totalVolume },
                { label: 'Time', value: formatDuration(completedSummary.durationSeconds) },
                {
                  label: 'Est. calories',
                  value:
                    completedSummary.activeCalories !== null
                      ? `${completedSummary.activeCalories} kcal`
                      : '—',
                },
              ]}
            >
              {completedSummary.activeCalories === null ? (
                <ThemedText className="text-[13px] opacity-60">
                  Add your bodyweight in Profile to estimate calories in future workouts.
                </ThemedText>
              ) : (
                <ThemedText className="text-[13px] opacity-60">
                  Estimated active calories from your logged sets, recovery, and bodyweight.
                </ThemedText>
              )}
            </WorkoutAnalyticsSummary>

            <FocusBreakdown focus={completedSummary.focus} />
            <MuscleGroupBreakdown muscleGroups={completedSummary.muscleGroups} />

            <AppButton
              title="Back Home"
              onPress={() => {
                setCompletedSummary(null);
                router.replace('/' as Href);
              }}
            />
          </ScrollView>
        </BottomSafeAreaView>
      </ThemedView>
    );
  }

  if (!activeSession) {
    return (
      <ThemedView className="flex-1">
        <Stack.Screen options={{ title: 'Workout' }} />
        <BottomSafeAreaView>
          <View className="flex-1 justify-center gap-6 px-5 py-10">
            <View className="gap-2">
              <ThemedText type="title">No Active Workout</ThemedText>
              <ThemedText className="opacity-60">
                Choose a workout from Home before logging sets.
              </ThemedText>
            </View>

            <AppButton title="Back Home" onPress={() => router.replace('/' as Href)} />
          </View>
        </BottomSafeAreaView>
      </ThemedView>
    );
  }

  if (isWorkoutPaused(activeSession)) {
    const pausedAt = activeSession.pausePeriods?.at(-1)?.pausedAt ?? new Date().toISOString();
    const pausedAtLabel = new Date(pausedAt).toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    const pausedCalories = calculateWorkoutActiveCalories({
      bodyweightKg: profileBodyweightKg,
      endedAt: pausedAt,
      exercises: exercisesById,
      pausePeriods: activeSession.pausePeriods,
      sets: activeSets,
      startedAt: activeSession.startedAt,
    });

    return (
      <ThemedView className="flex-1">
        <Stack.Screen options={{ title: activeSession.name }} />
        <BottomSafeAreaView>
          <View className="flex-1 justify-center gap-7 px-5 py-8">
            <View className="items-center gap-5">
              <View
                className="h-20 w-20 items-center justify-center rounded-full"
                style={{ backgroundColor: Palette.accentSoft }}>
                <Icon name="pause" size={36} color={Palette.accent} />
              </View>
              <View className="items-center gap-2">
                <ThemedText type="title">Workout paused</ThemedText>
                <ThemedText className="text-center opacity-60">
                  No set has been logged for 10 minutes. Workout time and calorie estimation are
                  paused.
                </ThemedText>
              </View>
            </View>

            <WorkoutAnalyticsSummary
              metrics={[
                { label: 'Sets', value: totalSets },
                { label: 'Volume', value: totalVolume },
                {
                  label: 'Time',
                  value: formatDuration(getWorkoutActiveDurationSeconds(activeSession, pausedAt)),
                },
                {
                  label: 'Est. calories',
                  value: pausedCalories !== null ? `~${pausedCalories} kcal` : '—',
                },
              ]}
            />

            <View className="gap-3">
              <AppButton
                title="Resume Workout"
                icon="play"
                onPress={() =>
                  dispatch(resumeCurrentWorkout({ resumedAt: new Date().toISOString() }))
                }
              />
              {totalSets > 0 ? (
                <AppButton
                  title={`Finish at ${pausedAtLabel}`}
                  variant="secondary"
                  onPress={() =>
                    showDialog({
                      title: `Finish at ${pausedAtLabel}?`,
                      message:
                        'MinimalFit will save the workout as ending when it was automatically paused. Time after that point will not be included.',
                      buttons: [
                        { text: 'Keep Paused', style: 'cancel' },
                        {
                          text: 'Finish Workout',
                          onPress: () => completeWorkoutAt(pausedAt, true),
                        },
                      ],
                    })
                  }
                />
              ) : null}
            </View>
          </View>
        </BottomSafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView className="flex-1">
      <Stack.Screen options={{ title: activeSession.name }} />
      <BottomSafeAreaView>
        {setFeedback ? (
          <SetFeedbackBanner key={setFeedback.id} feedback={setFeedback} />
        ) : null}
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.select({ ios: 'padding', default: undefined })}>
          <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            contentContainerClassName="gap-7 px-5 pb-12 pt-4"
            keyboardShouldPersistTaps="handled">
          <ThemedText className="opacity-60">
            {activeDay
              ? `${activeProgram?.name ?? 'Program'} · ${activeDay.name}`
              : 'Freestyle workout · add and log any exercise'}
          </ThemedText>

          <LiveWorkoutMetrics
            bodyweightKg={profileBodyweightKg}
            exercises={exercisesById}
            plannedTotalSets={plannedTotalSets}
            session={activeSession}
            sets={activeSets}
            totalSets={totalSets}
            totalVolume={totalVolume}
          />

          <View className="gap-3">
            <View className="flex-row items-center justify-between">
              <ThemedText type="label">Exercises</ThemedText>
              {isFreestyle ? (
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel="Add exercise"
                  hitSlop={8}
                  className="flex-row items-center gap-1"
                  disabled={isEditingSet}
                  onPress={() => setPickerVisible(true)}>
                  <Icon name="plus" size={16} color={Palette.accent} />
                  <ThemedText type="defaultSemiBold" style={{ color: Palette.accent }}>
                    Add
                  </ThemedText>
                </PressableScale>
              ) : null}
            </View>
            {plannedExercises.length === 0 ? (
              <View style={cardStyle} className="rounded-10 bg-surface p-4">
                <ThemedText className="opacity-60">
                  {isFreestyle
                    ? 'Tap Add to choose your first exercise.'
                    : 'No planned exercises yet.'}
                </ThemedText>
              </View>
            ) : (
              plannedExercises.map((plannedExercise) => {
                const isSelected =
                  plannedExercise.programExercise.id ===
                  selectedPlannedExercise?.programExercise.id;
                const loggedCount = getLoggedSetCountForPlannedExercise(
                  plannedExercise.programExercise.id,
                  plannedExercise.programExercise.exerciseId
                );
                const targetCount = plannedExercise.programExercise.targetSets;
                const isComplete = targetCount > 0 && loggedCount >= targetCount;

                return (
                  <PressableScale
                    key={plannedExercise.programExercise.id}
                    accessibilityRole="button"
                    disabled={isEditingSet}
                    style={cardStyle}
                    className={[
                      'rounded-10 p-4',
                      isSelected ? 'bg-accent-soft' : 'bg-surface',
                      isEditingSet ? 'opacity-50' : undefined,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onPress={() => handleSelectExercise(plannedExercise.programExercise.id)}>
                    <View className="flex-row items-center justify-between gap-3">
                      <View className="flex-1 gap-0.5">
                        <ThemedText
                          type="defaultSemiBold"
                          style={isSelected ? { color: Palette.accent } : undefined}>
                          {plannedExercise.exerciseName}
                        </ThemedText>
                        <ThemedText className="text-[13px] leading-5 opacity-60">
                          {plannedExercise.isFreestyle
                            ? loggedCount > 0
                              ? `${loggedCount} ${loggedCount === 1 ? 'set' : 'sets'} logged`
                              : 'No sets yet'
                            : getPlannedExerciseTargetText(plannedExercise.programExercise)}
                        </ThemedText>
                      </View>
                      <View className="flex-row items-center gap-2">
                        <ThemedText
                          type="defaultSemiBold"
                          style={{
                            fontVariant: ['tabular-nums'],
                            color: isComplete ? Palette.accent : Palette.muted,
                          }}>
                          {plannedExercise.isFreestyle ? loggedCount : `${loggedCount}/${targetCount}`}
                        </ThemedText>
                        {isComplete ? (
                          <Icon name="check-circle" size={18} color={Palette.accent} />
                        ) : null}
                        {plannedExercise.isFreestyle && !isEditingSet ? (
                          <IconButton
                            name="trash-2"
                            size={16}
                            accessibilityLabel={`Remove ${plannedExercise.exerciseName}`}
                            onPress={() =>
                              handleRemoveFreestyleExercise(
                                plannedExercise.programExercise.exerciseId,
                                plannedExercise.exerciseName,
                                loggedCount > 0
                              )
                            }
                          />
                        ) : null}
                      </View>
                    </View>
                  </PressableScale>
                );
              })
            )}
          </View>

          {!isFreestyle || selectedPlannedExercise || isEditingSet ? (
            <View style={cardStyle} className="gap-4 rounded-10 bg-surface p-5">
            <View className="flex-row items-start justify-between gap-3">
              <View className="flex-1 gap-1">
                <ThemedText type="label">{logCardLabel}</ThemedText>
                <ThemedText type="subtitle">{logCardTitle}</ThemedText>
                <ThemedText className="text-[13px] leading-5 opacity-60">
                  {logCardCaption}
                </ThemedText>
              </View>
              <View className="flex-row items-center gap-1">
                {!isEditingSet && selectedExercise ? (
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={`View ${selectedExercise.name} history`}
                    hitSlop={8}
                    className="flex-row items-center gap-1.5 px-2 py-2"
                    onPress={() =>
                      router.push({
                        pathname: '/exercise/[exerciseId]',
                        params: { exerciseId: selectedExercise.id },
                      } as Href)
                    }>
                    <Icon name="bar-chart-2" size={15} color={Palette.accent} />
                    <ThemedText
                      type="defaultSemiBold"
                      className="text-[13px]"
                      style={{ color: Palette.accent }}>
                      History
                    </ThemedText>
                  </PressableScale>
                ) : null}
                {isEditingSet ? (
                  <IconButton
                    name="x"
                    accessibilityLabel="Cancel edit"
                    onPress={handleCancelEdit}
                  />
                ) : null}
              </View>
            </View>

            {!isEditingSet && selectedLastExerciseReference ? (
              <View style={cardStyle} className="gap-1 rounded-10 bg-raised p-3">
                <ThemedText className="text-[13px] leading-5 opacity-60">
                  Last ({selectedLastExerciseReference.dateLabel}):{' '}
                  {selectedLastExerciseReference.setsLabel}
                </ThemedText>
                {selectedLastExerciseReference.bestSetLabel ? (
                  <ThemedText className="text-[13px] leading-5 opacity-60">
                    Best set: {selectedLastExerciseReference.bestSetLabel}
                  </ThemedText>
                ) : null}
                {selectedLastExerciseReference.testedOneRepMaxLabel ? (
                  <ThemedText className="text-[13px] leading-5 opacity-60">
                    Tested 1RM: {selectedLastExerciseReference.testedOneRepMaxLabel}
                  </ThemedText>
                ) : null}
                <ThemedText
                  className="text-[13px] leading-5"
                  style={{ color: Palette.accent }}>
                  {selectedLastExerciseReference.suggestion}
                </ThemedText>
              </View>
            ) : null}

            <View className="gap-2">
              <View className="flex-row items-center justify-between">
                <ThemedText type="label">{isTimeBasedExercise ? 'Seconds' : 'Reps'}</ThemedText>
                <ThemedText type="label">{isTimeBasedExercise ? '± 5' : '± 1'}</ThemedText>
              </View>
              <View className="flex-row items-center gap-2">
                <IconButton
                  name="minus"
                  accessibilityLabel={isTimeBasedExercise ? 'Decrease seconds' : 'Decrease reps'}
                  className="bg-raised"
                  color={Palette.cream}
                  onPress={() => handleAdjustReps(isTimeBasedExercise ? -5 : -1)}
                />
                <CenteredNumberInput
                  keyboardType="numeric"
                  value={reps}
                  onChangeText={setReps}
                />
                <IconButton
                  name="plus"
                  accessibilityLabel={isTimeBasedExercise ? 'Increase seconds' : 'Increase reps'}
                  className="bg-raised"
                  color={Palette.cream}
                  onPress={() => handleAdjustReps(isTimeBasedExercise ? 5 : 1)}
                />
              </View>
            </View>

            <View className="gap-2">
              <View className="flex-row items-center justify-between">
                <ThemedText type="label">{weightLabel}</ThemedText>
                <ThemedText type="label">± {weightStep}</ThemedText>
              </View>
              <View className="flex-row items-center gap-2">
                <IconButton
                  name="minus"
                  accessibilityLabel="Decrease weight"
                  className="bg-raised"
                  color={Palette.cream}
                  onPress={() => handleAdjustWeight(-weightStep)}
                />
                <CenteredNumberInput
                  keyboardType="decimal-pad"
                  value={weight}
                  onChangeText={setWeight}
                />
                <IconButton
                  name="plus"
                  accessibilityLabel="Increase weight"
                  className="bg-raised"
                  color={Palette.cream}
                  onPress={() => handleAdjustWeight(weightStep)}
                />
              </View>
            </View>

            {isAdaptiveBodyweightSet ? (
              <View className="gap-2">
                <View className="flex-row items-center justify-between">
                  <ThemedText type="label">Added weight (kg)</ThemedText>
                  <ThemedText type="label">± {weightStep}</ThemedText>
                </View>
                <View className="flex-row items-center gap-2">
                  <IconButton
                    name="minus"
                    accessibilityLabel="Decrease added weight"
                    className="bg-raised"
                    color={Palette.cream}
                    onPress={() => handleAdjustAddedWeight(-weightStep)}
                  />
                  <CenteredNumberInput
                    keyboardType="decimal-pad"
                    value={addedWeight}
                    onChangeText={setAddedWeight}
                  />
                  <IconButton
                    name="plus"
                    accessibilityLabel="Increase added weight"
                    className="bg-raised"
                    color={Palette.cream}
                    onPress={() => handleAdjustAddedWeight(weightStep)}
                  />
                </View>
              </View>
            ) : null}

            {shouldShowPowerQualityPicker ? (
              <View className="gap-2">
                <ThemedText type="label">Power Quality</ThemedText>
                <View className="flex-row flex-wrap gap-2">
                  {powerQualityOptions.map((option) => {
                    const isSelected = powerQuality === option.value;

                    return (
                      <PressableScale
                        key={option.value}
                        accessibilityRole="button"
                        scaleTo={0.92}
                        className={`rounded-full px-4 py-2 ${isSelected ? 'bg-accent' : 'bg-raised'}`}
                        onPress={() => setPowerQuality(option.value)}>
                        <ThemedText
                          type="defaultSemiBold"
                          style={{
                            fontSize: 14,
                            lineHeight: 20,
                            color: isSelected ? Palette.onAccent : Palette.muted,
                          }}>
                          {option.label}
                        </ThemedText>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>
            ) : null}

              <AppButton
                title={isEditingSet ? 'Save Changes' : 'Log Set'}
                icon="check"
                disabled={!canSubmitSet}
                onPress={handleSubmitSet}
              />
            </View>
          ) : null}

          <View className="gap-3">
            <ThemedText type="label">Logged Sets</ThemedText>
            {loggedSetGroups.length === 0 ? (
              <View style={cardStyle} className="rounded-10 bg-surface p-4">
                <ThemedText className="opacity-60">No sets yet.</ThemedText>
              </View>
            ) : (
              loggedSetGroups.map((group) => (
                <Animated.View
                  key={group.exerciseId}
                  entering={FadeInDown.duration(240)}
                  exiting={FadeOut.duration(150)}
                  layout={LinearTransition.duration(200)}>
                  <View style={cardStyle} className="overflow-hidden rounded-10 bg-surface">
                    <View className="flex-row items-center justify-between gap-3 px-4 pb-2 pt-4">
                      <ThemedText type="defaultSemiBold" className="flex-1">
                        {group.exerciseName}
                      </ThemedText>
                      <ThemedText className="text-[13px] opacity-60">
                        {group.sets.length} {group.sets.length === 1 ? 'set' : 'sets'}
                      </ThemedText>
                    </View>

                    <View className="px-4 pb-1">
                      {group.sets.map((set, setIndex) => {
                        const displaySetNumber = setIndex + 1;
                        const qualitySuffix = set.powerQuality
                          ? ` · ${powerQualityLabels[set.powerQuality]}`
                          : '';

                        return (
                          <Animated.View
                            key={set.id}
                            entering={FadeInDown.duration(240)}
                            exiting={FadeOut.duration(150)}
                            layout={LinearTransition.duration(200)}>
                            <View
                              className={[
                                'flex-row items-center gap-1 py-3',
                                setIndex > 0 ? 'border-t border-line' : undefined,
                              ]
                                .filter(Boolean)
                                .join(' ')}>
                              <View className="flex-1 gap-0.5">
                                <ThemedText type="defaultSemiBold">
                                  Set {displaySetNumber}
                                </ThemedText>
                                <ThemedText className="text-[13px] leading-5 opacity-60">
                                  {getSetWorkLabel(set)} × {formatSetWeight(set)}
                                  {qualitySuffix}
                                </ThemedText>
                              </View>
                              <ThemedText
                                type="defaultSemiBold"
                                style={{ fontVariant: ['tabular-nums'], color: Palette.muted }}>
                                {getSetTotalLabel(set)}
                              </ThemedText>
                              <IconButton
                                name="edit-2"
                                size={16}
                                accessibilityLabel={`Edit set ${displaySetNumber} of ${group.exerciseName}`}
                                onPress={() => handleEditSet(set.id)}
                              />
                              <IconButton
                                name="trash-2"
                                size={16}
                                accessibilityLabel={`Delete set ${displaySetNumber} of ${group.exerciseName}`}
                                onPress={() => handleDeleteSet(set.id)}
                              />
                            </View>
                          </Animated.View>
                        );
                      })}
                    </View>
                  </View>
                </Animated.View>
              ))
            )}
          </View>

          <View className="gap-3">
            <AppButton
              title="Finish Workout"
              icon="check-circle"
              disabled={isEditingSet}
              onPress={handleFinishWorkout}
            />
            <AppButton
              title="Exit Workout"
              icon="trash-2"
              variant="ghost"
              onPress={handleExitWorkout}
            />
          </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </BottomSafeAreaView>

      <ExercisePicker
        visible={pickerVisible}
        onSelect={handleAddFreestyleExercise}
        onClose={() => setPickerVisible(false)}
      />
    </ThemedView>
  );
}
