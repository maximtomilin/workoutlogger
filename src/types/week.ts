export const weekday = (date: Date) => (date.getDay() + 6) % 7; // 0 is Monday

// Midnight on Monday. Later or earlier weeks count from the week of `now`.
export function startOfWeek(now = new Date(), weeksLater = 0): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - weekday(now) + weeksLater * 7);
}
