# Yes Cloud

Yes Cloud is the server side of Yes: it is where the app gets its accounts, and the editor does not open until one is signed in. It runs inside the editor's own server (`server/main.mjs`), so there is no second program to start:

- **Accounts and sign-in.** You create an account or sign in with an email and password before the editor opens, and before saving or opening a design on the server.
- **Saved designs.** A design is uploaded as a `.yes` file. The server keeps the file in its media folder on the data volume, and the database records who owns it and when it changed.
- **One library on every device.** Save on your laptop, sign in on your PC, and open the same design there.
- **An admin panel.** `/payload/admin` lists the accounts, their saved designs and the app's releases, and lets an administrator change a role, remove an account, or upload a new build.

The sign-in check is required even for local files and exports. In a browser served by Yes, the server folder (`/api/files`, `/api/settings`) and the optional server AI use the same sign-in; each account gets its own server folder, settings and autosave recovery copy. The desktop app uses the same sign-in screen and defaults to this server, while its own file dialogs save on the computer.

## What runs where

The image starts one process:

| Process                           | Port | Public paths                                                   |
| --------------------------------- | ---- | -------------------------------------------------------------- |
| Editor server (`server/main.mjs`) | 80   | the editor, `/api/*`, `/payload/*` (Yes Cloud), `/admin` → panel |

`/api` stays Yes's own editor API (health, files, settings, AI); its files, settings and AI routes check the same account session. `/payload` is Yes Cloud: the accounts and saved designs the editor calls, and the admin panel at `/payload/admin`. An older `/admin` address redirects there.

## Deploy

You need:

- this repository's image (`Dockerfile`), run by Docker Compose on one computer or by Dokploy (or another Docker host) online;
- an address people can reach: `http://localhost:8080` on this computer, or a public HTTPS address such as `https://embroidery.yourwebpage.ca`;
- a mounted data volume, which holds the database and the saved files.

### docker compose

Create a `.env` beside `docker-compose.yml`:

```dotenv
# Signs the admin panel's cookie. `openssl rand -base64 32`.
SESSION_SECRET=replace-with-a-long-random-string-32-chars
# On this computer leave the default; on Dokploy use the public https address.
SERVER_URL=http://localhost:8080

# Optional AI (Optimise ▸ AI optimise). NVIDIA Nemotron's free endpoints:
NVIDIA_API_KEY=
# NVIDIA_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b
# AI_PROVIDER=nvidia
# Or Gemini, or any OpenAI-compatible endpoint:
# GEMINI_API_KEY=
# AI_API_KEY=
# AI_BASE_URL=https://api.openai.com/v1
# AI_MODEL=gpt-4o-mini
```

Then:

```bash
docker compose up -d --build
```

Open `http://localhost:8080`. This computer needs no TLS and no web server in front: `SERVER_URL` defaults to that address, and sign-in works over plain HTTP.

### Dokploy (public HTTPS)

Dokploy runs the same image and ends HTTPS for it, so no separate reverse proxy is needed:

1. Create a **Docker Image** service with the image the CI's deploy job publishes, `ghcr.io/Your-Web-Page/your-embroidery-software:latest` (use your fork's owner if you forked), container port **80**, and a volume mounted at `/data`.
2. Add the environment variables from the `.env` example above. Set `SERVER_URL` to the exact public address, with `https://` and no trailing slash.
3. In **Domains**, add your domain, point it at port 80 and turn on HTTPS (Let's Encrypt).
4. If you use a health check, use `/api/health`.

A design with reference pictures can be large. The image already accepts 256 MB per upload, and the request is streamed to the media folder, so there is no proxy body-size setting to raise in Dokploy.

`SESSION_SECRET` signs the admin panel's sign-in cookie. Use a long random value (`openssl rand -base64 32`). Changing it only signs the panel out: a device's own sign-in is a session row in the database, ended by signing out.

### First account

> **Claim the first account promptly.** The first account created on a new server becomes its administrator. Create it immediately after the first deployment, or keep the site behind your proxy's access control until you have.

The editor opens on a sign-in screen; the design tools are not reachable until an account is signed in.

1. Open `https://embroidery.yourwebpage.ca`. The sign-in screen appears before the editor.
2. Choose **Create an account** and enter an email and a password of at least 8 characters. On a new server this first account automatically becomes the administrator (`admin` role).
3. After that, anyone who opens the address can create their own account from the same screen. Designers see only their own saved designs; an administrator can change roles or remove accounts in `/payload/admin`.
4. Sign in on every device that should open the same saved designs.

Because sign-up is open, anyone who reaches a public server can create an account and use the editor; administrators can remove accounts they do not want. If AI is enabled, every signed-in account can use AI optimise, which spends the server's provider key.

### Moving from an older server

An earlier version kept accounts and saved designs in a separate content-management app with its own database (SQLite at `db/payload.db`, or Postgres). The new server makes its own database and tables on first start. To bring the old rows over:

```bash
docker compose run --rm your-embroidery-software node server/import-old.mjs /data/db/payload.db
```

On Dokploy, open the service's console and run the same command. It copies accounts, saved designs and app releases; the design and installer files stay in `MEDIA_DIR` (`/data/media`), which is where the new server reads them. See [Files and data](Reference-Files-and-Data.md) for the file names it expects.

Passwords cannot come across: the old app hashed them with a scheme and a secret nothing here can check. Imported accounts carry a password none produces, so each one is given a new password from the sign-in screen (**Change my password**, after signing in) or removed in the panel. The import finishes by saying how many accounts that is; the first one is an administrator, and it can sign in and set a password like any other.

The old app used more memory than the server now does; a container started with the old Postgres setting keeps working, because the server ignores `DATABASE_URL` when it is a `postgresql://` address.

## Saving and opening designs

**Save to cloud** uploads the design on screen as a `.yes` project with the name in the field. **Saved designs** lists what the signed-in account may see, newest first:

- **Open** downloads the file and opens it in a new tab. Local edits in other tabs are untouched.
- **Delete** removes the saved record and its file after a confirmation.
- **Refresh** reads the list again.

A saved design is the same `.yes` file as **File ▸ Save** writes, so it keeps objects, threads, stitch settings, notes, references and machine settings. Opening it from the cloud is the same as opening it from disk.

The database stores the title, owner, design name, file name, size and timestamps. The design itself is the uploaded file; it is not copied into a database column.

### The design that follows you between computers

With **Preferences ▸ Files & data ▸ Autosave** on and Yes Cloud signed in, the design on screen is written to the account's library as you edit, 1.5 s after the last change, under the design's own name:

- the first write uploads it once, and it appears in **Saved designs** (marked as the auto-saved one);
- every later write updates that same saved design's file in place, so the list never fills with copies;
- on another computer, signing in opens it if it was saved after that computer's last change, so you continue where you left off;
- with saved designs there to open, the one you open is the one auto-saved from then on (Save writes it back there too).

This is one design at a time, the one on screen. A design whose name is still “Untitled” and a design opened from this computer's disk (the desktop app's own files) are left to Save; so is everything while a file is open from the disk. Later edits win: nothing merges two computers' work on the same design, so finish an edit on one before continuing on the other. A design that grew past 256 MB stops being kept in the cloud until it is smaller or saved as a file.

To stop a design being auto-saved to the cloud, switch Autosave off in Preferences, or delete the saved design in **Saved designs** (the copy on the other computer is then only the local recovery copy).

## Where saved designs are kept

Every saved project is written into the media folder, `MEDIA_DIR` (`/data/media` in the image). It is part of the data volume: rebuilding or updating the container leaves the files as they are, and they are backed up with the database. The `/payload/projects/file/…` route checks the signed-in account before it serves a file, so nothing is publicly reachable by URL.

There is no storage service, key or bucket to configure. Keep `MEDIA_DIR` on the volume: a folder inside the container is lost when the container is replaced.

## AI (optional)

**Optimise ▸ AI optimise** can ask a language model for stitch-setting suggestions. Three providers are supported, and the key stays in the server's environment — the page never receives it:

| Provider                                             | Variables                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| NVIDIA Nemotron (free endpoints on build.nvidia.com) | `NVIDIA_API_KEY`; `NVIDIA_MODEL` defaults to `nvidia/nemotron-3.5-lightning-30b-a3b` |
| Gemini                                               | `GEMINI_API_KEY`; `GEMINI_MODEL` defaults to `gemini-2.0-flash`                      |
| Any OpenAI-compatible endpoint                       | `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`                                              |

The Nemotron models think before they answer, and the thinking can take the whole reply. Yes asks them for the answer without it (`chat_template_kwargs.enable_thinking` is off, and the reply is capped at 2048 tokens); a model that still answers with reasoning only is reported in the dialog, and `NVIDIA_MODEL` can be pointed at an instruction model such as `nvidia/nemotron-3.5-bolt-e4b`. Model IDs change: copy the current one from the model's page on build.nvidia.com into `NVIDIA_MODEL`. Set `AI_PROVIDER` to `nvidia`, `gemini` or `openai` when more than one key is set. On Dokploy add the key under the service's **Environment**; on this computer put it in the `.env` beside `docker-compose.yml`. Never put the key in the repository or in the editor's settings — only the server reads it. A request is sent only when someone chooses AI optimise, and it carries the design's settings, not stitches or pictures.

## Database

The server makes its own database on first start: SQLite, at `file:/data/db/yes.db` (`DATABASE_URL` sets another path; `server/store.mjs` holds the tables). It lives in `/data/db`, which `docker-compose.yml` keeps on the `cms-database` volume across a new image; a plain `docker run` keeps it too, because `/data` is a volume. It uses SQLite's write-ahead log, so a reader never waits for a save.

Both the browser and the desktop app reach the same database through the same server, so they see the same accounts and saved designs. Do not point two separate Yes deployments at one SQLite file; one server holds one database.

Accounts and passwords are stored with a salt and a hash (scrypt); sessions store a hash of their token, never the token. Five wrong passwords lock an account for ten minutes.

## Backups

Back up both halves:

- the database (`/data/db/yes.db`, on the `cms-database` volume);
- the saved files (`/data/media`);
- for a belt-and-braces copy, `/data` also holds the editor's own `designs/<account>/` folders and `settings/<account>.json` files.

The database runs in WAL mode, so a live copy can miss the newest commits. Stop the container first, or use SQLite's own backup command. If you copy files anyway, take `yes.db`, `yes.db-wal` and `yes.db-shm` together.

A database backup without the files leaves records that cannot be downloaded; a file copy without the database leaves files with no owners. Keep them together — both live under `/data`.

## Admin panel and permissions

`/payload/admin` signs in with an administrator's email and password and has three lists:

- **Accounts**: email, name and role. The first account is always an administrator; after that, anyone can create an account from the editor's sign-in screen. Administrators can change a role and delete accounts (with their saved designs); designers can neither, and see only their own designs.
- **Saved designs**: title, owner, size, date, with **Download** and **Delete**. For a designer, the owner is always the signed-in account, never a value from the browser. Administrators see every account's designs.
- **App releases**: upload a build (its platform comes from the file, `.exe` or `.apk`, and its version from its name like `Yes-0.4.0-android.apk` when the field is left empty) with notes; **Publish** or **Unpublish** it. Every build has one name, `Yes-<version>-<platform>`, and uploading a version again replaces it. The CI publishes each release here for you (see [Building from source](Building-from-Source.md#what-the-ci-needs-to-publish-to-the-app)).

The server keeps at least one administrator, and an administrator cannot make themselves a designer.

## API

The same API the editor uses is available for scripts and integrations, under `/payload`:

```bash
# sign in
curl -s https://embroidery.yourwebpage.ca/payload/users/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"..."}'

# list your saved designs (use the token from the response)
curl -s 'https://embroidery.yourwebpage.ca/payload/projects?limit=20' \
  -H "Authorization: JWT $TOKEN"

# upload a project
curl -s https://embroidery.yourwebpage.ca/payload/projects \
  -H "Authorization: JWT $TOKEN" \
  -F 'file=@my-design.yes;type=application/json' \
  -F '_payload={"title":"My design"}'

# download it (the file name comes from the list)
curl -s https://embroidery.yourwebpage.ca/payload/projects/file/<name> \
  -H "Authorization: JWT $TOKEN" -o my-design.yes

# write a design's file in place (what the editor's autosave does; ?autosave=1
# also makes it the design that auto-save goes to from then on)
curl -s -X PUT 'https://embroidery.yourwebpage.ca/payload/projects/<id>/content?autosave=1' \
  -H "Authorization: JWT $TOKEN" -H 'Content-Type: application/json' --data-binary @my-design.yes

# the design marked as auto-saved, or null
curl -s https://embroidery.yourwebpage.ca/payload/projects/autosaved \
  -H "Authorization: JWT $TOKEN"
```

`POST /payload/users/me/password` with `{"currentPassword":"…","password":"…"}` changes the password and signs every device out. The other routes — accounts, roles, the release feed — are listed at the top of `server/cloud.mjs`.

The token stays valid until that device signs out: it is kept as a session in the database, and signing out (`POST /payload/users/logout`) deletes it, so it stops working at once. Send it as `Authorization: JWT <token>`, or `Bearer`, either is read. A request without a token can read nothing: listing and downloading are refused.

## Troubleshooting

| What you see                                      | What to check                                                                                       |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| The editor opens but Yes Cloud says it cannot reach the server | `SERVER_URL`, DNS and the service's domain/HTTPS settings in Dokploy; the address must be reachable |
| The editor shows a database error at start        | `DATABASE_URL` is a SQLite path (`file:…`), not a `postgresql://` address                            |
| “Too many wrong passwords”                        | the account is locked for ten minutes after five wrong ones                                         |
| “The email or password provided is incorrect”     | the account exists in `/payload/admin`; passwords are case-sensitive, and an account brought over by the import needs a new one |
| Upload says the file field is invalid             | the server only accepts `.yes`/JSON uploads; export the design as a `.yes` project first            |
| Saving fails with a write error                   | `MEDIA_DIR` exists and the container's user may write it, and the volume is mounted at `/data`      |
| Accounts are gone after an update                 | the volume is mounted at `/data`, and the database is the one there; if it came from the old app, run `node server/import-old.mjs` |
| The server folder says to sign in                 | sign in on the app's sign-in screen; the browser's server folder uses the same account as the cloud library |

## Related pages

- [Files and data](Reference-Files-and-Data.md): local projects, autosave and what is stored where.
- [Building from source](Building-from-Source.md#publishing-an-update): how a release reaches the app, and the one name every build has.
- [Building from source](Building-from-Source.md): build and run Yes with its server.
- [Menu and command reference](Reference-Menus.md): where **Yes Cloud…** lives.
