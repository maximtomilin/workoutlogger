import type { Workout, WorkoutFolder } from './index';

export type WorkoutGroup<W> = { folder: WorkoutFolder; workouts: W[] };

// Every folder with its workouts, and the workouts that aren't in one. A workout whose folder was
// deleted on another device counts as not in a folder.
export function groupWorkouts<W extends Workout>(
  workouts: W[],
  folders: WorkoutFolder[]
): { groups: WorkoutGroup<W>[]; loose: W[] } {
  const groups = folders.map((folder) => ({
    folder,
    workouts: workouts.filter((w) => w.folder_id === folder.id),
  }));
  const known = new Set(folders.map((f) => f.id));
  return { groups, loose: workouts.filter((w) => !w.folder_id || !known.has(w.folder_id)) };
}
