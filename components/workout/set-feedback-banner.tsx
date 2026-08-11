import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { useEffect } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { Palette } from '@/constants/theme';
import type { SetFeedbackMessage } from '@/features/workouts/workout-set-feedback';

export function SetFeedbackBanner({ feedback }: { feedback: SetFeedbackMessage }) {
  const isRecord = feedback.tone === 'record';
  const foreground = isRecord ? Palette.onAccent : Palette.cream;

  useEffect(() => {
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(
        `${feedback.title}. ${feedback.detail}`
      );
    }
  }, [feedback]);

  return (
    <View
      pointerEvents="none"
      className="absolute left-5 right-5 top-3 z-50"
      accessible
      accessibilityLabel={`${feedback.title}. ${feedback.detail}`}
      accessibilityLiveRegion={isRecord ? 'assertive' : 'polite'}>
      <Animated.View
        entering={FadeInDown.duration(220)}
        exiting={FadeOut.duration(160)}
        style={{
          borderCurve: 'continuous',
          backgroundColor: isRecord ? Palette.accent : Palette.raised,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 5 },
          shadowOpacity: 0.25,
          shadowRadius: 12,
          elevation: 8,
        }}
        className="flex-row items-start gap-3 rounded-10 px-4 py-3">
        <View className="pt-0.5">
          <Icon name={isRecord ? 'award' : 'check-circle'} size={20} color={foreground} />
        </View>
        <View className="min-w-0 flex-1 gap-0.5">
          <ThemedText type="defaultSemiBold" style={{ color: foreground }}>
            {feedback.title}
          </ThemedText>
          <ThemedText className="text-[13px] leading-5" style={{ color: foreground }}>
            {feedback.detail}
          </ThemedText>
        </View>
      </Animated.View>
    </View>
  );
}
