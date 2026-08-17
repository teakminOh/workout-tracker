import { Palette } from '@/constants/theme';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

type AddButtonProps = {
  accessibilityLabel: string;
  onPress: () => void;
  className?: string;
};

/** Shared 64pt add action used by top-level tab screens. */
export function AddButton({ accessibilityLabel, onPress, className }: AddButtonProps) {
  return (
    <PressableScale
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      scaleTo={0.9}
      className={[
        'h-16 w-16 items-center justify-center rounded-full bg-accent',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      onPress={onPress}>
      <Icon name="plus" size={30} color={Palette.onAccent} />
    </PressableScale>
  );
}
