import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import KeyboardScrollView from '@/components/KeyboardScrollView';
import MusclePicker from '@/components/MusclePicker';
import { StyledButton } from '@/components/StyledButton';
import { createExercise, getExercises } from '@/services/exerciseService';
import { MUSCLES } from '@/types/muscles';
import type { Exercise } from '@/types';
import { sharedStyles } from '@/theme/sharedStyles';
import { useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

type Props = {
  visible: boolean;
  onClose: () => void;
  // May be async; if it throws, the error is shown inside the picker
  onPick: (exercise: Exercise) => void | Promise<void>;
  pickedIds: string[];
  title?: string;
  muscleTarget?: string;
  allowCreate?: boolean;
};

export default function ExercisePicker({
  visible,
  onClose,
  onPick,
  pickedIds,
  title = 'Add exercise',
  muscleTarget,
  allowCreate = true,
}: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setLoading(true);
    getExercises()
      .then(setExercises)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [visible]);

  const filtered = exercises.filter(
    (e) =>
      (!muscleTarget || e.muscle_target === muscleTarget) &&
      e.name.toLowerCase().includes(search.toLowerCase())
  );

  async function pick(exercise: Exercise) {
    setError(null);
    try {
      await onPick(exercise);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add exercise.');
    }
  }

  async function create() {
    if (!newName.trim() || !newMuscle) {
      setError('Enter a name and pick a muscle.');
      return;
    }
    setError(null);
    try {
      const exercise = await createExercise({
        name: newName.trim(),
        muscle_target: newMuscle,
      });
      setExercises((prev) => [...prev, exercise]);
      setNewName('');
      setNewMuscle('');
      await onPick(exercise);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create exercise.');
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.backdrop}>
        <View style={styles.screen}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>{title}</Text>
          <StyledButton label="Done" onPress={onClose} />
        </View>

        <KeyboardScrollView contentContainerStyle={styles.content}>
          <TextInput
            style={styles.input}
            placeholder="Search exercises"
            placeholderTextColor={theme.secondaryText}
            value={search}
            onChangeText={setSearch}
          />

          {loading ? (
            <ActivityIndicator style={styles.spinner} color={theme.text} />
          ) : (
            <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
              {filtered.length === 0 && <Text style={styles.empty}>No matching exercises.</Text>}
              {filtered.map((item, index) => {
                const picked = pickedIds.includes(item.id);
                return (
                  <Pressable
                    key={item.id}
                    style={[styles.exercise, index > 0 && styles.divider, picked && styles.disabled]}
                    onPress={() => pick(item)}
                    disabled={picked}
                  >
                    <Text style={[styles.itemTitle, styles.fill]}>{item.name}</Text>
                    <Text style={styles.note}>
                      {picked ? 'Added' : item.muscle_target}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {allowCreate && (
            <View style={styles.newExercise}>
              <Text style={styles.label}>Or create a new one</Text>
              <TextInput
                style={styles.nameInput}
                placeholder="Name, e.g. Preacher curl"
                placeholderTextColor={theme.secondaryText}
                value={newName}
                onChangeText={setNewName}
              />
              <MusclePicker muscles={MUSCLES} value={newMuscle} onChange={setNewMuscle} />
              <StyledButton label="Create and add" variant="secondary" onPress={create} />
            </View>
          )}
          {error && <Text style={styles.error}>{error}</Text>}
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
    input: { ...shared.input, backgroundColor: theme.card },
    nameInput: shared.input,
    newExercise: { ...shared.card, padding: 18, gap: 12 },
    modalHeader: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingLeft: 20,
      paddingRight: 16,
      paddingTop: 12,
    },
    modalTitle: { ...shared.title, fontSize: 24, lineHeight: 34 },
    list: { maxHeight: 240, borderRadius: 24, paddingHorizontal: 18, backgroundColor: theme.card },
    exercise: {
      minHeight: 52,
      paddingVertical: 8,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      gap: 12,
    },
  };
};
