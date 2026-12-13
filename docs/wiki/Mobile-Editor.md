# The mobile editor

On a phone or a small tablet the editor becomes one canvas-first workspace: the design fills the middle, the tool's options sit above it, the tools live on the Tools button beside the zoom pill, the view modes in the canvas menu beside it, and the panels float over the design from a bar at the bottom. It is the same design, the same stitch engine and the same commands as the desktop app — only the chrome is built for a thumb and a pen.

The app switches to this workspace when the window is 860 px wide or less, and back to the desktop workspace when it widens. Every width in between keeps the same design open, so you can start on a tablet and finish on a computer.

## The screen at a glance

```
┌──────────────────────────────────────────┐
│ ☰  design name ⌄  Docs  ↶  ↷  Save Export │
├──────────────────────────────────────────┤
│ tool options, scrolling sideways         │
├──────────────────────────────────────────┤
│                                          │
│                 canvas                   │
│                                          │
│    − 100% + Fit  Tools  ⋯                │
│  12,967 st · 85 × 52 mm · 1 min 25 s      │
├──────────────────────────────────────────┤
│  Layers  Properties  Colour  History  AI │
└──────────────────────────────────────────┘
```

| Part            | What it holds                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------- |
| **Top bar**     | Menu, the design's name (opens Designs), Docs, undo and redo, Save and Export                     |
| **Options bar** | The desktop's context bar: the tool's or the selection's settings, scrolling sideways             |
| **Tools**       | The button beside the zoom pill, showing the tool in hand: opens the tools drawer                 |
| **Canvas menu** | Beside it: the three view modes and Finished piece                                                |
| **Canvas**      | The hoop and the design, with the zoom pill, the menu, the size readout and the stitch-out player |
| **Task bar**    | The panels: Layers, Properties, Colour, History and AI                                            |
| **Panel**       | The floating panel the task bar opened, over the canvas and above the task bar                    |

## The top bar

- **Menu** (☰) opens every menu the desktop's menu bar has — File, Edit, Object, Create, Path, Stitch, Threads, View, Tools and Help — with the same commands, check marks and disabled states. It also holds the actions the desktop keeps around its canvas: the stitch-out player and its video, Follow the needle, the player's start and end, playback speed, the Optimise steps, screen calibration and the panels. Type in **Search every command** to find one by name or by the menu it lives in.
- **Docs** (the book) opens the guide without leaving the design: the same pages as **Help ▸ Docs**, with a search, the page list, Back and links that stay in the reader. It opens on the page, not with the keyboard up, so the guide is readable straight away.
- **The design's name** opens **Designs**, and its caret shows it is a menu. There are the designs open in this session, and **New design**, **Rename**, **Save**, **Close this design**, **Files** and **Yes Cloud**. A dot beside the name means the design has changes that are not in a file yet. **New design** opens a blank design and its **Machine, hoop & needles** screen first.
- **Undo** and **Redo** are one tap each; hold either one to step through several changes without lifting your finger.
- **Save** writes the design to a file, and is dimmed when everything is saved.
- **Export** opens the Export dialog with the pre-flight check; its **Send** panel sends the design to a machine on the network. On a phone 330 px wide or narrower, Export leaves the top bar to leave room for the design's name; it stays in **File ▸ Export embroidery…** and the command sheet.

## The ten menus, one by one

Every command has one home, and the phone's **Menu** shows the same ten menus as the desktop, with the same commands, ticks and disabled states. The counts in the sheet are the commands in each menu; the table is the map.

| Menu        | What it holds                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **File**    | New design, Open, Save and Save as; import artwork or an embroidery file; Auto-digitize and cross stitch from a picture; export, DST workshop, Export each group as ZIP, Batch export formats and Customer mockup; Print / PDF (the production sheet)                                                                                                                                                                                         |
| **Edit**    | Undo and redo; cut, copy, paste and paste in place; duplicate and delete; select all and select same; stitch properties; Preferences                                                                                                                                                                                                                                                                                                          |
| **Object**  | Arrange, align and distribute; mirror and rotate; repeat; group and ungroup; lock, hide and show; the stitch order and the connections between objects                                                                                                                                                                                                                                                                                        |
| **Create**  | Monogram, border and frame, quilting, in-the-hoop projects, photo stitch, reusable lettering and logo styles, and the fabric presets                                                                                                                                                                                                                                                                                                          |
| **Path**    | Join, break and close paths; convert a path to satin, fill or running; path effects; simplify; node actions; cutwork segmentation                                                                                                                                                                                                                                                                                                             |
| **Stitch**  | Appliqué and its cutting file; specialty textures and device guides; gradients, cross stitch and knockdowns; basting; test swatches and fabric calibration; **Optimise stitch order**, **What Optimise may change** and **AI optimise…**; hidden stitching; Smart edit and cleanup; Troubleshoot                                                                                                                                              |
| **Threads** | **Thread colours** (its crosshair selects a thread's objects); select the active thread's objects; fit the design to My threads and revert it; match a chart; merge similar colours; remove unused colours                                                                                                                                                                                                                                    |
| **View**    | The three view modes and the finished piece; **Show** (jumps, pins, underlay, grid, fabric, grid spacing and the **density map**); **Stitch colours** and **Only the active colour**; snapping; the zoom menu, including **Calibrate the screen…**; the **stitch-out player**, **Record stitch-out video**, **Follow the needle**, **Playback speed**, **Stitch-out: to the start** and **to the end**; the panels; the theme; shortcut hints |
| **Tools**   | All 16 drawing and editing tools, with their desktop shortcuts                                                                                                                                                                                                                                                                                                                                                                                |
| **Help**    | The guide; the command palette; the shortcut sheet; the Ink/Stitch reference; optional downloads; licences; About                                                                                                                                                                                                                                                                                                                             |

## The options bar

The strip under the top bar is the desktop's context bar, so it always shows the settings that matter right now: the fill angle and row spacing of a selected fill, a satin's width, the shape and stitch type of a drawing tool, or the text and font of a lettering object. Swipe it sideways when a tool has more options than fit; the strip fades at the edge that still has more. When the tool in hand is one of the **More tools**, its name stands at the start of the strip.

With one or more objects selected, **Delete** stands at the right end of the options bar, apart from the scrolling settings: one tap removes the selected objects, and **Undo** in the top bar brings them back. If any selected object is locked, the button reads **Locked** and refuses, so a mixed selection is never partly deleted by surprise; unlock it in **Layers** first. The same **Delete** and the same rule are at the foot of a layer row's **•••** menu.

Everything the strip cannot hold — the transform fields, the thread picker, the full stitch settings, the hoop and fabric — is in **Properties**.

## The Tools button, the Canvas menu and the drawer

The **Tools** button sits beside the zoom pill and shows the tool in hand, so the tool is always one tap away. It opens the **Tools** drawer over the canvas, and the button's icon shows which tool is in hand.

The **⋯** at the right end of the pill opens the **Canvas menu** upwards, so the canvas keeps its full width. It holds the view modes:

- **Vector view**, **Stitch view** and **Realistic view** switch the canvas; the view in use is ticked.
- **Finished piece** hides the jump threads you snip by hand and the basting you pull out. It is unavailable in Vector view, where there are no jumps to hide.

The drawer groups the tools into one row per kind of work. A single-tool row picks that tool; a row with alternatives opens its own list:

| Row            | Tools behind it                                          |
| -------------- | -------------------------------------------------------- |
| **Select**     | Move, resize, rotate and skew objects                    |
| **Nodes**      | Move points and handles, shape curves                    |
| **Pan**        | Move the canvas                                          |
| **Draw**       | Pen, Curve and Freehand                                  |
| **Satin**      | Satin columns, drawn stroke by stroke                    |
| **Shapes**     | Shape (rectangles, polygons, stars and more) and Ellipse |
| **Lettering**  | Stitched text, straight or on a curve                    |
| **Gradient**   | Colour gradients, shading and density blends             |
| **More tools** | Measure, Direction, Split, Builder and Cut               |

The **More tools** row holds the five tools a design needs less often: **Measure** (distance and angle), **Direction** (guides that steer a satin's stitch angle), **Split** (cut a fill into satin columns), **Builder** (combine overlapping shapes) and **Cut** (cut a path at a point or a fill in two). Once you pick one, its name stands at the start of the options bar.

At the foot of the drawer:

- **Import** opens SVG artwork, an embroidery file or a picture.
- **Auto-digitize** turns a picture into stitches.

The drawer scrolls when the window is short; its ends fade instead of showing a scrollbar. The foot stays put, so **Import** and **Auto-digitize** are always one tap away. Picking a tool closes the drawer and returns you to the canvas. **Colour** on the task bar opens **Machine, hoop & needles**; once the design has parts, **Thread colours…** is in that screen's footer.

## Panels and the task bar

The task bar at the bottom holds the panels, as a studio app keeps its panels within reach of the thumb:

| Panel          | What it shows                                                                                                                                                                                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Layers**     | Every object in stitch order, with **Layers** and **Issues** tabs; the badge counts the objects and the Issues tab counts what needs checking. The **•••** on a row (or a press-and-hold) opens its actions: group, select same, show only this, lock and delete |
| **Properties** | The selection's settings, or the whole design, with **Object** and **Design** tabs                                                                                                                                                                               |
| **Colour**     | Opens **Machine, hoop & needles**: the machine, its hoops and the colour in each needle; once the design has parts, **Thread colours…** is in its footer                                                                                                         |
| **History**    | Every change since the design opened; tap a step to go back to it                                                                                                                                                                                                |
| **AI**         | The AI assistant: ask about the design, or where any tool, setting or command lives on this phone and on the desktop                                                                                                                                             |

One panel is open at a time, and it floats over the canvas instead of pushing the design aside. Its tabs stay at the top, the chevron grows it over half the screen, and its × closes it — as does the task bar button that opened it. Tapping another panel button replaces the open panel. On a short landscape window the panel moves to the right of the canvas and the canvas makes room for it, so the design stays in view.

While the **Issues** tab is open, its markers appear on the canvas, exactly as on the desktop. **Properties ▸ Design** holds the hoop, the fabric, the stitch processing and the machine — the settings the desktop keeps in its title bar and right panel.

## The canvas

- **View modes** are in the **Canvas menu** beside the zoom pill: Vector, Stitch and Realistic, plus the scissors for the finished piece. The same modes are in **☰ Menu ▸ View**. The look of each is the same as on the desktop.
- **Menu ▸ View** holds the rest of the canvas's settings: the **density map**, the stitch-colour diagnostics, **Only the active colour**, snapping, the zoom menu with **Calibrate the screen…**, and the panels.
- **View ▸ Stitch-out player** opens the player above the task bar: a timeline of the design's colour blocks. The transport steps block by block or plays; the timeline zooms; **Follow the needle** keeps the design in view; **Record** saves the stitch-out as a video; the × closes it. On a narrow phone the header keeps the transport, timeline zoom, Follow, Record and Close; the start and end are **View ▸ Stitch-out: to the start** and **to the end**, and the playback speed is **View ▸ Playback speed**.
- The **zoom pill** at the bottom holds the **Tools** button, −, the zoom readout, +, **Fit** and the **⋯** that opens the Canvas menu. Tap the readout to fit the hoop; **Fit** puts the whole design on screen.
- The **size readout** near it shows the total stitch count, the design's size in millimetres and the estimated sewing time; on a narrow phone it sits above the pill so both stay readable.
- **Generating stitches…** appears while the engine is planning.

## Drawing with a finger or a pen

- One finger or the pen uses the tool in hand. Two fingers pinch to zoom and drag to pan from any tool, so you seldom need the Pan tool.
- Tap the **Tools** button to switch tools, or the **Canvas menu** to switch views; either closes when you pick one.
- Hold Undo or Redo to repeat it.
- The options bar fades at the edge where more continues.
- A dialog fills the screen, with its buttons clear of the home bar.
- On Android, **Back** closes the open menu, drawer or panel first, then the tool in hand returns to Select, and only then does Back leave the app.

## What is different from the desktop

![The same design in the desktop workspace, with its tool rail, layers and properties panels around the canvas](images/desktop-workspace.jpg)

| Desktop                                              | Phone and tablet                                                                                                                                                                                                              |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Menu bar                                             | **Menu** in the top bar, searchable                                                                                                                                                                                           |
| Design tabs                                          | **Designs**, opened by the name in the top bar                                                                                                                                                                                |
| Context bar                                          | The options bar under the top bar                                                                                                                                                                                             |
| Tool rail                                            | The **Tools** button beside the zoom pill, with the less-used tools in **More tools**                                                                                                                                         |
| Canvas view modes                                    | The **Canvas menu** beside the zoom pill                                                                                                                                                                                      |
| Docked Layers / Issues and Properties                | Floating panels from the task bar                                                                                                                                                                                             |
| Bottom bar: swatches, zoom, stats, Animate and Video | **Colour** on the task bar and **Threads ▸ Select the active thread's objects**, the zoom pill and the size readout; **View** has the stitch-out player, its video, Follow, playback speed, and **to the start / to the end** |
| Title bar: fabric and hoop, Optimise                 | **Properties ▸ Design** for fabric and hoop; **Stitch** for **Optimise stitch order** and **What Optimise may change**                                                                                                        |
| Keyboard shortcuts                                   | Touch, pen and the hold gestures                                                                                                                                                                                              |
| Hints line                                           | Not shown                                                                                                                                                                                                                     |
| Movable, resizable dialogs                           | Full-screen dialogs                                                                                                                                                                                                           |

## Finding a setting

| You want to change…                                  | Open                                                                                                                                         |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| The hoop, fabric, basting or machine                 | **Properties ▸ Design**                                                                                                                      |
| An object's thread or stitch settings                | **Properties ▸ Object**                                                                                                                      |
| What sews on top of what                             | **Layers**                                                                                                                                   |
| Group, lock, delete or show only a layer             | **Layers**, then **•••** on its row (or press and hold it)                                                                                   |
| A sewing problem                                     | **Layers ▸ Issues**                                                                                                                          |
| A thread colour or a spool                           | **Colour** on the task bar, then **Thread colours…** in its footer                                                                           |
| The machine, hoop or needles                         | **Colour** on the task bar                                                                                                                   |
| An earlier version of the design                     | **History**                                                                                                                                  |
| Preferences, export, files or the guide              | **Menu**                                                                                                                                     |
| A drawing tool                                       | The **Tools** button beside the zoom pill                                                                                                    |
| A view or the finished-piece preview                 | **Canvas menu**, or **View**                                                                                                                 |
| What Optimise may change                             | **Stitch ▸ What Optimise may change**                                                                                                        |
| The stitch-out player or a video                     | **View ▸ Stitch-out player** or **View ▸ Record stitch-out video**                                                                           |
| The start or end of the stitch-out                   | **View ▸ Stitch-out: to the start** or **View ▸ Stitch-out: to the end**                                                                     |
| The playback speed or Follow the needle              | **View ▸ Playback speed** or **View ▸ Follow the needle**                                                                                    |
| The density map, stitch colours or the active colour | **View**                                                                                                                                     |
| A zoom level or the screen calibration               | **View**, in the zoom section                                                                                                                |
| A stitch test, fabric calibration or AI optimisation | **Stitch**                                                                                                                                   |
| Every object sewn in one thread                      | The crosshair in **Thread colours**, or **Threads ▸ Select the active thread's objects** (focus the colour in **Properties ▸ Object** first) |

## Further reading

- [A tour of the editor](Tour-of-the-Editor.md) describes the desktop workspace these controls mirror.
- [Panel reference](Reference-Panels.md) lists every panel and bar, section by section.
- [Menu and command reference](Reference-Menus.md) lists every command in every menu, including the stitch-out and Optimise controls.
- [Desktop and phone reference](Reference-Desktop-and-Phone.md) puts every area, tool and label beside its desktop counterpart.
- [Drawing and stitch types](Drawing-and-Stitch-Types.md) explains when to use each tool.
