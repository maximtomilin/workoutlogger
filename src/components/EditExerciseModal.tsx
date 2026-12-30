
import { useEffect, useState } from 'react';
import {
  Modal,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import KeyboardScrollView from '@/components/KeyboardScrollView';
import MusclePicker from '@/components/MusclePicker';
import { StyledButton } from '@/components/StyledButton';
import { MUSCLES } from '@/types/muscles';
import { deleteExercise, updateExercise } from '@/services/exerciseService';
import type { Exercise } from '@/types';
import { sharedStyles } from '@/theme/sharedStyles';
import { useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

type Props = {
  exercise: Exercise | null; // the modal is visible while this is set
  onClose: () => void;
  onSaved: (exercise: Exercise) => void;
  onDeleted: (id: string) => void;
};

export default function EditExerciseModal({ exercise, onClose, onSaved, onDeleted }: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset the form each time a different exercise is opened
  useEffect(() => {
    if (!exercise) return;
    setName(exercise.name);
    setMuscle(exercise.muscle_target);
    setConfirming(false);
    setError(null);
    setBusy(false);
  }, [exercise]);

  // Keep a custom muscle value selectable if it isn't one of the standard ones
  const muscles =
    exercise && !MUSCLES.includes(exercise.muscle_target)
      ? [...MUSCLES, exercise.muscle_target]
      : MUSCLES;

  async function save() {
    if (!exercise) return;
    if (!name.trim() || !muscle) {
      setError('Enter a name and pick a muscle.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await updateExercise(exercise.id, {
        name: name.trim(),
        muscle_target: muscle,
      });
      onSaved(updated);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save exercise.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!exercise) return;
    setBusy(true);
    setError(null);
    try {
      await deleteExercise(exercise.id);
      onDeleted(exercise.id);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete exercise.');
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={exercise !== null} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.backdrop}>
        <View style={styles.screen}>
          <View style={styles.header}>
            <Text style={styles.modalTitle}>Edit exercise</Text>
            <StyledButton label="Cancel" variant="plain" onPress={onClose} disabled={busy} />
          </View>

          <KeyboardScrollView contentContainerStyle={styles.content}>
            <View style={styles.card}>
              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                accessibilityLabel="Exercise name"
              />
              <Text style={styles.label}>Muscle group</Text>
              <MusclePicker muscles={muscles} value={muscle} onChange={setMuscle} />
            </View>

            {error && <Text style={styles.error}>{error}</Text>}

            {confirming ? (
              <>
                <Text style={styles.body}>
                  Delete this exercise? It will also be removed from any workouts that use it.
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
                    onPress={remove}
                    isLoading={busy}
                  />
                </View>
              </>
            ) : (
              <>
                <StyledButton label="Save changes" size="large" onPress={save} isLoading={busy} />
                <StyledButton
                  label="Delete exercise"
                  variant="danger"
                  onPress={() => setConfirming(true)}
                  disabled={busy}
                />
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
    header: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingLeft: 20,
      paddingTop: 12,
    },
    modalTitle: { ...shared.title, fontSize: 24, lineHeight: 34 },
  };
};
