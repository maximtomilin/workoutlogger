import type { ScrollViewProps } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

// Room between the field you type in and the keyboard
const GAP = 32;

// The scroll view for every screen or dialog with a text field: it keeps that field above the
// keyboard. Android draws the keyboard over the app, so a plain ScrollView would leave it covered.
export default function KeyboardScrollView(props: ScrollViewProps) {
  return <KeyboardAwareScrollView bottomOffset={GAP} keyboardShouldPersistTaps="handled" {...props} />;
}
