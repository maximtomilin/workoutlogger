import type { ComponentProps } from 'react';
import { ScrollView } from 'react-native';

// Browsers scroll to the field you type in by themselves
export default function KeyboardScrollView(props: ComponentProps<typeof ScrollView>) {
  return <ScrollView keyboardShouldPersistTaps="handled" {...props} />;
}
