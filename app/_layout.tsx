import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthNavigator } from '@/components/AuthNavigator';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthNavigator />
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}