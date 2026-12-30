import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type SettingsState = {
  darkMode: boolean;
  setDarkMode: (enabled: boolean) => void;
  closedFolders: string[]; // ids of the folders that are closed on Home
  toggleFolder: (id: string) => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      darkMode: false,
      setDarkMode: (darkMode) => set({ darkMode }),
      closedFolders: [],
      toggleFolder: (id) =>
        set(({ closedFolders }) => ({
          closedFolders: closedFolders.includes(id)
            ? closedFolders.filter((closed) => closed !== id)
            : [...closedFolders, id],
        })),
    }),
    {
      name: 'workoutlogger-settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ darkMode: state.darkMode, closedFolders: state.closedFolders }),
    }
  )
);
