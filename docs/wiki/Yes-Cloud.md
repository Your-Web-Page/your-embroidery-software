# Yes Cloud

Yes Cloud is the server side of Yes. It checks the editor's auth key and keeps its saved designs and app releases. It runs inside the editor's own server (`server/main.mjs`), so there is no second program to start:

- **One auth key.** `AUTH_KEY` in the server's `.env` opens the editor. There are no accounts, email addresses, passwords or sign-up.
- **Saved designs.** A design is uploaded as a `.yes` file. The server keeps the file in its media folder on the data volume.
- **One library on every device.** Save on your laptop, open the same design on your PC.
- **An admin panel.** `/cloud/admin` opens with the same auth key and manages saved designs and the app's releases.

The editor needs the server even for local files and exports. The server folder (`/api/files`, `/api/settings`) uses the same session the auth key creates. The web app, the Windows and desktop app and the Android app all use that folder when they are unlocked against a server, so the same designs and settings show on every device. The apps call the server API from their own origin with the same session token as Yes Cloud. **This computer…** in the Files dialog still opens and saves files on that device's own disk.

The editor's settings (preferences, theme, layout, tool options and the rest of its browser storage) are loaded from `/api/settings` on every device before the editor opens, after unlocking, and again when the window comes back to the front. The server's copy replaces what the device held; a change on one device is sent to the server and shows on the others.

Nothing is stored on a device between launches. The sign-in token, the server address, the recovery copy, the recent list and the machine list live in memory for the session only, so opening or reloading the app asks for the auth key again and reads everything from the server. Data an older version saved on the device is removed when the editor starts.

## The auth key

The server reads `AUTH_KEY` from its environment or the root `.env`. Type it on the unlock screen when the app opens; nothing is kept on the device.

```dotenv
AUTH_KEY=replace-with-a-long-random-key
```

Use one long random value, for example `openssl rand -base64 36`. Change it and restart the server to lock every device out: the server clears every session when it starts with a new key. A device that is offline or still open is refused at its next request; an editor left open goes to the unlock screen when its window comes back to the front or is reloaded. There is no account to create, and no password to reset. The key stays on the server; the editor page does not carry it.

## What runs where

The image starts one process:

| Process                           | Port | Public paths                                                   |
| --------------------------------- | ---- | -------------------------------------------------------------- |
| Editor server (`server/main.mjs`) | 80   | the editor, `/api/*`, `/cloud/*` (Yes Cloud), `/admin` → panel |

`/api` is the editor API (health, files, settings); its files and settings routes check the same session. `/cloud` is Yes Cloud: the auth key, saved designs and releases. The admin panel is at `/cloud/admin`; an older `/admin` address redirects there.

## Deploy

You need:

- this repository's image (`Dockerfile`), run by Docker Compose on one computer or by Dokploy (or another Docker host) online;
- an address people can reach: `http://localhost:8080` on this computer, or a public HTTPS address such as `https://embroidery.yourwebpage.ca`;
- a mounted data volume, which holds the database and the saved files.

### docker compose

Create a `.env` beside `docker-compose.yml`:

```dotenv
# The one key that opens the editor. `openssl rand -base64 36`.
AUTH_KEY=replace-with-a-long-random-key
# Signs the admin panel's cookie. `openssl rand -base64 32`.
SESSION_SECRET=replace-with-a-long-random-string-32-chars
```

Then:

```bash
docker compose up -d --build
```

Open `http://localhost:8080`. The server answers on the address people reach it on, so this computer needs no TLS and no web server in front, and the editor unlocks over plain HTTP. A page served by the server needs no address typed anywhere; the desktop and phone apps ask for it once on the unlock screen.

### Dokploy (public HTTPS)

Dokploy runs the same image and ends HTTPS for it, so no separate reverse proxy is needed:

1. Create a **Docker Image** service with the image the CI's deploy job publishes, `ghcr.io/Your-Web-Page/your-embroidery-software:latest` (use your fork's owner if you forked), container port **80**, and a volume mounted at `/data`.
2. Add the two variables from the `.env` example above: `AUTH_KEY` and `SESSION_SECRET`. The address comes from the domain in the next step, so nothing else is set.
3. In **Domains**, add your domain, point it at port 80 and turn on HTTPS (Let's Encrypt).
4. If you use a health check, use `/api/health`.

A design with reference pictures can be large. The image already accepts 256 MB per upload, and the request is streamed to the media folder, so there is no proxy body-size setting to raise in Dokploy.

`SESSION_SECRET` signs the admin panel's cookie. Changing it only locks the panel: a device's own session is a row in the database, ended when it logs out, when `AUTH_KEY` changes, or when the server's data is cleared.

### First launch

1. Open the server's address. The unlock screen asks for the auth key.
2. Type `AUTH_KEY` from the server's `.env` or environment. It is case-sensitive.
3. The start screen appears with any saved designs.

There is no sign-up and no account list.

## Saving and opening designs

**Save to cloud** uploads the design on screen as a `.yes` project with the name in the field. **Saved designs** lists what the server holds, newest first:

- **Open** downloads the file and opens it in a new tab. Local edits in other tabs are untouched.
- **Delete** removes the saved record and its file after a confirmation.
- **Refresh** reads the list again.

A saved design is the same `.yes` file as **File ▸ Save** writes, so it keeps objects, threads, stitch settings, notes, references and machine settings. Opening it from the cloud is the same as opening it from disk.

The database stores the title, owner record, design name, file name, size and timestamps. The design itself is the uploaded file; it is not copied into a database column.

### The design that follows you between computers

With **Preferences ▸ Files & data ▸ Autosave** on, the design on screen is written to the server's library as you edit, 1.5 s after the last change, under the design's own name:

- the first write uploads it once, and it appears in **Saved designs** (marked as the auto-saved one);
- every later write updates that same saved design's file in place, so the list never fills with copies;
- on another computer, unlocking opens it if it was saved after that computer's last change, so you continue where you left off;
- with saved designs there to open, the one you open is the one auto-saved from then on (Save writes it back there too).

This is one design at a time, the one on screen. A design whose name is still “Untitled” and a design opened from this computer's disk (the desktop app's own files) are left to Save; so is everything while a file is open from the disk. Later edits win: nothing merges two computers' work on the same design, so finish an edit on one before continuing on the other. A design that grew past 256 MB stops being kept in the cloud until it is smaller or saved as a file.

To stop a design being auto-saved to the cloud, switch Autosave off, or delete the saved design in **Saved designs** (the copy on the other computer is then only the local recovery copy).

## Where saved designs are kept

One folder holds everything: `DATA_DIR` (`/data` in the image). Inside it there are only these:

- `designs/`: the saved designs, one `.yes` file each;
- `releases/`: the app builds;
- `db/yes.db`: the database;
- `settings.json`: the editor's settings.

It is the data volume: rebuilding or updating the container leaves the files as they are. The `/cloud/projects/file/…` route checks the session before it serves a file, so nothing is publicly reachable by URL.

There is no storage service, key or bucket to configure, and no second folder. Keep `DATA_DIR` on the volume: a folder inside the container is lost when the container is replaced.

## Database

The server makes its own database on first start: SQLite, at `file:/data/db/yes.db` (`DATABASE_URL` sets another path; `server/store.mjs` holds the tables). It lives in `/data/db`, on the same data volume as the designs, so a new image keeps it. It uses SQLite's write-ahead log, so a reader never waits for a save.

Both the browser and the desktop app reach the same database through the same server, so they see the same saved designs. Do not point two separate Yes deployments at one SQLite file; one server holds one database.

The first unlock makes one hidden owner record for the designs. Its password is random and never shown or used; sessions keep a hash of their token, never the token. There are no password attempts to lock, because there are no passwords to enter.

## Backups

Back up one folder: `/data`. It holds the database (`db/yes.db`), the saved designs (`designs/`), the builds (`releases/`), the editor's own `designs/<owner>/` folders and `settings.json` (or `settings/<owner>.json`).

The database runs in WAL mode, so a live copy can miss the newest commits. Stop the container first, or use SQLite's own backup command. If you copy files anyway, take `yes.db`, `yes.db-wal` and `yes.db-shm` together.

A database backup without the files leaves records that cannot be downloaded; a file copy without the database leaves files with no owners. Keep them together — both live under `/data`.

## Admin panel

`/cloud/admin` opens with the auth key. It has two lists:

- **Saved designs**: title, size and date, with **Download** and **Delete**.
- **App releases**: upload a build (its platform comes from the file, `.exe` or `.apk`, and its version from its name like `Yes-0.4.0-android.apk` when the field is left empty) with notes; **Publish** or **Unpublish** it. Every build has one name, `Yes-<version>-<platform>`, and uploading a version again replaces it. The CI publishes each release here for you (see [Building from source](Building-from-Source.md#what-the-ci-needs-to-publish-to-the-app)).

**Files in the media folder** (`/cloud/admin/files`) shows every file itself: saved designs under `designs`, builds under `releases`. Each row has **Download**, **Rename**, **Replace** (a new file under the same name) and **Delete**, and the form at the top uploads a file into either folder. Each folder takes one kind of file: `designs` takes `.yes` projects only, and `releases` takes the installer types (`.exe`, `.apk`, `.ipa`, `.dmg`, `.AppImage`). An upload or a new name of another type is refused with a message. A saved design or a build keeps its record in step: the record follows a renamed file, shows a replaced file's new size, and goes when the file goes. A file being written is a dot file and is not listed.

There is no account list or role control, because there are no accounts to manage.

## API

The same API the editor uses is available for scripts and integrations, under `/cloud`:

```bash
# exchange the auth key for a session token
curl -s https://embroidery.yourwebpage.ca/cloud/auth/key \
  -H 'Content-Type: application/json' \
  -d '{"key":"the-auth-key-from-.env"}'

# list saved designs (use the token from the response)
curl -s 'https://embroidery.yourwebpage.ca/cloud/projects?limit=20' \
  -H "Authorization: JWT $TOKEN"

# upload a project
curl -s https://embroidery.yourwebpage.ca/cloud/projects \
  -H "Authorization: JWT $TOKEN" \
  -F 'file=@my-design.yes;type=application/json' \
  -F '_meta={"title":"My design"}'

# download it (the file name comes from the list)
curl -s https://embroidery.yourwebpage.ca/cloud/projects/file/<name> \
  -H "Authorization: JWT $TOKEN" -o my-design.yes

# write a design's file in place (what the editor's autosave does; ?autosave=1
# also makes it the design that auto-save goes to from then on)
curl -s -X PUT 'https://embroidery.yourwebpage.ca/cloud/projects/<id>/content?autosave=1' \
  -H "Authorization: JWT $TOKEN" -H 'Content-Type: application/json' --data-binary @my-design.yes

# the design marked as auto-saved, or null
curl -s https://embroidery.yourwebpage.ca/cloud/projects/autosaved \
  -H "Authorization: JWT $TOKEN"
```

`POST /cloud/users/logout` ends a session; there is no password route. The other routes — accounts for the hidden owner, releases — are listed at the top of `server/cloud.mjs`.

The token stays valid until that device logs out: it is kept as a session in the database, and logging out (`POST /cloud/users/logout`) deletes it, so it stops working at once. Send it as `Authorization: JWT <token>`, or `Bearer`, either is read. A request without a token can read nothing: listing and downloading are refused.

## Troubleshooting

| What you see                                                    | What to check                                                                                                   |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| The editor opens but Yes Cloud says it cannot reach the server  | the address typed in the app, DNS, and the service's domain and HTTPS settings in Dokploy; the address must be reachable |
| The editor shows a database error at start                      | the database file is a SQLite path (`file:…`), not a `postgresql://` address                                     |
| “The auth key is not correct”                                   | type the server's `AUTH_KEY` exactly; it is case-sensitive                                                       |
| “This server has no auth key”                                   | set `AUTH_KEY` in `.env` and restart the server                                                                  |
| Upload says the file field is invalid                           | the server only accepts `.yes`/JSON uploads; export the design as a `.yes` project first                        |
| Saving fails with a write error                                 | the container's user may write `/data`, and the volume is mounted there                                          |
| The server folder asks for a key                                | unlock the editor with the server's auth key; the folder uses the same session as the cloud library            |

## Related pages

- [Files and data](Reference-Files-and-Data.md): local projects, autosave and what is stored where.
- [Building from source](Building-from-Source.md#publishing-an-update): how a release reaches the app, and the one name every build has.
- [Building from source](Building-from-Source.md): build and run Yes with its server.
- [Menu and command reference](Reference-Menus.md): where **Yes Cloud…** lives.
