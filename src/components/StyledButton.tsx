import { ActivityIndicator, Pressable, Text } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

interface StyledButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'plain' | 'danger' | 'onColor'; // onColor: on a workout's color
  size?: 'regular' | 'large';
  color?: string; // another background, dark enough for white text
  isLoading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function StyledButton({
  label,
  onPress,
  variant = 'primary',
  size = 'regular',
  color,
  isLoading = false,
  disabled = false,
  style,
  testID,
}: StyledButtonProps) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const textColor = color
    ? '#FFFFFF'
    : {
        primary: theme.primaryText,
        secondary: theme.text,
        plain: theme.secondaryText,
        danger: theme.danger,
        onColor: '#17181A',
      }[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || isLoading}
      style={({ pressed }) => [
        styles.base,
        size === 'large' && styles.large,
        variant === 'primary' && styles.primary,
        variant === 'onColor' && styles.onColor,
        (variant === 'secondary' || variant === 'danger') && styles.outlined,
        color !== undefined && { backgroundColor: color },
        pressed && styles.pressed,
        (disabled || isLoading) && styles.disabled,
        style,
      ]}
      accessibilityRole="button"
      testID={testID}
    >
      {isLoading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <Text style={[styles.label, size === 'large' && styles.largeLabel, { color: textColor }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const makeStyles = (theme: AppTheme) => ({
  base: {
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingVertical: 8,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  large: { minHeight: 54, borderRadius: 27 },
  primary: { backgroundColor: theme.primary },
  onColor: { backgroundColor: '#FFFFFF' },
  outlined: { borderWidth: 1.5, borderColor: theme.border },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
  label: { fontFamily: font.semibold, fontSize: 14, lineHeight: 21, textAlign: 'center' as const },
  largeLabel: { fontSize: 16, lineHeight: 24 },
});
