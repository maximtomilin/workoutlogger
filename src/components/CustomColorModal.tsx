import { useRef, useState, type ReactNode } from 'react';
import {
  Modal,
  Platform,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import KeyboardScrollView from '@/components/KeyboardScrollView';
import { StyledButton } from '@/components/StyledButton';
import { hexToHsv, hsvToHex, parseHex, textOn, type Hsv } from '@/theme/colorMath';
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

const THUMB = 28;
const HUES = [0, 60, 120, 180, 240, 300, 360];

type DragAreaProps = {
  thumb: { x: number; y: number; color: string }; // x and y from 0 to 1
  onDrag: (x: number, y: number) => void;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
};

// Reports where the finger is, also when it slides past the edge
function DragArea({ thumb, onDrag, style, children }: DragAreaProps) {
  const styles = useAppStyles(makeStyles);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const origin = useRef({ x: 0, y: 0 });

  function drag({ nativeEvent }: GestureResponderEvent) {
    const share = (position: number, length: number) =>
      length > 0 ? Math.min(1, Math.max(0, position / length)) : 0;
    onDrag(
      share(nativeEvent.pageX - origin.current.x, size.width),
      share(nativeEvent.pageY - origin.current.y, size.height)
    );
  }

  return (
    <View
      // Without this a browser scrolls the page instead
      style={[style, Platform.OS === 'web' && ({ touchAction: 'none', cursor: 'pointer' } as object)]}
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        const { pageX, pageY, locationX, locationY } = e.nativeEvent;
        origin.current = { x: pageX - locationX, y: pageY - locationY };
        drag(e);
      }}
      onResponderMove={drag}
      // Screen readers use the color code instead
      aria-hidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.clip} pointerEvents="none">
        {children}
      </View>
      <View
        pointerEvents="none"
        style={[
          styles.thumb,
          {
            left: thumb.x * size.width - THUMB / 2,
            top: thumb.y * size.height - THUMB / 2,
            backgroundColor: thumb.color,
          },
        ]}
      />
    </View>
  );
}

type Props = {
  initial: string; // "#rrggbb"
  onClose: () => void;
  onPick: (color: string) => void;
};

export default function CustomColorModal({ initial, onClose, onPick }: Props) {
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);
  // Kept as hue, saturation and brightness, because black and grey have no hue to go back to
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(parseHex(initial) ?? '#000000'));
  const [code, setCode] = useState(initial.toUpperCase());
  const color = hsvToHex(hsv);
  const pure = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  const codeIsValid = parseHex(code) !== null;

  function change(changes: Partial<Hsv>) {
    const next = { ...hsv, ...changes };
    setHsv(next);
    setCode(hsvToHex(next).toUpperCase());
  }

  function typeCode(text: string) {
    setCode(text);
    const hex = parseHex(text);
    if (hex) setHsv(hexToHsv(hex));
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.backdrop}>
        <View style={styles.screen}>
          <View style={styles.header}>
            <Text style={styles.modalTitle}>Custom color</Text>
            <StyledButton label="Cancel" variant="plain" onPress={onClose} />
          </View>

          <KeyboardScrollView contentContainerStyle={styles.content}>
            {/* The field is at the top, so the keyboard never covers it */}
            <View style={styles.card}>
              <View style={[styles.preview, { backgroundColor: color }]}>
                <Text style={[styles.previewText, { color: textOn(color) }]}>Your workout</Text>
              </View>
              <Text style={styles.label}>Color code</Text>
              <TextInput
                style={styles.input}
                value={code}
                onChangeText={typeCode}
                placeholder="#3457E0"
                placeholderTextColor={theme.disabledText}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={7}
                accessibilityLabel="Color code"
              />
              {!codeIsValid && (
                <Text style={styles.error} accessibilityLiveRegion="polite">
                  Use 6 numbers or letters from A to F, like #3457E0.
                </Text>
              )}
            </View>

            <View style={styles.card}>
              <DragArea
                style={styles.shades}
                thumb={{ x: hsv.s, y: 1 - hsv.v, color }}
                onDrag={(x, y) => change({ s: x, v: 1 - y })}
              >
                <Svg width="100%" height="100%">
                  <Defs>
                    <LinearGradient id="shade-white" x1="0" y1="0" x2="1" y2="0">
                      <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
                      <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
                    </LinearGradient>
                    <LinearGradient id="shade-black" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor="#000000" stopOpacity={0} />
                      <Stop offset="1" stopColor="#000000" stopOpacity={1} />
                    </LinearGradient>
                  </Defs>
                  <Rect width="100%" height="100%" fill={pure} />
                  <Rect width="100%" height="100%" fill="url(#shade-white)" />
                  <Rect width="100%" height="100%" fill="url(#shade-black)" />
                </Svg>
              </DragArea>
              <DragArea
                style={styles.hues}
                thumb={{ x: hsv.h / 360, y: 0.5, color: pure }}
                onDrag={(x) => change({ h: x * 360 })}
              >
                <Svg width="100%" height="100%">
                  <Defs>
                    <LinearGradient id="hues" x1="0" y1="0" x2="1" y2="0">
                      {HUES.map((h) => (
                        <Stop key={h} offset={h / 360} stopColor={hsvToHex({ h, s: 1, v: 1 })} />
                      ))}
                    </LinearGradient>
                  </Defs>
                  <Rect width="100%" height="100%" fill="url(#hues)" />
                </Svg>
              </DragArea>
            </View>

            <StyledButton
              label="Use this color"
              size="large"
              onPress={() => onPick(color)}
              disabled={!codeIsValid}
            />
          </KeyboardScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    ...shared,
    backdrop: { flex: 1, backgroundColor: theme.background },
    header: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
      paddingLeft: 20,
      paddingRight: 8,
      paddingTop: 12,
    },
    modalTitle: { ...shared.title, fontSize: 24, lineHeight: 34 },
    card: { ...shared.card, gap: 12 },
    preview: { height: 72, borderRadius: 18, paddingHorizontal: 18, justifyContent: 'center' as const },
    previewText: { fontFamily: font.semibold, fontSize: 20, lineHeight: 28 },
    shades: { height: 200 },
    hues: { height: 32, marginTop: 8 },
    clip: { flex: 1, borderRadius: 14, overflow: 'hidden' as const },
    thumb: {
      position: 'absolute' as const,
      width: THUMB,
      height: THUMB,
      borderRadius: THUMB / 2,
      borderWidth: 3,
      borderColor: '#FFFFFF',
      boxShadow: '0 1px 4px rgba(0, 0, 0, 0.5)',
    },
  };
};
