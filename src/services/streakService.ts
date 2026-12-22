import { supabase } from '../lib/supabase';
import { withCache } from '../offline/account';

export type StreakGoalMode = 'scheduled_days' | 'weekly_target';

export type StreakSummary = {
  goal_mode: StreakGoalMode;
  days_of_week: number[];
  weekly_goal: number;
  timezone: string;
  streak_count: number;
  workouts_this_week: number;
};

function localTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function getMyStreak(): Promise<StreakSummary> {
  return withCache('streak', loadMyStreak);
}

async function loadMyStreak(): Promise<StreakSummary> {
  const { data, error } = await supabase.rpc('get_my_streak', {
    p_timezone: localTimezone(),
  });
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error('Your streak could not be loaded.');
  return data[0];
}

export async function saveStreakSettings(settings: {
  goalMode: StreakGoalMode;
  daysOfWeek: number[];
  weeklyGoal: number;
}): Promise<void> {
  const { error } = await supabase.rpc('save_streak_settings', {
    p_goal_mode: settings.goalMode,
    p_days_of_week: settings.daysOfWeek,
    p_weekly_goal: settings.weeklyGoal,
    p_timezone: localTimezone(),
  });
  if (error) throw new Error(error.message);
}
