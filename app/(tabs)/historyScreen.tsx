import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTabBarSpace } from '@/components/FloatingTabBar';
import LineIcon from '@/components/LineIcon';
import { StyledButton } from '@/components/StyledButton';
import { exportText } from '@/services/exportActions';
import { getWorkoutExports, type WorkoutExport } from '@/services/exportService';
import { deleteSession } from '@/services/workoutSessionService';
import { useSyncStatus } from '@/offline/syncStatus';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor } from '@/theme/workoutColors';

export default function HistoryScreen() {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const tabBarSpace = useTabBarSpace();
  const dataVersion = useSyncStatus((state) => state.dataVersion);
  const [sessions, setSessions] = useState<WorkoutExport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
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
      return () => {
        active = false;
      };
    }, [dataVersion])
  );

  function toggle(id: string) {
    setExpandedId((current) => (current === id ? null : id));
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
        data={sessions}
        keyExtractor={(item) => item.id}
        extraData={[expandedId, confirmId, removingId]}
        contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}
        ListHeaderComponent={
          <View style={styles.titleBlock}>
            <Text style={styles.title}>History</Text>
            <Text style={styles.note}>Your completed workouts</Text>
            {error && <Text style={styles.error}>{error}</Text>}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={styles.spinner} color={theme.text} />
          ) : error ? undefined : (
            <Text style={styles.empty}>No completed workouts yet. Finish one and it shows up here.</Text>
          )
        }
        renderItem={({ item }) => {
          const expanded = expandedId === item.id;
          const removing = removingId === item.id;
          const setCount = item.exercises.reduce((n, e) => n + e.sets.length, 0);
          const date = new Date(item.completedAt);
          const color = getWorkoutColor(item.workoutColor, item.workoutId ?? item.workoutName);
          return (
            <View style={styles.session}>
              <Pressable
                style={styles.sessionHeader}
                onPress={() => toggle(item.id)}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
              >
                <View style={[styles.date, { backgroundColor: color.fill }]}>
                  <Text style={styles.day}>{date.getDate()}</Text>
                  <Text style={styles.month}>
                    {date.toLocaleDateString(undefined, { month: 'short' })}
                  </Text>
                </View>
                <View style={styles.fill}>
                  <Text style={styles.itemTitle}>{item.workoutName}</Text>
                  <Text style={styles.note}>
                    {item.durationMin} min, {setCount} {setCount === 1 ? 'set' : 'sets'},{' '}
                    {item.totalVolume.toLocaleString()} kg
                  </Text>
                  {item.notSynced && <Text style={styles.note}>Not synced yet</Text>}
                </View>
                <View style={expanded && styles.flipped}>
                  <LineIcon name="down" color={theme.secondaryText} />
                </View>
              </Pressable>

              {expanded && (
                <View style={styles.details}>
                  <Text style={styles.note}>
                    {date.toLocaleDateString(undefined, {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </Text>
                  {item.exercises.length === 0 && <Text style={styles.note}>No sets were logged.</Text>}
                  {item.exercises.map((ex) => (
                    <View key={ex.name}>
                      <Text style={styles.label}>{ex.name}</Text>
                      {ex.sets.map((s) => (
                        <Text key={s.setNumber} style={styles.note}>
                          Set {s.setNumber}:{' '}
                          {s.weightKg > 0 ? `${s.reps} x ${s.weightKg} kg` : `${s.reps} reps`}
                        </Text>
                      ))}
                    </View>
                  ))}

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
                </View>
              )}
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const makeStyles = (theme: AppTheme) => ({
  ...sharedStyles(theme),
  session: { paddingLeft: 14, paddingRight: 20, borderRadius: 24, backgroundColor: theme.card },
  sessionHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 16,
    paddingVertical: 16,
  },
  date: { width: 52, height: 56, paddingTop: 6, borderRadius: 16, alignItems: 'center' as const },
  day: { fontFamily: font.semibold, fontSize: 22, lineHeight: 27, color: '#FFFFFF' },
  month: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: '#FFFFFF' },
  flipped: { transform: [{ rotate: '180deg' }] },
  details: { gap: 14, paddingLeft: 6, paddingBottom: 20 },
});
