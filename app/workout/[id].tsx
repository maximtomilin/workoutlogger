import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import ColorPicker from '@/components/ColorPicker';
import ExercisePicker from '@/components/ExercisePicker';
import FolderPicker from '@/components/FolderPicker';
import IconButton from '@/components/IconButton';
import ReorderableList, { useDragScroll } from '@/components/ReorderableList';
import { moveItem } from '@/components/reorder';
import { StyledButton } from '@/components/StyledButton';
import ThemedSwitch from '@/components/ThemedSwitch';
import { exportText } from '@/services/exportActions';
import { getLatestWorkoutExport } from '@/services/exportService';
import {
  addExerciseToWorkout,
  getWorkoutExercises,
  removeExerciseFromWorkout,
  reorderWorkoutExercises,
  updateWorkoutExercise,
  updateWorkoutExerciseRepRanges,
} from '@/services/workoutExerciseService';
import { getWorkoutFolders } from '@/services/workoutFolderService';
import { deleteWorkout, getWorkout, updateWorkout } from '@/services/workoutService';
import { parseRepRange } from '@/types/repRange';
import { formatRestDuration, parseRestDuration } from '@/types/restTimer';
import {
  DEFAULT_TARGET_SETS,
  type Exercise,
  type WorkoutExerciseWithExercise,
  type WorkoutFolder,
} from '@/types';
import { sharedStyles } from '@/theme/sharedStyles';
import { useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor } from '@/theme/workoutColors';

type Draft = { sets: string; min: string; max: string };

function summary(item: WorkoutExerciseWithExercise): string {
  const parts = [item.exercise.muscle_target];
  if (item.target_sets) parts.push(`${item.target_sets} sets`);
  if (item.rep_min !== null && item.rep_max !== null) {
    parts.push(`${item.rep_min} to ${item.rep_max} reps`);
  }
  return parts.join(', ');
}

export default function EditWorkoutScreen() {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [saved, setSaved] = useState<{ name: string; color: string } | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsMessage, setDetailsMessage] = useState(false);
  const [folders, setFolders] = useState<WorkoutFolder[]>([]);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [movingFolder, setMovingFolder] = useState(false);
  const [items, setItems] = useState<WorkoutExerciseWithExercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ sets: '', min: '', max: '' });
  const [savingEdit, setSavingEdit] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const { scroll, scrollProps } = useDragScroll();
  const [updatingRepRanges, setUpdatingRepRanges] = useState(false);
  const [restTimerEnabled, setRestTimerEnabled] = useState(false);
  const [restTimerInput, setRestTimerInput] = useState('01:00');
  const [savingRestTimer, setSavingRestTimer] = useState(false);
  const [restTimerSaveMessage, setRestTimerSaveMessage] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Next free position, kept in a ref so quick taps in the picker can't reuse a number
  const nextPosition = useRef(0);
  const pending = useRef<Set<string>>(new Set());
  const repRangesEnabled =
    items.length > 0 && items.every((item) => item.rep_min !== null && item.rep_max !== null);

  useEffect(() => {
    let active = true;
    Promise.all([getWorkout(id), getWorkoutExercises(id), getWorkoutFolders()])
      .then(([workout, exercises, allFolders]) => {
        if (!active) return;
        const details = {
          name: workout.name,
          color: getWorkoutColor(workout.color, workout.id).name,
        };
        setSaved(details);
        setName(details.name);
        setColor(details.color);
        setFolders(allFolders);
        setFolderId(allFolders.find((f) => f.id === workout.folder_id)?.id ?? null);
        setRestTimerEnabled(workout.rest_timer_enabled ?? false);
        setRestTimerInput(formatRestDuration(workout.rest_timer_seconds ?? 60));
        setItems(exercises);
        nextPosition.current = exercises.reduce((max, i) => Math.max(max, i.position), -1) + 1;
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : 'Failed to load workout.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function saveDetails() {
    if (!name.trim()) {
      setError('Give your workout a name.');
      return;
    }
    setSavingDetails(true);
    setError(null);
    try {
      const details = { name: name.trim(), color };
      await updateWorkout(id, details);
      setSaved(details);
      setName(details.name);
      setDetailsMessage(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the name and color.');
    } finally {
      setSavingDetails(false);
    }
  }

  async function moveToFolder(newFolderId: string | null) {
    setMovingFolder(true);
    setError(null);
    try {
      await updateWorkout(id, { folder_id: newFolderId });
      setFolderId(newFolderId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not move the workout.');
    } finally {
      setMovingFolder(false);
    }
  }

  // Throws on failure so the picker can show the error
  async function addItem(exercise: Exercise) {
    if (pending.current.has(exercise.id) || items.some((i) => i.exercise_id === exercise.id)) {
      return;
    }
    pending.current.add(exercise.id);
    const position = nextPosition.current++;
    try {
      const saved = await addExerciseToWorkout({
        workout_id: id,
        exercise_id: exercise.id,
        position,
        target_sets: DEFAULT_TARGET_SETS,
        rep_min: repRangesEnabled ? 6 : null,
        rep_max: repRangesEnabled ? 10 : null,
      });
      setItems((prev) => [...prev, { ...saved, exercise }]);
    } finally {
      pending.current.delete(exercise.id);
    }
  }

  function startEdit(item: WorkoutExerciseWithExercise) {
    setError(null);
    setEditingId(item.id);
    setDraft({
      sets: item.target_sets !== null ? String(item.target_sets) : '',
      min: item.rep_min !== null ? String(item.rep_min) : '',
      max: item.rep_max !== null ? String(item.rep_max) : '',
    });
  }

  async function saveEdit(item: WorkoutExerciseWithExercise) {
    const range = parseRepRange(draft.min, draft.max);
    if (range.error !== null) {
      setError(range.error);
      return;
    }
    const sets = parseInt(draft.sets, 10);
    setSavingEdit(true);
    setError(null);
    try {
      const updated = await updateWorkoutExercise(item.id, {
        target_sets: Number.isNaN(sets) ? null : sets,
        rep_min: range.repMin,
        rep_max: range.repMax,
      });
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, ...updated } : i)));
      setEditingId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save changes.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function toggleRepRanges(enabled: boolean) {
    setUpdatingRepRanges(true);
    setError(null);
    try {
      const updated = await updateWorkoutExerciseRepRanges(id, enabled);
      const updatesById = new Map(updated.map((item) => [item.id, item]));
      setItems((prev) =>
        prev.map((item) => {
          const update = updatesById.get(item.id);
          return update ? { ...item, ...update } : item;
        })
      );
      if (editingId !== null) {
        setDraft((current) => ({
          ...current,
          min: enabled ? '6' : '',
          max: enabled ? '10' : '',
        }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update rep ranges.');
    } finally {
      setUpdatingRepRanges(false);
    }
  }

  async function saveRestTimer() {
    const restTimerSeconds = restTimerEnabled ? parseRestDuration(restTimerInput) : null;
    if (restTimerEnabled && restTimerSeconds === null) {
      setRestTimerSaveMessage(false);
      setError('Enter a rest time from 00:01 to 99:59 in MM:SS format.');
      return;
    }

    setSavingRestTimer(true);
    setError(null);
    setRestTimerSaveMessage(false);
    try {
      await updateWorkout(id, {
        rest_timer_enabled: restTimerEnabled,
        ...(restTimerSeconds !== null ? { rest_timer_seconds: restTimerSeconds } : {}),
      });
      setRestTimerSaveMessage(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the rest timer.');
    } finally {
      setSavingRestTimer(false);
    }
  }

  // Shows the new order right away, and goes back to the old one if it can't be saved
  async function moveExercise(from: number, to: number) {
    const before = items.map((i) => i.id);
    const after = moveItem(items, from, to);
    setItems(after);
    setSavingOrder(true);
    setError(null);
    try {
      await reorderWorkoutExercises(id, after.map((i) => i.id));
    } catch (e) {
      setItems((prev) => [...prev].sort((a, b) => before.indexOf(a.id) - before.indexOf(b.id)));
      setError(e instanceof Error ? e.message : 'Could not save the new order.');
    } finally {
      setSavingOrder(false);
    }
  }

  async function removeItem(itemId: string) {
    setError(null);
    try {
      await removeExerciseFromWorkout(itemId);
      setItems((prev) => prev.filter((i) => i.id !== itemId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove exercise.');
    }
  }

  // Exports the most recent completed session of this workout
  async function exportLatest() {
    setExporting(true);
    setError(null);
    try {
      const data = await getLatestWorkoutExport(id);
      if (!data) {
        setError("You haven't completed this workout yet, so there's nothing to export.");
        return;
      }
      await exportText(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  }

  async function removeWorkout() {
    setBusy(true);
    setError(null);
    try {
      await deleteWorkout(id);
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete workout.');
      setBusy(false);
    }
  }

  const placeholders = { placeholderTextColor: theme.disabledText };
  const detailsChanged = saved !== null && (name.trim() !== saved.name || color !== saved.color);

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <Stack.Screen options={{ headerShown: true, title: saved?.name ?? 'Edit workout' }} />

      {error && (
        <Text style={styles.errorBar} accessibilityRole="alert">
          {error}
        </Text>
      )}

      {loading ? (
        <ActivityIndicator style={styles.spinner} color={theme.text} />
      ) : (
        <ScrollView
          {...scrollProps}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <Text style={styles.label}>Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={(value) => {
                setName(value);
                setDetailsMessage(false);
              }}
              placeholder="e.g. Upper body"
              placeholderTextColor={theme.secondaryText}
              editable={!savingDetails}
              accessibilityLabel="Workout name"
            />
            <Text style={styles.label}>Color</Text>
            <ColorPicker
              value={color}
              onChange={(value) => {
                setColor(value);
                setDetailsMessage(false);
              }}
              disabled={savingDetails}
            />
            <StyledButton
              label="Save name and color"
              onPress={saveDetails}
              isLoading={savingDetails}
              disabled={!detailsChanged}
            />
            {detailsMessage && <Text style={styles.success}>Name and color saved.</Text>}
          </View>

          {folders.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.label}>Folder</Text>
              <FolderPicker
                folders={folders}
                value={folderId}
                onChange={moveToFolder}
                disabled={movingFolder}
              />
            </View>
          )}

          <Text style={[styles.heading, styles.titleBlock]}>Exercises</Text>
          {items.length === 0 && <Text style={styles.empty}>No exercises in this workout.</Text>}

          {items.length > 0 && (
            <View style={[styles.card, styles.list]}>
              <ReorderableList
                items={items}
                keyOf={(item) => item.id}
                nameOf={(item) => item.exercise.name}
                onMove={moveExercise}
                scroll={scroll}
                disabled={savingOrder || updatingRepRanges || savingEdit}
                draggedStyle={styles.dragged}
                renderItem={(item, index, handle) => {
                  const editing = editingId === item.id;
                  return (
                    <View style={[styles.item, index > 0 && styles.divider]}>
                      <View style={styles.itemRow}>
                        <View style={styles.handle}>{handle}</View>
                        <View style={styles.fill}>
                          <Text style={styles.itemTitle}>{item.exercise.name}</Text>
                          <Text style={styles.note}>{summary(item)}</Text>
                        </View>
                        {!editing && (
                          <>
                            <IconButton
                              icon="edit"
                              label={`Edit ${item.exercise.name}`}
                              onPress={() => startEdit(item)}
                              disabled={updatingRepRanges}
                            />
                            <IconButton
                              icon="close"
                              label={`Remove ${item.exercise.name}`}
                              onPress={() => removeItem(item.id)}
                              disabled={updatingRepRanges || savingOrder}
                            />
                          </>
                        )}
                      </View>

                      {editing && (
                        <>
                          <View style={styles.fields}>
                            <TextInput
                              style={styles.smallInput}
                              keyboardType="number-pad"
                              value={draft.sets}
                              editable={!updatingRepRanges}
                              onChangeText={(t) => setDraft((d) => ({ ...d, sets: t }))}
                              accessibilityLabel="Sets"
                            />
                            <Text style={styles.note}>sets</Text>
                            <TextInput
                              {...placeholders}
                              style={styles.smallInput}
                              keyboardType="number-pad"
                              placeholder="8"
                              value={draft.min}
                              editable={!updatingRepRanges}
                              onChangeText={(t) => setDraft((d) => ({ ...d, min: t }))}
                              accessibilityLabel="Lowest number of reps"
                            />
                            <Text style={styles.note}>to</Text>
                            <TextInput
                              {...placeholders}
                              style={styles.smallInput}
                              keyboardType="number-pad"
                              placeholder="12"
                              value={draft.max}
                              editable={!updatingRepRanges}
                              onChangeText={(t) => setDraft((d) => ({ ...d, max: t }))}
                              accessibilityLabel="Highest number of reps"
                            />
                            <Text style={styles.note}>reps</Text>
                          </View>
                          <View style={styles.row}>
                            <StyledButton
                              label="Cancel"
                              variant="secondary"
                              style={styles.fill}
                              onPress={() => setEditingId(null)}
                              disabled={savingEdit || updatingRepRanges}
                            />
                            <StyledButton
                              label="Save"
                              style={styles.fill}
                              onPress={() => saveEdit(item)}
                              isLoading={savingEdit}
                              disabled={updatingRepRanges}
                            />
                          </View>
                        </>
                      )}
                    </View>
                  );
                }}
              />
            </View>
          )}
          <StyledButton
            label="Add exercise"
            variant="secondary"
            onPress={() => setPickerOpen(true)}
            disabled={updatingRepRanges || savingOrder}
          />

          <View style={[styles.card, styles.row]}>
            <View style={styles.fill}>
              <Text style={styles.itemTitle}>Rep ranges for all exercises</Text>
              <Text style={styles.note}>
                Sets every exercise to 6 to 10 reps. Turning this off clears all ranges.
              </Text>
            </View>
            <ThemedSwitch
              value={repRangesEnabled}
              onValueChange={toggleRepRanges}
              disabled={items.length === 0 || updatingRepRanges || savingEdit}
              label="Rep ranges for all exercises"
            />
          </View>

          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.fill}>
                <Text style={styles.itemTitle}>Rest timer</Text>
                <Text style={styles.note}>Start a countdown after checking off each set.</Text>
              </View>
              <ThemedSwitch
                value={restTimerEnabled}
                onValueChange={(enabled) => {
                  setRestTimerEnabled(enabled);
                  setRestTimerSaveMessage(false);
                }}
                disabled={savingRestTimer}
                label="Rest timer"
              />
            </View>
            {restTimerEnabled && (
              <>
                <Text style={styles.label}>Rest duration (MM:SS)</Text>
                <TextInput
                  {...placeholders}
                  style={styles.input}
                  value={restTimerInput}
                  onChangeText={(value) => {
                    setRestTimerInput(value);
                    setRestTimerSaveMessage(false);
                  }}
                  placeholder="01:30"
                  keyboardType="numbers-and-punctuation"
                  autoCapitalize="none"
                  editable={!savingRestTimer}
                  accessibilityLabel="Rest duration in minutes and seconds"
                />
              </>
            )}
            <StyledButton
              label="Save rest timer"
              variant="secondary"
              onPress={saveRestTimer}
              isLoading={savingRestTimer}
            />
            {restTimerSaveMessage && <Text style={styles.success}>Rest timer saved.</Text>}
          </View>

          <StyledButton
            label="Export last session"
            variant="secondary"
            onPress={exportLatest}
            isLoading={exporting}
          />

          {confirming ? (
            <View style={styles.card}>
              <Text style={styles.body}>Delete this workout? Your logged history is kept.</Text>
              <View style={styles.row}>
                <StyledButton
                  label="Cancel"
                  variant="secondary"
                  style={styles.fill}
                  onPress={() => setConfirming(false)}
                  disabled={busy}
                />
                <StyledButton
                  label="Yes, delete"
                  color={theme.dangerFill}
                  style={styles.fill}
                  onPress={removeWorkout}
                  isLoading={busy}
                />
              </View>
            </View>
          ) : (
            <StyledButton label="Delete workout" variant="danger" onPress={() => setConfirming(true)} />
          )}
        </ScrollView>
      )}

      <ExercisePicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={addItem}
        pickedIds={items.map((i) => i.exercise_id)}
      />
    </SafeAreaView>
  );
}

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    ...shared,
    card: { ...shared.card, gap: 12 },
    errorBar: { ...shared.error, textAlign: 'center' as const, padding: 12, paddingBottom: 0 },
    list: { paddingVertical: 4, paddingRight: 8, gap: 0 },
    item: { paddingVertical: 10, gap: 12 },
    dragged: { borderRadius: 14, backgroundColor: theme.card },
    handle: { marginLeft: -12 },
    itemRow: { flexDirection: 'row' as const, alignItems: 'center' as const },
    fields: {
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      alignItems: 'center' as const,
      gap: 8,
    },
  };
};
