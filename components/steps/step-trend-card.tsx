import { Platform, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { Palette } from '@/constants/theme';
import {
  DEFAULT_DAILY_STEP_GOAL,
  useStepTracker,
} from '@/features/steps/step-tracker-provider';
import { useAppSelector } from '@/store/hooks';

const cardStyle = { borderCurve: 'continuous' } as const;
const dayFormatter = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });

function formatDayLabel(dateKey: string) {
  return dayFormatter.format(new Date(`${dateKey}T12:00:00`));
}

export function StepTrendCard() {
  const { days, source, sensorStatus, healthConnectStatus, isLoading } = useStepTracker();
  const goal =
    useAppSelector((state) => state.workout.profile?.dailyStepGoal) ??
    DEFAULT_DAILY_STEP_GOAL;
  const maxSteps = Math.max(goal, ...days.map((day) => day.steps), 1);
  const average =
    days.length > 0 ? Math.round(days.reduce((sum, day) => sum + day.steps, 0) / days.length) : 0;

  if (Platform.OS !== 'android') {
    return null;
  }

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between gap-3">
        <ThemedText type="label">Steps · Last 7 days</ThemedText>
        {source !== 'none' ? (
          <View className="flex-row items-center gap-1">
            <View className="h-2 w-2 rounded-full bg-accent" />
            <ThemedText className="text-[12px] opacity-60">
              {source === 'healthConnect' ? 'Health Connect' : 'Phone sensor'}
            </ThemedText>
          </View>
        ) : null}
      </View>

      <View style={cardStyle} className="gap-5 rounded-10 bg-surface p-5">
        {isLoading ? (
          <ThemedText className="opacity-60">Loading step history…</ThemedText>
        ) : !sensorStatus.isSupported &&
          healthConnectStatus.availability === 'unavailable' ? (
          <View className="flex-row items-start gap-3">
            <Icon name="activity" color={Palette.muted} />
            <ThemedText className="flex-1 opacity-60">
              Step tracking requires a supported Android phone and a native app build.
            </ThemedText>
          </View>
        ) : (
          <>
            <View className="flex-row items-baseline justify-between">
              <ThemedText type="subtitle">Daily activity</ThemedText>
              <ThemedText className="opacity-60">{average.toLocaleString()} average</ThemedText>
            </View>

            <View className="h-36 flex-row items-end gap-2">
              {days.map((day, index) => {
                const height = Math.max(4, Math.round((day.steps / maxSteps) * 112));
                const isToday = index === days.length - 1;

                return (
                  <View key={day.date} className="flex-1 items-center gap-2">
                    <ThemedText className="text-[11px] opacity-60">
                      {day.steps > 0 ? day.steps.toLocaleString() : '0'}
                    </ThemedText>
                    <View
                      className={isToday ? 'w-full rounded-t bg-accent' : 'w-full rounded-t bg-raised'}
                      style={{ height }}
                    />
                    <ThemedText
                      className="text-[12px]"
                      style={{ color: isToday ? Palette.accent : Palette.muted }}>
                      {formatDayLabel(day.date)}
                    </ThemedText>
                  </View>
                );
              })}
            </View>

            {source === 'none' ? (
              <ThemedText className="text-center text-[13px] opacity-60">
                Connect a step source from Home to start showing activity.
              </ThemedText>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}
