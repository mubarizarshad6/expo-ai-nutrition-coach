import 'react-native-url-polyfill/auto';

import {
  LibreFranklin_400Regular,
  LibreFranklin_500Medium,
  LibreFranklin_600SemiBold,
  LibreFranklin_700Bold,
  LibreFranklin_800ExtraBold,
  LibreFranklin_900Black,
} from '@expo-google-fonts/libre-franklin';
import { Newsreader_400Regular, Newsreader_400Regular_Italic, Newsreader_500Medium } from '@expo-google-fonts/newsreader';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useApp } from '@/data/store';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import { SyncRunner } from '@/services/sync';
import { color } from '@/theme/tokens';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 60_000 } } });

/** `?seed=demo` (web) or EXPO_PUBLIC_SEED=demo loads the sample month. Used by the README screenshots. */
function useDemoSeed(hydrated: boolean) {
  useEffect(() => {
    if (!hydrated) return;
    const fromUrl =
      typeof window !== 'undefined' && window.location?.search ? new URLSearchParams(window.location.search).get('seed') : null;
    if ((fromUrl ?? process.env.EXPO_PUBLIC_SEED) === 'demo' && !useApp.getState().demo) useApp.getState().loadDemo();
  }, [hydrated]);
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    LibreFranklin_400Regular,
    LibreFranklin_500Medium,
    LibreFranklin_600SemiBold,
    LibreFranklin_700Bold,
    LibreFranklin_800ExtraBold,
    LibreFranklin_900Black,
    Newsreader_400Regular,
    Newsreader_400Regular_Italic,
    Newsreader_500Medium,
  });
  const [hydrated, setHydrated] = useState(useApp.persist.hasHydrated());
  useEffect(() => useApp.persist.onFinishHydration(() => setHydrated(true)), []);
  useDemoSeed(hydrated);

  if (!fontsLoaded || !hydrated) return <View style={{ flex: 1, backgroundColor: color.surface }} />;

  return (
    <View style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ErrorBoundary>
            <StatusBar style="dark" />
            <SyncRunner />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.surface } }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
              <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
              <Stack.Screen name="review" options={{ presentation: 'card' }} />
              <Stack.Screen name="barcode" options={{ presentation: 'fullScreenModal' }} />
              <Stack.Screen name="describe" options={{ presentation: 'modal' }} />
              <Stack.Screen name="meal/[id]" />
              <Stack.Screen
                name="weigh-in"
                options={{ presentation: 'formSheet', sheetAllowedDetents: [0.55], sheetGrabberVisible: true }}
              />
              <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
              <Stack.Screen name="settings" />
              <Stack.Screen name="sign-in" options={{ presentation: 'modal' }} />
            </Stack>
          </ErrorBoundary>
        </QueryClientProvider>
      </SafeAreaProvider>
    </View>
  );
}
