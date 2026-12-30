import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import ProgressChart from '@/components/ProgressChart';
import { getExercise } from '@/services/exerciseService';
import { getExerciseProgress, type ProgressPoint } from '@/services/progressService';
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

  const hasWeight = points.some((p) => p.maxWeightKg > 0);
  const best = hasWeight ? Math.max(...points.map((p) => p.maxWeightKg)) : 0;
  const first = points[0];
  const latest = points[points.length - 1];
  const change = first && latest ? round(latest.maxWeightKg - first.maxWeightKg) : 0;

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

          {!hasWeight ? (
            <View style={styles.card}>
              <Text style={styles.note}>
                {points.length === 0
                  ? 'No sets logged for this exercise yet. Once you log some, your progress shows up here.'
                  : 'Every set for this exercise was bodyweight, so there is no weight to chart yet.'}
              </Text>
            </View>
          ) : (
            <>
              <View style={[styles.card, styles.between]}>
                {[
                  { label: 'Best', value: `${best} kg` },
                  { label: 'Latest', value: `${latest.maxWeightKg} kg` },
                  { label: 'Since first', value: `${change > 0 ? '+' : ''}${change} kg` },
                ].map((stat) => (
                  <View key={stat.label}>
                    <Text style={styles.note}>{stat.label}</Text>
                    <Text style={styles.statValue}>{stat.value}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.card}>
                <Text style={styles.itemTitle}>Max weight per session</Text>
                <ProgressChart
                  color={lineColor}
                  points={points.map((p) => ({
                    time: new Date(p.date).getTime(),
                    value: p.maxWeightKg,
                    label: `${formatDate(p.date)}: ${p.maxWeightKg} kg for ${p.repsAtMax} reps`,
                  }))}
                />
              </View>

              <View style={[styles.card, styles.sessions]}>
                {[...points].reverse().map((p, index) => (
                  <View
                    key={p.sessionId}
                    style={[styles.between, styles.session, index > 0 && styles.divider]}
                  >
                    <Text style={[styles.body, { color: theme.secondaryText }]}>{formatDate(p.date)}</Text>
                    <Text style={styles.itemTitle}>
                      {p.maxWeightKg} kg × {p.repsAtMax}
                    </Text>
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
});
