# Export and print

## Export for your machine

Click **Export** in the title bar (<kbd>Ctrl</kbd>+<kbd>E</kbd>).

Yes writes **DST** and nothing else. Any supported embroidery file can still be **opened or imported**, but every design that leaves the editor as a stitch file leaves as DST.

1. **Machine**: choose your machine, and the dialog checks the design against its hoop and limits. The machine's own format preferences do not change the export: it is always DST.
2. **Format**: **.DST** — Tajima, read by every machine. There is no other format to choose.
3. **Origin — where the needle starts**: whether the design is centred on the needle position (the machine default) or starts from a fixed point. The nine-square picker puts the start on a corner, the middle of a side or the centre of the design — clicking a square switches Origin to **Point** — and X and Y take any other point. The **End point — frame out on stops** section just after it does the same for the spot the needle — and so your machine's laser — sits on at every stop.
4. **Repeats**: copies side by side or below each other in one DST. Each colour sews all copies before the next colour; the dialog warns when copies overlap.
5. **File name**: the name, saved with `.dst`. Brother machines hide names with spaces or special characters, so the dialog cleans them and says so.

The top of the dialog shows the stitch count, colours, size and time. A **pre-flight check** then reports either **Ready for the machine** or the problems it found, such as a design too big for the hoop, a stitch count over the machine's limit, or an oval frame the design reaches past. **Colour sequence on the machine** lists the threads in the order your machine will ask for them.

### Why DST?

DST is the common commercial embroidery format. It stores the stitches and every colour change, and machines from Tajima, Brother, Janome, Melco, Pfaff, Singer, Barudan and others can read it — sometimes through their own software or a USB stick. Keeping one export format means the file you save is always the file you checked in the dialog, with no per-format colour tables, stitch limits or version choices to get wrong.

DST stores **no thread colours**. The machine stops at each colour change and asks for the next thread; the dialog's colour sequence is the loading order. The `.yes` project keeps the exact threads for editing, and the print job sheet lists them for the operator. The editor does not write a separate thread file: DST is the only design export.

### Import any format

**File ▸ Open…** and **File ▸ Import artwork or embroidery…** accept every format Yes can read, including DST, PES, PEC, JEF, EXP, VP3, XXX, U01, TBF, SEW, HUS, SHV, PCS and the other machine formats, Ink/Stitch SVG, `.yes` projects and pictures. Importing is not restricted to DST. See [Files and data](Reference-Files-and-Data.md#file-formats) for the full list.

An imported machine file arrives as editable objects, so you can recolour, resize, combine and re-export it as DST. A PES or JEF file's colours are read where the format stores them; a DST has none. If you have its companion thread list, **Threads ▸ Thread list ▸ Apply thread list…** reads it — importing is still supported even though Yes does not write one.

### Hoop by hoop: one DST per group

A design bigger than the frame is sewn in several hoopings. **Object ▸ Divide for hoops…** cuts it into sections and groups each one (_Hoop 1 · top left_, _Hoop 2 · top right_ …). **File ▸ Export each group as ZIP…** then writes one DST per group — `design_Hoop-1-top-left.dst`, `design_Hoop-2-top-right.dst` … — in one ZIP, each with that section's objects.

Any groups work the same way: the dialog makes one file per group at the top of the Layers list, so grouping objects by part, by colourway or by customer does it too; a single group still exports, and objects no group holds go into an `Ungrouped` file so nothing is left out. Each file is a DST of its section, and the dialog lists every file before it writes the ZIP.

### If the design doesn't fit

**Object ▸ Scale to fit hoop** shrinks the selection (or the whole design, when nothing is selected) in proportion until it fits the frame, centres it, and says the percentage it used. It never makes a design bigger: one that already fits is only centred. Locked and hidden objects stay where they are and out of the measurement. Undo puts it back.

## Open Ink/Stitch designs

Yes opens Ink/Stitch SVGs with their stitch settings, so you can keep editing an SVG made in Inkscape with the Ink/Stitch extension. It does not write SVG: **Export** is DST only.

## Save the project

**File ▸ Save** (<kbd>Ctrl</kbd>+<kbd>S</kbd>) writes the editable `.yes` project, which keeps every object, stitch setting and thread. This is separate from Export: a DST holds only the finished stitches, so keep the `.yes` file for future editing. **Save as…** writes a copy under another name.

## Print a job sheet

**File ▸ Print / PDF…** (<kbd>Ctrl</kbd>+<kbd>P</kbd>) makes sheets for the people who'll see the design:

- **Client overview** and **Client detailed view**: a nice picture of the design to send for approval
- **Operator overview** and **Operator detailed view**: what the machine operator needs, like the colour sequence, the stops, the size and the time

Add the job details, operator notes, the estimated time and your own branding. To get a PDF, choose **Save as PDF** in your system's print dialog. Printing is a paper/PDF job sheet, not a stitch format.

![The print dialog](images/print.webp)

## Send to a machine

The Export dialog is already set to DST, so the **Send to machine** block is always there: the machines Yes found, an address box and **Send**.

- **Machines found**: every machine answering on the network is listed as an address — click one to send to it. The machine you sent to last is picked for you when it shows up.
- **Address**: type the machine's address (`192.168.2.43`) when discovery missed it — another subnet, or an address it changed to.
- **Send** writes the same DST Export writes and puts it on the machine in 1 KB blocks, over the controller's own protocol on port 222. No port, protocol or login is asked for.

- **Desktop app**: it opens the connection itself — the machine and the computer running Yes are on the same network.
- **Android app**: the same, over the phone's Wi-Fi. The phone dials the machine itself, so no bridge and no computer are needed, as long as the phone is on the machine's network.
- **In the browser**: a web page cannot open a network socket, and a page served from the internet never sees the computers on your network. Start the small bridge on a computer beside the machine with `yes-link serve`, and the page finds it on `http://127.0.0.1:47810`. The bridge does the sending; the page stays where it is. Allow the page's address once if Yes is hosted somewhere: `yes-link serve --allow https://your-yes-site.example`.

Before sending, Yes reads the list the machine holds. If a file with the same name is on it, the dialog says so — *a design named `badge.dst` is already on the machine* — and the new one goes on under an appended name, `badge_2.dst`, then `badge_3.dst`, and so on, with the dialog reporting the name it used. Nothing on the machine is overwritten.

### What the machine protocol can and cannot do

The transfer uses the controller's own protocol on port 222 — the one its maker's utility (EMB link, for instance) speaks. It can list what the machine holds and take a new design; it cannot read one back or delete one. So sending is all Yes offers: the designs already on the machine stay exactly as they are, and they move on the machine's own screen, or in the software that came with it.

The design's length travels in a 16-bit field, so a file over 65,535 bytes cannot go this way: export it and move it by USB stick instead.

## Stitch-out video

**Video** in the bottom bar (or the camera in the stitch-out player) records the stitch-out animation at the player's speed as a `.webm` file. That's great for showing a client or posting online. Video is a preview of the design, not a machine file; the machine file is the DST from **Export**. In the browser, this needs a browser that supports recording (MediaRecorder).
