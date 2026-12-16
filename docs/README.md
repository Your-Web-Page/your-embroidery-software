# Documentation

The guide ships inside the app under **Help ▸ Docs** (`F1`) and lives in [`wiki/`](wiki/). The same pages are the repository wiki. Each page has screenshots taken from the running app, including the phone version of its features.

- **New here?** Start with [Getting started](wiki/Getting-Started.md), then take the [Workspace tour](wiki/Workspace.md).
- **Drawing or editing?** See [Tools and editing](wiki/Tools-and-editing.md), [Auto-digitize a picture](wiki/Auto-Digitize.md) and [Lettering](wiki/Lettering.md).
- **Ready to sew?** See [Threads, fabric and needles](wiki/Threads-Fabric-and-Needles.md) and [Preview and export](wiki/Preview-and-Export.md).
- **More tools?** See [Shaping and effects](wiki/Shaping-and-effects.md), [Borders, quilting and project templates](wiki/Project-templates.md) and [Speciality stitching and finishing](wiki/Speciality-stitching.md).
- **Files and history?** See [Files, history and mockups](wiki/Files-history-and-mockup.md).
- **On a small screen?** See [Phone and tablet](wiki/Phone-and-Tablet.md) and the [Desktop and phone reference](wiki/Reference-Desktop-and-Phone.md).
- **Help and app info?** See [App, updates and help](wiki/App-and-help.md).
- **Stuck?** See [Troubleshooting](wiki/FAQ.md) and [Keyboard shortcuts](wiki/Shortcuts.md).

## Pages

| Page | What it covers |
| --- | --- |
| [Home](wiki/Home.md) | The guide cover, quick links and embroidery words |
| [Getting started](wiki/Getting-Started.md) | Start a design, add artwork, preview it and export it |
| [Workspace tour](wiki/Workspace.md) | The canvas, panels, bars, tools, themes and Preferences |
| [Tools and editing](wiki/Tools-and-editing.md) | Drawing and editing tools, shapes, stitch styles and object settings |
| [Auto-digitize a picture](wiki/Auto-Digitize.md) | Turn a picture into fills, satins, lines or cross stitch |
| [Lettering](wiki/Lettering.md) | Add stitched text, choose fonts and shape words |
| [Shaping and effects](wiki/Shaping-and-effects.md) | Shape effects, outlines, convert, auto-route and repeat patterns |
| [Borders, quilting and project templates](wiki/Project-templates.md) | Borders, quilting, in-the-hoop projects, photo stitch and saved styles |
| [Speciality stitching and finishing](wiki/Speciality-stitching.md) | Appliqué, textures, knockdown, cross stitch, swatches, calibration and Smart edit |
| [Threads, fabric and needles](wiki/Threads-Fabric-and-Needles.md) | Hoops, fabric presets, pull compensation, needles, colours and Optimise |
| [Preview and export](wiki/Preview-and-Export.md) | View modes, density map, stitch-out player, export, large designs and print |
| [Files, history and mockups](wiki/Files-history-and-mockup.md) | History and compare, files, Yes Cloud, DST workshop, rebuild, mockup and references |
| [Phone and tablet](wiki/Phone-and-Tablet.md) | The touch workspace on a small screen |
| [Desktop and phone reference](wiki/Reference-Desktop-and-Phone.md) | Where each task and extra tool lives on desktop and on a phone |
| [App, updates and help](wiki/App-and-help.md) | The in-app guide, updates, licences and About |
| [Keyboard shortcuts](wiki/Shortcuts.md) | Shortcuts, mouse gestures and player keys |
| [Troubleshooting](wiki/FAQ.md) | Common questions, warnings and fixes |

## Writing and checking the docs

The pages follow [`WRITING_GUIDE.md`](WRITING_GUIDE.md): British English (except _digitize_), sentence case, `▸` for menu paths, and an em dash for asides. The in-app reading order is in `ORDER` in [`ui/src/docs/pages.ts`](../ui/src/docs/pages.ts). The guide searches the bundled pages and pictures from `docs/wiki/` and `docs/wiki/images/`.

Screenshots are taken with [`docs/tools/screenshots.mjs`](tools/screenshots.mjs). Start the dev server, install Playwright and run the script. Each shot opens a fresh browser profile, imports a sample badge and saves a JPEG in `docs/wiki/images/`. The desktop shots use a 1440 × 900 window; the phone shots (`mobile-…`, run by the `mobileStart`, `mobileLook`, `mobilePhoneCore`, `mobileFeatureDialogs`, `mobileMedia` and `mobileCoverage` steps) use a 390 × 844 touch screen.

Run `npm run docs` to check every link, image and heading anchor, the reading order, that each page has a screenshot, and that every screenshot is used. `npm test` runs it too.
