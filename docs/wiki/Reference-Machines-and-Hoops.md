# Machine and hoop reference

Two settings decide whether a design sews: **the machine** (how it sews, what it can read and how fast) and **the hoop** (where the design sits and how big an area the frame gives). Both belong to the design and are saved in its `.yes` file.

On a phone, open **Properties** on the task bar and choose **Design**: the **Hoop**, **Fabric & thread**, **Machine** and **Stitch-out** sections are all there. The title bar's Hoop and Fabric pickers are desktop-only; **Manage hoops…** opens as a full-screen sheet. The menu routes below are shared, and on a phone they start at **☰ Menu**. See [Desktop and phone reference](Reference-Desktop-and-Phone.md).

A third, device-wide setting — the machine new designs start with — lives in **Preferences ▸ Export**.

## The machine

Choose it under **Design ▸ Machine ▸ Preset**, or in the **Machine** list of the Export dialog. The machine profile carries:

- the **number of needles** (one-needle machines pause to rethread at every colour change),
- the rated **top speed**, used for time estimates,
- the **sewing field**,
- the **formats** the machine reads, used to check compatibility when a file is opened or exported,
- optional **stitch and colour-change limits**,
- the **frames** sold for it, each a button that makes that frame the design hoop,
- notes on the model and the file names it expects.

**Edited** and **Reset** appear when you change a value a preset set. Reset puts that preset's values back. The preset stores stitch-out settings, not the hoop: the hoop stays the design's, and picking a machine in Export changes the machine's settings, not the frame or the format you choose in Export. Use the machine's frame buttons, or **Design ▸ Hoop**, to change that.

### The presets

The list covers home and commercial machines:

- **Generic (design hoop)** checks the design against the hoop you set, with no machine limits. Use it for a machine not listed.
- **Brother** and **Baby Lock** home and multi-needle machines, including the Innov-is and PR ranges, with their frames and their jump-trimming behaviour.
- **Janome / Elna**, **Bernina**, **Pfaff / Husqvarna Viking** and **Singer**, each with its frames.
- **Commercial** multi-needle machines (Tajima, Ricoma and similar) for DST and EXP.

Every profile lists the models it covers. Where a limit is user-reported rather than documented, the tooltip on **Stitches** or **Colour changes** says so. A preset with no such limit leaves the row out.

### Stitch-out settings

Under **Design ▸ Stitch-out**:

| Setting                     | What it does                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------- |
| **Tie-in / tie-off**        | Adds anchor stitches at the start and end of every piece                                          |
| **Start lock / End lock**   | The shape of the anchor: half stitch, back and forth, or one of the shaped locks                  |
| **Lock size / Lock length** | Scale or length of the chosen lock                                                                |
| **Trim jumps over**         | Jumps longer than this are tied off and cut rather than left as a loose thread                    |
| **Thread cutter**           | **Cuts every trim**, **Cuts longer jumps only** (with its own distance) or **None: snip by hand** |
| **Min. stitch**             | Stitches shorter than this are dropped, preventing thread nests and needle breaks                 |
| **Max. stitch**             | Stitches longer than this are split, preventing snags                                             |

**Time estimates** uses the speed, trim time and colour-change time in its own section. A one-needle machine waits for you to rethread, so its colour-change time is longer.

The machine file is written by the Export dialog in the format you choose (DST by default), and the dialog also checks the design against the machine's field, stitch count and colour-change limits. See [Export and print](Export-and-Print.md).

## The hoop

Choose the frame under **Design ▸ Hoop ▸ Preset**, or in the title bar. The list is grouped by maker: **Generic**, **Industrial (large frames)**, **Brother / Baby Lock**, **Brother PR (multi-needle)**, **Janome / Elna**, **Bernina**, **Pfaff / Husqvarna Viking** and **Singer**, plus any groups you add.

Each hoop has a width and height in millimetres and a **shape**:

- **Square**: stitches may reach the full width × height.
- **Rounded square**: the corners curve in.
- **Oval**: stitches stay inside an ellipse, a circle when the sides are equal.

The same size in different shapes gives different usable corners. The title bar and Design tab show the frame you chose; the canvas draws it to scale, with the sewing field shaded.

### Custom sizes and fitting

Type a width and height for any frame; the preset switches to **Custom**. **Fit to design** makes a custom hoop around the whole design with a 10 mm margin and centres the design in it — useful for a one-off frame, a patch or a cap.

**Object ▸ Scale to fit hoop** is the opposite: it shrinks the design to the frame without changing the frame. **Object ▸ Centre in hoop** centres it.

### Manage hoops

**Design ▸ Hoop ▸ Manage hoops…** edits your own hoop list, on this computer, for every design:

- Click a hoop to change its size, shape or name.
- **Add a hoop** with its group, name, width, height and shape; the name defaults to the size (_100 × 100 mm_).
- Remove a hoop with its **×**, or a whole group with the bin beside its heading.
- **New group** files your frames under their own heading, such as _My frames_.
- **Reset to default** brings back every bundled hoop that was hidden or changed, and drops the ones you added.

The bundled hoops are never edited in place: removing one hides it on this device, and changing one keeps your version in its place. Nothing here changes a saved design; a design keeps the hoop it was saved with, even if that hoop is later hidden.

## Designing for more than one hooping

A design bigger than the frame is sewn in sections.

1. Set the **hoop** the design will actually be sewn in.
2. **Object ▸ Divide for hoops…** opens the split dialog. It starts at the grid that fits the design in your hoop.
3. Choose **Columns** and **Rows** (up to 12 each). The hint shows the design's size and the size of each section; a warning shows if a section is bigger than your hoop.
4. Set the **Gap between sections** — the space the sections move apart after the split, from 0 to 400 mm — so the seam is easy to see. Leave **Crosshairs** on; the next step explains them.
5. **Divide** cuts the design into groups named _Hoop 1 · top left_, _Hoop 2 · top right_ and so on, in sewing order, and moves them apart.

### Crosshairs

Every corner a cut makes gets **two** crosshairs in its section, each a 20 mm cross of two running lines sewn in the section's own thread:

- the **start crosshair**, an arm's reach in from the corner. It is sewn **first** in the section, so the sewing begins on it: that point is already lined up.
- the **alignment crosshair**, outside the corner in the gap, 12 mm off the cut edge. It is sewn **last**, so it is quick to remove.

A corner where a column seam and a row seam meet gets one of each. A section cut only one way has no such corner, so it gets two start crosshairs, one at each end of the cut, and one alignment crosshair.

The lines run 24 mm each way, 2 mm past the cross's arms. They lie on the cut's lines, which carry on into the neighbouring section, so the two sections' crosshairs face each other across the gap and their lines touch: together they make one longer line for the laser.

The next hoop is lined up on the crosshairs of the section sewn before it. Most people use **one physical hoop** again and again: take the first section out, put the hoop back on the machine, line it up, and start.

- The alignment crosshair of the first section is **outside its own corner**, in the gap. Its lines lie on the cut lines.
- The start crosshair of the next section is **inside that same corner**, one arm in. Its lines lie on the same cut lines.

So the two crosses sit on one straight line, close together. Line the laser up first, on the first section's alignment crosshair. Then start the next section either on its own start crosshair, or on that same first crosshair: it is in the same place on the fabric, and the needle reaches it before the next section's stitches.

A section whose crosshairs cannot fit, such as a thin one with a large cut, gets none of that kind; the toast names it. Without a gap, the crosshairs sit inside the section instead, off the design. The button stays disabled while a satin, line or locked shape crosses a seam; cut it with the **Cutter** (<kbd>C</kbd>) first. It also stays disabled when a section is bigger than the hoop; add a column or row, or pick a bigger hoop.

Fills are cut along the seams. Satins, running lines, appliqué and locked objects keep their shape and go whole into the hoop their middle falls in; if one must be divided, cut it with the **Cutter** (<kbd>C</kbd>) before dividing. The dialog warns you before you divide when a shape such as a satin border crosses a seam and would stay whole, and keeps **Divide** disabled until you cut it. The toast tells you how many hoops, fills cut and shapes still crossing a seam.

After dividing, **File ▸ Export each group as ZIP…** writes one DST per group inside one ZIP, named after the design and the section, each with that section's objects. Objects outside any group go into an `Ungrouped` file so nothing is lost; a single group still exports.

**Where each file starts.** Each hoop's file starts the needle on its own **start crosshair**, the first thing that section sews. The start crosshair is inside the section, at the cut corner. The **alignment crosshair** in the gap is only for the laser, so the file does not start there. A section with no start crosshair, such as one too small to hold one, starts where the design's **Origin** says. The dialog lists each file's start point.

### Sewing the sections

With **one hoop used again** for each section (the usual way):

1. Hoop the fabric for section 1 and sew it. It ends on its alignment crosshair, in the gap, next to the cut.
2. Draw a small mark on the fabric, outside the design, where the hoop's frame sits. That shows where the hoop goes back, so it is close to lined up before you check with the laser.
3. Unhoop section 1 and hoist the same hoop for section 2. Put the frame back on the mark.
4. Run the laser along the alignment crosshair of section 1. When both its lines follow the laser, the hoop is straight.
5. Start section 2. Its file begins the needle on its own start crosshair, inside the section, so the sewing starts there. Do not move the hoop between the laser check and the start.
6. Repeat for each section. Pull each alignment crosshair out once the next section is started on it, so no extra stitches show.

Test the whole sequence on scrap fabric before sewing the garment, and adjust the seam by hand if the fabric pulls.

## Which hoop does Yes check against?

The Export dialog's pre-flight check measures the design against the frame you picked for that machine, or against the machine's embroidery field when no frame is picked. **Generic (design hoop)** uses the design's own hoop. It reports a design that is too big, too many colour changes for the machine, or a stitch count over the machine's limit. The Issues panel also warns about objects outside the hoop while you design. Neither check changes the design.
