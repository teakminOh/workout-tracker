/**
 * Minimal monochrome theme. Hierarchy comes from contrast and weight rather
 * than decorative color. Keep these values in sync with tailwind.config.js.
 */

import { Platform } from 'react-native';

export const Palette = {
  bg: '#000000',
  /** Cards and grouped content */
  surface: '#0A0A0A',
  /** Inputs, secondary buttons, elements nested inside cards */
  raised: '#171717',
  /** Rare hairlines */
  line: '#2A2A2A',
  /** Primary text — slightly softened white */
  cream: '#F5F5F5',
  /** Secondary text and idle icons */
  muted: '#A3A3A3',
  /** Placeholders and disabled text */
  faint: '#666666',
  /** White is the sole decorative accent. */
  accent: '#FFFFFF',
  accentPressed: '#D4D4D4',
  /** Subtle selection surface without introducing another hue. */
  accentSoft: 'rgba(255, 255, 255, 0.10)',
  /** Text/icons placed on solid accent backgrounds */
  onAccent: '#000000',
  /** Metric tones remain distinct through luminance only. */
  steps: '#B8B8B8',
  stepsSoft: 'rgba(184, 184, 184, 0.14)',
  calories: '#F5F5F5',
  caloriesSoft: 'rgba(245, 245, 245, 0.14)',
  training: '#D4D4D4',
  trainingSoft: 'rgba(212, 212, 212, 0.14)',
  strength: '#A3A3A3',
  strengthSoft: 'rgba(163, 163, 163, 0.14)',
  /** Safety feedback remains red so destructive states are unmistakable. */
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

// MinimalFit is dark-only: both system schemes resolve to the monochrome palette.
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
