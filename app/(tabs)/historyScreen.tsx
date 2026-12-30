import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTabBarSpace } from '@/components/FloatingTabBar';
import HistoryCard from '@/components/HistoryCard';
import HistoryDetails from '@/components/HistoryDetails';
import MonthCalendar from '@/components/MonthCalendar';
import ProgressView from '@/components/ProgressView';
import SegmentedSwitch from '@/components/SegmentedSwitch';
import { StyledButton } from '@/components/StyledButton';
import { exportText } from '@/services/exportActions';
import { getWorkoutExports, type WorkoutExport } from '@/services/exportService';
import { getMyStreak } from '@/services/streakService';
import { toHistory, type HistoryEntry } from '@/services/trainingStats';
import { deleteSession } from '@/services/workoutSessionService';
import { useSyncStatus } from '@/offline/syncStatus';
import { sharedStyles } from '@/theme/sharedStyles';
import { useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { useReducedMotion } from '@/theme/useReducedMotion';
import { getWorkoutColor } from '@/theme/workoutColors';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

// Months are counted from year 0, so the previous month is always one less
const monthOf = (date: Date) => date.getFullYear() * 12 + date.getMonth();
const workoutKey = (entry: HistoryEntry) => entry.workoutId ?? entry.workoutName;
const colorOf = (entry: HistoryEntry) => getWorkoutColor(entry.workoutColor, workoutKey(entry)).fill;

export default function HistoryScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const tabBarSpace = useTabBarSpace();
  const dataVersion = useSyncStatus((state) => state.dataVersion);
  const [sessions, setSessions] = useState<WorkoutExport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [goal, setGoal] = useState<number | null>(null);
  const [view, setView] = useState<'workouts' | 'progress'>('workouts');
  const [pickedMonth, setPickedMonth] = useState<number | null>(null);
  const [filter, setFilter] = useState<{ key: string; name: string; color: string } | null>(null);
  // undefined until something is tapped: the latest workout is open then
  const [pickedId, setExpandedId] = useState<string | null | undefined>(undefined);
  const [scrollTarget, setScrollTarget] = useState<{ id: string } | null>(null);
  const list = useRef<FlatList<HistoryEntry>>(null);
  const reducedMotion = useReducedMotion();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Tab screens stay mounted, so reload whenever the tab is focused
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getWorkoutExports()
        .then((data) => {
          if (!active) return;
          setSessions(data);
          setError(null);
        })
        .catch((e: unknown) => {
          if (active) setError(e instanceof Error ? e.message : 'Failed to load history');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      // Without a goal the progress view only leaves out the goal line
      getMyStreak()
        .then((streak) => {
          if (active) setGoal(streak.weekly_goal);
        })
        .catch((e: unknown) => console.warn('Could not load the weekly goal', e));
      return () => {
        active = false;
      };
    }, [dataVersion])
  );

  const history = useMemo(() => toHistory(sessions), [sessions]);
  const expandedId = pickedId === undefined ? history[0]?.id : pickedId;

  const months = history.map((entry) => monthOf(new Date(entry.completedAt)));
  const thisMonth = monthOf(new Date());
  const latestMonth = months[0] ?? thisMonth;
  const month = pickedMonth ?? latestMonth;
  const inMonth = history.filter((_, i) => months[i] === month);
  const shown = filter ? inMonth.filter((entry) => workoutKey(entry) === filter.key) : inMonth;
  const recordCount = shown.reduce((n, entry) => n + entry.records.length, 0);

  // The workouts of this month, plus the picked one so that it can always be turned off
  const filters = new Map(filter ? [[filter.key, filter]] : []);
  for (const entry of inMonth) {
    const key = workoutKey(entry);
    if (!filters.has(key)) filters.set(key, { key, name: entry.workoutName, color: colorOf(entry) });
  }
  const filterOptions = [...filters.values()].sort((a, b) => a.name.localeCompare(b.name));

  // Waits a moment, because opening one workout and closing another moves the list
  useEffect(() => {
    if (!scrollTarget) return;
    const timer = setTimeout(() => {
      const index = shown.findIndex((entry) => entry.id === scrollTarget.id);
      if (index >= 0) {
        list.current?.scrollToIndex({ index, viewOffset: 16, animated: !reducedMotion });
      }
    }, 100);
    return () => clearTimeout(timer);
    // Only a tap on the calendar scrolls, not a change of the list
  }, [scrollTarget]);

  function openFromCalendar(id: string) {
    setExpandedId(id);
    setConfirmId(null);
    setScrollTarget({ id });
  }

  const openExercise = (id: string) => router.push({ pathname: '/exercise/[id]', params: { id } });

  function toggle(id: string) {
    setExpandedId(expandedId === id ? null : id);
    setConfirmId(null);
  }

  async function exportSession(session: WorkoutExport) {
    setError(null);
    try {
      await exportText(session);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.');
    }
  }

  async function removeSession(id: string) {
    setRemovingId(id);
    setError(null);
    try {
      await deleteSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      setExpandedId(null);
      setConfirmId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove workout.');
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        ref={list}
        data={view === 'workouts' ? shown : []}
        // A whole month at once, so the calendar can scroll to any workout
        initialNumToRender={31}
        onScrollToIndexFailed={({ index, averageItemLength }) =>
          list.current?.scrollToOffset({ offset: index * averageItemLength, animated: !reducedMotion })
        }
        keyExtractor={(item) => item.id}
        extraData={[expandedId, confirmId, removingId]}
        contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleBlock}>
              <Text style={styles.title}>History</Text>
              {error && <Text style={styles.error}>{error}</Text>}
            </View>
            {history.length > 0 && (
              <SegmentedSwitch
                accessibilityLabel="What to show"
                options={[
                  { value: 'workouts', label: 'Workouts' },
                  { value: 'progress', label: 'Progress' },
                ]}
                value={view}
                onChange={setView}
              />
            )}
            {history.length > 0 && view === 'progress' && (
              <ProgressView history={history} goal={goal} onPressExercise={openExercise} />
            )}
            {history.length > 0 && view === 'workouts' && (
              <>
                <MonthCalendar
                  month={new Date(Math.floor(month / 12), month % 12, 1)}
                  note={`${plural(shown.length, 'workout')}, ${plural(recordCount, 'record')}`}
                  workouts={shown.map((entry) => ({
                    id: entry.id,
                    name: entry.workoutName,
                    date: new Date(entry.completedAt),
                    color: colorOf(entry),
                    hasRecord: entry.records.length > 0,
                  }))}
                  onPressWorkout={openFromCalendar}
                  onPrevious={
                    month > months[months.length - 1] ? () => setPickedMonth(month - 1) : undefined
                  }
                  onNext={
                    month < Math.max(thisMonth, latestMonth) ? () => setPickedMonth(month + 1) : undefined
                  }
                />
                {(filter || filterOptions.length > 1) && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.filterScroll}
                    contentContainerStyle={styles.filters}
                    accessibilityRole="radiogroup"
                    accessibilityLabel="Filter by workout"
                  >
                    {[null, ...filterOptions].map((option) => {
                      const selected = option?.key === filter?.key;
                      return (
                        <Pressable
                          key={option?.key ?? 'all'}
                          style={[styles.filter, selected && styles.filterOn]}
                          onPress={() => setFilter(option)}
                          accessibilityRole="radio"
                          aria-checked={selected}
                        >
                          {option && <View style={[styles.dot, { backgroundColor: option.color }]} />}
                          <Text style={[styles.label, selected && styles.filterOnText]}>
                            {option?.name ?? 'All'}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={styles.spinner} color={theme.text} />
          ) : error || view === 'progress' ? undefined : (
            <Text style={styles.empty}>
              {history.length === 0
                ? 'No completed workouts yet. Finish one and it shows up here.'
                : 'No workouts this month.'}
            </Text>
          )
        }
        renderItem={({ item }) => {
          const expanded = expandedId === item.id;
          const removing = removingId === item.id;
          const setCount = item.exercises.reduce((n, e) => n + e.sets.length, 0);
          const date = new Date(item.completedAt);
          return (
            <HistoryCard
              name={item.workoutName}
              color={colorOf(item)}
              date={date}
              durationMin={item.durationMin}
              setCount={setCount}
              totalVolume={item.totalVolume}
              records={
                item.records.length === 0
                  ? undefined
                  : item.records.length === 1
                    ? `Record: ${item.records[0].name}`
                    : `${item.records.length} new records`
              }
              notSynced={item.notSynced}
              expanded={expanded}
              onToggle={() => toggle(item.id)}
            >
              <Text style={styles.note}>
                {date.toLocaleDateString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </Text>
              <HistoryDetails entry={item} onPressExercise={openExercise} />

              {confirmId === item.id ? (
                <>
                  <Text style={styles.body}>
                    Remove this workout from your history? This can't be undone.
                  </Text>
                  <View style={styles.row}>
                    <StyledButton
                      label="Cancel"
                      variant="secondary"
                      style={styles.fill}
                      onPress={() => setConfirmId(null)}
                      disabled={removing}
                    />
                    <StyledButton
                      label="Yes, remove"
                      color={theme.dangerFill}
                      style={styles.fill}
                      onPress={() => removeSession(item.id)}
                      isLoading={removing}
                    />
                  </View>
                </>
              ) : (
                <View style={styles.row}>
                  <StyledButton
                    label="Export"
                    variant="secondary"
                    style={styles.fill}
                    onPress={() => exportSession(item)}
                  />
                  <StyledButton
                    label="Remove"
                    variant="danger"
                    style={styles.fill}
                    onPress={() => setConfirmId(item.id)}
                  />
                </View>
              )}
            </HistoryCard>
          );
        }}
      />
    </SafeAreaView>
  );
}


const makeStyles = (theme: AppTheme) => ({
  ...sharedStyles(theme),
  header: { gap: 16 },
  // The buttons may scroll to the edge of the screen
  filterScroll: { marginHorizontal: -16 },
  filters: { gap: 8, paddingHorizontal: 16 },
  filter: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 7,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: theme.card,
  },
  filterOn: { backgroundColor: theme.primary },
  filterOnText: { color: theme.primaryText },
  dot: { width: 13, height: 13, borderRadius: 7, borderWidth: 1.5, borderColor: theme.card },
});
