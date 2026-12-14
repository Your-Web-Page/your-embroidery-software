# Preferences reference

**Edit ▸ Preferences…** (<kbd>Ctrl</kbd>+<kbd>,</kbd>) holds the settings that follow you between designs: the look of the editor, how it edits, the machine you sew on, and the thread charts it matches against. Everything here is stored in this browser or app profile (and in the server's settings on a Yes server), not in the `.yes` file.

On a phone open **☰ Menu ▸ Edit ▸ Preferences…**; the same eight tabs appear in a full-screen sheet. This page uses the desktop dialog's names. See [Desktop and phone reference](Reference-Desktop-and-Phone.md) for the rest of the shell map.

**Preferences ▸ Machine** is where you add machines, hoops and needles. The **hoop, fabric and stitch processing** a design uses belong to the design and live in the **Design** tab of the Properties panel. See [Panel reference](Reference-Panels.md).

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

## Machine

One place for the machine, its hoops and its needles. The change is saved on this device and on a Yes server, so it follows you to another computer.

| Control          | What it does                                                                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sewing on**    | The machine new designs use, with its needle and hoop counts. Choosing another machine here changes it for the current design too                                                     |
| **Add machine**  | Opens a small form: the machine's name and its needle count (1 to 16). **Add machine** creates it with one round 100 × 100 mm hoop, then selects it                                  |
| **Add hoop**     | Adds a hoop to the selected machine: a name, width, height and shape (**Square**, **Rounded** or **Oval**). The name defaults to the size                                                     |
| **Add needle**   | Adds the next needle to the selected machine. **Remove needle** takes the last one away; a machine keeps at least one                                                                  |
| **Needle board…** | Opens the board, one card per needle, to set the thread colour and move parts to a needle                                                                                            |
| **HOOPS**        | The machine's hoops, each with its size and **Remove**. The current hoop is the one the design uses                                                                                   |
| **NEEDLES**      | How many needles the machine has. Add one here, or open the needle board to give each a colour                                                                                       |

A machine of your own starts with one round 100 × 100 mm hoop. **Generic (design hoop)** stands in until you add a machine: it has 1 needle and no hoops, and uses the design's hoop. Adding a hoop to it makes your own copy.

The Export dialog uses the machine and hoop saved in the design; repeat settings start at one copy each time. A new design opens on the machine you used last. Imports are not restricted: **File ▸ Open** and **Import** still read every supported embroidery format.

## Export

| Setting    | What it does                                                                 |
| ---------- | ---------------------------------------------------------------------------- |
| **Format** | **DST**, fixed. This row is a reminder; the Export dialog has no format picker |

The Export dialog writes DST only. Imports still read every supported embroidery format.

## Threads

| Setting                    | What it does                                                                                                                                                                                                                                              |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Matching ▸ Fit threads** | The default strategy when fitting design colours to a chart or to My threads. The presets trade colour accuracy against fewer colour changes; the hint under the heading explains the current one. **Custom** uses the matching options in Thread colours |
| **My threads ▸ Spools**    | How many spools are in your inventory. **Thread colours…** opens the dialog where you add, edit and import them                                                                                                                                           |

Matching settings also appear at the bottom of the Thread colours dialog, so you can change the strategy for one fit without coming back here.

## Digitizer

| Setting          | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Settings**     | **Reset digitizer settings** returns every auto-digitizer control (sensitivity, colours, smoothing, stitch settings and the pane layout) to its defaults. The pictures themselves are untouched                                                                                                                                                                                                                                                                                                                              |
| **On-device AI** | The four helpers bundled with Yes and run on this computer, with nothing uploaded: **Object selection**, **Edge detection**, **Line drawing** and **Text recognition**                                                                                                                                                                                                                                                                                                                                                       |

## Downloads

The optional packs Yes may not redistribute. Each card shows its licence and size; read the licence, then **Accept & download**. A pack installs on this device only, can be removed again, and shows an update when its author publishes one. Existing designs keep their stitches if you remove a font pack, but lettering in that font can't be edited until you download it again.

- **Fonts**: the embroidery fonts whose licences allow personal use but not redistribution.
- **Thread charts**: the manufacturer charts that can't be bundled.

Below the packs, **Included with Yes** lists the bundled embroidery fonts, the thread charts and the on-device AI tools, each with its licence. **Help ▸ Licences…** shows the same for the app's code.

## Files & data

| Setting                        | What it does                                                                                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Autosave**                   | Keeps a recovery copy of every open design tab in app storage as you edit and restores them on launch. On a Yes server it also keeps the design there. It is not a project file: use **Save** for those |
| **Clear the autosaved design** | Deletes the recovery copy after a confirmation. The next launch starts clean                                                                                                      |
| **Reset preferences**          | Puts appearance, hints, snapping and arrow-key steps back to their defaults. Your designs, threads and My threads are not touched                                                 |

## Keyboard

| Setting                     | What it does                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Shortcut hints**          | The tips line along the bottom, showing the keys and clicks for the active tool. **View ▸ Shortcut hints** toggles it too |
| **All keyboard shortcuts…** | The searchable shortcut list (<kbd>?</kbd>)                                                                               |
| **Command palette…**        | Finds and runs any command by name (<kbd>Ctrl</kbd>+<kbd>K</kbd>)                                                         |

## What is saved where

- **Preferences** live in this browser's local storage, mirrored to the server's settings folder. They follow the device, not the design.
- **Designs** are `.yes` project files. They carry their own hoop, fabric, machine, processing, threads, notes and references.
- **Autosave** is a recovery copy of the open design tabs. It is replaced as you work and stops updating when autosave is turned off; **Clear the autosaved design** deletes it.
- **My threads, downloaded packs, installed charts** are device data, shared by every design you open there. **Your machines and their hoops** are device data too, mirrored to the server's settings, so another computer that unlocks the same server sees them.
- **Network use:** unlocking checks the server; with a server, preferences and the autosave copy sync to its settings folder. Optional pack downloads use the network too. Nothing else leaves this device. See [Files and data](Reference-Files-and-Data.md) for the folders and formats.
