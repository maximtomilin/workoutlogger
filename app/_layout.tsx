import { StatusBar } from 'expo-status-bar';
import { NavigationBar } from 'expo-navigation-bar';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthNavigator } from '@/components/AuthNavigator';
import { useSettingsStore } from '@/state/useSettingsStore';

export default function RootLayout() {
  const darkMode = useSettingsStore((state) => state.darkMode);

  return (
    <SafeAreaProvider>
      <AuthNavigator />
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      {Platform.OS === 'android' && (
        <NavigationBar style={darkMode ? 'light' : 'dark'} />
      )}
    </SafeAreaProvider>
  );
}