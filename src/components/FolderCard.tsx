import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import IconButton from '@/components/IconButton';
import LineIcon from '@/components/LineIcon';
import { sharedStyles } from '@/theme/sharedStyles';
import { useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

type Props = {
  name: string;
  note: string;
  colors: string[]; // of the workouts in it, shown while it is closed
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
  children: ReactNode; // shown while it is open
};

// A folder on Home with its workouts inside
export default function FolderCard({ name, note, colors, open, onToggle, onEdit, children }: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);

  return (
    <View style={styles.folder}>
      <View style={styles.header}>
        <Pressable
          style={styles.toggle}
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${note}`}
          aria-expanded={open}
        >
          <LineIcon name="folder" color={theme.text} size={24} />
          <View style={styles.fill}>
            <Text style={styles.heading}>{name}</Text>
            <Text style={styles.note}>{note}</Text>
          </View>
          {!open && (
            <View style={styles.dots}>
              {colors.slice(0, 5).map((color, index) => (
                <View key={index} style={[styles.dot, { backgroundColor: color }]} />
              ))}
            </View>
          )}
          <View style={open && styles.flipped}>
            <LineIcon name="down" color={theme.secondaryText} />
          </View>
        </Pressable>
        <IconButton icon="edit" label={`Edit folder ${name}`} onPress={onEdit} />
      </View>
      {open && <View style={styles.workouts}>{children}</View>}
    </View>
  );
}

const makeStyles = (theme: AppTheme) => ({
  ...sharedStyles(theme),
  folder: { padding: 8, borderRadius: 32, backgroundColor: theme.card },
  header: { flexDirection: 'row' as const, alignItems: 'center' as const, paddingRight: 4 },
  toggle: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    paddingVertical: 8,
    paddingLeft: 12,
  },
  dots: { flexDirection: 'row' as const, gap: 4 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  flipped: { transform: [{ rotate: '180deg' }] },
  workouts: { gap: 8, paddingTop: 8 },
});
