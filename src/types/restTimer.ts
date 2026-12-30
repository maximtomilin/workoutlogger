export function parseRestDuration(value: string): number | null {
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;

  const seconds = Number(match[1]) * 60 + Number(match[2]);
  return seconds > 0 ? seconds : null;
}

export function formatRestDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export type RestNotification = {
  sessionId: string;
  exerciseKey: string; // the id of the exercise in the workout
  setNumber: number;
  exerciseName: string;
  endsAt: number;
};

export type RestSet = Pick<RestNotification, 'exerciseKey' | 'setNumber'>;

export const restNotificationText = (exerciseName: string) => ({
  title: 'Rest done',
  body: `Time for your next set of ${exerciseName}.`,
});
