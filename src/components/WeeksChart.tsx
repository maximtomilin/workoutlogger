import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import type { TrainingWeek } from '@/services/trainingStats';
import { font, useAppTheme } from '@/theme/useAppTheme';

type Props = {
  weeks: TrainingWeek[]; // oldest first, this week last
  goal: number | null;
};

const BASE = 112; // y of the bottom of the bars
const TOP = 28; // room for the name of the goal line
const HEIGHT = 146;
const MAX_BAR = 18;

const plural = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`;

// Bars that reach the goal are dark, the others grey. Tap or drag to read a week.
export default function WeeksChart({ weeks, goal }: Props) {
  const theme = useAppTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState(weeks.length - 1);

  const slot = width / weeks.length;
  const bar = Math.min(MAX_BAR, slot * 0.7);
  const max = Math.max(goal ?? 1, ...weeks.map((w) => w.days));
  const y = (days: number) => BASE - (days / max) * (BASE - TOP);
  const week = weeks[selected];
  const weeksAgo = weeks.length - 1;

  const select = (position: number) =>
    setSelected(Math.min(weeks.length - 1, Math.max(0, Math.floor(position / slot))));

  const axisText = { fontSize: 12, fontFamily: font.regular, fill: theme.secondaryText };

  return (
    <View style={{ gap: 6 }}>
      <Text
        style={{ fontFamily: font.semibold, fontSize: 14, lineHeight: 22, color: theme.text }}
        accessibilityLiveRegion="polite"
      >
        {selected === weeksAgo
          ? 'This week so far'
          : `Week of ${week.start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}
        : {plural(week.days)}
      </Text>
      <View
        style={{ height: HEIGHT }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => select(e.nativeEvent.locationX)}
        onResponderMove={(e) => select(e.nativeEvent.locationX)}
        onPointerMove={Platform.OS === 'web' ? (e) => select(e.nativeEvent.offsetX) : undefined}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Training days in each of the last ${weeks.length} weeks, oldest first: ${weeks
          .map((w) => w.days)
          .join(', ')}`}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT} pointerEvents="none">
            <Line x1={0} x2={width} y1={BASE + 0.5} y2={BASE + 0.5} stroke={theme.border} strokeWidth={1} />
            {weeks.map(({ start, days }, i) => {
              const left = i * slot + (slot - bar) / 2;
              const top = y(days);
              if (days === 0) return null;
              return (
                <Path
                  key={start.getTime()}
                  d={`M${left} ${BASE}V${top + 4}q0 -4 4 -4h${bar - 8}q4 0 4 4V${BASE}Z`}
                  fill={goal === null || days >= goal ? theme.text : theme.disabledText}
                />
              );
            })}
            <Circle
              cx={(selected + 0.5) * slot}
              cy={BASE + 8}
              r={2.5}
              fill={theme.secondaryText}
            />
            {goal !== null && (
              <>
                <Line
                  x1={0}
                  x2={width}
                  y1={y(goal)}
                  y2={y(goal)}
                  stroke={theme.secondaryText}
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />
                <SvgText x={width} y={y(max) - 8} textAnchor="end" {...axisText}>
                  {`Goal: ${goal}`}
                </SvgText>
              </>
            )}
            <SvgText x={0} y={HEIGHT - 8} textAnchor="start" {...axisText}>
              {`${weeksAgo} weeks ago`}
            </SvgText>
            <SvgText x={width} y={HEIGHT - 8} textAnchor="end" {...axisText}>
              Now
            </SvgText>
          </Svg>
        )}
      </View>
    </View>
  );
}
