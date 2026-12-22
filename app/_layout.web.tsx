import { useEffect } from 'react';
import Head from 'expo-router/head';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthNavigator } from '@/components/AuthNavigator';
import { useAppFonts } from '@/theme/useAppFonts';
import { useAppTheme } from '@/theme/useAppTheme';

export default function RootLayout() {
  const theme = useAppTheme();
  useAppFonts(); // the browser shows a fallback font until they are in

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
        <meta name="theme-color" content={theme.background} />
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
      </Head>
      <SafeAreaProvider>
        <AuthNavigator />
      </SafeAreaProvider>
    </>
  );
}