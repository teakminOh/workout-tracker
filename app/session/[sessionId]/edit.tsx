import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { usePreventRemove } from '@react-navigation/native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { useAppDialog } from '@/components/ui/app-dialog';
import { AppTextInput } from '@/components/ui/app-text-input';
import { BottomSafeAreaView } from '@/components/ui/bottom-safe-area-view';
import { Icon } from '@/components/ui/icon';
import { PressableScale } from '@/components/ui/pressable-scale';
import { ExercisePicker } from '@/components/workout/exercise-picker';
import { Palette } from '@/constants/theme';
import { calculateWorkoutActiveCalories } from '@/features/workouts/workout-calories';
import { selectSessionDetailById } from '@/features/workouts/workout-selectors';
import { replaceCompletedWorkout } from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import type { CompletedWorkoutSetInput, PowerQuality } from '@/types/workout';
import { parseWorkoutNumberInput } from '@/utils/workout-formatters';

const qualityOptions: PowerQuality[] = ['fast', 'good', 'slow', 'failed'];
const toLocalInput = (value: Date) => {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

type DraftSet = CompletedWorkoutSetInput & { draftId: string; work: string; load: string; added: string };

export default function EditCompletedWorkoutScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const showDialog = useAppDialog();
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = Array.isArray(params.sessionId) ? params.sessionId[0] : params.sessionId;
  const session = useAppSelector((state) => sessionId ? selectSessionDetailById(state, sessionId) : null);
  const exercises = useAppSelector((state) => state.workout.exercises);
  const bodyweightKg = useAppSelector((state) => state.workout.profile?.bodyweightKg);
  const [name, setName] = useState(session?.name ?? '');
  const [notes, setNotes] = useState(session?.notes ?? '');
  const [startedAt, setStartedAt] = useState(() => new Date(session?.startedAt ?? Date.now()));
  const [endedAt, setEndedAt] = useState(() => new Date(session?.endedAt ?? Date.now()));
  const [picker, setPicker] = useState<'start' | 'end' | null>(null);
  const [pickerMode, setPickerMode] = useState<'date' | 'time'>('date');
  const [pickerTarget, setPickerTarget] = useState<{ kind: 'add' } | { kind: 'replace'; exerciseId: string } | null>(null);
  const [sets, setSets] = useState<DraftSet[]>(() =>
    (session?.sets ?? []).map((set) => ({
      ...set,
      draftId: set.id,
      work: `${set.durationSeconds ?? set.reps ?? ''}`,
      load: `${set.weight}`,
      added: `${set.addedWeight ?? 0}`,
    }))
  );
  const [allowExit, setAllowExit] = useState(false);
  const initialSignature = useRef(JSON.stringify({
    name: session?.name ?? '', notes: session?.notes ?? '',
    startedAt: session?.startedAt, endedAt: session?.endedAt,
    sets: sets.map(({ draftId: _draftId, ...set }) => set),
  }));
  const currentSignature = JSON.stringify({
    name, notes, startedAt: startedAt.toISOString(), endedAt: endedAt.toISOString(),
    sets: sets.map(({ draftId: _draftId, ...set }) => set),
  });
  const isDirty = currentSignature !== initialSignature.current;

  usePreventRemove(isDirty && !allowExit, () => {
    showDialog({
      title: 'Discard unsaved changes?',
      message: 'Your workout will stay exactly as it was before editing.',
      buttons: [
        { text: 'Keep Editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => {
          setAllowExit(true);
          setTimeout(() => router.back(), 0);
        } },
      ],
    });
  });

  const groups = useMemo(() => {
    const ids: string[] = [];
    sets.forEach((set) => { if (!ids.includes(set.exerciseId)) ids.push(set.exerciseId); });
    return ids.map((exerciseId) => ({ exerciseId, sets: sets.filter((set) => set.exerciseId === exerciseId) }));
  }, [sets]);

  if (!session) {
    return <ThemedView className="flex-1 items-center justify-center px-5"><ThemedText>Workout not found.</ThemedText></ThemedView>;
  }

  const updateSet = (draftId: string, patch: Partial<DraftSet>) =>
    setSets((current) => current.map((set) => set.draftId === draftId ? { ...set, ...patch } : set));

  const chooseDate = (target: 'start' | 'end', mode: 'date' | 'time') => {
    setPicker(target);
    setPickerMode(mode);
  };
  const handleDateChange = (_event: DateTimePickerEvent, value?: Date) => {
    if (value && picker) {
      const current = picker === 'start' ? startedAt : endedAt;
      const next = new Date(current);
      if (pickerMode === 'date') next.setFullYear(value.getFullYear(), value.getMonth(), value.getDate());
      else next.setHours(value.getHours(), value.getMinutes(), 0, 0);
      if (picker === 'start') setStartedAt(next); else setEndedAt(next);
    }
    if (Platform.OS === 'android') setPicker(null);
  };

  const handleExerciseSelected = (exerciseId: string) => {
    if (pickerTarget?.kind === 'replace') {
      const exercise = exercises[exerciseId];
      const isTime = exercise?.trackingMode === 'time';
      setSets((current) => current.map((set) => set.exerciseId === pickerTarget.exerciseId
        ? {
            ...set,
            exerciseId,
            programExerciseId: undefined,
            unit: exercise?.defaultUnit ?? 'kg',
            ...(isTime
              ? { durationSeconds: Number(set.work) || 30, reps: undefined }
              : { reps: Number(set.work) || 1, durationSeconds: undefined }),
          }
        : set));
    } else {
      const exercise = exercises[exerciseId];
      const isTime = exercise?.trackingMode === 'time';
      setSets((current) => [...current, {
        draftId: `draft-${Date.now()}`,
        exerciseId,
        completedAt: endedAt.toISOString(),
        unit: exercise?.defaultUnit ?? 'kg',
        weight: 0,
        ...(isTime ? { durationSeconds: 30 } : { reps: 1 }),
        work: isTime ? '30' : '1',
        load: '0',
        added: '0',
      }]);
    }
    setPickerTarget(null);
  };

  const handleSave = () => {
    const start = startedAt.getTime();
    const end = endedAt.getTime();
    const originalStart = new Date(session.startedAt).getTime();
    const originalEnd = new Date(session.endedAt).getTime();
    if (!name.trim() || !Number.isFinite(start) || !Number.isFinite(end) || end <= start || end > Date.now() || sets.length === 0) {
      showDialog({ title: 'Check workout details', message: 'Enter a name, at least one valid set, and an end time after the start that is not in the future.', buttons: [{ text: 'OK', style: 'cancel' }] });
      return;
    }
    const normalized = sets.map((set, index) => {
      const work = parseWorkoutNumberInput(set.work);
      const weight = parseWorkoutNumberInput(set.load);
      const addedWeight = parseWorkoutNumberInput(set.added);
      const oldTime = new Date(set.completedAt).getTime();
      const ratio = originalEnd > originalStart && Number.isFinite(oldTime)
        ? Math.min(1, Math.max(0, (oldTime - originalStart) / (originalEnd - originalStart)))
        : (index + 1) / (sets.length + 1);
      return {
        ...set,
        weight,
        addedWeight: set.unit === 'bodyweight' && addedWeight > 0 ? addedWeight : undefined,
        completedAt: new Date(start + ratio * (end - start)).toISOString(),
        ...(set.durationSeconds !== undefined
          ? { durationSeconds: work, reps: undefined }
          : { reps: work, durationSeconds: undefined }),
      };
    });
    if (normalized.some((set) => !Number.isFinite(set.weight) || set.weight < 0 || (!set.reps && !set.durationSeconds))) {
      showDialog({ title: 'Check set values', message: 'Every set needs a positive rep or duration value and a non-negative load.', buttons: [{ text: 'OK', style: 'cancel' }] });
      return;
    }
    const transformTime = (value: string) => {
      const time = new Date(value).getTime();
      const ratio = originalEnd > originalStart && Number.isFinite(time)
        ? Math.min(1, Math.max(0, (time - originalStart) / (originalEnd - originalStart)))
        : 0;
      return new Date(start + ratio * (end - start)).toISOString();
    };
    const pausePeriods = session.pausePeriods?.map((period) => ({
      pausedAt: transformTime(period.pausedAt),
      resumedAt: period.resumedAt ? transformTime(period.resumedAt) : undefined,
    }));
    const activeCalories = calculateWorkoutActiveCalories({ bodyweightKg, startedAt, endedAt, exercises, pausePeriods, sets: normalized });
    dispatch(replaceCompletedWorkout({ sessionId: session.id, name, notes, startedAt: startedAt.toISOString(), endedAt: endedAt.toISOString(), activeCalories: activeCalories ?? undefined, pausePeriods, sets: normalized }));
    setAllowExit(true);
    setTimeout(() => router.back(), 0);
  };

  return (
    <ThemedView className="flex-1">
      <Stack.Screen options={{ title: 'Edit Workout', headerBackVisible: false }} />
      <BottomSafeAreaView>
        <ScrollView className="flex-1" contentContainerClassName="gap-6 px-5 py-8" keyboardShouldPersistTaps="handled">
          <View className="gap-2"><ThemedText type="label">Workout name</ThemedText><AppTextInput value={name} onChangeText={setName} /></View>
          <View className="gap-2"><ThemedText type="label">Workout notes</ThemedText><AppTextInput multiline className="min-h-24 py-3" textAlignVertical="top" value={notes} onChangeText={setNotes} placeholder="How did it feel?" /></View>
          <View className="gap-3 rounded-10 bg-surface p-5">
            {(['start', 'end'] as const).map((target) => {
              const value = target === 'start' ? startedAt : endedAt;
              return <View key={target} className="gap-2"><ThemedText type="label">{target === 'start' ? 'Started' : 'Ended'}</ThemedText>
                {Platform.OS === 'web' ? <AppTextInput value={toLocalInput(value)} onChangeText={(text) => { const next = new Date(text); if (Number.isFinite(next.getTime())) { if (target === 'start') setStartedAt(next); else setEndedAt(next); } }} /> :
                  <View className="flex-row gap-2"><AppButton title={value.toLocaleDateString()} variant="secondary" onPress={() => chooseDate(target, 'date')} /><AppButton title={value.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} variant="secondary" onPress={() => chooseDate(target, 'time')} /></View>}
              </View>;
            })}
            {picker && Platform.OS !== 'web' ? <DateTimePicker value={picker === 'start' ? startedAt : endedAt} mode={pickerMode} maximumDate={new Date()} onChange={handleDateChange} /> : null}
          </View>

          <View className="gap-3"><View className="flex-row items-center justify-between"><ThemedText type="label">Exercises and sets</ThemedText><PressableScale onPress={() => setPickerTarget({ kind: 'add' })}><Icon name="plus" size={20} color={Palette.accent} /></PressableScale></View>
            {groups.map((group) => <View key={group.exerciseId} className="gap-3 rounded-10 bg-surface p-5">
              <View className="flex-row items-center justify-between gap-2"><ThemedText type="subtitle" className="flex-1">{exercises[group.exerciseId]?.name ?? 'Exercise'}</ThemedText>
                <PressableScale onPress={() => setPickerTarget({ kind: 'replace', exerciseId: group.exerciseId })}><Icon name="repeat" size={18} color={Palette.muted} /></PressableScale>
                <PressableScale onPress={() => setSets((current) => current.filter((set) => set.exerciseId !== group.exerciseId))}><Icon name="trash-2" size={18} color={Palette.danger} /></PressableScale></View>
              {group.sets.map((set, index) => <View key={set.draftId} className="gap-2 rounded-10 bg-raised p-3">
                <View className="flex-row items-center justify-between"><ThemedText type="defaultSemiBold">Set {index + 1}</ThemedText><PressableScale onPress={() => setSets((current) => current.filter((item) => item.draftId !== set.draftId))}><Icon name="x" size={17} color={Palette.danger} /></PressableScale></View>
                <View className="flex-row gap-2"><AppTextInput className="flex-1" keyboardType="decimal-pad" value={set.work} onChangeText={(work) => updateSet(set.draftId, { work })} placeholder={set.durationSeconds !== undefined ? 'Seconds' : 'Reps'} /><AppTextInput className="flex-1" keyboardType="decimal-pad" value={set.load} onChangeText={(load) => updateSet(set.draftId, { load })} placeholder="Weight" /></View>
                {set.unit === 'bodyweight' ? <AppTextInput keyboardType="decimal-pad" value={set.added} onChangeText={(added) => updateSet(set.draftId, { added })} placeholder="Added weight" /> : null}
                <View className="flex-row flex-wrap gap-2">{qualityOptions.map((quality) => <PressableScale key={quality} className={`rounded-full px-3 py-2 ${set.powerQuality === quality ? 'bg-accent' : 'bg-surface'}`} onPress={() => updateSet(set.draftId, { powerQuality: set.powerQuality === quality ? undefined : quality })}><ThemedText className="capitalize text-[12px]">{quality}</ThemedText></PressableScale>)}</View>
                <AppTextInput value={set.notes ?? ''} onChangeText={(setNotes) => updateSet(set.draftId, { notes: setNotes })} placeholder="Set notes" />
              </View>)}
              <AppButton title="Add Set" variant="ghost" onPress={() => { const last = group.sets.at(-1)!; setSets((current) => [...current, { ...last, id: undefined, draftId: `draft-${Date.now()}`, completedAt: endedAt.toISOString() }]); }} />
            </View>)}
          </View>
          <View className="gap-3"><AppButton title="Save Changes" onPress={handleSave} /><AppButton title="Discard Changes" variant="ghost" onPress={() => router.back()} /></View>
        </ScrollView>
      </BottomSafeAreaView>
      <ExercisePicker visible={pickerTarget !== null} onSelect={handleExerciseSelected} onClose={() => setPickerTarget(null)} />
    </ThemedView>
  );
}
