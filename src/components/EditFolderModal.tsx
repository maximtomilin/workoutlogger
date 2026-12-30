import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LineIcon from '@/components/LineIcon';
import KeyboardScrollView from '@/components/KeyboardScrollView';
import { StyledButton } from '@/components/StyledButton';
import {
  createWorkoutFolder,
  deleteWorkoutFolder,
  updateWorkoutFolder,
} from '@/services/workoutFolderService';
import { sharedStyles } from '@/theme/sharedStyles';
import { useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor } from '@/theme/workoutColors';
import type { Workout, WorkoutFolder } from '@/types';

type Props = {
  target: WorkoutFolder | 'new' | null; // the modal is visible while this is set
  workouts: Workout[]; // the ones that can be put in a folder
  folders: WorkoutFolder[];
  onClose: () => void;
  onChanged: () => void; // after saving or deleting
};

export default function EditFolderModal({ target, workouts, folders, onClose, onChanged }: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const folder = target === 'new' ? null : target;

  // Reset the form each time it is opened, but not when Home reloads its workouts behind it
  useEffect(() => {
    if (!target) return;
    setName(target === 'new' ? '' : target.name);
    setPicked(
      target === 'new' ? [] : workouts.filter((w) => w.folder_id === target.id).map((w) => w.id)
    );
    setConfirming(false);
    setError(null);
    setBusy(false);
  }, [target]);

  async function run(change: () => Promise<unknown>, failed: string) {
    setBusy(true);
    setError(null);
    try {
      await change();
      onChanged();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : failed);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const newName = name.trim();
    if (!newName) {
      setError('Give your folder a name.');
      return;
    }
    void run(
      () =>
        folder
          ? updateWorkoutFolder(folder.id, newName, picked)
          : createWorkoutFolder(newName, picked),
      'Could not save folder.'
    );
  }

  const toggle = (id: string) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

  return (
    <Modal visible={target !== null} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.backdrop}>
        <View style={styles.screen}>
          <View style={styles.header}>
            <Text style={styles.modalTitle}>{folder ? 'Edit folder' : 'New folder'}</Text>
            <StyledButton label="Cancel" variant="plain" onPress={onClose} disabled={busy} />
          </View>

          <KeyboardScrollView contentContainerStyle={styles.content}>
            <View style={styles.card}>
              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="e.g. Push, pull, legs"
                placeholderTextColor={theme.secondaryText}
                accessibilityLabel="Folder name"
              />
            </View>

            <View style={[styles.card, styles.list]}>
              <Text style={styles.label}>Workouts in this folder</Text>
              {workouts.length === 0 && (
                <Text style={styles.note}>You have no saved workouts yet.</Text>
              )}
              {workouts.map((workout) => {
                const selected = picked.includes(workout.id);
                const other =
                  workout.folder_id !== folder?.id &&
                  folders.find((f) => f.id === workout.folder_id);
                return (
                  <Pressable
                    key={workout.id}
                    style={styles.workout}
                    onPress={() => toggle(workout.id)}
                    disabled={busy}
                    accessibilityRole="checkbox"
                    aria-checked={selected}
                    accessibilityLabel={workout.name}
                  >
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: getWorkoutColor(workout.color, workout.id).fill },
                      ]}
                    />
                    <View style={styles.fill}>
                      <Text style={styles.itemTitle}>{workout.name}</Text>
                      {other && (
                        <Text style={styles.note}>
                          {selected ? `Moves here from ${other.name}` : `Now in ${other.name}`}
                        </Text>
                      )}
                    </View>
                    <View style={[styles.box, selected && styles.boxSelected]}>
                      {selected && (
                        <LineIcon name="check" color={theme.primaryText} size={18} strokeWidth={2.2} />
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {error && <Text style={styles.error}>{error}</Text>}

            {confirming && folder ? (
              <>
                <Text style={styles.body}>
                  Delete this folder? The workouts in it are kept.
                </Text>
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
                    onPress={() =>
                      run(() => deleteWorkoutFolder(folder.id), 'Could not delete folder.')
                    }
                    isLoading={busy}
                  />
                </View>
              </>
            ) : (
              <>
                <StyledButton label="Save folder" size="large" onPress={save} isLoading={busy} />
                {folder && (
                  <StyledButton
                    label="Delete folder"
                    variant="danger"
                    onPress={() => setConfirming(true)}
                    disabled={busy}
                  />
                )}
              </>
            )}
          </KeyboardScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    ...shared,
    backdrop: { flex: 1, backgroundColor: theme.background },
    card: { ...shared.card, gap: 12 },
    list: { gap: 4 },
    header: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingLeft: 20,
      paddingTop: 12,
    },
    modalTitle: { ...shared.title, fontSize: 24, lineHeight: 34 },
    workout: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 12,
      minHeight: 48,
      paddingVertical: 6,
    },
    dot: { width: 16, height: 16, borderRadius: 8 },
    box: {
      width: 28,
      height: 28,
      borderRadius: 9,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      borderWidth: 1.5,
      borderColor: theme.disabledText,
    },
    boxSelected: { backgroundColor: theme.primary, borderColor: theme.primary },
  };
};
