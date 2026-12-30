# Workout Logger

A mobile-first workout logging app built with Expo, React Native, and TypeScript, with its own Node.js and Postgres server. Create workout plans, record completed sets, review your training history, and track exercise progress over time.

## Features

- Create workouts with a name, exercises, target sets, and optional rep ranges.
- Start a temporary workout that keeps exercise progress and history but deletes its workout plan when finished or canceled.
- Group workouts into folders, such as one per training split.
- Edit workouts and manage the exercises in each plan.
- Start or resume a workout session and log reps and weight for each set.
- Optionally configure a per-workout rest timer that starts after each logged set, and get a notification when it ends in the Android app.
- Browse saved exercises and view charts of weight, estimated one-rep max or reps.
- Review completed workouts in a month calendar, with new records and the change since last time per exercise.
- See your training days per week, sets per muscle, and which exercises go up or down.
- Export workout history as a text file.
- Share a personal friend code, send and respond to friend requests, and view accepted friends.
- On Android, log complete workouts without a connection. They sync to the server later.
- Set a weekly workout goal, track your streak, and compare streaks with friends.
- Follow a short tutorial after creating an account, or replay any part of it from Profile.

## Requirements

- Node.js (LTS) and npm
- The [server](server/README.md) and a Postgres database
- Optional: Expo Go for running the app on a mobile device

## Setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Start the server as described in [`server/README.md`](server/README.md), with this line in `server/.env`:

   ```sh
   ALLOWED_ORIGINS=http://localhost:8081
   ```

3. Create a `.env` file in the project root with the address of the API:

   ```sh
   EXPO_PUBLIC_API_URL=http://localhost:3000/api
   ```

   Expo Go on a phone can't reach `localhost`, so use the public address of the server there. The web app that GitHub Actions builds doesn't need this: it uses `/api` on its own address.

4. Start the Expo development server:

   ```sh
   npm start
   ```

   Press `w` for the web app, or scan the QR code with Expo Go.

## Android app and offline support

iOS users install the web app (PWA), which needs a connection. The Android app is built from the same screens, but keeps workouts in a database on the phone:

- Files ending in `.android.ts` replace the file of the same name in the Android build. The web build never includes them.
- `src/offline/` holds the phone database and the sync. Each workout is sent to the server as a whole, which is safe to do twice.
- Creating or editing saved workouts, folders and exercises, friends and settings still need a connection on Android.

Every push to `main` builds an APK you can install directly and publishes it as a release. It uses the API address in `.github/workflows/android-apk.yml`.

To build one with Expo instead, create `EXPO_PUBLIC_API_URL` in the `preview` environment of your Expo project, then run:

```sh
npx eas-cli build --platform android --profile preview
```

## Rest timer notifications

Only the Android app sends these. It asks for permission the first time a set starts a rest timer. The phone schedules the notification itself, so it works without a connection. It counts as an alarm clock, because phones may delay other notifications while the screen is off.

`USE_EXACT_ALARM` in `app.json` lets the app do this without an extra permission screen. Google Play only allows it for alarm, timer and calendar apps, so check that before publishing there.

## Available commands

| Command | Description |
| --- | --- |
| `npm start` | Start the Expo development server |
| `npm run web` | Start the web app |
| `npm test` | Run the app's tests (Node.js 22.13 or newer; no database needed) |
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
server/         API, database migrations and setup guide
supabase/       The first database migrations, which the server also uses
```
