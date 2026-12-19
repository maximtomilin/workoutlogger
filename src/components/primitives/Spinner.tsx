import { ActivityIndicator, StyleSheet } from 'react-native';
import { useAppTheme } from '@/theme/useAppTheme';

interface SpinnerProps {
  size?: 'small' | 'large';
  color?: string;
}

export function Spinner({ size = 'small', color }: SpinnerProps) {
  const theme = useAppTheme();
  return <ActivityIndicator size={size} color={color ?? theme.accent} style={styles.base} />;
}

const styles = StyleSheet.create({
  base: {},
});
