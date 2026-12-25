import { api } from '../lib/api';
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

function loadMyStreak(): Promise<StreakSummary> {
  return api.get('/streak', { timezone: localTimezone() });
}

export function saveStreakSettings(settings: {
  goalMode: StreakGoalMode;
  daysOfWeek: number[];
  weeklyGoal: number;
}): Promise<void> {
  return api.put('/streak', {
    goal_mode: settings.goalMode,
    days_of_week: settings.daysOfWeek,
    weekly_goal: settings.weeklyGoal,
    timezone: localTimezone(),
  });
}
