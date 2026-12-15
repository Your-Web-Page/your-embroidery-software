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

Copy the example environment file and set the auth key. Use the same long random value for both lines:

```bash
cp .env.example .env       # set AUTH_KEY
```

Start Yes's server in one terminal and leave it running (it holds the auth key and saved designs):

```bash
PORT=8787 npm run cms:dev  # the server on http://127.0.0.1:8787
```

Then start the editor in a second terminal, pointed at that server:

```bash
YES_API=http://127.0.0.1:8787 npm run dev    # open http://localhost:1420 in your browser
```

The editor needs the server, so leave it running. The unlock screen asks for the key from `.env`; there is no account to create, and the session stays on that device.

Prefer a real desktop app? Run `npm run desktop:build`. On Linux this gives you a `.deb`, an `.rpm` and an AppImage in `target/release/bundle/`. On Windows and macOS you get the matching installers. [Building from source](Building-from-Source.md) lists what to install first.

> **Browser or desktop?** Both do the same things. The desktop app saves straight back to the file you opened and uses your system's file dialogs. You can also double-click a design, or use _Open with Yes_, to open it: a `.yes` project, a machine file such as PES or DST, or a picture to digitize. In the browser, saving goes through the browser's save picker (or a download), and your work is autosaved in the browser.

## 2. The start screen

After the editor unlocks, Yes opens on its start screen. Start a blank design, open a saved project or an embroidery file, or bring in artwork. The list on the right shows your designs so you can open one again without finding its file. On the server version it lists every design saved in your folder on the server, newest first, in pages of 8. Other builds show your recent designs, which stay on this device.

![The editor](images/editor-light.webp)

With a design open, try this:

1. Press <kbd>1</kbd>, <kbd>2</kbd> and <kbd>3</kbd> to switch between the **Vector**, **Stitch** and **Realistic** views.
2. Click an object in the _Layers_ list (or on the canvas). The right-hand panel switches to **Selection** and shows the stitch settings for that shape.
3. Pick a different fill, like **Contour** or **Stipple**, and watch the stitches update.
4. Click **Animate** in the bottom bar, then **Play**, to watch the design sew itself out. The timeline under the canvas shows each colour block and the objects in it; drag along it to go back and forth, or click an object to select it.

![The Selection panel with the stitch types of a fill](images/stitch-settings.webp)

Made a mess? <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes it, and **Edit ▸ History…** lists every step so you can go back to any of them.

This guide is built into the app: **Help ▸ Docs** opens it with a search box that reads every page. On a phone, **☰ Menu ▸ Help ▸ Docs** opens the same guide.

## 3. Start your own design

Choose **File ▸ New design** (<kbd>Ctrl</kbd>+<kbd>N</kbd>). The **Machine settings** screen comes first: set the machine, its hoop and the colour in each needle, then choose **Start designing**. It opens on the machine and hoop of your last new design, so the next one starts where the last one did. The empty hoop offers three ways to begin:

![Start a design](images/start.jpg)

- **Auto-digitize**: turn a logo or picture into stitches. See [Auto-digitize](Auto-Digitize.md).
- **Import**: open an Ink/Stitch SVG, or an embroidery file such as PES, DST, JEF or EXP.
- **Lettering**: click and type. See [Lettering](Lettering.md).

You can also just start drawing: on the desktop, use the tools on the left; on a phone, tap the **Tools** button beside the zoom pill. <kbd>P</kbd> picks a running-stitch pen, <kbd>S</kbd> a satin column, and <kbd>R</kbd> and <kbd>E</kbd> rectangles and ellipses. Once you pick a drawing tool the four choices step aside and leave the hoop blank. [Drawing and stitch types](Drawing-and-Stitch-Types.md) explains each tool.

## 4. Set up the fabric and hoop

The bar under the menus has a **Fabric** picker (Cotton, Denim, Knit / Jersey, Towel / Terry, Cap / Structured and more) and a **Hoop** picker. The fabric sets density, underlay and the starting pull compensation for the whole design; adjust **Pull comp.** under **Design ▸ Fabric**, or calibrate the fabric to measure it for your setup. It also suggests a backing, a topping and a needle under **Design ▸ Fabric**.

The Hoop picker lists the hoops of the selected machine. Add machines, hoops and needles in **Edit ▸ Machine settings…** — a hoop belongs to its machine, and a machine can have as many as you use. For any other size, type its width and height under **Design ▸ Hoop**, or choose **Fit to the design** to put a custom hoop round the whole design. A file larger than the hoop says so when it opens. **Fabric inside** (also **View ▸ Show ▸ Fabric in the hoop**) turns the fabric colour inside the hoop off, leaving only its outline in the vector and stitch views.

## 5. Check and export

1. Look at the **Issues** tab next to _Layers_. It points out problems like a border that crosses itself or text that's too small, and often offers a one-click fix.
2. Click **Optimise** to reorder the design for fewer colour changes and jumps.
3. Click **Export** (<kbd>Ctrl</kbd>+<kbd>E</kbd>), check the machine and save the DST machine file.

The Export dialog runs a pre-flight check. It warns you if the design doesn't fit the hoop or the machine's stitch or colour-change limits. More in [Export and print](Export-and-Print.md).

## 6. Save your project

Save with <kbd>Ctrl</kbd>+<kbd>S</kbd>. Yes saves a `.yes` project file, which keeps all your shapes, stitch settings and lettering editable. A machine file only holds the finished stitches, so keep the project file too.

**Next:** take the [tour of the editor](Tour-of-the-Editor.md).
