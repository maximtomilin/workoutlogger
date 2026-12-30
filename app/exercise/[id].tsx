import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import LineIcon from '@/components/LineIcon';
import ProgressChart from '@/components/ProgressChart';
import SegmentedSwitch from '@/components/SegmentedSwitch';
import { getExercise } from '@/services/exerciseService';
import { getExerciseProgress, type ProgressPoint } from '@/services/progressService';
import { formatAmount } from '@/services/trainingStats';
import { getExerciseWorkouts, type ExerciseWorkout } from '@/services/workoutExerciseService';
import type { Exercise } from '@/types';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor } from '@/theme/workoutColors';

const round = (n: number) => Math.round(n * 100) / 100;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function ExerciseProgressScreen() {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [workout, setWorkout] = useState<ExerciseWorkout | undefined>();
  const [points, setPoints] = useState<ProgressPoint[]>([]);
  const [metric, setMetric] = useState<'weight' | 'oneRepMax'>('weight');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getExercise(id), getExerciseProgress(id), getExerciseWorkouts()])
      .then(([ex, progress, exerciseWorkouts]) => {
        if (!active) return;
        setExercise(ex);
        setPoints(progress);
        setWorkout(exerciseWorkouts.find((w) => w.exercise_id === id));
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : 'Failed to load progress.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  // Without any weight, the chart shows reps
  const hasWeight = points.some((p) => p.maxWeightKg > 0);
  const chart = !hasWeight
    ? { title: 'Most reps per session', unit: 'reps', valueOf: (p: ProgressPoint) => p.maxReps }
    : metric === 'weight'
      ? { title: 'Max weight per session', unit: 'kg', valueOf: (p: ProgressPoint) => p.maxWeightKg }
      : { title: 'Estimated one-rep max', unit: 'kg', valueOf: (p: ProgressPoint) => p.oneRepMaxKg };
  const values = points.map(chart.valueOf);
  const best = Math.max(...values);
  const latest = values[values.length - 1];
  const change = round(latest - values[0]);
  const formatPoint = (p: ProgressPoint) =>
    hasWeight ? `${p.maxWeightKg} kg × ${p.repsAtMax}` : formatAmount({ value: p.maxReps, unit: 'reps' });
  // A record beats every session before it
  const isRecord = points.map((p, i) => {
    const value = (point: ProgressPoint) => (hasWeight ? point.maxWeightKg : point.maxReps);
    return i > 0 && points.slice(0, i).every((earlier) => value(earlier) < value(p));
  });

  // The color of the workout this exercise is in, like on the exercises tab
  const color = workout && getWorkoutColor(workout.color, workout.workout_id);
  const lineColor = color ? (theme.dark ? color.onDark : color.onLight) : theme.text;

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <Stack.Screen options={{ headerShown: true, title: exercise?.name ?? 'Progress' }} />

      {loading ? (
        <ActivityIndicator style={styles.spinner} color={theme.text} />
      ) : error ? (
        <Text style={[styles.error, styles.content]}>{error}</Text>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {exercise && <Text style={[styles.note, styles.titleBlock]}>{exercise.muscle_target}</Text>}

          {points.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.note}>
                No sets logged for this exercise yet. Once you log some, your progress shows up here.
              </Text>
            </View>
          ) : (
            <>
              {hasWeight && (
                <SegmentedSwitch
                  accessibilityLabel="What the chart shows"
                  options={[
                    { value: 'weight', label: 'Max weight' },
                    { value: 'oneRepMax', label: 'Estimated 1RM' },
                  ]}
                  value={metric}
                  onChange={setMetric}
                />
              )}
              <View style={[styles.card, styles.between]}>
                {[
                  { label: 'Best', value: `${best} ${chart.unit}` },
                  { label: 'Latest', value: `${latest} ${chart.unit}` },
                  { label: 'Since first', value: `${change > 0 ? '+' : ''}${change} ${chart.unit}` },
                ].map((stat) => (
                  <View key={stat.label}>
                    <Text style={styles.note}>{stat.label}</Text>
                    <Text style={styles.statValue}>{stat.value}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.card}>
                <Text style={styles.itemTitle}>{chart.title}</Text>
                {hasWeight && metric === 'oneRepMax' && (
                  <Text style={styles.note}>
                    The weight you could probably lift once, worked out from your weight and reps.
                  </Text>
                )}
                <ProgressChart
                  color={lineColor}
                  wholeNumbers={!hasWeight}
                  points={points.map((p) => ({
                    time: new Date(p.date).getTime(),
                    value: chart.valueOf(p),
                    label:
                      `${formatDate(p.date)}: ` +
                      (!hasWeight
                        ? formatPoint(p)
                        : metric === 'weight'
                          ? `${p.maxWeightKg} kg for ${p.repsAtMax} reps`
                          : `about ${p.oneRepMaxKg} kg for one rep`),
                  }))}
                />
              </View>

              <View style={[styles.card, styles.sessions]}>
                {points.map((p, i) => ({ p, record: isRecord[i] })).reverse().map(({ p, record }, index) => (
                  <View
                    key={p.sessionId}
                    style={[styles.between, styles.session, index > 0 && styles.divider]}
                  >
                    <Text style={[styles.body, { color: theme.secondaryText }]}>{formatDate(p.date)}</Text>
                    <View style={styles.result} accessible accessibilityLabel={formatPoint(p) + (record ? ', record' : '')}>
                      {record && <LineIcon name="trophy" color={theme.text} size={16} strokeWidth={1.8} />}
                      <Text style={styles.itemTitle}>{formatPoint(p)}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const makeStyles = (theme: AppTheme) => ({
  ...sharedStyles(theme),
  between: { flexDirection: 'row' as const, justifyContent: 'space-between' as const },
  statValue: { fontFamily: font.semibold, fontSize: 22, lineHeight: 30, color: theme.text },
  sessions: { paddingVertical: 6 },
  session: { paddingVertical: 12 },
  result: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
});
