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

Open **View ▸ Show** to switch on **Jump stitches**, **Start and end points**, **Underlay**, **Grid**, **Fabric in the hoop** and the **Density map** (`Shift+D`). The density map highlights where stitches pile up or leave gaps.

![The density map over the stitch view](images/density.jpg)

With the density map on, the **Density** panel on the right shows the map settings and the scale for the colours. **View ▸ Stitch colours** chooses how stitch colours are shown, and **View ▸ Show** also sets the grid spacing.

## Stitch-out player

Click **Animate** in the bottom bar, or choose **View ▸ Stitch-out player**, to open the player under the canvas. It lists each colour block and its objects. Press play to watch the needle sew stitch by stitch, drag the timeline to any point, and use the arrow keys to step one stitch at a time. Turn on **Follow the needle** to keep the sewing point in view, choose a **Playback speed**, and use **Video** or **View ▸ Record stitch-out video** to record the stitch-out from the start and save it as a WebM or MP4 video. See [Keyboard shortcuts](Shortcuts.md) for the player keys.

![The stitch-out player under the canvas](images/player.jpg)

## Export a stitch file

Click **Export** at the top right or press `Ctrl+E`. The Export dialog checks the design against the machine and hoop, and shows the stitch count, colours, finished size and estimated sewing time.

![The Export dialog](images/export.jpg)

- Check the machine and hoop summary at the top left. Use **Machine settings** to change the machine, hoop or needle colours.
- If the design is larger than the hoop, use **Export for a large design…** to split it into rows and columns of pieces that each fit. Set **Rows**, **Columns** and the seam **Overlap**, and switch on **Frame line last** or **Entry marks** if you want a placement line and a start mark on each piece. Each piece is exported separately.
- The **Format** section shows DST, the one stitch format this editor writes for machines; change the **File** name if needed.
- Pick the **Origin** on the design. The machine starts sewing from this point; click the corner, side or centre, or type a point in millimetres.
- Set the **End point** to stay or move after the last stitch.
- Check the colour sequence on the right. Each line shows the colour block, its stitch count and the needle it uses.
- Click **Export**. Choose **Send to machine** to send the file directly when a machine connection is set up.

A DST file has no colour data. The dialog warns you when this applies and lists the colour order, so you can load the threads on the machine in the same order.

![Export for a large design](images/large-export.jpg)

## Print a job sheet

Open **File ▸ Print / PDF…** (`Ctrl+P`).

![The Print dialog with a job sheet preview](images/print.jpg)

Choose the layouts to print: **Client overview**, **Client detailed view**, **Operator overview**, **Operator detailed view**, **Full page pattern** and **Information sheet**. Pick the paper size, and choose **Realistic** or **Stitches** for the pictures. The **Job** section holds the title, client, purchase order number and operator notes. **Estimated time** changes the speed, trim time, colour-change time and extra time used for the estimate. **Branding** adds a logo and footer. Click **Print / Save as PDF** to print or save a PDF.
