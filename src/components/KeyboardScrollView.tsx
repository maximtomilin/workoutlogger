import type { ComponentProps, Ref } from 'react';
import type { ScrollView } from 'react-native';
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';

// Room between the field you type in and the keyboard
const GAP = 32;

// The scroll view for every screen or dialog with a text field: it keeps that field above the
// keyboard. Android draws the keyboard over the app, so a plain ScrollView would leave it covered.
export default function KeyboardScrollView({ ref, ...props }: ComponentProps<typeof ScrollView>) {
  return (
    <KeyboardAwareScrollView
      // The same ref, with one method more
      ref={ref as Ref<KeyboardAwareScrollViewRef>}
      bottomOffset={GAP}
      keyboardShouldPersistTaps="handled"
      {...props}
    />
  );
}
