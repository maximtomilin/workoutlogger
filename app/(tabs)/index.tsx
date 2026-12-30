import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTabBarSpace } from '@/components/FloatingTabBar';
import EditFolderModal from '@/components/EditFolderModal';
import FolderCard from '@/components/FolderCard';
import { StyledButton } from '@/components/StyledButton';
import WeekStrip from '@/components/WeekStrip';
import WorkoutCard from '@/components/WorkoutCard';
import { getWorkoutFolders } from '@/services/workoutFolderService';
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
import { useSettingsStore } from '@/state/useSettingsStore';
import type { WorkoutFolder, WorkoutSession } from '@/types';
import { groupWorkouts, type WorkoutGroup } from '@/types/groupWorkouts';
import { startOfWeek } from '@/types/week';
import { useSyncStatus } from '@/offline/syncStatus';
import { sharedStyles } from '@/theme/sharedStyles';
import { useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor } from '@/theme/workoutColors';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export default function HomeScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const tabBarSpace = useTabBarSpace();
  const { dataVersion, unsyncedWorkouts, syncError } = useSyncStatus();
  const [workouts, setWorkouts] = useState<WorkoutWithLastCompleted[]>([]);
  const [folders, setFolders] = useState<WorkoutFolder[]>([]);
  const [editingFolder, setEditingFolder] = useState<WorkoutFolder | 'new' | null>(null);
  const [folderChanges, setFolderChanges] = useState(0);
  const { closedFolders, toggleFolder } = useSettingsStore();
  const [thisWeek, setThisWeek] = useState<WorkoutSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [beginError, setBeginError] = useState<string | null>(null);
  const [streak, setStreak] = useState<StreakSummary | null>(null);
  const [streakError, setStreakError] = useState<string | null>(null);

  // Reload every time the screen comes into focus (e.g. after saving a workout), a sync finishes
  // or a folder changes
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        getWorkoutsWithLastCompleted(),
        getWorkoutFolders(),
        getSessionsCompletedSince(startOfWeek()),
      ])
        .then(([allWorkouts, allFolders, sessions]) => {
          if (!active) return;
          setWorkouts(allWorkouts);
          setFolders(allFolders);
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
    }, [dataVersion, folderChanges])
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

  // A temporary workout in progress comes first, then the folders, then the other workouts
  const { groups, loose } = groupWorkouts(workouts, folders);
  const rows: (WorkoutGroup<WorkoutWithLastCompleted> | WorkoutWithLastCompleted)[] = [
    ...loose.filter((w) => w.is_temporary),
    ...groups,
    ...loose.filter((w) => !w.is_temporary),
  ];

  const renderWorkout = (item: WorkoutWithLastCompleted) => (
    <WorkoutCard
      key={item.id}
      name={item.name}
      color={getWorkoutColor(item.color, item.id).fill}
      note={
        item.is_temporary
          ? 'Temporary workout in progress'
          : item.last_completed
            ? `Last done ${new Date(item.last_completed).toLocaleDateString(undefined, {
                day: 'numeric',
                month: 'short',
              })}`
            : 'Never done'
      }
      exerciseCount={item.exercise_count}
      setCount={item.set_count}
      onEdit={
        item.is_temporary
          ? undefined
          : () => router.push({ pathname: '/workout/[id]', params: { id: item.id } })
      }
      action={{
        label: item.has_active_session ? 'Continue' : 'Begin',
        onPress: () => begin(item.id, item.name),
        isLoading: startingId === item.id,
        disabled: startingId !== null,
      }}
    />
  );

  const renderFolder = ({ folder, workouts: inside }: WorkoutGroup<WorkoutWithLastCompleted>) => (
    <FolderCard
      name={folder.name}
      note={
        plural(inside.length, 'workout') +
        (inside.some((w) => w.has_active_session) ? ', one in progress' : '')
      }
      colors={inside.map((w) => getWorkoutColor(w.color, w.id).fill)}
      open={!closedFolders.includes(folder.id)}
      onToggle={() => toggleFolder(folder.id)}
      onEdit={() => setEditingFolder(folder)}
    >
      {inside.length > 0 ? (
        inside.map(renderWorkout)
      ) : (
        <Text style={styles.empty}>This folder is empty. Tap the pencil to add workouts.</Text>
      )}
    </FolderCard>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={rows}
        keyExtractor={(row) => ('folder' in row ? row.folder.id : row.id)}
        extraData={[startingId, closedFolders]}
        contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}
        ListHeaderComponent={header}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={styles.spinner} color={theme.text} />
          ) : error ? undefined : (
            <Text style={styles.empty}>No workouts yet. Create your first one!</Text>
          )
        }
        ListFooterComponent={
          rows.length > 0 ? (
            <StyledButton
              label="New folder"
              variant="secondary"
              onPress={() => setEditingFolder('new')}
            />
          ) : undefined
        }
        renderItem={({ item }) => ('folder' in item ? renderFolder(item) : renderWorkout(item))}
      />
      <EditFolderModal
        target={editingFolder}
        workouts={workouts.filter((w) => !w.is_temporary)}
        folders={folders}
        onClose={() => setEditingFolder(null)}
        onChanged={() => setFolderChanges((n) => n + 1)}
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
  };
};
