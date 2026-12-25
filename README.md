# Workout Logger

A mobile-first workout logging app built with Expo, React Native, TypeScript, and Supabase. Create workout plans, record completed sets, review your training history, and track exercise progress over time.

## Features

- Create workouts with a name, exercises, target sets, and optional rep ranges.
- Start a temporary workout that keeps exercise progress and history but deletes its workout plan when finished or canceled.
- Edit workouts and manage the exercises in each plan.
- Start or resume a workout session and log reps and weight for each set.
- Optionally configure a per-workout rest timer that starts after each logged set.
- Browse saved exercises and view progress charts.
- Review completed workouts, including duration and training volume.
- Export workout history as a text file.
- Share a personal friend code, send and respond to friend requests, and view accepted friends.
- On Android, log complete workouts without a connection. They sync to Supabase later.
- Set a weekly workout goal, track your streak, and compare streaks with friends.
- Follow a short tutorial after creating an account, or replay any part of it from Profile.

## Requirements

- Node.js (LTS) and npm
- A Supabase project
- Optional: Expo Go for running the app on a mobile device

## Setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create a `.env` file in the project root and add your Supabase project URL and anon key:

   ```sh
   EXPO_PUBLIC_SUPABASE_URL=your-supabase-project-url
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

   Use the public anon key only. Do not put a Supabase service-role key in the app.

3. Ensure your Supabase database has the tables and relationships used by the app: `exercises`, `workouts`, `workout_exercises`, `workout_sessions`, and `logged_sets`.

   Apply all SQL migrations in `supabase/migrations/` in filename order to enable persistent exercise swaps, temporary workouts, per-user data ownership, friend requests, workout rest timers, workout streaks, and workout colors. The first authenticated account to sign in after applying the ownership migration receives the existing workouts, exercises, and history. New records are private to the account that creates them.

   Enable the Email provider in Supabase Authentication. Users can register with email and password from the app. If email confirmation is enabled, configure the Supabase Site URL and allowed redirect URLs for your app so confirmation links return to it.

4. Start the Expo development server:

   ```sh
   npm start
   ```

   Press `w` for the web app, or scan the QR code with Expo Go.

## Android app and offline support

iOS users install the web app (PWA), which needs a connection. The Android app is built from the same screens, but keeps workouts in a database on the phone:

- Files ending in `.android.ts` replace the file of the same name in the Android build. The web build never includes them.
- `src/offline/` holds the phone database and the sync. Each workout is sent as a whole to the `sync_workout_session` database function, which is safe to call twice.
- Creating or editing saved workouts and exercises, friends and settings still need a connection on Android.

To build an APK you can install directly, create the two `EXPO_PUBLIC_` variables from your `.env` in the `preview` environment of your Expo project (never the database password), then run:

```sh
npx eas-cli build --platform android --profile preview
```

Apply all migrations before using the Android app. Without `sync_workout_session`, workouts stay on the phone.

## Available commands

| Command | Description |
| --- | --- |
| `npm start` | Start the Expo development server |
| `npm run web` | Start the web app |
| `npm test` | Run the offline and sync tests (Node.js 22.13 or newer; no database needed) |
| `npm run typecheck` | Check the TypeScript types |
| `npm run tunnel` | Start Expo with a tunnel connection |
| `npm run cypress:open` | Open the Cypress test runner |
| `npm run cypress:run` | Run Cypress tests |

## Project structure

```text
app/
  (tabs)/       Workouts, exercises, and history screens
  exercise/     Exercise progress details
  session/      Active workout session
  workout/      Create and edit workout plans
src/
  components/   Shared UI components
  offline/      Phone database and sync for the Android app
  services/     Data access and workout exports
  types/        Application data types
```

## Own backend

[`server/`](server/README.md) holds a Node.js API that can replace Supabase. The app doesn't use it yet.
