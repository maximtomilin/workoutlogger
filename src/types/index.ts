
export type User = {
  id: string;
  email: string;
};

export type Exercise = {
  id: string;
  name: string;
  muscle_target: string;
  external_id: string | null;
  created_at: string;
};
export type NewExercise = {
  name: string;
  muscle_target: string;
  external_id?: string | null;
};
 
export type Workout = {
  id: string;
  name: string;
  created_at: string;
  is_temporary?: boolean;
  rest_timer_enabled?: boolean;
  rest_timer_seconds?: number;
  color?: string | null;
  folder_id?: string | null;
};
export type NewWorkout = {
  name: string;
  color?: string | null;
  folder_id?: string | null;
  is_temporary?: boolean;
  rest_timer_enabled?: boolean;
  rest_timer_seconds?: number;
};
 
export type WorkoutFolder = {
  id: string;
  name: string;
  created_at: string;
};

// Planned sets for an exercise that was saved without a number
export const DEFAULT_TARGET_SETS = 3;

export type WorkoutExercise = {
  id: string;
  workout_id: string;
  exercise_id: string;
  position: number;
  target_sets: number | null;
  rep_min: number | null;
  rep_max: number | null;
};
export type NewWorkoutExercise = {
  workout_id: string;
  exercise_id: string;
  position: number;
  target_sets?: number | null;
  rep_min?: number | null;
  rep_max?: number | null;
};
export type WorkoutExerciseWithExercise = WorkoutExercise & {
  exercise: Exercise;
  original_exercise_id?: string | null;
  original_exercise?: Exercise | null;
};
 
export type WorkoutSession = {
  id: string;
  workout_id: string | null;
  workout_name?: string | null;
  started_at: string;
  completed_at: string | null;
};
 
export type LoggedSet = {
  id: string;
  session_id: string;
  exercise_id: string;
  set_number: number;
  reps: number;
  weight_kg: number;
  completed_at: string;
};
export type NewLoggedSet = {
  session_id: string;
  exercise_id: string;
  set_number: number;
  reps: number;
  weight_kg: number;
};
 