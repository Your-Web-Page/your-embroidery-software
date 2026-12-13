# Files and data

Yes keeps three kinds of file apart, and mixing them up is the commonest way to lose work:

On a phone, **☰ Menu ▸ File** carries **New design**, **Open…**, **Import artwork or embroidery…**, **Save**, **Save as…**, **Export embroidery…** and **Print / PDF…**; the top bar also has **Save**, **Designs** and **Export**. **Designs** opens the design list, **Files** and **Yes Cloud**; dialogs open as full-screen sheets. See [Desktop and phone reference](Reference-Desktop-and-Phone.md) for the rest of the shell map.

- a **`.yes` project** — every object, shape, stitch setting, thread, note and machine setting. This is the file to keep and back up.
- a **machine file** — stitches and colour changes only. Yes writes DST (the default), PES, PEC, JEF, EXP, VP3, XXX, U01, TBF or SEW; you can open or import every supported machine format. The machine file is what you sew.
- the **autosave recovery copy** — the designs you had open, kept in app storage for the signed-in account in case the browser or app closes before you save. It is not a backup and not a project file.

## Saving

**File ▸ Save** (<kbd>Ctrl</kbd>+<kbd>S</kbd>) writes the `.yes` project; **Save as…** (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>) writes a copy under a new name. Where the file goes depends on how Yes is running:

| Yes running as                                   | Save writes to                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Desktop app** (Windows, macOS, Linux)          | The native save dialog; any folder you choose                                                                                                                                                                                                                                                                                                                                                                                  |
| **Served by Yes's server** (Docker, self-hosted) | The **server folder**, `designs/<account>/` inside the data folder (`/data/designs/<account>/` in the Docker image). The Files dialog lists that account's folder and opens or saves in it; the app has already signed in on its sign-in screen, because the folder belongs to the server account. **File ▸ Yes Cloud…** saves a copy to the account's cloud library as well, which is what carries a design between computers |
| **Without the Yes server** (a plain static host) | Not supported: there is no account server to sign in to, so the editor does not open. Serve the built editor through `server/main.mjs`, as the image does                                                                                                                                                                                                                                                                      |

The Files dialog shows the files in the server folder that match what you asked for, with their dates and sizes, and a name field when saving. **This computer** opens or saves on your own disk instead. When the server is available, **Open** and **Save** go through that folder by default; local picks and browser downloads still work.

A project file is ordinary JSON, so it is readable and diffable; Yes writes numbers to six decimal places to keep it small. It opens in any text editor, but edit it only if you know the schema. Yes checks a design as it loads: unreadable JSON is refused, and damaged objects are dropped with a message saying how many, while the rest of the design opens.

## Opening and importing

**File ▸ Open** (<kbd>Ctrl</kbd>+<kbd>O</kbd>) accepts:

- **`.yes` projects** — reopened exactly as saved, with their hoop, fabric, machine and processing settings, in a tab of their own.
- **Machine files** — the stitches arrive as objects you can edit, recolour and reorder. Their colours come from the file where the format stores them; for a format without colours, use **Threads ▸ Thread list ▸ Apply thread list…** to load a companion list. Yes does not find that list by itself.
- **Ink/Stitch SVGs** — with their Ink/Stitch stitch settings.
- **Pictures** (PNG, JPEG, WebP, GIF, BMP) — the digitizer opens on the picture.

**File ▸ Import artwork or embroidery…** (<kbd>Ctrl</kbd>+<kbd>I</kbd>) brings a file into the design you already have. You can also **drop a file on the canvas**: a design's objects are merged into the current design, and a dropped picture offers two drop zones — **Reference picture** to trace over, or **Auto-digitize** to turn it into stitches. Opening a `.yes` project with **File ▸ Open** gives it a new tab, leaving the design you have open alone. Opening an SVG or machine file merges its objects into the current design, centred in the hoop; if the current design is empty, it opens in a new tab instead. Importing or dropping one always merges into the current design.

A machine file has no objects, only stitches, so Yes rebuilds editable shapes from them. The result is an approximation of the original artwork: check it before you resew it, and use **Path ▸ Convert ▸ Rebuild shapes from stitches…** to choose fills or outlines where the automatic result is poor.

## File formats

|                     | Formats                                                                                                                                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Import or open**  | `.yes`, DST, PES, PEC, JEF, EXP, VP3, XXX, U01, TBF, SEW, Ink/Stitch SVG, HUS, SHV, PCS, PCD, PCQ, PCM, KSM, MAX, SPX, PHB, PHC, JPX, DSB, DSZ, ZXY, TAP, DAT, STX, EMD, EXY, FXY, ZHS, 10O, 100, BRO, GT, INB, MIT, NEW, STC |
| **Design export**   | **DST** (default), PES, PEC, JEF, EXP, VP3, XXX, U01, TBF, SEW                                                                                                                                                                |
| **Project save**    | `.yes`                                                                                                                                                                                                                        |
| **Companion input** | Thread lists (TXT, COL, EDR, INF) and thread palettes (GPL) can be imported; neither is written                                                                                                                               |
| **Other output**    | Print/PDF job sheets and stitch-out video (WebM); neither is a stitch file                                                                                                                                                    |

Machine files store stitches and colours, not objects: a PES cannot hold a fill's angle, a satin's width or an object's name. That is why the `.yes` project is the one to archive, even when the machine file is the one you sew.

A `.yes` project is Yes's own JSON file: only Yes opens it. Other embroidery software cannot read it, so export a machine file to use the design elsewhere.

Each machine format has its own limits: stitch count, colour changes, hoop size, and what it stores about colours. The Export dialog's pre-flight check reports a design that the machine cannot take before you write the file, and its colour sequence tells the operator which thread to load at each change. [Export and print](Export-and-Print.md) covers the formats, machines and hoop-by-hoop export in detail.

## Autosave and recovery

With **Preferences ▸ Files & data ▸ Autosave** on (the default), Yes keeps a recovery copy of every open design tab as you edit, and restores them the next time it starts. The copy is kept for the signed-in account on this device.

- It is replaced as you work, not versioned. It is not a substitute for **Save**.
- **Clear the autosaved design** deletes this device's copy after a confirmation. The next launch starts clean; a saved copy in Yes Cloud (if any) is a saved design, deleted in Saved designs.
- Reopening Yes restores the tabs you had open, with the one you were viewing in front, and marks the ones with unsaved changes as edited. Starting or closing a tab updates the copy.
- If a design is too big for app storage, the reference pictures are left out of the copy first, with a warning; save to a file instead of relying on autosave for large designs.
- Signed in to Yes Cloud, the same design is also kept in the account's library as a saved design and updated as you edit, so another computer opens the latest one when you sign in there: see [Yes Cloud](Yes-Cloud.md#the-design-that-follows-you-between-computers). This device's copy is still what opens first, so a design with unsaved changes is never replaced by an older one from the server.

Undo history is not saved with the design: it begins when the design opens and ends when the tab closes.

## What is stored on the device

| Data                                                    | Where it lives                                                                     | Shared between designs |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------- |
| Preferences, theme, highlight colour                    | Browser/app storage; mirrored to `settings/<account>.json` when the server is used | Yes                    |
| Autosave recovery copy                                  | Browser/app storage; cleared as above                                              | Every open tab         |
| My threads, thread charts, downloaded packs             | Browser/app storage; downloaded files stay on the device                           | Yes                    |
| Your machines and their hoops, with each needle board   | Browser/app storage                                                                | Yes                    |
| Drawing tool defaults, screen calibration               | Browser/app storage                                                                | Yes                    |
| Design, threads, notes, machine, processing, references | Inside the `.yes` file                                                             | No, per design         |

The server's data folder holds `designs/<account>/` and `settings/<account>.json` for the browser editor, plus `db/yes.db`, the accounts and saved-design database, and `media/`, where the designs saved to Yes Cloud and the app's installers are kept. The server-folder designs are the only copy of those files unless you save to **Yes Cloud**: back up that folder like any other work, database and `media/` included.

## Thread lists and palettes

- **Threads ▸ Palette ▸ Import thread palette (.gpl)…** reads a GIMP/Inkscape palette into the design's threads.
- **Threads ▸ Thread list ▸ Apply thread list…** restores real colours from a `.txt`, `.col`, `.edr` or `.inf` file beside a machine file.
- These are imports only. Yes does not write a thread list or palette; the machine formats carry their own colour information, and the `.yes` project keeps the real threads.
- A **My threads** inventory and the thread charts are device data, not design data; the same design fitted on another computer uses that computer's spools. See [Threads and colours](Threads-and-Colours.md).

## Pictures and references

**File ▸ Add reference picture…** places a picture behind the design. References are for tracing only: they are never stitched, never exported, and they travel in the `.yes` file. The Layers panel's **References** tab sets their opacity, size and lock, and removes them.

Pictures used by the digitizer are not stored in the design. The digitizer keeps its own settings, but you choose the picture again when you return to it.

## Yes Cloud

The app opens on its Yes Cloud sign-in screen, and **File ▸ Yes Cloud…** in the title bar shows the account and the designs saved on the server:

- **Save to cloud** uploads the design on screen as a `.yes` file with the name you type. The server keeps the file in its `media/` folder; the account, title, date and file details are kept in its database.
- **Saved designs** lists what your account may see, newest first. **Open** downloads one into a new tab; **Delete** removes it after a confirmation. An administrator sees every account's saved designs; a designer sees only their own.
- The sign-in is a session in the server's database, kept on that device, so you stay signed in until you sign out (your other devices stay signed in). **Change my password** on the sign-in screen sets a new one and signs every device out. The server field remembers a different address per device.
- The app opens on its sign-in screen. Choose **Create an account** to register; on a new server the first account becomes the administrator, and later accounts are designers unless an administrator changes them under `/payload/admin`. Create the first account as soon as the server is public: until it exists, anyone who reaches the address could claim it.

Saved designs are the same `.yes` format as **File ▸ Save**, so they carry objects, threads, settings, notes and references. Opening one from the cloud does not save a local copy until you use **File ▸ Save**.

[Yes Cloud](Yes-Cloud.md) covers the server address, saved files, the database, accounts and deployment.

## Privacy

Yes needs a Yes Cloud server to sign in before the editor opens; after that, designs, threads, notes and pictures stay on the device or in your server's data folder. The network is used for the account check at start, and for what you ask for:

- **Preferences ▸ Downloads** fetches an optional font or thread pack from its author's repository, after you accept its licence.
- **Fonts ▸ Google fonts** downloads a family from Google's font repository when you pick it, and loads previews from Google's font service while you browse.
- **AI optimise** sends the design's stitch settings (not the stitches, and no picture) to the provider configured in the server's environment.
- **File ▸ Yes Cloud…** sends a design to your own server only when you press **Save to cloud**, and downloads one only when you press **Open**. The server stores it in its own data folder; no third party is involved.

An account is required to open the editor, and there is no telemetry. Accounts and the saved-design library live in your server's database (`db/yes.db`), not with anyone else. In the Docker image the data folder is the one mounted at `/data` (`./data` beside `docker-compose.yml`); in the desktop app, designs are ordinary files wherever you save them.
