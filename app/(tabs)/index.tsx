import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTabBarSpace } from '@/components/FloatingTabBar';
import IconButton from '@/components/IconButton';
import { StyledButton } from '@/components/StyledButton';
import WeekStrip, { startOfWeek } from '@/components/WeekStrip';
import {
  getWorkoutsWithLastCompleted,
  type WorkoutWithLastCompleted,
} from '@/services/workoutService';
import {
  getActiveSession,
  getSessionsCompletedSince,
  startSession,
} from '@/services/workoutSessionService';
import { getMyStreak, type StreakSummary } from '@/services/streakService';
import type { WorkoutSession } from '@/types';
import { useSyncStatus } from '@/offline/syncStatus';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor } from '@/theme/workoutColors';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export default function HomeScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const tabBarSpace = useTabBarSpace();
  const { dataVersion, unsyncedWorkouts, syncError } = useSyncStatus();
  const [workouts, setWorkouts] = useState<WorkoutWithLastCompleted[]>([]);
  const [thisWeek, setThisWeek] = useState<WorkoutSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [beginError, setBeginError] = useState<string | null>(null);
  const [streak, setStreak] = useState<StreakSummary | null>(null);
  const [streakError, setStreakError] = useState<string | null>(null);

  // Reload every time the screen comes into focus (e.g. after saving a workout) or a sync finishes
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getWorkoutsWithLastCompleted(), getSessionsCompletedSince(startOfWeek())])
        .then(([allWorkouts, sessions]) => {
          if (!active) return;
          setWorkouts(allWorkouts);
          setThisWeek(sessions);
          setError(null);
        })
        .catch((e: unknown) => {
          if (active) setError(e instanceof Error ? e.message : 'Failed to load workouts');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      getMyStreak()
        .then((current) => {
          if (!active) return;
          setStreak(current);
          setStreakError(null);
        })
        .catch((e: unknown) => {
          if (active) {
            setStreakError(e instanceof Error ? e.message : 'Could not load your streak.');
          }
        });
      return () => {
        active = false;
      };
    }, [dataVersion])
  );

  // Resume an unfinished session for this workout, otherwise start a new one
  async function begin(workoutId: string, workoutName: string) {
    setStartingId(workoutId);
    setBeginError(null);
    try {
      const existing = await getActiveSession(workoutId);
      const session = existing ?? (await startSession(workoutId, workoutName));
      router.push({ pathname: '/session/[id]', params: { id: session.id } });
    } catch (e) {
      setBeginError(e instanceof Error ? e.message : 'Could not start workout.');
    } finally {
      setStartingId(null);
    }
  }

  const doneThisWeek = thisWeek.map((session) => {
    const workout = workouts.find((w) => w.id === session.workout_id);
    return {
      completedAt: session.completed_at!,
      color: getWorkoutColor(workout?.color, session.workout_id ?? session.workout_name ?? '').fill,
    };
  });
  // The saved streak can be older than the workouts on this phone
  const daysThisWeek = Math.max(
    streak?.workouts_this_week ?? 0,
    new Set(doneThisWeek.map((w) => new Date(w.completedAt).toDateString())).size
  );

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Workouts</Text>
        <StyledButton label="New workout" onPress={() => router.push('/workout')} />
      </View>

      {streak && (
        <View style={styles.card}>
          <View style={styles.streakRow}>
            <Text style={styles.heading}>{streak.streak_count} day streak</Text>
            <Text style={styles.note}>
              {daysThisWeek} of {streak.weekly_goal} this week
            </Text>
          </View>
          <WeekStrip
            workouts={doneThisWeek}
            scheduledDays={streak.goal_mode === 'scheduled_days' ? streak.days_of_week : []}
          />
        </View>
      )}

      {unsyncedWorkouts > 0 && (
        <Text style={styles.note}>
          {plural(unsyncedWorkouts, 'workout')} not synced yet.{' '}
          {syncError
            ? `Saved on this phone, but the upload failed: ${syncError}`
            : 'Saved on this phone and uploaded when you have a connection.'}
        </Text>
      )}
      {beginError && <Text style={styles.error}>{beginError}</Text>}
      {streakError && <Text style={styles.error}>Could not load streak: {streakError}</Text>}
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={workouts}
        keyExtractor={(item) => item.id}
        extraData={startingId}
        contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}
        ListHeaderComponent={header}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={styles.spinner} color={theme.text} />
          ) : error ? undefined : (
            <Text style={styles.empty}>No workouts yet. Create your first one!</Text>
          )
        }
        renderItem={({ item }) => (
          <View style={[styles.workout, { backgroundColor: getWorkoutColor(item.color, item.id).fill }]}>
            <View style={styles.workoutTop}>
              <View style={styles.fill}>
                <Text style={styles.workoutName}>{item.name}</Text>
                <Text style={styles.workoutNote}>
                  {item.is_temporary
                    ? 'Temporary workout in progress'
                    : item.last_completed
                      ? `Last done ${new Date(item.last_completed).toLocaleDateString(undefined, {
                          day: 'numeric',
                          month: 'short',
                        })}`
                      : 'Never done'}
                </Text>
              </View>
              {!item.is_temporary && (
                <IconButton
                  icon="edit"
                  label={`Edit ${item.name}`}
                  color="#FFFFFF"
                  style={styles.editButton}
                  onPress={() => router.push({ pathname: '/workout/[id]', params: { id: item.id } })}
                />
              )}
            </View>
            <View style={styles.workoutBottom}>
              <Text style={[styles.workoutNote, styles.fill]}>
                {plural(item.exercise_count, 'exercise')}, {plural(item.set_count, 'set')}
              </Text>
              <StyledButton
                label={item.has_active_session ? 'Continue' : 'Begin'}
                variant="onColor"
                style={styles.beginButton}
                onPress={() => begin(item.id, item.name)}
                isLoading={startingId === item.id}
                disabled={startingId !== null}
              />
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    ...shared,
    card: { ...shared.card, gap: 16 },
    header: { gap: 16 },
    titleRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingHorizontal: 4,
    },
    streakRow: {
      flexDirection: 'row' as const,
      alignItems: 'baseline' as const,
      justifyContent: 'space-between' as const,
    },
    workout: { padding: 20, borderRadius: 24, gap: 18 },
    workoutTop: { flexDirection: 'row' as const },
    workoutBottom: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 16 },
    workoutName: {
      fontFamily: font.semibold,
      fontSize: 26,
      lineHeight: 34,
      letterSpacing: -0.4,
      color: '#FFFFFF',
    },
    workoutNote: { fontFamily: font.regular, fontSize: 13, lineHeight: 20, color: '#FFFFFF' },
    editButton: { marginTop: -6, marginRight: -10 },
    beginButton: { minWidth: 104 },
  };
};
