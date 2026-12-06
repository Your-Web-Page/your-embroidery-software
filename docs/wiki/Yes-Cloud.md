# Yes Cloud

Yes Cloud is the server side of Yes: it is where the app gets its accounts, and the editor does not open until one is signed in. It is a [Payload CMS](https://payloadcms.com) application that runs beside the editor in the same image:

- **Accounts and sign-in.** You create an account or sign in with an email and password before the editor opens, and before saving or opening a design on the server.
- **Saved designs.** A design is uploaded as a `.yes` file. Payload keeps the file in its own media folder on the server's data volume, and the database records who owns it and when it changed.
- **One library on every device.** Save on your laptop, sign in on your PC, and open the same design there.
- **A real admin panel.** `/admin` is Payload's own interface for accounts, saved-design records and uploaded files. It uses the same database and sign-in as the editor.

The sign-in check is required even for local files and exports. In a browser served by Yes, the server folder (`/api/files`, `/api/settings`) and the optional server AI use the same sign-in; each account gets its own server folder, settings and autosave recovery copy. The desktop app uses the same sign-in screen and defaults to this server, while its own file dialogs save on the computer.

## What runs where

The image starts two processes:

| Process                           | Port                | Public paths                                         |
| --------------------------------- | ------------------- | ---------------------------------------------------- |
| Editor server (`server/main.mjs`) | 80                  | the editor, `/api/*`, `/admin`, `/payload`, `/_next` |
| Payload CMS (`cms/`)              | 3001, loopback only | reached through the editor server's proxy            |

The editor server is the only process exposed. It proxies `/admin`, `/payload` and `/_next` to Payload, so the browser sees one origin and there is no cross-origin request in normal use. `/api` stays Yes's own editor API (health, files, settings, AI); its files, settings and AI routes check the same Payload sign-in. `/payload` is Payload's REST API.

## Deploy

You need:

- this repository's image (`Dockerfile`), run by Docker Compose on one computer or by Dokploy (or another Docker host) online;
- an address people can reach: `http://localhost:8080` on this computer, or a public HTTPS address such as `https://embroidery.yourwebpage.ca`;
- a mounted data volume for the database and the saved files;
- a database: Postgres (recommended for a server) or SQLite on the data volume.

### docker compose

Create a `.env` beside `docker-compose.yml`:

```dotenv
# Replace this example; the image rejects it as a known placeholder.
PAYLOAD_SECRET=replace-with-a-long-random-string-32-chars
# On this computer leave the default; on Dokploy use the public https address.
SERVER_URL=http://localhost:8080

# SQLite on the data volume is the default; nothing else is needed here.
# With Postgres, add a database service and use its address instead:
# DATABASE_URL=postgresql://fityour-password@postgres:5432/yes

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

1. Create a **Docker Image** service with the image the Deploy workflow publishes, `ghcr.io/Your-Web-Page/your-embroidery-software:latest` (use your fork's owner if you forked), container port **80**, and a volume mounted at `/data`.
2. Add the environment variables from the `.env` example above. Set `SERVER_URL` to the exact public address, with `https://` and no trailing slash — Payload uses it for sign-in cookies and the links in its admin panel. It is read when the container starts, so the same image works on another address.
3. In **Domains**, add your domain, point it at port 80 and turn on HTTPS (Let's Encrypt). Dokploy's proxy forwards `X-Forwarded-Proto` and `Host`; the editor server passes them on to Payload, so sign-in cookies, redirects and admin links use the public HTTPS origin.
4. If you use a health check, use `/api/health`.

A design with reference pictures can be large. The image already accepts 256 MB per upload, and the editor streams the upload to Payload, so there is no proxy body-size setting to raise in Dokploy.

`PAYLOAD_SECRET` signs login tokens. Use a long random value of at least 32 characters (`openssl rand -base64 32`); changing it signs everyone out. The image refuses to start with a missing, short or example value.

### First account

> **Claim the first account promptly.** The first account created on a new server becomes its administrator. Create it immediately after the first deployment, or keep the site behind your proxy's access control until you have.

The editor opens on a sign-in screen; the design tools are not reachable until an account is signed in.

1. Open `https://embroidery.yourwebpage.ca`. The sign-in screen appears before the editor.
2. Choose **Create an account** and enter an email and a password of at least 8 characters. On a new server this first account automatically becomes the administrator (`admin` role).
3. After that, anyone who opens the address can create their own account from the same screen. Designers see only their own saved designs; an administrator can change roles or remove accounts in `/admin ▸ Users`.
4. Sign in on every device that should open the same saved designs.

Because sign-up is open, anyone who reaches a public server can create an account and use the editor; administrators can remove accounts they do not want. If AI is enabled, every signed-in account can use AI optimise, which spends the server's provider key. Email delivery is not configured, so use an administrator's **Users** screen to set a new password rather than the forgot-password link.

### Desktop app

The desktop build has no server of its own, so it defaults to `https://embroidery.yourwebpage.ca`. On the sign-in screen, open **Server**, change the address if yours is different, then create an account or sign in. The token stays on that computer. The same account works in the browser and on every desktop install.

A desktop build can be pointed at another address at build time with `VITE_YES_CLOUD_URL`; the **Server** field on the sign-in screen overrides it per device.

## Saving and opening designs

**Save to cloud** uploads the design on screen as a `.yes` project with the name in the field. **Saved designs** lists what the signed-in account may see, newest first:

- **Open** downloads the file and opens it in a new tab. Local edits in other tabs are untouched.
- **Delete** removes the saved record and its file after a confirmation.
- **Refresh** reads the list again.

A saved design is the same `.yes` file as **File ▸ Save** writes, so it keeps objects, threads, stitch settings, notes, references and machine settings. Opening it from the cloud is the same as opening it from disk.

The database stores the title, owner, design name, app version, file name, size and timestamps. The design itself is the uploaded file; it is not copied into a database column.

## Where saved designs are kept

Payload writes every saved project into its own media folder, `MEDIA_DIR` (`/data/media` in the image). It is part of the data volume: rebuilding or updating the container leaves the files as they are, and they are backed up with the database. Payload's `/payload/projects/file/…` route checks the signed-in account before it serves a file, so nothing is publicly reachable by URL.

The upload goes from the editor server to Payload, which moves the file into the folder itself, so there is no storage service, key or bucket to configure. Keep `MEDIA_DIR` on the volume: a folder inside the container is lost when the container is replaced.

Moving designs from an earlier server that used object storage: the file is written again the next time a design is saved to the cloud, so open it and use **Save to cloud** to bring it into the folder.

## AI (optional)

**Optimise ▸ AI optimise** can ask a language model for stitch-setting suggestions. Three providers are supported, and the key stays in the server's environment — the page never receives it:

| Provider                                             | Variables                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| NVIDIA Nemotron (free endpoints on build.nvidia.com) | `NVIDIA_API_KEY`; `NVIDIA_MODEL` defaults to `nvidia/nemotron-3.5-lightning-30b-a3b` |
| Gemini                                               | `GEMINI_API_KEY`; `GEMINI_MODEL` defaults to `gemini-2.0-flash`                      |
| Any OpenAI-compatible endpoint                       | `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`                                              |

The Nemotron models think before they answer, and the thinking can take the whole reply. Yes asks them for the answer without it (`chat_template_kwargs.enable_thinking` is off, and the reply is capped at 2048 tokens); a model that still answers with reasoning only is reported in the dialog, and `NVIDIA_MODEL` can be pointed at an instruction model such as `nvidia/nemotron-3.5-bolt-e4b`. Model IDs change: copy the current one from the model's page on build.nvidia.com (for example `nvidia/nemotron-3.5-lightning-30b-a3b` or `nvidia/nemotron-3-ultra-550b-a55b`) into `NVIDIA_MODEL`. Set `AI_PROVIDER` to `nvidia`, `gemini` or `openai` when more than one key is set. On Dokploy add the key under the service's **Environment**; on this computer put it in the `.env` beside `docker-compose.yml`. Never put the key in the repository or in the editor's settings — only the server reads it. A request is sent only when someone chooses AI optimise, and it carries the design's settings, not stitches or pictures.

## Database

Payload creates its schema on first start from the migrations in `cms/src/migrations`. The right migration set is selected from `DATABASE_URL`:

- **Postgres** (recommended): `postgresql://user:password@host:5432/database`. The database must exist and the user must be allowed to create tables. `sslmode=require` works in the connection string when your provider needs it.
- **SQLite** (the default): `file:/data/db/payload.db`, the image's own setting. It lives in `/data/db`, which `docker-compose.yml` mounts on the `cms-database` volume and keeps across a new image; a plain `docker run` keeps it too, because `/data` is a volume. SQLite is fine for a small studio; Postgres is better for several editors, backups and managed hosting.

Both the browser and the desktop app reach the same database through the same server, so they see the same accounts and saved designs. Do not point two separate Yes deployments at one SQLite file; use Postgres if more than one server process needs the data.

`PAYLOAD_DB_PUSH=false` turns off development schema push. Production always uses the migration files, so a fresh Postgres database gets its tables on first start without a manual step. If you change collections later, generate new migrations in `cms/` and ship them in the image; see [Building from source](Building-from-Source.md#yes-cloud).

## Backups

Back up both halves:

- the database (`/data/db/payload.db`, on the `cms-database` volume, or your Postgres database);
- the saved files (`/data/media`);
- for a belt-and-braces copy, `/data` also holds the editor's own `designs/<account>/` folders and `settings/<account>.json` files.

SQLite runs in WAL mode, so a live `payload.db` copy can miss the newest commits. Stop the container first, or use SQLite's own backup command. If you copy files anyway, take `payload.db`, `payload.db-wal` and `payload.db-shm` together.

A database backup without the files leaves records that cannot be downloaded; a file copy without the database leaves files with no owners. Keep them together — both live under `/data`.

## Admin panel and permissions

`/admin` is Payload's admin panel. The **Yes** group has two collections:

- **Users**: email, optional name and role. The first account is always an administrator; after that, anyone can create an account from the editor's sign-in screen. Administrators can create, edit and delete accounts and see every saved design; designers can edit their own account and see only their own designs.
- **Saved designs**: title, owner, design name, app version, notes, the uploaded file, size and dates. For a designer, the owner is always the signed-in account, never a value from the browser; an administrator can reassign it. Administrators see all records; designers see their own.

Deleting a user does not automatically delete their saved designs. The database clears the owner, leaving those records visible to administrators; reassign **Owner** in **Saved designs** or delete the records if you need to remove the files too.

## API

The same REST API the editor uses is available for scripts and integrations. It is Payload's REST API under `/payload`:

```bash
# sign in
curl -s https://embroidery.yourwebpage.ca/payload/users/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"..."}'

# list your saved designs (use the token from the response)
curl -s 'https://embroidery.yourwebpage.ca/payload/projects?limit=20&sort=-updatedAt' \
  -H "Authorization: JWT $TOKEN"

# upload a project
curl -s https://embroidery.yourwebpage.ca/payload/projects \
  -H "Authorization: JWT $TOKEN" \
  -F 'file=@my-design.yes;type=application/json' \
  -F '_payload={"title":"My design"}'

# download it
curl -s https://embroidery.yourwebpage.ca/payload/projects/file/my-design.yes \
  -H "Authorization: JWT $TOKEN" -o my-design.yes
```

The token is a JWT with a 30-day lifetime. Send it as `Authorization: JWT <token>`, not `Bearer`. A request without a token can read nothing: listing and downloading are refused.

## CORS and other origins

The editor served from `SERVER_URL` and the desktop shell origins are allowed already. If you serve the editor from another address, add it to `CLOUD_ORIGINS` (comma-separated absolute origins, no paths):

```dotenv
CLOUD_ORIGINS=https://editor.example.com
```

Requests from an origin that is not listed are refused by the browser, even with a valid token.

## Troubleshooting

| What you see                                                   | What to check                                                                                                                                    |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| The editor opens but Yes Cloud says it cannot reach the server | `SERVER_URL`, DNS and the service's domain/HTTPS settings in Dokploy; the address must be reachable                                              |
| `/admin` returns 502                                           | Payload has not finished starting; check `docker compose logs` for the CMS process                                                               |
| The image exits with “needs PAYLOAD_SECRET”                    | set a long random `PAYLOAD_SECRET`                                                                                                               |
| “The email or password provided is incorrect”                  | the account exists in `/admin ▸ Users`; passwords are case-sensitive                                                                             |
| Upload says the file field is invalid                          | the server only accepts `.yes`/JSON uploads; export the design as a `.yes` project first                                                         |
| Saving fails with a write error                                | `MEDIA_DIR` exists and the container's user may write it, and the volume is mounted at `/data`                                                   |
| A new Postgres database answers with “relation does not exist” | the migrations did not run; check the CMS logs for the first migration and that `DATABASE_URL` is the Postgres URL, not the editor's data folder |
| The server folder says to sign in                              | sign in on the app's sign-in screen; the browser's server folder uses the same account as the cloud library                                      |

## Related pages

- [Files and data](Reference-Files-and-Data.md): local projects, autosave and what is stored where.
- [Building from source](Building-from-Source.md): build the CMS and run it beside the editor.
- [Menu and command reference](Reference-Menus.md): where **Yes Cloud…** lives.
