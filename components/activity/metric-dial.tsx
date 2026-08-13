import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Palette } from '@/constants/theme';
import { clampMetricProgress } from '@/features/activity/metric-progress';

export function MetricDial({
  color,
  label,
  progress,
  value,
}: {
  color: string;
  label: string;
  progress: number | null;
  value: string;
}) {
  const size = 94;
  const strokeWidth = 7;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const normalizedProgress = clampMetricProgress(progress);

  return (
    <View className="flex-1 items-center gap-2">
      <View className="items-center justify-center" style={{ height: size, width: size }}>
        <Svg height={size} width={size} style={{ transform: [{ rotate: '-90deg' }] }}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            fill="none"
            r={radius}
            stroke={Palette.line}
            strokeWidth={strokeWidth}
          />
          {normalizedProgress !== null ? (
            <Circle
              cx={size / 2}
              cy={size / 2}
              fill="none"
              r={radius}
              stroke={color}
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={circumference * (1 - normalizedProgress)}
              strokeLinecap="round"
              strokeWidth={strokeWidth}
            />
          ) : null}
        </Svg>
        <ThemedText
          type="defaultSemiBold"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ color, fontSize: 21, lineHeight: 25, position: 'absolute' }}>
          {value}
        </ThemedText>
      </View>
      <ThemedText type="label" style={{ color: Palette.cream, letterSpacing: 0.8 }}>
        {label}
      </ThemedText>
    </View>
  );
}
