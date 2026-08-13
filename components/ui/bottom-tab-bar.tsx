import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui/icon';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Palette } from '@/constants/theme';
import { selectActiveWorkoutSession } from '@/features/workouts/workout-selectors';
import {
  getWorkoutActiveDurationSeconds,
  isWorkoutPaused,
} from '@/features/workouts/workout-timing';
import { useAppSelector } from '@/store/hooks';
import type { WorkoutSession } from '@/types/workout';
import { formatDuration } from '@/utils/workout-formatters';

const tabIcons: Record<string, IconName> = {
  index: 'home',
  history: 'clock',
  exercises: 'list',
  stats: 'bar-chart-2',
  profile: 'user',
};

const tabLabels: Record<string, string> = {
  index: 'Home',
  history: 'History',
  exercises: 'Exercises',
  stats: 'Stats',
  profile: 'Profile',
};

function ActiveWorkoutBanner({ session }: { session: WorkoutSession }) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session.startedAt]);

  const isPaused = isWorkoutPaused(session);
  const durationSeconds = getWorkoutActiveDurationSeconds(session, now);

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={
        isPaused ? `Open ${session.name}, paused` : `Resume ${session.name}, in progress`
      }
      style={{
        borderCurve: 'continuous',
        marginBottom: 8,
        marginHorizontal: 12,
      }}
      className="flex-row items-center gap-3 rounded-10 bg-raised px-4 py-3"
      onPress={() => router.push('/start-workout' as Href)}>
      <View className="h-9 w-9 items-center justify-center rounded-full bg-accent">
        <Icon name={isPaused ? 'pause' : 'activity'} size={18} color={Palette.onAccent} />
      </View>
      <View className="flex-1">
        <ThemedText type="defaultSemiBold" numberOfLines={1}>
          {session.name}
        </ThemedText>
        <ThemedText
          className="text-[13px] opacity-60"
          style={{ fontVariant: ['tabular-nums'] }}>
          {formatDuration(durationSeconds)} · {isPaused ? 'Paused' : 'In progress'}
        </ThemedText>
      </View>
      <Icon name="chevron-right" size={18} color={Palette.cream} />
    </PressableScale>
  );
}

/**
 * Warm-charcoal bottom navigation. The active tab's icon sits in a soft-orange
 * chip with an accent label; inactive tabs are muted and label-less.
 */
export function BottomTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const activeSession = useAppSelector(selectActiveWorkoutSession);

  return (
    <View style={{ backgroundColor: Palette.bg }}>
      {activeSession ? <ActiveWorkoutBanner session={activeSession} /> : null}
      <View
        style={{ paddingBottom: Math.max(insets.bottom, 10) }}
        className="mx-3 flex-row rounded-10 border border-line bg-surface px-1 pt-2">
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const icon = tabIcons[route.name] ?? 'circle';
          const label = tabLabels[route.name] ?? route.name;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          return (
            <View key={route.key} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <PressableScale
                accessibilityRole="button"
                accessibilityState={isFocused ? { selected: true } : {}}
                accessibilityLabel={label}
                scaleTo={0.9}
                onPress={onPress}>
                <View
                  style={{ borderCurve: 'continuous' }}
                  className={`mb-1 h-8 w-12 items-center justify-center rounded-full ${
                    isFocused ? 'bg-accent-soft' : ''
                  }`}>
                  <Icon name={icon} size={19} color={isFocused ? Palette.accent : Palette.muted} />
                </View>
                <ThemedText
                  style={{
                    fontSize: 11,
                    lineHeight: 14,
                    color: isFocused ? Palette.accent : Palette.faint,
                    fontWeight: isFocused ? '600' : '400',
                    textAlign: 'center',
                  }}>
                  {label}
                </ThemedText>
              </PressableScale>
            </View>
          );
        })}
      </View>
    </View>
  );
}
