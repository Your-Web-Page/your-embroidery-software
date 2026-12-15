# Documentation

The guide ships inside the app under **Help ▸ Docs** (`F1`) and lives in [`wiki/`](wiki/). The same pages are the repository wiki. Each page has screenshots taken from the running app.

- **New here?** Start with [Getting started](wiki/Getting-Started.md), then take the [Workspace tour](wiki/Workspace.md).
- **Drawing or editing?** See [Tools and editing](wiki/Tools-and-editing.md), [Auto-digitize a picture](wiki/Auto-Digitize.md) and [Lettering](wiki/Lettering.md).
- **Ready to sew?** See [Threads, fabric and needles](wiki/Threads-Fabric-and-Needles.md) and [Preview and export](wiki/Preview-and-Export.md).
- **On a small screen?** See [Phone and tablet](wiki/Phone-and-Tablet.md) and the [Desktop and phone reference](wiki/Reference-Desktop-and-Phone.md).
- **Stuck?** See [Troubleshooting](wiki/FAQ.md) and [Keyboard shortcuts](wiki/Shortcuts.md).

## Pages

| Page | What it covers |
| --- | --- |
| [Home](wiki/Home.md) | The guide cover, quick links and embroidery words |
| [Getting started](wiki/Getting-Started.md) | Start a design, add artwork, preview it and export it |
| [Workspace tour](wiki/Workspace.md) | The canvas, panels, bars, tools and Preferences |
| [Tools and editing](wiki/Tools-and-editing.md) | Drawing and editing tools, stitch types and object settings |
| [Auto-digitize a picture](wiki/Auto-Digitize.md) | Turn a picture into fills, satins, lines or cross stitch |
| [Lettering](wiki/Lettering.md) | Add stitched text, choose fonts and shape words |
| [Threads, fabric and needles](wiki/Threads-Fabric-and-Needles.md) | Hoops, fabric presets, pull compensation, needles and colours |
| [Preview and export](wiki/Preview-and-Export.md) | View modes, stitch-out animation, export and print |
| [Phone and tablet](wiki/Phone-and-Tablet.md) | The touch workspace on a small screen |
| [Desktop and phone reference](wiki/Reference-Desktop-and-Phone.md) | Where each task lives on desktop and on a phone |
| [Keyboard shortcuts](wiki/Shortcuts.md) | Shortcuts, mouse gestures and player keys |
| [Troubleshooting](wiki/FAQ.md) | Common questions, warnings and fixes |

## Writing and checking the docs

The pages follow [`WRITING_GUIDE.md`](WRITING_GUIDE.md): British English (except _digitize_), sentence case, `▸` for menu paths, and an em dash for asides. The in-app reading order is in `ORDER` in [`ui/src/docs/pages.ts`](../ui/src/docs/pages.ts). The guide searches pages and pictures are bundled from `docs/wiki/` and `docs/wiki/images/`.

Screenshots are taken with [`docs/tools/screenshots.mjs`](tools/screenshots.mjs). Start the dev server, install Playwright and run the script. Each shot opens a fresh browser profile, imports a sample badge and saves a JPEG in `docs/wiki/images/`.

Run `npm run docs` to check every link, image and heading anchor, the reading order, that each page has a screenshot, and that every screenshot is used. `npm test` runs it too.
