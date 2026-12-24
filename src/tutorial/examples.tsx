import { useState, type ComponentType, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import ColorPicker from '@/components/ColorPicker';
import HistoryCard from '@/components/HistoryCard';
import LineIcon from '@/components/LineIcon';
import OptionButton from '@/components/OptionButton';
import ProgressChart from '@/components/ProgressChart';
import SetRow, { SetRowTitles } from '@/components/SetRow';
import { StyledButton } from '@/components/StyledButton';
import ThemedSwitch from '@/components/ThemedSwitch';
import WeekStrip, { startOfWeek } from '@/components/WeekStrip';
import WorkoutCard from '@/components/WorkoutCard';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor, type WorkoutColorName } from '@/theme/workoutColors';
import type { TutorialExample } from '@/tutorial/parts';

// Made-up data in the app's own components. Nothing here loads or saves anything.

const WORKOUT = { name: 'Upper body', exerciseCount: 2, setCount: 7 };
const BLUE = getWorkoutColor('blue', '');
const GREEN = getWorkoutColor('green', '');

function PlanExample() {
  const styles = useAppStyles(makeStyles);
  const [color, setColor] = useState<WorkoutColorName>('blue');
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.label}>Name</Text>
        <Field>{WORKOUT.name}</Field>
        <Text style={styles.label}>Color</Text>
        <ColorPicker value={color} onChange={setColor} />
      </View>
      <WorkoutCard {...WORKOUT} color={getWorkoutColor(color, '').fill} note="Never done" />
    </>
  );
}

function ExercisesExample() {
  const styles = useAppStyles(makeStyles);
  return (
    <>
      {[
        { name: 'Bench press', muscle: 'Chest', sets: 4, from: 6, to: 8 },
        { name: 'Seated row', muscle: 'Back', sets: 3, from: 8, to: 12 },
      ].map((exercise) => (
        <View key={exercise.name} style={styles.card}>
          <View>
            <Text style={styles.itemTitle}>{exercise.name}</Text>
            <Text style={styles.note}>{exercise.muscle}</Text>
          </View>
          <View style={styles.numbers}>
            <Field small>{exercise.sets}</Field>
            <Text style={styles.note}>sets</Text>
            <Field small>{exercise.from}</Field>
            <Text style={styles.note}>to</Text>
            <Field small>{exercise.to}</Field>
            <Text style={styles.note}>reps</Text>
          </View>
        </View>
      ))}
      <ButtonPicture label="Add exercise" />
    </>
  );
}

function ExtrasExample() {
  const styles = useAppStyles(makeStyles);
  const [timer, setTimer] = useState(true);
  const [temporary, setTemporary] = useState(false);
  return (
    <>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.fill}>
            <Text style={styles.itemTitle}>Rest timer</Text>
            <Text style={styles.note}>Start a countdown after checking off each set.</Text>
          </View>
          <ThemedSwitch value={timer} onValueChange={setTimer} label="Rest timer" />
        </View>
        {timer && <Field>01:30</Field>}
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
    </>
  );
}

function BeginExample() {
  const [begun, setBegun] = useState(false);
  return (
    <WorkoutCard
      {...WORKOUT}
      color={BLUE.fill}
      note={begun ? 'Started, waiting for you' : 'Last done 14 Dec'}
      action={{ label: begun ? 'Continue' : 'Begin', onPress: () => setBegun(!begun) }}
    />
  );
}

const SET_HINTS = [
  'Try it: tap the first circle.',
  'Saved. With a rest timer, the countdown starts.',
  'Halfway there.',
  'One more to go.',
  'All sets done. That is all there is to it.',
];

function SetsExample() {
  const styles = useAppStyles(makeStyles);
  const [done, setDone] = useState([false, false, false, false]);
  const count = done.filter(Boolean).length;
  return (
    <>
      <View style={[styles.card, styles.sets]}>
        <View style={styles.row}>
          <View style={styles.fill}>
            <Text style={styles.itemTitle}>Bench press</Text>
            <Text style={styles.note}>Chest, 6 to 8 reps</Text>
          </View>
          {count > 0 && (
            <View style={styles.rest}>
              <Text style={styles.restText}>Rest 1:30</Text>
            </View>
          )}
        </View>
        <SetRowTitles />
        {done.map((isDone, index) => (
          <SetRow
            key={index}
            setNumber={index + 1}
            weight={isDone ? '70' : ''}
            reps={isDone ? '6' : ''}
            lastWeight="70"
            lastReps="6"
            done={isDone}
            color={BLUE.fill}
            onToggle={() => setDone(done.map((d, i) => (i === index ? !d : d)))}
          />
        ))}
      </View>
      <Text style={styles.hint} accessibilityLiveRegion="polite">
        {SET_HINTS[count]}
      </Text>
    </>
  );
}

function SwapExample() {
  const styles = useAppStyles(makeStyles);
  const [swapped, setSwapped] = useState(false);
  return (
    <>
      <View style={[styles.card, styles.row]}>
        <View style={styles.fill} accessibilityLiveRegion="polite">
          <Text style={styles.itemTitle}>{swapped ? 'Lat pulldown' : 'Seated row'}</Text>
          <Text style={styles.note}>Back, 8 to 12 reps</Text>
        </View>
        <StyledButton
          label={swapped ? 'Swap back' : 'Swap'}
          variant="secondary"
          onPress={() => setSwapped(!swapped)}
        />
      </View>
      <ButtonPicture label="Finish workout" primary />
    </>
  );
}

function HistoryExample() {
  const styles = useAppStyles(makeStyles);
  const [expanded, setExpanded] = useState(true);
  return (
    <HistoryCard
      name={WORKOUT.name}
      color={BLUE.fill}
      date={new Date(2026, 11, 21)}
      durationMin={52}
      setCount={WORKOUT.setCount}
      totalVolume={3330}
      expanded={expanded}
      onToggle={() => setExpanded(!expanded)}
    >
      <View>
        <Text style={styles.label}>Bench press</Text>
        <Text style={styles.note}>4 sets of 6 × 70 kg</Text>
      </View>
      <View>
        <Text style={styles.label}>Seated row</Text>
        <Text style={styles.note}>3 sets of 10 × 55 kg</Text>
      </View>
      <View style={styles.row}>
        <ButtonPicture label="Export" fill />
        <ButtonPicture label="Remove" fill />
      </View>
    </HistoryCard>
  );
}

const CHART_POINTS = [
  { time: new Date(2026, 10, 16).getTime(), value: 60, label: '60 kg on 16 Nov' },
  { time: new Date(2026, 10, 23).getTime(), value: 61.25, label: '61.25 kg on 23 Nov' },
  { time: new Date(2026, 10, 30).getTime(), value: 62.5, label: '62.5 kg on 30 Nov' },
  { time: new Date(2026, 11, 7).getTime(), value: 65, label: '65 kg on 7 Dec' },
  { time: new Date(2026, 11, 14).getTime(), value: 66.25, label: '66.25 kg on 14 Dec' },
  { time: new Date(2026, 11, 21).getTime(), value: 70, label: '70 kg on 21 Dec' },
];

function ChartExample() {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  return (
    <>
      <View style={[styles.card, styles.between]}>
        {[
          { label: 'Best', value: '70 kg' },
          { label: 'Latest', value: '70 kg' },
          { label: 'Since first', value: '+10 kg' },
        ].map((stat) => (
          <View key={stat.label}>
            <Text style={styles.note}>{stat.label}</Text>
            <Text style={styles.statValue}>{stat.value}</Text>
          </View>
        ))}
      </View>
      <View style={styles.card}>
        <Text style={styles.itemTitle}>Max weight per session</Text>
        <ProgressChart
          points={CHART_POINTS}
          color={theme.dark ? BLUE.onDark : BLUE.fill}
          description="Bench press rises from 60 to 70 kg"
        />
      </View>
    </>
  );
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function GoalExample() {
  const styles = useAppStyles(makeStyles);
  const [byDay, setByDay] = useState(true);
  const [days, setDays] = useState([1, 3, 5]);
  const [target, setTarget] = useState(3);

  const toggleDay = (day: number) =>
    setDays(days.includes(day) ? days.filter((d) => d !== day) : [...days, day]);

  return (
    <View style={styles.card}>
      <Text style={styles.itemTitle}>Weekly workout goal</Text>
      <View style={styles.options}>
        <OptionButton
          label="Choose days"
          role="radio"
          selected={byDay}
          onPress={() => setByDay(true)}
        />
        <OptionButton
          label="Weekly target"
          role="radio"
          selected={!byDay}
          onPress={() => setByDay(false)}
        />
      </View>
      <Text style={styles.note}>
        {byDay
          ? 'Pick your usual days. Workouts on other days still count toward the goal.'
          : 'How many times per week?'}
      </Text>
      <View style={styles.options}>
        {DAYS.map((day, index) =>
          byDay ? (
            <OptionButton
              key={day}
              label={day}
              role="checkbox"
              selected={days.includes(index + 1)}
              onPress={() => toggleDay(index + 1)}
            />
          ) : (
            <OptionButton
              key={index}
              label={String(index + 1)}
              role="radio"
              selected={target === index + 1}
              onPress={() => setTarget(index + 1)}
              accessibilityLabel={`${index + 1} ${index === 0 ? 'workout' : 'workouts'} per week`}
            />
          )
        )}
      </View>
    </View>
  );
}

function StreakExample() {
  const styles = useAppStyles(makeStyles);
  const monday = startOfWeek();
  const dayOfThisWeek = (offset: number) =>
    new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset, 12).toISOString();
  return (
    <>
      <View style={styles.card}>
        <View style={[styles.between, styles.baseline]}>
          <Text style={styles.heading}>6 day streak</Text>
          <Text style={styles.note}>2 of 3 this week</Text>
        </View>
        <WeekStrip
          workouts={[
            { completedAt: dayOfThisWeek(2), color: GREEN.fill },
            { completedAt: dayOfThisWeek(0), color: BLUE.fill },
          ]}
          scheduledDays={[1, 3, 5]}
        />
      </View>
      <View style={styles.legend}>
        <View style={styles.legendRow}>
          <View style={[styles.circle, { backgroundColor: BLUE.fill }]}>
            <LineIcon name="check" color="#FFFFFF" size={18} strokeWidth={2} />
          </View>
          <Text style={[styles.legendText, styles.fill]}>
            Workout done, in that workout's color
          </Text>
        </View>
        <View style={styles.legendRow}>
          <View style={[styles.circle, styles.planned]} />
          <Text style={[styles.legendText, styles.fill]}>A day you planned</Text>
        </View>
      </View>
    </>
  );
}

function FriendsExample() {
  const styles = useAppStyles(makeStyles);
  return (
    <>
      <View style={[styles.card, styles.tight]}>
        <Text style={styles.label}>Your friend code</Text>
        <Text style={styles.friendCode}>EXAMPLE1</Text>
        <Text style={styles.note}>Share this code so others can add you.</Text>
      </View>
      <View style={[styles.card, styles.tight]}>
        <Text style={styles.label}>Your friends</Text>
        {[
          { name: 'Friend one', streak: 12 },
          { name: 'Friend two', streak: 3 },
        ].map((friend, index) => (
          <View key={friend.name} style={[styles.friend, index > 0 && styles.divider]}>
            <Text style={[styles.itemTitle, styles.fill]}>{friend.name}</Text>
            <View style={styles.friendStreak}>
              <Text style={styles.itemTitle}>{friend.streak}</Text>
              <Text style={styles.note}>day streak</Text>
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

// Looks like an input, but is only a picture of one
function Field({ children, small }: { children: ReactNode; small?: boolean }) {
  const styles = useAppStyles(makeStyles);
  return (
    <View style={[styles.field, small && styles.smallField]}>
      <Text style={[styles.body, small && styles.label]}>{children}</Text>
    </View>
  );
}

// A button of another screen that does nothing here, so screen readers and the Tab key skip it
function ButtonPicture({
  label,
  primary = false,
  fill = false,
}: {
  label: string;
  primary?: boolean;
  fill?: boolean;
}) {
  const styles = useAppStyles(makeStyles);
  return (
    <View
      style={[styles.button, primary && styles.primaryButton, fill && styles.fill]}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={[styles.label, primary && styles.primaryLabel]}>{label}</Text>
    </View>
  );
}

export const EXAMPLES: Record<TutorialExample, ComponentType> = {
  plan: PlanExample,
  exercises: ExercisesExample,
  extras: ExtrasExample,
  begin: BeginExample,
  sets: SetsExample,
  swap: SwapExample,
  history: HistoryExample,
  chart: ChartExample,
  goal: GoalExample,
  streak: StreakExample,
  friends: FriendsExample,
};

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    ...shared,
    card: { ...shared.card, gap: 12 },
    tight: { gap: 6 },
    sets: { padding: 18, gap: 10 },
    between: { flexDirection: 'row' as const, justifyContent: 'space-between' as const },
    baseline: { alignItems: 'baseline' as const },
    options: { flexDirection: 'row' as const, gap: 6 },
    numbers: {
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      alignItems: 'center' as const,
      gap: 6,
    },
    field: {
      minHeight: 44,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 8,
      justifyContent: 'center' as const,
      backgroundColor: theme.field,
    },
    smallField: { minWidth: 46, paddingHorizontal: 4, alignItems: 'center' as const },
    button: {
      minHeight: 44,
      borderRadius: 27,
      borderWidth: 1.5,
      borderColor: theme.border,
      paddingHorizontal: 20,
      paddingVertical: 8,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    primaryButton: { minHeight: 54, borderWidth: 0, backgroundColor: theme.primary },
    primaryLabel: { fontSize: 16, lineHeight: 24, color: theme.primaryText },
    rest: { borderRadius: 14, paddingVertical: 4, paddingHorizontal: 12, backgroundColor: BLUE.fill },
    restText: { fontFamily: font.semibold, fontSize: 13, lineHeight: 20, color: '#FFFFFF' },
    hint: { ...shared.label, textAlign: 'center' as const },
    statValue: { fontFamily: font.semibold, fontSize: 22, lineHeight: 30, color: theme.text },
    legend: { gap: 12, padding: 4 },
    legendRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14 },
    legendText: { fontFamily: font.regular, fontSize: 14, lineHeight: 22, color: theme.text },
    circle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    planned: { borderWidth: 2, borderColor: theme.text },
    friendCode: {
      fontFamily: font.semibold,
      fontSize: 24,
      lineHeight: 34,
      letterSpacing: 2,
      color: theme.text,
    },
    friend: {
      minHeight: 56,
      paddingVertical: 6,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 10,
    },
    friendStreak: { alignItems: 'flex-end' as const },
  };
};
