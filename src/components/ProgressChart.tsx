import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { font, useAppTheme } from '@/theme/useAppTheme';

export type ChartPoint = { time: number; value: number; label: string };

type Props = {
  points: ChartPoint[]; // oldest first
  color: string;
  wholeNumbers?: boolean; // for values such as reps
  height?: number;
  description?: string; // read out by screen readers
};

const PAD_SIDE = 8;
const PAD_RIGHT = 44; // room for the numbers of the lines
const PAD_TOP = 12;
const PAD_BOTTOM = 28;
const TICKS = 3;

const formatDate = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export default function ProgressChart({
  points,
  color,
  wholeNumbers = false,
  height = 190,
  description = 'Line chart. Every session is listed below it.',
}: Props) {
  const theme = useAppTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  // Give the line some breathing room, and never go below zero
  const pad = max === min ? 5 : (max - min) * 0.15;
  const lowest = Math.max(0, min - pad);
  const lo = wholeNumbers ? Math.floor(lowest) : lowest;
  // For whole numbers the range is even, so the line in the middle has a whole number too
  const hi = wholeNumbers ? lo + 2 * Math.ceil((max + pad - lo) / 2) : max + pad;

  const right = width - PAD_RIGHT;
  const innerW = Math.max(0, right - PAD_SIDE);
  const innerH = height - PAD_TOP - PAD_BOTTOM;
  const t0 = points[0].time;
  const t1 = points[points.length - 1].time;

  const x = (time: number) =>
    t1 === t0 ? PAD_SIDE + innerW / 2 : PAD_SIDE + ((time - t0) / (t1 - t0)) * innerW;
  const y = (value: number) => PAD_TOP + (1 - (value - lo) / (hi - lo)) * innerH;

  const ticks = Array.from({ length: TICKS }, (_, i) => lo + (i * (hi - lo)) / (TICKS - 1));
  const shown = points[selected ?? points.length - 1] ?? points[points.length - 1];

  function selectNearest(position: number) {
    const distance = (p: ChartPoint) => Math.abs(x(p.time) - position);
    setSelected(
      points.reduce((best, p, i) => (distance(p) < distance(points[best]) ? i : best), 0)
    );
  }

  const axisText = { fontSize: 12, fontFamily: font.regular, fill: theme.secondaryText };

  return (
    <View style={{ gap: 8 }}>
      <Text
        style={{ fontFamily: font.regular, fontSize: 13, lineHeight: 20, color: theme.secondaryText }}
        accessibilityLiveRegion="polite"
      >
        {shown.label}
      </Text>
      <View
        style={{ height }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        // Tap or drag to read a session; with a mouse, hovering is enough
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => selectNearest(e.nativeEvent.locationX)}
        onResponderMove={(e) => selectNearest(e.nativeEvent.locationX)}
        onPointerMove={
          Platform.OS === 'web' ? (e) => selectNearest(e.nativeEvent.offsetX) : undefined
        }
        accessible
        accessibilityRole="image"
        accessibilityLabel={description}
      >
        {width > 0 && (
          <Svg width={width} height={height} pointerEvents="none">
            {ticks.map((tick) => (
              <Line
                key={`grid-${tick}`}
                x1={0}
                x2={right}
                y1={y(tick)}
                y2={y(tick)}
                stroke={theme.border}
                strokeWidth={1}
              />
            ))}
            {ticks.map((tick) => (
              <SvgText key={`label-${tick}`} x={width} y={y(tick) + 4} textAnchor="end" {...axisText}>
                {Number(tick.toFixed(1))}
              </SvgText>
            ))}

            <Line
              x1={x(shown.time)}
              x2={x(shown.time)}
              y1={PAD_TOP}
              y2={height - PAD_BOTTOM}
              stroke={theme.secondaryText}
              strokeWidth={1}
            />
            {points.length > 1 && (
              <Polyline
                points={points.map((p) => `${x(p.time)},${y(p.value)}`).join(' ')}
                fill="none"
                stroke={color}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
            <Circle
              cx={x(shown.time)}
              cy={y(shown.value)}
              r={6}
              fill={color}
              stroke={theme.card}
              strokeWidth={2.5}
            />

            {t1 === t0 ? (
              <SvgText x={x(t0)} y={height - 6} textAnchor="middle" {...axisText}>
                {formatDate(t0)}
              </SvgText>
            ) : (
              <>
                <SvgText x={0} y={height - 6} textAnchor="start" {...axisText}>
                  {formatDate(t0)}
                </SvgText>
                <SvgText x={right} y={height - 6} textAnchor="end" {...axisText}>
                  {formatDate(t1)}
                </SvgText>
              </>
            )}
          </Svg>
        )}
      </View>
    </View>
  );
}
