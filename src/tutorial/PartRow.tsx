import { Pressable, Text, View } from 'react-native';
import LineIcon from '@/components/LineIcon';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor } from '@/theme/workoutColors';
import type { TutorialPart } from '@/tutorial/parts';

type Props = {
  part: TutorialPart;
  note: string;
  finished?: boolean;
  divider: boolean;
  onPress: () => void;
};

export default function PartRow({ part, note, finished = false, divider, onPress }: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const color = getWorkoutColor(part.color, part.id);

  return (
    <Pressable
      style={({ pressed }) => [styles.part, divider && styles.divider, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <View style={[styles.icon, { backgroundColor: color.fill }]}>
        <LineIcon name={part.icon} color="#FFFFFF" size={22} />
      </View>
      <View style={styles.fill}>
        <Text style={styles.name}>{part.name}</Text>
        <Text style={styles.note}>{note}</Text>
      </View>
      {finished ? (
        <LineIcon
          name="check"
          color={theme.dark ? color.onDark : color.fill}
          size={22}
          strokeWidth={2}
        />
      ) : (
        <LineIcon name="forward" color={theme.secondaryText} />
      )}
    </Pressable>
  );
}

const makeStyles = (theme: AppTheme) => ({
  ...sharedStyles(theme),
  part: {
    minHeight: 60,
    paddingVertical: 8,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 14,
  },
  pressed: { opacity: 0.6 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  name: { fontFamily: font.semibold, fontSize: 15, lineHeight: 22, color: theme.text },
});
