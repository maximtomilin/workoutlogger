import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import ColorPicker from '@/components/ColorPicker';
import ExercisePicker from '@/components/ExercisePicker';
import FolderPicker from '@/components/FolderPicker';
import IconButton from '@/components/IconButton';
import KeyboardScrollView from '@/components/KeyboardScrollView';
import ReorderableList, { useDragScroll } from '@/components/ReorderableList';
import { moveItem } from '@/components/reorder';
import { StyledButton } from '@/components/StyledButton';
import ThemedSwitch from '@/components/ThemedSwitch';
import { addExerciseToWorkout } from '@/services/workoutExerciseService';
import { getWorkoutFolders } from '@/services/workoutFolderService';
import { createWorkout, deleteWorkout, getWorkouts } from '@/services/workoutService';
import { deleteSession, startSession } from '@/services/workoutSessionService';
import { parseRepRange } from '@/types/repRange';
import { parseRestDuration } from '@/types/restTimer';
import { DEFAULT_TARGET_SETS, type Exercise, type WorkoutFolder } from '@/types';
import { sharedStyles } from '@/theme/sharedStyles';
import { useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { suggestWorkoutColor } from '@/theme/workoutColors';

type SelectedExercise = {
  exercise: Exercise;
  targetSets: string;
  repMin: string;
  repMax: string;
};

export default function NewWorkoutScreen() {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const router = useRouter();
  const [name, setName] = useState('');
  const [pickedColor, setPickedColor] = useState<string | null>(null);
  const [suggestedColor, setSuggestedColor] = useState<string>(suggestWorkoutColor([]));
  const color = pickedColor ?? suggestedColor;
  const [folders, setFolders] = useState<WorkoutFolder[]>([]);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [selected, setSelected] = useState<SelectedExercise[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [temporary, setTemporary] = useState(false);
  const [restTimerEnabled, setRestTimerEnabled] = useState(false);
  const [restTimerInput, setRestTimerInput] = useState('01:00');
  const { scroll, scrollProps } = useDragScroll();
  const [error, setError] = useState<string | null>(null);

  // Start with a color the other workouts don't have yet
  useEffect(() => {
    getWorkouts()
      .then((workouts) => setSuggestedColor(suggestWorkoutColor(workouts.map((w) => w.color))))
      .catch((e: unknown) => console.warn('Could not suggest a color', e));
    getWorkoutFolders()
      .then(setFolders)
      .catch((e: unknown) => console.warn('Could not load the folders', e));
  }, []);

  function addExercise(exercise: Exercise) {
    setSelected((prev) =>
      prev.some((s) => s.exercise.id === exercise.id)
        ? prev
        : [...prev, { exercise, targetSets: String(DEFAULT_TARGET_SETS), repMin: '', repMax: '' }]
    );
  }

  function updateField(
    exerciseId: string,
    changes: Partial<Omit<SelectedExercise, 'exercise'>>
  ) {
    setSelected((prev) =>
      prev.map((s) => (s.exercise.id === exerciseId ? { ...s, ...changes } : s))
    );
  }

  function removeExercise(exerciseId: string) {
    setSelected((prev) => prev.filter((s) => s.exercise.id !== exerciseId));
  }

  async function save() {
    if (!name.trim()) {
      setError('Give your workout a name.');
      return;
    }

    // Validate every rep range before anything is saved
    const ranges: { repMin: number | null; repMax: number | null }[] = [];
    for (const s of selected) {
      const range = parseRepRange(s.repMin, s.repMax);
      if (range.error !== null) {
        setError(`${s.exercise.name}: ${range.error}`);
        return;
      }
      ranges.push({ repMin: range.repMin, repMax: range.repMax });
    }

    const restTimerSeconds = restTimerEnabled ? parseRestDuration(restTimerInput) : null;
    if (restTimerEnabled && restTimerSeconds === null) {
      setError('Enter a rest time from 00:01 to 99:59 in MM:SS format.');
      return;
    }

    setSaving(true);
    setError(null);

    let workoutId: string | null = null;
    let sessionId: string | null = null;
    try {
      const workout = await createWorkout({
        name: name.trim(),
        color,
        is_temporary: temporary,
        ...(folderId !== null && !temporary ? { folder_id: folderId } : {}),
        rest_timer_enabled: restTimerEnabled,
        ...(restTimerSeconds !== null ? { rest_timer_seconds: restTimerSeconds } : {}),
      });
      workoutId = workout.id;
      for (let i = 0; i < selected.length; i++) {
        const sets = parseInt(selected[i].targetSets, 10);
        await addExerciseToWorkout({
          workout_id: workout.id,
          exercise_id: selected[i].exercise.id,
          position: i,
          target_sets: Number.isNaN(sets) ? null : sets,
          rep_min: ranges[i].repMin,
          rep_max: ranges[i].repMax,
        });
      }
      if (temporary) {
        const session = await startSession(workout.id, name.trim());
        sessionId = session.id;
        router.replace({ pathname: '/session/[id]', params: { id: session.id } });
      } else {
        router.back();
      }
    } catch (e) {
      const cleanupErrors: string[] = [];
      if (sessionId) {
        try {
          await deleteSession(sessionId);
        } catch (cleanupError) {
          cleanupErrors.push(
            cleanupError instanceof Error ? cleanupError.message : 'Could not remove session.'
          );
        }
      }
      if (workoutId) {
        try {
          await deleteWorkout(workoutId);
        } catch (cleanupError) {
          cleanupErrors.push(
            cleanupError instanceof Error ? cleanupError.message : 'Could not remove workout.'
          );
        }
      }
      const message = e instanceof Error ? e.message : 'Could not save workout.';
      setError(
        cleanupErrors.length > 0
          ? `${message} Cleanup failed: ${cleanupErrors.join(' ')}`
          : message
      );
      setSaving(false);
    }
  }

  const placeholders = { placeholderTextColor: theme.disabledText };

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <Stack.Screen options={{ headerShown: true, title: 'New workout' }} />

      <KeyboardScrollView {...scrollProps} contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Upper body"
            placeholderTextColor={theme.secondaryText}
            value={name}
            onChangeText={setName}
            accessibilityLabel="Workout name"
          />
          <Text style={styles.label}>Color</Text>
          <ColorPicker value={color} onChange={setPickedColor} />
        </View>

        {folders.length > 0 && !temporary && (
          <View style={styles.card}>
            <Text style={styles.label}>Folder</Text>
            <FolderPicker folders={folders} value={folderId} onChange={setFolderId} />
          </View>
        )}

        <View style={styles.titleBlock}>
          <Text style={styles.heading}>Exercises</Text>
          <Text style={styles.note}>
            The rep range is optional. If you hit the top of it on your last set, the app suggests
            going up in weight next time.
          </Text>
        </View>
        {selected.length > 0 && (
          <ReorderableList
            items={selected}
            keyOf={(s) => s.exercise.id}
            nameOf={(s) => s.exercise.name}
            onMove={(from, to) => setSelected((prev) => moveItem(prev, from, to))}
            scroll={scroll}
            disabled={saving}
            style={styles.exercises}
            draggedStyle={styles.dragged}
            renderItem={({ exercise, targetSets, repMin, repMax }, _index, handle) => (
              <View style={styles.card}>
                <View style={styles.row}>
                  <View style={styles.handle}>{handle}</View>
                  <View style={styles.fill}>
                    <Text style={styles.itemTitle}>{exercise.name}</Text>
                    <Text style={styles.note}>{exercise.muscle_target}</Text>
                  </View>
                  <IconButton
                    icon="close"
                    label={`Remove ${exercise.name}`}
                    onPress={() => removeExercise(exercise.id)}
                  />
                </View>

                <View style={styles.fields}>
                  <TextInput
                    style={styles.smallInput}
                    keyboardType="number-pad"
                    value={targetSets}
                    onChangeText={(t) => updateField(exercise.id, { targetSets: t })}
                    accessibilityLabel="Sets"
                  />
                  <Text style={styles.note}>sets</Text>
                  <TextInput
                    {...placeholders}
                    style={styles.smallInput}
                    keyboardType="number-pad"
                    placeholder="8"
                    value={repMin}
                    onChangeText={(t) => updateField(exercise.id, { repMin: t })}
                    accessibilityLabel="Lowest number of reps"
                  />
                  <Text style={styles.note}>to</Text>
                  <TextInput
                    {...placeholders}
                    style={styles.smallInput}
                    keyboardType="number-pad"
                    placeholder="12"
                    value={repMax}
                    onChangeText={(t) => updateField(exercise.id, { repMax: t })}
                    accessibilityLabel="Highest number of reps"
                  />
                  <Text style={styles.note}>reps</Text>
                </View>
              </View>
            )}
          />
        )}
        <StyledButton label="Add exercise" variant="secondary" onPress={() => setPickerOpen(true)} />

        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.fill}>
              <Text style={styles.itemTitle}>Rest timer</Text>
              <Text style={styles.note}>Start a countdown after checking off each set.</Text>
            </View>
            <ThemedSwitch value={restTimerEnabled} onValueChange={setRestTimerEnabled} label="Rest timer" />
          </View>
          {restTimerEnabled && (
            <>
              <Text style={styles.label}>Rest duration (MM:SS)</Text>
              <TextInput
                {...placeholders}
                style={styles.input}
                value={restTimerInput}
                onChangeText={setRestTimerInput}
                placeholder="01:30"
                keyboardType="numbers-and-punctuation"
                autoCapitalize="none"
                accessibilityLabel="Rest duration in minutes and seconds"
              />
            </>
          )}
        </View>

        <View style={[styles.card, styles.row]}>
          <View style={styles.fill}>
            <Text style={styles.itemTitle}>Temporary workout</Text>
            <Text style={styles.note}>
              Keep your exercise progress and history, but remove this workout when you finish or
              cancel.
            </Text>
          </View>
          <ThemedSwitch value={temporary} onValueChange={setTemporary} label="Temporary workout" />
        </View>

        {error && <Text style={styles.error}>{error}</Text>}
        <StyledButton
          label={temporary ? 'Start temporary workout' : 'Save workout'}
          size="large"
          onPress={save}
          isLoading={saving}
        />
      </KeyboardScrollView>

      <ExercisePicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={addExercise}
        pickedIds={selected.map((s) => s.exercise.id)}
      />
    </SafeAreaView>
  );
}

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    ...shared,
    card: { ...shared.card, gap: 12 },
    exercises: { gap: 16 },
    dragged: { borderRadius: 24 },
    handle: { marginLeft: -12, marginRight: -10 },
    fields: {
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      alignItems: 'center' as const,
      gap: 8,
    },
  };
};
