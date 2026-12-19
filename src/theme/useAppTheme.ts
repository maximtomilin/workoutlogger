import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import type { ImageStyle, StyleProp, TextStyle, ViewStyle } from 'react-native';
import { useSettingsStore } from '@/state/useSettingsStore';

type AppStyle = StyleProp<ViewStyle | TextStyle | ImageStyle>;
type StyleMap<T> = { [K in keyof T]: AppStyle };

export type AppTheme = {
  background: string;
  surface: string;
  card: string;
  border: string;
  text: string;
  secondaryText: string;
  mutedText: string;
  inputBackground: string;
  inputBorder: string;
  primary: string;
  primaryText: string;
  accent: string;
};

const lightTheme: AppTheme = {
  background: '#FFFFFF',
  surface: '#FFFFFF',
  card: '#F3F3F3',
  border: '#DDDDDD',
  text: '#111111',
  secondaryText: '#555555',
  mutedText: '#888888',
  inputBackground: '#FFFFFF',
  inputBorder: '#DDDDDD',
  primary: '#111111',
  primaryText: '#FFFFFF',
  accent: '#0A84FF',
};

const darkTheme: AppTheme = {
  background: '#0D0D0D',
  surface: '#111111',
  card: '#1E1E1E',
  border: '#2A2A2A',
  text: '#E8E8E8',
  secondaryText: '#B0B0B0',
  mutedText: '#888888',
  inputBackground: '#161616',
  inputBorder: '#3A3A3A',
  primary: '#2A2A2A',
  primaryText: '#FFFFFF',
  accent: '#67B7FF',
};

const darkBackgroundMap: Record<string, string> = {
  '#f3f3f3': '#1E1E1E',
  '#f2f2f2': '#252525',
  '#111': '#2A2A2A',
  '#111111': '#2A2A2A',
  '#222': '#333333',
  '#444': '#3A3A3A',
  '#e5e5e5': '#252525',
  '#fff8e1': '#3B321B',
  '#fff6d6': '#3B321B',
  '#e3f5e6': '#193522',
};

const darkTextMap: Record<string, string> = {
  '#111': '#E8E8E8',
  '#111111': '#E8E8E8',
  '#222': '#DDDDDD',
  '#333': '#DDDDDD',
  '#444': '#B0B0B0',
  '#555': '#B0B0B0',
  '#666': '#A0A0A0',
  '#777': '#909090',
  '#888': '#888888',
  '#999': '#888888',
  '#5c4810': '#F3DB8A',
  '#5c4a00': '#F3DB8A',
};

const darkBorderMap: Record<string, string> = {
  '#111': '#3A3A3A',
  '#111111': '#3A3A3A',
  '#9a9a9a': '#555555',
  '#bbb': '#444444',
  '#ccc': '#3A3A3A',
  '#ddd': '#2A2A2A',
  '#e5e5e5': '#252525',
  '#e6c86e': '#8B7638',
  '#7cc78b': '#397A4A',
};

const borderProperties = new Set([
  'borderColor',
  'borderBottomColor',
  'borderTopColor',
  'borderLeftColor',
  'borderRightColor',
]);

function themedStyle(style: AppStyle, name: string): object {
  const flattened = StyleSheet.flatten(style);
  const next: Record<string, unknown> = { ...flattened };

  for (const [property, value] of Object.entries(next)) {
    if (typeof value !== 'string') continue;

    if (
      property === 'backgroundColor' &&
      ['#fff', '#ffffff'].includes(value.toLowerCase())
    ) {
      next[property] = ['container', 'safeArea', 'loading'].includes(name)
        ? darkTheme.background
        : darkTheme.surface;
      continue;
    }

    const color = value.toLowerCase();
    if (property === 'backgroundColor') {
      next[property] = darkBackgroundMap[color] ?? value;
    } else if (borderProperties.has(property)) {
      next[property] = darkBorderMap[color] ?? value;
    } else if (property === 'color' || property === 'placeholderTextColor') {
      next[property] = darkTextMap[color] ?? value;
    }
  }

  if (
    (typeof next.fontSize === 'number' ||
      typeof next.fontWeight === 'string' ||
      typeof next.textAlign === 'string') &&
    typeof next.color !== 'string'
  ) {
    next.color = darkTheme.text;
  }

  if (name.toLowerCase().includes('input') || name === 'search') {
    next.color = darkTheme.text;
    next.backgroundColor ??= darkTheme.inputBackground;
    next.borderColor ??= darkTheme.inputBorder;
  }

  return next;
}

export function useAppTheme(): AppTheme {
  const darkMode = useSettingsStore((state) => state.darkMode);
  return darkMode ? darkTheme : lightTheme;
}

export function useAppStyles<T extends StyleMap<T>>(styles: T): T {
  const darkMode = useSettingsStore((state) => state.darkMode);

  return useMemo(() => {
    if (!darkMode) return styles;

    const themed = Object.fromEntries(
      Object.entries(styles).map(([name, style]) => [
        name,
        themedStyle(style as AppStyle, name),
      ])
    );
    return StyleSheet.create(themed) as T;
  }, [darkMode, styles]);
}
