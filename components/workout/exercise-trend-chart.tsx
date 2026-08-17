import * as Haptics from 'expo-haptics';
import { useMemo, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Line, Path, Polyline, Stop } from 'react-native-svg';

import { getNearestChartIndex, scaleChartPoints } from '@/components/charts/chart-geometry';
import { ThemedText } from '@/components/themed-text';
import { Motion } from '@/constants/motion';
import { Palette } from '@/constants/theme';

export type ExerciseTrendChartPoint = { dateLabel: string; value: number };

export function ExerciseTrendChart({ points, suffix = '', title, width }: {
  points: ExerciseTrendChartPoint[];
  suffix?: string;
  title: string;
  width: number;
}) {
  const reduceMotion = useReducedMotion();
  const chartWidth = Math.max(220, width);
  const chartHeight = 168;
  const inset = 12;
  const [selectedIndex, setSelectedIndex] = useState(points.length - 1);
  const selectedIndexRef = useRef(selectedIndex);
  selectedIndexRef.current = selectedIndex;
  const coordinates = scaleChartPoints({
    values: points.map((point) => point.value),
    width: chartWidth,
    height: chartHeight,
    inset,
  });
  const linePoints = coordinates.map(({ x, y }) => `${x},${y}`).join(' ');
  const areaPath = coordinates.length
    ? `M ${coordinates[0].x} ${chartHeight} L ${linePoints.replaceAll(',', ' ')} L ${coordinates.at(-1)!.x} ${chartHeight} Z`
    : '';

  const selectAt = (locationX: number) => {
    const index = getNearestChartIndex({ count: points.length, inset, location: locationX, width: chartWidth });
    if (index !== selectedIndexRef.current) {
      selectedIndexRef.current = index;
      setSelectedIndex(index);
      if (!reduceMotion) void Haptics.selectionAsync().catch(() => undefined);
    }
  };
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => selectAt(event.nativeEvent.locationX),
    onPanResponderMove: (event) => selectAt(event.nativeEvent.locationX),
  // Coordinates are stable for the lifetime of this render; the responder is rebuilt with data.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [chartWidth, points.length, reduceMotion]);
  const selected = points[selectedIndex];
  const selectedCoordinate = coordinates[selectedIndex];

  return (
    <View className="gap-3">
      <View className="flex-row items-end justify-between gap-3">
        <View className="gap-1"><ThemedText type="label">{title}</ThemedText><ThemedText className="text-[12px] opacity-50">Drag to inspect</ThemedText></View>
        <View className="items-end">
          <ThemedText type="metric" style={{ color: Palette.strength }}>{selected?.value.toLocaleString()}{suffix}</ThemedText>
          <ThemedText className="text-[12px] opacity-60">{selected?.dateLabel}</ThemedText>
        </View>
      </View>
      <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(Motion.chart)} {...responder.panHandlers}>
        <Svg width={chartWidth} height={chartHeight} accessibilityRole="image" accessibilityLabel={`${title}. ${points.map((point) => `${point.dateLabel}: ${point.value}${suffix}`).join(', ')}`}>
          <Defs><LinearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={Palette.strength} stopOpacity="0.3" /><Stop offset="1" stopColor={Palette.strength} stopOpacity="0" /></LinearGradient></Defs>
          {[0.25, 0.5, 0.75].map((ratio) => <Line key={ratio} x1={0} x2={chartWidth} y1={chartHeight * ratio} y2={chartHeight * ratio} stroke={Palette.line} strokeWidth={1} />)}
          <Path d={areaPath} fill="url(#trendFill)" />
          <Polyline points={linePoints} fill="none" stroke={Palette.strength} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
          {selectedCoordinate ? <><Line x1={selectedCoordinate.x} x2={selectedCoordinate.x} y1={0} y2={chartHeight} stroke={Palette.muted} strokeDasharray="3 5" /><Circle cx={selectedCoordinate.x} cy={selectedCoordinate.y} r={9} fill={Palette.strengthSoft} /><Circle cx={selectedCoordinate.x} cy={selectedCoordinate.y} r={4} fill={Palette.strength} /></> : null}
        </Svg>
      </Animated.View>
    </View>
  );
}
