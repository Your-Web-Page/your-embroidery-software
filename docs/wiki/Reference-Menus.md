# Menu and command reference

Every command in Yes lives in one of the ten menus. The same commands are searchable by name in the **command palette** (<kbd>Ctrl</kbd>+<kbd>K</kbd>), and most of them also appear when you right-click an object or the canvas.

For where a command and its panel or button sit in each shell, and for the exact label a phone uses, see [Desktop and phone reference](Reference-Desktop-and-Phone.md). Every command below is at **Menu bar ▸ Menu** on the desktop and at **☰ ▸ Menu** on a phone, with the same label.

A label that includes a choice — the last chart's name, a count, the screen's calibration state — changes with the design and the device; the command and its menu path stay the same.

Shortcuts are written for Windows and Linux. On macOS, use <kbd>⌘</kbd> instead of <kbd>Ctrl</kbd>. A command that needs a selection is disabled when nothing suitable is selected; hover it and the tooltip says what to select. **Shift**-click adds to a selection, and <kbd>Ctrl</kbd>-click picks one object inside a group.

## File

| Command                       | Shortcut                                      | What it does                                                                                                                                                                           |
| ----------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start screen                  | —                                             | Shows recent designs, a blank design, a project or artwork to open; designs open in tabs stay open behind it                                                                            |
| New design                    | <kbd>Ctrl</kbd>+<kbd>N</kbd>                  | Opens a blank design in the default hoop, in its own tab                                                                                                                               |
| Open…                         | <kbd>Ctrl</kbd>+<kbd>O</kbd>                  | Opens a `.yes` project in a new tab, or a picture in the digitizer. An SVG or machine file merges into the current design when it already has objects, otherwise it opens in a new tab |
| Load sample design            | —                                             | Opens the Mountain badge sample in a new tab                                                                                                                                           |
| Import artwork or embroidery… | <kbd>Ctrl</kbd>+<kbd>I</kbd>                  | Brings in SVG, DST, PES, JEF and the other formats, or a picture to digitize                                                                                                           |
| Auto-digitize picture…        | —                                             | Opens the digitizer with its **Shapes** output                                                                                                                                         |
| Cross stitch from a picture…  | —                                             | Opens the digitizer with its **Cross stitch** output                                                                                                                                   |
| Add reference picture…        | —                                             | Places a picture behind the design to trace over; it is never stitched                                                                                                                 |
| Save                          | <kbd>Ctrl</kbd>+<kbd>S</kbd>                  | Saves the editable `.yes` project                                                                                                                                                      |
| Save as…                      | <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> | Saves a copy under another name                                                                                                                                                        |
| Yes Cloud…                    | —                                             | Shows your account, saves this design to the server, and opens or deletes saved designs. See [Yes Cloud](Yes-Cloud.md)                                                                 |
| Export embroidery…            | <kbd>Ctrl</kbd>+<kbd>E</kbd>                  | Opens the Export dialog; the design is written in the format chosen there (DST by default)                                                                                                |
| DST workshop…                 | —                                             | Edits the machine records themselves: trim profiles, stitch-level changes, needles, preflight, playback and file comparison. See [DST workshop](DST-Workshop.md)                          |
| Export each group as ZIP…     | —                                             | Writes one DST per top-level group in one ZIP (divided designs, colourways, customers)                                                                                                  |
| Batch export formats…         | —                                             | Writes one design in several machine formats at once and saves them together in a ZIP                                                                                                  |
| Customer mockup…              | —                                             | Places the design on the built-in shirt or a garment photo and saves a PNG                                                                                                              |
| Print / PDF…                  | <kbd>Ctrl</kbd>+<kbd>P</kbd>                  | Opens the print dialog for client and operator job sheets                                                                                                                              |

## Edit

| Command                               | Shortcut                                                                      | What it does                                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Undo                                  | <kbd>Ctrl</kbd>+<kbd>Z</kbd>                                                  | Steps back one change                                                                        |
| Redo                                  | <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> or <kbd>Ctrl</kbd>+<kbd>Y</kbd> | Reapplies the last undone change                                                             |
| History…                              | —                                                                             | Lists the changes since the design opened, up to the last 100; click a step to go back to it |
| Cut                                   | <kbd>Ctrl</kbd>+<kbd>X</kbd>                                                  | Removes the unlocked selection and puts it on the clipboard; unlock a locked object first    |
| Copy                                  | <kbd>Ctrl</kbd>+<kbd>C</kbd>                                                  | Copies the selection, including between windows                                              |
| Paste                                 | <kbd>Ctrl</kbd>+<kbd>V</kbd>                                                  | Pastes with a small offset so the copy doesn't hide the original                             |
| Paste in place                        | —                                                                             | Pastes at the exact original position                                                        |
| Rename selected…                      | —                                                                             | Names objects or groups in order: _Badge 1_, _Badge 2_ …                                     |
| Duplicate                             | <kbd>Ctrl</kbd>+<kbd>D</kbd>                                                  | Makes an independent copy of the selection                                                   |
| Clone (linked copy)                   | <kbd>Alt</kbd>+<kbd>D</kbd>                                                   | Makes a copy that stays in sync with the original's shape and stitch settings                |
| Unlink clone                          | —                                                                             | Turns the selected clone into an ordinary object                                             |
| Delete                                | <kbd>Delete</kbd> or <kbd>Backspace</kbd>                                     | Deletes the selection; locked objects stay and must be unlocked in Layers first             |
| Select all                            | <kbd>Ctrl</kbd>+<kbd>A</kbd>                                                  | Selects every unlocked, visible object (with the node tool: every point)                     |
| Select same ▸ Colour                  | —                                                                             | Selects every object using the same thread colour                                            |
| Select same ▸ Stitch type             | —                                                                             | Selects every object of the same stitch type                                                 |
| Stitch properties ▸ Copy              | <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd>                                 | Copies the stitch settings without the shape or thread                                       |
| Stitch properties ▸ Paste             | <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>V</kbd>                                 | Applies copied stitch settings, keeping each object's colour                                 |
| Stitch properties ▸ Paste with colour | —                                                                             | Applies the copied stitch settings and thread colour                                         |
| Preferences…                          | <kbd>Ctrl</kbd>+<kbd>,</kbd>                                                  | Opens the Preferences dialog (see [Preferences](Reference-Preferences.md))                   |

## Object

| Command                                           | Shortcut                                                                          | What it does                                                                                            |
| ------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Align ▸ Left in hoop / Centre horizontally / Right in hoop | —                                                                                 | Aligns selected objects, or moves a single object to that edge of the hoop                              |
| Align ▸ Top in hoop / Centre vertically / Bottom in hoop   | —                                                                                 | The same from top to bottom                                                                             |
| Align ▸ Distribute horizontally / Distribute vertically    | —                                                                                 | Spaces three or more objects evenly                                                                     |
| Centre in hoop                                    | —                                                                                 | Centres the selection, or the whole design when nothing is selected                                     |
| Scale to fit hoop                                 | —                                                                                 | Shrinks the selection (or the design) proportionally until it fits, and centres it. It never enlarges   |
| Divide for hoops…                                 | —                                                                                 | Cuts a design bigger than the frame into hoop-sized sections, one group each, with registration crosses |
| Stitch order ▸ Sew first (to back) / Sew earlier / Sew later / Sew last (to front) | <kbd>Ctrl</kbd>+<kbd>[</kbd> / <kbd>]</kbd> (with <kbd>Shift</kbd>: first / last) | Moves the selection in the sewing order                                                                 |
| Rotate ▸ 90° clockwise / 90° counter-clockwise / 180° | —                                                                                 | Turns the selection around its centre                                                                   |
| Mirror horizontally / Mirror vertically           | —                                                                                 | Flips the selection. Editable lettering becomes shapes; Undo restores it                                |
| Repeat pattern…                                   | —                                                                                 | Wreath, kaleidoscope, symmetrical mirror or grid copies                                                 |
| Group                                             | <kbd>Ctrl</kbd>+<kbd>G</kbd>                                                      | Groups the selected objects; groups can be nested                                                       |
| Ungroup                                           | <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>G</kbd>                                     | Opens one group level                                                                                   |
| Hide                                              | <kbd>Ctrl</kbd>+<kbd>3</kbd>                                                      | Hides the selection; hidden objects are not stitched or exported                                        |
| Show all                                          | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>3</kbd>                                       | Makes every hidden object visible again                                                                 |
| Lock                                              | <kbd>Ctrl</kbd>+<kbd>2</kbd>                                                      | Locks the selection against moving and editing                                                          |
| Unlock all                                        | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>2</kbd>                                       | Unlocks every locked object                                                                             |
| Combine shapes ▸ Unite                            | —                                                                                 | Merges the selected shapes into one outline                                                             |
| Combine shapes ▸ Minus front                      | —                                                                                 | Cuts the upper shapes out of the bottom one                                                             |
| Combine shapes ▸ Intersect                        | —                                                                                 | Keeps only where all selected shapes overlap                                                            |
| Combine shapes ▸ Exclude                          | —                                                                                 | Keeps the parts that don't overlap, punching holes where they cross                                     |
| Combine shapes ▸ Divide into regions              | —                                                                                 | Explodes the overlaps into separate objects                                                             |
| Combine shapes ▸ Shape builder                    | <kbd>B</kbd>                                                                      | Drag across overlaps to merge them; <kbd>Alt</kbd>+drag deletes pieces                                  |

## Create

| Command                            | What it does                                                                                                       |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Monogram library…                  | Builds one to three editable initials with a classic, oval, diamond or crest layout and an optional ornament frame  |
| Border & frame…                    | Draws a satin, wreath, scrollwork, geometric or scalloped frame around the selection or the hoop                    |
| Quilting designer…                 | Adds echo quilting lines or a meander fill inside selected closed shapes                                            |
| In-the-hoop project…               | Starts a bag tag, bookmark, key fob, coaster or luggage tag with placement, tack-down, hardware marks and a rim      |
| Photo stitch…                      | Turns a photograph into a bounded thread mosaic, one editable fill per colour                                       |
| Lettering & logo styles…           | Saves a finished logo's stitching and threads, then applies the recipe to a later selection                         |
| Fabric presets & compensation…     | Opens the design's fabric settings so new objects start from that fabric's density, underlay and pull compensation  |

[Create menu and finishing tools](Create.md) walks through every dialog and its settings.

## Path

| Command                                                                                               | What it does                                                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Effects ▸ Round corners… / Pucker & bloat… / Zig-zag… / Roughen… / Twist… / Warp… / Simplify… / Smooth… / Add anchors… | Opens the shape-effects dialog on that effect                                                                                                                                                                      |
| Outlines & offsets…                                                                                   | Draws a border, patch backing or appliqué outline around the selection                                                                                                                                             |
| Join (<kbd>Ctrl</kbd>+<kbd>J</kbd>)                                                                   | Closes an open path, or joins open paths at their nearest ends. Two or more closed shapes are joined where they overlap: they become one object, with one outline around them both and the shared middle sewn once |
| Compound path ▸ Make (<kbd>Ctrl</kbd>+<kbd>8</kbd>)                                                   | Makes one object of the selected shapes; inner paths become holes                                                                                                                                                  |
| Compound path ▸ Release (<kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>8</kbd>)                | Splits a compound path back into one object per path                                                                                                                                                               |
| Nodes ▸ Simplify for stitching                                                                        | Smooths pixel steps while keeping real corners; every sharp turn is a needle drop                                                                                                                                  |
| Nodes ▸ Make all corners sharp                                                                        | Removes every curve handle                                                                                                                                                                                         |
| Nodes ▸ Average points (<kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>J</kbd>)                                  | Moves the selected node-tool points to their average position                                                                                                                                                      |
| Nodes ▸ Reverse path direction                                                                        | Reverses which end the path starts from                                                                                                                                                                            |
| Convert ▸ Fill to satin…                                                                              | Turns a fill into satin columns with the selected cross-lines as rungs                                                                                                                                             |
| Convert ▸ Fill to centre line…                                                                        | Traces a fill's centre as a running stitch or a satin of its width                                                                                                                                                 |
| Convert ▸ Satin to centre line…                                                                       | Replaces a satin with a running stitch down its middle                                                                                                                                                             |
| Convert ▸ Satin centre line to rails…                                                                 | Turns a single-line satin into two editable rails                                                                                                                                                                  |
| Convert ▸ Zig-zag line to satin…                                                                      | Rebuilds a back-and-forth line as a two-rail satin                                                                                                                                                                 |
| Convert ▸ Patterned satin along a line…                                                               | Builds a pearl, diamond, square, triangle, wave or arch satin along a line                                                                                                                                         |
| Convert ▸ Break apart fill…                                                                           | Splits a self-crossing fill into clean shapes                                                                                                                                                                      |
| Convert ▸ Remove duplicated points…                                                                   | Drops repeated or almost repeated anchor points                                                                                                                                                                    |
| Convert ▸ Connect lines…                                                                              | Joins loose line pieces into as few continuous lines as possible                                                                                                                                                   |
| Convert ▸ Rebuild shapes from stitches…                                                               | Turns imported machine stitches back into editable fills or outlines                                                                                                                                               |
| Route ▸ Auto-route running stitch…                                                                    | Joins running lines into one continuous path, or sews them out and back                                                                                                                                            |
| Route ▸ Auto-route satin columns…                                                                     | Orders satin columns with hidden travel lines underneath                                                                                                                                                           |
| Route ▸ Jumps to running stitch…                                                                      | Replaces short same-colour jumps with connecting stitches                                                                                                                                                          |
| Cutwork segmentation                                                                                  | Splits running stitches by cutting angle for cutwork needles                                                                                                                                                       |
| Use line as fill guide                                                                                | Bends a fill's rows to follow an open line (select a fill and a line together)                                                                                                                                     |

## Stitch

| Command                                                       | What it does                                                          |
| ------------------------------------------------------------- | --------------------------------------------------------------------- |
| Make appliqué                                                 | Turns the selection into a placement line, tack-down and cover border |
| Appliqué cutting file…                                        | Writes the appliqué fabric pieces as SVG or DXF for a cutting machine; the stitches stay in the design |
| Specialty stitching…                                          | Makes chenille or moss textures, or adds sequin, cording or boring guides |
| Knockdown…                                                    | Adds a light netting under the design for towels, fleece and velvet   |
| Cross stitch shapes…                                          | Converts selected fills into a cross-stitch grid                      |
| Gradient ▸ Colour blending                                    | Fades the fill's colour into a second thread colour                   |
| Gradient ▸ Density gradient                                   | Shades one colour from dense to open rows                             |
| Test swatches…                                                | Makes a grid of copies, each with one stitch setting changed          |
| Calibrate fabric…                                             | Sews a swatch, measures it and stores the fabric's pull compensation  |
| Basting ▸ None / Box around the design / Following the design | Chooses (or turns off) the temporary tacking stitch                   |
| Optimise stitch order                                         | Reorders objects for fewer colour changes and less travel             |
| What Optimise may change                                      | Chooses the steps Optimise may use: Group colours, Shortest way, Centre out, Outlines with their shape, 3D foam last, End points, Reset moved connections, Move locked objects and Only the selection |
| AI optimise…                                                  | Asks the optional configured model for stitch-setting suggestions     |
| Remove hidden stitching                                       | Turns hidden-stitch removal on or off                                 |
| Show hidden stitching                                         | Hatches the stitches that removal leaves out, on the canvas           |
| Clean up tiny objects                                         | Deletes specks and empty shapes that won't stitch cleanly             |
| Reduce stitch count…                                          | Makes dense fills and satins sparser, with exact before and after counts |
| Fix tiny objects…                                             | Enlarges shapes too small to stitch and removes empty paths           |
| Cap design mode…                                              | Pre-distorts a design for a cap crown and tightens it for pile        |
| Troubleshoot…                                                 | Opens the Issues tab                                                  |

## Threads

| Command                                               | What it does                                                   |
| ----------------------------------------------------- | -------------------------------------------------------------- |
| Thread colours…                                       | The design's threads, thread charts and **My threads**         |
| Select the active thread's objects                    | Selects every object sewn in the focused thread colour         |
| Fit design to My threads                              | Maps every colour to the closest spool you own                 |
| Revert fitted colours                                 | Restores the colours from before fitting                       |
| Match all to _chart_ (for example **Match all to Madeira Rayon**) | Snaps every design colour to the last chart you used           |
| Merge similar colours (ΔE < 6)                        | Joins nearly identical colours to save colour changes          |
| Remove unused threads                                 | Deletes palette entries no object uses                         |
| Sort threads by sew order                             | Orders the palette the way the machine sews it                 |
| Palette ▸ Import thread palette (.gpl)…               | Reads a GIMP/Inkscape thread palette                           |
| Thread list ▸ Apply thread list (TXT, COL, EDR, INF)… | Restores real colours to a stitch file from its companion list |

## View

| Command                                                        | Shortcut                                     | What it does                                                                                                                                                               |
| -------------------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vector view                                                    | <kbd>1</kbd>                                 | Clean shapes for drawing and editing                                                                                                                                       |
| Stitch view                                                    | <kbd>2</kbd>                                 | Individual stitches, needle points and direction                                                                                                                           |
| Realistic view                                                 | <kbd>3</kbd>                                 | Thread sheen, depth and fabric                                                                                                                                             |
| Finished piece                                                 | <kbd>4</kbd>                                 | Toggles the piece as it comes out of the hoop: hides the jump threads you snip and the basting you pull out. It has no visible effect in Vector view, which shows no jumps |
| Show ▸ Jump stitches                                           | —                                            | Dashed travel lines and cut marks; click a jump to choose Trim, Jump or Sew                                                                                                |
| Show ▸ Start and end points                                    | —                                            | Every object's S and E pins, numbered in sewing order                                                                                                                      |
| Show ▸ Underlay                                                | —                                            | Foundation stitches in the stitch view                                                                                                                                     |
| Show ▸ Grid / Grid spacing                                     | —                                            | A millimetre grid: **Automatic (5 / 10 mm)**, 1 mm, 2 mm, 2.5 mm, 5 mm or 10 mm                                                                                           |
| Show ▸ Fabric in the hoop                                      | —                                            | The fabric colour inside the hoop, or only its outline                                                                                                                     |
| Show ▸ Density map                                             | <kbd>Shift</kbd>+<kbd>D</kbd>                | Where stitches pile up too thickly                                                                                                                                         |
| Stitch colours ▸ Thread colours / Colour sequence / Monochrome | —                                            | How stitches are coloured                                                                                                                                                  |
| Stitch colours ▸ Only the active colour                        | —                                            | Dims every colour but the one focused in Properties (or clicked in the bottom bar)                                                                                          |
| Snapping ▸ Smart guides / Snap to points                       | —                                            | Edge, centre and hoop snapping; point snapping                                                                                                                             |
| Zoom in / Zoom out                                              | <kbd>+</kbd> / <kbd>−</kbd>                  | Zooms around the middle of the canvas                                                                                                                                      |
| Fit hoop / Fit design                                          | <kbd>0</kbd> / <kbd>Shift</kbd>+<kbd>0</kbd> | Frames the hoop or all objects                                                                                                                                             |
| Actual size (100%), Zoom to 50%, Zoom to 200%, Zoom to 400%, Zoom to 600% | —                                            | Zooms to the sewn size or a multiple of it (calibrate the screen first)                                                                                                   |
| Calibrate the screen… (shown as **Not calibrated — calibrate the screen…** until it is done) | —                                            | Matches 100% to real millimetres with a ruler                                                                                                                              |
| Stitch-out player / Close the stitch-out player                | —                                            | The timeline of colour blocks under the canvas; plays the design and follows the needle                                                                                    |
| Record stitch-out video                                        | —                                            | Records the player from the start at its speed and saves the video                                                                                                         |
| Follow the needle                                              | —                                            | Keeps the needle in view on the canvas while the player runs                                                                                                               |
| Playback speed ▸ Auto / 50/s / 100/s / 200/s / 500/s / 1,000/s / 2,000/s / 5,000/s | —                                            | How fast the player and its recording run                                                                                                                                   |
| Stitch-out: to the start / Stitch-out: to the end              | —                                            | Opens the player at the first stitch, or with the whole design sewn                                                                                                         |
| Panels ▸ Layers panel / Properties panel / Show panels / Hide panels         | <kbd>Ctrl</kbd>+<kbd>\</kbd>                 | Shows or hides each side panel, or both at once                                                                                                                            |
| Panels ▸ Issues / Design settings                              | —                                            | Opens the Issues tab or the Design tab                                                                                                                                     |
| Panels ▸ Layers on the left / Layers above properties          | —                                            | Moves the Layers panel to the left, or stacks both panels on the right                                                                                                     |
| Panels ▸ Reset panel layout                                    | —                                            | Restores widths and positions                                                                                                                                              |
| Theme ▸ Light / Dark                                           | —                                            | Switches the interface theme                                                                                                                                               |
| Shortcut hints                                                 | —                                            | Shows or hides the hints line                                                                                                                                              |

## Tools

The menu lists every tool with its key: **Select** <kbd>V</kbd>, **Pan** <kbd>H</kbd>, **Ruler** <kbd>M</kbd>, **Edit nodes** <kbd>A</kbd>, **Cutter** <kbd>C</kbd>, **Split into satins** <kbd>K</kbd>, **Pen** <kbd>P</kbd>, **Curvature** <kbd>U</kbd>, **Freehand** <kbd>F</kbd>, **Satin column** <kbd>S</kbd>, **Shape** <kbd>R</kbd>, **Ellipse** <kbd>E</kbd>, **Lettering** <kbd>T</kbd>, **Gradient** <kbd>G</kbd>, **Stitch direction** <kbd>D</kbd> and **Shape builder** <kbd>B</kbd>. [Drawing and stitch types](Drawing-and-Stitch-Types.md) explains what each one does.

## Help

| Command                                         | What it does                                                                     |
| ----------------------------------------------- | -------------------------------------------------------------------------------- |
| Docs (<kbd>F1</kbd>)                            | Opens this guide inside the app, with a search box across every page             |
| Command palette… (<kbd>Ctrl</kbd>+<kbd>K</kbd>) | Finds and runs any menu command by name                                          |
| Keyboard shortcuts (<kbd>?</kbd>)               | The searchable shortcut list                                                     |
| Check for updates…                              | Looks for a newer build and downloads it                                         |
| Ink/Stitch documentation                        | Opens the external stitch-method reference                                       |
| Optional downloads…                             | Opens **Preferences ▸ Downloads** for the non-commercial fonts and thread charts |
| Licences…                                       | Every bundled font, package and crate with its licence                           |
| About Your Embroidery Software                   | Version, credits and open-source details                                         |

## Where else commands live

- **Right-click an object** for cut, copy, paste, duplicate, delete, stitch order, align, rotate, mirror, **After it** (trim, jump or sew), group, hide, lock, select-same, stitch properties and convert. Right-click an empty spot for paste, select all, show all, unlock all, fit, add a reference picture and auto-digitize.
- **Right-click a layer** for the same commands, plus **Move to group**, show only this and the block's thread.
- **Click a jump or a connection mark** in the canvas or the Layers list to choose what happens between two objects.
- **Click a thread swatch** in the bottom bar to select its objects; double-click it for the Thread colours dialog.
- **The crosshair in Thread colours** also selects a thread's objects. **Threads ▸ Select the active thread's objects** does it for the colour focused in **Properties ▸ Object**.
