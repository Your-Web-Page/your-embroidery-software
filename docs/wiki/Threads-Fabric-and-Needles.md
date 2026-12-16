# Threads, fabric and needles

Set up the design's hoop, fabric, needles and colours in **Properties ▸ Design** and **Machine settings**, then let **Optimise** arrange the sewing order.

![The Design tab with hoop, fabric and stitch processing settings](images/design-tab.jpg)

## Hoop and fabric

Open **Properties ▸ Design**. The **Hoop** section holds the hoop **Preset**, width and height in millimetres, and **Corners**: square, rounded, or round/oval for hoops with curved ends. **Fit to design** makes a custom hoop around the whole design with a 10 mm margin. **Machine settings…** opens the machine dialog, and **Fabric inside** switches the fabric fill on or off in Vector and Stitch views.

The **Fabric** section tunes the design for the material:

- **Fabric**: choose from presets such as Cotton, Polyester, Denim, Knit / Jersey, Piqué / Polo, Fleece, Towel / Terry, Organza / Sheer, Silk / Satin, Canvas, Leather / Vinyl, Felt and Cap. The preset sets stitch density, underlay and starting pull compensation for the whole design, and shows stabiliser and needle advice.
- **Pull comp.**: extra width sewn into satins, appliqué covers and fills so thread pull does not make them narrower than drawn. Click **Use for all** to apply the design's value to every object that differs; values set by hand stay.
- **Preset**: choose the starting values for new objects: **Fabric defaults**, **Yes (older)** or **NOVAstitch**.
- **Thread**: the top thread weight. Higher number = finer thread, and 40 wt is standard. Finer thread stitches denser; heavier thread stitches wider.
- The ruler button beside the fabric opens **Calibrate fabric**. See [Speciality stitching and finishing](Speciality-stitching.md).

When a fabric preset or calibration is active, a setting you change by hand gets a small dot beside it in **Properties ▸ Selection**. Click the dot to go back to the preset or calibrated value; when several settings differ, a line reads **1 value set by hand** (or **2 values set by hand**, and so on) with a **Reset** button. Hand-set values stay when you change the fabric or preset.

Each object also has its own **Pull compensation** and stitch settings in **Properties ▸ Selection**.

## Hidden stitching and stitch processing

**Properties ▸ Design ▸ Hidden stitching** leaves out stitching hidden under objects stacked on top. Turn it on with the switch, then read the summary: it shows how many stitches are saved and how many objects are cut. Set the **Under the top** overlap, what counts as hiding stitching (**Narrowest**, **Rows up to**, **Textures**, **Appliqué fabric**), and what is removed (**Running stitch**, **Underlay**, **Smallest piece**). **Show on canvas** hatches the stitches left out. Each object can override its role in **Properties ▸ Selection ▸ Hidden stitching**: **Hides** (Auto, Always, Never) and **Keep its stitches**.

**Properties ▸ Design ▸ Stitch processing** holds design-wide sewing options:

- **Basting**: **None**, **Box around the design** or **Following the design**, with **Distance** and **Stitch length**.
- **Knockdown**: switch it on or open its settings with **Edit…**.
- **Avoid holes**: fill travel stitches keep off needle holes already made, for less torn fabric and fewer broken needles.
- **Hide travel**: gaps of up to 12 mm to the next object that later stitching covers are sewn across instead of trimmed, for fewer trims. Turn it off to trim them.

## Needles, machine and stitch-out

**Edit ▸ Machine settings…**, the machine button in the title bar, or **Machine settings…** in the Design tab opens the machine dialog.

![Machine settings with machines, hoops and the needle board](images/needles.jpg)

![Machine settings on a phone](images/mobile-needles.jpg)

- Choose a machine under **My machines** or **Bundled**, or click **Add machine** to add your own with its name and number of needles.
- Click **Add or remove hoops…** to add a named hoop with its width, height and shape, or remove one. A machine keeps at least one hoop.
- Use **Add needle** and **Remove needle** to match the needles on the machine.
- The **Needle board** shows the colour in each needle. Click a colour to change it, or use the numbered button to make a needle the default for new parts.
- The **Colours** list maps every colour in the design to a needle and shows its number of parts. Choose another needle and every part of that colour follows it; click a colour to select its parts.

Machines, their hoops and needle boards save to your Yes Cloud account, so the phone and the computer show the same machines. The first device to unlock shares its machines; after that, the copy saved last wins.

With an object selected, **Properties ▸ Selection ▸ Needle** shows the needle buttons for its colour. Pick a needle and every part of that colour moves to it.

The **Machine** section of the Design tab shows the machine's details and **Settings preset**. The **Stitch-out** section holds **Tie-in / tie-off** (with the shape of the start and end locks), **Trim jumps over**, **Thread cutter**, **Min. stitch** and **Max. stitch**. The **DST file** section sets the trim jump count, trim jump size, Wilcom terminator and 512-byte padding for DST exports. **Time estimates** sets the speed, trim time and colour change time used for the sewing time.

## Optimise stitch order

**Optimise** in the title bar reorders objects to reduce colour changes, jumps and trims. Open the menu beside it (**What Optimise may change**) to choose which steps it may take: **Group colours**, **Shortest way**, **Centre out**, **Outlines with their shape**, **3D foam last**, **End points**, **Reset moved connections**, **Move locked objects** and **Only the selection**. Then click **Optimise now** or **Stitch ▸ Optimise stitch order**. The ticks are kept across designs. Overlapping objects always keep their stacking.

On a phone, search **Optimise** in the command palette to find **Optimise stitch order** and the same **What Optimise may change** ticks.

![The What Optimise may change menu](images/optimise.jpg)

![Optimise commands in the command palette on a phone](images/mobile-optimise.jpg)

Use **Stitch ▸ Remove hidden stitching** and **Stitch ▸ Clean up tiny objects** for further clean-up. The **Density map** in [Preview and export](Preview-and-Export.md) shows where stitches pile up.

## Fabric look

**Properties ▸ Design ▸ Fabric look** changes how the fabric appears in the preview: its colour, the **Visible weave**, and whether the fabric shows **In every view** or only in the Realistic view. It does not change the stitches.
