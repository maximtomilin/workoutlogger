import { useState } from 'react';
import { KeyboardAvoidingView, Platform, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';
import { StyledButton } from '@/components/StyledButton';
import { useAuthStore } from '@/state/useAuthStore';
import { colors } from '@/theme';
import { useAppStyles } from '@/theme/useAppTheme';

export default function LoginScreen() {
  const styles = useAppStyles(baseStyles);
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
        <View style={styles.card}>
          <Text style={styles.title}>Workout Logger</Text>
          <Text style={styles.subtitle}>Sign in with your email and password.</Text>

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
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
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboard: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: 20,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 16,
    marginTop: -12,
  },
  field: {
    gap: 8,
  },
  label: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: colors.text,
    fontSize: 16,
    backgroundColor: colors.surface,
  },
  error: {
    color: '#444',
  },
  switchPrompt: {
    color: colors.textSecondary,
    textAlign: 'center',
  },
  switchLink: {
    color: colors.accent,
    fontWeight: '600',
  },
});
