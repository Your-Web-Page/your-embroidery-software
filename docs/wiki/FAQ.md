# Troubleshooting

Common questions, what the Issues tab checks, and fixes you can try before you sew.

![The Issues tab listing sewing warnings](images/issues.jpg)

## The Issues tab

Open the **Issues** tab beside **Layers**. It lists sewing problems with a short reason and a fix button where one exists. The badge shows how many issues there are, and markers appear on the canvas while the tab is open. Click **Stitch ▸ Troubleshoot** or **View ▸ Panels ▸ Issues** to bring it forward.

Issues include:

- **Outside the hoop** or **Outside the field**: an object sticks out of the sewing area. Move it inside, scale it, fit the hoop to the design, or use **Export for a large design…**.
- **Satin too wide** or **Satin too narrow**: wide satin stitches can snag and loop; narrow ones may not cover. Split the column, reduce its width, or switch to a fill.
- **Very small fill**: fills under about 2.5 mm look lumpy. Use satin or running stitch instead, or enlarge the shape.
- **Long stitches**: stitches over the limit may snag. **Issues** warns about them but gives no fix button. Shorten the stitch in its settings or lower **Max stitch**, and check the file in the **DST workshop** before you export.
- **Needle holes pile up** and **Many short stitches**: the needle hits the same spot or sews dense short stitches that tear fabric. Reduce stitch count, loosen the density, or thin the underlay.
- **Lettering too small for the thread**: fine details fill in. Increase the cap height or choose a bolder font.
- **Produces no stitches**: a shape is too small or invalid for its stitch type. Enlarge it or change the stitch type.
- **Line runs over itself**, **Line on top of another line**: two lines overlap. Remove the extra line or reroute it.
- **Very short running stitches**: running stitches under 1 mm tend to break the thread. Use the fix to set them to 1.5 mm, or increase the stitch length.
- **Rows run along the gradient**: every row is split between the colours. Turn the rows across the gradient so each colour sews whole rows.
- **3D foam goes last** and **Layered 3D satin too narrow**: foam stitches are sewn too early or too narrow for the stack.
- **Sewn-through connection shows**: a connection you set to sew across is not covered by stitching on top. Change the connection to a trim or jump in **Layers** or the context bar.
- **Very large design**: the design has a very high stitch count. Consider **Stitch ▸ Reduce stitch count…** and **Stitch ▸ Remove hidden stitching**.

## Questions and fixes

**The design does not fit the hoop.**  
Choose **Object ▸ Scale to fit hoop** or **Object ▸ Centre in hoop**, pick a larger hoop in **Properties ▸ Design ▸ Hoop**, or use **Fit to design** to make a custom hoop around the design. For designs larger than any hoop, use **File ▸ Export for a large design…**.

**The fabric puckers or the design pulls in.**  
Choose the right **Fabric** preset, use underlay, raise **Pull comp.**, and calibrate the fabric with a sewn swatch. Use **Stitch ▸ Basting** for stretchy or hard-to-hoop fabric, and let **Stitch ▸ Remove hidden stitching** cut bulk under overlapping objects. For towels, fleece and faux fur, turn on **Knockdown**.

**Stitches are too dense, stiff or heavy.**  
Open **Stitch ▸ Reduce stitch count…** to preview and apply a lighter fill or satin, or loosen **Density** and **Underlay** in **Properties ▸ Selection**. **Stitch ▸ Test swatches…** helps you compare settings on scrap fabric.

**Thread breaks or the needle breaks.**  
Check **Min. stitch** and **Max. stitch** in **Properties ▸ Design ▸ Stitch-out**, reduce dense piles with **Reduce stitch count**, and leave **Avoid holes** on. Fix any **Needle holes pile up** or **Many short stitches** issues first.

**The colours on the machine are wrong.**  
A DST file has no colour data. Load the threads in the order shown in the Export dialog's colour sequence, and set each colour's needle in **Machine settings ▸ Colours**.

**I lost a change or saved over a design.**  
Open **Edit ▸ History…** to go back to an earlier step or compare it with **Now**. With **Autosave** on, a recovery copy is kept while you work; **Preferences ▸ Files & data** explains how to clear it. Undo history has a limit, so save often.

**Lettering will not edit as text any more.**  
Mirroring, skewing or non-uniformly scaling turns text into shapes. Press **Undo** to bring back editable text, or keep using the result as shapes.

**I cannot move or delete an object.**  
It is locked. Unlock it with the lock button in **Layers** or **Object ▸ Unlock all**. Hidden objects are not stitched or exported; use **Object ▸ Show all** to bring them back.

**The 100% view is not real size.**  
Calibrate the screen with **View ▸ Calibrate the screen…** and a real ruler, so **Actual size (100%)** matches millimetres.

**A jump stitch is left between parts.**  
Turn on **View ▸ Show ▸ Jump stitches** and click the jump to choose **Trim**, **Jump** or **Sew**. Lower **Trim jumps over** in **Properties ▸ Design ▸ Stitch-out**, or use **Path ▸ Route** to join lines and add hidden travel under satin columns. Check **Thread cutter** to match the machine's own cutter.

**Yes Cloud will not open my designs.**  
If the editor is not unlocked on this device, the Yes Cloud dialog offers **Unlock again** and an **Open the admin panel** link. The server address is set on the unlock screen. Your workspace stays open while you unlock.

**The update check fails.**  
**Help ▸ Check for updates…** looks for builds on the Yes Cloud server the app uses. Check the server address on the unlock screen, then try again.

**Where did my recent designs go?**  
The **Recent** list only lasts for the current session. Saved designs stay in your folder on the server and appear under **Designs** on the start screen and in **File ▸ Files…**.

**Do my machines and settings follow me to another device?**  
Yes, when you use a Yes Cloud account. Machines, hoops, needle boards, theme, panel layout and Preferences load on each unlocked device. The first device to unlock shares its machines; after that, the copy saved last wins. On a server, the app keeps nothing on the device after it closes and loads everything from the server at the next launch.

**I cannot find a command.**  
Press `Ctrl+K` and type part of its name, or press `?` to search every shortcut. The [Desktop and phone reference](Reference-Desktop-and-Phone.md) lists every menu.
