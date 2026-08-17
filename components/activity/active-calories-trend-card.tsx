import { View } from 'react-native';

import { DailyActivityBarChart } from '@/components/activity/daily-activity-bar-chart';
import { ThemedText } from '@/components/themed-text';
import { DataCard } from '@/components/ui/data-card';
import { Palette } from '@/constants/theme';
import { DEFAULT_DAILY_ACTIVE_CALORIE_GOAL } from '@/features/activity/activity-calories';
import { useDailyActiveCalories } from '@/features/activity/use-daily-active-calories';
import { useStepTracker } from '@/features/steps/step-tracker-provider';
import { useAppSelector } from '@/store/hooks';

export function ActiveCaloriesTrendCard() {
  const { averageCalories, days, isComplete, totalCalories } = useDailyActiveCalories();
  const { source } = useStepTracker();
  const goal =
    useAppSelector((state) => state.workout.profile?.dailyActiveCalorieGoal) ??
    DEFAULT_DAILY_ACTIVE_CALORIE_GOAL;

  return (
    <View className="gap-3">
      <ThemedText type="label">Active calories · Last 7 days</ThemedText>
      <DataCard tone="calories" animated className="gap-5">
        <View className="flex-row items-baseline justify-between gap-3">
          <View>
            <ThemedText type="hero" style={{ color: Palette.calories }}>
              {totalCalories.toLocaleString()}
            </ThemedText>
            <ThemedText className="text-[13px] opacity-60">
              {source === 'preview' ? 'Expo Go preview kcal' : 'estimated kcal'}
            </ThemedText>
          </View>
          {isComplete ? (
            <ThemedText className="opacity-60">
              {averageCalories.toLocaleString()} daily average
            </ThemedText>
          ) : null}
        </View>

        <DailyActivityBarChart
          days={days.map((day) => ({ date: day.date, value: day.activeCalories }))}
          tone="calories"
          goal={{ label: 'Daily goal', value: goal }}
          unit="kcal"
        />

        {!isComplete ? (
          <ThemedText className="text-center text-[13px] opacity-60">
            Known workout calories are shown. Add bodyweight and a working step source to include
            walking calories.
          </ThemedText>
        ) : (
          <ThemedText className="text-center text-[12px] opacity-50">
            {source === 'preview'
              ? 'Temporary walking estimate plus real completed-workout calories.'
              : 'Estimated from steps, bodyweight, and completed workouts.'}
          </ThemedText>
        )}
      </DataCard>
    </View>
  );
}
