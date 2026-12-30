import { Pressable, Text, View } from 'react-native';
import { font, useAppStyles, type AppTheme } from '@/theme/useAppTheme';

type Props<Value extends string> = {
  options: { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
  accessibilityLabel: string;
};

// Switches between two or three views of the same screen
export default function SegmentedSwitch<Value extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: Props<Value>) {
  const styles = useAppStyles(makeStyles);
  return (
    <View style={styles.track} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            style={[styles.option, selected && styles.selected]}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            aria-selected={selected}
          >
            <Text style={[styles.text, selected && styles.selectedText]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (theme: AppTheme) => ({
  track: {
    flexDirection: 'row' as const,
    gap: 4,
    padding: 4,
    borderRadius: 26,
    backgroundColor: theme.card,
  },
  option: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  selected: { backgroundColor: theme.primary },
  text: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: theme.text },
  selectedText: { color: theme.primaryText },
});
