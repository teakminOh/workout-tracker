import { useRouter, type Href } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';

export default function HealthConnectRationaleScreen() {
  const router = useRouter();

  return (
    <ThemedView className="flex-1">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-7 px-5 py-8"
        showsVerticalScrollIndicator={false}>
        <View className="gap-3">
          <ThemedText type="title">How Workout Tracker uses Health Connect</ThemedText>
          <ThemedText className="opacity-70">
            Workout Tracker reads your step count to show today&apos;s progress and your recent
            seven-day activity trend.
          </ThemedText>
        </View>

        <View className="gap-3 rounded-10 bg-surface p-5">
          <ThemedText type="subtitle">Your data stays under your control</ThemedText>
          <ThemedText className="opacity-70">
            The app requests read-only access to steps. It does not write health records, combine
            Health Connect steps with phone-sensor totals, or upload your health data to a Workout
            Tracker server.
          </ThemedText>
          <ThemedText className="opacity-70">
            You can review or revoke access at any time from Health Connect settings. If access is
            unavailable, you can instead enable Workout Tracker&apos;s phone-sensor fallback.
          </ThemedText>
        </View>

        <AppButton title="Return to Workout Tracker" onPress={() => router.replace('/' as Href)} />
      </ScrollView>
    </ThemedView>
  );
}
