import type { ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';
import { MetricColors, type MetricTone } from '@/constants/theme';

type DataCardProps = ViewProps & {
  children: ReactNode;
  className?: string;
  tone?: MetricTone;
  animated?: boolean;
};

export function DataCard({ children, className, tone, animated = false, style, ...props }: DataCardProps) {
  const reduceMotion = useReducedMotion();
  const content = (
    <View
      {...props}
      style={[
        { borderCurve: 'continuous' },
        tone ? { borderTopColor: MetricColors[tone].solid, borderTopWidth: 2 } : undefined,
        style,
      ]}
      className={['rounded-10 border border-line bg-surface p-4', className]
        .filter(Boolean)
        .join(' ')}>
      {children}
    </View>
  );

  if (!animated || reduceMotion) return content;
  return <Animated.View entering={FadeInDown.duration(Motion.card)}>{content}</Animated.View>;
}
