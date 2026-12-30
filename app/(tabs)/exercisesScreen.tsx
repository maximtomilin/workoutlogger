import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import EditExerciseModal from '@/components/EditExerciseModal';
import { useTabBarSpace } from '@/components/FloatingTabBar';
import IconButton from '@/components/IconButton';
import LineIcon from '@/components/LineIcon';
import { getExercises } from '@/services/exerciseService';
import { getExerciseWorkouts, type ExerciseWorkout } from '@/services/workoutExerciseService';
import type { Exercise } from '@/types';
import { useSyncStatus } from '@/offline/syncStatus';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { textOn } from '@/theme/colorMath';
import { getWorkoutColor } from '@/theme/workoutColors';

export default function ExercisesScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const tabBarSpace = useTabBarSpace();
  const dataVersion = useSyncStatus((state) => state.dataVersion);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [exerciseWorkouts, setExerciseWorkouts] = useState<ExerciseWorkout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Exercise | null>(null);

  // Tab screens stay mounted, so reload whenever the tab is focused
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getExercises(), getExerciseWorkouts()])
        .then(([allExercises, workouts]) => {
          if (!active) return;
          setExercises(allExercises);
          setExerciseWorkouts(workouts);
          setError(null);
        })
        .catch((e: unknown) => {
          if (active) setError(e instanceof Error ? e.message : 'Failed to load exercises');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [dataVersion])
  );

  function handleSaved(updated: Exercise) {
    setExercises((prev) =>
      prev.map((e) => (e.id === updated.id ? updated : e)).sort((a, b) => a.name.localeCompare(b.name))
    );
  }

  function handleDeleted(id: string) {
    setExercises((prev) => prev.filter((e) => e.id !== id));
  }

  const query = search.trim().toLowerCase();
  const filtered = exercises.filter(
    (e) => e.name.toLowerCase().includes(query) || e.muscle_target.toLowerCase().includes(query)
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.top}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>Exercises</Text>
          <Text style={styles.note}>Tap one to see your progress</Text>
        </View>

        <View style={styles.search}>
          <LineIcon name="search" color={theme.secondaryText} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name or muscle"
            placeholderTextColor={theme.secondaryText}
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.spinner} color={theme.text} />
      ) : error ? (
        <Text style={[styles.error, styles.titleBlock, styles.top]}>{error}</Text>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: tabBarSpace }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.empty}>
              {exercises.length === 0
                ? 'No exercises yet. Create one while adding exercises to a workout.'
                : 'No exercises match your search.'}
            </Text>
          }
          renderItem={({ item, index }) => {
            const workout = exerciseWorkouts.find((w) => w.exercise_id === item.id);
            const fill = workout && getWorkoutColor(workout.color, workout.workout_id).fill;
            return (
              <View
                style={[
                  styles.exercise,
                  index === 0 && styles.first,
                  index === filtered.length - 1 && styles.last,
                ]}
              >
                <View style={[styles.exerciseRow, index > 0 && styles.divider]}>
                  <Pressable
                    style={styles.open}
                    onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: item.id } })}
                    accessibilityRole="button"
                  >
                    <View
                      style={[
                        styles.tile,
                        fill !== undefined && { backgroundColor: fill },
                      ]}
                    >
                      <Text style={[styles.tileText, fill !== undefined && { color: textOn(fill) }]}>
                        {item.name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.fill}>
                      <Text style={styles.itemTitle}>{item.name}</Text>
                      <Text style={styles.note}>{item.muscle_target}</Text>
                    </View>
                  </Pressable>
                  <IconButton icon="edit" label={`Edit ${item.name}`} onPress={() => setEditing(item)} />
                </View>
              </View>
            );
          }}
        />
      )}

      <EditExerciseModal
        exercise={editing}
        onClose={() => setEditing(null)}
        onSaved={handleSaved}
        onDeleted={handleDeleted}
      />
    </SafeAreaView>
  );
}

const makeStyles = (theme: AppTheme) => ({
  ...sharedStyles(theme),
  top: { padding: 16, gap: 16 },
  search: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: theme.card,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: 48,
    fontFamily: font.regular,
    fontSize: 16,
    color: theme.text,
  },
  // The rows together form one card, but stay separate so a long list scrolls smoothly
  exercise: { paddingLeft: 18, paddingRight: 8, backgroundColor: theme.card },
  first: { paddingTop: 4, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  last: { paddingBottom: 4, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  exerciseRow: { flexDirection: 'row' as const, alignItems: 'center' as const },
  open: {
    flex: 1,
    minWidth: 0,
    minHeight: 66,
    paddingVertical: 10,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 14,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: theme.field,
  },
  tileText: { fontFamily: font.semibold, fontSize: 17, lineHeight: 26, color: theme.secondaryText },
});
