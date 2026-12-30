import type { LineIconName } from '../components/LineIcon';
import type { WorkoutColorName } from '../theme/workoutColors';

// All parts of the tutorial and their text. The example a step shows is in examples.tsx.
export const TUTORIAL_PARTS = [
  {
    id: 'create',
    name: 'Create a workout',
    about: 'Plan your exercises and sets',
    color: 'blue',
    icon: 'plus',
    steps: [
      {
        example: 'plan',
        title: 'Make your first plan',
        text: 'A workout is a plan you can use again and again. Tap New workout, give it a name and pick a color.',
      },
      {
        example: 'exercises',
        title: 'Add your exercises',
        text: 'Pick from the list or create your own. Set the number of sets. A rep range is optional.',
      },
      {
        example: 'extras',
        title: 'Two extras, if you want them',
        text: 'Turn on a rest timer, or use a temporary workout for something you only do once.',
      },
    ],
  },
  {
    id: 'log',
    name: 'Log a workout',
    about: 'Check off sets as you train',
    color: 'green',
    icon: 'dumbbell',
    steps: [
      {
        example: 'begin',
        title: 'Tap Begin to start',
        text: 'Every workout is on Home. If you leave halfway, the button says Continue. Try tapping it.',
      },
      {
        example: 'sets',
        title: 'Check off each set',
        text: 'Grey numbers are from last time. Leave a field empty to use them again.',
      },
      {
        example: 'swap',
        title: 'Swap, then finish',
        text: 'Machine taken? Swap the exercise before you log its first set. Tap Finish workout when you are done.',
      },
    ],
  },
  {
    id: 'progress',
    name: 'See your progress',
    about: 'History and charts',
    color: 'red',
    icon: 'chart',
    steps: [
      {
        example: 'history',
        title: 'Look back in History',
        text: 'Every finished workout is here. Tap one to see its sets and what got better, or to export it.',
      },
      {
        example: 'chart',
        title: 'See yourself get stronger',
        text: 'Tap an exercise in Exercises or History to see its chart. Tap the line to read a session.',
      },
    ],
  },
  {
    id: 'goal',
    name: 'Weekly goal and streak',
    about: 'Train on the days you choose',
    color: 'violet',
    icon: 'calendar',
    steps: [
      {
        example: 'goal',
        title: 'Set a weekly goal',
        text: 'Choose the days you train, or just how many times a week. You set it in Profile.',
      },
      {
        example: 'streak',
        title: 'Keep your streak going',
        text: 'It grows each day you complete a workout. Miss your weekly goal and it starts over the next week.',
      },
    ],
  },
  {
    id: 'friends',
    name: 'Friends',
    about: 'Compare streaks',
    color: 'orange',
    icon: 'people',
    steps: [
      {
        example: 'friends',
        title: 'Add friends with a code',
        text: 'Share your code or enter theirs in Profile. Once accepted, you see each other’s streak.',
      },
    ],
  },
] as const satisfies readonly {
  id: string;
  name: string;
  about: string;
  color: WorkoutColorName;
  icon: LineIconName;
  steps: readonly { example: string; title: string; text: string }[];
}[];

export type TutorialPart = (typeof TUTORIAL_PARTS)[number];
export type TutorialPartId = TutorialPart['id'];
export type TutorialExample = TutorialPart['steps'][number]['example'];
