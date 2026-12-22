import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from 'expo-router';
import { StyledButton } from '@/components/StyledButton';
import { useAuthStore } from '@/state/useAuthStore';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

export default function RegisterScreen() {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const register = useAuthStore((state) => state.register);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationRequired, setConfirmationRequired] = useState(false);

  async function submit() {
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      setConfirmationRequired(await register(email, password));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create your account.');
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
            <Text style={styles.title}>
              {confirmationRequired ? 'Check your email' : 'Create your account'}
            </Text>
            <Text style={styles.note}>
              {confirmationRequired
                ? `We sent a confirmation link to ${email.trim()}. Confirm your email, then sign in.`
                : 'Create an account to keep your workouts and exercises private to you.'}
            </Text>
          </View>

          {!confirmationRequired && (
            <>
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
                  testID="register-email"
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Password</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Create a password"
                  placeholderTextColor={theme.secondaryText}
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="next"
                  style={styles.input}
                  testID="register-password"
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Confirm password</Text>
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Enter your password again"
                  placeholderTextColor={theme.secondaryText}
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="done"
                  onSubmitEditing={submit}
                  style={styles.input}
                  testID="register-confirm-password"
                />
              </View>

              {error && (
                <Text style={styles.error} accessibilityRole="alert">
                  {error}
                </Text>
              )}

              <StyledButton
                size="large"
                label="Create account"
                onPress={submit}
                isLoading={submitting}
                testID="register-submit"
              />

              <Text style={styles.switchPrompt}>
                Already have an account?{' '}
                <Link href="/login" style={styles.switchLink}>
                  Sign in
                </Link>
              </Text>
            </>
          )}

          {confirmationRequired && (
            <Link href="/login" style={styles.switchLink}>
              Back to sign in
            </Link>
          )}

          {error && confirmationRequired && (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          )}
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
