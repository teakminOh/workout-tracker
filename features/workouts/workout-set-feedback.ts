import type { WorkoutSetBestFeedback } from '@/features/workouts/workout-best-set';
import type { WorkoutSet } from '@/types/workout';

export type SetFeedbackTone = 'confirmation' | 'record';

export type SetFeedbackMessage = {
  id: string;
  title: string;
  detail: string;
  tone: SetFeedbackTone;
};

const formatMetric = (value: number) =>
  Number(value.toFixed(1)).toLocaleString(undefined, { maximumFractionDigits: 1 });

const fromKilograms = (valueKg: number, unit: WorkoutSet['unit']) =>
  unit === 'lb' ? valueKg / 0.45359237 : valueKg;

const getDisplayUnit = (unit: WorkoutSet['unit']) => (unit === 'lb' ? 'lb' : 'kg');

const formatKilogramMetric = (valueKg: number, unit: WorkoutSet['unit']) =>
  `${formatMetric(fromKilograms(valueKg, unit))} ${getDisplayUnit(unit)}`;

const getSetSummary = (set: WorkoutSet) => {
  if (set.durationSeconds !== undefined) {
    return `${set.durationSeconds}s`;
  }

  const load =
    set.unit === 'bodyweight'
      ? (set.addedWeight ?? 0) > 0
        ? `BW + ${formatMetric(set.addedWeight ?? 0)} kg`
        : 'BW'
      : `${formatMetric(set.weight)} ${set.unit}`;

  return `${set.reps ?? 0} reps × ${load}`;
};

export const getSavedSetFeedback = (
  set: WorkoutSet,
  exerciseName: string,
  bestFeedback: WorkoutSetBestFeedback
): SetFeedbackMessage => {
  const base = { id: set.id };

  if (bestFeedback.kind === 'tested_1rm_pb') {
    const improvement =
      bestFeedback.testedOneRepMaxKg - bestFeedback.previousTestedOneRepMaxKg;
    const e1rmDetail = bestFeedback.improvedEstimatedOneRepMax
      ? ` · e1RM ${formatKilogramMetric(bestFeedback.estimatedOneRepMaxKg, set.unit)}`
      : '';

    return {
      ...base,
      title: 'New tested 1RM',
      detail: `${exerciseName} · ${formatKilogramMetric(
        bestFeedback.testedOneRepMaxKg,
        set.unit
      )} · +${formatKilogramMetric(improvement, set.unit)}${e1rmDetail}`,
      tone: 'record',
    };
  }

  if (bestFeedback.kind === 'e1rm_pb') {
    const improvement =
      bestFeedback.estimatedOneRepMaxKg - bestFeedback.previousEstimatedOneRepMaxKg;
    const testedDetail = bestFeedback.recordedFirstTestedOneRepMax
      ? ' · tested 1RM recorded'
      : '';

    return {
      ...base,
      title: 'New e1RM PB',
      detail: `${exerciseName} · ${formatKilogramMetric(
        bestFeedback.estimatedOneRepMaxKg,
        set.unit
      )} · +${formatKilogramMetric(improvement, set.unit)}${testedDetail}`,
      tone: 'record',
    };
  }

  if (bestFeedback.kind === 'baseline') {
    return {
      ...base,
      title: 'Baseline set saved',
      detail: `${exerciseName} · e1RM ${formatKilogramMetric(
        bestFeedback.estimatedOneRepMaxKg,
        set.unit
      )}`,
      tone: 'confirmation',
    };
  }

  if (bestFeedback.kind === 'tested_1rm_baseline') {
    return {
      ...base,
      title: 'Tested 1RM recorded',
      detail: `${exerciseName} · ${formatKilogramMetric(
        bestFeedback.testedOneRepMaxKg,
        set.unit
      )}`,
      tone: 'confirmation',
    };
  }

  return {
    ...base,
    title: `Set ${set.setNumber} logged`,
    detail: `${exerciseName} · ${getSetSummary(set)}`,
    tone: 'confirmation',
  };
};

export const getEditedSetFeedback = (
  set: WorkoutSet,
  exerciseName: string
): SetFeedbackMessage => ({
  id: `${set.id}:edited:${Date.now()}`,
  title: 'Changes saved',
  detail: `${exerciseName} · ${getSetSummary(set)}`,
  tone: 'confirmation',
});
