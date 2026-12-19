import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthNavigator } from '@/components/AuthNavigator';
import { useSettingsStore } from '@/state/useSettingsStore';

export default function RootLayout() {
  const darkMode = useSettingsStore((state) => state.darkMode);

  return (
    <SafeAreaProvider>
      <AuthNavigator />
      <StatusBar style={darkMode ? 'light' : 'dark'} />
    </SafeAreaProvider>
  );
}