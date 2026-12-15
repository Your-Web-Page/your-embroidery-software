# Files, history and mockups

These tools help you keep track of changes, move designs between devices, inspect DST files, show a customer the result and trace over a reference picture.

## History and compare

The **History** dialog lists every change since the design opened. Open it with **Edit ▸ History…** to see the steps with **Compare** buttons. On a phone, **History** is in the task bar.

![History dialog comparing an earlier version with Now](images/history.jpg)

Click a step to go back to it; the steps after it stay available as **Redo**, and clicking an undone step goes forward again. Click **Compare** beside a step to see that version against **Now**. The comparison shows stitch pictures, the objects and stitch types, colours, stitch count, finished size, name, hoop and the change between them. From the comparison you can restore that version, and the design as it is now stays in history as a step you can return to.

## The editor's folder

**File ▸ Files…** opens the folder beside the editor. It lists every folder and file there, so you can open a saved design, upload a file, make a folder, rename or delete items. The same folder appears when you pick a design or picture from the library.

![The editor's folder dialog](images/files.jpg)

You can also drop a file into the folder from your computer. Use **This computer…** in an open dialog to pick a file directly from your device instead of the folder.

## Save to Yes Cloud

**File ▸ Yes Cloud…** saves the design to the server as a `.yes` project and lists the designs already saved there. Type a name under **Save this design** and click **Save to cloud**. Use **Open** beside a saved design to open it in a new tab, **Refresh** or **Load older designs** to update the list, and the delete button to remove a design from the cloud. A design opened from Yes Cloud keeps saving back to it, and auto-save keeps the saved copy up to date while you edit. If the editor is not unlocked on this device, the dialog offers **Unlock again** and an **Open the admin panel** link; your current workspace stays open.

![The Yes Cloud dialog when the editor is not unlocked on this device](images/cloud.jpg)

## DST workshop

**File ▸ DST workshop…** opens the exact records a Tajima machine will read from a DST file. The tabs are **File** (header and file inspection), **Records** (the individual stitch, jump, trim and colour-change records), **Studio**, **Transform** (move, scale, mirror and rotate), **Colours**, **QC** and **Compare**.

![DST workshop on the File tab](images/dst-workshop.jpg)

Use the workshop to check header details, adjust the record list, reorder or edit stitches, fix colours and review quality checks. **Compare** lets you choose another DST file and see the differences between the two. Undo and redo work on workshop edits, and **Export DST** writes your changes to a new file.

## Rebuild shapes from stitches

Imported machine files contain stitches rather than editable shapes. Select one or more stitched objects and open **Path ▸ Convert ▸ Rebuild shapes from stitches…** to trace them back into fills or outlines.

![Rebuild shapes from stitches dialog](images/rebuild.jpg)

Choose what to rebuild: **Filled areas**, **Open fills** or **Closed lines**. Set **Buffer**, **Inset**, **Smoothness** and **Threshold** (the smallest area worth keeping), choose **Stitch as** **Fill** or **Outline**, and turn on **Keep original** to keep the imported stitches beside the new shapes. The preview shows the traced result; click **Replace with shapes**, or **Add shapes** when **Keep original** is on, to add the editable objects.

## Customer mockup

**File ▸ Customer mockup…** shows how the finished embroidery will look on a shirt, ready to show a customer or save as a picture.

![Customer mockup dialog on the built-in shirt](images/mockup.jpg)

Use the built-in shirt or click **Open photo…** to load the customer's garment photo. Photos stay on your computer and are never uploaded. Place the design by dragging it on the preview or use the sliders: **Garment width**, **Design width**, **Across**, **Down** and **Rotation**. For the built-in shirt you can also change the **Fabric colour**. Click **Export PNG** to save the mockup as an image.

## Reference pictures

Reference pictures sit under the stitch layers for tracing, and they are never stitched. Add one with **File ▸ Add reference picture…**, the **+** in **Layers ▸ References**, or by dropping or pasting a picture onto the canvas.

![A reference picture added to the design](images/reference.jpg)

The reference bar above the canvas adjusts the selected picture: opacity, **Behind** or **Over** placement, width and height, **Fit to hoop**, mirror, **Straighten**, **Greyscale**, lock and remove, and **Auto-digitize** to turn the picture into stitches. Click **Done** when the picture is placed. References stay with the design and can be shown, hidden or removed from **Layers ▸ References**.
