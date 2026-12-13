# Getting started

This page gets Yes running and walks you through your first design.

## 1. Run Yes

Yes is the same app everywhere: in a web browser, or as a desktop app for Windows, macOS and Linux.

**On Windows**, download the installer from the [latest release](https://github.com/Your-Web-Page/your-embroidery-software/releases/latest) and run it. The installer isn't code-signed yet, so if Windows shows "Windows protected your PC", choose _More info ▸ Run anyway_.

**On macOS, Linux or in the browser**, build it once from the source code. It takes a few minutes.

```bash
npm install && npm --prefix ui install
npm run wasm               # build the stitch engine
```

Start Yes's server in one terminal and leave it running (it holds the accounts and saved designs):

```bash
PORT=8787 npm run cms:dev  # the server on http://127.0.0.1:8787
```

Then start the editor in a second terminal, pointed at that server:

```bash
YES_API=http://127.0.0.1:8787 npm run dev    # open http://localhost:1420 in your browser
```

The editor needs Yes Cloud to sign in, so the server must be running too. On first launch you'll see a sign-in screen: choose **Create an account**. The first account on a new server becomes its administrator.

Prefer a real desktop app? Run `npm run desktop:build`. On Linux this gives you a `.deb`, an `.rpm` and an AppImage in `target/release/bundle/`. On Windows and macOS you get the matching installers. [Building from source](Building-from-Source.md) lists what to install first.

> **Browser or desktop?** Both do the same things. The desktop app saves straight back to the file you opened and uses your system's file dialogs. You can also double-click a design, or use _Open with Yes_, to open it: a `.yes` project, a machine file such as PES or DST, or a picture to digitize. In the browser, saving goes through the browser's save picker (or a download), and your work is autosaved in the browser.

## 2. Meet the sample design

After you create an account or sign in, Yes opens on its start screen. The sample design, **Mountain badge**, is in the **Recent designs** table; choose it (or **Open the sample design**) to start exploring. It is a small badge in a 100 × 100 mm hoop: a sunburst fill for the sun, a spiral fill for the lake, a satin ring and running-stitch birds. The same screen starts a blank design, opens a project or brings in artwork, and keeps recently used designs on this device.

![The sample design](images/editor-light.webp)

Try this:

1. Press <kbd>1</kbd>, <kbd>2</kbd> and <kbd>3</kbd> to switch between the **Vector**, **Stitch** and **Realistic** views.
2. Click the **Mountains** in the _Layers_ list (or on the canvas). The right-hand panel switches to **Selection** and shows the stitch settings for that shape.
3. Pick a different fill, like **Contour** or **Stipple**, and watch the stitches update.
4. Click **Animate** in the bottom bar, then **Play**, to watch the design sew itself out. The timeline under the canvas shows each colour block and the objects in it; drag along it to go back and forth, or click an object to select it.

![The Selection panel with the stitch types of a fill](images/stitch-settings.webp)

Made a mess? <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes it, **Edit ▸ History…** lists every step so you can go back to any of them, and **File ▸ Load sample design** brings the badge back.

This guide is built into the app: **Help ▸ Docs** opens it with a search box that reads every page. On a phone, the **Docs** book in the top bar opens the same guide.

## 3. Start your own design

Choose **File ▸ New design** (<kbd>Ctrl</kbd>+<kbd>N</kbd>). The **Machine, hoop & needles** screen comes first: set the machine, its hoop and the colour in each needle, then choose **Start designing**. It opens on the machine and hoop of your last new design, so the next one starts where the last one did. The empty hoop offers four ways to begin:

![Start a design](images/start.webp)

- **Auto-digitize**: turn a logo or picture into stitches. See [Auto-digitize](Auto-Digitize.md).
- **Import**: open an Ink/Stitch SVG, or an embroidery file such as PES, DST, JEF or EXP.
- **Lettering**: click and type. See [Lettering](Lettering.md).
- **Sample**: the mountain badge again.

You can also just start drawing: on the desktop, use the tools on the left; on a phone, tap the **Tools** button beside the zoom pill. <kbd>P</kbd> picks a running-stitch pen, <kbd>S</kbd> a satin column, and <kbd>R</kbd> and <kbd>E</kbd> rectangles and ellipses. Once you pick a drawing tool the four choices step aside and leave the hoop blank. [Drawing and stitch types](Drawing-and-Stitch-Types.md) explains each tool.

## 4. Set up the fabric and hoop

The bar under the menus has a **Fabric** picker (Cotton, Denim, Knit / Jersey, Towel / Terry, Cap / Structured and more) and a **Hoop** picker. The fabric sets density, underlay and the starting pull compensation for the whole design; adjust **Pull comp.** under **Design ▸ Fabric & thread**, or calibrate the fabric to measure it for your setup. It also suggests a backing, a topping and a needle under **Design ▸ Fabric & thread**.

The Hoop picker lists the hoops of the selected machine. Add or remove a machine's hoops with **Hoops…** in **Machine, hoop & needles** — a hoop belongs to its machine, and a machine can have as many as you use. For any other size, type its width and height under **Design ▸ Hoop**, or choose **Fit to the design** to put a custom hoop round the whole design. A file larger than the hoop says so when it opens. **Fabric inside** (also **View ▸ Show ▸ Fabric in the hoop**) turns the fabric colour inside the hoop off, leaving only its outline in the vector and stitch views.

## 5. Check and export

1. Look at the **Issues** tab next to _Layers_. It points out problems like a border that crosses itself or text that's too small, and often offers a one-click fix.
2. Click **Optimise** to reorder the design for fewer colour changes and jumps.
3. Click **Export** (<kbd>Ctrl</kbd>+<kbd>E</kbd>), pick your machine and format, and save the machine file.

The Export dialog runs a pre-flight check. It warns you if the design doesn't fit the hoop or the machine's stitch or colour-change limits. More in [Export and print](Export-and-Print.md).

## 6. Save your project

Save with <kbd>Ctrl</kbd>+<kbd>S</kbd>. Yes saves a `.yes` project file, which keeps all your shapes, stitch settings and lettering editable. A machine file only holds the finished stitches, so keep the project file too.

**Next:** take the [tour of the editor](Tour-of-the-Editor.md).
