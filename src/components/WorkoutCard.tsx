import { Text, View } from 'react-native';
import IconButton from '@/components/IconButton';
import { StyledButton } from '@/components/StyledButton';
import { textOn } from '@/theme/colorMath';
import { font, useAppStyles } from '@/theme/useAppTheme';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

type Props = {
  name: string;
  color: string;
  note: string;
  exerciseCount: number;
  setCount: number;
  onEdit?: () => void;
  action?: { label: string; onPress: () => void; isLoading?: boolean; disabled?: boolean };
};

// A workout in its own color, as on Home
export default function WorkoutCard({
  name,
  color,
  note,
  exerciseCount,
  setCount,
  onEdit,
  action,
}: Props) {
  const styles = useAppStyles(makeStyles);
  const text = textOn(color);
  const light = text !== '#FFFFFF';

  return (
    <View style={[styles.card, { backgroundColor: color }]}>
      <View style={styles.top}>
        <View style={styles.fill}>
          <Text style={[styles.name, { color: text }]}>{name}</Text>
          <Text style={[styles.note, { color: text }]}>{note}</Text>
        </View>
        {onEdit && (
          <IconButton
            icon="edit"
            label={`Edit ${name}`}
            color={text}
            style={styles.editButton}
            onPress={onEdit}
          />
        )}
      </View>
      <View style={styles.bottom}>
        <Text style={[styles.note, styles.fill, { color: text }]}>
          {plural(exerciseCount, 'exercise')}, {plural(setCount, 'set')}
        </Text>
        {action && (
          // A white button would disappear on a light color
          <StyledButton
            variant="onColor"
            color={light ? text : undefined}
            style={styles.action}
            {...action}
          />
        )}
      </View>
    </View>
  );
}

const makeStyles = () => ({
  card: { padding: 20, borderRadius: 24, gap: 18 },
  top: { flexDirection: 'row' as const },
  bottom: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 16 },
  fill: { flex: 1, minWidth: 0 },
  name: {
    fontFamily: font.semibold,
    fontSize: 26,
    lineHeight: 34,
    letterSpacing: -0.4,
  },
  note: { fontFamily: font.regular, fontSize: 13, lineHeight: 20 },
  editButton: { marginTop: -6, marginRight: -10 },
  action: { minWidth: 104 },
});
