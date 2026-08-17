import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import {
  getActivityBarCenter,
  getActivityBarGeometry,
  getActivityChartDomain,
  getActivityReferenceY,
  getNearestChartIndex,
} from '@/components/charts/chart-geometry';
import { Motion } from '@/constants/motion';
import { MetricColors, Palette, type MetricTone } from '@/constants/theme';

export type DailyActivityChartPoint = { date: string; value: number };
export type ActivityChartReference = { label: string; value: number };

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const dayFormatter = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
const selectedDateFormatter = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', weekday: 'short' });
const accessibleDateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });
const dateFromKey = (key: string) => new Date(`${key}T12:00:00`);

function ActivityBar({
  color,
  delay,
  height,
  plotHeight,
  selected,
  width,
  x,
}: {
  color: string;
  delay: number;
  height: number;
  plotHeight: number;
  selected: boolean;
  width: number;
  x: number;
}) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    progress.value = reduceMotion
      ? 1
      : withDelay(delay, withTiming(1, { duration: Motion.chart, easing: Easing.out(Easing.cubic) }));
  }, [delay, progress, reduceMotion]);
  const animatedProps = useAnimatedProps(() => {
    const currentHeight = Math.max(2, height * progress.value);
    return { height: currentHeight, y: plotHeight - currentHeight };
  });
  return (
    <AnimatedRect
      x={x}
      width={width}
      rx={4}
      fill={selected ? 'url(#selectedBar)' : color}
      opacity={selected ? 1 : 0.62}
      animatedProps={animatedProps}
    />
  );
}

function SelectionMarker({ x, height, reduceMotion }: { x: number; height: number; reduceMotion: boolean }) {
  const animatedX = useSharedValue(x);
  useEffect(() => {
    animatedX.value = reduceMotion
      ? x
      : withTiming(x, { duration: Motion.quick, easing: Easing.out(Easing.cubic) });
  }, [animatedX, reduceMotion, x]);
  const animatedProps = useAnimatedProps(() => ({ x: Math.max(0, animatedX.value - 18) }));
  return <AnimatedRect width={36} height={height} y={0} rx={18} fill={Palette.raised} opacity={0.9} animatedProps={animatedProps} />;
}

export function DailyActivityBarChart({
  days,
  reference,
  tone,
  unit,
  variant = 'full',
}: {
  days: DailyActivityChartPoint[];
  reference: ActivityChartReference;
  tone: Extract<MetricTone, 'calories' | 'steps'>;
  unit: 'steps' | 'kcal';
  variant?: 'compact' | 'full';
}) {
  const { width: screenWidth } = useWindowDimensions();
  const chartWidth = Math.max(220, Math.min(screenWidth - 72, 560));
  const plotHeight = variant === 'compact' ? 72 : 172;
  const reduceMotion = useReducedMotion();
  const [selectedIndex, setSelectedIndex] = useState(Math.max(0, days.length - 1));
  const selectedRef = useRef(selectedIndex);
  selectedRef.current = selectedIndex;
  const domain = getActivityChartDomain(days.map((day) => day.value), reference.value);
  const selected = days[selectedIndex] ?? days.at(-1);
  const color = MetricColors[tone].solid;

  useEffect(() => {
    setSelectedIndex((index) => Math.min(Math.max(0, days.length - 1), index));
  }, [days.length]);

  const selectAt = (locationX: number) => {
    const index = getNearestChartIndex({ count: days.length, inset: 0, location: locationX, width: chartWidth });
    if (index !== selectedRef.current) {
      selectedRef.current = index;
      setSelectedIndex(index);
      if (!reduceMotion) void Haptics.selectionAsync().catch(() => undefined);
    }
  };
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => selectAt(event.nativeEvent.locationX),
    onPanResponderMove: (event) => selectAt(event.nativeEvent.locationX),
  // Rebuild when the data geometry changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [chartWidth, days.length, reduceMotion]);
  const referenceY = getActivityReferenceY({ height: plotHeight, maxValue: domain, value: reference.value });
  const markerX = days.length ? getActivityBarCenter({ count: days.length, index: selectedIndex, width: chartWidth }) : 0;

  if (days.length === 0) return <ThemedText className="opacity-60">No activity data yet.</ThemedText>;

  return (
    <View className={variant === 'compact' ? 'gap-2' : 'gap-3'}>
      <View className="flex-row items-end justify-between gap-3">
        <View>
          <ThemedText type={variant === 'compact' ? 'subtitle' : 'metric'} style={{ color }}>
            {Math.max(0, selected?.value ?? 0).toLocaleString()}
          </ThemedText>
          <ThemedText className="text-[12px] opacity-60">
            {selected ? selectedDateFormatter.format(dateFromKey(selected.date)) : ''} · {unit}
          </ThemedText>
        </View>
        <View className="items-end">
          <ThemedText type="label">{reference.label}</ThemedText>
          <ThemedText className="text-[13px]" style={{ color }}>{Math.round(reference.value).toLocaleString()}</ThemedText>
        </View>
      </View>

      <View {...responder.panHandlers} style={{ width: chartWidth }}>
        <Svg
          accessible
          accessibilityRole="image"
          accessibilityLabel={days.map((day) => `${accessibleDateFormatter.format(dateFromKey(day.date))}: ${Math.max(0, day.value).toLocaleString()} ${unit}`).join(', ')}
          width={chartWidth}
          height={plotHeight}>
          <Defs>
            <LinearGradient id="selectedBar" x1="0" y1="1" x2="0" y2="0">
              <Stop offset="0" stopColor={color} stopOpacity="0.72" />
              <Stop offset="1" stopColor={Palette.cream} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          {[0.25, 0.5, 0.75].map((ratio) => (
            <Line key={ratio} x1={0} x2={chartWidth} y1={plotHeight * ratio} y2={plotHeight * ratio} stroke={Palette.line} strokeWidth={1} />
          ))}
          <Line x1={0} x2={chartWidth} y1={plotHeight - 1} y2={plotHeight - 1} stroke={Palette.muted} strokeOpacity={0.45} />
          <Line x1={0} x2={chartWidth} y1={referenceY} y2={referenceY} stroke={color} strokeOpacity={0.7} strokeDasharray="5 5" />
          <SelectionMarker x={markerX} height={plotHeight} reduceMotion={reduceMotion} />
          {days.map((day, index) => {
            const geometry = getActivityBarGeometry({ count: days.length, height: plotHeight - 4, maxValue: domain, minimumHeight: 4, value: day.value, width: chartWidth });
            return (
              <ActivityBar
                key={day.date}
                x={geometry.startX + index * (geometry.barWidth + geometry.gap)}
                width={geometry.barWidth}
                height={geometry.barHeight}
                plotHeight={plotHeight}
                color={color}
                selected={index === selectedIndex}
                delay={index * 35}
              />
            );
          })}
        </Svg>
      </View>
      <View className="flex-row" style={{ width: chartWidth }}>
        {days.map((day, index) => (
          <ThemedText
            key={day.date}
            className="flex-1 text-center text-[11px]"
            style={{ color: index === selectedIndex ? color : Palette.muted }}>
            {dayFormatter.format(dateFromKey(day.date))}
          </ThemedText>
        ))}
      </View>
    </View>
  );
}
