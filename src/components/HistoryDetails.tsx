import { Fragment } from 'react';
import { Pressable, Text, View } from 'react-native';
import LineIcon from '@/components/LineIcon';
import type { ExportedSet } from '@/services/exportFormat';
import { formatAmount, formatChange, type HistoryEntry } from '@/services/trainingStats';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

// One line per weight, in the order they were lifted: "8, 8, 7 × 60 kg"
function setLines(sets: ExportedSet[]): string[] {
  const groups: { kg: number; reps: number[] }[] = [];
  for (const { weightKg, reps } of sets) {
    const last = groups[groups.length - 1];
    if (last?.kg === weightKg) last.reps.push(reps);
    else groups.push({ kg: weightKg, reps: [reps] });
  }
  return groups.map(({ kg, reps }) => `${reps.join(', ')} ${kg > 0 ? `× ${kg} kg` : 'reps'}`);
}

type Props = { entry: HistoryEntry; onPressExercise: (id: string) => void };

// The inside of an opened workout: its records, then every exercise against the time before
export default function HistoryDetails({ entry, onPressExercise }: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);

  if (entry.exercises.length === 0) return <Text style={styles.note}>No sets were logged.</Text>;

  return (
    <>
      {entry.records.length > 0 && (
        <View style={styles.records}>
          {entry.records.map((record) => (
            <View key={record.exerciseId} style={styles.record}>
              <Text style={[styles.recordName, styles.fill]}>{record.name}</Text>
              <Text style={styles.label}>
                {formatAmount(record.best)}{' '}
                <Text style={styles.better}>
                  {formatChange({ value: record.gain, unit: record.best.unit })}
                </Text>
              </Text>
            </View>
          ))}
        </View>
      )}
      <View>
        <View style={styles.columns}>
          <Text style={styles.note}>Exercise</Text>
          <Text style={styles.note}>Since last time</Text>
        </View>
        {entry.exercises.map((exercise, index) => {
          const change = entry.changes.get(exercise.id);
          return (
            <Pressable
              key={exercise.id}
              style={[styles.exercise, index > 0 && styles.divider]}
              onPress={() => onPressExercise(exercise.id)}
              accessibilityRole="button"
              accessibilityHint="Opens the progress chart"
            >
              <View style={styles.fill}>
                <Text style={styles.label}>{exercise.name}</Text>
                <Text style={styles.note}>
                  {setLines(exercise.sets).map((line, i) => (
                    <Fragment key={i}>
                      {i > 0 && '\n'}
                      {line}
                    </Fragment>
                  ))}
                </Text>
              </View>
              <Text style={[styles.change, change && change.value > 0 && styles.better]}>
                {change ? formatChange(change) : 'First time'}
              </Text>
              <LineIcon name="forward" color={theme.secondaryText} size={16} />
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const makeStyles = (theme: AppTheme) => ({
  ...sharedStyles(theme),
  records: {
    gap: 4,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: theme.field,
  },
  record: { flexDirection: 'row' as const, gap: 12 },
  recordName: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: theme.text },
  columns: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, paddingBottom: 4 },
  exercise: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    minHeight: 62,
    paddingVertical: 8,
  },
  change: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: theme.secondaryText },
  better: { color: theme.success },
});
