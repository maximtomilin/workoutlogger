import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from 'expo-router';
import { StyledButton } from '@/components/StyledButton';
import { useAuthStore } from '@/state/useAuthStore';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

export default function LoginScreen() {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const login = useAuthStore((state) => state.login);
  const authError = useAuthStore((state) => state.authError);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <View style={styles.titles}>
            <Text style={styles.title}>Workout Logger</Text>
            <Text style={styles.note}>Sign in with your email and password.</Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={theme.secondaryText}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              autoCorrect={false}
              returnKeyType="next"
              style={styles.input}
              testID="login-email"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Your password"
              placeholderTextColor={theme.secondaryText}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password"
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={submit}
              style={styles.input}
              testID="login-password"
            />
          </View>

          {(error || authError) && (
            <Text style={styles.error} accessibilityRole="alert">
              {error || authError}
            </Text>
          )}

          <StyledButton
            size="large"
            label="Sign in"
            onPress={submit}
            isLoading={submitting}
            testID="login-submit"
          />
          <Text style={styles.switchPrompt}>
            Don't have an account?{' '}
            <Link href="/register" style={styles.switchLink}>
              Create one
            </Link>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    ...shared,
    safeArea: { flex: 1, backgroundColor: theme.background },
    keyboard: { flex: 1 },
    form: {
      flexGrow: 1,
      justifyContent: 'center' as const,
      width: '100%' as const,
      maxWidth: 440,
      alignSelf: 'center' as const,
      padding: 20,
      gap: 20,
    },
    titles: { gap: 6 },
    field: { gap: 8 },
    input: { ...shared.input, backgroundColor: theme.card },
    switchPrompt: { ...shared.body, color: theme.secondaryText, textAlign: 'center' as const },
    switchLink: {
      fontFamily: font.semibold,
      fontSize: 15,
      color: theme.text,
      textDecorationLine: 'underline' as const,
      textAlign: 'center' as const,
    },
  };
};
