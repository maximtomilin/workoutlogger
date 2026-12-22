import { useEffect, useId, useMemo, useState, type ComponentProps } from 'react';
import {
  Animated,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import LineIcon, { type LineIconName } from '@/components/LineIcon';
import { useTabSlide, type TabSlide } from '@/components/useTabSlide';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

type Props = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0] & {
  icons: LineIconName[]; // in the order of the tabs
  slide: TabSlide;
};

const MAX_WIDTH = 488;
const SIDE_MARGIN = 16;
const BAR_HEIGHT = 68;
const RISE = 30; // room above the bar for the top half of the circle
const TOTAL_HEIGHT = BAR_HEIGHT + RISE;
const CORNER = 20;
const BALL = 50;
const NOTCH_RADIUS = 31;
const NOTCH_HALF_WIDTH = 46;
const EDGE = 45; // from the side of the bar to the center of the first and last tab
const ITEM_WIDTH = 84;
const BOTTOM_GAP = 12;

const AnimatedPath = Animated.createAnimatedComponent(Path);

// Space a tab screen leaves at the bottom so its last item can scroll clear of the bar
export function useTabBarSpace(): number {
  return TOTAL_HEIGHT + BOTTOM_GAP + useSafeAreaInsets().bottom + 20;
}

// The bar's outline with a round notch at `center`. Near the sides the corner and the curve into
// the notch get tighter to make room. Every outline has the same commands, so it can be animated.
function barOutline(width: number, center: number): string {
  const side = (room: number) => {
    const corner = Math.min(CORNER, Math.max(8, room - NOTCH_HALF_WIDTH));
    const reach = Math.min(NOTCH_HALF_WIDTH, room - corner);
    const curve = (reach * reach - NOTCH_RADIUS * NOTCH_RADIUS) / (2 * NOTCH_RADIUS);
    const touch = NOTCH_RADIUS / (NOTCH_RADIUS + curve);
    return { corner, reach, curve, x: reach * touch, y: curve * touch };
  };
  const l = side(center);
  const r = side(width - center);
  const n = (value: number) => value.toFixed(2);
  const arc = (radius: number, sweep: 0 | 1, x: number, y: number) =>
    `A${n(radius)} ${n(radius)} 0 0 ${sweep} ${n(x)} ${n(y)}`;

  return [
    `M0 ${n(l.corner)}`,
    arc(l.corner, 1, l.corner, 0),
    `L${n(center - l.reach)} 0`,
    arc(l.curve, 1, center - l.x, l.y),
    arc(NOTCH_RADIUS, 0, center + r.x, r.y),
    arc(r.curve, 1, center + r.reach, 0),
    `L${n(width - r.corner)} 0`,
    arc(r.corner, 1, width, r.corner),
    `L${n(width)} ${BAR_HEIGHT - CORNER}`,
    arc(CORNER, 1, width - CORNER, BAR_HEIGHT),
    `L${CORNER} ${BAR_HEIGHT}`,
    arc(CORNER, 1, 0, BAR_HEIGHT - CORNER),
    'Z',
  ].join('');
}

function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

export default function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
  icons,
  slide,
}: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  const keyboardOpen = useKeyboardOpen();
  const window = useWindowDimensions();
  const width = Math.min(window.width - SIDE_MARGIN * 2, MAX_WIDTH);
  const last = state.routes.length - 1;

  // Unique, because opening the tabs again can leave a hidden copy of this bar on the page
  const fadeId = `fade-${useId().replace(/\W/g, '')}`;
  const { position } = slide;
  useTabSlide(slide, state.index);

  const { centers, outline, ballX } = useMemo(() => {
    const center = (tab: number) => EDGE + (tab * (width - EDGE * 2)) / last;
    const steps = Array.from({ length: last * 10 + 1 }, (_, i) => i / 10);
    return {
      centers: state.routes.map((_, i) => center(i)),
      outline: position.interpolate({
        inputRange: steps,
        outputRange: steps.map((tab) => barOutline(width, center(tab))),
      }),
      ballX: position.interpolate({
        inputRange: [0, last],
        outputRange: [center(0) - BALL / 2, center(last) - BALL / 2],
      }),
    };
  }, [last, position, state.routes, width]);

  if (keyboardOpen) return null;

  const bottom = insets.bottom + BOTTOM_GAP;
  const fadeHeight = bottom + TOTAL_HEIGHT - 8;

  return (
    <View style={styles.container} pointerEvents="box-none">
      <View style={[styles.fade, { height: fadeHeight }]} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={theme.background} stopOpacity={0} />
              <Stop offset="0.4" stopColor={theme.background} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${fadeId})`} />
        </Svg>
      </View>

      <View style={[styles.bar, { width, marginBottom: bottom }]} accessibilityRole="tablist">
        <Svg width={width} height={BAR_HEIGHT} style={styles.outline}>
          <AnimatedPath d={outline as unknown as string} fill={theme.tabBar} />
        </Svg>
        <Animated.View style={[styles.ball, { transform: [{ translateX: ballX }] }]} />

        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const title = descriptors[route.key].options.title ?? route.name;
          const near = position.interpolate({
            inputRange: [index - 0.7, index, index + 0.7],
            outputRange: [0, 1, 0],
            extrapolate: 'clamp',
          });
          const color = focused ? theme.text : theme.tabBarInactive;

          return (
            <Pressable
              key={route.key}
              style={[styles.item, { left: centers[index] - ITEM_WIDTH / 2 }]}
              onPress={() => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={title}
            >
              <Animated.View
                style={[
                  styles.icon,
                  {
                    transform: [
                      { translateY: near.interpolate({ inputRange: [0, 1], outputRange: [0, -27] }) },
                      { scale: near.interpolate({ inputRange: [0, 1], outputRange: [0.84, 1] }) },
                    ],
                  },
                ]}
              >
                <LineIcon name={icons[index]} color={color} size={24} strokeWidth={1.5} />
              </Animated.View>
              <Animated.View
                style={[
                  styles.labelBox,
                  {
                    transform: [
                      { translateY: near.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
                    ],
                  },
                ]}
              >
                <Text style={[styles.label, focused && styles.labelFocused, { color }]} numberOfLines={1}>
                  {title}
                </Text>
              </Animated.View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (theme: AppTheme) => ({
  container: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, alignItems: 'center' as const },
  fade: { position: 'absolute' as const, left: 0, right: 0, bottom: 0 },
  bar: {
    height: TOTAL_HEIGHT,
    ...(Platform.OS === 'web'
      ? { filter: `drop-shadow(0 8px 14px rgba(23, 24, 26, ${theme.dark ? 0.4 : 0.08}))` }
      : null),
  },
  outline: { ...StyleSheet.absoluteFill, top: RISE },
  ball: {
    position: 'absolute' as const,
    left: 0,
    top: RISE - BALL / 2,
    width: BALL,
    height: BALL,
    borderRadius: BALL / 2,
    backgroundColor: theme.tabBar,
  },
  item: { position: 'absolute' as const, top: 0, width: ITEM_WIDTH, height: TOTAL_HEIGHT },
  icon: { position: 'absolute' as const, left: (ITEM_WIDTH - 24) / 2, top: 45, width: 24, height: 24 },
  labelBox: { position: 'absolute' as const, left: 0, right: 0, top: 68 },
  label: { fontFamily: font.medium, fontSize: 11, lineHeight: 16, textAlign: 'center' as const },
  labelFocused: { fontFamily: font.semibold },
});
