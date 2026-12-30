import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import IconButton from '@/components/IconButton';
import LineIcon from '@/components/LineIcon';
import { textOn } from '@/theme/colorMath';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

type SetInputProps = {
  value: string;
  label: string; // read out by screen readers
  placeholder: string;
  keyboardType: 'decimal-pad' | 'number-pad';
  done: boolean;
  editable: boolean;
  onChangeText?: (text: string) => void;
  onBlur?: () => void;
};

function SetInput({ label, done, onBlur, ...props }: SetInputProps) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      {...props}
      style={[styles.input, done && styles.inputDone, focused && styles.inputFocused]}
      placeholderTextColor={theme.disabledText}
      selectTextOnFocus
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        onBlur?.();
      }}
      accessibilityLabel={label}
    />
  );
}

type Props = {
  setNumber: number;
  weight: string;
  reps: string;
  lastWeight?: string; // from the last session, shown in grey
  lastReps?: string;
  done: boolean;
  color: string; // the workout's
  onToggle: () => void;
  // Without these the row is an example: its fields can't be edited and it can't be removed
  onChange?: (changes: { weight?: string; reps?: string }) => void;
  onBlur?: () => void;
  onRemove?: () => void;
};

export default function SetRow({
  setNumber,
  weight,
  reps,
  lastWeight = '0',
  lastReps = '0',
  done,
  color,
  onToggle,
  onChange,
  onBlur,
  onRemove,
}: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const input = { done, onBlur, editable: onChange !== undefined };

  return (
    <View style={styles.row}>
      <Text style={[styles.label, styles.number]}>{setNumber}</Text>
      <SetInput
        {...input}
        value={weight}
        label={`Set ${setNumber}, weight in kg`}
        placeholder={lastWeight}
        keyboardType="decimal-pad"
        onChangeText={(text) => onChange?.({ weight: text })}
      />
      <SetInput
        {...input}
        value={reps}
        label={`Set ${setNumber}, reps`}
        placeholder={lastReps}
        keyboardType="number-pad"
        onChangeText={(text) => onChange?.({ reps: text })}
      />
      <View style={onRemove ? styles.actions : styles.check}>
        <Pressable
          style={[styles.check, styles.ring, done && { borderWidth: 0, backgroundColor: color }]}
          onPress={onToggle}
          accessibilityRole="checkbox"
          aria-checked={done}
          accessibilityLabel={`Set ${setNumber} done`}
        >
          <LineIcon
            name="check"
            color={done ? textOn(color) : theme.secondaryText}
            size={22}
            strokeWidth={done ? 2 : 1.6}
          />
        </Pressable>
        {onRemove && (
          <View style={styles.removeSlot}>
            {!done && (
              <IconButton
                icon="close"
                label={`Remove set ${setNumber}`}
                size={16}
                style={styles.remove}
                onPress={onRemove}
              />
            )}
          </View>
        )}
      </View>
    </View>
  );
}

// The column titles above the rows
export function SetRowTitles({ removable = false }: { removable?: boolean }) {
  const styles = useAppStyles(makeStyles);
  return (
    <View style={styles.row}>
      <Text style={[styles.columnTitle, styles.number]}>Set</Text>
      <Text style={[styles.columnTitle, styles.fill]}>kg</Text>
      <Text style={[styles.columnTitle, styles.fill]}>Reps</Text>
      <View style={{ width: removable ? 72 : 44 }} />
    </View>
  );
}

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    label: shared.label,
    fill: shared.fill,
    columnTitle: { ...shared.note, textAlign: 'center' as const },
    row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
    number: { width: 28, textAlign: 'center' as const, color: theme.secondaryText },
    input: {
      flex: 1,
      minWidth: 0,
      height: 46,
      borderRadius: 14,
      borderWidth: 2,
      borderColor: theme.field,
      paddingVertical: 0,
      paddingHorizontal: 4,
      textAlign: 'center' as const,
      fontFamily: font.semibold,
      fontSize: 17,
      color: theme.text,
      backgroundColor: theme.field,
    },
    inputDone: { backgroundColor: 'transparent' },
    inputFocused: { borderColor: theme.text },
    actions: { flexDirection: 'row' as const, alignItems: 'center' as const, width: 72 },
    check: { width: 44, height: 44 },
    ring: {
      borderRadius: 22,
      borderWidth: 1.5,
      borderColor: theme.border,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    removeSlot: { width: 28 },
    remove: { width: 36, marginRight: -8 },
  };
};
