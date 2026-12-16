# Tools and editing

Choose a tool on the left tool rail or with its key. The context bar under the title bar changes to show that tool's options. Select an object to see its settings in **Properties ▸ Selection**.

![A selected object with its stitch options in Properties](images/properties-selection.jpg)

## Drawing and editing tools

| Tool | Key | What it does |
| --- | --- | --- |
| Select | `V` | Pick objects, move, resize, rotate and skew them |
| Pan | `H` or `Space` | Move around the canvas |
| Ruler | `M` | Drag to measure distance and angle in millimetres |
| Edit nodes | `A` | Move, add, delete or smooth shape points and handles |
| Pen | `P` | Draw paths point by point; click for corners, drag for curves |
| Curvature | `U` | Click points and the path curves smoothly through them; double-click a point for a corner |
| Freehand | `F` | Sketch by hand with automatic curve smoothing |
| Satin column | `S` | Draw satin borders and strokes; scroll or press `[` `]` to change the width |
| Stitch direction | `D` | Drag guide lines across a satin or fill to steer the stitch angle |
| Shape | `R` | Draw rectangles, polygons, stars, hearts, arrows and other shapes |
| Ellipse | `E` | Draw ellipses; hold `Shift` for a circle |
| Lettering | `T` | Click to place stitched text |
| Gradient | `G` | Drag across a fill for colour blends, shading or density gradients |
| Shape builder | `B` | Drag across overlapping shapes to merge regions; hold `Alt` to delete |

Press `Esc` to return to **Select** or clear the selection.

## Shape picker

With the **Shape** tool (`R`), click the shape button in the context bar to open the **Shape** picker. It holds rectangles, ellipses, triangles, diamonds, parallelograms, trapezoids, capsules, arches, squircles, polygons, stars, hearts, crosses, arrows, chevrons, lightning bolts, teardrops, crescent moons, gears and more. Pick a shape, then drag on the canvas; hold `Shift` to keep it regular.

![The Shape picker](images/shape-picker.jpg)

![The Shape picker on a phone](images/mobile-shape-picker.jpg)

## Stitch types

Each object has a stitch type. Choose it in the context bar or in **Properties ▸ Selection**:

- **Running stitch**: a line of stitches for outlines and fine details.
- **Satin column**: smooth side-to-side stitches for borders and lettering. Keep satin columns under about 8 mm wide so stitches do not snag.
- **Fill**: rows of stitches that cover an area. Adjust the row spacing, stitch angle and underlay to suit the fabric.

Appliqué, hand-stitch style **Manual** stitches and **No stitch** guide shapes are also available for special work. Select two or more objects to see shared settings and alignment commands. Use **Properties ▸ Selection** to set the exact needle, density, angle, underlay and transform values by hand, or type into the search box to find a setting quickly.

## Stitch styles

Each stitch type has styles. Select an object and open **Properties ▸ Selection**. Click the **Style** button to show the style grid; choose a style and the grid closes.

![The style picker with fill and outline styles open](images/style-grid.jpg)

![The style picker on a phone](images/mobile-style-grid.jpg)

Fill styles include **Tatami**, **Carved**, **Shading**, **Cross**, **Tartan**, **Curved**, **Flow**, **Contour**, **Spiral**, **Sunburst**, **Maze**, **Stipple**, **Meander**, **Guided**, **Circular**, **Gradient** and **Appliqué**. Outline styles include **Run**, **Triple**, **Heavy**, **Stem**, **Motif**, **Ripple**, **Satin**, **Zig-zag**, **S-stitch** and **Blanket**. Use **Add an outline** (or **Add another outline**) to sew a second outline on the same shape, and **Add a fill** to put a fill under an outline. **No stitches (guide)** keeps a shape as a non-stitching guide.

## Stitch options

**Properties ▸ Selection** shows the settings for the stitch type in hand. The **Stitch options** section changes with the type, with a small stitch preview on the style cards above it.

- **Fill**: **Density**, **Angle**, **Follow the shape**, **Max stitch**, **Travel stitch** with **Underpath**, **Pull comp.** and **Underlay** presets. Meander styles add **Pattern**, **Scale**, **Height**, **Smoothness**, **Zig-zag**, **Clip to shape** and **Variation**. Tatami styles add **Row pattern** for alternating stitch lengths and row offsets. **Guided** adds **Rows** and a **Guide** curve you can reset or draw on the canvas; **Contour**, **Spiral** and **Circular** add direction settings such as **Clockwise**.
- **Satin column**: **Density** presets, **Width** (shown as **Thickness** for a satin border), **Spacing**, **Pull comp.**, **Pull comp. %**, **Split longer**, **Short stitch**, **Push comp.**, **Bisatin**, **Split pattern**, **Split jitter**, **Texture**, **Direction** guides, **Sides** and **Loops** rules, **Reverse**, **Swap rails**, **Rail direction**, and **Underlay** options: **Centre walk** with **Walk** and **Run length**, **Contour** with **Contour inset**, and **Zig-zag** with its spacing and inset.
- **Running stitch**: **Stitch** length presets, **Length**, **Tolerance**, **Repeats**, **Bean repeats**, **Length pattern & texture** (alternating **Lengths**, a **Bean pattern** and random length), **Stem** rope width, **Motif** and **Motif size**, and **Ripple** settings. Cutwork outlines add their cutwork settings.
- **Appliqué**: separate **2 · Tack-down** and **3 · Cover** steps (or **2 · Cover** for a free edge), each with its own needle and stitch settings.
- **Manual**: every node is a needle penetration, as in imported machine files. Edit the nodes with the Node tool, set **Split longer** and a **Bean pattern**, or click **rebuild shapes from the stitches…** to trace the stitches back into editable shapes.

When a fabric preset or a calibration is active, a setting you change by hand gets a small dot beside it. Click the dot to go back to the preset or calibrated value. When several settings differ, a line reads **1 value set by hand** (or **2 values set by hand**, and so on) with a **Reset** button. Hand-set values stay when you change the fabric or preset.

### Colour stripes and 3D satin

A satin column can use several colours in stripes across its width. Open **Colour stripes** in **Properties ▸ Selection**, pick the needle for each stripe, set each stripe's width as a proportion (for example 1× and 2× gives a 1:2 split), add stripes with **Stripe**, and set the **Overlap**. Click **Split into stripes** to replace the column with one satin strip per stripe; **Undo** restores the single column.

The **3D** section raises a satin off the fabric. Set **Relief** to **Over 3D foam** (the machine stops first so you can lay a foam sheet, then sews a denser satin) or **Layered** (builds the relief from inner layers under the top column). Raised satin needs enough width; **Issues** warns when a layered satin is too narrow or foam is sewn too early.

## Gradients

The **Gradient** tool (`G`) drags across a single fill to add a gradient. Use **Stitch ▸ Gradient ▸ Colour blending** to fade from the fill colour into a second colour, or **Stitch ▸ Gradient ▸ Density gradient** to fade from dense rows to open spacing. Drag across the shape to set the direction and length of the fade. Select the fill again to adjust the gradient in **Properties ▸ Selection**; with the Gradient tool in hand, its settings also appear in the context bar. Drag the stops or the handles on the canvas to refine the blend.

## Selecting and changing objects

- Click an object to select it. Hold `Shift` to add to the selection, or drag a box around several objects. Hold `Ctrl` while clicking to pick one object inside a group.
- Drag the handles to resize; drag just outside a corner to rotate. Hold `Shift` while dragging to keep proportions or rotate in 15° steps. Hold `Alt` while dragging to drag out a copy.
- Use the arrow keys to nudge, and adjust the steps in **Preferences ▸ Editing**.
- Double-click an object to edit its nodes; double-click lettering to edit its text.
- Use the **Object** menu to align, distribute, rotate, mirror, group, ungroup, break apart, hide, lock, reorder or centre objects, and to combine shapes. **Object ▸ Break apart** opens a group, splits lettering into separate letters (dots and holes stay with their letter), and splits multi-part shapes into their parts. It is also in the right-click menu and the layer row menu; gradient, tartan and colour-blend layers stay together. Use **Path ▸ Convert ▸ Break apart fill…** to repair a fill that crosses itself.
- Use **Edit ▸ Rename selected…** to name one or more selected objects or groups at once: type a **Name**, turn on **Number them** to add sequential numbers from a starting value, check the sewing-order preview, and click **Rename**.

![The Rename selected dialog](images/rename.jpg)

![The Rename selected dialog on a phone](images/mobile-rename.jpg)

- Use **Edit ▸ Clone (linked copy)** (`Alt+D`) to make a copy that follows the original's shape and stitch settings. Edit the original and every clone updates; use **Edit ▸ Unlink clone** to make a clone independent.
- Use **Edit ▸ Stitch properties** to copy stitch settings from one object and paste them onto others, with or without the colour.
- Use **Edit ▸ Select same ▸ Colour** or **Stitch type** to select matching objects.
- Right-click an object or an empty part of the canvas for a short menu of the commands that apply there.

## Canvas guides and overlays

- Click a jump stitch with **View ▸ Show ▸ Jump stitches** turned on to choose **Trim**, **Jump** or **Sew**. Dashed lines show where the needle travels and where the machine cuts.
- Turn on **View ▸ Show ▸ Start and end points** to see numbered pins where each object starts and ends in sewing order. Click a pin to select its object; drag it to move that start or end.
- **Smart guides** snap objects to edges, centres and the hoop while you drag. Change them in **View ▸ Snapping**; hold `Ctrl` while dragging to bypass them. **Snap to points** does the same for Pen and Edit nodes points.
- Use **View ▸ Show ▸ Grid** and **Grid spacing** to show a millimetre grid over the hoop.
- Use **View ▸ Stitch colours** to change how stitch colours are shown, or to dim every other colour for **Only the active colour**.

Effects, outlines, conversions, repeat patterns and shape combining are in the **Path** and **Object** menus; see [Shaping and effects](Shaping-and-effects.md). Stitch processing and hidden stitching settings are described in [Threads, fabric and needles](Threads-Fabric-and-Needles.md).
