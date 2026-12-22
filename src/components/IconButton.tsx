import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import LineIcon, { type LineIconName } from '@/components/LineIcon';
import { useAppTheme } from '@/theme/useAppTheme';

type Props = {
  icon: LineIconName;
  label: string; // read out by screen readers
  onPress: () => void;
  color?: string;
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export default function IconButton({ icon, label, onPress, color, size, disabled, style }: Props) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
        (pressed || disabled) && { opacity: 0.5 },
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <LineIcon name={icon} color={color ?? theme.secondaryText} size={size} />
    </Pressable>
  );
}
