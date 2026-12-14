# Export and print

## Export for your machine

Click **Export** in the title bar (<kbd>Ctrl</kbd>+<kbd>E</kbd>).

Yes writes the machine format you choose. DST is the default and the one every machine reads; PES, PEC, JEF, EXP, VP3, XXX, U01, TBF and SEW are there for a machine or workflow that prefers its own file. Any supported embroidery file can still be **opened or imported**.

1. **Machine**: the design's machine is shown, with its needles and hoops and a button to **Machine, hoop & needles**. The dialog checks the design against its hoop and limits; the format you choose below is what is written.
2. **Format**: **DST** — Tajima, the default and the one every machine reads. The list also writes PES, PEC, JEF, EXP, VP3, XXX, U01, TBF and SEW; the note under it says what each does with thread colours.
3. **Origin — where the needle starts**: whether the design is centred on the needle position (the machine default) or starts from a fixed point. The nine-square picker puts the start on a corner, the middle of a side or the centre of the design — clicking a square switches Origin to **Point** — and X and Y take any other point. The **End point — frame out on stops** section just after it does the same for the spot the needle — and so your machine's laser — sits on at every stop.
4. **Repeats**: copies side by side or below each other in one file. Each colour sews all copies before the next colour; the dialog warns when copies overlap.
5. **File name**: the name, saved with the chosen format's extension. Brother machines hide names with spaces or special characters, so the dialog cleans them and says so.

The top of the dialog shows the stitch count, colours, size and time. A **pre-flight check** then reports either **Ready for the machine** or the problems it found, such as a design too big for the hoop, a stitch count over the machine's limit, or an oval frame the design reaches past. The dialog also runs the chosen writer before you save; if that format cannot hold the design, it says so and keeps **Export** disabled until you choose another format. **Colour sequence on the machine** lists the threads in the order your machine will ask for them, and for PES, PEC, JEF and SEW it shows both the design thread and the machine-table colour the file stores.

### Which format?

DST is the common commercial embroidery format and the default. It stores the stitches and every colour change, and machines from Tajima, Brother, Janome, Melco, Pfaff, Singer, Barudan and others can read it — sometimes through their own software or a USB stick. It stores **no thread colours**: the machine stops at each colour change and asks for the next thread, and the dialog's colour sequence is the loading order. For record-level checks and repairs, use the [DST workshop](DST-Workshop.md).

The other formats follow their maker's convention:

- **PES / PEC** (Brother) and **JEF / SEW** (Janome) store the nearest colour in that maker's thread table, so the machine shows a close match rather than the exact spool; the dialog's two swatches show both colours.
- **VP3** (Pfaff), **XXX** (Singer) and **TBF** (Tajima) store the exact thread colours.
- **EXP** (Melco) and **U01** (Barudan) store no thread colours, like DST; load the threads in the dialog's sequence.

The `.yes` project keeps the exact threads for editing, and the print job sheet lists them for the operator. The editor does not write a separate thread file.

### Import any format

**File ▸ Open…** and **File ▸ Import artwork or embroidery…** accept every format Yes can read, including DST, PES, PEC, JEF, EXP, VP3, XXX, U01, TBF, SEW, HUS, SHV, PCS and the other machine formats, Ink/Stitch SVG, `.yes` projects and pictures. Importing is not restricted to DST. See [Files and data](Reference-Files-and-Data.md#file-formats) for the full list.

An imported machine file arrives as editable objects, so you can recolour, resize, combine and re-export it in any of the write formats. A PES or JEF file's colours are read where the format stores them; a DST has none. If you have its companion thread list, **Threads ▸ Thread list ▸ Apply thread list…** reads it — importing is still supported even though Yes does not write one.

### If the design doesn't fit

**Object ▸ Scale to fit hoop** shrinks the selection (or the whole design, when nothing is selected) in proportion until it fits the frame, centres it, and says the percentage it used. It never makes a design bigger: one that already fits is only centred. Locked and hidden objects stay where they are and out of the measurement. Undo puts it back.

**File ▸ Export for a large design…** writes a design bigger than the hoop as rows and columns of pieces, one DST each. The dialog sets the rows, columns and overlap (1 mm: the doubled stitches on each shared seam) and checks every piece against the design's hoop, or the machine's field when that is smaller. Each piece sews its part of the design, the entry marks of the piece to its right and the one below, then a frame line last. At the machine, hoop the next piece with the needle on its entry mark and run the laser along the sewn frame line before you sew. The ZIP holds the pieces and a sheet with the sew order.

## Open Ink/Stitch designs

Yes opens Ink/Stitch SVGs with their stitch settings, so you can keep editing an SVG made in Inkscape with the Ink/Stitch extension. It does not write SVG: **Export** writes machine files, not drawing files.

## Save the project

**File ▸ Save** (<kbd>Ctrl</kbd>+<kbd>S</kbd>) writes the editable `.yes` project, which keeps every object, stitch setting and thread. This is separate from Export: a machine file holds only the finished stitches, so keep the `.yes` file for future editing. **Save as…** writes a copy under another name.

## Print a job sheet

**File ▸ Print / PDF…** (<kbd>Ctrl</kbd>+<kbd>P</kbd>) makes sheets for the people who'll see the design:

- **Client overview** and **Client detailed view**: a nice picture of the design to send for approval
- **Operator overview** and **Operator detailed view**: what the machine operator needs, like the colour sequence, the stops, the size and the time

Add the job details, operator notes, the estimated time and your own branding. To get a PDF, choose **Save as PDF** in your system's print dialog. Printing is a paper/PDF job sheet, not a stitch format.

![The print dialog](images/print.webp)

## Send to a machine

The **Send to machine** block is always in the Export dialog: the machines Yes found, an address box and **Send**. It sends the format chosen in the dialog.

- **Machines found**: every machine answering on the network is listed as an address — click one to send to it. The machine you sent to last is picked for you when it shows up.
- **Address**: type the machine's address (`192.168.2.43`) when discovery missed it — another subnet, or an address it changed to.
- **Send** writes the same file Export writes and puts it on the machine in 1 KB blocks, over the controller's own protocol on port 222. No port, protocol or login is asked for.

- **Desktop app**: it opens the connection itself — the machine and the computer running Yes are on the same network.
- **Android app**: the same, over the phone's Wi-Fi. The phone dials the machine itself, so no bridge and no computer are needed, as long as the phone is on the machine's network.
- **In the browser**: a web page cannot open a network socket, and a page served from the internet never sees the computers on your network. Start the small bridge on a computer beside the machine, and the page finds it on `http://127.0.0.1:47810`. The bridge does the sending; the page stays where it is.
  - **The Java bridge**: download `YesBridge.java` from the Yes release page. It is one file and needs Java 11 or newer, with nothing to install. Open a terminal in the folder that holds it and run `java YesBridge.java serve`. Keep the window open while you send.
  - **The desktop bridge**: `yes-link serve` does the same job, for a computer that has Yes on it.
  - If Yes is hosted somewhere, allow the page's address once: add `--allow https://your-yes-site.example` to the command.

Before sending, Yes reads the list the machine holds. If a file with the same name is on it, the dialog says so — _a design named `badge.dst` is already on the machine_ — and the new one goes on under an appended name, `badge_2.dst`, then `badge_3.dst`, and so on, with the dialog reporting the name it used. Nothing on the machine is overwritten.

### What the machine protocol can and cannot do

The transfer uses the controller's own protocol on port 222 — the one its maker's utility (EMB link, for instance) speaks. It can list what the machine holds and take a new design; it cannot read one back or delete one. So sending is all Yes offers: the designs already on the machine stay exactly as they are, and they move on the machine's own screen, or in the software that came with it.

The design's length travels in a 16-bit field, so a file over 65,535 bytes cannot go this way: export it and move it by USB stick instead.

## Stitch-out video

**Video** in the bottom bar (or the camera in the stitch-out player) records the stitch-out animation at the player's speed as a `.webm` file. That's great for showing a client or posting online. Video is a preview of the design, not a machine file; the machine file is the one from **Export**. In the browser, this needs a browser that supports recording (MediaRecorder).
