import { Text, View } from 'react-native';
import LineIcon from '@/components/LineIcon';
import { textOn } from '@/theme/colorMath';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const weekday = (date: Date) => (date.getDay() + 6) % 7; // 0 is Monday

export function startOfWeek(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - weekday(now));
}

type Props = {
  workouts: { completedAt: string; color: string }[]; // this week's, latest first
  scheduledDays: number[]; // 1 is Monday
};

// A day with a workout is filled with that workout's color. A planned day has a solid ring.
export default function WeekStrip({ workouts, scheduledDays }: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const today = weekday(new Date());

  return (
    <View style={styles.week}>
      {DAYS.map((day, index) => {
        const done = workouts.find((w) => weekday(new Date(w.completedAt)) === index);
        const planned = scheduledDays.includes(index + 1);
        return (
          <View
            key={day}
            style={styles.day}
            accessible
            accessibilityLabel={`${day}: ${done ? 'workout done' : planned ? 'planned' : 'no workout'}`}
          >
            <View
              style={[
                styles.circle,
                planned && styles.planned,
                done && { borderWidth: 0, backgroundColor: done.color },
              ]}
            >
              {done && <LineIcon name="check" color={textOn(done.color)} size={18} strokeWidth={2} />}
            </View>
            <Text style={[styles.name, index === today && { fontFamily: font.semibold, color: theme.text }]}>
              {day}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (theme: AppTheme) => ({
  week: { flexDirection: 'row' as const, justifyContent: 'space-between' as const },
  day: { alignItems: 'center' as const, gap: 6 },
  circle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderStyle: 'dotted' as const,
    borderColor: theme.border,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  planned: { borderStyle: 'solid' as const, borderColor: theme.text },
  name: { fontFamily: font.regular, fontSize: 12, lineHeight: 18, color: theme.secondaryText },
});
