# Machine and hoop reference

The machine, its hoops and the thread in each needle are one setup, and they live together. **Machine settings** is the place to set all three. Open it from **Edit ▸ Preferences… ▸ Machine**, from the machine chip in the title bar, or from the first screen of a new design. To pick the needle for one object and change that needle's colour, use the **Thread** section of **Properties** while the object is selected.

A new design opens that screen first. It starts on the machine you used last, in one of that machine's hoops. Choose the machine, its hoop and the thread in each needle, then choose **Start designing**.

## The machine

Yes starts with no machine in the list: every machine is one you add. **Generic (design hoop)** stands in until you add one: it has 1 needle and no hoops, and checks the design against the hoop you set.

Add as many machines as you use. Each one keeps:

- its **needles** (1 to 16), each with its own thread colour,
- its **hoops**, which belong to the machine, not to a global hoop list,
- its own settings for the stitch-out and time estimates.

A machine of your own starts with one round 100 × 100 mm hoop. Add more hoops in the same screen.

To add a machine, choose **Add machine** in **Preferences ▸ Machine**, give it a name and its needle count, and choose **Add machine**. It opens on its first hoop. Changing the needles or a thread colour on a listed machine makes your own copy of it, so the machine you added stays as it comes.

**Rename** changes the name of one of your own machines: choose it, type the new name and choose **Save**. Two machines cannot share a name.

The facts line under the machine lists its needles, its hoops and its field. **Forget this machine** removes one of your own machines from this device; the designs that used it keep their colours.

## The hoop

The **Hoop** list holds the hoops of the selected machine. Choose one, or choose **Fit to the design** to make a custom hoop round the whole design with a 10 mm margin.

Choose **Add hoop** in **Preferences ▸ Machine** or **Add or remove hoops…** in Machine settings to change the machine's hoops:

- **Add hoop** takes a name, a width, a height and a shape: **Square**, **Rounded** or **Oval** (a round hoop when the sides are equal). The name defaults to the size.
- **Remove** takes a hoop off the machine. A machine keeps at least one hoop.
- A hoop that the design already uses but the machine no longer lists shows as **Current** in the list.

The hoop's width, height and shape are also in **Design ▸ Hoop**. The shape is **Square**, **Rounded square** or **Oval**; the same size in different shapes gives different usable corners. The title bar's Hoop picker lists the same machine hoops on the desktop. The canvas draws the hoop to scale, with the sewing field shaded.

## Needles

Each machine has its own board: one card for each needle, with the thread in it. The board stays threaded from one design to the next, because it belongs to the machine, not to the design.

- Choose a needle's colour with its swatch. Parts that sewed with the old colour change too.
- Select parts on the canvas, then choose the needle that should sew them. **Sew selection** moves the selected parts to that needle.
- **Parts** lists every part and the needle it uses, so you can change one without selecting it on the canvas.
- A colour in the design that is not on any needle is listed below the board, with a button to select its parts.

A new design has no parts yet, so the board only shows the needle colours. Add a needle with **Add needle** in **Preferences ▸ Machine**; remove the last one with **Remove needle**.

## Where to change it

| Where                             | What it opens                                                      |
| --------------------------------- | ------------------------------------------------------------------ |
| **Edit ▸ Preferences ▸ Machine**  | Add machines, hoops and needles; open the needle board      |
| New design                        | Machine settings, before the canvas                         |
| The machine chip in the title bar | Machine settings                                            |
| The title bar Hoop picker         | The machine's hoops, custom sizes and **Machine settings…** |
| The spool button on the rail      | Machine settings                                            |
| **Design ▸ Machine**              | A summary, plus a button to Machine settings                |
| **Threads ▸ Thread colours…**     | The design's palette; the needle board sets the spool        |
| **Design ▸ Hoop**                 | The design's hoop size, shape and **Machine settings…**     |

Your machines and their hoops are saved on this device and, on a Yes server, in its settings, so another computer that unlocks the same server sees them too. A design keeps its own machine and hoop in its `.yes` file, so it opens the same way on another computer.

## Stitch-out settings

Under **Design ▸ Stitch-out**:

| Setting                     | What it does                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------- |
| **Tie-in / tie-off**        | Adds anchor stitches at the start and end of every piece                                          |
| **Start lock / End lock**   | The shape of the anchor: half stitch, back and forth, or one of the shaped locks                  |
| **Lock size / Lock length** | Scale or length of the chosen lock                                                                |
| **Trim jumps over**         | Jumps longer than this are tied off and cut rather than left as a loose thread                    |
| **Thread cutter**           | **Cuts every trim**, **Cuts longer jumps only** (with its own distance) or **None: snip by hand** |
| **Min. stitch**             | Stitches shorter than this are dropped, preventing thread nests and needle breaks                 |
| **Max. stitch**             | Stitches longer than this are split, preventing snags                                             |

The **Settings preset** row in **Design ▸ Machine** loads **Ink/Stitch**'s stitch-out values. It does not change the machine or its hoops.

**Time estimates** uses the speed, trim time and colour-change time in its own section. A one-needle machine waits for you to rethread, so its colour-change time is longer.

## Which hoop does Yes check against?

The Export dialog's pre-flight check measures the design against its hoop and the machine's field. **Generic (design hoop)** uses only the hoop. The check reports a design that is too big, too many colour changes for the machine, or a stitch count over the machine's limit. The Issues panel also warns about objects outside the hoop while you design. Neither check changes the design.

See [Export and print](Export-and-Print.md) for DST export, imports and the checks.
