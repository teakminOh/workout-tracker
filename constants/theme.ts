/**
 * Near-black performance theme with semantic metric colors.
 * Keep these values in sync with tailwind.config.js.
 */

import { Platform } from 'react-native';

export const Palette = {
  bg: '#050607',
  /** Cards and grouped content */
  surface: '#101215',
  /** Inputs, secondary buttons, elements nested inside cards */
  raised: '#191C20',
  /** Rare hairlines */
  line: '#292E34',
  /** Primary text — off-white cream, softer than pure white */
  cream: '#F5F7F8',
  /** Secondary text and idle icons */
  muted: '#8E969F',
  /** Placeholders and disabled text */
  faint: '#5D646D',
  /** The one vibrant orange — primary actions, active states, progress */
  accent: '#FF6B35',
  accentPressed: '#E8511D',
  /** Translucent orange tint for selected surfaces */
  accentSoft: 'rgba(255, 107, 53, 0.15)',
  /** Text/icons placed on solid accent backgrounds */
  onAccent: '#050607',
  steps: '#22D3EE',
  stepsSoft: 'rgba(34, 211, 238, 0.14)',
  calories: '#F7C948',
  caloriesSoft: 'rgba(247, 201, 72, 0.14)',
  training: '#B7FF3C',
  trainingSoft: 'rgba(183, 255, 60, 0.14)',
  strength: '#A78BFA',
  strengthSoft: 'rgba(167, 139, 250, 0.14)',
  danger: '#FF5D68',
} as const;

export type MetricTone = 'activity' | 'calories' | 'steps' | 'strength' | 'training';

export const MetricColors: Record<MetricTone, { solid: string; soft: string }> = {
  activity: { solid: Palette.accent, soft: Palette.accentSoft },
  calories: { solid: Palette.calories, soft: Palette.caloriesSoft },
  steps: { solid: Palette.steps, soft: Palette.stepsSoft },
  strength: { solid: Palette.strength, soft: Palette.strengthSoft },
  training: { solid: Palette.training, soft: Palette.trainingSoft },
};

const themeColors = {
  text: Palette.cream,
  background: Palette.bg,
  tint: Palette.accent,
  icon: Palette.muted,
  tabIconDefault: Palette.muted,
  tabIconSelected: Palette.accent,
};

// The app is dark-only by design: both schemes resolve to the same dark palette.
export const Colors = {
  light: themeColors,
  dark: themeColors,
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
