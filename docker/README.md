# Workout Logger with Docker

Runs the whole app on a Linux computer, such as a mini PC. Docker doesn't work in Termux, so the phone keeps using the steps in [`server/README.md`](../server/README.md).

| Container | What it does |
| --- | --- |
| `frontend` | nginx with the web app. Passes everything under `/api` on to the backend. |
| `backend` | The Node.js API. Updates the database tables when it starts. |
| `db` | Postgres 18. Its data is in the volume `workoutlogger_db-data`, outside the container, so updates keep it. |
| `backup` | Puts an encrypted copy of the database in Google Drive every day. Off until you turn it on. |
| `tunnel` | Cloudflare Tunnel, for the public address. Off until you turn it on. |

Only the frontend can be reached from the computer itself, at `http://127.0.0.1:8080`. No router port has to be open.

## Set it up

1. Install [Docker Engine](https://docs.docker.com/engine/install/) with the Compose plugin.
2. Get the code and make the settings file:

   ```sh
   git clone --branch docker-setup https://github.com/maximtomilin/workoutlogger.git
   cd workoutlogger/docker
   cp .env.example .env
   chmod 600 .env
   nano .env
   ```

   Fill in `DB_PASSWORD` and `JWT_SECRET`. The file shows a command that makes each one.

3. Build and start everything. The first time takes a few minutes.

   ```sh
   docker compose up --detach --build --wait
   ```

4. `curl http://127.0.0.1:8080/api/health` should answer `{"status":"ok"}`. If not, look at `docker compose logs`.

Docker starts the containers again after a restart of the computer.

## Move the data from the phone

Do this before anyone makes an account here: the database has to be empty. Anything saved on the phone after step 1 isn't copied.

1. On the phone, stop the server and make a last backup:

   ```sh
   cd ~/workoutlogger/server
   sv-disable workout-api
   sv-disable workout-backup
   sh backup.sh
   ```

2. Download the newest backup from Google Drive to the new computer. Then start with an empty database and restore it. gpg asks for the backup password.

   **The first command deletes everything in the database on this computer.**

   ```sh
   docker compose down --volumes
   docker compose up --detach --wait db
   gpg --decrypt ~/workoutlogger-2027-01-31-120000.dump.gpg |
     docker compose exec -T db pg_restore --exit-on-error --single-transaction --no-publications --username=postgres --dbname=workoutlogger
   docker compose up --detach --wait
   ```

3. Sign in and check that your workouts are there. If something is wrong, `sv-enable workout-api` and `sv-enable workout-backup` turn the phone's server and its backups on again.

The phone's daily backup stays off from now on, because its old data would end up between the new backups.

## Give it the public address

Make a **new** tunnel. With the phone's token, Cloudflare would send visitors to either the phone or this computer, each with its own database.

1. In the Cloudflare dashboard, open **Networking > Tunnels**, create a tunnel and copy the token, which starts with `eyJ`.
2. In `.env`, remove the `#` from `COMPOSE_PROFILES=` and `TUNNEL_TOKEN=`, and add the token. Leave only `tunnel` after `COMPOSE_PROFILES=` if you haven't set up the backup yet. Then run `docker compose up --detach`.
3. Remove the `workout` address from the phone's tunnel. If Cloudflare says in the next step that the address already exists, also delete the `workout` record under **DNS**.
4. In the new tunnel, choose **Add route > Published application**. Enter `workout` as the subdomain, pick your domain, and use `http://frontend:8080` as the service URL.

The address stays the same, so the Android app and the web app on people's Home Screen keep working.

## Update it

GitHub builds and publishes new images on each push to `main`. Get them with:

```sh
git pull
docker compose pull
docker compose up --detach --wait
```

Before the first time, open the three packages on your GitHub profile under **Packages** and set their visibility to public. GitHub makes new ones private, and then the computer can't download them. Until the images are published, use `git pull` and `docker compose up --detach --build --wait` instead.

To go back to an older version, set `IMAGE_TAG` in `.env` to the full ID of its commit on `main` and run the last command again. Changes to the database tables stay.

## Daily backup to Google Drive

This does the same as the backup on the phone, and uses the same password, Google registration and Drive folder. Backups older than 30 days go to Drive's trash.

1. If you haven't set it up on the phone, first follow steps 2 and 3 of [that guide](../server/README.md#set-it-up).
2. Copy the password and the Google sign-in from the phone. Run this in `docker/` on the computer, while `sshd` runs in Termux, with your own user name and the phone's IP address:

   ```sh
   mkdir -p backup-data
   scp -P 8022 user@192.168.0.10:workoutlogger/server/backup-password backup-data/
   scp -P 8022 user@192.168.0.10:.config/rclone/rclone.conf backup-data/
   chmod 700 backup-data
   ```

3. In `.env`, add `backup` to `COMPOSE_PROFILES`, such as `COMPOSE_PROFILES=tunnel,backup`.
4. Make the first backup, and check that it is in Google Drive. Then start the daily one:

   ```sh
   docker compose run --rm backup now
   docker compose up --detach
   ```

When a backup fails, it tries again every hour. Nothing warns you, so look at the newest date in Drive now and then, and at `docker compose logs backup`.

To put a backup back, use step 2 of [Move the data from the phone](#move-the-data-from-the-phone).

## Live copy on the phone

The phone follows every change to the database within seconds. If the computer breaks, the phone can take over with the newest data. It is not a backup: something that is deleted by mistake also disappears from the copy, so keep the daily backup too.

The phone connects through SSH, so the database can't be reached from the rest of your Wi-Fi.

### Set it up

The phone needs the [setup for the server](../server/README.md#set-it-up-on-the-phone) that it already has, with this version of the code (`sh update.sh`).

1. Give the computer a fixed address in your router, and install an SSH server on it, such as `sudo apt install openssh-server`.
2. On the computer, in `docker/`, make a password and give it to the copy. Keep it for step 4.

   ```sh
   password=$(openssl rand -hex 24)
   docker compose exec -T db psql --username=postgres --command="alter role live_copy password '$password'"
   echo $password
   ```

3. In Termux, install SSH and make a key. Press Enter at each question, and don't make a new key if there already is one.

   ```sh
   pkg install openssh
   ssh-keygen -t ed25519
   cat ~/.ssh/id_ed25519.pub
   ```

   On the computer, add this as one line to `~/.ssh/authorized_keys`, with the line from the phone at the end. The first part makes sure this key can only reach the database.

   ```text
   restrict,port-forwarding,permitopen="127.0.0.1:5433",command="false" ssh-ed25519 AAAA...
   ```

   Then run this on the phone once, with your user name on the computer and its address, and answer `yes`. It should end without an error about permissions.

   ```sh
   ssh max@192.168.0.20
   ```

4. In Termux, save the same user name and address, and the password from step 2:

   ```sh
   cd ~/workoutlogger/server
   (umask 077; nano live-copy.env)
   ```

   ```sh
   MINI_PC=max@192.168.0.20
   LIVE_COPY_PASSWORD=the-password-from-step-2
   ```

5. Keep it running in the background:

   ```sh
   service=$PREFIX/var/service/workout-live-copy
   mkdir -p $service/log
   ln -sf $PREFIX/share/termux-services/svlogger $service/log/run
   printf '#!%s/bin/sh\ncd ~/workoutlogger/server\nexec sh live-copy.sh 2>&1\n' $PREFIX > $service/run
   chmod 700 $service/run
   sleep 10
   sv-enable workout-live-copy
   ```

6. After a minute, check it. "Last heard from" should be less than a minute.

   ```sh
   sh live-copy.sh status
   ```

If it doesn't work, look in `$PREFIX/var/log/sv/workout-live-copy/current`. If the phone was away for long, or an update changed the tables, it makes a new copy by itself and keeps the one before.

### When the computer breaks

1. Make sure the computer is off or its containers are stopped (`docker compose down`). Two live servers would split everyone's workouts over two databases.
2. On the phone:

   ```sh
   cd ~/workoutlogger/server
   sh live-copy.sh take-over
   sv-enable cloudflared
   sv-enable workout-backup
   ```

3. In the Cloudflare dashboard, remove the `workout` address from the computer's tunnel and add it to the phone's tunnel again, with `http://localhost:3000` as the service URL.

People stay signed in. Android phones send the workouts they still hold.

To go back to the computer, follow [Move the data from the phone](#move-the-data-from-the-phone) and move the address again. Setting up the database there again also removes the password of the copy, so repeat step 2 of [Set it up](#set-it-up-1), put the new password in `live-copy.env`, and run `sv-enable workout-live-copy`.
