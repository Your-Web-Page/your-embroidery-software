# Auto-digitize

Auto-digitizing turns a picture into stitches. It works best on **logos, clip art and illustrations** with clear shapes and a handful of flat colours. Photos work too, with the _Photo_ preset or the _Zig-zag photo_ output.

![The Auto-digitize image dialog](images/digitize.webp)

## Open the digitizer

You can do any of these:

- **File ▸ Auto-digitize picture…**, the Auto-digitize button at the bottom of the desktop tool rail, or the **Tools** button beside the phone's zoom pill ▸ **Auto-digitize**
- the **Auto-digitize** card on an empty design
- open, drop or paste a picture (PNG, JPG, WEBP, BMP or GIF). Yes asks whether to use it as a reference to trace, or to digitize it.
- take a photo with the device camera: **Camera…** in the dialog's footer.

## Camera

**Camera…** opens the device camera. Fill the frame with the artwork, keep the camera square to it and avoid shadows, then **Take picture**. The still goes through the same digitizer as a chosen image: the colour settings, previews and **Add to design** all work the same way.

Camera access needs the desktop app or a secure browser page (localhost or HTTPS). In the browser, allow the camera when it asks; if it is refused, choose or paste an image instead.

## Pick a preset

The **Style** tab starts with the output: **Shapes**, **Zig-zag photo** (one colour, the picture as rows of zig-zags, wider and denser where it's darker) or **Cross stitch**. For shapes, pick one of five presets. Each one is a complete starting point and doesn't carry anything over from the last one you picked.

| Preset           | Best for                                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Logo**         | Logos and clip art: flat colours, outlines as satin of one even width on top, every area inside the design stitched, the outlines sewn as one network |
| **Illustration** | More colours and finer detail; lines keep the width they're drawn with                                                                                |
| **Line art**     | Drawings and sketches: few colours, lines as satin or running stitch along their centre                                                               |
| **Photo**        | Smoothed colours, gradient fills, rows that follow the picture                                                                                        |
| **Pixel art**    | Sprites and icons: smooth, depixelized shapes                                                                                                         |

Under the presets, **Look** has four quick controls. Each one sets several of the detailed settings at once, and shows _Custom_ once you change those by hand in their tabs:

- **Outlines**: _None_, _As drawn_, or _Even_: every dark line of the picture becomes a satin of the width you set (1.2 mm to start; below 1 mm a column is too narrow to sew cleanly, so it becomes a triple running stitch). Lines that meet are sewn in one go. Each line walks out under a running stitch that its satin covers on the way back, so there are no trims between them.
- **Detail**: _Bold_ (fewer, simpler shapes), _Normal_ or _Fine_ (small shapes, close tracing, more stitches and trims).
- **Background**: _Left out_ (around the design and in plain holes such as letter counters), _Enclosed_ (left out only around the design: a logo's white faces inside its outlines are stitched), or _Stitched_.
- **Border**: an outline around the whole design, as running stitch or satin (patches, stickers).

Then set the **size**, or click _Fit hoop_.

## Fine-tune

The tabs down the left side of the dialog give you more control:

- **Colours**: how many thread colours to use, merging similar colours, snapping to real threads from a **thread chart**, and what to leave out. The background is detected for you. Holes in the design that show the background colour (letter counters, the inside of a ring or an outline) are left as fabric. Small highlights and areas with shapes on them, such as a white badge face, are stitched. Click areas of the picture to stitch them or leave them out. Each colour has a **satin edge** switch: a satin in that colour's own thread where its shapes meet the background, for a clean, raised rim. It ends where another shape lies in front.
- **Sew order** (in the Colours tab): the result's threads, first sewn first. Use the arrows to move a colour earlier (underneath) or later (on top), for example a flower over its stem, or a pot over the plant standing in it. All of a colour's fills, lines and edges are sewn together. **Auto** goes back to the digitizer's own order: the largest colour first and the darkest lines last.
- **Shapes**: the picture (working _Resolution_, _Denoise_ for grainy pictures, _Pixel art_), how outlines are traced (_Seamless_ shapes that share their borders, sharp corners, smooth _Gradients_) and cleaned up (_Smoothing_, _Min. region_, _Simplify_, and _Overlap_ so neighbouring colours don't gap).
- **Lines**: dark lines found in the picture: their **outline width** (even, or as drawn), whether lines that meet are sewn as **one network**, which strokes become **satin** or running-stitch **hairlines**, and extra lines on top. Those can be _Colour edges_ (dark outlines on every edge between contrasting colours, the cartoon look), _Coherent_ (a drawing that follows the picture's flow), or the on-device _AI edges_ and _AI drawing_.
- **Crosses** (cross-stitch output only): the cell size and how the crosses are laid out.
- **Stitches**: the fill type for areas. You can choose Tatami, Flow, Curved, Contour, Spiral, Sunburst, Circular, Meander, Hilbert or Stipple (a light, sketchy texture). This tab also sets the direction and density, and whether to add underlay.
- **AI**: optional on-device helpers (see below).

The preview on the right has tabs for **Original**, **Regions**, **Shapes** and **Stitches**, and the stitch preview can be **Realistic** or plain. Underneath it, a summary shows the number of objects, fills, satins and running lines, threads and stitches, the sewing time and the size. If a big part of the picture is left out, a _review_ badge takes you straight to the Colours tab, where you can click areas to stitch them or leave them out.

When you're happy, click **Add to design**. Use the menu next to the button to choose **Add to design (centred)** or **Replace current design**.

![The digitized cactus in the realistic view](images/digitize-result.webp)

The result is ordinary Yes objects, one per region, so you can change any stitch type, colour or shape afterwards. Digitized satins and fills start from your fabric's pull compensation (**Design ▸ Fabric & thread ▸ Pull comp.**), as drawn ones do. It's worth a look at the **Issues** tab, which flags things like borders that cross themselves.

## Cross stitch from a picture

Choose **File ▸ Cross stitch from a picture…**, or switch the output to **Cross stitch**. The picture becomes a grid of crosses, every colour setting still applies, and the summary shows the number of crosses and the grid size.

![Cross stitch from a picture](images/cross-stitch.webp)

To turn shapes you've already drawn into cross stitch, select them and choose **Stitch ▸ Cross stitch shapes…**. You can pick the cell size and the kind of cross: _Both diagonals_, _Half cross_, _Upright cross_, _Double cross_ or _Smyrna cross_.

## On-device AI

The **AI** tab can use small machine-learning models that are bundled with Yes and **run on your own computer**. Nothing is uploaded.

- **MobileSAM** segments the picture into objects.
- **DexiNed** finds edges for line work.
- **Informative Drawings** makes a clean line drawing from photos and illustrations.
- **Tesseract** finds text in the picture so it can become real lettering.

They load only when you use them. **Preferences ▸ Digitizer** lists them and can reset the digitizer's settings.

## Tips for good results

- Start from the biggest, cleanest version of the picture you have. Flat colours digitize better than gradients.
- Fewer colours usually stitch better. Try 4–6 for a logo.
- Outlines narrower than 1 mm can't be a clean satin. At small sizes an even outline of 1 mm, or a triple stitch below that, keeps a logo from looking heavy.
- The digitizer sews each colour's fills and lines together where nothing of another colour lies in between, so a logo usually needs one colour change per thread.
- Small text rarely digitizes well. Delete it and retype it with the [Lettering](Lettering.md) tool, or let the AI text finder do it.
- Check the result in the **Realistic** view and with the **Density map** (<kbd>Shift</kbd>+<kbd>D</kbd>) before you export.
