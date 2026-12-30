import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import CustomColorModal from '@/components/CustomColorModal';
import LineIcon from '@/components/LineIcon';
import { textOn } from '@/theme/colorMath';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor, isCustomColor, WORKOUT_COLORS } from '@/theme/workoutColors';

type Props = {
  value: string; // as stored in workouts.color
  onChange: (color: string) => void;
  disabled?: boolean;
};

export default function ColorPicker({ value, onChange, disabled }: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const [customOpen, setCustomOpen] = useState(false);
  const custom = isCustomColor(value);
  const customText = custom ? textOn(value) : theme.text;

  return (
    <View style={styles.colors} accessibilityRole="radiogroup" accessibilityLabel="Workout color">
      {WORKOUT_COLORS.map((color) => {
        const selected = color.name === value;
        return (
          <Pressable
            key={color.name}
            onPress={() => onChange(color.name)}
            disabled={disabled}
            style={[styles.color, { backgroundColor: color.fill }]}
            accessibilityRole="radio"
            aria-checked={selected}
            accessibilityLabel={color.label}
          >
            {selected && <LineIcon name="check" color="#FFFFFF" size={26} strokeWidth={2.2} />}
          </Pressable>
        );
      })}
      <Pressable
        onPress={() => setCustomOpen(true)}
        disabled={disabled}
        style={[styles.custom, custom && { borderColor: theme.border, backgroundColor: value }]}
        accessibilityRole="radio"
        aria-checked={custom}
        accessibilityLabel={custom ? `Custom color, ${value}` : 'Custom color'}
      >
        <LineIcon name={custom ? 'check' : 'plus'} color={customText} size={custom ? 26 : 20} strokeWidth={2.2} />
        <Text style={[styles.customLabel, { color: customText }]}>Custom color</Text>
      </Pressable>

      {customOpen && (
        <CustomColorModal
          initial={getWorkoutColor(value, '').fill}
          onClose={() => setCustomOpen(false)}
          onPick={(color) => {
            onChange(color);
            setCustomOpen(false);
          }}
        />
      )}
    </View>
  );
}

const makeStyles = (theme: AppTheme) => ({
  colors: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 10 },
  color: {
    flexGrow: 1,
    flexBasis: '20%' as const,
    height: 48,
    borderRadius: 14,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  custom: {
    width: '100%' as const,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: theme.border,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 8,
  },
  customLabel: { fontFamily: font.semibold, fontSize: 14, lineHeight: 21 },
});
