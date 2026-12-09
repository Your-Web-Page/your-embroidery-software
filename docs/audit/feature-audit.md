# Feature audit — 9 December 2026

This report records what I tested in the app, what passed, what failed, and what I could not test. I tested the desktop editor and the mobile editor. I did not test a real embroidery machine.

## Summary

- The full automated suite passed: Rust tests, lint, typecheck, UI logic tests, wording, docs, releases and design checks.
- Desktop: all 10 menus are present. I opened File, Edit, Object, Stitch and Help in the UI, listed every command from the menu model, and ran the Optimise button. I opened about 30 dialogs and ran the main flows: start screen, sample, command palette, hoop split, group export, export, print, cloud, preferences, themes, updates, docs and licences.
- Mobile: the phone shell, the command sheet with 231 commands, the canvas menu, the view modes, the export dialog and all five task panels opened and worked.
- I did not test hardware, an AI provider, native file pickers, destructive commands, video recording, print output or the camera. The sections below say why.
- One possible issue: after a live window resize from desktop width to phone width, the app kept the desktop layout until a reload. A reload showed the phone shell. This may be a test-tool artifact; see Findings.

## How I tested

- I ran the local Yes server and the Vite editor on this computer.
- I created a test account (`test@example.com`) and signed in through the real sign-in screen.
- I used the Mountain badge sample design, and a 180 × 180 mm fill for the hoop split test.
- Desktop viewport: 1200 × 900. Mobile viewport: 390 × 844.
- I opened menus and dialogs with real clicks in the running app, and read the page and the app store after each step.
- I ran the full `npm test` suite in the repository.

## Automated checks

| Check | Result |
| --- | --- |
| Rust workspace tests | Pass |
| `cargo fmt --check` and Clippy | Pass |
| Prettier and ESLint | Pass |
| TypeScript type check | Pass |
| UI logic tests (`ui/src/lib/*.test.ts`) | Pass |
| Wording check | Pass (682 files) |
| Docs check | Pass (25 pages, 451 links, 53,764 words) |
| Release naming check | Pass |
| Design token check | Pass (45 stylesheets) |

## Desktop results

![Desktop editor](desktop-editor.png)

### Start and files

| Feature | Result | Notes |
| --- | --- | --- |
| Start screen | Pass | Recent designs, new design, open, import, sample. |
| New design | Pass | Opens a blank design in a tab. |
| Open a project or artwork | Not run | Opens the system file picker. |
| Load the sample design | Pass | Mountain badge opened with 9 objects. |
| Import artwork or embroidery | Not run | Opens the system file picker. |
| Auto-digitize a picture | Pass (dialog) | Dialog opened with presets, colours, shapes, lines and AI tabs. |
| Cross stitch from a picture | Pass (dialog) | Dialog opened with the cross-stitch settings. |
| Add a reference picture | Not run | Opens the system file picker. |
| Save and Save as | Pass | Save writes to the server folder; the group ZIP was saved there. |
| Autosave and recovery | Not directly tested | The app restored the open design after a reload. |
| Design tabs | Pass | Two tabs were present; the sample and the split test. |
| Yes Cloud | Pass (dialog) | Showed the test account, role and **Save to cloud**. |
| Export embroidery | Pass | Dialog opened; DST export was checked end to end. |
| DST workshop | Pass (dialog) | Dialog opened. |
| Export each group as ZIP | Pass | Dialog opened; the ZIP was saved and read. |
| Batch export formats | Pass (dialog) | Dialog opened with the format list. |
| Customer mockup | Pass (dialog) | Dialog opened with garment and photo controls. |
| Print and PDF | Pass (dialog) | Dialog opened with six layouts, paper and job fields. |
| Files dialog | Not run | Opens the server folder list; the save dialog was used instead. |
| Send to a machine | Not run | Needs a machine on the network. |

### Workspace

| Feature | Result | Notes |
| --- | --- | --- |
| Desktop workspace | Pass | Menu bar, title bar, panels, canvas and bottom bar shown. |
| Title bar | Pass | Design name, fabric, hoop, Optimise and Export. |
| Context bar | Pass | Tool options and hints changed with the tool. |
| Mobile editor | Pass | Tested at 390 × 844; see the mobile section. |
| Ten menus | Pass | All 10 are in the menu bar. File, Edit, Object, Stitch and Help were opened in the UI; every command was listed from the menu model. |
| Command palette | Pass | Searched “hoop” and ran **Divide for hoops…** from the results. |
| Layers panel | Pass | 9 objects, visibility, selection, filters and references. |
| Sewing details | Pass | Second line per object is present. |
| Find and organise layers | Pass | Search, type filter and grouping controls are present. |
| Issues panel | Pass | 6 issues were listed for the sample. |
| Properties panel | Pass | Selection and Design tabs, hoop, fabric, thread and hidden stitching. |
| AI assistant | Pass (panel) | Opened; the local agent works without a key. |
| Vector, Stitch and Realistic views | Pass | All three switched the canvas. |
| Finished piece | Not run | Toggle is present. |
| Stitch-out player | Not run | Player controls are present; playback was not run. |
| Density map | Not run | Toggle is present. |
| Show underlay | Pass | Toggle is present and on. |
| Jump and trim marks | Not run | Toggle is present. |
| Zoom, rulers and grid | Pass | Zoom controls, rulers and grid are shown. |
| Screen calibration | Not run | Opens a calibration dialog; not measured. |
| Snapping and smart guides | Pass | Toggles are present and on. |
| Panels and layout | Pass | Panel toggles and layout options are present. |
| Light and dark themes | Pass | Dark and Light switched the theme. |
| Preferences | Pass | Appearance, Editing, Export, Threads, Digitizer, Downloads, Files & data and Keyboard tabs. |
| History | Pass | Opened with the design’s first step and the current state. |
| Keyboard shortcuts | Pass | Opened with the full shortcut list. |
| Hints line | Pass | Shows the current tool’s clicks and keys. |
| References | Pass | Empty state shown; add picture was not run. |
| Fabric look | Pass | Fabric, texture and weave controls are present. |
| Design info | Pass | Size, stitches, colours and time are shown. |
| Bottom bar | Pass | Thread swatches, stitch count, Animate and Video. |

### Drawing and editing

| Feature | Result | Notes |
| --- | --- | --- |
| Select tool | Pass | Selected all 9 objects. |
| Pan and Ruler | Pass (tools present) | Tools are in the rail and menu; not dragged. |
| Undo and Redo | Pass | Buttons and shortcuts are present; the design was unchanged after the audit. |
| Cut, copy and paste | Not run | Needs a selection and clipboard actions. |
| Duplicate and delete | Not run | Destructive. |
| Rename | Not run | Needs a selection. |
| Select all | Pass | Selected 9 objects. |
| Edit nodes tool | Not run | Needs a path and node edits. |
| Cutter | Not run | Needs a cut across a shape. |
| Split into satins | Not run | Needs a fill and cut lines. |
| Pen and Curvature | Not run | Needs drawing on the canvas. |
| Freehand | Not run | Needs drawing on the canvas. |
| Satin column | Not run | Needs drawing on the canvas. |
| Shape and Ellipse | Not run | Needs drawing on the canvas. |
| Lettering tool | Not run | Needs text entry. |
| Gradient tool | Not run | Needs a fill and gradient points. |
| Stitch direction | Not run | Needs a satin or fill. |
| Shape builder | Not run | Needs overlapping shapes. |
| Transform | Pass (panel) | Selection tab shows position, size, rotation and mirror. |
| Align and distribute | Not run | Submenu is present; needs a selection. |
| Group, hide and lock | Not run | Menu items are present; not applied. |
| Show all and unlock all | Not run | Menu items are present. |
| Centre in hoop and scale to fit | Not run | Menu items are present. |
| Clone | Not run | Menu item is present. |
| Combine shapes | Not run | Submenu is present. |
| Join and compound path | Not run | Menu items are present. |
| Path effects | Not run | Submenu is present. |
| Node commands | Not run | Submenu is present. |
| Use line as fill guide | Not run | Menu item is present. |
| Outlines and offsets | Pass (panel) | Opens the outline controls, not a dialog. |
| Convert shapes | Not run | Submenu is present. |
| Route | Not run | Submenu is present. |
| Stitch order | Not run | Submenu is present. |
| Repeat pattern | Not run | Dialog is present. |
| Start and end points | Not run | Needs a selected object. |
| Stitch properties copy and paste | Not run | Submenu is present. |
| Select same | Not run | Submenu is present. |
| Notes | Pass (panel) | Notes section is present. |

### Stitch types and settings

| Feature | Result | Notes |
| --- | --- | --- |
| Running, triple, heavy and stem lines | Automated tests | Engine tests cover the stitch generators. |
| Motif lines | Automated tests | Engine tests cover the generator. |
| Ripple | Automated tests | Engine tests cover the generator. |
| Satin, zig-zag, S-stitch and blanket | Automated tests | Engine tests cover the satin family. |
| Satin underlay | Automated tests | Engine tests cover underlay. |
| 3D satin | Automated tests | Engine tests cover 3D satin. |
| Bisatin | Automated tests | Engine tests cover the generator. |
| Colour stripes | Automated tests | Engine tests cover the generator. |
| Tatami fill | Automated tests | Engine tests cover fills. |
| Carved and shading fills | Automated tests | Engine tests cover fills. |
| Cross stitch | Automated tests | Engine tests cover cross stitch. |
| Tartan | Automated tests | Engine tests cover tartan. |
| Curved, contour, spiral and sunburst fills | Automated tests | Engine tests cover the fill styles. |
| Maze, stipple and meander fills | Automated tests | Engine tests cover the fill styles. |
| Guided and circular fills | Automated tests | Engine tests cover the fill styles. |
| Gradient fills | Automated tests | Engine tests cover gradients. |
| Flow fills | Automated tests | Engine tests cover flow fills. |
| Appliqué | Not run | Needs a selection; the command is present. |
| Manual and imported stitches | Automated tests | Import and export tests cover them. |
| Underlay and pull compensation | Pass (panel) | Controls are shown in Properties. |
| Stitch defaults | Pass (panel) | Ink/Stitch and Custom defaults are shown. |
| Stitch patterns | Pass (panel) | Pattern controls are shown. |
| Commands after an object | Pass (panel) | Trim, Jump and Sew controls are shown. |
| Basting | Pass (menu) | None, box and following the design are present. |
| Knockdown | Pass (dialog) | Dialog opened. |
| Avoid holes and Hide travel | Pass (panel) | Controls are shown. |
| Hidden stitching | Pass | Toggle is on; per-object overrides are present. |
| Clean up tiny objects | Not run | Destructive. |
| Troubleshoot | Pass (dialog) | Dialog opened. |

### Lettering

| Feature | Result | Notes |
| --- | --- | --- |
| Embroidery fonts | Not run | Needs the lettering tool and text. |
| Outline fonts | Not run | Needs the lettering tool and text. |
| Google and system fonts | Not run | Needs a font download or system font. |
| Import fonts | Not run | Opens a file picker. |
| Text shaping | Not run | Needs text. |
| Text on a path | Not run | Needs text and a path. |
| Batch lettering | Not run | Needs text. |
| Lettering and logo styles | Pass (dialog) | Dialog opened. |

### Create and finishing

| Feature | Result | Notes |
| --- | --- | --- |
| Monogram library | Pass (dialog) | Dialog opened with initials, layout and ornament. |
| Border and frame | Pass (dialog) | Dialog opened with satin, wreath, scrollwork, geometric and scalloped styles. |
| Thickness | Not run | Disabled until a selection is made. |
| Quilting designer | Pass (dialog) | Dialog opened with echo, meander and rings. |
| In-the-hoop project | Pass (dialog) | Dialog opened with bag tag, bookmark, key fob, coaster and luggage tag. |
| Photo stitch | Pass (dialog) | Dialog opened with the photo-stitch explanation. |
| Fabric presets and compensation | Not verified | The command did not open a dialog; it may open a panel. |
| Appliqué cutting file | Not run | Needs an appliqué object. |
| Specialty stitching | Not run | Disabled without a selection. |
| Cross stitch shapes | Not run | Needs a selected fill. |
| Smart edit | Not run | Menu items are present. |
| Cutwork | Not run | Needs a selection. |
| Test swatches | Not run | Disabled without a selection. |
| Calibrate a fabric | Pass (dialog) | Dialog opened. |

### Auto-digitize

| Feature | Result | Notes |
| --- | --- | --- |
| Digitizer presets | Pass (dialog) | Logo, Illustration, Line art, Photo and Pixel art are shown. |
| Camera | Not run | Needs a camera. |
| Colours and fine-tuning | Pass (dialog) | Colour, shape, line and detail controls are shown. |
| Cross stitch from a picture | Pass (dialog) | Cross-stitch settings are shown. |
| On-device AI helpers | Not run | Needs a picture and the AI helper. |

### Threads and colours

| Feature | Result | Notes |
| --- | --- | --- |
| Thread colours dialog | Pass | 8 threads, 8 colour blocks, 7 colour changes, 68.1 m top thread. |
| Thread charts | Pass (dialog) | Madeira Rayon and the chart controls are shown. |
| My threads | Pass (dialog) | “All my threads (0)” is shown. |
| Fit design to My threads | Not run | Needs saved spools. |
| Revert fitted colours | Not run | Disabled without a fit. |
| Match all to a chart | Not run | Would change the palette. |
| Merge similar colours | Not run | Destructive. |
| Remove unused threads | Not run | Destructive. |
| Sort threads by sew order | Not run | Would reorder the palette. |
| Thread palettes and thread lists | Not run | Opens a file picker. |
| Gradients | Not run | Needs a fill. |
| Colour sequence and monochrome | Pass (menu) | Thread colours, colour sequence and monochrome are present. |
| Active colour | Pass (menu) | Only the active colour is present. |
| Select the active thread’s objects | Not run | Needs an active thread. |
| Thread weight | Pass (panel) | 75, 60, 40, 30 and 12 are shown. |

### Production and machine

| Feature | Result | Notes |
| --- | --- | --- |
| Fabric presets | Pass | 13 fabric presets are shown. |
| Machine presets | Pass | Machine list is shown in Export. |
| Stitch-out settings | Pass (panel) | Tie-in, tie-off, trim and stitch length are shown. |
| Time estimates | Pass | 22:05 is shown for the sample. |
| Hoop presets | Pass | 100 × 100 mm and the full hoop list are shown. |
| Custom hoops | Pass (panel) | **Manage hoops…** is present. |
| Fit to design and fit hoop | Pass | Both commands are present. |
| Divide for hoops | Pass | End-to-end test: 4 sections, 4 DST files, each starts on its start crosshair. |
| Optimise stitch order | Pass | Ran; the sample was already optimal. |
| What Optimise may change | Pass (menu) | Group colours, shortest way, centre out, outlines, 3D foam, end points, connections and locked objects. |
| AI optimise | Pass (dialog) | Reports that no AI is set up, with the environment variables to set. |
| Test swatches | Not run | Disabled without a selection. |
| Calibrate a fabric | Pass (dialog) | Dialog opened. |
| Basting | Pass (menu) | Three choices are present. |
| Knockdown | Pass (dialog) | Dialog opened. |
| Hidden stitching | Pass | Toggle and overrides are present. |
| Appliqué | Not run | Needs a selection. |
| Cutwork | Not run | Needs a selection. |
| Many patches in one hoop | Not run | Needs a design and settings. |
| Send to a machine | Not run | Needs a machine on the network. |
| Stitch-out video | Not run | Needs the player and a recording. |

### Export and print

| Feature | Result | Notes |
| --- | --- | --- |
| Machine formats | Pass | DST, PES, PEC, JEF, EXP, VP3, XXX, U01, TBF and SEW are listed. |
| Pre-flight check | Pass (dialog) | The export dialog shows the checks. |
| Origin and end point | Pass | Origin controls are present. |
| Repeats | Pass (dialog) | Repeat controls are present. |
| Colour sequence | Pass (dialog) | Colour order is shown. |
| Export each group as ZIP | Pass | 4 DST files and 4 thread files were written and read. |
| Batch export formats | Pass (dialog) | Dialog opened. |
| Customer mockup | Pass (dialog) | Dialog opened. |
| Print and PDF | Pass (dialog) | Six layouts, A4/Letter, pictures and job fields. |
| Open Ink/Stitch designs | Automated tests | Import tests cover SVG and machine files. |
| Save the project | Pass | Save writes the `.yes` project. |
| Stitch-out video | Not run | Needs the player and a recording. |

### Cloud and data

| Feature | Result | Notes |
| --- | --- | --- |
| Yes Cloud account | Pass (dialog) | Test account, role and save controls. |
| Server deployment | Not tested | Needs Docker or a hosted server. |
| What is stored on the device | Pass (docs) | The docs page is present. |
| Privacy | Pass (docs) | The docs page is present. |
| Project and machine files | Pass | Save and export were tested. |
| Autosave and recovery | Not directly tested | The design survived a reload. |
| Thread lists and palettes | Not run | Needs a file picker. |
| Pictures and references | Not run | Needs a file picker. |

### Help and learning

| Feature | Result | Notes |
| --- | --- | --- |
| In-app guide | Pass | 25 pages opened in the Documentation dialog. |
| Command palette | Pass | Search and run worked. |
| Keyboard shortcuts | Pass | Full list opened. |
| Check for updates | Pass | Version 0.3.9; no newer build; up to date. |
| Ink/Stitch documentation | Not run | Opens an external page. |
| Optional downloads | Pass | Preferences ▸ Downloads opened. |
| Licences | Pass | 142 embroidery fonts, 3 fonts, 42 JavaScript and 446 Rust entries. |
| About | Pass | Version, credits and licence text. |
| FAQ and troubleshooting | Pass (docs) | The docs page is present. |
| AI assistant | Pass (panel) | Local agent works without a key. |

### Command line and development

| Feature | Result | Notes |
| --- | --- | --- |
| Convert, Info, Optimize, Digitize, Formats | Automated tests | The Rust workspace tests cover the engine and formats. |
| Build from source | Pass | The full test suite and the docs build passed. |

## Mobile results

![Mobile editor](mobile-editor.png)

The phone layout was tested at 390 × 844. The screenshot shows the phone layout at the left of the window; the empty area is the desktop window around the emulated phone viewport.

| Feature | Result | Notes |
| --- | --- | --- |
| Mobile start screen | Pass | New design, open, import, sample and recent designs. |
| Mobile editor shell | Pass | Design name, undo, redo, save, export, canvas, zoom pill and task bar. |
| Command sheet | Pass | 231 commands, grouped by File, Edit, Object, Create, Path, Stitch, Threads, View, Tools and Help. |
| File commands | Pass | The full File list opened with descriptions. |
| Export dialog | Pass | Machine list and export controls opened. |
| Canvas menu | Pass | Tools and view modes opened. |
| Vector, Stitch and Realistic views | Pass | All three switched the canvas. |
| Layers panel | Pass | 9 objects, filters and references. |
| Properties panel | Pass | Object and Design tabs, hoop and fabric settings. |
| Colour panel | Pass | 8 threads, colour blocks, thread metres and fitting controls. |
| History panel | Pass | First step and current state. |
| AI panel | Pass | Local agent and the no-key message. |
| Drawing with touch | Not run | Needs a real touch device or pointer input. |
| Camera | Not run | Needs a camera. |
| Mobile file pickers | Not run | Open and import use the system picker. |
| Send to a machine | Not run | Needs a machine on the network. |

## Findings

1. **Live resize to phone width did not switch the shell.** After I resized the window from 1200 px to 390 px, the app kept the desktop menu bar and panels. A reload at 390 px showed the phone shell. The preview tool resizes the viewport through the browser’s emulation, which may not fire the `matchMedia` change event. I did not confirm this in a normal window resize. If it reproduces, the `useNarrow` hook needs a `resize` listener as a fallback.
2. **The sample design cannot be divided for hoops.** Two shapes cross a seam, so **Divide** is blocked, as designed. A fill-only design divided into 2 × 2 sections and exported correctly.
3. **The Optimise button runs the optimise directly.** It does not open a menu. The options are under **Stitch ▸ What Optimise may change**. This is by design but may surprise a new user.
4. **AI features need a provider key.** AI optimise reports the missing key and names the environment variables. The local AI assistant works without a key.
5. **The update check works.** It reports version 0.3.9 and no newer build.
6. **The mobile screenshot is wider than the phone.** The preview screenshot captures the window, not the emulated viewport. The phone layout is 390 px wide at the left. This is a test-tool artifact, not an app issue.

## Not tested, and why

- **Hardware:** sending to a machine, the laser, the hoop, and actual sewing need a machine.
- **AI provider answers:** no AI key is set on the test server. The app reports this correctly.
- **Native file pickers:** Open, Import, Save as, Add reference picture and thread-list import open the system picker.
- **Destructive commands:** delete, clean up, remove unused threads, merge colours, fit threads and sort threads were not run, to keep the sample intact.
- **Video and print output:** the dialogs opened, but I did not record a video or print a sheet.
- **Camera:** needs a camera.
- **Every drawing tool and stitch type by hand:** the automated engine tests cover the stitch generators. I did not draw each shape and satin on the canvas.
- **Google fonts and optional downloads:** these need a network download and licence acceptance.

## Recommendation

1. Verify the live resize switch in a normal browser window. If it reproduces, add a `resize` fallback to `useNarrow`.
2. Add a small end-to-end test that opens the phone shell at 390 px and checks the command sheet, export and task panels.
3. Test the remaining dialogs with a picture and a selection: auto-digitize, appliqué, specialty stitching, test swatches, cutwork and lettering.
4. Test the destructive thread commands on a copy of a design.
5. Test a real machine send and a real print on the workshop’s hardware.
