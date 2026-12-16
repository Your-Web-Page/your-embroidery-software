# Shaping and effects

Change the outline of a shape, add a border or backing, convert between stitch types, combine shapes, reduce jumps and lay out repeat patterns. These tools live under the **Path** and **Object** menus.

![The Roughen effect dialog with a live preview](images/effects.jpg)

![The Roughen effect dialog on a phone](images/mobile-effects.jpg)

## Shape effects

Select one or more shapes and choose **Path ▸ Effects**, then pick an effect. Each effect opens a dialog with a live preview; set its values and click **Apply**.

- **Round corners**: round, scalloped inverted or flat bevelled chamfer corners.
- **Pucker & bloat**: push curves outward into puffs or pull them inwards into points.
- **Zig-zag**: add regular sharp or wavy ridges along the path.
- **Roughen**: add random jagged or wobbly edges for a hand-drawn look.
- **Twist**: swirl the shape more at the centre than at the outer edges.
- **Warp**: bend the shape into an arc, arch, bulge, flag, wave, fish, rise, inflate or squeeze.
- **Simplify**: fit clean curves with fewer anchor points while keeping straight lines and crisp corners.
- **Smooth**: turn sharp corners into flowing curves.
- **Add anchors**: split every segment in half to add points for finer editing or distortion.

## Outlines and offsets

**Path ▸ Outlines & offsets…** creates a border, patch backing or appliqué outline around the selected shapes.

![The Outlines & offsets dialog](images/outline.jpg)

![The Outlines & offsets dialog on a phone](images/mobile-outline.jpg)

Choose the kind: **Run**, **Triple run**, **Satin border**, **Backing fill** or **Appliqué**. Set the **Offset** outside the design (negative values inset inside). A satin border takes a **Thickness** and a **Relief**: flat on the fabric, **Raised** over inner layers, or **Raised over foam**; an appliqué border takes a **Cover width**. **Bridge gaps** closes gaps between separate pieces (up to twice its value) and fills narrow notches so one border wraps around everything; **Outer edge only** skips inner holes such as the insides of letters. Choose the needle, turn on **Sew it first** for backings and appliqué so the new shape sits behind the selection in stitch order instead of on top, and click **Create**.

For a quick satin border on a selection, use **Create ▸ Thickness (satin border)…**. It opens the same outline dialog with a thicker satin edge preset.

## Convert shapes

**Path ▸ Convert** holds the conversions for changing how a shape is built:

- **Fill to satin…**: turns a fill shape into satin columns using cross-lines (rungs); the outline becomes the two outer edges (rails).
- **Fill to centre line…**: traces the centre line of a fill shape as a running stitch or a satin column matching the shape's width.
- **Satin to centre line…**: extracts a running stitch down the middle of a satin column.
- **Satin centre line to rails…**: converts a single-line satin or plain line into two editable outer edges with cross-lines.
- **Zig-zag line to satin…**: converts a line drawn back and forth across a column into a two-rail satin stitch.
- **Patterned satin along a line…**: builds a decorative satin column along a line in pearls, diamonds, squares, triangles, waves or arches.
- **Break apart fill…**: repairs a fill with crossing outlines or stray loops and splits it into separate clean shapes.
- **Remove duplicated points…**: removes anchor points that repeat or sit almost on top of earlier points.
- **Connect lines…**: joins loose line pieces into as few continuous lines as possible, so the machine sews them with fewer jumps and trims.
- **Rebuild shapes from stitches…**: turns imported machine stitches back into editable shapes. See [Files, history and mockups](Files-history-and-mockup.md).

![The Fill to centre line conversion dialog](images/convert.jpg)

![The Fill to centre line conversion dialog on a phone](images/mobile-convert.jpg)

Each conversion opens a dialog with a live preview. Adjust the options, check the result and click **Apply**.

## Node and path commands

The **Path** menu also holds:

- **Join** (`Ctrl+J`): close an open path, or join open paths at their nearest ends.
- **Compound path ▸ Make** (`Ctrl+8`) and **Release**: combine shapes into one object so shapes inside others become holes, or split it apart again.
- **Nodes ▸ Simplify for stitching**: smooth the pixel steps of traced or jagged paths but keep real corners.
- **Nodes ▸ Make all corners sharp**, **Average points** (`Ctrl+Alt+J`) and **Reverse path direction**.
- **Cutwork segmentation**: splits running-stitch outlines by cutting angle so cutwork needles can slice cleanly around fabric openings.
- **Use line as fill guide**: select a fill and an open line together to bend the fill's stitch rows along the line.

## Auto-route and jumps

**Path ▸ Route** reduces jumps and trims between objects.

![The Auto-route satin columns dialog](images/route.jpg)

![The Auto-route running stitch dialog on a phone](images/mobile-route.jpg)

- **Auto-route running stitch…**: joins running lines into a continuous path with fewer jumps. Turn on **Out and back** to sew every line twice, once in each direction, for redwork-style double stitching that ends where it started. Set **Trim** to cut between parts that do not touch.
- **Auto-route satin columns…**: orders satin columns with hidden travel lines underneath so the machine sews across without jumping. Turn on **Keep order** to keep the current sewing order, or **Keep originals** to keep the original columns hidden in Layers for later editing.
- **Jumps to running stitch…**: turns short jump stitches between same-colour objects into neat connecting lines. Set the **Shortest** and **Longest** jump lengths that should become stitches.

## Repeat patterns

**Object ▸ Repeat pattern…** arranges copies of the selection in a ring, a mirror or a grid.

![The Repeat pattern dialog](images/repeat.jpg)

![The Repeat pattern dialog on a phone](images/mobile-repeat.jpg)

Pick a mode: **Wreath** rotates copies evenly around the centre; **Kaleidoscope** rotates copies and adds their mirror images; **Mirror ↔**, **Mirror ↕** and **Mirror 4×** add mirrored copies across the centre; **Grid** lays copies out in rows and columns so several pieces sew in one hooping. Set the number of **Copies**, the **Centre**, **Radius** or **Gap across** and **Gap down**, and the sewing **Order**. Turn on **Centre in hoop** to move the whole layout to the middle of the hoop. The preview shows every piece before you click **Create**.

## Combine shapes

**Object ▸ Combine shapes** merges overlapping shapes: **Unite** joins them into one outline, **Minus front** cuts the upper shapes out of the bottom one, **Intersect** keeps only the overlap, **Exclude** keeps only the areas that do not overlap, and **Divide into regions** splits overlapping shapes so every piece becomes its own object. The **Shape builder** tool (`B`) does the same by dragging across regions on the canvas; hold `Alt` while dragging to delete regions.
