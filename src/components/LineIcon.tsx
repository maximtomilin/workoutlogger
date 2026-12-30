import Svg, { Path } from 'react-native-svg';

const PATHS = {
  home: 'M9 21h6c3.5 0 5-1.5 5-5v-4.2c0-1.6-.7-3-2-3.9l-3.6-2.7a4 4 0 0 0-4.8 0L6 7.9a4.8 4.8 0 0 0-2 3.9V16c0 3.5 1.5 5 5 5ZM9.5 16.5c1.4 1 3.6 1 5 0',
  dumbbell: 'M6.8 6v12M3.5 9v6M17.2 6v12M20.5 9v6M6.8 12h10.4',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3.2 2',
  folder: 'M3.5 17V7a2 2 0 0 1 2-2h3.6a2 2 0 0 1 1.5.7L12 7.3h6.5a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z',
  person: 'M16 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5.5 17.8c0-2.4 2.9-3.8 6.5-3.8s6.5 1.4 6.5 3.8S15.6 21 12 21s-6.5-.8-6.5-3.2Z',
  edit: 'M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  back: 'M15 5l-7 7 7 7',
  down: 'M6 9l6 6 6-6',
  forward: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  chart: 'M4 19.5h16M5 15l4.5-5 4 3L19 6',
  calendar: 'M5 6.5h14v13H5ZM5 10.5h14M9 4v4M15 4v4',
  people: 'M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM3 19c0-3 2.5-5 6-5s6 2 6 5M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.5c2.2.6 3.5 2.2 3.5 4.5',
  search: 'M20 20l-4-4M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  drag: 'M5 9h14M5 15h14',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0V4ZM7 5.5H4c0 3 1 4.5 3.3 4.8M17 5.5h3c0 3-1 4.5-3.3 4.8M12 14v4M8.5 20h7',
  up: 'M6 15l6-6 6 6',
  flat: 'M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
} as const;

export type LineIconName = keyof typeof PATHS;

type Props = { name: LineIconName; color: string; size?: number; strokeWidth?: number };

export default function LineIcon({ name, color, size = 20, strokeWidth = 1.6 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={PATHS[name]}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
