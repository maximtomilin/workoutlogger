import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type SettingsState = {
  darkMode: boolean;
  setDarkMode: (enabled: boolean) => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      darkMode: false,
      setDarkMode: (darkMode) => set({ darkMode }),
    }),
    {
      name: 'workoutlogger-settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ darkMode: state.darkMode }),
    }
  )
);
