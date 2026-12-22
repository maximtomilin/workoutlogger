import { useLayoutEffect, useRef } from 'react';
import { Animated, Easing, Platform } from 'react-native';
import { useReducedMotion } from '@/theme/useReducedMotion';

const DURATION = 440;
const EASING = Easing.inOut(Easing.cubic);

export type TabSlide = {
  // Where the circle in the bar is; halfway between two tabs this is a fraction
  position: Animated.Value;
  // How far each page is from the screen, in screen widths: 0 is visible, -1 is off to the left
  offsets: Animated.Value[];
};

export function createTabSlide(tabCount: number): TabSlide {
  return {
    position: new Animated.Value(0),
    offsets: Array.from({ length: tabCount }, (_, tab) => new Animated.Value(Math.sign(tab))),
  };
}

// The tab navigator's own animation cuts off when it renders again halfway, for example because a
// page finished loading. This one only reacts to another tab being opened.
export function useTabSlide({ position, offsets }: TabSlide, current: number) {
  const reducedMotion = useReducedMotion();
  const previous = useRef<number | null>(null);

  useLayoutEffect(() => {
    const from = previous.current;
    if (from === current) return;
    previous.current = current;

    if (from === null || reducedMotion) {
      position.setValue(current);
      offsets.forEach((offset, tab) => offset.setValue(Math.sign(tab - current)));
      return;
    }

    const timing = { duration: DURATION, easing: EASING };
    // An outline can't be animated by the native driver
    Animated.timing(position, { ...timing, toValue: current, useNativeDriver: false }).start();
    offsets.forEach((offset, tab) => {
      const toValue = Math.sign(tab - current);
      if (tab === from || tab === current) {
        Animated.timing(offset, {
          ...timing,
          toValue,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      } else {
        offset.setValue(toValue);
      }
    });
  }, [current, offsets, position, reducedMotion]);
}

// Keeps the page that slides out on screen until it is gone
export const TAB_TRANSITION = {
  animation: 'timing',
  config: { duration: DURATION, easing: EASING },
} as const;
