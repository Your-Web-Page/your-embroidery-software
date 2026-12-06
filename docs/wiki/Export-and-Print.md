# Export and print

## Export for your machine

Click **Export** in the title bar (<kbd>Ctrl</kbd>+<kbd>E</kbd>).

![The Export dialog](images/export.webp)

1. **Machine**: choose your machine, and the dialog checks the design against its hoop and limits.
2. **Format**: Yes suggests the right one for your machine. Choose **One file**, or **Several · ZIP** to get several formats, the thread list and pictures in one ZIP.
3. **Thread lists & stitch data** and **Pictures**: optional extras that go into the ZIP.
4. **PES version** (PES files only): **v1 · Brother colours** is the most compatible, and every Brother machine reads it. **v6 · exact threads** stores the brand, code and name of each thread, but older machines may not read it.
5. **Origin — where the needle starts**: whether the design is centred on the needle position (the machine default) or starts from a fixed point. The nine-square picker puts the start on a corner, the middle of a side or the centre of the design — clicking a square switches Origin to **Point** — and X and Y take any other point. The **End point — frame out on stops** section just after it does the same for the spot the needle — and so your machine's laser — sits on at every stop.

The top of the dialog shows the stitch count, colours, size and time. A **pre-flight check** then reports either **Ready for the machine** or the problems it found, such as a design too big for the hoop or more colours than the format can describe. **Colour sequence on the machine** lists the threads in the order your machine will ask for them.

### Which format?

| Your machine                        | Format                             |
| ----------------------------------- | ---------------------------------- |
| Brother, Baby Lock                  | **PES** (or PEC)                   |
| Janome, Elna                        | **JEF** (older Janomes: SEW)       |
| Tajima and most commercial machines | **DST** (Tajima with colours: TBF) |
| Melco, Bernina                      | **EXP**                            |
| Pfaff, Husqvarna Viking             | **VP3**                            |
| Singer, Compucon                    | **XXX**                            |
| Barudan                             | **U01**                            |
| DIY / CNC machines                  | **G-code**                         |

**All the formats:**

- **Read and write**: DST, PES, PEC, JEF, EXP, VP3, XXX, U01, TBF, SEW, Ink/Stitch SVG and Yes projects (`.yes`).
- **Read only**: HUS, SHV, PCS, PCD, PCQ, PCM, KSM, MAX, SPX, PHB, PHC, JPX, DSB, DSZ, ZXY, TAP, DAT, STX, EMD, EXY, FXY, ZHS, 10O, 100, BRO, GT, INB, MIT, NEW and STC.
- **Write only**: G-code, thread colour lists (COL, EDR, INF and a TXT thread list), stitch lists as a spreadsheet (CSV) or text (TXT), PNG pictures and ZIP bundles.

> Machine files store only stitches and colours. Always keep the `.yes` project too, because it keeps every object, setting and colour edit.

### Repeats and stops

The extras in the Export dialog can also lay out **repeats**: copies side by side or below each other, for sewing several patches in one hooping. They can also decide where the frame waits when the design has stops, such as the stops in an appliqué.

### Hoop by hoop: one file per group

A design bigger than the frame is sewn in several hoopings. **Object ▸ Divide for hoops…** cuts it into sections and groups each one (_Hoop 1 · top left_, _Hoop 2 · top right_ …). **File ▸ Export each group as ZIP…** then writes one stitch file per group — `design_Hoop-1-top-left.pes`, `design_Hoop-2-top-right.pes` … — in one ZIP, each with that section's objects and thread colours.

Any groups work the same way: the dialog makes one file per group at the top of the Layers list, so grouping objects by part, by colourway or by customer does it too; a single group still exports, and objects no group holds go into an `Ungrouped` file so nothing is left out. Each file is a normal machine file, checked against the same hoop and format as any other export.

### If the design doesn't fit

**Object ▸ Scale to fit hoop** shrinks the selection (or the whole design, when nothing is selected) in proportion until it fits the frame, centres it, and says the percentage it used. It never makes a design bigger: one that already fits is only centred. Locked and hidden objects stay where they are and out of the measurement. Undo puts it back.

## Work with Inkscape

**File ▸ Export Ink/Stitch SVG** writes an SVG with Ink/Stitch's own attributes, so you can keep working on the design in Inkscape with the Ink/Stitch extension. Ink/Stitch SVGs open in Yes too, with their stitch settings.

## Print a job sheet

**File ▸ Print / PDF…** (<kbd>Ctrl</kbd>+<kbd>P</kbd>) makes sheets for the people who'll see the design:

- **Client overview** and **Client detailed view**: a nice picture of the design to send for approval
- **Operator overview** and **Operator detailed view**: what the machine operator needs, like the colour sequence, the stops, the size and the time

Add the job details, operator notes, the estimated time and your own branding. To get a PDF, choose **Save as PDF** in your system's print dialog.

![The print dialog](images/print.webp)

## Send to a machine

Once the design is going out as DST, it can go straight to the machine instead of a file. In **File ▸ Export embroidery…** (<kbd>Ctrl</kbd>+<kbd>E</kbd>) choose **.DST**, and the **Send to machine** block appears in the dialog: the machines Yes found, an address box and **Send**.

- **Machines found**: every machine answering on the network is listed as an address — click one to send to it. The machine you sent to last is picked for you when it shows up.
- **Address**: type the machine's address (`192.168.2.43`) when discovery missed it — another subnet, or an address it changed to.
- **Send** writes the DST Export writes and puts it on the machine in 1 KB blocks, over the controller's own protocol on port 222. No port, protocol or login is asked for.

- **Desktop app**: it opens the connection itself — the machine and the computer running Yes are on the same network.
- **Android app**: the same, over the phone's Wi-Fi. The phone dials the machine itself, so no bridge and no computer are needed, as long as the phone is on the machine's network.
- **In the browser**: a web page cannot open a network socket, and a page served from the internet never sees the computers on your network. Start the small bridge on a computer beside the machine with `yes-link serve`, and the page finds it on `http://127.0.0.1:47810`. The bridge does the sending; the page stays where it is. Allow the page's address once if Yes is hosted somewhere: `yes-link serve --allow https://your-yes-site.example`.

DST carries the stitches and the colour changes but no thread colours, so the machine stops at every change and asks for the next thread.

Before sending, Yes reads the list the machine holds. If a file with the same name is on it, the dialog says so — *a design named `badge.dst` is already on the machine* — and the new one goes on under an appended name, `badge_2.dst`, then `badge_3.dst`, and so on, with the dialog reporting the name it used. Nothing on the machine is overwritten.

### What the machine protocol can and cannot do

The transfer uses the controller's own protocol on port 222 — the one its maker's utility (EMB link, for instance) speaks. It can list what the machine holds and take a new design; it cannot read one back or delete one. So sending is all Yes offers: the designs already on the machine stay exactly as they are, and they move on the machine's own screen, or in the software that came with it.

The design's length travels in a 16-bit field, so a file over 65,535 bytes cannot go this way: export it and move it by USB stick instead.

## Pictures and video

- **Pictures**: the Export dialog can add a **Realistic picture** or a **Simple picture (lines)** as PNG, with a transparent, white or fabric-coloured background.
- **Stitch-out video**: **Video** in the bottom bar (or the camera in the stitch-out player) records the stitch-out animation at the player's speed as a `.webm` file. That's great for showing a client or posting online. In the browser, this needs a browser that supports recording (MediaRecorder).
