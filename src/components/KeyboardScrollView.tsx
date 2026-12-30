import { useEffect, useImperativeHandle, useRef, type ComponentProps } from 'react';
import type { ScrollView } from 'react-native';
import {
  KeyboardAwareScrollView,
  KeyboardEvents,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';

// Room between the field you type in and the keyboard
const GAP = 32;

// The scroll view for every screen or dialog with a text field: it keeps that field above the
// keyboard. Android draws the keyboard over the app, so a plain ScrollView would leave it covered.
export default function KeyboardScrollView({ ref, ...props }: ComponentProps<typeof ScrollView>) {
  const scrollView = useRef<KeyboardAwareScrollViewRef>(null);
  useImperativeHandle(ref, () => scrollView.current!, []);

  // It scrolls along with the keyboard's animation. On a phone with animations turned off the
  // keyboard can be there before the field is known, so check again once it is open.
  useEffect(() => {
    const subscription = KeyboardEvents.addListener('keyboardDidShow', () =>
      scrollView.current?.assureFocusedInputVisible()
    );
    return () => subscription.remove();
  }, []);

  return (
    <KeyboardAwareScrollView
      ref={scrollView}
      bottomOffset={GAP}
      keyboardShouldPersistTaps="handled"
      {...props}
    />
  );
}
