import {
  getSessionDurationSeconds,
  getSessionSets,
  getSetVolume,
} from '@/features/workouts/workout-selector-helpers';
import {
  inferWorkoutCategory,
  WORKOUT_CATEGORIES,
  WORKOUT_CATEGORY_LABELS,
  type WorkoutCategory,
} from '@/features/workouts/workout-name';
import type {
  MuscleGroupBreakdownItem,
  TrainingFocusBreakdown,
  TrainingFocusItem,
  TrainingFocusKind,
} from '@/features/workouts/workout-selectors';
import type { MuscleContribution, MuscleGroup, WorkoutSession, WorkoutState } from '@/types/workout';

export const WORKOUT_ANALYTICS_RANGES = ['7d', '30d', '1y', 'all'] as const;
export type WorkoutAnalyticsRange = (typeof WORKOUT_ANALYTICS_RANGES)[number];

export type WorkoutFrequencyBucket = {
  key: string;
  label: string;
  workouts: number;
  sets: number;
  segments: {
    category: WorkoutCategory;
    label: string;
    sets: number;
  }[];
};

export type WorkoutRangeAnalytics = {
  range: WorkoutAnalyticsRange;
  workouts: number;
  sets: number;
  durationSeconds: number;
  workoutCalories: number;
  workoutsWithCalories: number;
  buckets: WorkoutFrequencyBucket[];
  muscleGroups: MuscleGroupBreakdownItem[];
  focus: TrainingFocusBreakdown;
  startDateKey: string | null;
  endDateKey: string;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const focusLabels: Record<TrainingFocusKind, string> = {
  strength: 'Strength',
  hypertrophy: 'Hypertrophy',
  power: 'Power',
};
const muscleLabels: Record<MuscleGroup, string> = {
  chest: 'Chest',
  lats: 'Lats',
  upper_back: 'Upper Back',
  traps: 'Traps',
  front_delts: 'Front Delts',
  side_delts: 'Side Delts',
  rear_delts: 'Rear Delts',
  rotator_cuff: 'Rotator Cuff',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  adductors: 'Adductors',
  hip_flexors: 'Hip Flexors',
  abs: 'Abs',
  obliques: 'Obliques',
  lower_back: 'Lower Back',
};

const toLocalDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const atStartOfDay = (date: Date) => {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
};

const getRangeStart = (range: WorkoutAnalyticsRange, now: Date) => {
  if (range === 'all') {
    return null;
  }

  const start = atStartOfDay(now);
  start.setDate(start.getDate() - (range === '7d' ? 6 : range === '30d' ? 29 : 364));
  return start;
};

const getContributions = (
  exercise: WorkoutState['exercises'][string] | undefined
): MuscleContribution[] =>
  exercise?.muscleContributions ??
  exercise?.muscleGroups?.map((muscleGroup) => ({
    muscleGroup,
    role: 'primary' as const,
    coefficient: 1,
  })) ??
  [];

type MutableBucket = WorkoutFrequencyBucket & {
  start: number;
  end: number;
  categorySets: Partial<Record<WorkoutCategory, number>>;
};

const dateLabel = (date: Date, options: Intl.DateTimeFormatOptions) =>
  date.toLocaleDateString(undefined, options);

const createDailyBuckets = (start: Date, end: Date): MutableBucket[] => {
  const buckets: MutableBucket[] = [];
  const cursor = new Date(start);

  while (cursor <= end) {
    const bucketStart = atStartOfDay(cursor);
    const bucketEnd = new Date(bucketStart);
    bucketEnd.setHours(23, 59, 59, 999);
    buckets.push({
      key: toLocalDateKey(bucketStart),
      label: dateLabel(bucketStart, { weekday: 'narrow' }),
      workouts: 0,
      sets: 0,
      segments: [],
      start: bucketStart.getTime(),
      end: bucketEnd.getTime(),
      categorySets: {},
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return buckets;
};

const createWeeklyBuckets = (start: Date, end: Date): MutableBucket[] => {
  const buckets: MutableBucket[] = [];
  const cursor = new Date(start);

  while (cursor <= end) {
    const bucketStart = atStartOfDay(cursor);
    const bucketEnd = new Date(bucketStart);
    bucketEnd.setDate(bucketEnd.getDate() + 6);
    bucketEnd.setHours(23, 59, 59, 999);
    if (bucketEnd > end) {
      bucketEnd.setTime(end.getTime());
    }
    buckets.push({
      key: toLocalDateKey(bucketStart),
      label: dateLabel(bucketStart, { day: 'numeric', month: 'short' }),
      workouts: 0,
      sets: 0,
      segments: [],
      start: bucketStart.getTime(),
      end: bucketEnd.getTime(),
      categorySets: {},
    });
    cursor.setDate(cursor.getDate() + 7);
  }

  return buckets;
};

const createCalendarBuckets = (
  start: Date,
  end: Date,
  unit: 'month' | 'year'
): MutableBucket[] => {
  const buckets: MutableBucket[] = [];
  const cursor =
    unit === 'month'
      ? new Date(start.getFullYear(), start.getMonth(), 1)
      : new Date(start.getFullYear(), 0, 1);

  while (cursor <= end) {
    const bucketStart = new Date(cursor);
    const next =
      unit === 'month'
        ? new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
        : new Date(cursor.getFullYear() + 1, 0, 1);
    const bucketEnd = new Date(next.getTime() - 1);
    buckets.push({
      key:
        unit === 'month'
          ? `${cursor.getFullYear()}-${`${cursor.getMonth() + 1}`.padStart(2, '0')}`
          : `${cursor.getFullYear()}`,
      label:
        unit === 'month'
          ? dateLabel(cursor, { month: 'short' })
          : `${cursor.getFullYear()}`,
      workouts: 0,
      sets: 0,
      segments: [],
      start: Math.max(bucketStart.getTime(), start.getTime()),
      end: Math.min(bucketEnd.getTime(), end.getTime()),
      categorySets: {},
    });
    cursor.setTime(next.getTime());
  }

  return buckets;
};

const createBuckets = (
  range: WorkoutAnalyticsRange,
  start: Date | null,
  end: Date,
  sessions: WorkoutSession[]
) => {
  if (range === '7d' && start) {
    return createDailyBuckets(start, end);
  }
  if (range === '30d' && start) {
    return createWeeklyBuckets(start, end);
  }
  if (range === '1y' && start) {
    return createCalendarBuckets(start, end, 'month');
  }
  if (sessions.length === 0) {
    return [];
  }

  const earliest = atStartOfDay(
    new Date(Math.min(...sessions.map((session) => new Date(session.startedAt).getTime())))
  );
  const spanInDays = Math.floor((end.getTime() - earliest.getTime()) / MS_PER_DAY);
  return createCalendarBuckets(earliest, end, spanInDays > 730 ? 'year' : 'month');
};

const getFocus = (
  sets: ReturnType<typeof getSessionSets>,
  exercises: WorkoutState['exercises'],
  programExercises: WorkoutState['programExercises']
): TrainingFocusBreakdown => {
  const counts: Record<TrainingFocusKind, number> = {
    strength: 0,
    hypertrophy: 0,
    power: 0,
  };

  sets.forEach((set) => {
    const goal =
      (set.programExerciseId
        ? programExercises[set.programExerciseId]?.trainingGoal
        : undefined) ?? exercises[set.exerciseId]?.trainingGoal;

    if (goal === 'strength' || goal === 'hypertrophy' || goal === 'power') {
      counts[goal] += 1;
    }
  });

  const classified = counts.strength + counts.hypertrophy + counts.power;
  const items: TrainingFocusItem[] =
    classified > 0
      ? (Object.keys(counts) as TrainingFocusKind[])
          .map((goal) => ({
            goal,
            label: focusLabels[goal],
            sets: counts[goal],
            share: counts[goal] / classified,
          }))
          .filter((item) => item.sets > 0)
          .sort((a, b) => b.sets - a.sets)
      : [];
  const dominant = items[0] ?? null;

  return {
    items,
    dominant,
    verdict: dominant
      ? `${Math.round(dominant.share * 100)}% ${dominant.label.toLowerCase()} focus`
      : '',
  };
};

export function calculateWorkoutRangeAnalytics({
  range,
  sessions,
  workoutSets,
  exercises,
  programExercises,
  now = new Date(),
}: {
  range: WorkoutAnalyticsRange;
  sessions: WorkoutSession[];
  workoutSets: WorkoutState['workoutSets'];
  exercises: WorkoutState['exercises'];
  programExercises: WorkoutState['programExercises'];
  now?: Date;
}): WorkoutRangeAnalytics {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  const start = getRangeStart(range, now);
  const selectedSessions = sessions.filter((session) => {
    const time = new Date(session.startedAt).getTime();
    return (
      session.status === 'completed' &&
      Number.isFinite(time) &&
      time <= end.getTime() &&
      (start === null || time >= start.getTime())
    );
  });
  const sets = selectedSessions.flatMap((session) => getSessionSets(session, workoutSets));
  const buckets = createBuckets(range, start, end, selectedSessions);

  selectedSessions.forEach((session) => {
    const time = new Date(session.startedAt).getTime();
    const bucket = buckets.find((item) => time >= item.start && time <= item.end);
    if (bucket) {
      const sessionSets = getSessionSets(session, workoutSets);
      const category = inferWorkoutCategory(sessionSets, exercises);
      bucket.workouts += 1;
      bucket.sets += sessionSets.length;
      bucket.categorySets[category] = (bucket.categorySets[category] ?? 0) + sessionSets.length;
    }
  });

  const muscleTotals = new Map<MuscleGroup, { sets: number; volume: number }>();
  sets.forEach((set) => {
    getContributions(exercises[set.exerciseId]).forEach(({ muscleGroup, coefficient }) => {
      const current = muscleTotals.get(muscleGroup) ?? { sets: 0, volume: 0 };
      current.sets += coefficient;
      current.volume += getSetVolume(set) * coefficient;
      muscleTotals.set(muscleGroup, current);
    });
  });

  const muscleGroups = [...muscleTotals.entries()]
    .map(([muscleGroup, totals]) => ({
      muscleGroup,
      label: muscleLabels[muscleGroup],
      sets: Number(totals.sets.toFixed(1)),
      volume: Math.round(totals.volume),
    }))
    .sort((a, b) => b.sets - a.sets || b.volume - a.volume);
  const sessionsWithCalories = selectedSessions.filter(
    (session) => session.activeCalories !== undefined
  );

  return {
    range,
    workouts: selectedSessions.length,
    sets: sets.length,
    durationSeconds: selectedSessions.reduce(
      (total, session) => total + getSessionDurationSeconds(session),
      0
    ),
    workoutCalories: sessionsWithCalories.reduce(
      (total, session) => total + (session.activeCalories ?? 0),
      0
    ),
    workoutsWithCalories: sessionsWithCalories.length,
    buckets: buckets.map(({ key, label, workouts, sets: bucketSets, categorySets }) => ({
      key,
      label,
      workouts,
      sets: bucketSets,
      segments: WORKOUT_CATEGORIES.map((category) => ({
        category,
        label: WORKOUT_CATEGORY_LABELS[category],
        sets: categorySets[category] ?? 0,
      })).filter((segment) => segment.sets > 0),
    })),
    muscleGroups,
    focus: getFocus(sets, exercises, programExercises),
    startDateKey: start ? toLocalDateKey(start) : null,
    endDateKey: toLocalDateKey(end),
  };
}

export const isWorkoutAnalyticsRange = (value: unknown): value is WorkoutAnalyticsRange =>
  typeof value === 'string' &&
  WORKOUT_ANALYTICS_RANGES.includes(value as WorkoutAnalyticsRange);

export const filterPointsToWorkoutRange = <T extends { dateKey: string }>(
  points: T[],
  analytics: Pick<WorkoutRangeAnalytics, 'startDateKey' | 'endDateKey'>
) =>
  points.filter(
    (point) =>
      (analytics.startDateKey === null || point.dateKey >= analytics.startDateKey) &&
      point.dateKey <= analytics.endDateKey
  );
