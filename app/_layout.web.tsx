import { useEffect } from 'react';
import Head from 'expo-router/head';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthNavigator } from '@/components/AuthNavigator';
import { useSettingsStore } from '@/state/useSettingsStore';

export default function RootLayout() {
  const darkMode = useSettingsStore((state) => state.darkMode);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('/sw.js')
      .catch((e) => console.warn('Service worker registration failed', e));
  }, []);

  return (
    <>
      <Head>
        <title>Workout Logger</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content={darkMode ? '#0D0D0D' : '#FFFFFF'} />
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
      </Head>
      <SafeAreaProvider>
        <AuthNavigator />
      </SafeAreaProvider>
    </>
  );
}