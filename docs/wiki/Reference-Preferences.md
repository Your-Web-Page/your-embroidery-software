# Preferences reference

**Edit ▸ Preferences…** (<kbd>Ctrl</kbd>+<kbd>,</kbd>) holds the settings that follow you between designs: the look of the editor, how it edits, the digitizer, files and keyboard. Everything here is stored in this browser or app profile (and in the server's settings on a Yes server), not in the `.yes` file.

On a phone open **☰ Menu ▸ Edit ▸ Preferences…**; the same five tabs appear in a full-screen sheet. This page uses the desktop dialog's names. See [Desktop and phone reference](Reference-Desktop-and-Phone.md) for the rest of the shell map.

The machine, its hoops and needles are in **Edit ▸ Machine settings…**, not in Preferences. The **hoop, fabric and stitch processing** a design uses belong to the design and live in the **Design** tab of the Properties panel. See [Panel reference](Reference-Panels.md).

The dialog has five tabs. It stays open while you change settings, so you can see the effect on the canvas, and <kbd>Esc</kbd> closes it.

## Appearance

| Setting               | What it does                                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Theme ▸ Interface** | **Dark**, **Light** or **System** (follows the device). **View ▸ Theme** and the header theme button do the same                           |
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

## Digitizer

| Setting          | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Settings**     | **Reset digitizer settings** returns every auto-digitizer control (sensitivity, colours, smoothing, stitch settings and the pane layout) to its defaults. The pictures themselves are untouched                                                                                                                                                                                                                                                                                                                              |
| **On-device AI** | The four helpers bundled with Yes and run on this computer, with nothing uploaded: **Object selection**, **Edge detection**, **Line drawing** and **Text recognition**                                                                                                                                                                                                                                                                                                                                                       |

## Files & data

| Setting                        | What it does                                                                                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Autosave**                   | Keeps a recovery copy of every open design tab in app storage as you edit and restores them on launch. On a Yes server it also keeps the design there. It is not a project file: use **Save** for those |
| **Clear the autosaved design** | Deletes the recovery copy after a confirmation. The next launch starts clean                                                                                                      |
| **Reset preferences**          | Puts appearance, hints, snapping and arrow-key steps back to their defaults. Your designs and machine setups are not touched                                                    |

## Keyboard

| Setting                     | What it does                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Shortcut hints**          | The tips line along the bottom, showing the keys and clicks for the active tool. **View ▸ Shortcut hints** toggles it too |
| **All keyboard shortcuts…** | The searchable shortcut list (<kbd>?</kbd>)                                                                               |
| **Command palette…**        | Finds and runs any command by name (<kbd>Ctrl</kbd>+<kbd>K</kbd>)                                                         |

## What is saved where

- **Preferences** live in this browser's local storage, mirrored to the server's settings folder. They follow the device, not the design.
- **Designs** are `.yes` project files. They carry their own hoop, fabric, machine, processing, colours, notes and references.
- **Autosave** is a recovery copy of the open design tabs. It is replaced as you work and stops updating when autosave is turned off; **Clear the autosaved design** deletes it.
- **Downloaded packs and installed fonts** are device data, shared by every design you open there. **Your machines, their hoops and needles** are device data too, mirrored to the server's settings, so another computer that unlocks the same server sees them.
- **Network use:** unlocking checks the server; with a server, preferences and the autosave copy sync to its settings folder. Nothing else leaves this device. See [Files and data](Reference-Files-and-Data.md) for the folders and formats.
