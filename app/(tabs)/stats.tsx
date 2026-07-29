import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { LineChart } from 'react-native-gifted-charts';

import { StepTrendCard } from '@/components/steps/step-trend-card';
import { ActiveCaloriesTrendCard } from '@/components/activity/active-calories-trend-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { useAppDialog } from '@/components/ui/app-dialog';
import { AppTextInput } from '@/components/ui/app-text-input';
import { BottomSafeAreaView } from '@/components/ui/bottom-safe-area-view';
import { Icon } from '@/components/ui/icon';
import { PressableScale } from '@/components/ui/pressable-scale';
import { AchievementBadge } from '@/components/workout/achievement-badge';
import { WorkoutAnalyticsSummary } from '@/components/workout/analytics-summary';
import { FocusBreakdown } from '@/components/workout/focus-breakdown';
import { MuscleGroupBreakdown } from '@/components/workout/muscle-group-breakdown';
import { WorkoutFrequencyChart } from '@/components/workout/workout-frequency-chart';
import { Palette } from '@/constants/theme';
import {
  selectAchievements,
  selectAllCompletedSessions,
  selectExerciseTrend,
  selectExercisesWithHistory,
  selectPersonalRecords,
  selectStrengthProfile,
  selectWorkoutActivity,
  type ExercisePersonalRecords,
  type ExerciseHistoryOption,
  type ExerciseTrendPoint,
  type PersonalRecordKind,
} from '@/features/workouts/workout-selectors';
import {
  calculateWorkoutRangeAnalytics,
  filterPointsToWorkoutRange,
  isWorkoutAnalyticsRange,
  WORKOUT_ANALYTICS_RANGES,
  type WorkoutAnalyticsRange,
  type WorkoutRangeAnalytics,
} from '@/features/workouts/workout-range-analytics';
import {
  getDateForLocalDay,
  useCurrentLocalDay,
} from '@/features/workouts/use-current-local-day';
import { markAchievementsEarned, resetAnalytics } from '@/features/workouts/workout-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import type { TrainingGoal, WeightUnit } from '@/types/workout';
import { formatDuration } from '@/utils/workout-formatters';

const cardStyle = { borderCurve: 'continuous' } as const;
const EMPTY_TREND: ExerciseTrendPoint[] = [];
const backdropStyle = { backgroundColor: 'rgba(0, 0, 0, 0.6)' } as const;

const recordKindLabels: Record<PersonalRecordKind, string> = {
  weight: 'Heaviest',
  e1RM: 'Best e1RM',
  volume: 'Best set',
  reps: 'Most reps',
};

const formatRecordValue = (kind: PersonalRecordKind, value: number, unit: WeightUnit) =>
  kind === 'volume' || kind === 'reps' || unit === 'bodyweight' ? `${value}` : `${value}${unit}`;

/** Which trend metric a category plots. */
const trendByCategory: Record<
  TrainingGoal,
  { title: string; select: (point: ExerciseTrendPoint) => number } | null
> = {
  strength: { title: 'Estimated 1-rep max', select: (point) => point.e1RM },
  hypertrophy: { title: 'Volume', select: (point) => point.volume },
  power: { title: 'Max weight', select: (point) => point.maxWeight },
  untracked: null,
};

const rangeLabels: Record<WorkoutAnalyticsRange, string> = {
  '7d': '7D',
  '30d': '30D',
  '1y': '1Y',
  all: 'All',
};

function TrendExercisePicker({
  options,
  selectedExerciseId,
  visible,
  onClose,
  onSelect,
}: {
  options: ExerciseHistoryOption[];
  selectedExerciseId: string | null;
  visible: boolean;
  onClose: () => void;
  onSelect: (exerciseId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return normalizedQuery
      ? options.filter((option) => option.exerciseName.toLowerCase().includes(normalizedQuery))
      : options;
  }, [options, query]);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  return (
    <Modal
      transparent
      statusBarTranslucent
      visible={visible}
      animationType="fade"
      onRequestClose={handleClose}>
      <Pressable className="flex-1 justify-end" style={backdropStyle} onPress={handleClose}>
        <Pressable
          style={cardStyle}
          className="h-[80%] rounded-t-10 bg-surface"
          onPress={(event) => event.stopPropagation()}>
          <BottomSafeAreaView>
            <View className="flex-1 gap-4 p-5">
              <View className="flex-row items-center justify-between gap-3">
                <ThemedText type="subtitle">Choose exercise</ThemedText>
                <PressableScale accessibilityLabel="Close" hitSlop={8} onPress={handleClose}>
                  <Icon name="x" size={20} color={Palette.muted} />
                </PressableScale>
              </View>

              <AppTextInput
                placeholder="Search exercises…"
                value={query}
                onChangeText={setQuery}
              />

              <ScrollView
                className="flex-1"
                contentContainerClassName="gap-2 pb-2"
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}>
                {filteredOptions.map((option) => {
                  const isSelected = option.exerciseId === selectedExerciseId;

                  return (
                    <PressableScale
                      key={option.exerciseId}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      style={cardStyle}
                      className={`flex-row items-center justify-between gap-3 rounded-10 p-4 ${
                        isSelected ? 'bg-accent-soft' : 'bg-raised'
                      }`}
                      onPress={() => {
                        setQuery('');
                        onSelect(option.exerciseId);
                      }}>
                      <View className="flex-1 gap-1">
                        <ThemedText
                          type="defaultSemiBold"
                          style={isSelected ? { color: Palette.accent } : undefined}>
                          {option.exerciseName}
                        </ThemedText>
                        <ThemedText className="text-[13px] opacity-60">
                          {option.sessionCount}{' '}
                          {option.sessionCount === 1 ? 'workout' : 'workouts'}
                        </ThemedText>
                      </View>
                      {isSelected ? <Icon name="check" color={Palette.accent} /> : null}
                    </PressableScale>
                  );
                })}

                {filteredOptions.length === 0 ? (
                  <ThemedText className="py-4 text-center opacity-60">
                    No exercises match “{query}”.
                  </ThemedText>
                ) : null}
              </ScrollView>
            </View>
          </BottomSafeAreaView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function chunkPairs<T>(items: T[]): T[][] {
  const pairs: T[][] = [];
  for (let i = 0; i < items.length; i += 2) {
    pairs.push(items.slice(i, i + 2));
  }
  return pairs;
}

function RecordCard({ record }: { record: ExercisePersonalRecords }) {
  return (
    <View style={cardStyle} className="gap-3 rounded-10 bg-surface p-5">
      <View className="flex-row items-center gap-2">
        <Icon name="award" size={18} color={Palette.accent} />
        <ThemedText type="subtitle">{record.exerciseName}</ThemedText>
      </View>
      <View className="gap-2">
        {record.records.map((entry) => (
          <View key={entry.kind} className="flex-row items-baseline justify-between gap-3">
            <ThemedText type="label">{recordKindLabels[entry.kind]}</ThemedText>
            <View className="flex-row items-baseline gap-2">
              <ThemedText type="defaultSemiBold" style={{ fontVariant: ['tabular-nums'] }}>
                {formatRecordValue(entry.kind, entry.value, record.unit)}
              </ThemedText>
              <ThemedText className="opacity-50">{entry.dateLabel}</ThemedText>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function WorkoutRangeOverview({
  analytics,
  onSelectRange,
}: {
  analytics: WorkoutRangeAnalytics;
  onSelectRange: (range: WorkoutAnalyticsRange) => void;
}) {
  const caloriesValue =
    analytics.workoutsWithCalories === 0
      ? '—'
      : `${analytics.workoutCalories.toLocaleString()}${
          analytics.workoutsWithCalories < analytics.workouts ? '+' : ''
        }`;

  return (
    <View className="gap-4">
      <View className="gap-3">
        <ThemedText type="label">Workout overview</ThemedText>
        <View className="flex-row rounded-10 bg-surface p-1">
          {WORKOUT_ANALYTICS_RANGES.map((range) => {
            const isSelected = analytics.range === range;
            return (
              <PressableScale
                key={range}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                className={`flex-1 items-center rounded-lg px-3 py-2 ${
                  isSelected ? 'bg-accent-soft' : ''
                }`}
                onPress={() => onSelectRange(range)}>
                <ThemedText
                  type="defaultSemiBold"
                  style={{ color: isSelected ? Palette.accent : Palette.muted }}>
                  {rangeLabels[range]}
                </ThemedText>
              </PressableScale>
            );
          })}
        </View>
      </View>

      <WorkoutAnalyticsSummary
        metrics={[
          { label: 'Workouts', value: analytics.workouts },
          { label: 'Sets', value: analytics.sets },
          { label: 'Time', value: formatDuration(analytics.durationSeconds) },
          { label: 'Workout kcal', value: caloriesValue },
        ]}>
        {analytics.workouts > 0 && analytics.workoutsWithCalories === 0 ? (
          <ThemedText className="text-[13px] opacity-60">
            Calorie estimates are unavailable for workouts completed before the estimator was
            introduced.
          </ThemedText>
        ) : analytics.workoutsWithCalories < analytics.workouts ? (
          <ThemedText className="text-[13px] opacity-60">
            {analytics.workoutsWithCalories} of {analytics.workouts} workouts include calorie
            estimates. The displayed total is a known minimum.
          </ThemedText>
        ) : null}
      </WorkoutAnalyticsSummary>

      <View style={cardStyle} className="gap-4 rounded-10 bg-surface p-5">
        <View className="flex-row items-center justify-between gap-3">
          <ThemedText type="label">Workout frequency</ThemedText>
          <ThemedText className="text-[12px] opacity-50">
            {rangeLabels[analytics.range]}
          </ThemedText>
        </View>
        <WorkoutFrequencyChart buckets={analytics.buckets} />
      </View>

      <MuscleGroupBreakdown muscleGroups={analytics.muscleGroups} />
      <FocusBreakdown focus={analytics.focus} />
    </View>
  );
}

function TrendChart({
  title,
  points,
  selector,
  width,
  suffix,
}: {
  title: string;
  points: ExerciseTrendPoint[];
  selector: (point: ExerciseTrendPoint) => number;
  width: number;
  suffix?: string;
}) {
  const data = points.map((point) => ({ value: selector(point), label: point.dateLabel }));
  const labelEvery = Math.ceil(points.length / 4);
  const thinnedData = data.map((item, index) => ({
    ...item,
    label: index % labelEvery === 0 ? item.label : '',
  }));

  const yAxisLabelWidth = 44;

  return (
    <View className="gap-3 overflow-hidden">
      <ThemedText type="label">{title}</ThemedText>
      <LineChart
        data={thinnedData}
        width={width - yAxisLabelWidth}
        yAxisLabelWidth={yAxisLabelWidth}
        adjustToWidth
        initialSpacing={10}
        endSpacing={10}
        thickness={2}
        curved
        color={Palette.accent}
        dataPointsColor={Palette.accent}
        textColor={Palette.muted}
        hideRules={false}
        rulesColor={Palette.line}
        rulesType="solid"
        yAxisColor={Palette.line}
        xAxisColor={Palette.line}
        yAxisTextStyle={{ color: Palette.muted, fontSize: 10 }}
        xAxisLabelTextStyle={{ color: Palette.muted, fontSize: 9 }}
        yAxisLabelSuffix={suffix}
        noOfSections={3}
      />
    </View>
  );
}

export default function StatsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ range?: string | string[] }>();
  const dispatch = useAppDispatch();
  const showDialog = useAppDialog();
  const activity = useAppSelector(selectWorkoutActivity);
  const currentLocalDay = useCurrentLocalDay();
  const completedSessions = useAppSelector(selectAllCompletedSessions);
  const workoutSets = useAppSelector((state) => state.workout.workoutSets);
  const exercises = useAppSelector((state) => state.workout.exercises);
  const programExercises = useAppSelector((state) => state.workout.programExercises);
  const records = useAppSelector(selectPersonalRecords);
  const exerciseOptions = useAppSelector(selectExercisesWithHistory);
  const strength = useAppSelector(selectStrengthProfile);
  const achievements = useAppSelector(selectAchievements);
  const earnedAchievementIds = useAppSelector((state) => state.workout.earnedAchievementIds);
  const { width } = useWindowDimensions();

  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [isTrendPickerVisible, setIsTrendPickerVisible] = useState(false);
  const rangeParam = Array.isArray(params.range) ? params.range[0] : params.range;
  const selectedRange: WorkoutAnalyticsRange = isWorkoutAnalyticsRange(rangeParam)
    ? rangeParam
    : '7d';
  const rangeAnalytics = useMemo(
    () =>
      calculateWorkoutRangeAnalytics({
        range: selectedRange,
        sessions: completedSessions,
        workoutSets,
        exercises,
        programExercises,
        now: getDateForLocalDay(currentLocalDay),
      }),
    [
      completedSessions,
      currentLocalDay,
      exercises,
      programExercises,
      selectedRange,
      workoutSets,
    ]
  );

  useEffect(() => {
    if (!selectedExerciseId && exerciseOptions.length > 0) {
      setSelectedExerciseId(exerciseOptions[0].exerciseId);
    }
  }, [exerciseOptions, selectedExerciseId]);

  // Persist newly-earned badges so they stick even if the underlying data is
  // later deleted (sticky achievements).
  useEffect(() => {
    const persisted = new Set(earnedAchievementIds ?? []);
    const newlyEarned = achievements
      .filter((achievement) => achievement.isEarned && !persisted.has(achievement.id))
      .map((achievement) => achievement.id);

    if (newlyEarned.length > 0) {
      dispatch(markAchievementsEarned(newlyEarned));
    }
  }, [achievements, earnedAchievementIds, dispatch]);

  const handleResetAnalytics = () => {
    showDialog({
      title: 'Reset analytics?',
      message:
        'This permanently clears all logged workouts, the stats derived from them, and your earned badges. Your programs, exercises, and profile are kept. Workouts already shared to Health Connect remain there and can be managed separately. This can’t be undone.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => dispatch(resetAnalytics()),
        },
      ],
    });
  };

  const allTrend = useAppSelector((state) =>
    selectedExerciseId ? selectExerciseTrend(state, selectedExerciseId) : EMPTY_TREND
  );
  const trend = useMemo(
    () => filterPointsToWorkoutRange(allTrend, rangeAnalytics),
    [allTrend, rangeAnalytics]
  );

  const selectedOption = exerciseOptions.find(
    (option) => option.exerciseId === selectedExerciseId
  );
  const trendConfig = selectedOption ? trendByCategory[selectedOption.category] : null;

  const chartWidth = width - 80; // page px-5 (20*2) + card p-5 (20*2)

  if (activity.totalWorkouts === 0) {
    return (
      <ThemedView className="flex-1">
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-7 px-5 py-8"
          showsVerticalScrollIndicator={false}>
          <WorkoutRangeOverview
            analytics={rangeAnalytics}
            onSelectRange={(range) => router.setParams({ range })}
          />
          <View className="gap-3">
            <ThemedText type="label">Activity · Last 7 days</ThemedText>
            <StepTrendCard />
            <ActiveCaloriesTrendCard />
          </View>
          <View style={cardStyle} className="gap-4 rounded-10 bg-surface p-5">
            <View className="gap-3">
              <ThemedText type="title">No workout stats yet</ThemedText>
              <ThemedText className="opacity-60">
                Finish a workout and your streak, records, and strength trends will show up here.
              </ThemedText>
            </View>
            <AppButton title="Back Home" onPress={() => router.replace('/' as Href)} />
          </View>
        </ScrollView>
      </ThemedView>
    );
  }

  return (
    <ThemedView className="flex-1">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-7 px-5 py-8"
        showsVerticalScrollIndicator={false}>
        <WorkoutRangeOverview
          analytics={rangeAnalytics}
          onSelectRange={(range) => router.setParams({ range })}
        />

        <View className="gap-3">
          <ThemedText type="label">Activity · Last 7 days</ThemedText>
          <StepTrendCard />
          <ActiveCaloriesTrendCard />
        </View>

        {/* Trends */}
        {exerciseOptions.length > 0 ? (
          <View className="gap-3">
            <ThemedText type="label">Exercise trends · {rangeLabels[selectedRange]}</ThemedText>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Choose trend exercise. Currently ${selectedOption?.exerciseName ?? 'none selected'}`}
              style={cardStyle}
              className="flex-row items-center justify-between gap-3 rounded-10 bg-raised p-4"
              onPress={() => setIsTrendPickerVisible(true)}>
              <View className="flex-1 gap-1">
                <ThemedText type="defaultSemiBold">
                  {selectedOption?.exerciseName ?? 'Choose exercise'}
                </ThemedText>
                {selectedOption ? (
                  <ThemedText className="text-[13px] opacity-60">
                    {selectedOption.sessionCount}{' '}
                    {selectedOption.sessionCount === 1 ? 'workout' : 'workouts'} all time
                  </ThemedText>
                ) : null}
              </View>
              <Icon name="chevron-down" size={20} color={Palette.muted} />
            </PressableScale>

            <View style={cardStyle} className="gap-6 rounded-10 bg-surface p-5">
              {trend.length >= 2 && trendConfig ? (
                <TrendChart
                  title={trendConfig.title}
                  points={trend}
                  selector={trendConfig.select}
                  width={chartWidth}
                />
              ) : (
                <ThemedText className="opacity-60">
                  Fewer than two workouts with this exercise are available in the selected range.
                  Choose a longer range to see its trend.
                </ThemedText>
              )}
            </View>

            <TrendExercisePicker
              options={exerciseOptions}
              selectedExerciseId={selectedExerciseId}
              visible={isTrendPickerVisible}
              onClose={() => setIsTrendPickerVisible(false)}
              onSelect={(exerciseId) => {
                setSelectedExerciseId(exerciseId);
                setIsTrendPickerVisible(false);
              }}
            />
          </View>
        ) : null}

        <ThemedText type="label">Lifetime</ThemedText>

        {/* Streak hero */}
        <View style={cardStyle} className="items-center gap-3 rounded-10 bg-surface p-5">
          <Icon name="zap" size={28} color={Palette.accent} />
          <Animated.View entering={ZoomIn.springify().damping(14)} className="items-center">
            <ThemedText type="title" style={{ fontSize: 56, lineHeight: 60, color: Palette.accent }}>
              {activity.currentStreak}
            </ThemedText>
          </Animated.View>
          <ThemedText type="label">day streak</ThemedText>
        </View>

        <WorkoutAnalyticsSummary
          metrics={[
            { label: 'Current', value: activity.currentStreak },
            { label: 'Longest', value: activity.longestStreak },
            { label: 'Workouts', value: activity.totalWorkouts },
          ]}
        />

        {/* Strength level */}
        <View className="gap-3">
          <View className="flex-row items-center justify-between gap-3">
            <ThemedText type="label">Strength level</ThemedText>
            {strength.title ? (
              <ThemedText type="defaultSemiBold" style={{ color: Palette.accent }}>
                {strength.title}
              </ThemedText>
            ) : null}
          </View>
          {!strength.isComplete ? (
            <View style={cardStyle} className="gap-3 rounded-10 bg-surface p-5">
              <ThemedText className="opacity-60">
                Add your bodyweight and sex to see how your main lifts rank against
                population strength standards.
              </ThemedText>
              <AppButton
                title="Set Up Profile"
                icon="user"
                onPress={() => router.push('/profile' as Href)}
              />
            </View>
          ) : strength.levels.length === 0 ? (
            <View style={cardStyle} className="rounded-10 bg-surface p-5">
              <ThemedText className="opacity-60">
                Log a main barbell lift (bench, squat, deadlift, overhead press, or row)
                to see your level.
              </ThemedText>
            </View>
          ) : (
            strength.levels.map((level) => (
              <View
                key={level.exerciseId}
                style={cardStyle}
                className="flex-row items-center justify-between gap-3 rounded-10 bg-surface p-5">
                <View className="flex-1 gap-1">
                  <ThemedText type="defaultSemiBold">{level.exerciseName}</ThemedText>
                  <ThemedText className="opacity-60">{level.percentileLabel}</ThemedText>
                </View>
                <View className="items-end gap-1">
                  <ThemedText type="subtitle" style={{ color: Palette.accent }}>
                    {level.bandLabel}
                  </ThemedText>
                  <ThemedText
                    className="opacity-60"
                    style={{ fontVariant: ['tabular-nums'] }}>
                    e1RM {level.e1RM}
                    {level.unit === 'bodyweight' ? '' : level.unit}
                  </ThemedText>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Records */}
        {records.length > 0 ? (
          <View className="gap-3">
            <ThemedText type="label">Records</ThemedText>
            {records.map((record) => (
              <RecordCard key={record.exerciseId} record={record} />
            ))}
          </View>
        ) : null}

        {/* Achievements */}
        <View className="gap-3">
          <ThemedText type="label">Achievements</ThemedText>
          <View className="gap-2">
            {chunkPairs(achievements).map((pair, index) => (
              <View key={index} className="flex-row gap-2">
                {pair.map((achievement) => (
                  <AchievementBadge key={achievement.id} achievement={achievement} />
                ))}
                {pair.length === 1 ? <View className="flex-1" /> : null}
              </View>
            ))}
          </View>
        </View>

        {/* Danger zone */}
        <View className="gap-2 pt-2">
          <AppButton title="Reset Analytics" variant="danger" onPress={handleResetAnalytics} />
          <ThemedText className="text-center text-[12px] leading-4 opacity-50">
            Clears logged workouts in this app. Health Connect records remain separate.
          </ThemedText>
        </View>
      </ScrollView>
    </ThemedView>
  );
}
