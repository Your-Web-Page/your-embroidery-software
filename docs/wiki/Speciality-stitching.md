# Speciality stitching and finishing

The **Stitch** menu holds speciality effects and production tools: appliqué, surface textures, knockdown, cross stitch, test swatches, fabric calibration and Smart edit.

## Appliqué and cutting files

Select one or more closed shapes and choose **Stitch ▸ Make appliqué**. The shape becomes a three-step fabric patch: a placement outline, a tack-down and a satin cover border.

After you have an appliqué in the design, **Stitch ▸ Appliqué cutting file…** writes the fabric pieces as an SVG or DXF cut file for cutting machines such as Cricut and Silhouette.

![The Appliqué cutting file dialog](images/applique-cut.jpg)

![The Appliqué cutting file dialog on a phone](images/mobile-applique-cut.jpg)

Set the **Seam allowance** if the cutter should add one, turn on **Registration marks** if needed, and click **Export SVG** or **Export DXF**. The cutting file holds the fabric piece outline only; it does not contain the embroidery placement, tack-down or cover stitches.

## Speciality stitching

**Stitch ▸ Specialty stitching…** adds surface textures and placement guides for machine attachments.

![Specialty stitching dialog](images/specialty.jpg)

![The Specialty stitching dialog on a phone](images/mobile-specialty.jpg)

- **Chenille & moss**: choose **Chenille** for dense tatami with long, varied surface stitches, or **Moss** for an open meander texture. Set the row spacing, surface stitch length, fill angle and underlay.
- **Sequins, cording & boring**: prepare guides for a sequin, cording or boring device. Set the guide needle, cord width and cover width for cording, or the hole size for boring. The guide stitches show where to place the sequin, cord or bore hole on the machine.

## Knockdown

**Stitch ▸ Knockdown…** adds a light netting sewn first under the design. It flattens fluffy fabrics such as towels, fleece and faux fur so the top stitches sit evenly. You can also switch knockdown on in **Properties ▸ Design ▸ Stitch processing** and click **Edit…** for its settings.

![Knockdown dialog](images/knockdown.jpg)

![The Knockdown dialog on a phone](images/mobile-knockdown.jpg)

Choose the scope at the top. **Whole design** lays the netting under everything and updates automatically as you edit the design: set **Reach** beyond the design edge, **Keep holes** to leave pile standing inside open gaps, **Net** for a single or crossed layer, and the spacing, stitch length and angle. Choose a colour that blends with the fabric, or use **Fabric** to match the fabric colour. **Under the selection** builds an editable knockdown fill sewn beneath the selected objects: set the **Reach** beyond the selection, **Keep holes**, the **Corners** shape (with a **Mitre limit** for mitred corners), and the **Shape**. **Design** follows the outline, while **Rectangle** or **Circle** places a frame around it with a **Shape margin** and **Shape corners**. Set the **Stitch length** and **Colour**, then click **Create knockdown**. You can reorder, reshape or recolour that fill like any other object. The screenshot shows the **Under the selection** scope.

## Cross stitch shapes

Select one or more fill shapes and open **Stitch ▸ Cross stitch shapes…**. The fill outlines are converted into crosses on a grid.

![Cross stitch shapes dialog](images/cross-stitch-shapes.jpg)

![The Cross stitch shapes dialog on a phone](images/mobile-cross-stitch-shapes.jpg)

Set the **Cell size** in millimetres and choose the stitch symbol: regular cross, plus, star or a denser cross. Set the **Coverage** percentage, then choose **Snap to grid** to replace smooth outlines with the exact stepped cells that will be sewn, **No overlaps** to keep only the front shape where two shapes share a cell, and **Grid on the cells** to show the cell grid on the canvas. Each cross is sewn as its own stitch.

To turn a picture into cross stitch instead, use **File ▸ Cross stitch from a picture…** or choose **Cross stitch** in the Auto-digitize dialog. See [Auto-digitize a picture](Auto-Digitize.md).

## Test swatches

Select a running stitch, satin or fill object and open **Stitch ▸ Test swatches…**. The dialog copies the object into a grid, changing one stitch setting from copy to copy, and names each swatch after its value. Sew the swatches once and keep the best setting.

![Test swatches dialog with two swatches that fit the hoop](images/swatches.jpg)

![The Test swatches dialog on a phone](images/mobile-swatches.jpg)

Choose the **Setting** to test, such as row spacing, fill angle or underlay spacing. Set the starting **From** value and the **Step** added for each copy, then set **Columns** and **Rows** and the **Gap** between swatches. The dialog lists the values and checks the grid size against the hoop. If the grid is too large, reduce the columns, rows or gap, or pick a larger hoop. Click **Make** followed by the number of swatches (for example **Make 2 swatches**) to replace the selected object with the grid; **Undo** restores the original.

## Calibrate a fabric

**Stitch ▸ Calibrate fabric…** measures how much your machine pulls the stitches on a particular fabric and sets the pull compensation for new objects.

![Calibrate a fabric dialog](images/calibrate.jpg)

![The Calibrate a fabric dialog on a phone](images/mobile-calibrate.jpg)

Choose the fabric and click **Download swatch** to save a DST test swatch. Sew it on your machine, then follow the three steps. In **Sew the swatch**, click **I've sewn it**. In **Measure it**, enter the measured sizes for the sample stitches and click **See the result**; the dialog works out the pull compensation along the stitches and across them. In **Save**, click **Save for** followed by the fabric name. New fills, satins and appliqués on that fabric then start from your measured values. **Standard numbers** returns the fabric to its default values.

## Smart edit

The three commands **Stitch ▸ Reduce stitch count…**, **Stitch ▸ Fix tiny objects…** and **Stitch ▸ Cap design mode…** open the **Smart edit** dialog on their tab. Smart edit previews the change and the exact stitch count before you apply it. Choose **Apply to**: the selected objects only, or every object in the design.

![Smart edit dialog on the Reduce stitches tab](images/smart-edit.jpg)

![The Smart edit dialog on a phone](images/mobile-smart-edit.jpg)

- **Reduce stitches**: make dense fills and satins sparser and thin the underlay. Use **Reduction** to choose how much lighter the rows and columns become, and turn on **Also thin underlay** to remove extra passes. Preview the stitch saving and apply it to soften stiff or heavy areas.
- **Tiny objects**: enlarge objects smaller than the **Smallest side** or **Smallest area** about their centres, or remove empty shapes.
- **Cap mode**: pre-distort the design for the curved crown of a cap. Set the **Crown radius**, **Horizontal adjustment** and **Tighten for pile**, choose the anchor (selection centre or hoop centre), and optionally set the design fabric to cap.

## Related stitch settings

- **Stitch ▸ Basting** adds a loose box or contour outline of tacking stitches before the design; set its distance and stitch length in **Properties ▸ Design ▸ Stitch processing**.
- **Stitch ▸ Remove hidden stitching** leaves out fill stitches that sit under objects on top. Configure the rules and see the saving in **Properties ▸ Design ▸ Hidden stitching**.
- **Stitch ▸ Clean up tiny objects** removes leftover specks and empty shapes in one go.
- **Path ▸ Cutwork segmentation** prepares running-stitch outlines for cutwork needles. See [Shaping and effects](Shaping-and-effects.md).
