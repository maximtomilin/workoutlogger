import { lineOn, parseHex } from './colorMath';

// workouts.color holds one of these names, or a custom color as "#rrggbb". White text
// is readable on every `fill` here; `onDark` is the lighter shade for thin lines on a dark card.
export const WORKOUT_COLORS = [
  { name: 'blue', label: 'Blue', fill: '#3457E0', onDark: '#7C97FF' },
  { name: 'green', label: 'Green', fill: '#0E7C56', onDark: '#3DBB8A' },
  { name: 'red', label: 'Red', fill: '#CF3A4C', onDark: '#F0707F' },
  { name: 'violet', label: 'Violet', fill: '#7446D8', onDark: '#A98BF5' },
  { name: 'orange', label: 'Orange', fill: '#B8530A', onDark: '#F08A3C' },
  { name: 'teal', label: 'Teal', fill: '#0B7A8C', onDark: '#35B6CB' },
  { name: 'pink', label: 'Pink', fill: '#B93A86', onDark: '#EC7FBE' },
  { name: 'slate', label: 'Slate', fill: '#545C6B', onDark: '#A3ACBC' },
] as const;

export type WorkoutColorName = (typeof WORKOUT_COLORS)[number]['name'];
export type WorkoutColor = {
  name: string; // as stored in workouts.color
  fill: string; // use textOn(fill) for what goes on top
  onLight: string; // for thin lines on a light card
  onDark: string;
};

const LIGHT_CARD = '#FFFFFF';
const DARK_CARD = '#2A2B2F';

const PRESETS: WorkoutColor[] = WORKOUT_COLORS.map((color) => ({ ...color, onLight: color.fill }));

export const isCustomColor = (name: string): boolean =>
  name.startsWith('#') && parseHex(name) !== null;

// Without a picked color, the seed (a workout id or name) always gives the same one
export function getWorkoutColor(name: string | null | undefined, seed: string): WorkoutColor {
  if (name && isCustomColor(name)) {
    return { name, fill: name, onLight: lineOn(name, LIGHT_CARD), onDark: lineOn(name, DARK_CARD) };
  }
  const picked = PRESETS.find((color) => color.name === name);
  if (picked) return picked;
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) % 100_003;
  return PRESETS[hash % PRESETS.length];
}

// The color the fewest workouts use, so a new workout stands out from the others
export function suggestWorkoutColor(used: (string | null | undefined)[]): WorkoutColorName {
  const count = (name: string) => used.filter((color) => color === name).length;
  return WORKOUT_COLORS.reduce((best, color) =>
    count(color.name) < count(best.name) ? color : best
  ).name;
}
