// Type check only, run by `npm run typecheck`. Screens import a service without its platform
// ending, so the Android version must offer the same functions as the web version.
import type * as exercises from '../src/services/exerciseService';
import type * as exercisesAndroid from '../src/services/exerciseService.android';
import type * as exports from '../src/services/exportService';
import type * as exportsAndroid from '../src/services/exportService.android';
import type * as sets from '../src/services/loggedSetService';
import type * as setsAndroid from '../src/services/loggedSetService.android';
import type * as progress from '../src/services/progressService';
import type * as progressAndroid from '../src/services/progressService.android';
import type * as restNotifications from '../src/services/restNotificationService';
import type * as restNotificationsAndroid from '../src/services/restNotificationService.android';
import type * as workoutExercises from '../src/services/workoutExerciseService';
import type * as workoutExercisesAndroid from '../src/services/workoutExerciseService.android';
import type * as workouts from '../src/services/workoutService';
import type * as workoutsAndroid from '../src/services/workoutService.android';
import type * as folders from '../src/services/workoutFolderService';
import type * as foldersAndroid from '../src/services/workoutFolderService.android';
import type * as sessions from '../src/services/workoutSessionService';
import type * as sessionsAndroid from '../src/services/workoutSessionService.android';
import type * as account from '../src/offline/account';
import type * as accountAndroid from '../src/offline/account.android';

type Matches<Android extends Web, Web> = Android;

export type Checked = [
  Matches<typeof exercisesAndroid, typeof exercises>,
  Matches<typeof exportsAndroid, typeof exports>,
  Matches<typeof setsAndroid, typeof sets>,
  Matches<typeof progressAndroid, typeof progress>,
  Matches<typeof restNotificationsAndroid, typeof restNotifications>,
  Matches<typeof workoutExercisesAndroid, typeof workoutExercises>,
  Matches<typeof workoutsAndroid, typeof workouts>,
  Matches<typeof foldersAndroid, typeof folders>,
  Matches<typeof sessionsAndroid, typeof sessions>,
  Matches<typeof accountAndroid, typeof account>,
];
