import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { ActiveCaloriesTrendCard } from '@/components/activity/active-calories-trend-card';
import { ThemedText } from '@/components/themed-text';
import { AppButton } from '@/components/ui/app-button';
import { DataCard } from '@/components/ui/data-card';
import { Palette } from '@/constants/theme';
import { StepTrendCard } from '@/components/steps/step-trend-card';
import {
  calculateActivityRangeSummary,
  type ActivityRangeMetric,
} from '@/features/activity/activity-range-summary';
import { useStepTracker, type StepHistoryResult } from '@/features/steps/step-tracker-provider';
import { PREVIEW_BODYWEIGHT_KG } from '@/features/steps/expo-go-activity-preview';
import { selectAllCompletedSessions } from '@/features/workouts/workout-selectors';
import type { WorkoutAnalyticsRange } from '@/features/workouts/workout-range-analytics';
import { useAppSelector } from '@/store/hooks';

const cardStyle = { borderCurve: 'continuous' } as const;
const rangeLabels: Record<WorkoutAnalyticsRange, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '1y': 'Last year',
  all: 'Since tracking started',
};
const dateFormatter = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function formatDate(dateKey: string) {
  return dateFormatter.format(new Date(`${dateKey}T12:00:00`));
}

function MetricCard({
  label,
  metric,
  unit,
}: {
  label: string;
  metric: ActivityRangeMetric | null;
  unit: 'steps' | 'kcal';
}) {
  return (
    <DataCard tone={unit === 'steps' ? 'steps' : 'calories'} animated className="gap-4">
      <ThemedText type="label">{label}</ThemedText>
      {metric ? (
        <>
          <View>
            <ThemedText type="hero" style={{ color: unit === 'steps' ? Palette.steps : Palette.calories }}>
              {metric.average.toLocaleString()}
            </ThemedText>
            <ThemedText className="text-[13px] opacity-60">average {unit} / day</ThemedText>
          </View>
          <View className="flex-row justify-between gap-4">
            <View className="flex-1">
              <ThemedText type="defaultSemiBold">{metric.total.toLocaleString()}</ThemedText>
              <ThemedText className="text-[12px] opacity-50">total {unit}</ThemedText>
            </View>
            <View className="flex-1 items-end">
              <ThemedText type="defaultSemiBold">{metric.days.toLocaleString()}</ThemedText>
              <ThemedText className="text-[12px] opacity-50">tracked days</ThemedText>
            </View>
          </View>
          <ThemedText className="text-[12px] opacity-50">
            {formatDate(metric.coverageStart)} – {formatDate(metric.coverageEnd)}
          </ThemedText>
          {!metric.isComplete ? (
            <ThemedText className="text-[13px] opacity-60">
              Partial estimate based on the activity data available for this period.
            </ThemedText>
          ) : null}
        </>
      ) : (
        <ThemedText className="opacity-60">No {unit === 'steps' ? 'step' : 'calorie'} history is available for this period.</ThemedText>
      )}
    </DataCard>
  );
}

export function ActivityStatsSection({
  endDate,
  range,
  startDate,
}: {
  endDate: string;
  range: WorkoutAnalyticsRange;
  startDate: string | null;
}) {
  const completedSessions = useAppSelector(selectAllCompletedSessions);
  const bodyweightKg = useAppSelector((state) => state.workout.profile?.bodyweightKg);
  const {
    healthConnectStatus,
    loadStepHistory,
    requestHealthHistoryAccess,
    source,
  } = useStepTracker();
  const [history, setHistory] = useState<StepHistoryResult>({
    coverageStart: null,
    days: [],
    isComplete: false,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const historyRequestAttempted = useRef(false);
  const requestId = useRef(0);

  useEffect(() => {
    if (
      range !== '7d' &&
      source === 'healthConnect' &&
      healthConnectStatus.canReadSteps &&
      !healthConnectStatus.canReadHistory &&
      !historyRequestAttempted.current
    ) {
      historyRequestAttempted.current = true;
      void requestHealthHistoryAccess();
    }
  }, [
    healthConnectStatus.canReadHistory,
    healthConnectStatus.canReadSteps,
    range,
    requestHealthHistoryAccess,
    source,
  ]);

  const loadHistory = useCallback(async () => {
    if (range === '7d') return;
    const id = ++requestId.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const nextHistory = await loadStepHistory(startDate, endDate);
      if (id === requestId.current) setHistory(nextHistory);
    } catch (error) {
      if (id === requestId.current) {
        setLoadError(error instanceof Error ? error.message : 'Unable to load activity history.');
      }
    } finally {
      if (id === requestId.current) setIsLoading(false);
    }
  }, [endDate, loadStepHistory, range, startDate]);

  useEffect(() => {
    void loadHistory();
    return () => {
      requestId.current += 1;
    };
  }, [loadHistory]);

  const summary = useMemo(
    () =>
      calculateActivityRangeSummary({
        bodyweightKg: source === 'preview' ? (bodyweightKg ?? PREVIEW_BODYWEIGHT_KG) : bodyweightKg,
        endDate,
        hasStepSource: source !== 'none',
        requestedStart: startDate,
        sessions: completedSessions,
        stepHistory: history,
      }),
    [bodyweightKg, completedSessions, endDate, history, source, startDate]
  );

  if (range === '7d') {
    return (
      <View className="gap-3">
        <ThemedText type="label">Activity · Last 7 days</ThemedText>
        <StepTrendCard />
        <ActiveCaloriesTrendCard />
      </View>
    );
  }

  return (
    <View className="gap-3">
      <ThemedText type="label">Activity · {rangeLabels[range]}</ThemedText>
      {source === 'preview' ? (
        <ThemedText className="text-[12px] opacity-60">
          Expo Go preview · temporary activity data, never saved or used in production.
        </ThemedText>
      ) : null}
      {isLoading ? (
        <View style={cardStyle} className="rounded-10 bg-surface p-5">
          <ThemedText className="opacity-60">Loading activity history…</ThemedText>
        </View>
      ) : loadError ? (
        <View style={cardStyle} className="gap-3 rounded-10 bg-surface p-5">
          <ThemedText className="opacity-60">{loadError}</ThemedText>
          <AppButton title="Retry" variant="secondary" onPress={() => void loadHistory()} />
        </View>
      ) : (
        <>
          <MetricCard label="Steps" metric={summary.steps} unit="steps" />
          <MetricCard label="Active calories" metric={summary.calories} unit="kcal" />
        </>
      )}
      {source === 'healthConnect' && !healthConnectStatus.canReadHistory ? (
        <View style={cardStyle} className="gap-3 rounded-10 bg-surface p-5">
          <ThemedText className="text-[13px] opacity-60">
            Health Connect history access is needed for complete 30-day, yearly, and all-time totals.
          </ThemedText>
          <AppButton
            title="Allow history access"
            variant="secondary"
            onPress={() => void requestHealthHistoryAccess()}
          />
        </View>
      ) : null}
    </View>
  );
}
