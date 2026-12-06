# FAQ and troubleshooting

## General

**Is Yes free?**
Yes. It's open source under the GPL-3.0-or-later, the same licence as Ink/Stitch, whose algorithms it builds on.

**Which embroidery machines does it work with?**
Designs leave Yes as **DST**, the common commercial format read by Tajima and most commercial machines, and by Brother, Janome, Melco, Pfaff, Singer, Barudan and others through their software or a USB stick. For files from elsewhere, Yes **imports** PES, PEC, JEF, EXP, VP3, XXX, U01, TBF, SEW and many more — only the export is limited to DST. See [Export and print](Export-and-Print.md).

**Can I open my Ink/Stitch designs?**
Yes. Ink/Stitch SVGs open with their stitch settings. Yes does not write SVG: every design export is DST.

**Can I open embroidery files I bought?**
Yes reads 40 machine formats. Machine files only contain stitches, not shapes, so you can recolour, resize a little, combine and re-export them. For real editing, **Path ▸ Convert ▸ Rebuild shapes from stitches…** turns the stitches back into editable shapes.

**Does the AI in the digitizer send my pictures anywhere?**
No. The models are bundled with Yes and run on your own computer. See [Auto-digitize](Auto-Digitize.md#on-device-ai).

**Can I sell designs made with the bundled fonts?**
The bundled ones, yes, within their licences (SIL OFL, Creative Commons BY / BY-SA / BY-ND or public domain). **Help ▸ Licences** lists every font with its licence. The eight non-commercial fonts aren't bundled. If you download them in **Preferences ▸ Downloads**, you accept their licence (CC BY-NC-SA 4.0), which rules out commercial use.

**Why are some fonts and thread charts a separate download?**
Yes only includes content it may share with everyone, including people who sell or redistribute it. Eight fonts allow only non-commercial use, and the Embroidery Nerds thread charts have no licence at all, so they can't be part of Yes. **Preferences ▸ Downloads** shows each one's licence, and one click downloads it from its author to your device. Nothing else changes: they then work like the bundled ones.

## Saving

**Where is my work saved?**
In the desktop app, **Save** writes a `.yes` file wherever you choose, and saves back to it next time. In the browser, Yes also **autosaves** the current design in the browser's storage, so it's still there when you come back. Autosave can be turned off, and the autosaved design cleared, under **Preferences ▸ Files & data**. Save a `.yes` file for anything you want to keep.

**I exported a DST. Why can't I edit my lettering in it any more?**
Machine files hold only stitches. Keep the `.yes` project. It keeps every shape, setting and text editable.

## On the machine

**My machine doesn't show the design, or rejects the file.**

- Check that the design fits your machine's hoop. The Export dialog warns you if it doesn't.
- The export is always DST. Check that your machine or its software reads DST; the Export dialog warns when the chosen machine profile says it does not.
- DST stores no thread colours. The machine stops at every colour change; load the threads in the dialog's colour sequence. If your machine expects another format, import the DST into the software that came with it and save there.
- Choose the right machine in the Export dialog's **Machine** section, and check its stitch and colour-change limits.

**The colours on my machine's screen are different.**
DST stores no thread colours at all. The machine stops at every colour change and asks for the next thread; the Export dialog lists them in that order. Load the spool it asks for rather than expecting the screen to show your exact thread. The `.yes` project keeps the real threads for editing.

**The stitching puckers or the fabric shows through.**

- Choose the right **Fabric** preset in the title bar. It sets density and underlay for that fabric. Pull compensation is off until you calibrate the fabric (next point), as in Ink/Stitch, or choose a fabric **Preset** with ready-made numbers (see [Production tools](Production-Tools.md#fabric-and-thread)).
- Check the **Density map** (<kbd>Shift</kbd>+<kbd>D</kbd>) for areas that are too dense.
- Use the recommended **backing** and **topping** (**Design ▸ Fabric & thread**).
- **Calibrate the fabric** (the ruler button next to the fabric): sew one swatch, measure it, and new objects start from the pull compensation your setup needs (see [Production tools](Production-Tools.md#calibrate-a-fabric)).
- Sew **Test swatches** with a few densities or pull compensations and keep the best (see [Production tools](Production-Tools.md)).
- On towels and fleece, add **Knockdown** stitches.

**Small text looks messy.**
Use a pre-digitized embroidery font made for small sizes, and a finer thread. The **Issues** tab warns you about lettering too small for your thread, and **Design ▸ Fabric & thread** shows the smallest recommended text.

## The app

**How do I find a command?**
Press <kbd>Ctrl</kbd>+<kbd>K</kbd> and type. Press <kbd>?</kbd> for every keyboard shortcut.

**Something looks wrong. How do I reset Yes?**
**Preferences ▸ Editing ▸ Reset every tool's settings**, **Preferences ▸ Digitizer ▸ Reset digitizer settings** and **Preferences ▸ Files & data ▸ Reset preferences** each reset one area. **View ▸ Panels ▸ Reset panel layout** puts the panels back where they started.

**Is the browser version different from the desktop app?**
They do the same things. A few features depend on the browser: the **System fonts** tab needs a browser that can list local fonts, and **Video** needs one that can record (MediaRecorder). The desktop app uses your system's file dialogs, saves straight back to your file, and opens designs and pictures you double-click or open with Yes.

**Is there a phone or tablet version?**
Not yet. Tauri can build for Android and iOS, but the mobile apps are still experimental.

**I found a bug or have an idea.**
Please open an issue on GitHub, with the design file if you can.
