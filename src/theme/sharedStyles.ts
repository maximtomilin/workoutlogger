import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import { font, type AppTheme } from './useAppTheme';

// Styles that more than one screen uses; a screen spreads them into its own
export const sharedStyles = (theme: AppTheme) => {
  const text = (fontFamily: string, fontSize: number, lineHeight: number): TextStyle => ({
    fontFamily,
    fontSize,
    lineHeight,
    color: theme.text,
  });
  const card: ViewStyle = { padding: 20, borderRadius: 24, backgroundColor: theme.card };
  const input: TextStyle = {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontFamily: font.regular,
    fontSize: 16, // iOS zooms in on smaller inputs
    color: theme.text,
    backgroundColor: theme.field,
  };

  return {
    screen: {
      flex: 1,
      width: '100%',
      maxWidth: 520,
      alignSelf: 'center',
      backgroundColor: theme.background,
    } as ViewStyle,
    content: { padding: 16, gap: 16 } as ViewStyle,
    titleBlock: { paddingHorizontal: 4 } as ViewStyle,
    title: { ...text(font.semibold, 32, 40), letterSpacing: -0.6 },
    heading: text(font.semibold, 18, 26),
    itemTitle: text(font.semibold, 16, 22),
    body: text(font.regular, 15, 22),
    note: { ...text(font.regular, 13, 20), color: theme.secondaryText },
    label: text(font.semibold, 14, 20),
    error: { ...text(font.medium, 14, 20), color: theme.danger },
    success: { ...text(font.medium, 14, 20), color: theme.success },
    empty: {
      ...text(font.regular, 15, 22),
      color: theme.secondaryText,
      textAlign: 'center',
      marginVertical: 20,
    } as TextStyle,
    card,
    input,
    smallInput: { ...input, width: 56, paddingHorizontal: 4, textAlign: 'center' } as TextStyle,
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 } as ViewStyle,
    fill: { flex: 1, minWidth: 0 } as ViewStyle,
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border } as ViewStyle,
    spinner: { marginTop: 40 } as ViewStyle,
    disabled: { opacity: 0.5 } as ViewStyle,
  };
};
