import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Palette } from '@/constants/theme';
import { useDailyActiveCalories } from '@/features/activity/use-daily-active-calories';

const cardStyle = { borderCurve: 'continuous' } as const;
const dayFormatter = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });

function formatDayLabel(dateKey: string) {
  return dayFormatter.format(new Date(`${dateKey}T12:00:00`));
}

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

        <View className="h-36 flex-row items-end gap-2">
          {days.map((day, index) => {
            const height = Math.max(4, Math.round((day.activeCalories / maxCalories) * 112));
            const isToday = index === days.length - 1;

            return (
              <View key={day.date} className="flex-1 items-center gap-2">
                <ThemedText className="text-[11px] opacity-60">
                  {day.activeCalories.toLocaleString()}
                </ThemedText>
                <View
                  className={isToday ? 'w-full rounded-t bg-accent' : 'w-full rounded-t bg-raised'}
                  style={{ height }}
                />
                <ThemedText
                  className="text-[12px]"
                  style={{ color: isToday ? Palette.accent : Palette.muted }}>
                  {formatDayLabel(day.date)}
                </ThemedText>
              </View>
            );
          })}
        </View>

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
