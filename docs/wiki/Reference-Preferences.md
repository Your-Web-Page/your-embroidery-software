# Preferences reference

**Edit ▸ Preferences…** (<kbd>Ctrl</kbd>+<kbd>,</kbd>) holds the settings that follow you between designs: the look of the editor, how it edits, the formats it exports and the thread charts it matches against. Everything here is stored for the signed-in account in this browser or app profile (and in that account's settings on a Yes server), not in the `.yes` file.

On a phone open **☰ Menu ▸ Edit ▸ Preferences…**; the same eight tabs appear in a full-screen sheet. This page uses the desktop dialog's names. See [Desktop and phone reference](Reference-Desktop-and-Phone.md) for the rest of the shell map.

Unlike preferences, **hoop, fabric, machine and stitch processing** belong to the design and live in the **Design** tab of the Properties panel. See [Panel reference](Reference-Panels.md).

The dialog has eight tabs. It stays open while you change settings, so you can see the effect on the canvas, and <kbd>Esc</kbd> closes it.

## Appearance

| Setting               | What it does                                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Theme ▸ Interface** | **Light** or **Dark**. **View ▸ Theme** does the same                                                                                     |
| **Highlight colour**  | The colour of selections, active tools, buttons and handles. Choose a preset swatch, the default Yes colour, or **Custom** for any colour |

## Editing

| Setting                       | What it does                                                                                                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Snapping ▸ Smart guides**   | Snaps to other objects' edges and centres and to the hoop while moving and scaling. Hold <kbd>Ctrl</kbd> while dragging to ignore it for that drag                                                 |
| **Snapping ▸ Snap to points** | The Pen and Node tools snap new and moved points to existing points. Hold <kbd>Ctrl</kbd> to place a point exactly                                                                                 |
| **Screen ▸ Actual size**      | Shows the current calibration, or **Not calibrated (96 dpi)**. **Calibrate…** opens the ruler dialog: match 100% to real millimetres once and **View ▸ Actual size** becomes true to the sewn size |
| **Arrow keys ▸ Objects**      | How far the arrow keys move selected objects, and the larger **Shift** step. Default 0.5 mm and 5 mm                                                                                               |
| **Arrow keys ▸ Points**       | The same for selected curve points in the Node tool. Default 0.1 mm and 1 mm                                                                                                                       |
| **Drawing tools**             | **Reset every tool's settings** restores the default widths, stitch types and options of every drawing tool                                                                                        |

## Export

| Setting             | What it does                                                                                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Format**          | The format the Export dialog starts on. Any of the [supported formats](Export-and-Print.md)                                                                                                            |
| **PES version**     | **v1 · Brother colours** maps threads to Brother's table and opens on every Brother and Baby Lock machine. **v6 · exact threads** stores exact brands, codes and names for newer machines and software |
| **Default machine** | The machine new designs start with. Each design keeps its own in **Design ▸ Machine**; picking a machine in the Export dialog updates the current design                                               |
| **Hoop**            | The frame new designs start in, from that machine's frames. **Default (100 × 100 mm)** if none is chosen                                                                                               |

The Export dialog remembers the last format and settings you used there as well; this page sets the starting point.

## Threads

| Setting                    | What it does                                                                                                                                                                                                                                              |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Matching ▸ Fit threads** | The default strategy when fitting design colours to a chart or to My threads. The presets trade colour accuracy against fewer colour changes; the hint under the heading explains the current one. **Custom** uses the matching options in Thread colours |
| **My threads ▸ Spools**    | How many spools are in your inventory. **Thread colours…** opens the dialog where you add, edit, import and export them                                                                                                                                   |

Matching settings also appear at the bottom of the Thread colours dialog, so you can change the strategy for one fit without coming back here.

## Digitizer

| Setting          | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Settings**     | **Reset digitizer settings** returns every auto-digitizer control (sensitivity, colours, smoothing, stitch settings and the pane layout) to its defaults. The pictures themselves are untouched                                                                                                                                                                                                                                                                                                                              |
| **On-device AI** | The four helpers bundled with Yes and run on this computer, with nothing uploaded: **Object selection**, **Edge detection**, **Line drawing** and **Text recognition**                                                                                                                                                                                                                                                                                                                                                       |
| **AI optimise**  | Shows whether an optional language-model provider is configured. It runs only when you ask, and it is sent the design's stitch settings — not the stitches or any picture. The keys live in the server's environment (`NVIDIA_API_KEY`, `NVIDIA_MODEL` for NVIDIA Nemotron; `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` for an OpenAI-compatible endpoint; or `GEMINI_API_KEY`, `GEMINI_MODEL`; `AI_PROVIDER` chooses when more than one is set) and are never typed into a dialog. **AI optimise…** opens the suggestion dialog |

## Downloads

The optional packs Yes may not redistribute. Each card shows its licence and size; read the licence, then **Accept & download**. A pack installs on this device only, can be removed again, and shows an update when its author publishes one. Existing designs keep their stitches if you remove a font pack, but lettering in that font can't be edited until you download it again.

- **Fonts**: the embroidery fonts whose licences allow personal use but not redistribution.
- **Thread charts**: the manufacturer charts that can't be bundled.

Below the packs, **Included with Yes** lists the bundled embroidery fonts, the three outline fonts, the thread charts and the on-device AI tools, each with its licence. **Help ▸ Licences…** shows the same for the app's code.

## Files & data

| Setting                        | What it does                                                                                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Autosave**                   | Keeps a recovery copy of every open design tab in app storage for the signed-in account as you edit and restores them on launch. It is not a project file: use **Save** for those |
| **Clear the autosaved design** | Deletes the recovery copy after a confirmation. The next launch starts clean                                                                                                      |
| **Reset preferences**          | Puts appearance, hints, snapping and arrow-key steps back to their defaults. Your designs, threads and My threads are not touched                                                 |

## Keyboard

| Setting                     | What it does                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Shortcut hints**          | The tips line along the bottom, showing the keys and clicks for the active tool. **View ▸ Shortcut hints** toggles it too |
| **All keyboard shortcuts…** | The searchable shortcut list (<kbd>?</kbd>)                                                                               |
| **Command palette…**        | Finds and runs any command by name (<kbd>Ctrl</kbd>+<kbd>K</kbd>)                                                         |

## What is saved where

- **Preferences** live in this browser's local storage for the signed-in account, mirrored to that account's settings folder on the server. They follow the account on this device, not the design.
- **Designs** are `.yes` project files. They carry their own hoop, fabric, machine, processing, threads, notes and references.
- **Autosave** is a recovery copy of the open design tabs, in app storage for the signed-in account. It is replaced as you work and stops updating when autosave is turned off; **Clear the autosaved design** deletes it.
- **My threads, downloaded packs, installed charts and the hoop list** are device data too, shared by every design you open there.
- **Network use:** signing in checks the server; with a server, preferences and the autosave copy sync to the signed-in account's folder. AI optimise and optional pack downloads use the network too. Nothing else leaves this device. See [Files and data](Reference-Files-and-Data.md) for the folders and formats.
