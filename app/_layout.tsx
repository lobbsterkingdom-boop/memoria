import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { setAuthTokenGetter } from '@/lib/api';
import { LaunchIntro } from '@/components/Brand';
import { ProfileSheet } from '@/components/ProfileSheet';
import { BackupRestoredNotice } from '@/components/BackupPanel';
import { MemoriaProvider } from '@/context/MemoriaContext';
import { TodoProvider } from '@/context/TodoContext';
import { TodoNotificationLinks } from '@/hooks/TodoNotificationLinks';
import { getMistralApiKey } from '@/context/mistral-key';

setAuthTokenGetter(getMistralApiKey);

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

function RootLayoutNav() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="note/[id]" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [introDone, setIntroDone] = useState(false);
  const [dataRevision, setDataRevision] = useState(0);
  const [restoreNotice, setRestoreNotice] = useState(false);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <MemoriaProvider key={dataRevision}>
            <TodoProvider>
            <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#F4F5F7' }}>
              <KeyboardProvider>
                <RootLayoutNav />
                <TodoNotificationLinks />
                <ProfileSheet onRestored={() => { queryClient.clear(); setRestoreNotice(true); setDataRevision(value => value + 1); }} />
                {restoreNotice && <BackupRestoredNotice onDismiss={() => setRestoreNotice(false)} />}
                {!introDone && <LaunchIntro onDone={() => setIntroDone(true)} />}
              </KeyboardProvider>
            </GestureHandlerRootView>
            </TodoProvider>
          </MemoriaProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
