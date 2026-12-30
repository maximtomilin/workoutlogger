import type { Exercise, LoggedSet, Workout, WorkoutExercise, WorkoutFolder } from '../types';

export type SessionSwap = {
  session_id: string;
  workout_exercise_id: string;
  replacement_exercise_id: string;
};

// Everything the phone keeps a copy of
export type Snapshot = {
  exercises: Exercise[];
  workout_folders?: WorkoutFolder[]; // missing when the server is older than the app
  workouts: Workout[];
  workout_exercises: WorkoutExercise[];
  workout_exercise_originals: { workout_exercise_id: string; original_exercise_id: string }[];
  workout_sessions: {
    id: string;
    workout_id: string | null;
    workout_name: string | null;
    started_at: string;
    completed_at: string | null;
  }[];
  logged_sets: LoggedSet[];
  session_exercise_swaps: SessionSwap[];
};

// One workout as sent to the sync_workout_session database function
export type SessionPayload = {
  id: string;
  deleted: boolean;
  workout_id: string | null;
  workout_name: string | null;
  started_at: string;
  completed_at: string | null;
  sets: Omit<LoggedSet, 'session_id'>[];
  removed_set_ids: string[];
  swaps: Omit<SessionSwap, 'session_id'>[];
  exercises: { id: string; name: string; muscle_target: string }[];
};

export interface Remote {
  pushSession(payload: SessionPayload): Promise<void>;
  fetchSnapshot(): Promise<Snapshot>;
}

// The server could not be reached, as opposed to it refusing the data
export class OfflineError extends Error {}
