# A tour of the editor

![The editor](images/editor-light.webp)

On a phone or a small tablet the same editor gets a touch shell; see [the mobile editor](Mobile-Editor.md) and the side-by-side [desktop and phone reference](Reference-Desktop-and-Phone.md).

From top to bottom, the window has:

1. **Menu bar**: File, Edit, Object, Create, Path, Stitch, Threads, View, Tools and Help. On the right are save, undo and redo buttons and a magnifier that opens the command palette.
2. **Title bar**: the design's name and whether it's saved, the **Fabric** and **Hoop** pickers, the machine chip that opens **Machine, hoop & needles**, **Optimise** and **Export**.
3. **Context bar**: options for the current tool or selection. Examples are the stitch type, the satin width or the font of a lettering object.
4. **Tool rail** (left edge): the drawing and editing tools. At the bottom are Import, Auto-digitize and Machine, hoop & needles (the machine, its hoop and the thread in each needle).
5. **Layers / Issues** (left panel): every object in the design, in sew order.
6. **Canvas**: the hoop and your design, with rulers. The buttons in its top-right corner switch the view.
7. **Selection / Design** (right panel): the settings for what you've selected, or for the whole design.
8. **Bottom bar**: the threads in sew order, the stitch count, size and sewing time, **Animate** and **Video**. **Animate** slides the stitch-out player up out of the bar: a timeline of the colour blocks with the objects in them, their trims and thread changes. The canvas makes room for it: when the hoop no longer fits, the view zooms out to keep all of it in sight, and zooms back when the player closes.
9. **Hints line**: what the mouse and keys do right now. Hold <kbd>Shift</kbd>, <kbd>Ctrl</kbd> or <kbd>Alt</kbd> and it shows only what that key changes.

## The three views

| Key          | View          | Good for                                                   |
| ------------ | ------------- | ---------------------------------------------------------- |
| <kbd>1</kbd> | **Vector**    | Drawing and editing shapes: clean, flat colours            |
| <kbd>2</kbd> | **Stitch**    | Checking stitch direction, density and underlay            |
| <kbd>3</kbd> | **Realistic** | Seeing how it will look sewn, with thread sheen and fabric |

<kbd>4</kbd> (the scissors in the same switcher, or **View ▸ Finished piece**) shows the stitch or realistic view as the finished piece: without the jump threads you snip by hand (the ones your machine doesn't cut, see [What your machine cuts](Production-Tools.md#what-your-machine-cuts)) and without the basting you pull out after sewing.

![Vector, stitch and realistic views](images/views.webp)

Zoom with the mouse wheel (it zooms at the cursor) or <kbd>+</kbd> / <kbd>−</kbd> (around the middle of the canvas). Pan with <kbd>Space</kbd>+drag or the middle mouse button. <kbd>0</kbd> fits the hoop and <kbd>Shift</kbd>+<kbd>0</kbd> fits the design. On a phone or tablet one finger uses the tool you picked, and two fingers pinch to zoom and drag to pan; there a side panel opens over the canvas as a sheet (tap the dimmed canvas or the × to close it), a list that continues below the visible rows fades at its bottom edge, and a dialog fills the screen.

The zoom button in the bottom bar shows the zoom as a share of the size the design will be sewn: **100%** is actual size. Click it for the same commands as the **View** menu: zoom in or out, fit the hoop or the design, **Actual size (100%)** and the steps **50%**, **200%**, **400%** and **600%**, and **Calibrate the screen…**. Browsers assume 96 dots per inch, which few screens are, so until you calibrate, 100% is only roughly the sewn size; the zoom menu says so. **View ▸ Calibrate the screen…** shows a ruler: hold a real ruler (or a bank card) against the screen and stretch the one on screen until they match. The calibration is kept for this computer, and it still holds when you zoom the interface. It comes from the [NOVAstitch Designer](https://github.com/effepol/NOVAstitch-designer) fork.

![A close-up of the realistic view](images/realistic-closeup.webp)

The **View** menu has more: jump stitches, every object's start and end points, underlay, a grid, smart guides, and a **Density map** (<kbd>Shift</kbd>+<kbd>D</kbd>) that shows where stitches pile up too thickly.

![The density map](images/density.webp)

## Layers and Issues

**Layers** lists your objects. The top row is sewn **last**, so it sits on top. Drag rows to change the sew order, click the eye to hide an object, and tick boxes to select several. The **References** list underneath holds pictures you've placed to trace over. They're never stitched.

A **group** (<kbd>Ctrl</kbd>+<kbd>G</kbd>) shows as one header row with its name, how many objects it holds and their thread colours; its members are listed indented under it. Click the arrow (or press <kbd>←</kbd> / <kbd>→</kbd> on a focused header) to fold or unfold it, and the button at the top of the panel folds or unfolds every group at once. Clicking the header selects the whole group, its eye and lock buttons act on all members, and a double-click renames it. Grouping gathers the objects at the place of the topmost one in the sew order. Drag a header to move the whole group; drag an object onto a group's member to put it in the group, or out of the group's rows to take it out. The colour layers of a gradient or tartan show as a group too, and always stay together.

Groups nest. Select a group and another object (or another group) and press <kbd>Ctrl</kbd>+<kbd>G</kbd>: the group goes inside the new one, and the panel shows it one level further in. A click on the canvas selects the outermost group; <kbd>Ctrl</kbd>-click picks a single object inside. Ungroup (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>G</kbd>) opens one level at a time. Drag a group header onto a row inside another group to put it there.

To find your way in a big design, type in the search box at the top of the Layers tab: it finds objects by name or thread, and groups by name (the groups open around what matches). The list next to it shows one stitch type only (fills, satins, lines or lettering). <kbd>Shift</kbd>-click selects every row between the one you clicked last and this one; <kbd>Ctrl</kbd>-click adds or removes one. <kbd>Alt</kbd>-click an eye to show only that row, and again to show everything. Right-click a row for its commands: group, ungroup, **Move to group** (or out of every group), select the same colour or stitch type, show only this, lock and delete. The **Organise** button groups the loose objects by thread or by stitch type without changing the stitch order, ungroups everything, folds or unfolds every group, and shows or unlocks everything.

The **Sewing details** button at the top of the panel gives every object a second line with what a digitizer checks before sewing: how many stitches it sews, its lock stitches at the start and at the end, what follows it (red scissors for a trim, a blue hop for a jump without a trim, a green link for a connection sewn through, or a colour change), and a stop after it. An object that objects sewn on top cover completely says **Hidden under others** instead of a count: hidden stitching (**Design ▸ Hidden stitching**) leaves all its stitches out, and **Keep its stitches** in **Selection ▸ Hidden stitching** sews it anyway. **No stitches** means the shape sews nothing for another reason, such as being too small; **Issues** says more. The mark of what follows is faint while Yes decides and in full colour when you chose it by hand; click it for the **Trim / Jump / Sew / Automatic** menu. Click a lock or the stop to turn it on or off, one undo step each. A warning sign marks a connection sewn through that nothing sewn later covers; click it to see the issue in **Issues**. The button remembers its setting; off, the list keeps one line per object.

**Issues** checks the design while you work. It flags things like shapes outside the hoop, borders that cross themselves, satins that are too wide or too narrow, lettering too small for the thread, and long stitches that may snag. Click an issue to jump to it. The issues of the objects you select are highlighted, and the first comes into view. Many issues have a fix button, and **Clean up** removes tiny leftover objects.

![The Issues tab](images/issues.webp)

## Selection and Design

The right panel has two tabs, and Yes switches between them for you:

- **Selection** shows what's selected: _Transform_, _Thread_, _Stitch patterns_, _Stitch options_, _Notes_, _Commands_ and _Element info_. Lettering has its own sections: _Text_, _On a path_, _Shape_, _Stitches_, _Batch lettering_ and _Font_.
- **Notes** keeps a note about the selected object — a client's instruction, a thread to match, a size to check. It is saved with the design, shown when you hover the object in Layers, and never stitched or exported.
- **Edit ▸ Rename selected…** names several objects or groups in order (_Badge 1_, _Badge 2_ …) — quick after a repeat or batch lettering, so every file and row is easy to tell apart.
- With **several objects** selected, _Stitch options_ appears once per stitch type (for example _Fill (3)_ and _Satin (1)_). A change there, a slider, a style card or a defaults button, goes to every selected object of that type in one undo step; a line under the heading names the settings that still differ between them. Linked clones, locked objects, gradients and tartans are left out (edit them one at a time). To edit the outlines of several objects together, select them and press <kbd>A</kbd>: the node tool shows all their points. Drag a box from an empty spot to pick the points inside it (they light up as you drag; <kbd>Shift</kbd> adds to the points already picked, <kbd>Alt</kbd> takes them away), or <kbd>Shift</kbd>-click points one by one, then move, align or change them together.
- **Design** covers the whole design: _Hoop_, _Fabric & thread_, _Stitch processing_, _Machine_, _Stitch-out_, _Time estimates_, _Fabric look_ and _Design info_.

Lost a setting? Type into **Search properties** (<kbd>Ctrl</kbd>+<kbd>F</kbd>) at the top of the panel.

## Menus and the command palette

Every command lives in a menu, and most also appear in the right-click menu for whatever is under the pointer.

![The Stitch menu](images/menu-stitch.webp)

If you don't know where something is, press <kbd>Ctrl</kbd>+<kbd>K</kbd> and type what you want, like "satin", "mirror" or "trim". The **command palette** searches every menu command, and the ones you've used recently come first.

**Edit ▸ History…** lists every change since the design opened, newest last, with what each step did (_2 objects changed_, _threads changed_, _renamed_). Click a step to go back to it; the steps after it stay available as **Redo**. It is the long way round of <kbd>Ctrl</kbd>+<kbd>Z</kbd> when you want to see where you were ten steps ago.

**Help ▸ Docs** (<kbd>F1</kbd>) opens this guide inside the app, with a search box that reads every page.

![The command palette](images/command-palette.webp)

## Making it yours

**Edit ▸ Preferences** (<kbd>Ctrl</kbd>+<kbd>,</kbd>) has these sections:

- **Appearance**: light or dark theme, plus a highlight colour (Yes violet, Crimson, Orange, Teal, Green, Blue, Raspberry, Graphite or your own).
- **Editing**: snapping, and how far the arrow keys nudge.
- **Export**: the machine formats Export offers, and the machine and hoop for new designs.
- **Threads**: colour matching and your own threads.
- **Digitizer**: its settings and the on-device AI.
- **Downloads**: optional fonts and thread charts Yes can't include, each with its licence and a one-click **Accept & download**, plus a list of what's included and under which licences.
- **Files & data**: autosave.
- **Keyboard**: shortcut hints.

You can rearrange the panels too: **View ▸ Panels** puts the layers on the left or above the properties, hides the panels (<kbd>Ctrl</kbd>+<kbd>\\</kbd>), or resets the layout.

![Preferences](images/preferences.webp)

![The dark theme](images/editor-dark.webp)
