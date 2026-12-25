# Workout Logger with Docker

Runs the whole app on a Linux computer, such as a mini PC. Docker doesn't work in Termux, so the phone keeps using the steps in [`server/README.md`](../server/README.md).

| Container | What it does |
| --- | --- |
| `frontend` | nginx with the web app. Passes everything under `/api` on to the backend. |
| `backend` | The Node.js API. Updates the database tables when it starts. |
| `db` | Postgres 18. Its data is in the volume `workoutlogger_db-data`, outside the container, so updates keep it. |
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
   sh backup.sh
   ```

2. Download the newest backup from Google Drive to the new computer. Then start with an empty database and restore it. gpg asks for the backup password.

   **The first command deletes everything in the database on this computer.**

   ```sh
   docker compose down --volumes
   docker compose up --detach --wait db
   gpg --decrypt ~/workoutlogger-2027-01-31-120000.dump.gpg |
     docker compose exec -T db pg_restore --exit-on-error --single-transaction --username=postgres --dbname=workoutlogger
   docker compose up --detach --wait
   ```

3. Sign in and check that your workouts are there. If something is wrong, `sv-enable workout-api` starts the phone's server again.

## Give it the public address

Make a **new** tunnel. With the phone's token, Cloudflare would send visitors to the phone and this computer in turn, each with its own database.

1. In the Cloudflare dashboard, open **Networking > Tunnels**, create a tunnel and copy the token, which starts with `eyJ`.
2. In `.env`, remove the `#` from `COMPOSE_PROFILES=tunnel` and `TUNNEL_TOKEN=`, and add the token. Then run `docker compose up --detach`.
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

Before the first time, open both packages on your GitHub profile under **Packages** and set their visibility to public. GitHub makes new ones private, and then the computer can't download them. Until the images are published, use `git pull` and `docker compose up --detach --build --wait` instead.

To go back to an older version, set `IMAGE_TAG` in `.env` to the full ID of its commit on `main` and run the last command again. Changes to the database tables stay.

## Back it up

There is no daily backup in this setup yet. This makes one by hand, encrypted with a password you choose:

```sh
docker compose exec -T db pg_dump --username=postgres --format=custom workoutlogger |
  gpg --symmetric --output ~/workoutlogger-$(date +%Y-%m-%d-%H%M%S).dump.gpg
```

Keep it on another device. Restore it with step 2 of [Move the data from the phone](#move-the-data-from-the-phone).
