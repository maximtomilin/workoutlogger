import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  getWorkoutsWithLastCompleted,
  type WorkoutWithLastCompleted,
} from '@/services/workoutService';
import { getActiveSession, startSession } from '@/services/workoutSessionService';
import { getMyStreak } from '@/services/streakService';
import { getMyDisplayName } from '@/services/profileService';
import { useSyncStatus } from '@/offline/syncStatus';
import { useAuthStore } from '@/state/useAuthStore';
import { useAppStyles, useAppTheme } from '@/theme/useAppTheme';

export default function HomeScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const theme = useAppTheme();
  const styles = useAppStyles(baseStyles);
  const { dataVersion, unsyncedWorkouts, syncError } = useSyncStatus();
  const [workouts, setWorkouts] = useState<WorkoutWithLastCompleted[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [beginError, setBeginError] = useState<string | null>(null);
  const [streak, setStreak] = useState<number | null>(null);
  const [streakError, setStreakError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [displayNameError, setDisplayNameError] = useState<string | null>(null);

  // Reload every time the screen comes into focus (e.g. after saving a workout) or a sync finishes
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getWorkoutsWithLastCompleted()
        .then((data) => {
          if (!active) return;
          setWorkouts(data);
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
          setStreak(current.streak_count);
          setStreakError(null);
        })
        .catch((e: unknown) => {
          if (active) {
            setStreakError(e instanceof Error ? e.message : 'Could not load your streak.');
          }
        });
      getMyDisplayName()
        .then((name) => {
          if (!active) return;
          setDisplayName(name);
          setDisplayNameError(null);
        })
        .catch((e: unknown) => {
          if (active) {
            setDisplayNameError(e instanceof Error ? e.message : 'Could not load your screen name.');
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

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerInfo}>
          <Text style={styles.title}>Workouts</Text>
          {(displayName || user?.email) && (
            <Text style={styles.email}>{displayName ?? user?.email}</Text>
          )}
        </View>
      </View>

      <Pressable style={styles.primaryButton} onPress={() => router.push('/workout')}>
        <Text style={styles.primaryButtonText}>+ New workout</Text>
      </Pressable>

      {unsyncedWorkouts > 0 && (
        <Text style={styles.syncNote}>
          {unsyncedWorkouts === 1 ? '1 workout' : `${unsyncedWorkouts} workouts`} not synced yet.{' '}
          {syncError
            ? `Saved on this phone, but the upload failed: ${syncError}`
            : 'Saved on this phone and uploaded when you have a connection.'}
        </Text>
      )}
      {beginError && <Text style={styles.error}>{beginError}</Text>}
      {streakError && <Text style={styles.error}>Could not load streak: {streakError}</Text>}
      {displayNameError && (
        <Text style={styles.error}>Could not load screen name: {displayNameError}</Text>
      )}

      {loading ? (
        <ActivityIndicator style={styles.center} color={theme.accent} />
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : (
        <FlatList
          data={workouts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, streak !== null && styles.streakList]}
          ListEmptyComponent={
            <Text style={styles.empty}>No workouts yet. Create your first one!</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardInfo}>
                <Text style={styles.cardTitle}>
                  {item.name}
                  {item.is_temporary ? ' · Temporary' : ''}
                </Text>
                <Text style={styles.cardSub}>
                  {item.is_temporary && item.has_active_session
                    ? 'Temporary workout in progress'
                    : item.last_completed
                    ? `Last done ${new Date(item.last_completed).toLocaleDateString()}`
                    : 'Never done'}
                </Text>
              </View>
              {!item.is_temporary && (
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/workout/[id]', params: { id: item.id } })
                  }
                  hitSlop={8}
                >
                  <Text style={styles.editText}>Edit</Text>
                </Pressable>
              )}
              <Pressable
                style={[styles.beginButton, startingId === item.id && styles.disabled]}
                onPress={() => begin(item.id, item.name)}
                disabled={startingId !== null}
              >
                {startingId === item.id ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.beginButtonText}>
                    {item.has_active_session ? 'Continue' : 'Begin'}
                  </Text>
                )}
              </Pressable>
            </View>
          )}
        />
      )}
      {streak !== null && (
        <View
          pointerEvents="none"
          style={[styles.streakBadge, streak >= 5 && styles.streakBadgeOnFire]}
          accessible
          accessibilityRole="text"
          accessibilityLabel={`Current workout streak: ${streak} days`}
        >
          {streak >= 5 && <Text style={styles.streakFlame}>🔥</Text>}
          <Text style={styles.streakCount}>{streak}</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#fff', width: '100%', maxWidth: 520, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  headerInfo: { flex: 1 },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 16 },
  email: { color: '#666', marginTop: -12 },
  primaryButton: {
    backgroundColor: '#111',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 20,
  },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  center: { marginTop: 40 },
  list: { gap: 12 },
  streakList: { paddingBottom: 92 },
  empty: { textAlign: 'center', color: '#888', marginTop: 40 },
  error: { color: '#444', marginBottom: 12 },
  syncNote: { color: '#666', fontSize: 13, lineHeight: 18, marginBottom: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#f3f3f3',
    gap: 12,
  },
  cardInfo: { flex: 1 },
  cardTitle: { fontSize: 18, fontWeight: '600' },
  cardSub: { color: '#666', marginTop: 4 },
  beginButton: {
    backgroundColor: '#111',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    minWidth: 80,
    alignItems: 'center',
  },
  beginButtonText: { color: '#fff', fontWeight: '600' },
  editText: { color: '#0a84ff', fontWeight: '600' },
  streakBadge: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#333',
    elevation: 4,
  },
  streakBadgeOnFire: { backgroundColor: '#f97316' },
  streakFlame: { fontSize: 16, position: 'absolute', top: -5, right: -2 },
  streakCount: { color: '#fff', fontSize: 22, fontWeight: '700' },
  disabled: { opacity: 0.5 },
});