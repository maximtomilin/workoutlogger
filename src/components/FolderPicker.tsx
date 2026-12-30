import { Pressable, Text, View } from 'react-native';
import { font, useAppStyles, type AppTheme } from '@/theme/useAppTheme';
import type { WorkoutFolder } from '@/types';

type Props = {
  folders: WorkoutFolder[];
  value: string | null;
  onChange: (folderId: string | null) => void;
  disabled?: boolean;
};

export default function FolderPicker({ folders, value, onChange, disabled }: Props) {
  const styles = useAppStyles(makeStyles);
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Folder">
      {[{ id: null, name: 'No folder' }, ...folders].map(({ id, name }) => {
        const selected = id === value;
        return (
          <Pressable
            key={id ?? 'none'}
            style={[styles.chip, selected && styles.chipSelected, disabled && styles.disabled]}
            onPress={() => onChange(id)}
            disabled={disabled}
            accessibilityRole="radio"
            aria-checked={selected}
          >
            <Text style={[styles.text, selected && styles.textSelected]}>{name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (theme: AppTheme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  chip: {
    minHeight: 40,
    maxWidth: '100%' as const,
    justifyContent: 'center' as const,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: theme.field,
  },
  chipSelected: { backgroundColor: theme.primary },
  disabled: { opacity: 0.5 },
  text: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: theme.text },
  textSelected: { color: theme.primaryText },
});
