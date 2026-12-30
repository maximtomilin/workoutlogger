import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import LineIcon, { type LineIconName } from '@/components/LineIcon';
import WeeksChart from '@/components/WeeksChart';
import {
  exerciseTrends,
  formatAmount,
  fullWeeksSinceStart,
  setsPerMuscle,
  TREND_WEEKS,
  trainingWeeks,
  type ExerciseTrend,
  type HistoryEntry,
} from '@/services/trainingStats';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor } from '@/theme/workoutColors';

const WEEKS = 12;
const LINE = { width: 66, height: 28, edge: 4 };

const GROUPS: { title: string; icon: LineIconName; has: (percent: number) => boolean }[] = [
  { title: 'Going up', icon: 'up', has: (percent) => percent > 1 },
  { title: 'Flat', icon: 'flat', has: (percent) => Math.abs(percent) <= 1 },
  { title: 'Going down', icon: 'down', has: (percent) => percent < -1 },
];

function Sparkline({ points, color }: { points: number[]; color: string }) {
  const max = Math.max(...points);
  const min = Math.min(...points);
  // Small changes stay small: the full height is at least a fifth of the best value
  const range = Math.max(max - min, max * 0.2);
  const lowest = (max + min - range) / 2;
  const x = (i: number) =>
    LINE.edge + (i / (points.length - 1)) * (LINE.width - 2 * LINE.edge);
  const y = (value: number) =>
    LINE.height - LINE.edge - ((value - lowest) / range) * (LINE.height - 2 * LINE.edge);
  const last = points.length - 1;
  return (
    <Svg width={LINE.width} height={LINE.height}>
      <Path
        d={`M${points.map((value, i) => `${x(i)} ${y(value)}`).join('L')}`}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Circle cx={x(last)} cy={y(points[last])} r={3.5} fill={color} />
    </Svg>
  );
}

type Props = {
  history: HistoryEntry[];
  goal: number | null; // workout days per week
  onPressExercise: (id: string) => void;
};

export default function ProgressView({ history, goal, onPressExercise }: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const { weeks, fullWeeks, perMuscle, trends } = useMemo(
    () => ({
      weeks: trainingWeeks(history, WEEKS),
      fullWeeks: Math.min(WEEKS - 1, fullWeeksSinceStart(history)),
      perMuscle: setsPerMuscle(history),
      trends: exerciseTrends(history),
    }),
    [history]
  );
  const reached = weeks.slice(WEEKS - 1 - fullWeeks, -1).filter((w) => w.days >= (goal ?? 0)).length;
  const mostSets = Math.max(1, ...perMuscle.muscles.map((m) => m.sets));

  function renderTrend(trend: ExerciseTrend, index: number) {
    const { latest, latestSession: session, percent } = trend;
    const color = getWorkoutColor(session.workoutColor, session.workoutId ?? session.workoutName);
    return (
      <Pressable
        key={trend.exerciseId}
        style={[styles.trend, index > 0 && styles.divider]}
        onPress={() => onPressExercise(trend.exerciseId)}
        accessibilityRole="button"
        accessibilityHint="Opens the progress chart"
      >
        <View style={styles.fill}>
          <Text style={styles.trendName}>{trend.name}</Text>
          <Text style={styles.note}>
            {latest.weightKg > 0 ? `${latest.reps} × ${latest.weightKg} kg` : formatAmount({ value: latest.reps, unit: 'reps' })}
          </Text>
        </View>
        <Sparkline points={trend.points} color={theme.dark ? color.onDark : color.onLight} />
        <Text style={styles.percent}>
          {percent > 0 ? '+' : percent < 0 ? '−' : ''}
          {Math.abs(percent)}%
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.sections}>
      <View style={[styles.card, styles.gap]}>
        <View>
          <Text style={styles.heading}>Training days per week</Text>
          <Text style={styles.note}>
            {goal === null
              ? 'Your last 12 weeks'
              : fullWeeks === 0
                ? 'Your first week'
                : fullWeeks === 1
                  ? `Goal ${reached ? '' : 'not '}reached last week`
                  : `Goal reached in ${reached} of the last ${fullWeeks} weeks`}
          </Text>
        </View>
        <WeeksChart weeks={weeks} goal={goal} />
      </View>

      <View style={[styles.card, styles.gap]}>
        <View>
          <Text style={styles.heading}>Sets per muscle</Text>
          <Text style={styles.note}>
            {perMuscle.weeks === 0
              ? 'This week so far'
              : perMuscle.weeks === 1
                ? 'Last week'
                : `Average per week, over the last ${perMuscle.weeks} full weeks`}
          </Text>
        </View>
        <View style={styles.muscles}>
          {perMuscle.muscles.map(({ muscle, sets }) => (
            <View key={muscle} style={styles.muscle} accessible accessibilityLabel={`${muscle}: ${sets} sets`}>
              <Text style={styles.muscleName} numberOfLines={1}>
                {muscle}
              </Text>
              <View style={styles.barSpace}>
                <View style={[styles.bar, { width: `${(sets / mostSets) * 100}%` }]} />
                <Text style={styles.label}>{sets}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.card, styles.exercises]}>
        <Text style={styles.heading}>Your exercises</Text>
        <Text style={styles.note}>
          {trends.length === 0
            ? 'Do an exercise twice and you see here if it goes up or down.'
            : `Your last session against 4 sessions before, for exercises from the last ${TREND_WEEKS} weeks`}
        </Text>
        {GROUPS.map(({ title, icon, has }) => {
          const inGroup = trends
            .filter((t) => has(t.percent))
            .sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent));
          if (inGroup.length === 0) return null;
          return (
            <View key={title}>
              <View style={styles.groupTitle}>
                <LineIcon
                  name={icon}
                  color={icon === 'up' ? theme.success : theme.secondaryText}
                  size={18}
                  strokeWidth={2.2}
                />
                <Text style={styles.label}>
                  {title} ({inGroup.length})
                </Text>
              </View>
              {inGroup.map(renderTrend)}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (theme: AppTheme) => ({
  ...sharedStyles(theme),
  sections: { gap: 16 },
  gap: { gap: 12 },
  muscles: { gap: 10 },
  muscle: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 },
  muscleName: { width: 78, fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: theme.text },
  barSpace: {
    flex: 1,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingRight: 40, // room for the number after the longest bar
  },
  bar: {
    height: 14,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: theme.text,
  },
  exercises: { paddingBottom: 8 },
  groupTitle: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, marginTop: 16 },
  trend: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    minHeight: 62,
    paddingVertical: 8,
  },
  trendName: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: theme.text },
  percent: {
    minWidth: 46,
    textAlign: 'right' as const,
    fontFamily: font.semibold,
    fontSize: 14,
    lineHeight: 20,
    color: theme.text,
  },
});
