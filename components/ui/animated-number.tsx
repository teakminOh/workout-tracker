import { useEffect, useState } from 'react';
import { Easing, useReducedMotion } from 'react-native-reanimated';

import { ThemedText, type ThemedTextProps } from '@/components/themed-text';
import { Motion } from '@/constants/motion';

type AnimatedNumberProps = Omit<ThemedTextProps, 'children'> & {
  value: number;
  format?: (value: number) => string;
};

export function AnimatedNumber({ value, format = (next) => Math.round(next).toLocaleString(), ...props }: AnimatedNumberProps) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (reduceMotion) {
      setDisplay(value);
      return;
    }
    const from = display;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.min(1, (Date.now() - startedAt) / Motion.number);
      const eased = Easing.out(Easing.cubic)(elapsed);
      setDisplay(from + (value - from) * eased);
      if (elapsed >= 1) clearInterval(timer);
    }, 16);
    return () => clearInterval(timer);
    // display is intentionally captured as the animation start value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceMotion, value]);

  return <ThemedText {...props}>{format(display)}</ThemedText>;
}
