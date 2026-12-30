import { StatusBar } from 'expo-status-bar';
import { NavigationBar } from 'expo-navigation-bar';
import { Platform } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthNavigator } from '@/components/AuthNavigator';
import '@/services/restNotificationService'; // from the start, so they also show while the app is open
import { useSettingsStore } from '@/state/useSettingsStore';
import { useAppFonts } from '@/theme/useAppFonts';

export default function RootLayout() {
  const darkMode = useSettingsStore((state) => state.darkMode);
  const fontsReady = useAppFonts();
  if (!fontsReady) return null;

  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <AuthNavigator />
      </KeyboardProvider>
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      {Platform.OS === 'android' && (
        <NavigationBar style={darkMode ? 'dark' : 'light'} />
      )}
    </SafeAreaProvider>
  );
}
