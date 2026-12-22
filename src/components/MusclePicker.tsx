import { Pressable, Text, View } from 'react-native';
import { font, useAppStyles, type AppTheme } from '@/theme/useAppTheme';

type Props = { muscles: string[]; value: string; onChange: (muscle: string) => void };

export default function MusclePicker({ muscles, value, onChange }: Props) {
  const styles = useAppStyles(makeStyles);
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Muscle group">
      {muscles.map((muscle) => {
        const selected = muscle === value;
        return (
          <Pressable
            key={muscle}
            style={[styles.chip, selected && styles.chipSelected]}
            onPress={() => onChange(muscle)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
          >
            <Text style={[styles.text, selected && styles.textSelected]}>{muscle}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (theme: AppTheme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  chip: {
    minHeight: 40,
    justifyContent: 'center' as const,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: theme.field,
  },
  chipSelected: { backgroundColor: theme.primary },
  text: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: theme.text },
  textSelected: { color: theme.primaryText },
});
