import { useRouter, type Href } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import { BottomSafeAreaView } from '@/components/ui/bottom-safe-area-view';

export default function HealthConnectRationaleScreen() {
  const router = useRouter();

  return (
    <ThemedView className="flex-1">
      <BottomSafeAreaView>
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-7 px-5 py-8"
          showsVerticalScrollIndicator={false}>
        <View className="gap-3">
          <ThemedText type="title">How Workout Tracker uses Health Connect</ThemedText>
          <ThemedText className="opacity-70">
            Workout Tracker reads your step count and recent bodyweight to estimate today&apos;s
            activity and your recent seven-day trend.
          </ThemedText>
        </View>

        <View className="gap-3 rounded-10 bg-surface p-5">
          <ThemedText type="subtitle">Your data stays under your control</ThemedText>
          <ThemedText className="opacity-70">
            With your permission, the app writes new completed strength workouts and their
            estimated active calories to Health Connect. Workouts completed before you grant write
            access are not shared.
          </ThemedText>
          <ThemedText className="opacity-70">
            Health Connect and Workout Tracker remain separate data stores. You can review, revoke,
            or delete shared health data from Health Connect settings. The app does not upload
            health data to a Workout Tracker server, and you can use its phone-sensor fallback when
            Health Connect has no step data.
          </ThemedText>
        </View>

          <AppButton title="Return to Workout Tracker" onPress={() => router.replace('/' as Href)} />
        </ScrollView>
      </BottomSafeAreaView>
    </ThemedView>
  );
}
