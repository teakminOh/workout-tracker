import type { PropsWithChildren } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

export function BottomSafeAreaView({ children }: PropsWithChildren) {
  return (
    <SafeAreaView edges={['bottom']} className="flex-1">
      {children}
    </SafeAreaView>
  );
}
