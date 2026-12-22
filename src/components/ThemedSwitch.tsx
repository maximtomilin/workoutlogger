import { Platform, Switch } from 'react-native';
import { useAppTheme } from '@/theme/useAppTheme';

type Props = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label: string; // read out by screen readers
  disabled?: boolean;
};

export default function ThemedSwitch({ value, onValueChange, label, disabled }: Props) {
  const theme = useAppTheme();
  const thumb = value ? theme.primaryText : '#FFFFFF';
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ false: theme.switchOff, true: theme.primary }}
      thumbColor={thumb}
      // The web version has its own prop for the thumb of a switch that is on
      {...(Platform.OS === 'web' ? { activeThumbColor: thumb } : null)}
      accessibilityLabel={label}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
    />
  );
}
