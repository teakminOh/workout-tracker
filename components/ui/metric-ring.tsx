import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { getMetricRingProgress } from '@/components/ui/metric-ring-progress';
import { Motion } from '@/constants/motion';
import { MetricColors, Palette, type MetricTone } from '@/constants/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function MetricRing({
  progress,
  value,
  label,
  tone,
  size = 152,
  goal,
  unit,
}: {
  progress: number;
  value: string;
  label: string;
  tone: MetricTone;
  size?: number;
  goal?: number;
  unit?: string;
}) {
  const reduceMotion = useReducedMotion();
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const { percentage, visualProgress } = getMetricRingProgress(progress);
  const animatedProgress = useSharedValue(reduceMotion ? visualProgress : 0);

  useEffect(() => {
    animatedProgress.value = reduceMotion
      ? visualProgress
      : withTiming(visualProgress, {
          duration: Motion.chart,
          easing: Easing.out(Easing.cubic),
        });
  }, [animatedProgress, reduceMotion, visualProgress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - animatedProgress.value),
  }));
  const accessibilityValue = goal
    ? { min: 0, max: 100, now: Math.min(100, percentage), text: `${percentage}% of ${goal.toLocaleString()}${unit ? ` ${unit}` : ''}` }
    : undefined;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}
      accessibilityValue={accessibilityValue}
      className="items-center justify-center"
      style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={Palette.raised} strokeWidth={strokeWidth} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={MetricColors[tone].solid}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={animatedProps}
        />
      </Svg>
      <ThemedText type="metric" style={{ color: MetricColors[tone].solid }}>{value}</ThemedText>
      <ThemedText type="label">{label}</ThemedText>
      {goal ? (
        <ThemedText className="text-[11px] opacity-60">
          {percentage}% · goal {goal.toLocaleString()}
        </ThemedText>
      ) : null}
    </View>
  );
}
