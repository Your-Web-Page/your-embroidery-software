# Panel reference

This page is a map of every panel and bar in the editor: what each one holds and where a setting lives. For the guided tour, see [A tour of the editor](Tour-of-the-Editor.md).

For the same controls on a phone, see [Desktop and phone reference](Reference-Desktop-and-Phone.md).

## Title bar

The bar under the menus belongs to the current design:

- **Design name**: click to rename. A dot beside **Edited** means there are changes not in a file yet.
- **Fabric** preset: the fabric of this design. It tunes density, underlay and the starting pull compensation; the recommended backing, topping, needle and smallest text appear under **Design ▸ Fabric & thread**.
- **Hoop** preset: one of the machine's hoops. Add or remove them in **Machine, hoop & needles**.
- **Optimise**: reorders the objects for fewer colour changes and less travel. The arrow beside it opens the steps it may change.
- **Export**: opens the Export dialog (<kbd>Ctrl</kbd>+<kbd>E</kbd>).

On a phone the bar keeps the name, its saved state and **Export**; the fabric and hoop presets are in **Design ▸ Hoop** and **Fabric & thread**, and **Optimise** is in the menu.

Above it, the **menu bar** has File, Edit, Object, Create, Path, Stitch, Threads, View, Tools and Help, then Save, Undo, Redo and the magnifier for the command palette. Below it, **design tabs** hold every open design; the plus button starts a new one.

## Context bar

The context bar changes with what you are doing. It is the fastest way to the settings that matter right now:

- **A drawing tool**: the tool's own options, such as stitch type, satin width, shape, or freehand smoothing.
- **A lettering selection**: the text, font, cap height, alignment, arc and letter spacing, plus **Edit text**.
- **A selection**: quick actions for the selected stitch type, such as the fill angle or the satin width.
- **Nothing selected**: select an object to see its settings, or open the **Design** tab.

## Canvas and view controls

The canvas shows the hoop and the design with rulers. On the desktop, the buttons at its top-right switch the view; on a phone, the **Canvas menu** beside the zoom pill holds the same controls. Either shell also has them in **View**:

- **Vector** (<kbd>1</kbd>): clean shapes, best for drawing.
- **Stitch** (<kbd>2</kbd>): every stitch and needle point.
- **Realistic** (<kbd>3</kbd>): thread sheen and fabric.
- **Finished piece** (<kbd>4</kbd>): a toggle that hides the jump threads you snip by hand and the basting you pull out. It has no visible effect in the vector view, which shows no jumps.

Canvas overlays include selection handles, start and end pins, satin direction guides, gradient handles, issue markers, jump lines and the **Density map**. **View ▸ Show** turns most of them on and off. Pan with <kbd>Space</kbd>+drag or the middle mouse button; zoom with the wheel, pinch, <kbd>+</kbd> or <kbd>−</kbd>.

## Layers panel

The left panel has two tabs and a few buttons. On a phone or tablet it opens over the canvas as a sheet: tap the dimmed canvas or the × to close it, and a list that continues below the visible rows fades at its bottom edge.

- **Layers** lists every object in sewing order, top of the list sewn last. Each row has a visibility eye, a selection tick, the object's name, its thread colour and its position controls. Drag rows to reorder. **Sewing details** adds a second line per object: stitch count, lock stitches, what follows it (trim, jump, sewn connection, colour change or stop), and whether it is hidden under others. Click a mark to change it by hand.
- **Issues** lists everything that could sew poorly, with a fix where Yes can offer one. Click an issue to jump to it; the issues of the selected objects are highlighted. **Clean up** removes tiny leftovers.
- **Find layers** searches names and threads; the menu beside it shows one stitch type. **Organise** groups by thread or stitch type, ungroups, folds or unfolds groups, shows or unlocks everything.

The list ends with **References**, the pictures placed to trace over. They are never stitched. Add one with the button or by choosing **Reference picture** when you drop a picture on the canvas; double-click one on the canvas to change its opacity, size or lock.

Every row's right-click menu has group, ungroup, move to group, select same colour or stitch type, show only this, lock and delete.

## Properties panel

The right panel has **Selection**, **Design** and **AI** tabs, a **Search properties** box (<kbd>Ctrl</kbd>+<kbd>F</kbd>) and a rail of section icons. On a phone the same panel opens from the task bar as **Properties**: its first tab is **Object** (called **Selection** on the desktop), its second is **Design**, and the assistant is **AI** on the task bar rather than a third tab. This section uses the desktop tab names.

### AI tab

The assistant builds and edits the design, checks it, and answers where a tool, command or setting lives on either shell. It reads the current design, every page of the in-app guide and the live menu catalog; suggestions that change the canvas are shown as actions before you apply them. The tab itself is not part of the saved design. On a phone open **AI** on the task bar.

### Selection tab

With one ordinary object selected:

| Section              | What it holds                                                                                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Transform**        | Reference point, position from the hoop centre, width and height, rotation, mirror, skew, and the object's node count                                            |
| **Thread**           | The thread card and the thread picker                                                                                                                            |
| **Stitch patterns**  | Patterns drawn over the object: add needle drops at crossings, leave out points inside shapes, the interval and offset                                           |
| **Stitch options**   | Every setting for that object's stitch type (fills, satins, lines or appliqué); the [stitch settings reference](Reference-Stitch-Settings.md) is the field guide |
| **Hidden stitching** | Whether this object hides what is under it (**Auto**, **Always**, **Never**) and **Keep its stitches**                                                           |
| **Notes**            | A note saved with the design; never stitched or exported                                                                                                         |
| **Commands**         | What happens after the object: Automatic, Trim, Jump or Sew, plus its minimum jump; start and end points; lock stitches and stop                                 |
| **Element info**     | Stitch count, trims, jumps, shortest and longest stitch, and the object's share of the design                                                                    |

A **lettering** selection replaces most of this with **Text**, **Shape**, **Stitches**, **Font** and **Batch lettering**, followed by **Transform**, **Commands** and **Element info**. A **clone** shows its **Clone** section instead of stitch options: what it follows, an own fill angle, **Select original** and **Unlink**.

With **several objects** selected, the panel shows their count and types, **Transform**, one **Stitch options** section per stitch type, **Thread**, **Commands** and **Element info**. A change goes to every selected object of that type in one undo step; the hint names settings that still differ. Linked clones, locked objects and gradient or tartan layers are left out, because they are edited one at a time.

With **nothing selected**, the tab explains where settings live. Click the compass icon or **Design** to change the whole design.

### Design tab

| Section               | What it holds                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hoop**              | Preset (the machine's hoops), width and height, square / rounded / oval corners, **Fit to design**, **Machine, hoop & needles…**, **Fabric inside**                       |
| **Fabric & thread**   | Fabric, pull compensation, preset (Fabric defaults, Yes, NOVAstitch), thread weight, and the recommended backing, topping, needle and smallest text; **Calibrate fabric** |
| **Hidden stitching**  | The switch, the stitch saving, **Show on canvas**, overlap under the top, what hides stitching, what is removed, and the per-object list                                  |
| **Stitch processing** | Basting (none, box or contour), knockdown, **Avoid holes**, **Hide travel**                                                                                               |
| **Machine**           | The machine, its needles and its hoops, a button to **Machine, hoop & needles**, its settings preset and stitch-out values                                                |
| **Stitch-out**        | Tie-in and tie-off, lock shapes and sizes, trim distance, thread cutter, minimum and maximum stitch length                                                                |
| **Time estimates**    | Sewing speed, trim time and colour-change time for the estimate; the result is shown with the totals                                                                      |
| **Fabric look**       | Fabric colour, texture, **Visible weave**, and whether the fabric shows in every view                                                                                     |
| **Design info**       | Size, position, stitch and colour totals, thread use and machine time for the whole design, with a table per object you can copy                                          |

Hoop, fabric, hidden stitching, stitch processing, machine and stitch-out settings are saved with the design, so a `.yes` file reopens with them. **Fabric look** and **Fabric inside** are view settings, remembered on the device instead.

## Bottom bar

From left to right:

- **Thread swatches** in sewing order. Click one to select its objects; double-click it to open **Thread colours**.
- **Focus active colour** dims every other colour.
- **Colour stitches by**: Thread colours, Colour sequence or Monochrome.
- **Thread colours** button.
- **Zoom**: click for the zoom menu and **Calibrate the screen…**.
- **Stitch count**, then the estimated sewing time.
- **Animate**: opens the stitch-out player at the end of the design.
- **Video**: records the stitch-out from the start.
- **Stitch-out player** (when open): timeline, object bars, colour sequence, counters, speed, follow and camera.

## Hints line

The line under everything shows the mouse and keyboard actions for the current tool. Hold <kbd>Shift</kbd>, <kbd>Ctrl</kbd> or <kbd>Alt</kbd> to see only what that key changes. Turn it off under **View ▸ Shortcut hints** or in **Preferences ▸ Keyboard**.

## Dialogs

Dialogs are windows over the canvas; <kbd>Esc</kbd> closes them. The most-used ones:

| Dialog                  | Opens from                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| Export                  | **Export**, File ▸ Export embroidery…, <kbd>Ctrl</kbd>+<kbd>E</kbd>                                |
| DST workshop            | File ▸ DST workshop…                                                                               |
| Thread colours          | Threads ▸ Thread colours…, Thread colours… in Machine, hoop & needles, or double-clicking a swatch |
| Fonts                   | The font name in the lettering context bar                                                         |
| Preferences             | Edit ▸ Preferences…, <kbd>Ctrl</kbd>+<kbd>,</kbd>                                                  |
| Machine, hoop & needles | Threads ▸ Machine, hoop & needles…, the machine chip, or the spool button                          |
| Print / PDF             | File ▸ Print / PDF…, <kbd>Ctrl</kbd>+<kbd>P</kbd>                                                  |
| Docs                    | Help ▸ Docs, <kbd>F1</kbd>                                                                         |
| Keyboard shortcuts      | <kbd>?</kbd> or Help ▸ Keyboard shortcuts                                                          |
| History                 | Edit ▸ History…                                                                                    |
| Files                   | Opens automatically from Save and Open when Yes's server folder is running                         |

The **Create menu** dialogs — **Monogram library**, **Border & frame**, **Quilting designer**, **Photo stitch**, **In-the-hoop project**, **Lettering & logo styles** and **Fabric presets & compensation** — and the **Batch export**, **Customer mockup**, **Appliqué cutting file**, **Specialty stitching** and **Smart edit** dialogs are walked through in [Create menu and finishing tools](Create.md).

### Export dialog

The left column sets up the file, the right shows what it will contain. [Export and print](Export-and-Print.md) explains the machine formats and the checks; this is the field guide.

- **Machine**: the design's machine (the same value as **Design ▸ Machine**). Picking one changes the machine settings, not the hoop or the format. Its **frames** are buttons; picking one makes that frame the design hoop and the check measures against it.
- **Format**: **DST** by default, or PES, PEC, JEF, EXP, VP3, XXX, U01, TBF or SEW. The note under the list says what the chosen format stores about thread colours. Imports are separate and still accept every supported format.
- **File**: the name, saved with the chosen format's extension. Brother machines hide names with spaces or special characters, so the dialog cleans them and says so.
- **Origin — where the needle starts**: **Centre** puts the design's centre on the needle start, the usual choice. **Point** starts from a fixed hoop coordinate, defaulting to the design's top-left corner. The nine-square picker sets both numbers to a corner, the middle of a side or the centre of the design — clicking a square switches Origin to **Point** — and X and Y take a point of your own whenever you like. Arrow keys walk the squares once one has focus.
- **End point — frame out on stops**: **Stay** leaves the hoop in place at a stop; **Move to point** sends it to a hoop coordinate (top centre by default) so you can place appliqué fabric or foam, then brings it back. Its nine-square picker offers the hoop's own corners, sides and centre — clicking a square switches to **Move to point** — and the coordinates stay editable. Arrow keys walk the squares once one has focus.
- **Repeats**: copies **across** and **down** in one file, with a **Step** distance between them. Each colour sews all copies before the next colour. The dialog warns when copies overlap.
- **Statistics**: stitches (and copies), colours and trims, size and estimated time at the machine's speed.
- **Pre-flight check**: fits the frame or machine field, the machine's stitch and colour-change limits, the thread cutter's uncut jumps, and oval-frame reach. Errors turn the button into **Export anyway**.
- **Colour sequence on the machine**: the threads in the order the machine asks for them. DST stores no colours, so the list is the loading order; the machine stops at each change for the next thread.

### Print / PDF dialog

- **Layouts**: **Client overview** (design, colours and a signature line), **Client detailed view** (one page per colour), **Operator overview** (job, time, fabric and stabiliser), **Operator detailed view** (each colour block with thread, stitches, time, trims, stops and your notes), **Full page pattern** (as large as the page allows) and **Information sheet** (your own text).
- **Paper**: A4 or Letter. **Pictures**: Realistic or Stitches. **Thumbnails** sets the colour-preview size in the operator detailed view.
- **Job**: title, client and purchase order number.
- **Operator notes**: one note per colour block.
- **Estimated time**: speed, trim and colour-change times (saved with the design), extra time for hooping and thread breaks, and whether client pages show the time.
- **Branding**: a logo in the header, an optional footer, and the information sheet's text.
- The preview shows every page. **Print / Save as PDF** opens the system print dialog; choose **Save as PDF** there to get a PDF.

### Stitch-out player

The player sits under the canvas and shows the design as it sews. The transport goes to the start, steps a colour block back or forward, plays or pauses, and goes to the end; it also shows stitches sewn, machine time and the current block. Click a block in the timeline to jump to it, <kbd>Shift</kbd>-click to add its objects to the selection, and double-click to go to its start. Stop icons mark stops; thin marks are trims and colour changes. The timeline zooms, the speed slider sets stitches per second, **Follow** keeps the needle in view, and the camera records a `.webm` video from the start at the current speed.

### Files dialog

When Yes's server is running, the dialog lists the chosen folder's files that match what you asked for, with dates and sizes. Type a name to save a new one, click a file to open it, or choose **This computer** to read or write on your own disk. The server folder is the only place the editor can list; it does not rename or delete files, so use the file system for that.

### History dialog

The list of versions from the design as it opened to the design as it is now, with what each step added, removed or changed; undone steps follow as **Redo**. Click a step to go to that version. Yes keeps the last 100 versions, so the oldest fall off in a long session.

### Thread colours

The left list is the design's palette: each thread's colour, its stitch and object counts, the metres it needs, a per-thread **Min. stitch** for fragile threads, and its chart or spool. **Sewn** and **Needs** columns show which spool is actually sewn and which original colours it covers. The right side switches between **Thread charts** (pick a colour to replace the selected thread, or to fit the whole design) and **My threads** (your own spools). **Fit threads to** applies a chart, one of your brands or all your spools; **Revert all** restores the original colours. The footer merges similar colours below a ΔE, removes unused threads and imports a `.gpl` palette. The header has the thread list and its statistics, and the matching strategy and summary sit below the list. [Threads and colours](Threads-and-Colours.md) explains the workflow.

### Fonts

The tabs are **Embroidery fonts** (the pre-digitized collection, with size ranges and styles), **Outline fonts** (TTF/OTF, stitched as a fill, satin edge, fill and edge, or triple run) and **Google fonts** (the Google Fonts collection). Every font comes from the app's own folder, `ui/public/fonts`; add your own outline fonts to `ui/public/fonts/custom` and list them in that folder's `index.json`. Search and filter the list, then pick a font to apply it. **Import Ink/Stitch font…** and **Letters to font…** add embroidery fonts. [Lettering](Lettering.md) covers sizing, arcs and text on a path.

### Hoops

Group, name, width and height in millimetres, and the shape of the sewing field: square, rounded square or oval. Hoops you add or change stay in the picker on this device; the bundled ones are never edited, and **Reset to default** brings them all back. [Machine and hoop reference](Reference-Machines-and-Hoops.md) has the full behaviour, including fitting a hoop to the design and dividing a design for several hoopings.

### Calibrate the screen

Hold a real ruler, or a bank card, against the screen and stretch the ruler in the dialog until its centimetres match. The measured size box gives another way to set it. **Save** keeps the calibration for this device; **Forget the calibration** returns to the browser's 96 dpi assumption.

### Knockdown

**Whole design** keeps a live net that updates with the design; **Under the selection** creates an editable fill you can reorder, reshape and recolour. Set its **Reach** beyond the design, **Keep holes** for letter counters and gaps, **Net** single or crossed layers, **Spacing**, **Stitch length**, **Angle** and **Colour**. The selection mode can instead follow a rectangular or circular **Shape**, with its margin and corners, and **Cut out design** for an embossed frame. [Production tools](Production-Tools.md) explains when to use it.

### Outlines & offsets

Choose **Run**, **Triple run**, **Satin border**, **Backing fill** or **Appliqué**. **Offset** is the distance outside the selection (negative insets); satin and appliqué set a **Thickness** or **Cover width**. A satin border also sets its **Relief**: **Flat** on the fabric, **Raised** from inner layers under the border (it needs 6 mm of width to rise), or **Raised over foam**. **Bridge gaps** wraps one border around separate pieces, **Outer edge only** skips holes, **Colour** picks the thread, and **Sew it first** puts a backing or appliqué behind the design instead of a border on top. A live preview shows the result before **Create**. The **Thickness** command opens this dialog with **Satin border**, **Offset** 0 and a 3 mm thickness already set. After **Create**, select the border and change **Thickness** in its stitch options.

### Convert shapes

The left column lists the conversions that apply to the selection, each with what it needs: fill to satin (with rung lines), fill to centre line, satin to centre line, satin centre line to rails, zig-zag to satin, patterned satin, break apart, remove duplicates and connect lines. The right column shows that conversion's own options — width, underlay, pull compensation, what to keep, smoothing and so on — with a live preview. **Apply** commits one undo step. [Drawing and stitch types](Drawing-and-Stitch-Types.md) explains which to use.

### Shape effects

Each effect has a live preview and its own controls: **Round corners** (round, inverted or chamfer, with size), **Pucker & bloat**, **Zig-zag**, **Roughen** (with a new random seed), **Twist**, **Warp** (arc, arch, bulge, flag, wave, fish, rise, inflate or squeeze), **Simplify**, **Smooth** and **Add anchors**. **Apply** commits the effect as one undo step; closing without it leaves the shapes as they were.

### Route

Three tabs, each for one kind of selection:

- **Running stitch**: **Out and back** sews every line twice, once in each direction, so it ends where it began.
- **Satin columns**: **Trim** cuts between parts that do not touch, **Keep order** preserves the current sewing order, and **Keep originals** leaves the source columns hidden in Layers.
- **Jumps**: **Shortest** and **Longest** keep only the jumps inside that range for conversion; shorter jumps stay jumps, longer ones are trimmed.

**Route** joins the selected objects into as continuous a path as it can, with hidden travel stitches, or **Convert jumps** replaces the qualifying same-colour jumps with running stitches.

### Digitizer

Auto-digitize has its own full reference in [Auto-digitize](Auto-Digitize.md): the presets, colour controls, shape and line settings, cross stitch, and the on-device AI helpers. The picture is not saved in the design; the digitizer remembers its settings, but you choose the picture again when you return.
