<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="Yes logo: a white thread spiral with a peach-to-coral needle on a warm dark tile, with the word Yes in peach below">
</p>

<h1 align="center">Yes</h1>

<p align="center">
  <b>A friendly machine-embroidery editor: draw, digitize, letter and stitch out.</b><br>
  Free and open source · runs in the browser and on Windows, macOS and Linux
</p>

<p align="center">
  <a href="https://github.com/Your-Web-Page/your-embroidery-software/releases/latest"><b>Download for Windows</b></a> ·
  <a href="docs/wiki/Home.md">Wiki</a> ·
  <a href="docs/wiki/Getting-Started.md">Getting started</a> ·
  <a href="#build-it-yourself">Build it yourself</a> ·
  <a href="#licence">Licence</a>
</p>

![The editor in the realistic view](docs/wiki/images/editor.jpg)

## What is Yes?

Yes turns artwork into stitches your embroidery machine can sew. Draw shapes and satin columns, drop in a logo and let it digitize itself, type a name in one of 134 bundled embroidery fonts, then watch the design sew itself out on screen before you export it for your machine.

Under the hood is a fast stitch engine written in Rust. It's a port of the algorithms from [Ink/Stitch](https://inkstitch.org), the open-source embroidery extension for Inkscape. That means your Ink/Stitch SVGs open in Yes, and Yes's designs open in Inkscape.

## Highlights

**See it before you sew it.** Switch between the vector, stitch and realistic views with <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>. The realistic view shows thread sheen and fabric texture, and **Animate** plays the stitch-out stitch by stitch, with a timeline of the colour blocks, their trims and thread changes, and the machine time.

![The same badge in the vector, stitch and realistic views](docs/wiki/images/views.jpg)

**Auto-digitize a picture.** Drop in a logo or a drawing and pick a preset (Logo, Illustration, Line art, Photo and Pixel art). Yes reduces the colours and chooses a stitch type for every region: fills for areas, satin for strokes and running stitch for fine lines. It can also turn the picture into cross stitch. The optional AI helpers run on your own device.

![Auto-digitizing a cactus illustration](docs/wiki/images/digitize.jpg)

**Every stitch type you'd expect, and a few you wouldn't.** You get running, bean and motif lines, and satin columns with underlay and pull compensation. Tatami fills come with gradient density. There are also contour, spiral, sunburst, stipple, meander, Hilbert curve and gradient fills, plus appliqué and cross stitch.

**Production tools.** These include knockdown stitches for towels and fleece, basting, and removing stitching hidden under other objects, with rules for what hides what, a preview on the canvas and per-object overrides. You can also optimise the stitch order for fewer jumps and colour changes, run test swatches, print job sheets and send a design straight to a machine on your network. Fabric presets set sensible density, underlay and pull compensation for you, and you can calibrate a fabric for your own setup by sewing and measuring one swatch.

**Opens almost anything, writes DST.** Yes reads DST, PES, JEF, EXP, VP3, XXX, U01, TBF, SEW and 30 further formats (HUS, SHV, PCS, KSM, …). **Export** writes DST, the format Tajima and most machines read. Every supported format still opens and imports; `.yes` projects and stitch-out videos are saved separately.

<table>
  <tr>
    <td><img src="docs/wiki/images/digitize-result.jpg" alt="A digitized cactus in the realistic view"></td>
    <td><img src="docs/wiki/images/lettering.jpg" alt="Lettering with a stitched embroidery font"></td>
  </tr>
  <tr>
    <td align="center">A digitized picture in the realistic view</td>
    <td align="center">Lettering in a stitched font</td>
  </tr>
  <tr>
    <td><img src="docs/wiki/images/design-tab.jpg" alt="Hoop, fabric and thread settings"></td>
    <td><img src="docs/wiki/images/mobile-menu.jpg" alt="Every command, searchable, on a phone"></td>
  </tr>
  <tr>
    <td align="center">Hoop, fabric and thread settings</td>
    <td align="center">Every command on a phone</td>
  </tr>
</table>

## Learn more in the guide

| Page | What it covers |
| --- | --- |
| [Home](docs/wiki/Home.md) | The guide cover, quick links and embroidery words |
| [Getting started](docs/wiki/Getting-Started.md) | Start a design, add artwork, preview it and export it |
| [Workspace tour](docs/wiki/Workspace.md) | The canvas, panels, bars, tools and Preferences |
| [Tools and editing](docs/wiki/Tools-and-editing.md) | Drawing and editing tools, shapes, stitch styles and object settings |
| [Auto-digitize a picture](docs/wiki/Auto-Digitize.md) | Turn a picture into fills, satins, lines or cross stitch |
| [Lettering](docs/wiki/Lettering.md) | Add stitched text, choose fonts and shape words |
| [Shaping and effects](docs/wiki/Shaping-and-effects.md) | Shape effects, outlines, convert, auto-route and repeat patterns |
| [Borders, quilting and project templates](docs/wiki/Project-templates.md) | Borders, quilting, in-the-hoop projects, photo stitch and saved styles |
| [Speciality stitching and finishing](docs/wiki/Speciality-stitching.md) | Appliqué, textures, knockdown, cross stitch, swatches, calibration and Smart edit |
| [Threads, fabric and needles](docs/wiki/Threads-Fabric-and-Needles.md) | Hoops, fabric presets, pull compensation, needles, colours and Optimise |
| [Preview and export](docs/wiki/Preview-and-Export.md) | View modes, density map, stitch-out player, export, large designs and print |
| [Files, history and mockups](docs/wiki/Files-history-and-mockup.md) | History and compare, files, Yes Cloud, DST workshop, rebuild, mockup and references |
| [Phone and tablet](docs/wiki/Phone-and-Tablet.md) | The touch workspace on a small screen |
| [Desktop and phone reference](docs/wiki/Reference-Desktop-and-Phone.md) | Where each task and extra tool lives on desktop and on a phone |
| [App, updates and help](docs/wiki/App-and-help.md) | The in-app guide, updates, licences and About |
| [Keyboard shortcuts](docs/wiki/Shortcuts.md) | Shortcuts, mouse gestures and player keys |
| [Troubleshooting](docs/wiki/FAQ.md) | Common questions, warnings and fixes |

## Build it yourself

You need Rust (stable, with the `wasm32-unknown-unknown` target), `wasm-bindgen-cli` 0.2.130 and Node 20 or newer.

```bash
cp .env.example .env      # set AUTH_KEY
npm install && npm --prefix ui install
npm run wasm              # compile the stitch engine to WebAssembly
PORT=8787 npm run cms:dev # terminal 1: the server (auth key, designs) on http://127.0.0.1:8787
YES_API=http://127.0.0.1:8787 npm run dev  # terminal 2: the editor at http://localhost:1420
npm run desktop:dev       # the desktop app (Tauri 2)
npm run desktop:build     # installers for your OS (.deb, .rpm and AppImage on Linux)
```

The editor needs the server and asks for the auth key from the root `.env` once; the session stays on that device. There are no accounts to create.

The Windows portable `.exe` is built by the [CI](.github/workflows/ci.yml) workflow. The [docs index](docs/README.md) covers the guide pages and how to refresh the screenshots with `docs/tools/screenshots.mjs`.

## Licence

Yes is free software under the **GPL-3.0-or-later**, because it contains ports of Ink/Stitch's algorithms (© Ink/Stitch authors, GPL-3.0). The file encoders are ported from Ink/Stitch's [pystitch](https://github.com/inkstitch/pystitch) (MIT), and the thread charts come from Ink/Stitch.

The embroidery fonts come from [inkstitch/embroidery-fonts](https://github.com/inkstitch/embroidery-fonts). The app carries the whole collection, including the fonts with a non-commercial licence, and every font keeps its author's licence text. Every font, npm package and Rust crate is listed with its full licence text in the app under **Help ▸ Licences**.


Thank you to the Ink/Stitch community, whose work made Yes possible.
