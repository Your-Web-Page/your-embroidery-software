# DST workshop

The **DST workshop** edits the machine records themselves. The normal editor works on shapes, stitch settings and threads, then writes a DST from that design. The workshop starts from the finished DST and lets you change its records, colour blocks, needle assignment, trim behaviour and header, then write the file again. It is for the last checks before a design goes to a machine, and for fixing a file whose records no longer match what the design should sew.

Open it from **File ▸ DST workshop…**. It loads the current design's DST records; **From design** reloads them after you change the design, **Open DST** works on a file instead, and **Merge a DST…** brings another DST's records into this file. The workshop is a snapshot: editing the design underneath does not throw away the workshop's edits. The editable design is not changed by record edits, and **Export DST** writes a new file; the one exception is **Save needles with the design**, which stores the needle assignment in the design.

The dialog shows the file name and source, with the logical record count and size in the footer and writing progress while it works. **Thread manifest** saves the colour and needle list as JSON, and **Export DST** writes the repaired file. Undo, Redo and Reset at the top apply to record edits: Reset discards every edit and returns to the records the workshop opened.

## The seven tabs

| Tab           | What it is for                                                                                             |
| ------------- | ---------------------------------------------------------------------------------------------------------- |
| **File**      | Header, statistics, merge and split, playback, density, the thread manifest and export options             |
| **Records**   | The stitch-by-stitch record list and the direct range edits: trims, jumps, ties, micro-stitches and splits |
| **Studio**    | The larger record toolbox: find, filter, bookmarks, colour blocks, transform ranges and finish commands    |
| **Transform** | Move, rotate, mirror, recentre or scale the whole file                                                     |
| **Threads**   | Assign each colour block a needle and save the thread manifest                                             |
| **QC**        | Machine-time estimate, preflight, playback and the density heatmap                                         |
| **Compare**   | Compare this file with another DST, record by record and header by header                                  |

## File

The **File** tab is the overview. Its statistics count stitches, jumps, trims, colour changes, colours, logical records, size and run time. The **Header** table shows what the file said when it was read: label, stitch count, colour changes, records read and the +X, −X, +Y and −Y extents. A warning says when the header and records disagree. Header fields are always rebuilt from the records on export, so edits do not leave an old header behind. A file built inside the workshop has no separate header report; its fields are written from the records.

**Merge and split**:

- **Offset X** and **Offset Y** set where a merged file sits, then **Merge a DST…** brings its records into this file.
- **Split at record** cuts the file at the first record of the selected range. The File tab then offers **Export second part** and **Both as ZIP**. The ZIP holds both DSTs, and both thread manifests when **Save thread manifest** is on.
- **Playback** plays the records as the machine will sew them; the slider moves through them.
- **Density** is the same stitch-density view used on the canvas, drawn from the records rather than the design.

**Save thread manifest** is off by default, so an export asks for one file only. When it is on, a JSON file with each colour block's thread and needle is written beside the DST, because DST itself stores no colours. **Auto-trim before export** inserts a trim before any jump longer than the length beside it, so the machine cuts instead of carrying a loose thread across the fabric. The machine's DST trim profile comes from **Design ▸ Machine**.

## Records

The **Records** tab works on a range of records. **From** and **To** set it; the end is exclusive, as the hint beside it says. The direct actions are:

- **Delete range** removes the records.
- **Insert trim** adds a trim at the range start.
- **Split at record** cuts the file there.
- **To jumps** and **To stitches** convert the moving records in the range.
- **Remove micro-stitches** drops penetrations shorter than **Micro limit**.
- **Auto-trim long jumps** inserts trims before jumps longer than **Long jump**.
- **Tie in and off** adds tie stitches at the current **Tie length**.

Below those is **Stitch by stitch**, where one record can be edited at a time. Choose a record, change its command kind or X/Y position, then **Apply record**; **Revert** leaves it as it was. The record's **Actions** menu duplicates or deletes it, inserts another command before or after it, and nudges it by a step you set. A draft must be applied or reverted before you select another record, change tab, undo, export or close the workshop. The record table below the editor lists the range; click a row to select it, or set the start of the range from a row. Inserting before the end record keeps the file valid, and the export rebuilds the header. DST has no stop command, so a Stop record is written as a colour change.

## Studio

**Studio** is the record toolbox. The range-editing actions work on the **Selected range** or the current **Colour block**, whichever the scope switch says; the navigation and view tools apply to the whole record list.

| Group            | Tools                                                                                                                        |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Navigate**     | **Find a record** by number, kind or X/Y position; **Kind filter**; **Bookmarks**; **Colour filmstrip**                      |
| **View**         | **Zoom and pan**; **Display modes** (TrueView, wireframe, points, jumps, commands and grid); **Measure**; **Stitch lengths** |
| **Edit records** | **Transform range**; **Repeat and array**; **Reverse range**; **Re-space stitches**; **Align range**; **Snap to grid**       |
| **Sequence**     | **Reorder blocks**; **Merge blocks**; **Duplicate block**; **Delete block**                                                  |
| **Finish**       | **Basting box**; **Jump cleanup**                                                                                            |

The **Colour filmstrip** selects a whole colour block. **Bookmarks** keep named records for this workshop session; they point at record numbers, so a block edit can move what they point to. **Stitch lengths** draws a histogram and finds long stitches or thread nests. The sequence tools change the sewing order without rebuilding the design, and the last remaining colour block cannot be deleted. **Jump cleanup** splits jumps over the machine's limit into legal steps and removes zero-length or very short redundant jumps. **Basting box** adds a basting rectangle at a chosen margin and stitch length before the end record.

## Transform

**Transform** acts on the whole file: **Rotate 90° clockwise**, **Rotate 90° anticlockwise**, **Mirror horizontally**, **Mirror vertically**, **Recenter** and **Return to start**. **Scale** applies a factor from 0.1 to 5 and re-splits long stitches. Scaling raw records changes stitch density and row spacing; dense areas stay dense and open areas stay open. If density matters, change the design's objects instead of scaling the records.

## Threads

DST has no thread colours, so the workshop treats each colour change as a block and gives that block a needle. The table lists each block's colour, thread and code, stitches and trims. Set a needle from 1 to 36, or use **Number 1…n** to number the blocks in order. **Save needles with the design** stores the assignment in the editable design; the export also writes it to the manifest. The **Thread manifest preview** shows exactly what the JSON file will contain.

## QC

**QC** puts the production checks in one place. Set **Machine speed** in stitches per minute; the run time includes jumps, trims and colour changes. The statistics add stops to the counts from the File tab. **Preflight** lists every check with its result: a tick for a pass, ! for a warning, × for a failure. **Playback** uses the same record colours as the File tab (orange jumps, red trims, blue colour changes, purple stops and thread-coloured penetrations), and the **Density heatmap** shows where stitches pile up.

## Compare

**Compare** opens a second DST and compares it with this one. The summary says whether the records and the header match, how many records and stitches each has, the first differing record, both sizes and the largest stitch move. Records that differ are listed with their command kind and position. When the workshop still has the original raw DST bytes, it compares the actual 3-byte records as well; otherwise it compares logical records. Matching records with a different header is called out, because the machine reads the header.

## Exporting

**Export DST** writes the records as they stand, after the optional auto-trim. **Thread manifest** writes the JSON separately, and both are written when **Save thread manifest** is on. After a split, **Export second part** or **Both as ZIP** writes the two files. The workshop is not a second design editor: for fills, satins, lettering and stitch settings, change the design and reload **From design**. Use the workshop when the records themselves need checking or surgery.
