import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import IconButton from '@/components/IconButton';
import { textOn } from '@/theme/colorMath';
import { font, useAppStyles } from '@/theme/useAppTheme';

type Props = {
  title: string;
  longTitle?: boolean; // a bit smaller, and wraps instead of being cut off
  color: string;
  onBack: () => void;
  right?: ReactNode;
  segments: { key: string; size: number; filled: number }[]; // filled is from 0 to 1
  progressLabel?: string; // read out by screen readers
};

// The colored top of a workout in progress and of the tutorial
export default function ColorHeader({
  title,
  longTitle = false,
  color,
  onBack,
  right,
  segments,
  progressLabel,
}: Props) {
  const styles = useAppStyles(makeStyles);
  const text = textOn(color);
  const light = text !== '#FFFFFF';

  return (
    <>
      <StatusBar style={light ? 'dark' : 'light'} />
      <SafeAreaView style={[styles.header, { backgroundColor: color }]} edges={['top']}>
        <View style={styles.content}>
          <View style={styles.row}>
            <IconButton icon="back" label="Back" color={text} size={24} onPress={onBack} />
            <Text
              style={[styles.title, { color: text }, longTitle && styles.longTitle]}
              numberOfLines={longTitle ? undefined : 1}
            >
              {title}
            </Text>
            {right}
          </View>
          {segments.length > 0 && (
            <View
              style={styles.segments}
              accessible={progressLabel !== undefined}
              accessibilityRole={progressLabel === undefined ? undefined : 'image'}
              accessibilityLabel={progressLabel}
            >
              {segments.map(({ key, size, filled }) => (
                <View key={key} style={[styles.segment, light && styles.segmentOnLight, { flex: size }]}>
                  <View style={[styles.segmentDone, { backgroundColor: text }, { width: `${filled * 100}%` }]} />
                </View>
              ))}
            </View>
          )}
        </View>
      </SafeAreaView>
    </>
  );
}

const makeStyles = () => ({
  header: { borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  content: {
    width: '100%' as const,
    maxWidth: 520,
    alignSelf: 'center' as const,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 22,
  },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4 },
  title: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.semibold,
    fontSize: 22,
    lineHeight: 30,
  },
  longTitle: { fontSize: 19, lineHeight: 26 },
  segments: { flexDirection: 'row' as const, gap: 5, paddingTop: 12, paddingHorizontal: 4 },
  segment: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden' as const,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  segmentOnLight: { backgroundColor: 'rgba(23, 24, 26, 0.2)' },
  segmentDone: { height: 8, borderRadius: 4 },
});
