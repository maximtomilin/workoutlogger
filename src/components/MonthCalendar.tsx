import { Pressable, Text, View } from 'react-native';
import LineIcon from '@/components/LineIcon';
import { textOn } from '@/theme/colorMath';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { weekday } from '@/types/week';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export type CalendarWorkout = { id: string; name: string; date: Date; color: string; hasRecord: boolean };

type Props = {
  month: Date; // the first day
  note: string;
  workouts: CalendarWorkout[]; // this month's, latest first
  onPressWorkout: (id: string) => void;
  onPrevious?: () => void; // left out at the first and last month
  onNext?: () => void;
};

// A day with a workout is filled with that workout's color. A trophy marks a new record.
export default function MonthCalendar({ month, note, workouts, onPressWorkout, onPrevious, onNext }: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: weekday(month) + dayCount }, (_, i) => i + 1 - weekday(month));
  const today = new Date();
  const isThisMonth =
    today.getFullYear() === month.getFullYear() && today.getMonth() === month.getMonth();

  return (
    <View style={styles.calendar}>
      <View style={styles.header}>
        <View style={[styles.fill, styles.titles]}>
          <Text style={styles.heading}>
            {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </Text>
          <Text style={styles.note}>{note}</Text>
        </View>
        {(
          [
            ['Previous month', 'back', onPrevious],
            ['Next month', 'forward', onNext],
          ] as const
        ).map(([label, icon, onPress]) => (
          <Pressable
            key={label}
            style={[styles.arrow, !onPress && styles.arrowOff]}
            onPress={onPress}
            disabled={!onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
          >
            <LineIcon name={icon} color={theme.text} />
          </Pressable>
        ))}
      </View>

      <View style={styles.grid}>
        {DAYS.map((name) => (
          <View key={name} style={styles.cell}>
            <Text style={styles.dayName} accessibilityLabel={name}>
              {name[0]}
            </Text>
          </View>
        ))}
        {cells.map((day) => {
          if (day < 1) return <View key={day} style={styles.cell} />;
          const isToday = isThisMonth && day === today.getDate();
          const done = workouts.filter((w) => w.date.getDate() === day);
          if (done.length === 0) {
            return (
              <View key={day} style={styles.cell}>
                <View style={[styles.circle, isToday && styles.today]}>
                  <Text style={[styles.day, isToday && styles.todayText]}>{day}</Text>
                </View>
              </View>
            );
          }
          const { id, color, date } = done[0];
          const hasRecord = done.some((w) => w.hasRecord);
          return (
            <View key={day} style={styles.cell}>
              <Pressable
                style={styles.press}
                onPress={() => onPressWorkout(id)}
                accessibilityRole="button"
                accessibilityLabel={
                  `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}: ` +
                  done.map((w) => w.name).join(', ') +
                  (hasRecord ? ', new record' : '')
                }
              >
                <View style={[styles.circle, { backgroundColor: color }]}>
                  <Text style={[styles.day, styles.doneText, { color: textOn(color) }]}>{day}</Text>
                </View>
                {hasRecord && (
                  <View style={styles.trophy}>
                    <LineIcon name="trophy" color={theme.text} size={14} strokeWidth={2} />
                  </View>
                )}
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (theme: AppTheme) => ({
  ...sharedStyles(theme),
  calendar: {
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 16,
    borderRadius: 24,
    backgroundColor: theme.card,
  },
  header: { flexDirection: 'row' as const, alignItems: 'center' as const },
  titles: { paddingLeft: 6 },
  arrow: { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
  arrowOff: { opacity: 0.3 },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const },
  // A little under a seventh, so rounding never pushes Sunday to the next row
  cell: { width: '14.28%' as const, alignItems: 'center' as const },
  dayName: { fontFamily: font.regular, fontSize: 12, lineHeight: 20, color: theme.secondaryText },
  press: { width: 44, height: 44, alignItems: 'center' as const },
  circle: {
    width: 38,
    height: 38,
    marginVertical: 3,
    borderRadius: 19,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  today: { borderWidth: 1.5, borderColor: theme.text },
  day: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: theme.secondaryText },
  todayText: { fontFamily: font.semibold, color: theme.text },
  doneText: { fontFamily: font.semibold },
  trophy: {
    position: 'absolute' as const,
    top: -1,
    right: -1,
    width: 19,
    height: 19,
    borderRadius: 10,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: theme.card,
  },
});
