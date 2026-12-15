# Threads and colours

## The Thread colours dialog

Open it with **Threads ▸ Thread colours…**, or with **Thread colours…** in Machine settings.

![The Thread colours dialog](images/threads.webp)

On the left are the threads your design uses, in sew order, with each one's stitch count and length. Each thread can have its own **weight** (when it is finer or heavier than the design's thread) and its own shortest stitch, **min**: stitches shorter than that are left out in that thread. Metallics fray and break on short stitches; about 2 mm for smooth metallics and 3 mm for twisted ones is a starting point to check on a test stitch-out. Empty uses the machine's minimum, and an object's own minimum (its _Commands_) wins over the thread's.

On the right are two tabs:

- **Thread charts**: 75 charts from Ink/Stitch, covering Madeira, Isacord, Brother, Janome, Gunold, Robison-Anton and more, plus Madeira Cotona charts. Search by name or code, or pick a colour to replace the selected thread. **164 more charts** from the Embroidery Nerds thread database are an optional download. Their author hasn't published a licence, so Yes can't include them, but **Preferences ▸ Downloads** fetches them from the author's repository in one click. Until then the chart menu shows a reminder.
- **My threads**: the spools you actually own. Add them from any chart, or add all of the design's threads in one click.

**Fit threads to…** swaps every colour in the design for the closest thread you have, either from _My threads_ or from a chart. Colours are compared the way your eye sees them (CIEDE2000), not by raw RGB values.

## The Threads menu

- **Fit design to My threads**, and **Revert fitted colours** if you change your mind
- **Match all to** the last chart you used
- **Merge similar colours**: join threads that are nearly the same, to save colour changes
- **Remove unused threads** and **Sort threads by sew order**
- **Palette ▸ Import thread palette** for `.gpl` palettes (Inkscape and GIMP use them too)
- **Thread list ▸ Apply thread list…** takes the colours from a TXT, COL, EDR or INF thread list, so you can match a file someone sent you. These are imports; Yes does not write a thread list or palette.

## Threads and needles

The thread in each needle is set in **Machine settings ▸ Needle board**. When an object is selected, the **Thread** section of **Properties** also shows the needle picker for that object: pick the needle that sews it, then change that needle's colour in the same place. A needle colour change changes every part sewn with that needle, and editing a machine that is not yours makes a copy of your own. The editor does not repeat a thread strip in the bottom bar.

To change the design's palette, open **Threads ▸ Thread colours…**. **View ▸ Stitch colours** can show _Thread colours_, the _Colour sequence_ or _Monochrome_, which is handy for checking the sew order.

## Gradients

Yes has three kinds of gradient. All of them use the **Gradient tool** (<kbd>G</kbd>): drag across a fill to set the direction.

- **Colour gradients**: multi-colour fills of the _Linear_, _Reflect_, _Radial_, _Conic_, _Mesh_ and _Points_ kinds. Click the gradient line to add a colour stop, and <kbd>Alt</kbd>-click a stop to remove it. Every colour is its own layer on a shared stitch grid, so the density stays even. The colours mix with one of five dithers:
  - **Rows**: whole rows interleave, for smooth stripes and the fewest extra stitches
  - **Diffusion**: error diffusion, the most even and finest mix
  - **Woven**: an ordered pattern with a regular woven or pixel look
  - **Noise**: random, for an organic, painterly mix
  - **Bands**: no mixing, with hard colour edges

  Transition curves (_Linear_, _Smooth_, _Ease in_, _Ease out_, _Sharp_, _Steps_) and per-stop midpoints shape the blend.

- **Density gradients** (**Stitch ▸ Gradient ▸ Density gradient**): one colour that is dense where you start dragging and open where you stop. It's the classic shading effect.
- **Colour blending** (**Stitch ▸ Gradient ▸ Colour blending**): a second colour fades in over the first, using complementary densities. Both colours sew one shared set of rows, each row in one colour at a time, so the fill keeps an even density through the blend. Curved and flow fills do the same for colour gradients.
- **Rows across a gradient**: a straight-row gradient gets its rows across the gradient line, so each row is sewn in one colour. Redraw the line and the rows turn with it. Rows that run along a gradient split every row between the colours, and each colour's short pieces are joined by trims; the Issues list flags that, and **Turn rows across** fixes all the gradient's colours at once.

The density and blend profiles are _Linear_, _Ease in_, _Ease out_, _S-curve_, _Centre dense_ and _Centre open_.
