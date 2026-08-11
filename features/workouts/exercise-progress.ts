import {
  formatWorkoutSetsSummary,
  getDateLabel,
  getEstimatedOneRepMaxKg,
  getSetEffectiveLoadKg,
} from '@/features/workouts/workout-selector-helpers';
import type { WorkoutAnalyticsRange } from '@/features/workouts/workout-range-analytics';
import type {
  Exercise,
  WeightUnit,
  WorkoutSet,
  WorkoutState,
} from '@/types/workout';

const KILOGRAMS_PER_POUND = 0.45359237;

export type ExerciseProgressMetricKind =
  | 'estimatedOneRepMax'
  | 'volume'
  | 'maxLoad'
  | 'duration';

export type ExerciseProgressMetric = {
  kind: ExerciseProgressMetricKind;
  title: string;
  suffix: string;
};

export type ExerciseProgressTrendPoint = {
  dateKey: string;
  dateLabel: string;
  isCurrent: boolean;
  sessionId: string;
  value: number;
};

export type ExerciseProgressSessionEntry = {
  dateLabel: string;
  excludedFromAnalytics: boolean;
  isCurrent: boolean;
  primaryMetricValue?: number;
  sessionId: string;
  sessionName: string;
  setCount: number;
  setsLabel: string;
  startedAt: string;
};

export type ExerciseProgressRecords = {
  bestEstimatedOneRepMax?: number;
  bestSet?: WorkoutSet;
  heaviestLoad?: number;
  heaviestSet?: WorkoutSet;
  longestDurationSeconds?: number;
  longestDurationSet?: WorkoutSet;
  mostReps?: number;
  mostRepsSet?: WorkoutSet;
  testedOneRepMax?: number;
  testedOneRepMaxSet?: WorkoutSet;
  totalDurationSeconds: number;
};

export type ExerciseProgressDetail = {
  analyticsDisabled: boolean;
  displayUnit: WeightUnit;
  exercise: Exercise;
  hasHiddenHistory: boolean;
  lastTrainedAt?: string;
  metric: ExerciseProgressMetric | null;
  records: ExerciseProgressRecords;
  sessions: ExerciseProgressSessionEntry[];
  totalSets: number;
  totalWorkouts: number;
  trend: ExerciseProgressTrendPoint[];
};

const toLocalDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const getDisplayUnitSuffix = (unit: WeightUnit) =>
  unit === 'bodyweight' ? 'kg' : unit;

const convertKilogramsToDisplayUnit = (kilograms: number, unit: WeightUnit) =>
  unit === 'lb' ? kilograms / KILOGRAMS_PER_POUND : kilograms;

const roundMetric = (value: number) => Math.round(value * 10) / 10;

export const getExerciseProgressMetric = (
  exercise: Exercise
): ExerciseProgressMetric | null => {
  if ((exercise.trainingGoal ?? 'strength') === 'untracked') {
    return null;
  }

  if ((exercise.trackingMode ?? 'reps') === 'time') {
    return { kind: 'duration', title: 'Longest set', suffix: 's' };
  }

  const suffix = getDisplayUnitSuffix(exercise.defaultUnit);

  if (exercise.trainingGoal === 'hypertrophy') {
    return { kind: 'volume', title: 'Workout volume', suffix };
  }

  if (exercise.trainingGoal === 'power') {
    return { kind: 'maxLoad', title: 'Maximum load', suffix };
  }

  return { kind: 'estimatedOneRepMax', title: 'Estimated 1-rep max', suffix };
};

const getEstimatedOneRepMaxInDisplayUnit = (set: WorkoutSet, unit: WeightUnit) =>
  convertKilogramsToDisplayUnit(getEstimatedOneRepMaxKg(set), unit);

const getEffectiveLoadInDisplayUnit = (set: WorkoutSet, unit: WeightUnit) =>
  convertKilogramsToDisplayUnit(getSetEffectiveLoadKg(set), unit);

const getSetVolumeInDisplayUnit = (set: WorkoutSet, unit: WeightUnit) =>
  convertKilogramsToDisplayUnit(
    getSetEffectiveLoadKg(set) * Math.max(0, set.reps ?? 0),
    unit
  );

const getPrimaryMetricValue = (
  sets: WorkoutSet[],
  metric: ExerciseProgressMetric,
  displayUnit: WeightUnit
) => {
  if (metric.kind === 'duration') {
    return Math.max(...sets.map((set) => Math.max(0, set.durationSeconds ?? 0)));
  }

  if (metric.kind === 'volume') {
    return sets.reduce(
      (total, set) => total + getSetVolumeInDisplayUnit(set, displayUnit),
      0
    );
  }

  if (metric.kind === 'maxLoad') {
    return Math.max(
      ...sets.map((set) => getEffectiveLoadInDisplayUnit(set, displayUnit))
    );
  }

  return Math.max(
    ...sets.map((set) => getEstimatedOneRepMaxInDisplayUnit(set, displayUnit))
  );
};

const isMoreRecentSet = (candidate: WorkoutSet, current: WorkoutSet) =>
  new Date(candidate.completedAt).getTime() > new Date(current.completedAt).getTime();

const getExerciseRecords = (
  state: WorkoutState,
  exerciseId: string,
  analyticsSets: WorkoutSet[],
  displayUnit: WeightUnit,
  analyticsDisabled: boolean
): ExerciseProgressRecords => {
  let heaviestSet: WorkoutSet | undefined;
  let mostRepsSet: WorkoutSet | undefined;
  let longestDurationSet: WorkoutSet | undefined;

  analyticsSets.forEach((set) => {
    const load = getSetEffectiveLoadKg(set);
    const heaviestLoad = heaviestSet ? getSetEffectiveLoadKg(heaviestSet) : 0;
    if (
      load > 0 &&
      (!heaviestSet || load > heaviestLoad || (load === heaviestLoad && isMoreRecentSet(set, heaviestSet)))
    ) {
      heaviestSet = set;
    }

    const reps = Math.max(0, set.reps ?? 0);
    const mostReps = Math.max(0, mostRepsSet?.reps ?? 0);
    if (
      reps > 0 &&
      (!mostRepsSet || reps > mostReps || (reps === mostReps && isMoreRecentSet(set, mostRepsSet)))
    ) {
      mostRepsSet = set;
    }

    const duration = Math.max(0, set.durationSeconds ?? 0);
    const longestDuration = Math.max(0, longestDurationSet?.durationSeconds ?? 0);
    if (
      duration > 0 &&
      (!longestDurationSet ||
        duration > longestDuration ||
        (duration === longestDuration && isMoreRecentSet(set, longestDurationSet)))
    ) {
      longestDurationSet = set;
    }
  });

  const totalDurationSeconds = analyticsSets.reduce(
    (total, set) => total + Math.max(0, set.durationSeconds ?? 0),
    0
  );

  if (analyticsDisabled) {
    return { totalDurationSeconds };
  }

  const cached = state.exerciseBestSets?.[exerciseId];
  const bestSet = cached ? state.workoutSets[cached.bestSetId] : undefined;
  const cachedTestedSet = cached?.testedOneRepMaxSetId
    ? state.workoutSets[cached.testedOneRepMaxSetId]
    : undefined;
  const testedOneRepMaxSet =
    cachedTestedSet && cachedTestedSet.id !== bestSet?.id
      ? cachedTestedSet
      : undefined;

  return {
    totalDurationSeconds,
    ...(bestSet
      ? {
          bestSet,
          bestEstimatedOneRepMax: roundMetric(
            getEstimatedOneRepMaxInDisplayUnit(bestSet, displayUnit)
          ),
        }
      : {}),
    ...(testedOneRepMaxSet
      ? {
          testedOneRepMaxSet,
          testedOneRepMax: roundMetric(
            getEffectiveLoadInDisplayUnit(testedOneRepMaxSet, displayUnit)
          ),
        }
      : {}),
    ...(heaviestSet
      ? {
          heaviestSet,
          heaviestLoad: roundMetric(
            getEffectiveLoadInDisplayUnit(heaviestSet, displayUnit)
          ),
        }
      : {}),
    ...(mostRepsSet
      ? { mostRepsSet, mostReps: Math.max(0, mostRepsSet.reps ?? 0) }
      : {}),
    ...(longestDurationSet
      ? {
          longestDurationSet,
          longestDurationSeconds: Math.max(
            0,
            longestDurationSet.durationSeconds ?? 0
          ),
        }
      : {}),
  };
};

export const buildExerciseProgress = (
  state: WorkoutState,
  exerciseId: string
): ExerciseProgressDetail | null => {
  const exercise = state.exercises[exerciseId];

  if (!exercise) {
    return null;
  }

  const displayUnit = exercise.defaultUnit;
  const trackingMode = exercise.trackingMode ?? 'reps';
  const analyticsDisabled = (exercise.trainingGoal ?? 'strength') === 'untracked';
  const metric = getExerciseProgressMetric(exercise);
  const history: ExerciseProgressSessionEntry[] = [];
  const trend: ExerciseProgressTrendPoint[] = [];
  const allRecordSets: WorkoutSet[] = [];
  let hasHiddenHistory = false;
  let totalWorkouts = 0;
  let totalSets = 0;
  let lastTrainedAt: string | undefined;
  let lastTrainedTime = Number.NEGATIVE_INFINITY;

  Object.values(state.workoutSessions).forEach((session) => {
    if (session.status !== 'active' && session.status !== 'completed') {
      return;
    }

    const matchingSets = session.setIds
      .map((setId) => state.workoutSets[setId])
      .filter((set): set is WorkoutSet => set?.exerciseId === exerciseId);

    if (matchingSets.length === 0) {
      return;
    }

    const analyticsSets = matchingSets.filter((set) => !set.excludedFromAnalytics);
    const trackingModeSets = analyticsSets.filter((set) =>
      trackingMode === 'time'
        ? set.durationSeconds !== undefined
        : set.reps !== undefined
    );
    const isCurrent =
      session.status === 'active' && state.activeWorkoutSessionId === session.id;
    const startedAtTime = new Date(session.startedAt).getTime();
    const startedAtDate = new Date(session.startedAt);

    if (session.status === 'completed' && session.hiddenFromHistory) {
      hasHiddenHistory = true;
    }

    if (isCurrent || !session.hiddenFromHistory) {
      history.push({
        sessionId: session.id,
        sessionName: session.name,
        startedAt: session.startedAt,
        dateLabel: getDateLabel(startedAtDate),
        isCurrent,
        excludedFromAnalytics:
          matchingSets.length > 0 && analyticsSets.length === 0,
        setCount: matchingSets.length,
        setsLabel: formatWorkoutSetsSummary(matchingSets),
        ...(metric && trackingModeSets.length > 0
          ? {
              primaryMetricValue: roundMetric(
                getPrimaryMetricValue(trackingModeSets, metric, displayUnit)
              ),
            }
          : {}),
      });
    }

    if (analyticsSets.length === 0) {
      return;
    }

    totalWorkouts += 1;
    totalSets += analyticsSets.length;
    allRecordSets.push(...trackingModeSets);

    if (Number.isFinite(startedAtTime) && startedAtTime > lastTrainedTime) {
      lastTrainedTime = startedAtTime;
      lastTrainedAt = session.startedAt;
    }

    if (metric && trackingModeSets.length > 0 && Number.isFinite(startedAtTime)) {
      trend.push({
        sessionId: session.id,
        dateKey: toLocalDateKey(startedAtDate),
        dateLabel: isCurrent ? 'Now' : getDateLabel(startedAtDate),
        isCurrent,
        value: roundMetric(
          getPrimaryMetricValue(trackingModeSets, metric, displayUnit)
        ),
      });
    }
  });

  history.sort((a, b) => {
    const currentDifference = Number(b.isCurrent) - Number(a.isCurrent);
    return currentDifference !== 0
      ? currentDifference
      : new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime();
  });
  trend.sort(
    (a, b) =>
      new Date(state.workoutSessions[a.sessionId]?.startedAt ?? 0).getTime() -
      new Date(state.workoutSessions[b.sessionId]?.startedAt ?? 0).getTime()
  );

  return {
    exercise,
    displayUnit,
    analyticsDisabled,
    hasHiddenHistory,
    metric,
    totalWorkouts,
    totalSets,
    lastTrainedAt,
    records: getExerciseRecords(
      state,
      exerciseId,
      allRecordSets,
      displayUnit,
      analyticsDisabled
    ),
    trend,
    sessions: history,
  };
};

export const filterExerciseProgressTrend = (
  points: ExerciseProgressTrendPoint[],
  range: WorkoutAnalyticsRange,
  now = new Date()
) => {
  if (range === 'all') {
    return points;
  }

  const end = new Date(now);
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - (range === '7d' ? 6 : range === '30d' ? 29 : 364));
  const startKey = toLocalDateKey(start);
  const endKey = toLocalDateKey(end);

  return points.filter(
    (point) => point.dateKey >= startKey && point.dateKey <= endKey
  );
};
