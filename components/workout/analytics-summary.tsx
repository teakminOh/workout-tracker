import type { ReactNode } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MetricColors, type MetricTone } from '@/constants/theme';

type AnalyticsMetric = {
  label: string;
  value: number | string;
  tone?: MetricTone;
};

type WorkoutAnalyticsSummaryProps = {
  metrics: AnalyticsMetric[];
  children?: ReactNode;
  className?: string;
};

export function WorkoutAnalyticsSummary({
  metrics,
  children,
  className,
}: WorkoutAnalyticsSummaryProps) {
  return (
    <View
      style={{ borderCurve: 'continuous' }}
      className={['gap-4 rounded-10 border border-line bg-surface p-4', className].filter(Boolean).join(' ')}>
      <View className="flex-row flex-wrap gap-x-2 gap-y-4">
        {metrics.map((metric) => (
          <View
            key={metric.label}
            className={metrics.length > 4 ? 'min-w-[30%] flex-1 gap-1' : 'flex-1 gap-1'}>
            <ThemedText
              type="subtitle"
              numberOfLines={1}
              style={{
                fontVariant: ['tabular-nums'],
                color: MetricColors[metric.tone ?? 'training'].solid,
              }}>
              {metric.value}
            </ThemedText>
            <ThemedText type="label">{metric.label}</ThemedText>
          </View>
        ))}
      </View>
      {children}
    </View>
  );
}
