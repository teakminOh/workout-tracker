export const normalizeChartValue = (value: number) =>
  Number.isFinite(value) ? Math.max(0, value) : 0;

export const getNearestChartIndex = ({
  count,
  inset,
  location,
  width,
}: {
  count: number;
  inset: number;
  location: number;
  width: number;
}) => {
  if (count <= 1) return 0;
  const usableWidth = Math.max(1, width - inset * 2);
  return Math.max(
    0,
    Math.min(count - 1, Math.round(((location - inset) / usableWidth) * (count - 1)))
  );
};

export const scaleChartPoints = ({
  height,
  inset,
  values,
  width,
}: {
  height: number;
  inset: number;
  values: number[];
  width: number;
}) => {
  const safeValues = values.map(normalizeChartValue);
  if (safeValues.length === 0) return [];
  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const range = Math.max(1, max - min);
  return safeValues.map((value, index) => ({
    x: inset + (index / Math.max(1, safeValues.length - 1)) * (width - inset * 2),
    y: inset + (1 - (value - min) / range) * (height - inset * 2),
  }));
};

export const getActivityChartDomain = (values: number[], referenceValue?: number) =>
  Math.max(1, ...values.map(normalizeChartValue), normalizeChartValue(referenceValue ?? 0)) * 1.08;

export const getActivityBarGeometry = ({
  count,
  height,
  maxValue,
  minimumHeight,
  value,
  width,
}: {
  count: number;
  height: number;
  maxValue: number;
  minimumHeight: number;
  value: number;
  width: number;
}) => {
  const gap = count <= 7 ? 10 : 4;
  const barWidth = Math.max(4, Math.min(28, (width - gap * Math.max(0, count - 1)) / Math.max(1, count)));
  const usedWidth = barWidth * count + gap * Math.max(0, count - 1);
  const startX = Math.max(0, (width - usedWidth) / 2);
  const safeValue = normalizeChartValue(value);
  const barHeight = safeValue === 0
    ? minimumHeight
    : Math.max(minimumHeight, (safeValue / Math.max(1, maxValue)) * height);
  return { barHeight: Math.min(height, barHeight), barWidth, gap, startX };
};

export const getActivityBarCenter = ({ count, index, width }: { count: number; index: number; width: number }) => {
  const geometry = getActivityBarGeometry({ count, height: 1, maxValue: 1, minimumHeight: 0, value: 0, width });
  return geometry.startX + index * (geometry.barWidth + geometry.gap) + geometry.barWidth / 2;
};

export const getActivityReferenceY = ({ height, maxValue, value }: { height: number; maxValue: number; value: number }) =>
  height - (normalizeChartValue(value) / Math.max(1, maxValue)) * height;
