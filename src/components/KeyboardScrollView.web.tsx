import { ScrollView, type ScrollViewProps } from 'react-native';

// Browsers scroll to the field you type in by themselves
export default function KeyboardScrollView(props: ScrollViewProps) {
  return <ScrollView keyboardShouldPersistTaps="handled" {...props} />;
}
