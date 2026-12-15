# Workspace tour

The desktop workspace has five main parts: the menu bar and title bar at the top, the tool rail on the left, the canvas in the middle, the side panels, and the bottom bars.

![The desktop workspace](images/editor.jpg)

## Menu bar and title bar

The menu bar holds the brand, the menus and the quick buttons for Save, Undo, Redo and the command palette. The menus are **File**, **Edit**, **Object**, **Create**, **Path**, **Stitch**, **View**, **Tools** and **Help**. On a narrow window the extra menus fold under **More**.

The title bar below it holds the design name and save state, the fabric preset and hoop selectors, the machine button, **Optimise** and **Export**. The start screen button is on the left of the title bar.

Every menu command can also be found by name. Press `Ctrl+K` and type a few letters.

![The command palette](images/command-palette.jpg)

## Tool rail

The tool rail runs down the left side of the canvas. Hover a tool to see its name, hint and key. From top to bottom it holds **Select**, **Pan**, **Ruler**, **Edit nodes**, **Pen**, **Curvature**, **Freehand**, **Satin column**, **Stitch direction**, **Shape**, **Ellipse**, **Lettering**, **Gradient** and **Shape builder**.

The context bar under the title bar shows the settings for the tool in hand, or for the selected object. Its fields change with the tool and the selection. See [Tools and editing](Tools-and-editing.md).

## Canvas

The canvas shows the hoop and your design with rulers in millimetres. Scroll or pinch to zoom at the pointer, hold `Space` and drag (or use the middle mouse button) to pan, and press `0` to fit the hoop or `Shift+0` to fit the design.

The buttons at the top right of the canvas switch between **Vector**, **Stitch** and **Realistic** views and the **Finished piece** preview.

## Side panels

On the left are the **Layers** and **Issues** tabs.

- **Layers** lists every object in stitch order: the bottom of the list sews first, and the top sews last and lies on top. Use **Find layers** and the stitch type filter to narrow the list. Click an object to select it; use the eye and actions buttons to hide, lock, group or delete it. Drag rows to reorder them. The buttons beside the filter fold every group, switch on **Sewing details** (a second line with stitch count, lock stitches, what follows the object and a stop), and open the organise menu to group loose objects by colour or stitch type. Reference pictures live under **References** at the bottom of the panel.
- **Issues** checks the design for sewing problems and marks them on the canvas while the tab is open. The badge shows the number of issues. See [Troubleshooting](FAQ.md).

On the right, the **Properties** panel has two tabs and a search box:

- **Properties ▸ Selection** shows settings for the selected objects: transform values, needle, stitch options, hidden stitching and commands.
- **Properties ▸ Design** shows the whole design: hoop, fabric and pull compensation, hidden stitching, stitch processing, machine, stitch-out settings, DST file settings, time estimates and fabric look.

Use **View ▸ Panels** to show or hide the **Layers** and **Properties** panels (`Ctrl+\`), open **Issues** or **Design settings**, move **Layers on the left** or **Layers above properties**, or **Reset panel layout**. Drag the edge of a panel to resize it; drag it far enough and the panel hides. The layout is remembered.

## Bottom bars

The bottom bar shows the total stitches, design size and estimated sewing time. It also has the **Animate** button for the stitch-out player, **Video** for recording the stitch-out, and the zoom controls. Click the zoom percentage to fit the hoop or open the zoom menu with **Actual size (100%)**, the zoom steps and **Calibrate the screen…**.

Below it, the shortcut hints bar shows the keys and clicks for the active tool. Hold `Shift`, `Ctrl` or `Alt` to see what that modifier changes. Turn the hints bar on or off in **View ▸ Shortcut hints** or in **Preferences ▸ Keyboard**.

## Preferences

Open **Preferences** from **Edit ▸ Preferences** (`Ctrl+,`), or from the gear button on the start screen. The tabs are **Editing**, **Digitizer**, **Files & data** and **Keyboard**. The theme buttons sit at the top of the dialog.

![The Preferences dialog](images/preferences.jpg)

**Editing** holds snapping, screen calibration, arrow-key steps and drawing tool defaults. Click **Calibrate…** in the **Screen** section, or use **View ▸ Calibrate the screen…** (the label reads **Not calibrated — calibrate the screen…** until you calibrate): hold a ruler against the screen, stretch the on-screen ruler or type the measured length, then click **Save** so **Actual size (100%)** matches real millimetres. **Reset every tool's settings** restores the default widths, stitch types and drawing options.

![Calibrate the screen dialog](images/screen.jpg)

**Digitizer** resets the auto-digitize settings and lists the on-device AI helpers — **Object selection**, **Edge detection**, **Line drawing** and **Text recognition**. They run on your computer and never upload a picture.

![Preferences on the Digitizer tab](images/preferences-digitizer.jpg)

**Files & data** turns **Autosave** on or off, clears the recovery copy of the design, and resets the preferences without touching designs or machine setups.

![Preferences on the Files & data tab](images/preferences-files.jpg)

**Keyboard** switches the **Shortcut hints** bar on or off, and opens the keyboard shortcut list or the command palette.

![Preferences on the Keyboard tab](images/preferences-keyboard.jpg)

## Theme

Use the theme button in the menu bar or **View ▸ Theme** to choose **Dark**, **Light** or **System**. The button cycles Dark, Light, System and back to Dark.

![The workspace in the light theme](images/light.jpg)
