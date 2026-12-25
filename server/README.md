# Workout Logger server

Runs the web app and its API on your own machine, with your own Postgres database. The web app is at `/` and the API at `/api`, on the same address.

- The tables, privacy rules and functions still come from `supabase/migrations/`, so there is one copy of them. `server/migrations/` adds the accounts that Supabase used to manage. The server runs new migrations when it starts.
- Every request runs as the signed-in user with row level security on, so Postgres itself keeps people's data apart.
- Node.js runs the TypeScript files directly. There is no build step.
- GitHub Actions builds the web app and puts the result on the `web-build` branch. `update.sh` downloads it into `server/web/`.

## Commands

Run these in `server/`, with Node.js 22.18 or newer.

| Command | Description |
| --- | --- |
| `npm start` | Start the server |
| `sh update.sh` | Get the newest server and web app, and restart the server if it runs in the background |
| `npm test` | Run the tests (no database needed) |
| `npm run typecheck` | Check the TypeScript types |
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

## Backups

There is no automatic backup yet. Set one up before real data depends on this server. This makes an encrypted copy by hand, which then has to be moved off the phone:

```sh
pkg install gnupg
pg_dump --format=custom workoutlogger | gpg --symmetric --output backup.dump.gpg
```

## Not included

- Emails: there is no confirmation email and no "forgot password".
- Closing sign-up: anyone who knows the address can create an account, and sees only their own data.
