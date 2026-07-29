import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Palette } from '@/constants/theme';
import type { WorkoutFrequencyBucket } from '@/features/workouts/workout-range-analytics';

export function WorkoutFrequencyChart({
  buckets,
  compact = false,
}: {
  buckets: WorkoutFrequencyBucket[];
  compact?: boolean;
}) {
  if (buckets.length === 0) {
    return <ThemedText className="opacity-60">No workout history yet.</ThemedText>;
  }

  const maxWorkouts = Math.max(...buckets.map((bucket) => bucket.workouts), 1);
  const chartHeight = compact ? 48 : 80;

  return (
    <View className={compact ? 'gap-2' : 'gap-3'}>
      <View className="flex-row items-end gap-1.5" style={{ height: chartHeight }}>
        {buckets.map((bucket) => (
          <View key={bucket.key} className="flex-1 justify-end">
            <View
              className="w-full rounded-t-sm"
              style={{
                height:
                  bucket.workouts > 0
                    ? Math.max(5, (bucket.workouts / maxWorkouts) * chartHeight)
                    : 3,
                backgroundColor:
                  bucket.workouts > 0 ? Palette.accent : Palette.raised,
                opacity: bucket.workouts > 0 ? 1 : 0.7,
              }}
            />
          </View>
        ))}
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
    </View>
  );
}
