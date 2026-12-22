import { useMemo } from 'react';
import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import { useSettingsStore } from '@/state/useSettingsStore';

// Each weight of a custom font is its own family, so use these instead of fontWeight
export const font = {
  regular: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semibold: 'Poppins_600SemiBold',
} as const;

export type AppTheme = {
  dark: boolean;
  background: string;
  card: string;
  field: string; // inputs and unselected options on a card
  border: string;
  text: string;
  secondaryText: string;
  disabledText: string;
  primary: string;
  primaryText: string;
  switchOff: string;
  danger: string;
  dangerFill: string; // white text goes on top
  success: string;
  tabBar: string;
  tabBarInactive: string;
};

const lightTheme: AppTheme = {
  dark: false,
  background: '#E9EBEE',
  card: '#FFFFFF',
  field: '#E9EBEE',
  border: '#D9DCE1',
  text: '#17181A',
  secondaryText: '#5D6168',
  disabledText: '#9BA0A8',
  primary: '#17181A',
  primaryText: '#FFFFFF',
  switchOff: '#9BA0A8',
  danger: '#B3261E',
  dangerFill: '#B3261E',
  success: '#0E7C56',
  tabBar: '#FFFFFF',
  tabBarInactive: '#6B6B6B',
};

const darkTheme: AppTheme = {
  dark: true,
  background: '#1C1D20',
  card: '#2A2B2F',
  field: '#1C1D20',
  border: '#414349',
  text: '#F5F5F5',
  secondaryText: '#ABAEB4',
  disabledText: '#74777E',
  primary: '#F5F5F5',
  primaryText: '#17181A',
  switchOff: '#85888F',
  danger: '#FF9A92',
  dangerFill: '#B3261E',
  success: '#3DBB8A',
  tabBar: '#000000',
  tabBarInactive: '#949494',
};

export function useAppTheme(): AppTheme {
  const darkMode = useSettingsStore((state) => state.darkMode);
  return darkMode ? darkTheme : lightTheme;
}

// Pass a function defined outside the component, so the styles are only made once per theme
export function useAppStyles<T extends Record<string, ViewStyle | TextStyle>>(
  makeStyles: (theme: AppTheme) => T
): T {
  const theme = useAppTheme();
  return useMemo(() => StyleSheet.create(makeStyles(theme)) as T, [makeStyles, theme]);
}
