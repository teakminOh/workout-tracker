import { View } from 'react-native';
import Animated, { FadeInUp, useReducedMotion } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Palette } from '@/constants/theme';
import { WORKOUT_CATEGORY_COLORS } from '@/constants/workout-category-colors';
import { WORKOUT_CATEGORIES } from '@/features/workouts/workout-name';
import type { WorkoutFrequencyBucket } from '@/features/workouts/workout-range-analytics';
import { Motion } from '@/constants/motion';

const describeBucket = (bucket: WorkoutFrequencyBucket) => {
  if (bucket.sets === 0) {
    return `${bucket.label}: no sets`;
  }

  const breakdown = bucket.segments
    .map((segment) => `${segment.label} ${segment.sets} sets`)
    .join(', ');
  return `${bucket.label}: ${bucket.sets} sets. ${breakdown}`;
};

export function WorkoutFrequencyChart({
  buckets,
  compact = false,
}: {
  buckets: WorkoutFrequencyBucket[];
  compact?: boolean;
}) {
  const maxSets = Math.max(...buckets.map((bucket) => bucket.sets), 1);
  const reduceMotion = useReducedMotion();
  const chartHeight = compact ? 64 : 112;
  const presentCategories = new Set(
    buckets.flatMap((bucket) => bucket.segments.map((segment) => segment.category))
  );
  const legend = WORKOUT_CATEGORIES.filter((category) => presentCategories.has(category)).map(
    (category) => {
      const segment = buckets
        .flatMap((bucket) => bucket.segments)
        .find((item) => item.category === category);
      return {
        category,
        label: segment?.label ?? category,
      };
    }
  );

  return (
    <View className={compact ? 'gap-2.5' : 'gap-3'}>
      <View
        className="flex-row items-end gap-1.5"
        style={{ height: chartHeight + (compact ? 0 : 18) }}>
        {buckets.map((bucket) => {
          const columnHeight = bucket.sets > 0 ? (bucket.sets / maxSets) * chartHeight : 0;

          return (
            <View
              key={bucket.key}
              accessible
              accessibilityRole="image"
              accessibilityLabel={describeBucket(bucket)}
              className="flex-1 items-center justify-end">
              {!compact && bucket.sets > 0 ? (
                <ThemedText
                  className="text-[10px] opacity-60"
                  style={{ fontVariant: ['tabular-nums'], lineHeight: 16 }}>
                  {bucket.sets}
                </ThemedText>
              ) : null}
              {columnHeight > 0 ? (
                <Animated.View
                  entering={reduceMotion ? undefined : FadeInUp.delay(Math.min(240, buckets.indexOf(bucket) * 35)).duration(Motion.chart)}
                  className="w-full overflow-hidden rounded-t-sm"
                  style={{ height: columnHeight, backgroundColor: Palette.raised }}>
                  {bucket.segments.map((segment) => (
                    <View
                      key={segment.category}
                      style={{
                        flex: segment.sets,
                        backgroundColor: WORKOUT_CATEGORY_COLORS[segment.category],
                      }}
                    />
                  ))}
                </Animated.View>
              ) : null}
            </View>
          );
        })}
      </View>

      <View className="flex-row gap-1.5">
        {buckets.map((bucket) => (
          <ThemedText
            key={bucket.key}
            numberOfLines={1}
            className="flex-1 text-center opacity-50"
            style={{ fontSize: compact ? 9 : 10, lineHeight: 12 }}>
            {bucket.label}
          </ThemedText>
        ))}
      </View>

      {legend.length > 0 ? (
        <View
          accessible
          accessibilityLabel={`Legend: ${legend.map((item) => item.label).join(', ')}`}
          className="flex-row flex-wrap gap-x-3 gap-y-1.5">
          {legend.map((item) => (
            <View key={item.category} className="flex-row items-center gap-1.5">
              <View
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: WORKOUT_CATEGORY_COLORS[item.category] }}
              />
              <ThemedText className={compact ? 'text-[10px] opacity-60' : 'text-[12px] opacity-60'}>
                {item.label}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : (
        <ThemedText className={compact ? 'text-[11px] opacity-50' : 'text-[13px] opacity-50'}>
          No logged sets in this range.
        </ThemedText>
      )}
    </View>
  );
}
