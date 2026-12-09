# Create menu and finishing tools

**Create** gathers the commands that build a new piece of the design for you: a monogram, a frame, quilting, an in-the-hoop project, a photo mosaic and reusable logo styles. Most of them preview the result and add ordinary, editable objects in one undo step, so the generator is a starting point rather than a locked effect. **Lettering & logo styles** applies a saved recipe to the current selection, and **Fabric presets & compensation** opens the design's fabric settings without adding anything.

This page also covers the finishing dialogs that live in **File** and **Stitch**: batch export, customer mockups, appliqué cutting files, specialty textures and device guides, and Smart edit. For every command and shortcut, see [Menu and command reference](Reference-Menus.md).

## Monogram library…

**Create ▸ Monogram library…** builds one to three initials (letters or digits) in a formal layout, with an optional ornamental frame. The screen preview is schematic; the canvas shows the exact stitched result after **Add monogram**.

| Setting            | Choices                                                                                                               |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| **Initials**       | One to three letters or digits, made uppercase; punctuation and spaces are ignored                                    |
| **Layout**         | **Classic** (one baseline), **Oval** (side initials lifted), **Diamond** (middle initial raised), **Crest** (compact) |
| **Lettering font** | Any installed embroidery font                                                                                         |
| **Frame**          | **No frame**, **Ellipse**, **Diamond**, **Ribbon**, **Laurel** or **Shield**                                          |
| **Overall size**   | About 20–120 mm across the finished monogram                                                                          |
| **Thread**         | One thread for both the letters and the ornament; a new thread is added when the design has none                      |

The letters remain parametric lettering: double-click them on the canvas to edit the text again. If the monogram is larger than the hoop, **Add monogram** fits the placed result inside it.

## Border & frame…

**Create ▸ Border & frame…** draws a decorative frame around the selected objects, or around the whole hoop when nothing is selected. The new frame is added above the design and selected, ready to move, recolour or reshape. A live preview shows the result and the dialog warns when the frame had to be fitted inside the hoop.

| Style           | What it makes                                            |
| --------------- | -------------------------------------------------------- |
| **Satin frame** | A clean satin column, the classic patch and badge border |
| **Wreath**      | A vine with leaves repeated around the frame             |
| **Scrollwork**  | Elegant corner scrolls with optional edge curls          |
| **Geometric**   | A square-wave or zig-zag key edge                        |
| **Scalloped**   | A soft repeating scalloped edge                          |

- **Shape** is **Rectangle**, which follows the selection's bounding box, or **Oval**.
- **Margin** is the gap between the selection and the inside edge of the frame.
- **Width** is the satin column width or the weight of a decorative line. **Geometric** calls it **Weight**. This frame is around the whole design; for a thick border that follows one shape, use **Thickness** (see [Make a shape thicker](#make-a-shape-thicker)).
- A satin frame has **Relief**: **Flat**, **Raised** from inner layers, or **Raised over foam**. Raised needs enough width to build the layers.
- **Wreath** and **Scalloped** set how many **Leaves** or **Scallops** repeat around the frame.
- **Corner ornaments** adds small stitched flowers at the corners of a rectangle, or compass points on an oval.
- **Thread** chooses the frame colour; a new border thread is added when the design has none.

Margins, width and ornaments all count toward the finished dimensions. Raise the margin or lower the width when the frame is tight against the hoop.

## Make a shape thicker

A shape can have a thick stitched edge. The edge is an ordinary satin border, so you can change it at any time.

1. Draw a shape with the **Shape** tool. The new shape is selected when you release, and the Select tool is active. Or select a shape that is already in the design.
2. Click **Thickness** in the bar above the canvas. You can also choose **Create ▸ Thickness (satin border)…**. **Path ▸ Outlines & offsets…** opens the same dialog with your last settings, and also makes runs, backing fills and appliqué.
3. Set **Thickness**. This is the width of the satin border. **Offset** 0 puts the border on the shape's edge. A positive value moves the border outside the shape.
4. Choose **Relief** for a flat border, a raised border from inner layers, or a border sewn over foam.
5. Click **Create**. The new border is selected.

To make the border thicker later, select it and change **Thickness** in its stitch options. The border is a normal satin, so its colour, spacing, underlay and 3D settings are there too.

A border under 1 mm is too narrow for a clean satin. For a thin line, choose **Triple run** in Outlines & offsets. For a wide edge, keep the satin at 8 mm or less so long stitches do not snag.

## Quilting designer…

**Create ▸ Quilting designer…** adds quilting inside selected closed shapes, or inside every closed shape in the design when nothing is selected. The original artwork stays untouched; the quilting is added as new running-stitch objects, one set per shape, and is selected when it is made.

| Quilting    | Settings                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Echo**    | **Rings** (1–20), **Spacing** between neighbouring lines. Lines are inset from the selected outline and sewn as running stitch |
| **Meander** | **Scale** of the curves, **Angle** across the shape, **Smoothness** from angular (0) to flowing (1)                            |

The dialog reports how many echo rings fit at the chosen spacing and reduces the count when the shape is too small. Choose the **Thread** for the quilting, then **Add echo lines** or **Add meander**. A shape too small for even one ring leaves the button disabled.

## In-the-hoop project…

**Create ▸ In-the-hoop project…** starts a small finished project with its sewing steps already built in. Choose **Bag tag**, **Bookmark**, **Key fob**, **Coaster** or **Luggage tag**, then set the finished size and its options:

- **Width** and **Height** set the finished project before the rim.
- **Rim width** is the finishing satin border that seals the edge.
- **Placement outline** sews a line first so you can stop and place the fabric inside it.
- **Hardware mark** marks an eyelet or split-ring position near the top. It is available for the projects that use hardware.
- **Centre guideline** adds a light vertical line for placing a name or monogram.
- **Thread** chooses the colour for the project; a new ITH thread is added when needed.

The dialog shows the project size, the number of objects and the **Operator steps** in sewing order. **Reset size** restores the template's dimensions. **Add template** is disabled when the project and its rim do not fit the current hoop; reduce the size or choose a larger hoop. The template is added centred in the hoop.

## Photo stitch…

**Create ▸ Photo stitch…** turns a photograph, logo or drawing into a bounded thread mosaic. It keeps the picture's proportions, uses tatami fills, and limits the grid to about 1,400 cells so every colour stays an editable fill object rather than thousands of tiny shapes.

1. **Open a picture…** and wait for the preview.
2. Set **Finished width**; the height follows the picture's aspect ratio.
3. Set **Cells across** for detail, **Colours** for the number of thread colours, and **Palette** to **Design threads** or **From picture**.
4. Choose whether to **Centre on** the **Hoop** or the **Selection**.
5. Adjust **Remove background** (near-white and transparent pixels stay unstitched), **Brightness** and **Contrast**.
6. Check the cell count, size and stitch estimate in the footer, then **Add to design**.

**Add to design** is disabled when the result extends past the hoop; make the picture smaller or centre it on the hoop. Each colour becomes one fill object, so unlock the layers afterwards to change its density or angle.

## Lettering & logo styles…

**Create ▸ Lettering & logo styles…** saves the sewing recipe of a finished logo and applies it to a later order. A style keeps every stitch setting, the lettering style and layout, the object names and the thread colours of the selection, in layer order. Styles are stored in this browser and stay available between designs.

- To save: select the finished lettering or logo, type a name under **Save selection as**, then **Save style**.
- To apply: select the new objects, choose the saved style and press **Apply style**. The objects keep their own shapes, text and placement; stitching, colours and (with **Also apply object names**) names follow the style.
- Saved colours are matched to the nearest existing spool; a colour the design does not have is added once. When more objects are selected than the style has layers, the saved styles repeat in order.
- **Rename** and **Delete** manage the saved style. Deleting cannot be undone.

## Fabric presets & compensation…

**Create ▸ Fabric presets & compensation…** opens **Properties ▸ Design ▸ Fabric & thread** rather than adding anything to the canvas. Choose the fabric the design will sew on — knit, towel, cap, leather and the other presets — and new objects start from its density, underlay and pull compensation. The panel also recommends backing, topping, needle and the smallest reliable text. [Production tools](Production-Tools.md#fabric-and-thread) explains how the fabric changes the stitch settings.

## File finishing commands

### Batch export formats…

**File ▸ Batch export formats…** writes one design in several machine formats at once and saves them together in one ZIP. Tick any combination of the supported machine formats, or use **All** and **None**. Every file keeps the same design and colour order; formats that store a thread table use their own brand colours.

The footer shows the chosen format count, the approximate archive size, the actual stitch count and size, and the file names inside the archive. **Export ZIP** waits for the stitch plan and then writes the files one by one, reporting progress. The dialog needs at least one stitched object and one chosen format.

### Customer mockup…

**File ▸ Customer mockup…** places a realistic preview of the design on the built-in shirt or on a customer's garment photo, then saves it as a PNG. Photos are read on this computer and are never uploaded.

- **Garment**: switch between the **Shirt** and **Open photo…**. For a photo, **Photo fit** contains the whole image without cropping.
- **Fabric colour** recolours the built-in shirt.
- **Garment width** sets the real garment width used to scale the design.
- **Design width** sets the printed embroidery width. **Across**, **Down** and **Rotation** place and turn it; you can also drag the design directly on the preview.
- **Export PNG** saves the mockup at the size shown. It waits until the stitch plan is ready.

The footer shows the design's real width and height, so the mockup and the sewn result agree.

## Stitch finishing commands

### Appliqué cutting file…

**Stitch ▸ Appliqué cutting file…** writes the fabric pieces of an appliqué for a cutting machine. It exports only the piece outline and optional registration marks — the placement, tack-down and cover stitches stay in the embroidery design.

Run **Stitch ▸ Make appliqué** on a closed shape first. The dialog then cuts the selected appliqués, or every appliqué in the design when nothing is selected. **Seam allowance** grows each piece outside the outline (0 cuts exactly on it). **Registration marks** adds four crosses and small holes outside the pieces for lining up on the fabric or mat.

Choose **Export SVG** (millimetres, 1 user unit = 1 mm) or **Export DXF** (ASCII R12 closed polylines, Y pointing up). Both are generic cutter formats: open the file in the cutter's software and check its cut preview. If an offset cannot be calculated, the design outline is used and the export reports it.

### Specialty stitching…

**Stitch ▸ Specialty stitching…** has two jobs.

**Chenille & moss** makes a soft surface texture from ordinary fill stitches on the selected closed shapes. **Chenille** is a dense tatami with long, varied surface stitches; **Moss** is a more open meander. Set the **Row spacing** (chenille) or **Meander size** (moss), the longest **Surface stitch**, the **Fill angle** and whether to sew **Underlay**. This is a normal machine file: no proprietary chenille or moss command is written, and no special attachment is needed. Lettering, gradient layers and locked objects are left alone.

**Sequins, cording & boring** adds positioning geometry and stop marks for machine attachments on the selected outlines:

- **Sequin** sews one running placement path per outline. Set the sequin device to follow it; the file carries stitch positions, not sequin codes.
- **Cording** makes two channel guide lines at the chosen **Cord width**, plus a **Cover width** satin sewn over the cord.
- **Boring** puts a stopped cross mark of the chosen **Hole size** at each hole position.

Choose the **Guide thread**, then **Add guides**. Stop and fit the attachment where the dialog tells you to; interchange formats do not carry proprietary device commands.

### Smart edit

**Stitch ▸ Reduce stitch count…**, **Fix tiny objects…** and **Cap design mode…** open the same **Smart edit** dialog on a different tool. Choose **Selected (n)** or **Whole design (n)** with **Apply to** where the tool offers it.

**Reduce stitches** makes dense fills sparser, satin columns wider apart and optional underlay thinner. Set **Reduction** from 5% to 40% and turn on **Also thin underlay** when the object allows it. The engine plans both versions, so the **Before → After** counts are the real stitch counts, not an estimate. Running lines, manual stitches and lettering keep their settings. **Apply reduction** commits the change.

**Tiny objects** enlarges visible, unlocked shapes below **Smallest side** or **Smallest area** about their own centres, and removes empty paths. The list names each affected object and what will happen; objects needing more than ×8 enlargement are usually strays and are better redrawn. Lettering, locked and hidden objects are never changed. **Fix tiny objects** applies the repair. This is different from **Stitch ▸ Clean up tiny objects**, which deletes the leftovers.

**Cap mode** pre-distorts the design for the curved crown of a cap. Set the **Crown radius** to match the cap frame, **Horizontal adjustment** to widen or narrow across the crown, and **Tighten for pile** to densify fills and satins. Choose the **Anchor** — the selection's centre or the hoop centre — and whether to **Set fabric to cap** for later presets. The dialog reports how many objects changed, warns when part of the design is clamped at the crown's half-turn, and warns when the result no longer fits the hoop. **Apply cap mode** commits it.

## Undo and limits

Every command that changes design objects is one undo step. Export, print, batch export, customer mockup and appliqué cutting files write a file instead, so Undo does not take that file back. If a command is disabled, hover it or read the dialog: it names the selection, hoop size or missing stitches it needs. A label whose text changes with the design — a chart name, a thread count, a size — may differ from this page; the menu still has the same command.
