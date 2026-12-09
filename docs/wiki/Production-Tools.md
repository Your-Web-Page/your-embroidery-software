# Production tools

These are the tools that take a design from "looks nice" to "sews nicely": fabric settings, appliqué, knockdown, basting, trimming the stitch count, and testing.

## Fabric and thread

Choose your fabric in the title bar or under **Design ▸ Fabric & thread**. The choices are Cotton, Polyester, Denim, Knit / Jersey, Piqué / Polo, Fleece, Towel / Terry, Organza / Sheer, Silk / Satin, Canvas, Leather / Vinyl, Felt and Cap / Structured. The fabric sets the density and underlay of the whole design, and the **pull compensation** new satins, appliqués and fills start from. The starting values are Wilcom EmbroideryStudio's, on each side: 0.20 mm for cotton and drills (0.40 mm across a satin), 0.35 mm for T-shirts (0.70 mm across), 0.40 mm for fleece and jumpers (0.80 mm across); the other fabrics take the usual digitizing ranges for their stretch and pile (piqué 0.35, towel 0.45, organza and silk 0.15, leather and vinyl none). A satin's **Pull comp.** is both sides together, so it starts at twice the each-side value; a fill gets the each-side value on each side. Adjust it under **Pull comp.** in the same panel: it is saved with the design and put on every satin, appliqué cover and fill at once, while values you set by hand stay. New fills get **automatic underlay**, unlike Ink/Stitch, which puts a full underlay under every fill: none in a fill too narrow for one (under 2.5 mm), only an edge run under 8 mm, the full underlay above that (the widths shift a little on stretchy and delicate fabrics). On a test design that saved 17 % of the stitches and a quarter of the needle drops in over-dense spots. The **Ink/Stitch defaults** button in a fill's settings puts Ink/Stitch's underlay back.

If you'd rather start from ready-made numbers, choose a **Preset** under **Design ▸ Fabric & thread**. It sets what new satins and fills start with on the chosen fabric:

| Preset                   | What new objects get                                                                                                                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fabric defaults** (default) | The fabric's starting pull compensation (above), and Ink/Stitch's other values                                                                                                                                                                                                                                                         |
| **Yes**                  | Yes's earlier values: centre-walk and automatic underlay on satins, tatami rows 0.4 mm apart, with its own pull compensation (0.2 mm across satins plus more on stretchy and pile fabrics)                                                                                                                                                                                                             |
| **NOVAstitch**           | The presets of the [NOVAstitch Designer](https://github.com/effepol/NOVAstitch-designer) fork: 1 mm pull compensation on knit and piqué and 0.5 mm on fleece, none on the others; fills reaching 0.4 mm under their neighbours on stretchy fabrics and caps, 0.2 mm on the others; contour underlay 0.5 mm in on satins 2 mm wide and wider |

The panel says in a line what the preset does on your fabric. Objects already in the design keep their settings, except their pull compensation: changing the fabric puts the new fabric's value on the satins, appliqué covers and fills that aren't set by hand; if you set the design's own **Pull comp.** it stays until you reset it. After you change the preset, or the fabric while a preset is on, the panel offers to **update** the satins, appliqués and fills already there, in one undo step. A fabric calibration sets the starting pull compensation unless the design's own **Pull comp.** value is set; its expand adds to the NOVAstitch overlap.

**Values you set by hand stay.** When you change a setting a preset looks after (pull and push compensation, underlay, row spacing, stitch length) in an object's stitch settings, on the context bar or with the spacing handle on the canvas, Yes remembers it. **Update, keep mine** then leaves it as it is and says how many such values it kept; **Update mine too** puts the new values on those as well. Calibrating with _Also update the objects in this design_ keeps them the same way. While a preset is on, a small dot after a setting's name shows a value you set that differs from the preset's: hover it and click to go back to the preset's value. Under the stitch defaults, _2 values set by hand · Reset_ puts all of an object's back at once. Undo brings them back. Designs saved by earlier versions of Yes have no record of what was set by hand, so in those the preset updates every value, as before.

Pick the **thread** weight too (No. 75 down to No. 12). Yes then recommends a **backing**, a **topping**, a **needle**, and the **smallest text** that will stitch cleanly. The recommendations come from stabiliser, needle and thread makers' guides, and the panel notes where the makers disagree.

## Machine and stitch-out

The **Design** tab's _Machine_ section has presets for Baby Lock, Bernina, Brother, Janome, Pfaff / Viking, Singer and commercial machines. **Stitch-out** sets:

- tie-in / tie-off and the start and end locks
- _Trim jumps over_ (the length at which jumps are trimmed, see [Where it trims](#where-it-trims))
- the minimum and maximum stitch length. A stitch shorter than the minimum is left out where the stitch on still runs along the path. In a running stitch that includes a short stitch at a turn, when leaving it out cuts the corner by 0.25 mm at most: a finely jagged line loses its steps, a real corner stays. Ink/Stitch's default minimum, 0.1 mm, leaves almost every stitch in; 0.3–0.5 mm suits machines that break thread on tiny stitches. Fills and satins keep their turns whatever the minimum: a fill's step to its next row and a satin's edge.

**Time estimates** work out the sewing time from your machine's speed.

### Where it trims

Yes follows the usual machine-embroidery conventions:

- **Gaps longer than _Trim jumps over_** (3 mm to start) are tied off, trimmed, jumped and tied in again, in that order. You can change the length for the whole design, or for a single object under its stitch options. With **Hide travel** on (see [Stitch processing](#stitch-processing)), a gap of up to 12 mm that later stitching covers all along is sewn across underneath instead.
- **A shorter gap** is sewn straight across only when later stitching covers it. A connecting thread that would show is always trimmed, however short it is. That goes for the gap to the next object and for gaps inside one object, such as between two whiskers drawn as one object or between the parts of a fill. Only a gap under 1 mm is sewn through, because it's no thread of its own: it lies within the stitching, and a trim's lock stitches would only leave a knot there. To sew a gap through anyway, raise the object's **Min. jump** above it, or choose **Sew** after the object.
- **A colour change** is tied off but not trimmed first: the machine cuts the thread itself when it changes colour.
- **Stops** (appliqué steps) and the end of the design are tied off and trimmed.
- **Inside a fill**, travel runs under stitching still to come or along sewn rows. Where a part is walled in by rows already sewn, the thread is trimmed rather than left on top of the finished rows.

### Choosing it yourself: Trim, Jump or Sew

**Selection ▸ Commands ▸ After it** sets what happens between an object and the next one:

- **Auto**: as above. The line under it says what Yes does there now, for example _trimmed (12.3 mm gap)_. **Min. jump** shows only here, because it only changes what Automatic does.
- **Trim**: locked and trimmed, whatever the distance (the Ink/Stitch _trim after_ command).
- **Jump**: locked, then a jump without a trim. Use it when a later object covers the jump, or when you'd rather snip by hand than wait for the trim.
- **Sew**: sewn straight through in running stitches of 2.5 mm at most, with no locks and no trim, however far apart the objects are. Use it for a connection that a later object will cover. If nothing covers it, the Issues panel warns you and offers to trim instead.

A colour change, and _Stop after_, always win.

With **View ▸ Show ▸ Jump stitches** on, you can also click the line between two objects on the canvas to choose; hold <kbd>Shift</kbd> to select the object underneath instead. Right-click an object (on the canvas or in Layers) for the same choices under **After it**. In Layers, a small mark shows every trim, jump, sew or stop you chose by hand, and clicking the mark opens the menu. With **Sewing details** on (the button at the top of the Layers panel), every object shows what the plan does after it, chosen by hand or not, next to its stitch count, its lock stitches and its stop.

### What your machine cuts

A trim command asks the machine to cut; whether it does depends on its thread cutter. Set it under **Design ▸ Machine ▸ Stitch-out ▸ Thread cutter**:

- **Cuts every trim**: most multi-needle and commercial machines.
- **Cuts longer jumps only**: Brother and Baby Lock home machines cut a jump only when it is longer than their _jump stitch trimming_ length (5 mm by default, 5 to 50 mm). Their machine presets set this for you.
- **None: snip by hand**: machines without a cutter.

The jumps your machine won't cut stay on the fabric, and so does a jump without a trim (**Jump** after an object, or one in an imported design) unless the machine cuts long jumps by itself. Yes draws these jump threads as thread: dashed in the thread's colour in the stitch view, and as real thread in the realistic view and the stitch-out. **Finished piece** (<kbd>4</kbd>) shows the piece with them snipped off. The export dialog counts them, and the job sheet lists them under _Snip by hand_.

Turn on **View ▸ Show ▸ Jump stitches** to check the trims: the jumps the machine cuts show as dashed lines over all the stitching, a small triangle marks every cut, and a ring marks where the jump lands. Marks in amber are trims your machine leaves uncut. The vector view shows every jump this way too.

## Stitch processing

Under **Design ▸ Stitch processing**:

- **Basting**, **Knockdown**: see below.
- **Avoid holes** (on by default) keeps a fill's travel stitches off the needle holes the same fill made before. Travel runs through a narrow part of a shape again and again, and without it the needle goes down in the same holes each time, which tears the fabric and breaks needles. Travel stitches that would land on an old hole are left out where the stitch on stays on the route, or moved along the route by a fraction of a millimetre. Rows, underlay and satins don't change. Switch it off to sew every travel stitch exactly where the route puts it.
- **Hide travel** (on by default): a gap to the next object of up to 12 mm that what is sewn later covers all along is sewn straight across in running stitches of 2.5 mm, instead of being tied off, trimmed and tied in again. The travel ends up under the stitching: fewer trims and shorter sewing. Switch it off to tie off and trim there instead.

## Hidden stitching

Where an object is sewn on top of another, the stitching underneath is never seen, but it still adds bulk, needle holes and sewing time. **Design ▸ Hidden stitching** (the switch in its title, or **Stitch ▸ Remove hidden stitching**) leaves it out. Nothing is destructive: your shapes stay as drawn, and the stitches come back as soon as you change your mind.

- **The readout** shows how many stitches it saves and how many objects it cuts. **Show on canvas** hatches what is left out, right on the design.
- **Overlap ▸ Under the top**: how far a cut fill still reaches under the object on top, so no gap opens when the fabric pulls. Digitizers use about 0.3–0.5 mm on stable fabrics and 0.8–1.0 mm on knits; Yes suggests a value for the design's fabric.
- **What hides stitching**:
  - **Narrowest**: an object only hides what's under it where it is at least this wide. Outlines, thin borders and narrow satins leave the fill under them whole (1.5 mm by default).
  - **Rows up to**: fills and satins with rows further apart than this are open and show what's under them (1 mm by default).
  - **Textures**: stipple, meander, Hilbert and cross-stitch fills leave fabric showing, so by default they don't hide anything.
  - **Appliqué fabric**: the fabric of an appliqué hides what's under it. Its placement, tack-down and cover stitches are never cut.
  - The colours of one gradient or tartan never hide each other, and a colour blend (or any fill whose rows open up towards one end) never hides what's under it.
- **What is removed**: fills, always. **Running stitch** cuts lines under a cover too, reaching the overlap under it. **Underlay ▸ Kept** sews the cut fill's whole underlay, so the fabric under the object on top stays steady. **Smallest piece** leaves out pieces the cut leaves too small to be worth a jump and a trim, and doesn't cut holes that small. Only what the cut makes is tidied this way: a narrow tip or a small part of the shape as you drew it always stays, and an object nothing covers keeps every stitch.
- **Objects** lists every object that loses stitches, most first. Click one to select it, or the tick to let it keep its stitches. Objects set by hand are listed under it.

![Hidden stitching, with what is left out hatched on the canvas](images/hidden-stitching.webp)

Each object has its own **Selection ▸ Hidden stitching** section: **Hides** (Auto, Always or Never) decides whether stitching under it is left out, with a line explaining what Auto does for this object, and **Keep its stitches** sews it whole even where something hides it. The section also says how many of its stitches are left out. These settings are kept in Yes files and in SVG.

- **Basting** sews a temporary tacking line that holds the fabric to the backing: **Box around the design** or **Following the design**, with its own distance and stitch length.
- **Knockdown** puts a light layer of stitches under the design, so it doesn't sink into towels, fleece or velvet. Click **Edit…** (or **Stitch ▸ Knockdown…**) to set it up for the whole design or just the selection.

## Appliqué

Select a shape and choose **Stitch ▸ Make appliqué** (or the **Appliqué** stitch type). The machine then sews it in three steps, with stops in between:

1. **Placement line**: shows where to lay the fabric patch. It runs 1.25 mm inside the edge, so the patch covers it.
2. **Tack-down**: a running stitch 2 mm inside the edge that holds the patch in place after you've laid it.
3. **Cover**: a 4.5 mm satin (or blanket stitch) over the raw edge, wide enough to hide the tack-down.

These starting values follow the Punch digitizing book. Appliqués made in earlier versions keep the values they had. Switch on **Free edge** for a patch you glue on instead: the placement line moves 5 mm inside, there is no tack-down, and the machine stops once for the glue and the fabric before the cover.

The _Machine stops_ row controls where the machine pauses so you can place and trim the fabric. **Path ▸ Outlines & offsets…** is handy for making appliqué and patch borders around any selection.

## Optimise

Click **Optimise** in the title bar (or **Stitch ▸ Optimise stitch order**). Yes reorders the objects to cut colour changes and travel, without changing which object ends up on top. A message tells you how the colour changes, the trims and the length of the jumps changed (for example "Optimised: colour changes 13 → 11, trims 1 → 3, jumps 572 → 608 mm, 1 end point moved").

The arrow beside **Optimise** opens what it may change. Every step can be switched off, and Yes remembers your choice for the next design:

- **Group colours**: sews each thread's objects together, for fewer colour changes. Off: the colour blocks stay as they are, and only the order inside each block changes.
- **Shortest way**: within a thread, the next object is the one the needle reaches soonest, for shorter jumps and fewer trims.
- **Centre out**: the middle of the design first, then outwards, so the fabric is pushed towards the edges instead of bunching up; on caps also from the bottom up, brim first. It's on by default on caps and on fabrics that stretch (knit, piqué, fleece, towel).
- **Outlines with their shape**: sews each outline (a running stitch or satin that goes round a fill) right after its fill, before the fabric can shift, so the outline lands on the edge. It costs colour changes, so it's on by default only on fabrics that stretch (knit, piqué, fleece, towel, organza).
- **3D foam last**: moves satins over 3D foam as late as the stacking allows, because anything sewn after the foam flattens it.
- **End points**: each object ends on the side towards the next one in its thread, when that saves more than 1 mm of travel. On a stretchy fabric, a fill with both its start and end set keeps them, because they decide which way its rows push the fabric.
- **Reset moved connections**: a **Sew** or **Jump** you chose by hand goes back to **Automatic** when the object sewn next changes, so a connection doesn't stretch to an object it wasn't meant for. A **Trim** stays.
- **Move locked objects**: off by default, so locked objects keep their place in the sewing order and the objects before and after them are optimised separately.
- **Only the selection**: only the selected objects move, among their neighbours in the sewing order.

A layered 3D satin starts in its inner thread, so Yes sews it after the other objects in that thread, and its top thread carries on from there. Colour changes cost far more time than a few centimetres of travel, so grouping colours can add a trim or a longer jump.

Related commands:

- **Stitch ▸ Clean up tiny objects** removes leftovers too small to stitch.
- **Path ▸ Route** auto-routes running stitches and satin columns into continuous paths, and can turn jumps into running stitch.
- **Object ▸ Stitch order** moves the selection earlier or later (<kbd>Ctrl</kbd>+<kbd>[</kbd> / <kbd>Ctrl</kbd>+<kbd>]</kbd>).

### Calibrate a fabric

The presets are starting points. How much the thread pulls also depends on your backing, how tightly you hoop and your machine. To match your own setup, click the ruler button next to the fabric (or choose **Stitch ▸ Calibrate fabric…**):

1. **Sew the swatch.** Download a 100 × 100 mm file in your machine's format and sew it the way you always do. It has two fill discs (rows across, rows up and down) and two satin bars (lying, standing), each labelled A to D in running stitch, and no pull compensation of its own. The panel shows the backing, topping and needle the fabric preset suggests.
2. **Measure it.** Measure each piece along its stitches and across them, to a tenth of a millimetre. The diagram points at the size you're typing, and each field shows how far it is from the drawn size. One disc and one bar are enough; all four make the numbers more reliable.
3. **Save.** Yes works out the satin pull compensation and how far the column ends are pulled in, and for fills the pull compensation and how much smaller (or larger) the shape is stitched. It explains each number and notes anything odd, like a fabric that gives more in one direction or a measurement far from the drawing.

![Measuring the calibration swatch](images/calibrate.webp)

The calibration is saved for that fabric on this device. New satins and fills on it start from your numbers, and you can still change them per object. Objects already in a design keep theirs, unless you tick **Also update the objects in this design** (one undo step). A calibrated fabric shows a filled ruler button; **Standard numbers** in the dialog forgets the calibration.

## Test swatches

Not sure which density or pull compensation suits your fabric? Select an object and choose **Stitch ▸ Test swatches…**. Pick a setting, such as row spacing (density), stitch length, pull compensation or angle. Then set a start value, a step and a grid. Yes makes copies of the object in a grid, one value per copy, each named after its value. Sew it once and keep the best.

![Test swatches](images/swatches.webp)

## Many patches in one hoop

To sew several copies of a patch or badge at once, select the whole design and choose **Object ▸ Repeat…**, then **Grid**. Set the rows, the columns and the gap between the pieces. The selection stays where it is as the first piece, top left, and **Centre in hoop** moves the whole grid into the middle. The preview shows the hoop and numbers the pieces in their sewing order: **Row by row**, or **Serpentine**, which comes back along every second row for shorter jumps.

**One at a time** sews each colour on every piece before the next colour, so six badges sewn in five colour blocks need four colour changes, not twenty-nine. Each colour is only grouped across the pieces where it comes next in the design, so every piece keeps its own layering: an outline sewn over a fill stays on top. **Piece by piece** finishes each piece before the next. The footer shows the colour changes for the choice you've made. The copies are ordinary objects of their own.

## Bigger than the frame

**Object ▸ Divide for hoops…** cuts a design that is bigger than the hoop into sections along a grid of seams, groups each section (_Hoop 1 · top left_ …), moves the sections apart with a gap between them, and stitches two small registration crosses on each side of every seam, at the ends of that side and in the gap. The dialog warns if a satin or line crosses a seam and would stay whole, and keeps **Divide** disabled until you cut it with the **Cutter** (<kbd>C</kbd>). The crosses line the next hoop up and show which way it is off. Sew the sections hoop by hoop, lining the next hoop up on the crosses the last one sewed. **File ▸ Export each group as ZIP…** gives you one DST per section for the machine (one group is enough; loose objects go in an `Ungrouped` file).

If the design should fit one hooping instead, **Object ▸ Scale to fit hoop** shrinks it in proportion until it fits the frame and centres it; it never makes a design bigger, and locked or hidden objects stay where they are.

## Cutwork

For machines with cutwork needles, **Path ▸ Cutwork segmentation** splits running stitches by angle, one range per needle. Running stitches also get a **Cutwork** section where you set each needle's angle range.

## Before you export

- **Issues** (left panel, or **Stitch ▸ Troubleshoot…**) lists anything that could go wrong on the machine. Among them: lines lying on top of each other (a stroke imported twice, a piece drawn over another, a line running back over itself), which sew the thread twice and look heavier. The fix deletes a line that lies wholly on another, or cuts out just the doubled stretch.
- Issues also reads the stitches themselves. **Needle holes pile up** marks a spot where the needle goes down more often than the fabric takes (17 times per mm² on cotton, fewer on silk, knits and leather), names the object and says what causes it: an underlay too heavy for a narrow fill (with a fix), lock stitches, the edges of two fills meeting, or a fill's travel running along the same stretch again and again.
- **Underlay in narrow fills** (a warning) collects the fills narrower than 2.5 mm (2 mm on stretchy fabrics, 3 mm on silk and leather) that sew an underlay set by hand: it can't sit under rows that short and only adds needle holes along both edges. **Lighter underlay for narrow fills** (a suggestion) collects the fills under 8 mm (6 mm, 12 mm) with a full underlay, where an edge run is enough. Each fix switches all of them to automatic underlay in one step. The width is the largest circle that fits inside the shape, the same measure automatic underlay uses. **Many short stitches** marks a line or satin where at least a fifth of the stitches are under 0.5 mm: a path that turns at every point, as a traced or jagged outline does. Fills aren't counted there, because every fill steps a fraction of a millimetre from one row to the next.
- **Too dense for the fabric** marks a place where the thread lies in more layers, or the needle goes down more often, than the fabric takes: the places the density map shows in red, the largest one of each object (at most six; a smaller place is left to the map, and the last entry says how many more there are). It names the objects there and says whether they lie on top of each other or meet at their edges. Where fills lie on top of each other and Remove hidden stitching is off, the fix turns it on: it leaves out the stitches the objects on top cover. Fills that only meet at their edges get no fix, because removing hidden stitching would not thin them out. A place a **Needle holes pile up** warning already marks isn't listed twice.
- **Very dense satin** marks a satin with its spacing under 0.3 mm (the _Dense_ preset), as **Very dense fill** does for rows under 0.2 mm: the stitches pile up, the embroidery turns stiff, and thread and needles can break. The fix sets the standard spacing, 0.4 mm for a satin and 0.25 mm for a fill. Yes already widens the spacing for heavier thread, so the limits are the same for every thread weight. Satins over 3D foam are dense on purpose and aren't marked.
- **Zig-zag underlay only** collects the satins whose underlay, set by hand, is a zig-zag with nothing along the edges. The zig-zag pulls the edges in, so the sides of the satin can come out uneven; the fix adds a contour underlay to all of them. Automatic underlay never sews a zig-zag without one.
- **Rows bunch where the guide bends** marks a guided fill sewn as copies of its guide line where the guide turns so steeply that the rows come closer than three quarters of their spacing (a warning once they're under 0.2 mm). The fix switches it to **Parallel** rows, which keep the same distance all along.
- On fabrics that stretch (knit, piqué, fleece, towel, organza), Issues checks two more things. **Fills sewn towards each other** marks two fills that touch and whose rows both advance towards the edge they share: each pushes the fabric ahead of it, so it bunches up there, puckers, and a gap can open between them. Where the start point decides the direction, the fix starts the later fill at the shared edge, so both push the same way. **Outline sewn apart from its shape** marks an outline with other objects sewn between it and its fill: the fabric shifts in the meantime and the outline can land beside the edge. The fix sews it right after its fill, unless something sewn in between lies under the outline.
- The **Density map** (<kbd>Shift</kbd>+<kbd>D</kbd>) shows where stitches pile up.
- **Animate** in the bottom bar opens the stitch-out player without playing it, with the whole design sewn; **Play** sews it out stitch by stitch from the start, so you can check the sew order and the jumps.

### The stitch-out player

The player sits between the canvas and the bottom bar while it's open.

- **Timeline**: one lane per colour block, in sew order, with each block's stitches and machine time next to its thread. Each bar shows where its block falls in the stitch-out: faded where it is still to sew, in the thread colour where it is sewn. Thin ticks mark trims inside a block, and the round marker at the end of a bar is the thread change (or a stop). Click or drag anywhere on the timeline to go to that stitch, or click a thread's name to go to the start of its block. Point at the timeline to see the stitch, the time, the colour and the object there.
- **Objects**: each bar is divided into the objects it sews, in sew order, with their names where there is room (zoom in for more). Click an object to select it; <kbd>Shift</kbd>+click (or <kbd>Ctrl</kbd>+click) adds it to the selection or takes it out, and a double-click moves the needle to where it starts. A drag that starts on an object still scrubs. What you select anywhere else (the layers, the canvas) is ringed on the timeline and scrolled into view, and while the player is paused the canvas outlines it.
- **Colour sequence**: the strip under the ruler shows every block in order, sewn part in full colour.
- **Gradients**: the colours of one gradient are joined by a bracket and marked with the gradient icon.
- **Zoom**: <kbd>Ctrl</kbd>+wheel (or the zoom buttons) zooms the timeline around the pointer, up to 64×; **Fit** shows the whole stitch-out again. While zoomed in, the timeline keeps the needle in view.
- **Counters**: the stitches sewn so far and how far along that is, and the machine time at that point out of the total, with the time left (at the machine's stitches per minute, with its trim and thread-change times from _Design ▸ Machine_).
- **Speed**: _Auto_ sews any design in about twelve seconds, or pick a fixed number of stitches per second.
- **Follow the needle** keeps the needle in view while you're zoomed in.
- The camera button records the same stitch-out as a video. The player remembers its speed, the follow setting and its height (drag its top edge).

Keys: <kbd>←</kbd> <kbd>→</kbd> one stitch, <kbd>Shift</kbd>+<kbd>←</kbd> <kbd>→</kbd> one colour block, <kbd>Home</kbd> <kbd>End</kbd> the start and the end, <kbd>Esc</kbd> closes the player.

![The stitch-out animation](images/stitch-out.webp)
