import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Palette } from '@/constants/theme';
import { formatCompactActivityValue } from '@/features/activity/activity-value-format';

export type DailyActivityChartPoint = {
  date: string;
  value: number;
};

const dayFormatter = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
const selectedDayFormatter = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const accessibleDateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });

function dateFromKey(dateKey: string) {
  return new Date(`${dateKey}T12:00:00`);
}

export function DailyActivityBarChart({
  days,
  maxValue,
  unit,
}: {
  days: DailyActivityChartPoint[];
  maxValue: number;
  unit: 'steps' | 'kcal';
}) {
  const [selectedDate, setSelectedDate] = useState<string>();
  const selectedDay = days.find((day) => day.date === selectedDate) ?? days.at(-1);
  const safeMaxValue = Math.max(maxValue, 1);

  return (
    <View className="gap-3">
      <View className="flex-row items-end gap-2">
        {days.map((day, index) => {
          const value = Math.max(0, day.value);
          const height = Math.max(4, Math.min(112, Math.round((value / safeMaxValue) * 112)));
          const isToday = index === days.length - 1;
          const isSelected = day.date === selectedDay?.date;
          const date = dateFromKey(day.date);

          return (
            <Pressable
              key={day.date}
              accessibilityRole="button"
              accessibilityLabel={`${accessibleDateFormatter.format(date)}, ${value.toLocaleString()} ${unit}`}
              accessibilityState={{ selected: isSelected }}
              className="flex-1 items-center gap-2"
              onPress={() => setSelectedDate(day.date)}>
              <ThemedText
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                numberOfLines={1}
                className="w-full text-center text-[11px] opacity-60"
                style={{ fontVariant: ['tabular-nums'] }}>
                {formatCompactActivityValue(value)}
              </ThemedText>
              <View className="h-28 w-full justify-end">
                <View
                  className={
                    isSelected ? 'w-full rounded-t bg-accent' : 'w-full rounded-t bg-raised'
                  }
                  style={{ height }}
                />
              </View>
              <ThemedText
                className="text-[12px]"
                style={{ color: isToday ? Palette.accent : Palette.muted }}>
                {dayFormatter.format(date)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      {selectedDay ? (
        <ThemedText
          className="text-center text-[13px] opacity-60"
          style={{ fontVariant: ['tabular-nums'] }}>
          {selectedDayFormatter.format(dateFromKey(selectedDay.date))} ·{' '}
          {Math.max(0, selectedDay.value).toLocaleString()} {unit}
        </ThemedText>
      ) : null}
    </View>
  );
}
