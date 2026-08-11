import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { BottomSafeAreaView } from '@/components/ui/bottom-safe-area-view';
import { Icon } from '@/components/ui/icon';
import { PressableScale } from '@/components/ui/pressable-scale';
import { WorkoutAnalyticsSummary } from '@/components/workout/analytics-summary';
import { ExerciseTrendChart } from '@/components/workout/exercise-trend-chart';
import { categoryLabels, muscleLabels } from '@/components/workout/exercise-picker';
import { Palette } from '@/constants/theme';
import {
  filterExerciseProgressTrend,
  type ExerciseProgressMetric,
} from '@/features/workouts/exercise-progress';
import {
  formatSetWeight,
  formatWorkoutSet,
  getDateLabel,
} from '@/features/workouts/workout-selector-helpers';
import { selectExerciseProgressById } from '@/features/workouts/workout-selectors';
import {
  WORKOUT_ANALYTICS_RANGES,
  type WorkoutAnalyticsRange,
} from '@/features/workouts/workout-range-analytics';
import {
  getDateForLocalDay,
  useCurrentLocalDay,
} from '@/features/workouts/use-current-local-day';
import { useAppSelector } from '@/store/hooks';
import type { WeightUnit } from '@/types/workout';
import { formatDuration } from '@/utils/workout-formatters';

const cardStyle = { borderCurve: 'continuous' } as const;

const rangeLabels: Record<WorkoutAnalyticsRange, string> = {
  '7d': '7D',
  '30d': '30D',
  '1y': '1Y',
  all: 'All',
};

const formatNumber = (value: number) =>
  Number.isInteger(value) ? `${value}` : value.toFixed(1).replace(/\.0$/, '');

const formatLoad = (value: number, unit: WeightUnit, total = false) =>
  unit === 'bodyweight'
    ? `${formatNumber(value)}kg${total ? ' total' : ''}`
    : `${formatNumber(value)}${unit}`;

const formatPrimaryMetric = (
  value: number,
  metric: ExerciseProgressMetric,
  unit: WeightUnit
) => {
  if (metric.kind === 'duration') {
    return `${formatDuration(Math.round(value))} longest`;
  }

  if (metric.kind === 'volume') {
    return `${formatLoad(value, unit)} volume`;
  }

  if (metric.kind === 'maxLoad') {
    return `${formatLoad(value, unit, unit === 'bodyweight')} max`;
  }

  return `e1RM ${formatLoad(value, unit, unit === 'bodyweight')}`;
};

function RecordRow({
  detail,
  label,
  value,
}: {
  detail?: string;
  label: string;
  value: string;
}) {
  return (
    <View className="flex-row items-start justify-between gap-4">
      <ThemedText type="label" className="pt-0.5">
        {label}
      </ThemedText>
      <View className="max-w-[68%] items-end gap-0.5">
        <ThemedText
          type="defaultSemiBold"
          className="text-right"
          style={{ fontVariant: ['tabular-nums'] }}>
          {value}
        </ThemedText>
        {detail ? (
          <ThemedText className="text-right text-[12px] leading-4 opacity-50">
            {detail}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
}

export default function ExerciseProgressScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ exerciseId?: string | string[] }>();
  const exerciseId = Array.isArray(params.exerciseId)
    ? params.exerciseId[0]
    : params.exerciseId;
  const detail = useAppSelector((state) =>
    exerciseId ? selectExerciseProgressById(state, exerciseId) : null
  );
  const currentLocalDay = useCurrentLocalDay();
  const { width } = useWindowDimensions();
  const [selectedRange, setSelectedRange] =
    useState<WorkoutAnalyticsRange>('all');
  const trend = useMemo(
    () =>
      detail
        ? filterExerciseProgressTrend(
            detail.trend,
            selectedRange,
            getDateForLocalDay(currentLocalDay)
          )
        : [],
    [currentLocalDay, detail, selectedRange]
  );

  if (!detail) {
    return (
      <ThemedView className="flex-1">
        <Stack.Screen options={{ title: 'Exercise History' }} />
        <BottomSafeAreaView>
          <View className="flex-1 justify-center gap-6 px-5 py-10">
            <View className="gap-2">
              <ThemedText type="title">Exercise not found</ThemedText>
              <ThemedText className="opacity-60">
                It may have been removed from your library.
              </ThemedText>
            </View>
            <AppButton
              title="Back to Exercises"
              onPress={() => router.replace('/exercises' as Href)}
            />
          </View>
        </BottomSafeAreaView>
      </ThemedView>
    );
  }

  const { exercise, records } = detail;
  const trackingMode = exercise.trackingMode ?? 'reps';
  const trainingGoal = exercise.trainingGoal ?? 'strength';
  const metadata = [
    exercise.muscleGroups && exercise.muscleGroups.length > 0
      ? exercise.muscleGroups.map((group) => muscleLabels[group]).join(', ')
      : null,
    categoryLabels[trainingGoal],
    trackingMode === 'time'
      ? 'Timed'
      : exercise.defaultUnit === 'bodyweight'
        ? 'Bodyweight'
        : exercise.defaultUnit,
  ].filter(Boolean);
  const recordRows: { detail?: string; label: string; value: string }[] = [];

  if (!detail.analyticsDisabled && trackingMode === 'time') {
    if (records.longestDurationSeconds !== undefined) {
      recordRows.push({
        label: 'Longest set',
        value: formatDuration(records.longestDurationSeconds),
      });
    }
  } else if (!detail.analyticsDisabled) {
    if (records.bestSet && records.bestEstimatedOneRepMax !== undefined) {
      recordRows.push({
        label: 'Best set',
        value: formatWorkoutSet(records.bestSet),
        detail: `${records.bestSet.reps === 1 ? 'Tested' : 'Estimated'} 1RM ${formatLoad(
          records.bestEstimatedOneRepMax,
          detail.displayUnit,
          detail.displayUnit === 'bodyweight'
        )}`,
      });
    }

    if (records.testedOneRepMaxSet && records.testedOneRepMax !== undefined) {
      recordRows.push({
        label: 'Tested 1RM',
        value: formatLoad(
          records.testedOneRepMax,
          detail.displayUnit,
          detail.displayUnit === 'bodyweight'
        ),
        detail: formatWorkoutSet(records.testedOneRepMaxSet),
      });
    }

    if (records.heaviestSet && records.heaviestLoad !== undefined) {
      recordRows.push({
        label: 'Heaviest',
        value: formatLoad(
          records.heaviestLoad,
          detail.displayUnit,
          detail.displayUnit === 'bodyweight'
        ),
        detail: formatWorkoutSet(records.heaviestSet),
      });
    }

    if (records.mostRepsSet && records.mostReps !== undefined) {
      recordRows.push({
        label: 'Most reps',
        value: `${records.mostReps} reps`,
        detail: `At ${formatSetWeight(records.mostRepsSet)}`,
      });
    }
  }

  const chartWidth = width - 80;
  const hasEnoughLifetimePoints = detail.trend.length >= 2;

  return (
    <ThemedView className="flex-1">
      <Stack.Screen options={{ title: exercise.name }} />
      <BottomSafeAreaView>
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-7 px-5 py-8"
          showsVerticalScrollIndicator={false}>
          <View className="gap-2">
            <ThemedText type="title">{exercise.name}</ThemedText>
            <ThemedText className="leading-5 opacity-60">
              {metadata.join(' · ')}
            </ThemedText>
          </View>

          <WorkoutAnalyticsSummary
            metrics={[
              { label: 'Workouts', value: detail.totalWorkouts },
              { label: 'Sets', value: detail.totalSets },
              {
                label: 'Last trained',
                value: detail.lastTrainedAt
                  ? getDateLabel(new Date(detail.lastTrainedAt))
                  : '—',
              },
              ...(trackingMode === 'time'
                ? [
                    {
                      label: 'Logged time',
                      value: formatDuration(records.totalDurationSeconds),
                    },
                  ]
                : []),
            ]}
          />

          <View className="gap-3">
            <ThemedText type="label">Records</ThemedText>
            <View style={cardStyle} className="gap-4 rounded-10 bg-surface p-5">
              {detail.analyticsDisabled ? (
                <ThemedText className="opacity-60">
                  Analytics are disabled for this exercise. Its workout history is still
                  available below.
                </ThemedText>
              ) : recordRows.length > 0 ? (
                recordRows.map((record) => (
                  <RecordRow
                    key={record.label}
                    detail={record.detail}
                    label={record.label}
                    value={record.value}
                  />
                ))
              ) : (
                <ThemedText className="opacity-60">
                  Log a set to establish your first record.
                </ThemedText>
              )}
            </View>
          </View>

          {detail.metric ? (
            <View className="gap-3">
              <ThemedText type="label">Progress</ThemedText>
              <View className="flex-row rounded-10 bg-surface p-1">
                {WORKOUT_ANALYTICS_RANGES.map((range) => {
                  const isSelected = selectedRange === range;

                  return (
                    <PressableScale
                      key={range}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      className={`flex-1 items-center rounded-lg px-3 py-2 ${
                        isSelected ? 'bg-accent-soft' : ''
                      }`}
                      onPress={() => setSelectedRange(range)}>
                      <ThemedText
                        type="defaultSemiBold"
                        style={{ color: isSelected ? Palette.accent : Palette.muted }}>
                        {rangeLabels[range]}
                      </ThemedText>
                    </PressableScale>
                  );
                })}
              </View>

              <View style={cardStyle} className="gap-5 rounded-10 bg-surface p-5">
                {trend.length >= 2 ? (
                  <ExerciseTrendChart
                    title={detail.metric.title}
                    points={trend.map((point) => ({
                      dateLabel: point.dateLabel,
                      value: point.value,
                    }))}
                    suffix={detail.metric.suffix}
                    width={chartWidth}
                  />
                ) : (
                  <ThemedText className="opacity-60">
                    {hasEnoughLifetimePoints
                      ? 'Choose a longer range to see this exercise’s trend.'
                      : detail.trend.length === 1
                        ? 'Log this exercise in one more workout to see its trend.'
                        : 'Log this exercise to start its progress chart.'}
                  </ThemedText>
                )}
              </View>
            </View>
          ) : null}

          <View className="gap-3">
            <ThemedText type="label">Workout history</ThemedText>
            {detail.sessions.length > 0 ? (
              detail.sessions.map((entry) => {
                const content = (
                  <>
                    <View className="flex-row items-start justify-between gap-3">
                      <View className="flex-1 gap-1">
                        <ThemedText type="defaultSemiBold">
                          {entry.sessionName}
                        </ThemedText>
                        <ThemedText className="text-[13px] opacity-60">
                          {entry.isCurrent ? 'Current workout' : entry.dateLabel} ·{' '}
                          {entry.setCount} {entry.setCount === 1 ? 'set' : 'sets'}
                        </ThemedText>
                      </View>
                      {entry.isCurrent ? (
                        <ThemedText
                          type="label"
                          style={{ color: Palette.accent }}>
                          LIVE
                        </ThemedText>
                      ) : (
                        <Icon name="chevron-right" size={18} color={Palette.muted} />
                      )}
                    </View>
                    <ThemedText className="text-[13px] leading-5 opacity-60">
                      {entry.setsLabel}
                    </ThemedText>
                    {entry.excludedFromAnalytics ? (
                      <ThemedText className="text-[13px]" style={{ color: Palette.danger }}>
                        Excluded from analytics
                      </ThemedText>
                    ) : entry.primaryMetricValue !== undefined && detail.metric ? (
                      <ThemedText
                        className="text-[13px]"
                        style={{ color: Palette.accent }}>
                        {formatPrimaryMetric(
                          entry.primaryMetricValue,
                          detail.metric,
                          detail.displayUnit
                        )}
                      </ThemedText>
                    ) : null}
                  </>
                );

                return entry.isCurrent ? (
                  <View
                    key={entry.sessionId}
                    style={cardStyle}
                    className="gap-2 rounded-10 bg-accent-soft p-5">
                    {content}
                  </View>
                ) : (
                  <PressableScale
                    key={entry.sessionId}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${entry.sessionName} workout`}
                    style={cardStyle}
                    className="gap-2 rounded-10 bg-surface p-5"
                    onPress={() =>
                      router.push({
                        pathname: '/session/[sessionId]',
                        params: { sessionId: entry.sessionId },
                      } as Href)
                    }>
                    {content}
                  </PressableScale>
                );
              })
            ) : (
              <View style={cardStyle} className="rounded-10 bg-surface p-5">
                <ThemedText className="opacity-60">
                  {detail.hasHiddenHistory
                    ? 'No workout entries are visible because this exercise’s workouts are hidden from History. Hidden workouts remain saved, and eligible sets still count toward records and progress.'
                    : 'No sets have been logged for this exercise yet.'}
                </ThemedText>
              </View>
            )}
          </View>
        </ScrollView>
      </BottomSafeAreaView>
    </ThemedView>
  );
}
