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

## Pictures and video

- **Pictures**: the Export dialog can add a **Realistic picture** or a **Simple picture (lines)** as PNG, with a transparent, white or fabric-coloured background.
- **Stitch-out video**: **Video** in the bottom bar (or the camera in the stitch-out player) records the stitch-out animation at the player's speed as a `.webm` file. That's great for showing a client or posting online. In the browser, this needs a browser that supports recording (MediaRecorder).
