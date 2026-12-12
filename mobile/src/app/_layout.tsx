import { Rubik_400Regular, Rubik_500Medium, Rubik_700Bold, Rubik_800ExtraBold, useFonts } from '@expo-google-fonts/rubik';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FontsCtx } from '@/components/ui';
import { AppStateProvider, useApp } from '@/state/AppStateProvider';

// Keep the native splash until fonts + saved state are ready (module scope, per the SDK 58 docs).
SplashScreen.preventAutoHideAsync().catch(() => {});

/** Never keep the splash longer than this, even if a font or storage read hangs. */
const SPLASH_MAX_MS = 4000;

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Rubik_400Regular, Rubik_500Medium, Rubik_700Bold, Rubik_800ExtraBold });
  return (
    <SafeAreaProvider>
      <AppStateProvider>
        <FontsCtx.Provider value={fontsLoaded && !fontError}>
          <Gate fontsSettled={fontsLoaded || !!fontError} />
        </FontsCtx.Provider>
      </AppStateProvider>
    </SafeAreaProvider>
  );
}

function Gate({ fontsSettled }: { fontsSettled: boolean }) {
  const { ready, colors, state } = useApp();
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setTimedOut(true), SPLASH_MAX_MS);
    return () => clearTimeout(id);
  }, []);
  const show = (ready && fontsSettled) || timedOut;
  useEffect(() => {
    if (show) SplashScreen.hideAsync().catch(() => {});
  }, [show]);
  if (!show) return null;
  return (
    <>
      <StatusBar style={state.prefs.theme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'default' }} />
    </>
  );
}
