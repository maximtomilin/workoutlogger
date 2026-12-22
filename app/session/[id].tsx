import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import ExercisePicker from '@/components/ExercisePicker';
import IconButton from '@/components/IconButton';
import LineIcon from '@/components/LineIcon';
import { StyledButton } from '@/components/StyledButton';
import {
  deleteSet,
  getLastSetsForExercise,
  getSetsForSession,
  logSet,
  updateSet,
} from '@/services/loggedSetService';
import {
  getSessionExerciseSwaps,
  getWorkoutExercises,
  stageSessionExerciseSwap,
} from '@/services/workoutExerciseService';
import { getWorkout } from '@/services/workoutService';
import { formatRestDuration } from '@/types/restTimer';
import {
  cancelActiveSession,
  completeSession,
  getSession,
} from '@/services/workoutSessionService';
import {
  DEFAULT_TARGET_SETS,
  type Exercise,
  type LoggedSet,
  type WorkoutExerciseWithExercise,
} from '@/types';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor, type WorkoutColor } from '@/theme/workoutColors';

type SavedValues = { reps: string; weight: string };

type SetRow = {
  key: string;
  setNumber: number; // fixed once created, so it matches the DB row
  reps: string;
  weight: string;
  loggedId: string | null; // set once saved to the database
  saved: SavedValues | null; // what is currently stored, used to detect edits
};

type RestTimer = { endsAt: number; setNumber: number };

type ExerciseState = {
  item: WorkoutExerciseWithExercise;
  rows: SetRow[];
  last: LoggedSet[]; // sets from the previous session
  originalExercise: Exercise;
};

function emptyRow(exerciseId: string, setNumber: number): SetRow {
  return {
    key: `new-${exerciseId}-${setNumber}`,
    setNumber,
    reps: '',
    weight: '',
    loggedId: null,
    saved: null,
  };
}

type SetInputProps = {
  value: string;
  label: string; // read out by screen readers
  placeholder: string;
  keyboardType: 'decimal-pad' | 'number-pad';
  done: boolean;
  focused: boolean;
  onChangeText: (text: string) => void;
  onFocus: () => void;
  onBlur: () => void;
};

function SetInput({ label, done, focused, ...props }: SetInputProps) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);

  return (
    <TextInput
      {...props}
      style={[styles.setInput, done && styles.setInputDone, focused && styles.setInputFocused]}
      placeholderTextColor={theme.disabledText}
      selectTextOnFocus
      accessibilityLabel={label}
    />
  );
}

// Soft suggestion, never enforced: shown when the last set of the previous session
// reached the top of the rep range. It disappears once you log a heavier weight.
function ProgressionHint({
  item,
  rows,
  last,
}: {
  item: WorkoutExerciseWithExercise;
  rows: SetRow[];
  last: LoggedSet[];
}) {
  const styles = useAppStyles(makeStyles);
  const prev = last[last.length - 1];
  if (item.rep_max === null || !prev || prev.reps < item.rep_max) return null;

  const prevWeight = Number(prev.weight_kg);
  const increased = rows.some(
    (r) => r.loggedId !== null && parseFloat(r.weight.replace(',', '.')) > prevWeight
  );
  if (increased) return null;

  return (
    <Text style={[styles.note, styles.progress]}>
      Last time you hit {prev.reps} reps on your last set
      {prevWeight > 0 ? ` at ${prevWeight} kg` : ''}. You can go up in weight this time, or stay
      where you are.
    </Text>
  );
}

export default function SessionScreen() {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [workoutName, setWorkoutName] = useState('Workout');
  const [color, setColor] = useState<WorkoutColor | null>(null);
  const [exercises, setExercises] = useState<ExerciseState[]>([]);
  const [loading, setLoading] = useState(true);
  const [finishing, setFinishing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingFinish, setConfirmingFinish] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  const [swappingExercise, setSwappingExercise] = useState<ExerciseState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restTimerEnabled, setRestTimerEnabled] = useState(false);
  const [restTimerSeconds, setRestTimerSeconds] = useState(60);
  const [restTimers, setRestTimers] = useState<Record<string, RestTimer>>({});
  const [timerNow, setTimerNow] = useState(Date.now());
  const hasRunningTimer = Object.values(restTimers).some((timer) => timer.endsAt > timerNow);

  useEffect(() => {
    if (!hasRunningTimer) return;
    const interval = setInterval(() => setTimerNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [hasRunningTimer]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await getSession(id);
        if (!session.workout_id) throw new Error('This workout no longer exists.');

        const [workout, items, logged, stagedSwaps] = await Promise.all([
          getWorkout(session.workout_id),
          getWorkoutExercises(session.workout_id),
          getSetsForSession(id),
          getSessionExerciseSwaps(id),
        ]);
        const stagedByItem = new Map(stagedSwaps.map((swap) => [swap.workout_exercise_id, swap]));
        const sessionItems = items.map((item) => {
          const staged = stagedByItem.get(item.id);
          return staged
            ? {
                ...item,
                exercise_id: staged.replacement_exercise_id,
                exercise: staged.exercise,
              }
            : item;
        });
        const lasts = await Promise.all(
          sessionItems.map((i) => getLastSetsForExercise(i.exercise_id, id))
        );

        const states: ExerciseState[] = sessionItems.map((item, idx) => {
          const rows: SetRow[] = logged
            .filter((s) => s.exercise_id === item.exercise_id)
            .map((s) => ({
              key: s.id,
              setNumber: s.set_number,
              reps: String(s.reps),
              weight: String(s.weight_kg),
              loggedId: s.id,
              saved: { reps: String(s.reps), weight: String(s.weight_kg) },
            }));
          // Pad with empty rows up to the planned number of sets
          const target = item.target_sets ?? DEFAULT_TARGET_SETS;
          let next = rows.reduce((max, r) => Math.max(max, r.setNumber), 0) + 1;
          while (rows.length < target) {
            rows.push(emptyRow(item.exercise_id, next++));
          }
          return {
            item,
            rows,
            last: lasts[idx],
            originalExercise: items[idx].original_exercise ?? items[idx].exercise,
          };
        });

        if (!active) return;
        setWorkoutName(session.workout_name || workout.name);
        setColor(getWorkoutColor(workout.color, workout.id));
        setRestTimerEnabled(workout.rest_timer_enabled === true);
        setRestTimerSeconds(workout.rest_timer_seconds ?? 60);
        setExercises(states);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Failed to load workout.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  function patchRow(exerciseId: string, key: string, changes: Partial<SetRow>) {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.item.exercise_id !== exerciseId
          ? ex
          : { ...ex, rows: ex.rows.map((r) => (r.key === key ? { ...r, ...changes } : r)) }
      )
    );
  }

  function addRow(exerciseId: string) {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.item.exercise_id !== exerciseId) return ex;
        const next = ex.rows.reduce((max, r) => Math.max(max, r.setNumber), 0) + 1;
        return { ...ex, rows: [...ex.rows, emptyRow(exerciseId, next)] };
      })
    );
  }

  function removeRow(exerciseId: string, key: string) {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.item.exercise_id !== exerciseId
          ? ex
          : { ...ex, rows: ex.rows.filter((r) => r.key !== key) }
      )
    );
  }

  async function swapTo(state: ExerciseState, replacement: Exercise) {
    if (state.rows.some((row) => row.loggedId !== null)) {
      throw new Error("Undo this exercise's logged sets before swapping it.");
    }
    if (replacement.muscle_target !== state.item.exercise.muscle_target) {
      throw new Error('Choose an exercise that targets the same muscle group.');
    }

    const last = await getLastSetsForExercise(replacement.id, id);
    await stageSessionExerciseSwap(id, state.item.id, replacement.id);
    const target = state.item.target_sets ?? DEFAULT_TARGET_SETS;
    const rows = Array.from({ length: target }, (_, index) =>
      emptyRow(replacement.id, index + 1)
    );
    setExercises((prev) =>
      prev.map((current) =>
        current.item.id === state.item.id
          ? {
              ...current,
              item: { ...current.item, exercise_id: replacement.id, exercise: replacement },
              rows,
              last,
            }
          : current
      )
    );
    setError(null);
  }

  // Tapping the checkmark saves the set. Empty fields reuse last session's values.
  // Tapping it again undoes the set.
  async function toggleSet(
    exerciseId: string,
    exerciseKey: string,
    row: SetRow,
    prev: LoggedSet | undefined
  ) {
    setError(null);
    try {
      if (row.loggedId) {
        await deleteSet(row.loggedId);
        patchRow(exerciseId, row.key, { loggedId: null, saved: null });
        setRestTimers((current) => {
          if (current[exerciseKey]?.setNumber !== row.setNumber) return current;
          const next = { ...current };
          delete next[exerciseKey];
          return next;
        });
        return;
      }

      const repsText = row.reps.trim() !== '' ? row.reps : prev ? String(prev.reps) : '';
      const reps = parseInt(repsText, 10);
      if (Number.isNaN(reps) || reps <= 0) {
        setError('Enter the number of reps first.');
        return;
      }
      const weightText = row.weight.trim() !== '' ? row.weight : prev ? String(prev.weight_kg) : '';
      const parsedWeight = parseFloat(weightText.replace(',', '.'));
      const weight = Number.isNaN(parsedWeight) ? 0 : parsedWeight;

      const saved = await logSet({
        session_id: id,
        exercise_id: exerciseId,
        set_number: row.setNumber,
        reps,
        weight_kg: weight,
      });
      // Show the values that were actually saved, including any reused ones
      patchRow(exerciseId, row.key, {
        loggedId: saved.id,
        reps: String(reps),
        weight: String(weight),
        saved: { reps: String(reps), weight: String(weight) },
      });
      if (restTimerEnabled) {
        setTimerNow(Date.now());
        setRestTimers((current) => ({
          ...current,
          [exerciseKey]: {
            endsAt: Date.now() + restTimerSeconds * 1000,
            setNumber: row.setNumber,
          },
        }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save set.');
    }
  }

  // Editing a set that is already saved: update it when the field loses focus.
  // An emptied field keeps its saved value.
  async function saveEdit(exerciseId: string, row: SetRow) {
    if (!row.loggedId || !row.saved) return;
    const repsText = row.reps.trim() !== '' ? row.reps : row.saved.reps;
    const weightText = row.weight.trim() !== '' ? row.weight : row.saved.weight;
    if (repsText === row.saved.reps && weightText === row.saved.weight) {
      patchRow(exerciseId, row.key, { reps: repsText, weight: weightText });
      return;
    }

    const reps = parseInt(repsText, 10);
    const weight = parseFloat(weightText.replace(',', '.'));
    if (Number.isNaN(reps) || reps <= 0 || Number.isNaN(weight) || weight < 0) {
      patchRow(exerciseId, row.key, { reps: row.saved.reps, weight: row.saved.weight });
      setError('Reps and weight must be valid numbers.');
      return;
    }
    try {
      await updateSet(row.loggedId, { reps, weight_kg: weight });
      patchRow(exerciseId, row.key, {
        reps: String(reps),
        weight: String(weight),
        saved: { reps: String(reps), weight: String(weight) },
      });
    } catch (e) {
      patchRow(exerciseId, row.key, { reps: row.saved.reps, weight: row.saved.weight });
      setError(e instanceof Error ? e.message : 'Could not update set.');
    }
  }

  function requestFinish() {
    const incomplete = exercises.filter((state) => {
      const targetSets = state.item.target_sets ?? DEFAULT_TARGET_SETS;
      const completedSets = state.rows.filter((row) => row.loggedId !== null).length;
      return completedSets < targetSets;
    });

    if (incomplete.length > 0) {
      setConfirmingFinish(true);
      return;
    }

    finish();
  }

  function requestCancel() {
    const hasLoggedSets = exercises.some((state) =>
      state.rows.some((row) => row.loggedId !== null)
    );

    if (hasLoggedSets) {
      setConfirmingCancel(true);
      return;
    }

    cancel();
  }

  async function finish() {
    setFinishing(true);
    setError(null);
    try {
      await completeSession(id);
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not finish workout.');
      setFinishing(false);
    }
  }

  async function cancel() {
    setCancelling(true);
    setError(null);
    try {
      await cancelActiveSession(id);
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not cancel workout.');
      setCancelling(false);
    }
  }

  const countDone = (rows: SetRow[]) => rows.filter((row) => row.loggedId !== null).length;
  const totalSets = exercises.reduce((n, state) => n + state.rows.length, 0);
  const doneSets = exercises.reduce((n, state) => n + countDone(state.rows), 0);
  // Neutral until the workout is loaded, so the header doesn't flash another color
  const accent = color?.fill ?? theme.secondaryText;
  const busy = finishing || cancelling;

  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      <SafeAreaView style={[styles.header, { backgroundColor: accent }]} edges={['top']}>
        <View style={styles.headerContent}>
          <View style={styles.headerRow}>
            <IconButton
              icon="back"
              label="Back"
              color="#FFFFFF"
              size={24}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            />
            <Text style={styles.headerTitle} numberOfLines={1}>
              {workoutName}
            </Text>
            {totalSets > 0 && (
              <Text style={styles.headerCount}>
                {doneSets} of {totalSets} sets
              </Text>
            )}
          </View>
          {totalSets > 0 && (
            <View style={styles.segments}>
              {exercises
                .filter((state) => state.rows.length > 0)
                .map(({ item, rows }) => (
                  <View key={item.id} style={[styles.segment, { flex: rows.length }]}>
                    <View
                      style={[
                        styles.segmentDone,
                        { width: `${(countDone(rows) / rows.length) * 100}%` },
                      ]}
                    />
                  </View>
                ))}
            </View>
          )}
        </View>
      </SafeAreaView>

      {error && (
        <Text style={styles.errorBar} accessibilityRole="alert">
          {error}
        </Text>
      )}

      {loading ? (
        <ActivityIndicator style={styles.spinner} color={theme.text} />
      ) : (
        <SafeAreaView style={styles.screen} edges={['bottom']}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={[styles.note, styles.titleBlock]}>
              Grey numbers are from your last session. They are used if you leave a field empty when
              you check off a set.
            </Text>

            {exercises.length === 0 && !error && (
              <Text style={styles.empty}>This workout has no exercises.</Text>
            )}

            {exercises.map((state) => {
              const { item, rows, last, originalExercise } = state;
              const hasLoggedSets = countDone(rows) > 0;
              const isOriginal = item.exercise_id === originalExercise.id;
              const restTimer = restTimers[item.id];
              const restRemaining =
                restTimer === undefined
                  ? null
                  : Math.max(0, Math.ceil((restTimer.endsAt - timerNow) / 1000));
              return (
                <View key={item.id} style={styles.card}>
                  <View style={styles.row}>
                    <View style={styles.fill}>
                      <Text style={styles.itemTitle}>{item.exercise.name}</Text>
                      <Text style={styles.note}>
                        {item.exercise.muscle_target}
                        {item.rep_min !== null && item.rep_max !== null
                          ? `, ${item.rep_min} to ${item.rep_max} reps`
                          : ''}
                      </Text>
                    </View>
                    {restRemaining !== null && (
                      <View
                        style={[
                          styles.rest,
                          { backgroundColor: restRemaining > 0 ? accent : theme.field },
                        ]}
                      >
                        <Text style={[styles.restText, restRemaining === 0 && { color: theme.text }]}>
                          {restRemaining > 0 ? `Rest ${formatRestDuration(restRemaining)}` : 'Rest done'}
                        </Text>
                      </View>
                    )}
                    {/* A swap would lose logged sets, so it is only offered before the first one */}
                    {!hasLoggedSets && restRemaining === null && (
                      <StyledButton
                        label={isOriginal ? 'Swap' : 'Swap back'}
                        variant="secondary"
                        style={styles.swap}
                        onPress={() => {
                          if (isOriginal) {
                            setSwappingExercise(state);
                          } else {
                            swapTo(state, originalExercise).catch((e: unknown) =>
                              setError(e instanceof Error ? e.message : 'Could not swap exercise.')
                            );
                          }
                        }}
                      />
                    )}
                  </View>
                  <ProgressionHint item={item} rows={rows} last={last} />

                  <View style={styles.setRow}>
                    <Text style={[styles.columnTitle, styles.setNumber]}>Set</Text>
                    <Text style={[styles.columnTitle, styles.fill]}>kg</Text>
                    <Text style={[styles.columnTitle, styles.fill]}>Reps</Text>
                    <View style={styles.actions} />
                  </View>

                  {rows.map((row) => {
                    const prev = last.find((s) => s.set_number === row.setNumber);
                    const done = row.loggedId !== null;
                    const weightKey = `${row.key}-weight`;
                    const repsKey = `${row.key}-reps`;
                    return (
                      <View key={row.key} style={styles.setRow}>
                        <Text style={[styles.label, styles.setNumber]}>{row.setNumber}</Text>
                        <SetInput
                          value={row.weight}
                          label={`Set ${row.setNumber}, weight in kg`}
                          placeholder={prev ? String(prev.weight_kg) : '0'}
                          keyboardType="decimal-pad"
                          done={done}
                          focused={focused === weightKey}
                          onChangeText={(t) => patchRow(item.exercise_id, row.key, { weight: t })}
                          onFocus={() => setFocused(weightKey)}
                          onBlur={() => {
                            setFocused(null);
                            saveEdit(item.exercise_id, row);
                          }}
                        />
                        <SetInput
                          value={row.reps}
                          label={`Set ${row.setNumber}, reps`}
                          placeholder={prev ? String(prev.reps) : '0'}
                          keyboardType="number-pad"
                          done={done}
                          focused={focused === repsKey}
                          onChangeText={(t) => patchRow(item.exercise_id, row.key, { reps: t })}
                          onFocus={() => setFocused(repsKey)}
                          onBlur={() => {
                            setFocused(null);
                            saveEdit(item.exercise_id, row);
                          }}
                        />
                        <View style={styles.actions}>
                          <Pressable
                            style={[
                              styles.check,
                              done && { borderWidth: 0, backgroundColor: accent },
                            ]}
                            onPress={() => toggleSet(item.exercise_id, item.id, row, prev)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: done }}
                            accessibilityLabel={`Set ${row.setNumber} done`}
                          >
                            <LineIcon
                              name="check"
                              color={done ? '#FFFFFF' : theme.secondaryText}
                              size={22}
                              strokeWidth={done ? 2 : 1.6}
                            />
                          </Pressable>
                          <View style={styles.removeSlot}>
                            {!done && (
                              <IconButton
                                icon="close"
                                label={`Remove set ${row.setNumber}`}
                                size={16}
                                style={styles.remove}
                                onPress={() => removeRow(item.exercise_id, row.key)}
                              />
                            )}
                          </View>
                        </View>
                      </View>
                    );
                  })}

                  <StyledButton label="Add set" variant="plain" onPress={() => addRow(item.exercise_id)} />
                </View>
              );
            })}

            {confirmingFinish ? (
              <View style={styles.card}>
                <Text style={styles.body}>
                  Some exercises haven't been completed. Go back to your workout or finish anyway?
                </Text>
                <StyledButton
                  label="Back to workout"
                  variant="secondary"
                  onPress={() => setConfirmingFinish(false)}
                  disabled={busy}
                />
                <StyledButton
                  label="Finish anyway"
                  onPress={finish}
                  isLoading={finishing}
                  disabled={busy}
                />
              </View>
            ) : confirmingCancel ? (
              <View style={styles.card}>
                <Text style={styles.body}>
                  You have already logged sets in this workout. Are you sure you want to cancel?
                </Text>
                <StyledButton
                  label="Keep working out"
                  variant="secondary"
                  onPress={() => setConfirmingCancel(false)}
                  disabled={busy}
                />
                <StyledButton
                  label="Cancel anyway"
                  color={theme.dangerFill}
                  onPress={cancel}
                  isLoading={cancelling}
                  disabled={busy}
                />
              </View>
            ) : (
              <View style={styles.footer}>
                <StyledButton
                  label="Finish workout"
                  size="large"
                  onPress={requestFinish}
                  isLoading={finishing}
                  disabled={busy}
                />
                <StyledButton
                  label="Cancel workout"
                  variant="plain"
                  onPress={requestCancel}
                  isLoading={cancelling}
                  disabled={busy}
                />
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      )}

      <ExercisePicker
        visible={swappingExercise !== null}
        onClose={() => setSwappingExercise(null)}
        onPick={async (replacement) => {
          if (swappingExercise) await swapTo(swappingExercise, replacement);
          setSwappingExercise(null);
        }}
        pickedIds={exercises.flatMap((state) => [
          state.item.exercise_id,
          state.originalExercise.id,
        ])}
        title="Swap exercise"
        muscleTarget={swappingExercise?.item.exercise.muscle_target}
        allowCreate={false}
      />
    </View>
  );
}

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    ...shared,
    page: { flex: 1, backgroundColor: theme.background },
    card: { ...shared.card, padding: 18, gap: 10 },
    header: { borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
    headerContent: {
      width: '100%' as const,
      maxWidth: 520,
      alignSelf: 'center' as const,
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 22,
    },
    headerRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4 },
    headerTitle: {
      flex: 1,
      minWidth: 0,
      fontFamily: font.semibold,
      fontSize: 22,
      lineHeight: 30,
      color: '#FFFFFF',
    },
    headerCount: { fontFamily: font.regular, fontSize: 13, lineHeight: 20, color: '#FFFFFF' },
    segments: { flexDirection: 'row' as const, gap: 5, paddingTop: 12, paddingHorizontal: 4 },
    segment: {
      height: 8,
      borderRadius: 4,
      overflow: 'hidden' as const,
      backgroundColor: 'rgba(255, 255, 255, 0.3)',
    },
    segmentDone: { height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
    errorBar: { ...shared.error, textAlign: 'center' as const, padding: 12, paddingBottom: 0 },
    progress: { padding: 12, borderRadius: 14, overflow: 'hidden' as const, backgroundColor: theme.field },
    rest: { borderRadius: 14, paddingVertical: 4, paddingHorizontal: 12 },
    restText: {
      fontFamily: font.semibold,
      fontSize: 13,
      lineHeight: 20,
      color: '#FFFFFF',
      fontVariant: ['tabular-nums' as const],
    },
    swap: { minHeight: 40, paddingHorizontal: 16 },
    columnTitle: { ...shared.note, textAlign: 'center' as const },
    setRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
    setNumber: { width: 28, textAlign: 'center' as const, color: theme.secondaryText },
    setInput: {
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
    setInputDone: { backgroundColor: 'transparent' },
    setInputFocused: { borderColor: theme.text },
    actions: { flexDirection: 'row' as const, alignItems: 'center' as const, width: 72 },
    check: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 1.5,
      borderColor: theme.border,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    removeSlot: { width: 28 },
    remove: { width: 36, marginRight: -8 },
    footer: { gap: 10, paddingTop: 4, paddingBottom: 16 },
  };
};
