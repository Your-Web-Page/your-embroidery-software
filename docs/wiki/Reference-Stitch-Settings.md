# Stitch settings reference

The stitch settings live in **Properties ▸ Selection** on the desktop, and in **Properties ▸ Object** on a phone (the first Properties tab is **Object** there), below the object's style. The panel shows the settings for the selected object's stitch type. With several objects of the same type selected, a change applies to all of them, and the slider previews live while you drag; releasing the drag makes one undo step.

For the full shell map, see [Desktop and phone reference](Reference-Desktop-and-Phone.md).

The bar at the top of the panel has three parts:

- **Style**: the stitch type and its method — Tatami, Curved, Contour, Spiral, Sunburst, Maze, Stipple, Meander, Guided, Circular, Cross, Tartan or Gradient for fills; Satin, Zig-zag, S-stitch or Blanket for satins; running stitch, ripple, stem or motif for lines; appliqué; and manual or imported stitches. Changing it keeps the shape.
- **Preview**: a small stitch preview of the current settings.
- **Defaults**: **Ink/Stitch** resets density, pull compensation and underlay to Ink/Stitch's values. **Custom** appears when any of them differ and hovering it lists what changed. Settings you change by hand are marked, so a fabric preset does not overwrite them.

## Fill

### Fill methods

| Method       | What it sews                                                 | Its own settings                                                                                                                                             |
| ------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Tatami**   | Parallel rows of staggered stitches — the standard flat fill | Density presets, Row spacing, Max stitch, Staggers, Row pattern, Gradient end, Even blend, Pull comp., Sewing order, Skip last, Carving, Underpath, Gap rows |
| **Curved**   | Rows that bend to follow the shape's outline                 | Follow the shape (0–100%), plus the shared row settings                                                                                                      |
| **Contour**  | Concentric rings that echo the outline inwards               | Clockwise, Repeats and bean passes                                                                                                                           |
| **Spiral**   | One continuous spiral with no jump stitches                  | Clockwise, Double spiral, Repeats and bean passes                                                                                                            |
| **Sunburst** | Stitches radiating from a centre point, for petals and eyes  | Centre X and Centre Y                                                                                                                                        |
| **Maze**     | One continuous maze-like line for even texture without jumps | Spacing and Max stitch, with a wider range than other fills                                                                                                  |
| **Stipple**  | A free-flowing quilting line for a light, soft fill          | Spacing and Max stitch, with a wider range                                                                                                                   |
| **Meander**  | A continuous quilting line around a pattern                  | Pattern, Scale, Height, Smoothness, Zig-zag and its width, Clip to shape, Variation                                                                          |
| **Guided**   | Rows that follow a guide line you bend on the canvas         | Rows (Copies, Parallel or Around), Guide reset                                                                                                               |
| **Circular** | A round spiral centred on a draggable point                  | Centre X and Centre Y, Repeats and bean passes                                                                                                               |
| **Cross**    | A grid of crosses for a hand-embroidered texture             | Cell, Cell height, Coverage, Stitches, Dense, Split longer, Cross order                                                                                      |
| **Tartan**   | A woven multi-colour plaid in a diagonal ribbed weave        | The stripes and weave in the Tartan section; see [Fills](Drawing-and-Stitch-Types.md#fills)                                                                  |
| **Gradient** | Two or more thread colours blended across the shape          | The colours and direction in the Gradient section; see [Gradients](Threads-and-Colours.md#gradients)                                                         |
| **Flow**     | Rows following a picture's shading and contours              | Only for fills made by Auto-digitize with Flow; see [Auto-digitize](Auto-Digitize.md)                                                                        |

### Shared fill settings

| Setting                                 | What it does                                                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Density**                             | Quick row-spacing presets for tatami: Light (0.40 mm), Normal (0.25 mm) and Dense (0.20 mm). Shows only while the spacing still matches one.                        |
| **Angle**                               | Stitch direction in degrees. It changes the sheen and the direction the fabric pulls. Hidden for Maze, Stipple, Guided and Circular, which set their own direction. |
| **Row spacing** (tatami) or **Spacing** | Distance between neighbouring rows or passes. Lower is denser and stiffer.                                                                                          |
| **Max stitch**                          | Longest single stitch before the needle drops again, so thread stays flat and does not snag.                                                                        |
| **Staggers**                            | How many rows to shift needle drops across before the pattern repeats; prevents a visible ridge down the fill.                                                      |
| **Row pattern**                         | A repeating cycle of stitch lengths and row offsets, for long-short and textured fills. It replaces **Staggers** while offsets are set.                             |
| **Random length**                       | Varies stitch length by a percentage for a less mechanical look, with **Shuffle** for a new variation.                                                              |
| **Gradient end**                        | Row spacing at the far end of the shape, for a density change across the fill. 0 turns it off.                                                                      |
| **Even blend**                          | With a Gradient end, varies density rather than spacing so two opposite layers add up evenly.                                                                       |
| **Pull comp.**                          | Extends each row at both ends by a fixed distance and a percentage of its length, countering fabric pull. Starts at the fabric's each-side value (Design ▸ Fabric & thread). |
| **Travel stitch**                       | Length of hidden running stitches that travel inside the shape between sections.                                                                                    |
| **Underpath**                           | Tatami only: travel inside the shape under rows sewn later instead of along the outline.                                                                            |
| **Gap rows**                            | Tatami only: extra rows past the end of each section, so no gap opens on stretchy fabric. Always an even number.                                                    |
| **Sewing order**                        | Tatami rows sew **One way** from the top, **Centre out** to both sides, or **Ink/Stitch** for the least travel.                                                     |
| **Skip last**                           | Leaves out the last stitch of every row, beside the next row's first stitch, reducing bulk at the edges.                                                            |
| **Carving**                             | Lines needle penetrations into a pattern — Diamonds, Waves, Chevrons, Bricks or Circles — with a size.                                                              |
| **Repeats** and **bean**                | Sew the path several times, with optional back-and-forth bean passes on every stitch. Used by Contour, Spiral, Circular and Meander.                                |
| **Double spiral**                       | Spiral only: inwards on every other ring and back outwards on the rest, ending beside the start.                                                                    |
| **Clockwise**                           | Contour and Spiral: which way the rings run round the shape.                                                                                                        |
| **Centre X / Centre Y**                 | Sunburst and Circular: where the centre sits inside the shape, from 0 (the edge) to 0.5 (the middle) to 1.                                                          |
| **Cross order**                         | Cross only: whether `\` or `/` sews first, and how many thread passes (1×, 3× or 5×) make each cross.                                                               |

### Fill underlay

Underlay steadies the fabric before the top fill. **Auto** chooses from the shape's size and the fabric; **None**, **Light** (1.2 mm spacing), **Standard** (0.75 mm) and **Heavy** (0.5 mm) are fixed presets.

| Setting           | What it does                                                                                          |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| **Edge run**      | A running stitch just inside the outline first, keeping the fill's border crisp.                      |
| **Cross-hatch**   | Two passes crossing at ±45° to the underlay angle, for soft, stretchy or pile fabrics.                |
| **Skip last**     | Leaves out the last underlay stitch of every row to reduce build-up at the edges.                     |
| **Stitch length** | Length of each underlay stitch; longer stitches lie flatter beneath the fill.                         |
| **Angle (rel.)**  | Underlay angle relative to the fill. A space-separated list such as `30 90 150` makes several passes. |
| **Spacing**       | Distance between underlay rows, usually wider than the top fill to add support without bulk.          |
| **Inset**         | Keeps the underlay this far inside the outline so it stays hidden.                                    |

## Satin

A satin column's geometry sets its width; a single-path satin, and a satin border with several paths, also has a **Width** or **Thickness** slider. The rest controls the stitches across it.

| Setting                             | What it does                                                                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Density**                         | Spacing presets: Open (0.6 mm), Normal (0.4 mm) and Dense (0.3 mm).                                                                       |
| **Spacing**                         | Distance between side-to-side satin stitches; lower is denser and glossier.                                                               |
| **Pull comp.** and **Pull comp. %** | Add the fixed distance across the satin, half on each side, and a share of the width, countering fabric pull. Starts at the fabric's value.                   |
| **Split longer**                    | Splits stitches longer than this into parts so wide columns lie flat. 0 turns it off.                                                     |
| **Short stitch**                    | On tight inner curves, shortens every other stitch by a percentage when neighbouring needle drops are closer than the distance threshold. |
| **Push comp.**                      | Pulls the column's ends inwards slightly, since satin pushes the fabric outwards where it starts and ends.                                |
| **Bisatin**                         | Sews a wide cover as two half-width columns, out to the far end and back.                                                                 |
| **Split pattern**                   | Even, Simple, Stagger 3, Stagger 4 or Random placement of split points.                                                                   |
| **Split jitter**                    | Shifts split points, or varies split stitch length in Random, by a percentage.                                                            |
| **Texture**                         | Randomly widens or narrows stitches for a hand-stitched look; **Shuffle** makes a new variation.                                          |
| **Direction**                       | Guides drawn across the column that steer the stitch angle.                                                                               |
| **Sides**                           | **Centre line** keeps one line with a width; **Two sides** shapes each rail on its own with the Node tool; **One band per outline** sews a separate band on each loop. |
| **Loops**                           | For a two-sided satin with two or more closed loops, **One band each** sews a separate satin band on every loop instead of one column between them.                   |
| **Reverse**                         | Sews from the opposite end.                                                                                                               |
| **Swap rails**                      | Swaps left and right if stitches start on the wrong side.                                                                                 |
| **Rail direction**                  | Auto detects a rail drawn backwards (which twists the satin), or you can set it by hand.                                                  |
| **Colour stripes**                  | Splits the column into stripes of different threads.                                                                                      |

### Satin underlay

The presets are **Auto**, **None**, **Centre** (a centre walk for narrow columns), **Edges** (a contour for crisp edges) and **Full** (contour and zig-zag for wide, raised columns).

| Setting                           | What it does                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------------ |
| **Centre walk**                   | A running stitch down the middle; it anchors narrow satins under 2.5 mm.             |
| **Walk**                          | How many passes along the column, and where across its width (50% is the centre).    |
| **Run length**                    | Stitch length of the centre walk and contour underlay.                               |
| **Contour**                       | Running stitches along both inside edges, keeping satin borders crisp.               |
| **Contour inset**                 | How far inside the edges the contour runs.                                           |
| **Zig-zag**                       | Wide zig-zag stitches beneath the satin, adding loft and stability to wider columns. |
| **Zig-zag spacing** and **inset** | Distance between zig-zag underlay stitches and how far inside the edges they sit.    |
| **Zig-zag split**                 | Splits long zig-zag underlay stitches so they lie flat.                              |
| **3D**                            | **Relief** can be **None**, **Over 3D foam** or **Layered**; see below.              |

### 3D

**Relief** raises a satin off the fabric.

- **Over 3D foam**: the machine stops first so you lay a sheet of foam. There is no fill underlay; a straight-stitch contour (and a centre walk from 4 mm), a denser satin and caps on open ends (T, L and E shapes) hold it. Sew it last. **Contour passes** (1 or 2) perforates the foam so the excess tears away cleanly, **Denser by** divides the satin spacing on the foam (1.45 is a starting point), and **Caps** turns the end caps on or off.
- **Layered**: inner layers built from the column itself — a core over its underlay, then wider layers, then the column on top, with edges staggered so no stitch falls within 0.3 mm of the layer below. **Inner layers** is 2 to 4, **Core zig-zag** sets the core underlay spacing (wider is higher), **Step** is how much narrower each inner layer is on both sides together (at least 0.6 mm), and **Inner thread** can use a different thread underneath, for example polyester under a metallic top.

### Other satin methods

**Zig-zag**, **S-stitch** and **Blanket** use the same spacing, pull compensation, split, short-stitch and underlay settings; the stitch shape comes from the method and the column. A running stitch sewn as a zig-zag line is different: it has **Width**, **Spacing**, **Angle**, **Pull comp.** and **Repeats** under [Running stitch](#running-stitch).

## Running stitch

| Setting                      | What it does                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Stitch**                   | Length presets: Fine (1.5 mm), Normal (2.5 mm) and Long (3.5 mm).                                                         |
| **Length**                   | Target length of each stitch along the path.                                                                              |
| **Tolerance**                | How closely stitches follow curves; smaller values shorten stitches on tight bends.                                       |
| **Repeats**                  | Passes along the path; 2 sews there and back.                                                                             |
| **Bean repeats**             | Extra back-and-forth passes on every stitch: 2 is a triple stitch, 4 is 5-ply.                                            |
| **Lengths**                  | A cycle of lengths such as `4 2` for long-short, in the **Length pattern & texture** section.                             |
| **Bean pattern**             | A cycle of bean passes per stitch, such as `0 1` for alternating single and triple.                                       |
| **Random length**            | Varies length along the line.                                                                                             |
| **Rope width**               | For a stem stitch: how far the slanted stitches step across the line.                                                     |
| **Motif** and **Motif size** | A decorative stitch repeated along an open line, and the length of one repeat.                                            |
| **Zig-zag line**             | A line sewn as a zig-zag: **Width**, **Spacing**, **Angle**, **Pull comp.** and **Repeats** replace the running settings. |
| **Cutwork**                  | Splits a line into knife-cut pieces; see [Cutwork](Production-Tools.md#cutwork).                                          |

### Ripple

Ripple repeats shrinking copies of a closed shape inwards, or rows back and forth along an open line.

| Setting                                                            | What it does                                                                                         |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| **Lines**                                                          | A fixed number of ripples, or as many as fit at a minimum distance apart.                            |
| **Inner size**                                                     | Size of the innermost ripple relative to the outline; 0 shrinks to the centre.                       |
| **Spacing**                                                        | Distance between neighbouring copies.                                                                |
| **Spread**                                                         | Bunches ripples towards one end (above 1) or the other (below 1); the switch reverses the direction. |
| **Skip**                                                           | Leaves out this many ripples at the start and end.                                                   |
| **Twist**                                                          | Total rotation from the first ripple to the last.                                                    |
| **Reverse**                                                        | Starts at the centre or the farthest copy instead of the outline.                                    |
| **Back and forth**, **Joins**, **Staggers** and **Towards target** | How copies connect at their ends, and how needle points shift from line to line.                     |
| **Guide**                                                          | Scales, turns and spaces copies along a guide line; **Copies at** chooses where they sit.            |
| **Grid**                                                           | Cross-lines between ripples at a spacing, sewn first or last.                                        |

## Appliqué

Appliqué is sewn in stages, each with its own section. **Free edge** skips the tack-down: a placement line 5 mm inside the edge, one stop to glue the fabric on, then the cover.

| Stage         | Settings                                                                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Placement** | **Stitch length** and **Inset** — how far inside the edge the placement line sits, typically 1–1.5 mm.                                   |
| **Tack-down** | **Stitch**, **Inset**, **Width** and **Spacing** — the stitch that holds the fabric before you trim it.                                  |
| **Cover**     | **Stitch**, **Width**, **Spacing**, **Offset**, **Pull comp.**, **Underlay** and **Flip prongs** — the final edge that seals the fabric. Pull comp. starts at the fabric's satin value. |

**Machine stops** adds stops so you can trim, change thread or remove a hoop. See [Appliqué](Production-Tools.md) for the workflow.

## Manual and imported stitches

- **Manual**: the stitches are exactly as drawn; **Split longer** breaks any stitch longer than the set length.
- **Imported**: machine stitches keep their original needle points; **Split longer** and **Bean pattern** can adjust them without re-digitizing.

## Related

- [Drawing and stitch types](Drawing-and-Stitch-Types.md) — which stitch to use for what.
- [Properties panel](Reference-Panels.md#selection-tab) — the panel around these controls.
- [Fabric and thread](Production-Tools.md#fabric-and-thread) — how the fabric changes underlay, density and pull compensation.
- [Gradients](Threads-and-Colours.md#gradients), [Auto-digitize](Auto-Digitize.md) and [Production tools](Production-Tools.md) — the larger sections these settings feed.
