import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { getMetricRingProgress } from '@/components/ui/metric-ring-progress';
import { Motion } from '@/constants/motion';
import { Palette } from '@/constants/theme';
import {
  formatDistanceKilometers,
  type DailyActivityDisplayMetrics,
} from '@/features/activity/daily-activity-display';
import { formatActivityStreakValue } from '@/features/activity/activity-streak';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function ProgressCircle({
  color,
  delay,
  progress,
  radius,
  size,
  strokeWidth,
}: {
  color: string;
  delay: number;
  progress: number;
  radius: number;
  size: number;
  strokeWidth: number;
}) {
  const reduceMotion = useReducedMotion();
  const circumference = 2 * Math.PI * radius;
  const { visualProgress } = getMetricRingProgress(progress);
  const animatedProgress = useSharedValue(reduceMotion ? visualProgress : 0);

  useEffect(() => {
    animatedProgress.value = reduceMotion
      ? visualProgress
      : withDelay(delay, withTiming(visualProgress, {
          duration: Motion.chart,
          easing: Easing.out(Easing.cubic),
        }));
  }, [animatedProgress, delay, reduceMotion, visualProgress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - animatedProgress.value),
  }));

  return (
    <AnimatedCircle
      cx={size / 2}
      cy={size / 2}
      r={radius}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeDasharray={`${circumference} ${circumference}`}
      animatedProps={animatedProps}
    />
  );
}

export function NestedActivityRing({
  calories,
  calorieGoal,
  isPreview,
  metrics,
  size = 224,
  streak,
  streakIsComplete,
  steps,
  stepGoal,
}: {
  calories: number;
  calorieGoal: number;
  isPreview?: boolean;
  metrics: DailyActivityDisplayMetrics;
  size?: number;
  streak: number;
  streakIsComplete: boolean;
  steps: number;
  stepGoal: number;
}) {
  const strokeWidth = 11;
  const outerRadius = (size - strokeWidth) / 2;
  const innerRadius = outerRadius - 22;
  const calorieProgress = calories / Math.max(1, calorieGoal);
  const stepProgress = steps / Math.max(1, stepGoal);
  const caloriePercentage = getMetricRingProgress(calorieProgress).percentage;
  const stepPercentage = getMetricRingProgress(stepProgress).percentage;

  return (
    <View className="items-center gap-4">
      <View
        accessible
        accessibilityRole="summary"
        accessibilityLabel={`${calories.toLocaleString()} active calories, ${caloriePercentage}% of ${calorieGoal.toLocaleString()}; ${steps.toLocaleString()} steps, ${stepPercentage}% of ${stepGoal.toLocaleString()}`}
        className="items-center justify-center"
        style={{ width: size, height: size }}>
        <Svg
          width={size}
          height={size}
          style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
          <Circle cx={size / 2} cy={size / 2} r={outerRadius} fill="none" stroke={Palette.caloriesSoft} strokeWidth={strokeWidth} />
          <Circle cx={size / 2} cy={size / 2} r={innerRadius} fill="none" stroke={Palette.stepsSoft} strokeWidth={strokeWidth} />
          <ProgressCircle color={Palette.calories} delay={0} progress={calorieProgress} radius={outerRadius} size={size} strokeWidth={strokeWidth} />
          <ProgressCircle color={Palette.steps} delay={90} progress={stepProgress} radius={innerRadius} size={size} strokeWidth={strokeWidth} />
        </Svg>
        <ThemedText type="hero" style={{ color: Palette.calories, fontVariant: ['tabular-nums'] }}>
          {calories.toLocaleString()}
        </ThemedText>
        <ThemedText type="subtitle" style={{ color: Palette.steps, fontVariant: ['tabular-nums'] }}>
          {steps.toLocaleString()}
        </ThemedText>
      </View>

      <View className="w-full flex-row items-center">
        <View className="flex-1 items-center">
          <View className="flex-row items-center justify-center gap-2">
            <View className="h-2.5 w-2.5 rounded-full bg-calories" />
            <ThemedText type="label" className="text-center">Kcal</ThemedText>
          </View>
        </View>
        <View className="flex-1 items-center">
          <View className="flex-row items-center justify-center gap-2">
            <View className="h-2.5 w-2.5 rounded-full bg-steps" />
            <ThemedText type="label" className="text-center">Steps</ThemedText>
          </View>
        </View>
      </View>
      <View className="w-full flex-row pt-2">
        {[
          { color: Palette.training, label: 'day streak', value: formatActivityStreakValue(streak, streakIsComplete) },
          { color: Palette.steps, label: 'km', value: formatDistanceKilometers(metrics.distanceKilometers) },
          { color: Palette.calories, label: 'Move min', value: metrics.moveMinutes.toLocaleString() },
        ].map((metric) => (
          <View key={metric.label} className="flex-1 items-center gap-0.5">
            <ThemedText type="subtitle" style={{ color: metric.color, fontVariant: ['tabular-nums'] }}>
              {metric.value}
            </ThemedText>
            <ThemedText className="text-center text-[11px] opacity-60">{metric.label}</ThemedText>
          </View>
        ))}
      </View>
      {isPreview ? (
        <ThemedText className="text-[11px] opacity-50">Expo Go preview</ThemedText>
      ) : null}
    </View>
  );
}
