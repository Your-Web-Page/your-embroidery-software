# Changelog

What changed in each build of Your Embroidery Software. Every run of the CI
makes a full release: it takes the version from `src-tauri/tauri.conf.json`, or
the next patch number when that tag is taken, and sets it in the build. Its
notes are the body of `[Unreleased]`, or of the version's own heading once you
move the entries under it.

## [Unreleased]

### Added

- **The machine you sew on is in your account.** A machine, its needle board and its hoops now save to Yes Cloud in the signed-in account, so the phone and the computer show the same machines. The first device to sign in puts its machines in the account; after that the copy saved last wins. The shared settings file in the server's folder no longer carries them.
- **Export for a large design**: a design bigger than the hoop is cut into rows and columns of pieces, one machine file each. Open it from **Export ▸ Larger than the hoop** or **File ▸ Export for a large design…**. Choose the rows, the columns and the overlap (1 mm by default: the doubled stitches of each shared seam). Every piece sews its part of the design, then the entry marks, then **the frame line last** — one running stitch around the piece that you line the laser on, along X and Y, for the next hoop. A square with a cross marks the entry point of a piece, and each piece also sews the mark of the piece to its right and of the piece below it, so the next hoop already carries the target of its start point. The file starts at that mark, so you hoop the fabric with the needle on it. The pieces and a sheet with the sew order go into one ZIP.
- A shape can carry several outlines. **+ Add an outline** stays in the stitch panel after the first one, as **+ Add another outline**, so a shape can have a running outline to steady it and a satin edge on top.
- **Thickness** adds a thick satin border to a shape. Select a shape and click **Thickness** in the bar above the canvas, or choose **Create ▸ Thickness (satin border)…**. The Outlines & offsets dialog opens with a satin border on the shape's edge, and **Thickness** sets the width. After **Create**, the border is selected; change **Thickness** in its stitch options to make it thicker or thinner.
- A new shape is selected and the Select tool is active when you finish drawing it, so its stitch type and **Thickness** are ready in the bar above the canvas.
- A satin border with several paths now shows a **Thickness** slider. Before, only a single-path satin could change its width.

### Fixed

- The phone's **Colour** button opens **Thread colours**. Before, it opened the machine and needles dialog.
- **Open the sample design** opens the sample even when one of your own designs is also called “Mountain badge”. The sample now carries its own mark, and the start screen finds it by that mark instead of by its name.
- When the server folder answers with a page instead of its file list, the save dialog says that the folder did not send its file list and to save on this computer. Before, it showed a raw parse error.
- **Export for a large design** shows the design itself in colour in its preview, with the piece squares over it — the bright square is the piece you picked. Before, the preview was a thin grey line drawing of the stitches, so the design was hard to see. A picture made without WebGL (the mockup, the print sheet and this preview) now has no fabric behind the stitches and fits its box exactly, so it matches the design on the canvas.
- The menus list every tool once: **Shape builder** and **Stitch direction** are in **Tools** only. The cross-stitch grid spacing line is a note now — before, it was a command that did nothing — and a phone shows it too.
- The phone app checks for updates again. The check no longer uses a function that the WebView of an older Android phone does not have and that made it fail before it asked the server. On Android the dialog now says what happens: the browser downloads the APK, and you open it to update. Before, it said the update had started.
- A satin that sews one band per outline shows its **Thickness** again. Before, the row appeared only when the object had one path or carried the "one column per outline" flag, so an outline object saved without that flag had no width control at all.
- A satin's **Thickness** and **Spacing** sliders no longer cover the number field beside them. The row now uses the full panel width, so the slider and the typed value both work.
- A satin band around a closed outline (letter **Fill + edge**, or a satin outline on a shape) now crosses the band squarely. Sharp corners are cut back instead of shooting out, and a place too narrow for the band is left out instead of a burst of stitches.
- A satin with three or more closed outlines now sews one band on each outline, even when the file does not mark it as one column per outline. Before, it sewed two letters together with stitches up to 40 mm long.
- The Windows and Android builds work again. The Tauri app puts every file of `ui/dist` inside the executable, and `ui/dist` had grown to 2 GB of font libraries, so the compiler ran out of memory (`memory allocation of 8973620827 bytes failed`). The desktop and Android builds now leave `fonts/windows` (about 665 MB) and `fonts/google` (about 1.4 GB) out of the app (see [Building from source](docs/wiki/Building-from-Source.md)). The browser build and `npm run dev` keep every font. Most Windows fonts may not be shipped to other people, so they stay out of a release.
- The server now puts the newest official GitHub Release in the update feed itself. The publish job no longer needs the server's API key, so a key mismatch cannot leave every device without an update. The server downloads the file, which also avoids Cloudflare refusing the 155 MB Windows build and the 603 MB Android APK with HTTP 413. The job waits for the import and checks the public feed before it reports success.
- The release workflow now uses the server address and key the repository already has: `SERVER_URL` and `API_KEY`, or `YES_SERVER_URL` and `YES_API_KEY`. If they are missing, the publish step fails instead of reporting a release that no device is offered, and the upload step now receives the server address.
- An update address can no longer put its file outside the update folder with an encoded `..`; the download keeps only its last safe name.
- **File ▸ Yes Cloud…** opens the cloud dialog again. Before, the command was missing from the menus and the dialog was never shown, so a design could not be saved to Yes Cloud by hand. The editor's automatic cloud save was not affected.
- A Windows update no longer deletes the old build before the new one is in place. The old build is now moved aside, the new build takes its place, and a helper starts it after Yes closes. If a step fails, the old build is put back and Yes stays open with the reason.
- A Windows update refuses a download that is not a Windows program (for example a sign-in web page from a proxy), so it cannot replace Yes with the wrong file.
- Updates from a Yes server on the workshop's own network work over plain http. A public server still needs https.
- Publishing a release with `API_KEY` waits for the deployed server and retries while the container restarts. A wrong key fails with a message that names both values to compare.
- Yes Cloud requests give up instead of hanging when the server does not answer: account and list requests after 15 seconds, a design upload or download after 10 minutes. A slow upload or open can be canceled from the cloud dialog, and Save/Open of a folder file gives up after 5 minutes.
- The admin panel's design Download and build Delete now work. Before, Download asked for a sign-in token the panel does not send, and Delete posted to a path the server did not read.
- A Windows update keeps the old build until the new one is seen to run. If the new build will not start, the old build is put back and opened.
- An update address that hides its real host, or a download larger than 1 GB, is refused.
- The server's `API_KEY` can only publish, change and delete app builds. It can no longer change accounts or saved designs.
- Reformatted the files that failed the Prettier check and fixed two lints, so `npm test` passes again.

## [0.3.5] - 2026-12-08

- The editor opens behind a Yes Cloud account, with saved designs and settings that follow the account to another computer.
- Yes updates itself from the server's app releases (Windows and Android).
