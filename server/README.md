# Workout Logger server

Runs the web app and its API on your own machine, with your own Postgres database. The web app is at `/` and the API at `/api`, on the same address.

- The tables, privacy rules and functions still come from `supabase/migrations/`, so there is one copy of them. `server/migrations/` adds the accounts that Supabase used to manage. The server runs new migrations when it starts.
- Every request runs as the signed-in user with row level security on, so Postgres itself keeps people's data apart.
- Node.js runs the TypeScript files directly. There is no build step.
- GitHub Actions builds the web app and puts the result on the `web-build` branch. `update.sh` downloads it into `server/web/`.
- When a rest timer ends in the web app, the server sends the notification through the browser's push service, such as Apple's. The keys for it come from `JWT_SECRET`, so there is nothing to set up. Running timers are only kept in memory and are lost when the server restarts.

## Commands

Run these in `server/`, with Node.js 22.18 or newer.

| Command | Description |
| --- | --- |
| `npm start` | Start the server |
| `sh update.sh` | Get the newest server and web app, and restart what runs in the background |
| `npm test` | Run the tests (no database needed) |
| `npm run typecheck` | Check the TypeScript types |
| `sh backup.sh` | Put an encrypted copy of the database in Google Drive |
| `sh restore.sh <file>` | Put a backup back |
| `npm run import-supabase` | Copy all accounts and data from Supabase into an empty database |

To test against a real Postgres server, set `TEST_DATABASE_URL` to a user that may create databases and roles.

## Set it up on the phone

Run these steps in Termux. Use the Termux app from F-Droid or GitHub.

1. In Android's settings, turn off battery optimisation for Termux. In Developer options, turn on **Disable child process restrictions**. Otherwise Android may stop the server.

2. Install the programs:

   ```sh
   pkg upgrade
   pkg install nodejs-lts postgresql cloudflared git termux-services
   ```

   Then type `exit` in every open Termux session and open Termux again. Only leaving the app is not enough: background services work from the next new session. `echo $SVDIR` should now show a path ending in `/var/service`. If it shows nothing, `sv-enable` fails with "unable to change to service directory".

3. Create the database files and start Postgres. Run `initdb` only once. Its options make other apps on the phone need a password.

   ```sh
   initdb -D $PREFIX/var/lib/postgresql --auth-local=trust --auth-host=scram-sha-256
   sv-enable postgres
   ```

   Wait a few seconds and run `pg_isready`. Continue only when it says `accepting connections`. If it doesn't, look in `$PREFIX/var/log/sv/postgres/current`.

   Then create the user and its database. Choose a long password with only letters and digits when asked, and keep it for step 4.

   ```sh
   createuser --createrole --pwprompt workoutlogger
   createdb --owner=workoutlogger workoutlogger
   ```

4. Get the code and the web app, and fill in `.env`:

   ```sh
   git clone --branch own-backend https://github.com/maximtomilin/workoutlogger.git ~/workoutlogger
   cd ~/workoutlogger/server
   sh update.sh
   cp .env.example .env
   chmod 600 .env
   nano .env
   ```

   Only two lines need a value:

   - `DATABASE_URL`: replace `your-database-password` with the password from step 3. If it has symbols, they must be URL-encoded. To see the encoded version, run `node -p 'encodeURIComponent("the password")'`.
   - `JWT_SECRET`: the output of the command shown above that line in the file..

5. Start it with `npm start`. In a second Termux session, `curl http://127.0.0.1:3000/api/health` should answer `{"status":"ok"}`. Open `http://127.0.0.1:3000` in the phone's browser to see the web app. Stop the server with Ctrl+C.

6. Keep it running in the background. First stop `npm start` with Ctrl+C if it still runs. Two servers can't share port 3000, and the second one fails with `EADDRINUSE`.

   ```sh
   service=$PREFIX/var/service/workout-api
   mkdir -p $service/log
   ln -sf $PREFIX/share/termux-services/svlogger $service/log/run
   printf '#!%s/bin/sh\ncd ~/workoutlogger/server\nexec node --env-file=.env src/main.ts 2>&1\n' $PREFIX > $service/run
   chmod 700 $service/run
   sleep 10
   sv-enable workout-api
   ```

   The pause gives Termux time to notice the new service. `sv status workout-api` should start with `run:`. The log is in `$PREFIX/var/log/sv/workout-api/current`.

7. To start everything after a restart, install Termux:Boot from the same place as Termux and open it once. Then create `~/.termux/boot/start-services`:

   ```sh
   #!/data/data/com.termux/files/usr/bin/sh
   termux-wake-lock
   . /data/data/com.termux/files/usr/etc/profile.d/start-services.sh
   ```

## Give it a public address

1. In the Cloudflare dashboard, open **Networking > Tunnels** and create a tunnel. It shows an install command. Copy only the long token in it, which starts with `eyJ`. It is the same for every operating system you can pick there.
2. Save the token on the phone and start the tunnel:

   ```sh
   mkdir -p ~/.cloudflared
   nano ~/.cloudflared/token
   chmod 600 ~/.cloudflared/token
   sv-enable cloudflared
   ```

3. In the tunnel, choose **Add route > Published application**. Enter `workout` as the subdomain, pick your domain, and use `http://localhost:3000` as the service URL. It must be `http`, not `https`, or you get a "Bad gateway" error. Visitors still use `https`: Cloudflare takes care of that.
4. Open `https://workout.<your domain>` in a browser on another device. That is the web app, and `/api/health` behind it is the API.

Leave `HOST` at `127.0.0.1`. The tunnel connects from the phone itself, so no router port has to be open.

## Update it

```sh
cd ~/workoutlogger/server
sh update.sh
```

Database changes are applied when the server starts again.

## Copy the data from Supabase

This only reads from Supabase. It needs an empty database. If the phone already has accounts, see [Copy it again](#copy-it-again).

1. In Supabase, open **Connect** and copy the **Session pooler** connection string into `SUPABASE_DB_URL`, with your database password.
2. Under **Database Settings > SSL Configuration**, download the certificate. If you did that on a laptop, copy it to the phone:

   - In Termux, run `pkg install openssh`, choose a password with `passwd`, and start `sshd`. `whoami` shows your user name.
   - On the laptop, on the same Wi-Fi, run this with your own file name, user name and the phone's IP address. Termux uses port 8022.

     ```sh
     scp -P 8022 supabase.crt user@192.168.0.10:supabase.crt
     ```

   - In Termux, run `pkill sshd` when it is done.

   Put the full path in `.env`, because `~` doesn't work there: `SUPABASE_CA_FILE=/data/data/com.termux/files/home/supabase.crt`.
3. Run `npm run import-supabase`. It copies everything or nothing, and shows the number of rows.
4. Remove both lines from `.env`.

People keep their password and sign in once more.

### Copy it again

Do this to replace the data on the phone with the newest data from Supabase, such as right before the switch. **Everything that was only saved on the phone's server is lost**, including new accounts and workouts.

1. Put `SUPABASE_DB_URL` and `SUPABASE_CA_FILE` back in `.env`.
2. Stop the server, set the current database aside, and import into a new one. Run these one at a time, and stop if one fails.

   ```sh
   cd ~/workoutlogger/server
   sv stop workout-api
   psql postgres -c 'alter database workoutlogger rename to workoutlogger_old'
   createdb --owner=workoutlogger workoutlogger
   npm run import-supabase
   sv start workout-api
   ```

   If the server runs with `npm start` instead, stop it with Ctrl+C and leave out the two `sv` commands.

3. Sign in and check that your workouts are there. Only then delete the old database, which can't be undone, and remove both lines from `.env`:

   ```sh
   dropdb workoutlogger_old
   ```

If the import fails, you can go back to the old database. This deletes the new one, so check the name:

```sh
dropdb workoutlogger
psql postgres -c 'alter database workoutlogger_old rename to workoutlogger'
sv start workout-api
```

## Daily backup to Google Drive

Once a day the phone makes a copy of the database, encrypts it and puts it in the folder **Workout Logger backups** in your Google Drive. Google can't read it. After each new backup, the ones older than 30 days go to Drive's trash.

### Set it up

Step 3 is easiest on a laptop on the same Wi-Fi as the phone, because signing in to Google needs a browser.

1. In Termux, get the newest version and the programs:

   ```sh
   cd ~/workoutlogger/server
   sh update.sh
   pkg install gnupg rclone openssh
   ```

2. Make the password that encrypts the backups:

   ```sh
   (umask 077; node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))" > backup-password)
   cat backup-password
   ```

   **Save it in your password manager, not only on the phone.** Without it nobody can open the backups, and if the phone breaks, its copy is gone too. Never commit it.

3. Give the phone access to Google Drive. rclone, the program that uploads the files, needs its own registration at Google. This is free.

   1. Open the [Google Cloud console](https://console.cloud.google.com/) and create a project, for example `workout-backup`.
   2. Search for **Google Drive API** and enable it.
   3. Open **Google Auth Platform** and click **Get started**. Enter an app name, choose your own email address, and choose **External** as the audience.
   4. Under **Audience**, click **Publish app** and confirm. If you skip this, Google ends the access after 7 days and the backups stop. If the button is grey, first fill in the home page and privacy policy links under **Branding**.
   5. Under **Clients**, create a client of the type **Desktop app**. Keep the client ID and client secret for the next step.
   6. If you use SSH, connect again from the laptop with this command, with your own user name and the phone's IP address. It lets the laptop's browser reach rclone on the phone:

      ```sh
      ssh -p 8022 -L localhost:53682:localhost:53682 user@192.168.0.10
      ```

   7. In that window, run this with your own ID and secret:

      ```sh
      rclone config create gdrive drive scope=drive.file client_id=YOUR_ID client_secret=YOUR_SECRET
      ```

      It shows a link that starts with `http://127.0.0.1:53682/auth`. Open it in the laptop's browser and sign in to Google. If the phone opens its own browser instead, you can sign in there. Google may warn that the app isn't verified. That is your own registration, so choose **Advanced** and continue.

   With `scope=drive.file`, the phone can only see the files it uploaded itself, not the rest of your Drive.

4. Make the first backup, and check that the file is in Google Drive:

   ```sh
   cd ~/workoutlogger/server
   sh backup.sh
   ```

5. Make one every day from now on:

   ```sh
   service=$PREFIX/var/service/workout-backup
   mkdir -p $service/log
   ln -sf $PREFIX/share/termux-services/svlogger $service/log/run
   printf '#!%s/bin/sh\ncd ~/workoutlogger/server\nexec sh backup.sh daily 2>&1\n' $PREFIX > $service/run
   chmod 700 $service/run
   sleep 10
   sv-enable workout-backup
   ```

Nothing warns you when backups stop, so look at the newest date in the Drive folder now and then. When a backup fails, it tries again every hour. The reason is in `$PREFIX/var/log/sv/workout-backup/current`.

### Put a backup back

1. On a new phone, first follow [Set it up on the phone](#set-it-up-on-the-phone) up to step 4, install `gnupg`, and put the password from your password manager in `server/backup-password`. You can use a new `JWT_SECRET`. People stay signed in.
2. Download the backup from Google Drive and copy it to the phone, for example with `scp -P 8022`, as with the certificate above.
3. Restore it:

   ```sh
   cd ~/workoutlogger/server
   sh restore.sh ~/workoutlogger-2027-01-31-120000.dump.gpg
   ```

The current database isn't deleted, but renamed. `psql --list` shows its new name. Delete it with `dropdb` once you're sure you don't need it.

## Not included

- Emails: there is no confirmation email and no "forgot password".
- Closing sign-up: anyone who knows the address can create an account, and sees only their own data.
