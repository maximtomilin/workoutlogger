import { Pressable, View } from 'react-native';
import LineIcon from '@/components/LineIcon';
import { WORKOUT_COLORS, type WorkoutColorName } from '@/theme/workoutColors';

type Props = {
  value: string | null;
  onChange: (color: WorkoutColorName) => void;
  disabled?: boolean;
};

export default function ColorPicker({ value, onChange, disabled }: Props) {
  return (
    <View
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}
      accessibilityRole="radiogroup"
      accessibilityLabel="Workout color"
    >
      {WORKOUT_COLORS.map((color) => {
        const selected = color.name === value;
        return (
          <Pressable
            key={color.name}
            onPress={() => onChange(color.name)}
            disabled={disabled}
            style={{
              flexGrow: 1,
              flexBasis: '20%',
              height: 48,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: color.fill,
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            accessibilityLabel={color.label}
          >
            {selected && <LineIcon name="check" color="#FFFFFF" size={26} strokeWidth={2.2} />}
          </Pressable>
        );
      })}
    </View>
  );
}
