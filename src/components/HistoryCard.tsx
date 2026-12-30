import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import LineIcon from '@/components/LineIcon';
import { textOn } from '@/theme/colorMath';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

type Props = {
  name: string;
  color: string;
  date: Date;
  durationMin: number;
  setCount: number;
  totalVolume: number;
  records?: string; // shown with a trophy
  notSynced?: boolean;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode; // shown when expanded
};

// A completed workout, as on the history tab
export default function HistoryCard({
  name,
  color,
  date,
  durationMin,
  setCount,
  totalVolume,
  records,
  notSynced,
  expanded,
  onToggle,
  children,
}: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);

  return (
    <View style={styles.session}>
      <Pressable
        style={styles.header}
        onPress={onToggle}
        accessibilityRole="button"
        aria-expanded={expanded}
      >
        <View style={[styles.date, { backgroundColor: color }]}>
          <Text style={[styles.day, { color: textOn(color) }]}>{date.getDate()}</Text>
          <Text style={[styles.month, { color: textOn(color) }]}>
            {date.toLocaleDateString(undefined, { month: 'short' })}
          </Text>
        </View>
        <View style={styles.fill}>
          <Text style={styles.itemTitle}>{name}</Text>
          <Text style={styles.note}>
            {durationMin} min, {setCount} {setCount === 1 ? 'set' : 'sets'},{' '}
            {totalVolume.toLocaleString()} kg
          </Text>
          {records && (
            <View style={styles.records}>
              <LineIcon name="trophy" color={theme.text} size={16} strokeWidth={1.8} />
              <Text style={[styles.note, styles.recordText]} numberOfLines={1}>
                {records}
              </Text>
            </View>
          )}
          {notSynced && <Text style={styles.note}>Not synced yet</Text>}
        </View>
        <View style={expanded && styles.flipped}>
          <LineIcon name="down" color={theme.secondaryText} />
        </View>
      </Pressable>

      {expanded && <View style={styles.details}>{children}</View>}
    </View>
  );
}

const makeStyles = (theme: AppTheme) => ({
  ...sharedStyles(theme),
  session: { paddingLeft: 14, paddingRight: 20, borderRadius: 24, backgroundColor: theme.card },
  header: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 16,
    paddingVertical: 16,
  },
  date: { width: 52, height: 56, paddingTop: 6, borderRadius: 16, alignItems: 'center' as const },
  day: { fontFamily: font.semibold, fontSize: 22, lineHeight: 27 },
  month: { fontFamily: font.regular, fontSize: 12, lineHeight: 16 },
  records: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 },
  recordText: { flexShrink: 1, fontFamily: font.semibold, color: theme.text },
  flipped: { transform: [{ rotate: '180deg' }] },
  details: { gap: 14, paddingLeft: 6, paddingBottom: 20 },
});
