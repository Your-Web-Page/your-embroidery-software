# Preview and export

Preview the design from every angle, then write a stitch file for your machine or a job sheet for your workroom.

## View modes

Use the buttons at the top right of the canvas, or the keys `1`, `2` and `3`:

- **Vector view** (`1`): clean shapes and outlines for drawing and node editing.
- **Stitch view** (`2`): every stitch as the machine sews it.
- **Realistic view** (`3`): simulated thread sheen, depth and fabric weave.
- **Finished piece** (`4`): hides jump threads and basting to preview the design as it comes out of the hoop. Click it again to show them.

![Vector, Stitch and Realistic views](images/views.jpg)

![Basting and jump threads shown, and the same design with Finished piece on](images/finished.jpg)

![Basting and jump threads shown and Finished piece on, on a phone](images/mobile-finished.jpg)

Open **View ▸ Show** to switch on **Jump stitches**, **Start and end points**, **Underlay**, **Grid**, **Fabric in the hoop** and the **Density map** (`Shift+D`). The density map highlights where stitches pile up or leave gaps.

![The density map over the stitch view](images/density.jpg)

![The density panel on a phone](images/mobile-density.jpg)

With the density map on, the **Density** panel on the right shows the map settings and the scale for the colours. **View ▸ Stitch colours** chooses how stitch colours are shown, and **View ▸ Show** also sets the grid spacing.

## Stitch-out player

Click **Animate** in the bottom bar, or choose **View ▸ Stitch-out player**, to open the player under the canvas. It lists each colour block and its objects. Press play to watch the needle sew stitch by stitch, drag the timeline to any point, and use the arrow keys to step one stitch at a time. Click an object in a colour bar to select it (Shift-click adds more), and double-click an object to jump to where it starts. Hold Ctrl while scrolling the timeline to zoom it. Turn on **Follow the needle** to keep the sewing point in view, choose a **Playback speed**, and use **Video** or **View ▸ Record stitch-out video** to record the stitch-out from the start and save it as a WebM or MP4 video. See [Keyboard shortcuts](Shortcuts.md) for the player keys.

![The stitch-out player under the canvas](images/player.jpg)

![The stitch-out player on a phone](images/mobile-player.jpg)

## Export a stitch file

Click **Export** at the top right or press `Ctrl+E`. The Export dialog checks the design against the machine and hoop, and shows the stitch count, colours, finished size and estimated sewing time.

![The Export dialog](images/export.jpg)

![The Export dialog on a phone](images/mobile-export.jpg)

- Check the machine and hoop summary at the top left. Use **Machine settings** to change the machine, hoop or needle colours.
- If the design is larger than the hoop, open **Larger than the hoop** and click **Export for a large design…** (or choose **File ▸ Export for a large design…**). It cuts the design into **Rows** and **Columns** of pieces that fit the sewing area. Set the seam **Overlap** (1 mm by default: each piece reaches half of it across the seam). **Frame line last** sews one running stitch around each piece to line up with the laser for the next hoop. **Entry marks** add a square with a cross at each piece's start point, sized with **Mark size** and placed with **Mark inset**; each piece also sews the marks of the piece to its right and below. The preview shows the pieces over the design in colour; pick a piece to see its size. **Export** saves one ZIP with one DST for each piece and a text sheet with the sew order, sizes and steps at the machine.
- The **Format** section shows DST, the one stitch format this editor writes for machines; change the **File** name if needed.
- Pick the **Origin** on the design. The machine starts sewing from this point; click the corner, side or centre, or type a point in millimetres.
- Set the **End point** to stay or move after the last stitch.
- Check the colour sequence on the right. Each line shows the colour block, its stitch count and the needle it uses.
- Click **Export** to save the file. The **Send to machine** section sends the same DST straight to a machine on your network: pick an address found by the search, or type one (for example `192.168.2.43`), and click **Send**. The desktop and Android apps connect themselves; a web page needs the `yes-link serve` bridge on a computer beside the machine. If the machine already holds a file with the same name, the new one is saved under a new name and the dialog tells you.

A DST file has no colour data. The dialog warns you when this applies and lists the colour order, so you can load the threads on the machine in the same order.

![Export for a large design](images/large-export.jpg)

![Export for a large design on a phone](images/mobile-large-export.jpg)

## Print a job sheet

Open **File ▸ Print / PDF…** (`Ctrl+P`).

![The Print dialog with a job sheet preview](images/print.jpg)

![The Print dialog on a phone](images/mobile-print.jpg)

Choose the layouts to print: **Client overview**, **Client detailed view**, **Operator overview**, **Operator detailed view**, **Full page pattern**, **Actual-size pattern** and **Information sheet**. Pick the paper size (A4, A3 or Letter), and choose **Realistic** or **Stitches** for the pictures. The **Job** section holds the title, client, purchase order number and operator notes. **Estimated time** changes the speed, trim time, colour-change time and extra time used for the estimate. **Branding** adds a logo and footer. Click **Print / Save as PDF** to print or save a PDF.

**Actual-size pattern** prints the design at its true size (1:1). When the design is larger than the paper, it is split into a grid of sheets. Set the seam **Overlap** (5 mm by default) and keep **Marks** on for the crop corners, dashed cut lines where each sheet is trimmed, and `+` marks that line up on overlapping sheets. Each sheet shows its number and its row and column, and a 50 mm scale bar checks that the printer really prints at 100%. In the system print dialog choose **100%** (or **Actual size**) and not “Fit to page”. To use the template on cloth, print it on paper, join the sheets, and cut or chalk around the outline.
