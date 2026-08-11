import { View } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';

import { ThemedText } from '@/components/themed-text';
import { Palette } from '@/constants/theme';

export type ExerciseTrendChartPoint = {
  dateLabel: string;
  value: number;
};

export function ExerciseTrendChart({
  points,
  suffix,
  title,
  width,
}: {
  points: ExerciseTrendChartPoint[];
  suffix?: string;
  title: string;
  width: number;
}) {
  const labelEvery = Math.max(1, Math.ceil(points.length / 4));
  const data = points.map((point, index) => ({
    value: point.value,
    label: index % labelEvery === 0 ? point.dateLabel : '',
  }));
  const yAxisLabelWidth = suffix ? 54 : 44;

  return (
    <View className="gap-3 overflow-hidden">
      <ThemedText type="label">{title}</ThemedText>
      <LineChart
        data={data}
        width={Math.max(0, width - yAxisLabelWidth)}
        yAxisLabelWidth={yAxisLabelWidth}
        adjustToWidth
        initialSpacing={10}
        endSpacing={10}
        thickness={2}
        curved
        color={Palette.accent}
        dataPointsColor={Palette.accent}
        textColor={Palette.muted}
        hideRules={false}
        rulesColor={Palette.line}
        rulesType="solid"
        yAxisColor={Palette.line}
        xAxisColor={Palette.line}
        yAxisTextStyle={{ color: Palette.muted, fontSize: 10 }}
        xAxisLabelTextStyle={{ color: Palette.muted, fontSize: 9 }}
        yAxisLabelSuffix={suffix}
        noOfSections={3}
      />
    </View>
  );
}
