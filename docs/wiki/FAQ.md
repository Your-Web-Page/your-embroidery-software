# FAQ and troubleshooting

## General

**Is Yes free?**
Yes. It's open source under the GPL-3.0-or-later, the same licence as Ink/Stitch, whose algorithms it builds on.

**Which embroidery machines does it work with?**
Designs leave Yes as **DST**, the common commercial format read by Tajima and most commercial machines, and by Brother, Janome, Melco, Pfaff, Singer, Barudan and others through their software or a USB stick. **Export** writes DST only. For files from elsewhere, Yes **imports** every format it supports, including PES, JEF, EXP, VP3 and 30 more. See [Export and print](Export-and-Print.md).

**Do I need an account?**
No. One auth key opens the editor. It comes from `AUTH_KEY` in the server's `.env` file, and you type it on the unlock screen once per device. There is no sign-up, email or password. See [Yes Cloud](Yes-Cloud.md#the-auth-key).

**Can I open my Ink/Stitch designs?**
Yes. Ink/Stitch SVGs open with their stitch settings. Yes does not write SVG; **Export** writes DST machine files.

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
- Yes writes DST, the most widely read machine format. If your machine wants PES, PEC or another format, convert the DST in the software that came with the machine.
- DST stores no thread colours: the machine stops at every colour change, so load the threads in the dialog's colour sequence.
- Choose the right machine in the Export dialog's **Machine** section, and check its stitch and colour-change limits.

**The colours on my machine's screen are different.**
DST stores no thread colours: the machine stops at every colour change and asks for the next thread, and the Export dialog lists them in that order. The `.yes` project keeps the real threads for editing. A PES, JEF or other imported file keeps the colours that format stores.

**The stitching puckers or the fabric shows through.**

- Choose the right **Fabric** preset in the title bar. It sets density, underlay and the starting pull compensation for that fabric (Wilcom's values, on each side: 0.20 mm on cotton, 0.35 mm on T-shirts, 0.40 mm on fleece; a satin's setting is both sides together). Adjust it under **Design ▸ Fabric & thread ▸ Pull comp.**, or calibrate the fabric (next point) to measure your own (see [Production tools](Production-Tools.md#fabric-and-thread)).
- Check the **Density map** (<kbd>Shift</kbd>+<kbd>D</kbd>) for areas that are too dense.
- Use the recommended **backing** and **topping** (**Design ▸ Fabric & thread**).
- **Calibrate the fabric** (the ruler button next to the fabric): sew one swatch, measure it, and new objects start from the pull compensation your setup needs (see [Production tools](Production-Tools.md#calibrate-a-fabric)).
- Sew **Test swatches** with a few densities or pull compensations and keep the best (see [Production tools](Production-Tools.md)).
- On towels and fleece, add **Knockdown** stitches.

**Small text looks messy.**
Use a pre-digitized embroidery font made for small sizes, and a finer thread. The **Issues** tab warns you about lettering too small for your thread, and **Design ▸ Fabric & thread** shows the smallest recommended text.

## The app

**How do I add a machine, hoop or needle?**
Open **Edit ▸ Preferences… ▸ Machine**. **Add machine** sets its name and needle count; **Add hoop** sets a hoop's name, size and shape; **Add needle** adds one to the machine. **Needle board…** sets the thread in each needle. See [Machine and hoop reference](Reference-Machines-and-Hoops.md).

**How do I find a command?**
On the desktop, press <kbd>Ctrl</kbd>+<kbd>K</kbd> and type. On a phone, open **☰ Menu** and use **Search every command**. Press <kbd>?</kbd> for every keyboard shortcut.

**Something looks wrong. How do I reset Yes?**
**Preferences ▸ Editing ▸ Reset every tool's settings**, **Preferences ▸ Digitizer ▸ Reset digitizer settings** and **Preferences ▸ Files & data ▸ Reset preferences** each reset one area. **View ▸ Panels ▸ Reset panel layout** puts the panels back where they started.

**Is the browser version different from the desktop app?**
They do the same things. A few features depend on the browser: **Video** needs one that can record (MediaRecorder). The desktop app uses your system's file dialogs, saves straight back to your file, and opens designs and pictures you double-click or open with Yes.

**Is there a phone or tablet version?**
Yes. At 860 px wide or narrower, the editor uses its touch shell: the canvas fills the screen, the tools are on the **Tools** button beside the zoom pill, the view modes are in the **Canvas menu** beside it, and the panels open from the task bar. Tauri can also build Android and iOS apps, which are still experimental.

**I found a bug or have an idea.**
Please open an issue on GitHub, with the design file if you can.
