# Yes documentation

Yes's documentation is a single set of Markdown pages in [`wiki/`](wiki/). They are the repository wiki, and the same pages ship inside the app under **Help ▸ Docs** (<kbd>F1</kbd>), so the guide reads offline and in the desktop build.

- **New to Yes?** Start with [Getting started](wiki/Getting-Started.md), then [A tour of the editor](wiki/Tour-of-the-Editor.md).
- **Looking for a command?** [Menu and command reference](wiki/Reference-Menus.md), or press <kbd>Ctrl</kbd>+<kbd>K</kbd> in the app.
- **Looking for a setting?** [Panel reference](wiki/Reference-Panels.md), [Stitch settings reference](wiki/Reference-Stitch-Settings.md) and [Preferences reference](wiki/Reference-Preferences.md).
- **Stuck?** [FAQ and troubleshooting](wiki/FAQ.md).

## Start here

| Page                                               | What it covers                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------- |
| [Getting started](wiki/Getting-Started.md)         | Running Yes and stitching a first design in ten minutes                   |
| [A tour of the editor](wiki/Tour-of-the-Editor.md) | The canvas, panels, views, tools and command palette                      |
| [The mobile editor](wiki/Mobile-Editor.md)         | The phone and tablet workspace: canvas menu, options, task bar and panels |
| [FAQ and troubleshooting](wiki/FAQ.md)             | Common questions, fixes and where the data lives                          |

## Designing

| Page                                                         | What it covers                                                                           |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| [Drawing and stitch types](wiki/Drawing-and-Stitch-Types.md) | The drawing tools and every stitch type, with when to use each                           |
| [Auto-digitize](wiki/Auto-Digitize.md)                       | Pictures to stitches, presets, colours, cross stitch                                     |
| [Lettering](wiki/Lettering.md)                               | Embroidery fonts, your own TTF/OTF fonts, arcs and text on a path, batch names           |
| [Create and finishing tools](wiki/Create.md)                 | Monograms, frames, quilting, in-the-hoop projects, photo stitch, logo styles, Smart edit |
| [Threads and colours](wiki/Threads-and-Colours.md)           | Thread charts, My threads, colour matching, gradients                                    |

## Making it sew

| Page                                                               | What it covers                                                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| [Production tools](wiki/Production-Tools.md)                       | Fabric presets, appliqué, knockdown, basting, hidden stitching, optimising, test swatches   |
| [Export and print](wiki/Export-and-Print.md)                       | Machine-format export, the pre-flight check, job sheets and videos                          |
| [DST workshop](wiki/DST-Workshop.md)                               | Record-level edits, needles, QC, comparison and writing a repaired DST                      |
| [Machine and hoop reference](wiki/Reference-Machines-and-Hoops.md) | Adding machines and hoops, needles, stitch-out settings and hoop shapes |

## Reference

| Page                                                               | What it lists                                                                  |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| [Feature index](wiki/Feature-Index.md)                             | The features in Yes, grouped by task, with a link to the page that explains it |
| [Desktop and phone reference](wiki/Reference-Desktop-and-Phone.md) | Every function and label, and where it lives in each shell                     |
| [Menu and command reference](wiki/Reference-Menus.md)              | Every command in every menu, with shortcuts                                    |
| [Panel reference](wiki/Reference-Panels.md)                        | Every panel, tab, bar and dialog, section by section                           |
| [Stitch settings reference](wiki/Reference-Stitch-Settings.md)     | The settings for each stitch type, method by method                            |
| [Preferences reference](wiki/Reference-Preferences.md)             | Every preference and where device data is stored                               |
| [Options gallery](wiki/Options-Gallery.md)                         | A screenshot of every menu, dialog, Preferences tab and phone screen            |
| [Files and data](wiki/Reference-Files-and-Data.md)                 | Project and machine files, machine-format export, imports, autosave, privacy   |
| [Yes Cloud](wiki/Yes-Cloud.md)                                     | The auth key, saved designs, server and database deployment                    |
| [Keyboard shortcuts](wiki/Keyboard-Shortcuts.md)                   | Every shortcut on one page                                                     |

## For developers

| Page                                                 | What it covers                                |
| ---------------------------------------------------- | --------------------------------------------- |
| [Command line](wiki/Command-Line.md)                 | `yes convert`, `info`, `optimize`, `digitize` |
| [Building from source](wiki/Building-from-Source.md) | Toolchain, desktop builds, project layout     |

## Writing and checking the docs

The pages follow [`WRITING_GUIDE.md`](WRITING_GUIDE.md): British English (except _digitize_), sentence case, `▸` for menu paths, and an em dash for asides. New pages are picked up automatically by the in-app guide; their order comes from `ORDER` in [`ui/src/docs/pages.ts`](../ui/src/docs/pages.ts).

When you add or rename a page, update the links in [`wiki/Home.md`](wiki/Home.md), [`wiki/_Sidebar.md`](wiki/_Sidebar.md) and this index; the page also needs an entry in `ORDER`. Pictures live in [`wiki/images/`](wiki/images/) and are written `images/name.webp`, or `images/name.jpg` for screenshots.

Run `npm run docs` to check every relative link and heading anchor, the reading order, and that Home and the sidebar link each page. `npm test` runs it too.
