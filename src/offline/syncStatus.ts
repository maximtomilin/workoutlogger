import { create } from 'zustand';

type SyncStatus = {
  // Goes up when downloaded data changed, so open screens know to load again
  dataVersion: number;
  // Finished workouts that are only on this phone. Always 0 on the web, which saves directly.
  unsyncedWorkouts: number;
  syncError: string | null;
};

export const useSyncStatus = create<SyncStatus>(() => ({
  dataVersion: 0,
  unsyncedWorkouts: 0,
  syncError: null,
}));
