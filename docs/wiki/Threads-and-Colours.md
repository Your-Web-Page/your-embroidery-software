# Needles and colours

## Colours come from the machine's needles

Colours live on your machine's needles. There is no separate colour list or palette to manage: every design colour is on a needle, and every part of that colour uses it.

Open **Edit ▸ Machine settings…** (or the machine chip in the title bar). Add your machine with its number of needles, add or remove its hoops, then choose which needle sews each colour. A machine of your own keeps its needles and colours for every design you open; editing a listed machine makes a copy of your own.

## Choosing each colour's needle

The **Colours** list in **Machine settings** shows every colour in the design, how many parts use it, and the needle that sews it. Choose another needle in a colour's list to move that colour; every part of the colour follows it. Tap a colour to select all of its parts on the canvas.

When you add a machine, switch machine, open a design, paste parts from another design, undo or redo, every colour gets a needle automatically. A colour that matches a needle's thread takes that needle first; other colours take free needles. If a design has more colours than needles, colours share the closest needle and the machine stops so you can rethread it. Every colour stays on a needle, including a layered satin's inner thread.

To change the needle for the selected part's colour, use **Properties ▸ Needle**. It shows your machine's numbered needles; click one and every part of that colour follows it. You can choose any numbered needle, even when a colour is already loaded in someone else's needle.

In lettering, each colour of the text has its own needle picker. Each colour stop in a gradient and each stripe of a multicolour satin also picks from the machine's needles. New parts take the active needle's colour, or needle 1.

## Changing colours

To change a colour, change the needle in **Machine settings**: click the colour beside the needle and choose the new colour. The design colour loaded in that needle changes with it. When several colours share a needle for rethreading, only the loaded colour changes and the others keep theirs.

Two needles that share a colour sew as one colour block in the machine file, with no stop between them. When you switch machines or remove needles, colours move to the remaining needles automatically.

**View ▸ Stitch colours** can show **Design colours**, the **Colour sequence** or **Monochrome**, which is handy for checking the sew order.

## Gradients

Yes has three kinds of gradient. All of them use the **Gradient tool** (<kbd>G</kbd>): drag across a fill to set the direction.

- **Colour gradients**: multi-colour fills of the _Linear_, _Reflect_, _Radial_, _Conic_, _Mesh_ and _Points_ kinds. Click the gradient line to add a colour stop, and <kbd>Alt</kbd>-click a stop to remove it. Choose each stop's colour from your machine's needles. Every colour is its own layer on a shared stitch grid, so the density stays even. The colours mix with one of five dithers:
  - **Rows**: whole rows interleave, for smooth stripes and the fewest extra stitches
  - **Diffusion**: error diffusion, the most even and finest mix
  - **Woven**: an ordered pattern with a regular woven or pixel look
  - **Noise**: random, for an organic, painterly mix
  - **Bands**: no mixing, with hard colour edges

  Transition curves (_Linear_, _Smooth_, _Ease in_, _Ease out_, _Sharp_, _Steps_) and per-stop midpoints shape the blend. A new gradient starts with the fill's needle and a contrasting needle from your machine; with one needle, both stops use that needle.

- **Density gradients** (**Stitch ▸ Gradient ▸ Density gradient**): one colour that is dense where you start dragging and open where you stop. It's the classic shading effect.
- **Colour blending** (**Stitch ▸ Gradient ▸ Colour blending**): a second colour fades in over the first, using complementary densities. Both colours sew one shared set of rows, each row in one colour at a time, so the fill keeps an even density through the blend. Curved and flow fills do the same for colour gradients.
- **Rows across a gradient**: a straight-row gradient gets its rows across the gradient line, so each row is sewn in one colour. Redraw the line and the rows turn with it. Rows that run along a gradient split every row between the colours, and each colour's short pieces are joined by trims; the Issues list flags that, and **Turn rows across** fixes all the gradient's colours at once.

The density and blend profiles are _Linear_, _Ease in_, _Ease out_, _S-curve_, _Centre dense_ and _Centre open_.

Multicolour satin (**Colour stripes** in a satin's stitch options) works the same way: each stripe picks a needle, and **Split into stripes** replaces the column with one satin per stripe.
