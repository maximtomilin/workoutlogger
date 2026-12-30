import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import KeepTouch from '@/components/KeepTouch';
import LineIcon from '@/components/LineIcon';
import { dropIndex, room, rowShift, type RowLayout } from '@/components/reorder';
import { useAppTheme } from '@/theme/useAppTheme';

const SCROLL_EDGE = 80; // the screen scrolls while the finger is this close to its top or bottom
const SCROLL_SPEED = 12; // at most, in pixels per frame

// Keeps the browser from scrolling or selecting text when the handle is dragged
const WEB_HANDLE = { cursor: 'grab', touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle;

type DragScroll = {
  ref: RefObject<ScrollViewInstance | null>;
  offset: RefObject<number>;
  contentHeight: RefObject<number>;
  onScroll: RefObject<((offset: number) => void) | null>; // set while dragging
  setDragging: (dragging: boolean) => void;
};

// Connects a list to the ScrollView it is in: spread `scrollProps` on the ScrollView and give
// `scroll` to the list
export function useDragScroll() {
  const ref = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const contentHeight = useRef(0);
  const onScroll = useRef<((offset: number) => void) | null>(null);
  const [dragging, setDragging] = useState(false);
  const scroll: DragScroll = { ref, offset, contentHeight, onScroll, setDragging };
  return {
    scroll,
    scrollProps: {
      ref,
      scrollEventThrottle: 16,
      // In a browser this would hide the scroll bar, and the handle already keeps touches to itself
      scrollEnabled: Platform.OS === 'web' || !dragging,
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        const { y } = event.nativeEvent.contentOffset;
        if (onScroll.current) onScroll.current(y);
        else offset.current = y;
      },
      onContentSizeChange: (_width: number, height: number) => {
        contentHeight.current = height;
      },
    },
  };
}

type HandleProps = {
  label: string;
  disabled: boolean;
  onStart: () => void;
  onDrag: (distance: number, pageY: number) => void;
  onEnd: (dropped: boolean) => void;
  onStep: (step: 1 | -1) => void; // without dragging: by keyboard or screen reader
};

function DragHandle(props: HandleProps) {
  const theme = useAppTheme();
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.current.disabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => latest.current.onStart(),
      onPanResponderMove: (_event, { dy, moveY }) => latest.current.onDrag(dy, moveY),
      onPanResponderRelease: ({ nativeEvent: { pageY } }, { y0 }) => {
        // A quick finger is lifted past the last movement that was reported
        latest.current.onDrag(pageY - y0, pageY);
        latest.current.onEnd(true);
      },
      onPanResponderTerminate: () => latest.current.onEnd(false),
    })
  );
  const { label, disabled, onStep } = props;
  return (
    <View
      {...responder.panHandlers}
      onKeyDown={(event) => {
        const { key } = event.nativeEvent;
        if (key !== 'ArrowUp' && key !== 'ArrowDown') return;
        event.preventDefault();
        if (!disabled) onStep(key === 'ArrowUp' ? -1 : 1);
      }}
      style={[
        { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
        disabled && { opacity: 0.5 },
        Platform.OS === 'web' && WEB_HANDLE,
      ]}
      focusable
      accessible
      tabIndex={0}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Drag up or down to change the order"
      accessibilityState={{ disabled }}
      accessibilityActions={[
        { name: 'moveUp', label: 'Move up' },
        { name: 'moveDown', label: 'Move down' },
      ]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (!disabled) onStep(nativeEvent.actionName === 'moveUp' ? -1 : 1);
      }}
    >
      <LineIcon name="drag" color={theme.secondaryText} />
    </View>
  );
}

type Drag = {
  from: number;
  to: number;
  rows: RowLayout[];
  startOffset: number;
  distance: number; // of the finger
  pageY: number | null; // of the finger, once it has moved
  view: { top: number; height: number } | null; // the ScrollView on the screen
  frame: number;
  scrolling: boolean;
};

type Props<T> = {
  items: T[];
  keyOf: (item: T) => string;
  nameOf: (item: T) => string;
  onMove: (from: number, to: number) => void;
  renderItem: (item: T, index: number, handle: ReactNode) => ReactNode;
  scroll: DragScroll;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  draggedStyle?: StyleProp<ViewStyle>;
};

// A list whose rows can be dragged into another order by their handle
export default function ReorderableList<T>({
  items,
  keyOf,
  nameOf,
  onMove,
  renderItem,
  scroll,
  disabled = false,
  style,
  draggedStyle,
}: Props<T>) {
  const layouts = useRef(new Map<string, RowLayout>());
  const shifts = useRef(new Map<string, Animated.Value>());
  const drag = useRef<Drag | null>(null);
  const [draggedKey, setDraggedKey] = useState<string | null>(null);
  const [draggedY] = useState(() => new Animated.Value(0));

  function shiftOf(key: string): Animated.Value {
    let value = shifts.current.get(key);
    if (!value) shifts.current.set(key, (value = new Animated.Value(0)));
    return value;
  }

  const wantedDistance = (current: Drag) =>
    current.distance + scroll.offset.current - current.startOffset;

  // Puts the dragged row under the finger, but not outside the list, and lets the other rows make room
  function update() {
    const current = drag.current;
    if (!current) return;
    const { up, down } = room(current.rows, current.from);
    const distance = Math.min(down, Math.max(-up, wantedDistance(current)));
    draggedY.setValue(distance);
    const to = dropIndex(current.rows, current.from, distance);
    if (to === current.to) return;
    current.to = to;
    items.forEach((item, i) => {
      Animated.timing(shiftOf(keyOf(item)), {
        toValue: rowShift(current.rows, current.from, to, i),
        duration: 150,
        useNativeDriver: false,
      }).start();
    });
  }
  const latestUpdate = useRef(update);
  useEffect(() => {
    latestUpdate.current = update;
  });

  function scrollNearEdge() {
    const current = drag.current;
    if (!current) return;
    current.frame = requestAnimationFrame(scrollNearEdge);
    current.scrolling = false;
    if (!current.view || current.pageY === null) return;
    const { top, height } = current.view;
    const above = top + SCROLL_EDGE - current.pageY;
    const below = current.pageY - (top + height - SCROLL_EDGE);
    const speed = (depth: number) => Math.min(1, depth / SCROLL_EDGE) * SCROLL_SPEED;
    const { up, down } = room(current.rows, current.from);
    const wanted = wantedDistance(current);
    // Only in the direction of the finger, and no further than the list
    let step = 0;
    if (above > 0 && current.distance < 0 && wanted > -up) step = -speed(above);
    else if (below > 0 && current.distance > 0 && wanted < down) step = speed(below);
    const end = Math.max(0, scroll.contentHeight.current - height);
    const next = Math.min(end, Math.max(0, scroll.offset.current + step));
    if (step === 0 || next === scroll.offset.current) return;
    current.scrolling = true;
    scroll.offset.current = next;
    scroll.ref.current?.scrollTo({ y: next, animated: false });
    latestUpdate.current();
  }

  function start(index: number) {
    const rows = items.map((item) => layouts.current.get(keyOf(item)));
    if (drag.current || !rows.every((row) => row !== undefined)) return;
    const current: Drag = {
      from: index,
      to: index,
      rows,
      startOffset: scroll.offset.current,
      distance: 0,
      pageY: null,
      view: null,
      frame: requestAnimationFrame(scrollNearEdge),
      scrolling: false,
    };
    drag.current = current;
    // Its own scrolling is already counted, and those events arrive late
    scroll.onScroll.current = (y) => {
      if (current.scrolling) return;
      scroll.offset.current = y;
      latestUpdate.current();
    };
    scroll.ref.current?.measureInWindow((_x, top, _width, height) => {
      current.view = { top, height };
    });
    shifts.current.forEach((value) => value.setValue(0));
    draggedY.setValue(0);
    setDraggedKey(keyOf(items[index]));
    scroll.setDragging(true);
  }

  function stop(): Drag | null {
    const current = drag.current;
    if (!current) return null;
    cancelAnimationFrame(current.frame);
    drag.current = null;
    scroll.onScroll.current = null;
    return current;
  }

  function end(dropped: boolean) {
    const current = stop();
    if (!current) return;
    // One render puts the rows in their new order and drops the offsets, so nothing jumps
    setDraggedKey(null);
    scroll.setDragging(false);
    if (dropped && current.to !== current.from) onMove(current.from, current.to);
  }

  const latestStop = useRef(stop);
  useEffect(() => {
    const stopDragging = latestStop.current;
    return () => void stopDragging();
  }, []);

  return (
    <View style={style}>
      {items.map((item, index) => {
        const key = keyOf(item);
        const dragged = key === draggedKey;
        // Animated moves the native view behind React's back. An empty list differs from what React
        // rendered during the drag, so React sends it and the row really returns to its place.
        const transform = draggedKey === null ? [] : [{ translateY: dragged ? draggedY : shiftOf(key) }];
        const handle = (
          <KeepTouch>
            <DragHandle
              label={`Move ${nameOf(item)}`}
              disabled={disabled || (draggedKey !== null && !dragged)}
              onStart={() => start(index)}
              onDrag={(distance, pageY) => {
                if (!drag.current) return;
                drag.current.distance = distance;
                drag.current.pageY = pageY;
                update();
              }}
              onEnd={end}
              onStep={(step) => {
                const to = index + step;
                if (!drag.current && to >= 0 && to < items.length) onMove(index, to);
              }}
            />
          </KeepTouch>
        );
        return (
          <Animated.View
            key={key}
            onLayout={({ nativeEvent }: LayoutChangeEvent) => {
              const { y, height } = nativeEvent.layout;
              layouts.current.set(key, { y, height });
            }}
            style={[
              { transform },
              dragged && { zIndex: 1, boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)' },
              dragged && draggedStyle,
            ]}
          >
            {renderItem(item, index, handle)}
          </Animated.View>
        );
      })}
    </View>
  );
}
