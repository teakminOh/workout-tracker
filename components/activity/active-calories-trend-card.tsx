import { View } from 'react-native';

import { DailyActivityBarChart } from '@/components/activity/daily-activity-bar-chart';
import { ThemedText } from '@/components/themed-text';
import { useDailyActiveCalories } from '@/features/activity/use-daily-active-calories';

const cardStyle = { borderCurve: 'continuous' } as const;

export function ActiveCaloriesTrendCard() {
  const { averageCalories, days, isComplete, totalCalories } = useDailyActiveCalories();
  const maxCalories = Math.max(...days.map((day) => day.activeCalories), 1);

  return (
    <View className="gap-3">
      <ThemedText type="label">Active calories · Last 7 days</ThemedText>
      <View style={cardStyle} className="gap-5 rounded-10 bg-surface p-5">
        <View className="flex-row items-baseline justify-between gap-3">
          <View>
            <ThemedText type="title" style={{ fontVariant: ['tabular-nums'] }}>
              {totalCalories.toLocaleString()}
            </ThemedText>
            <ThemedText className="text-[13px] opacity-60">estimated kcal</ThemedText>
          </View>
          {isComplete ? (
            <ThemedText className="opacity-60">
              {averageCalories.toLocaleString()} daily average
            </ThemedText>
          ) : null}
        </View>

        <DailyActivityBarChart
          days={days.map((day) => ({ date: day.date, value: day.activeCalories }))}
          maxValue={maxCalories}
          unit="kcal"
        />

        {!isComplete ? (
          <ThemedText className="text-center text-[13px] opacity-60">
            Known workout calories are shown. Add bodyweight and a working step source to include
            walking calories.
          </ThemedText>
        ) : (
          <ThemedText className="text-center text-[12px] opacity-50">
            Estimated from steps, bodyweight, and completed workouts.
          </ThemedText>
        )}
      </View>
    </View>
  );
}
