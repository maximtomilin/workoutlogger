import { Pressable, Text } from 'react-native';
import { font, useAppStyles, type AppTheme } from '@/theme/useAppTheme';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  role: 'radio' | 'checkbox'; // one choice, or several
  disabled?: boolean;
  accessibilityLabel?: string;
};

// One of a few choices next to each other in a row
export default function OptionButton({
  label,
  selected,
  onPress,
  role,
  disabled,
  accessibilityLabel,
}: Props) {
  const styles = useAppStyles(makeStyles);
  return (
    <Pressable
      style={[styles.option, selected && styles.selected]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={accessibilityLabel}
    >
      <Text style={[styles.text, selected && styles.selectedText]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (theme: AppTheme) => ({
  option: {
    flex: 1,
    minWidth: 0,
    height: 44,
    borderRadius: 22,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: theme.field,
  },
  selected: { backgroundColor: theme.primary },
  text: { fontFamily: font.semibold, fontSize: 13, lineHeight: 20, color: theme.text },
  selectedText: { color: theme.primaryText },
});
