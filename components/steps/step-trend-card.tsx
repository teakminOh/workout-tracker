import { Platform, View } from 'react-native';

import { DailyActivityBarChart } from '@/components/activity/daily-activity-bar-chart';
import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { DataCard } from '@/components/ui/data-card';
import { Palette } from '@/constants/theme';
import {
  DEFAULT_DAILY_STEP_GOAL,
  useStepTracker,
} from '@/features/steps/step-tracker-provider';
import { useAppSelector } from '@/store/hooks';

export function StepTrendCard() {
  const { days, source, sensorStatus, healthConnectStatus, isLoading } = useStepTracker();
  const goal =
    useAppSelector((state) => state.workout.profile?.dailyStepGoal) ??
    DEFAULT_DAILY_STEP_GOAL;
  const average =
    days.length > 0 ? Math.round(days.reduce((sum, day) => sum + day.steps, 0) / days.length) : 0;

  if (Platform.OS !== 'android' && source !== 'preview') {
    return null;
  }

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between gap-3">
        <ThemedText type="label">Steps · Last 7 days</ThemedText>
        {source !== 'none' ? (
          <View className="flex-row items-center gap-1">
            <View className="h-2 w-2 rounded-full bg-accent" />
            <ThemedText className="text-[12px] opacity-60">
              {source === 'healthConnect'
                ? 'Health Connect'
                : source === 'preview'
                  ? 'Expo Go preview'
                  : 'Phone sensor'}
            </ThemedText>
          </View>
        ) : null}
      </View>

      <DataCard tone="steps" animated className="gap-5">
        {isLoading ? (
          <ThemedText className="opacity-60">Loading step history…</ThemedText>
        ) : source !== 'preview' && !sensorStatus.isSupported &&
          healthConnectStatus.availability === 'unavailable' ? (
          <View className="flex-row items-start gap-3">
            <Icon name="activity" color={Palette.muted} />
            <ThemedText className="flex-1 opacity-60">
              Step tracking requires a supported Android phone and a native app build.
            </ThemedText>
          </View>
        ) : (
          <>
            <View className="flex-row items-baseline justify-between">
              <ThemedText type="subtitle">Daily activity</ThemedText>
              <ThemedText className="opacity-60">{average.toLocaleString()} average</ThemedText>
            </View>

            <DailyActivityBarChart
              days={days.map((day) => ({ date: day.date, value: day.steps }))}
              tone="steps"
              reference={{ label: 'Daily goal', value: goal }}
              unit="steps"
            />

            {source === 'none' ? (
              <ThemedText className="text-center text-[13px] opacity-60">
                Connect a step source from Home to start showing activity.
              </ThemedText>
            ) : null}
          </>
        )}
      </DataCard>
    </View>
  );
}
