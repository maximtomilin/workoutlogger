import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAuthStore } from '@/state/useAuthStore';
import { useTutorialStore } from '@/state/useTutorialStore';
import { font, useAppTheme } from '@/theme/useAppTheme';

export function AuthNavigator() {
  const theme = useAppTheme();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  const showWelcome = useTutorialStore((state) => state.showWelcome);
  const initializeSession = useAuthStore((state) => state.initializeSession);

  useEffect(() => initializeSession(), [initializeSession]);

  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.background,
        }}
      >
        <ActivityIndicator size="large" color={theme.text} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.background },
        headerStyle: { backgroundColor: theme.background },
        headerTintColor: theme.text,
        headerTitleStyle: { color: theme.text, fontFamily: font.semibold, fontSize: 20 },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      {/* Opens on the first screen that is allowed, so a new account starts on the welcome screen */}
      <Stack.Protected guard={isAuthenticated && !showWelcome}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="exercise/[id]" />
        <Stack.Screen name="session/[id]" />
        <Stack.Screen name="workout" />
        <Stack.Screen name="workout/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={isAuthenticated}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="tutorial/[part]" />
      </Stack.Protected>
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
      </Stack.Protected>
    </Stack>
  );
}
