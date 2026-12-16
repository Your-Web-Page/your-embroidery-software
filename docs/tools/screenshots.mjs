// Takes the screenshots used by the in-app guide (docs/wiki/images/*.jpg).
//
//   npm run dev                                   # the editor on http://127.0.0.1:1420
//   npm i --no-save playwright && npx playwright install chromium
//   node docs/tools/screenshots.mjs               # every shot
//   node docs/tools/screenshots.mjs editor export # just some shots (by name)
//
// Set URL to point at another dev server, and CHROME to use an existing Chromium
// executable instead of Playwright's own. Each shot starts in a fresh browser
// profile and imports a small sample badge, so the screenshots show a stable
// design and the default settings. The app's store and actions are imported
// from the dev server to set views, selections and dialogs.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "..", "wiki", "images");
const TMP = join(process.env.TEMP || process.env.TMPDIR || "/tmp", "yes-shots");
const URL = process.env.URL || "http://127.0.0.1:1420";
const CACTUS_SVG = readFileSync(join(HERE, "cactus.svg"), "utf8");
const W = 1440,
  H = 900,
  DSF = 1.25;
const PHONE = { w: 390, h: 844 };

mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });

const BADGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="380" height="380">
<circle cx="200" cy="200" r="180" fill="#1e3a5f"/>
<circle cx="200" cy="200" r="155" fill="#9fd8f5"/>
<circle cx="260" cy="145" r="36" fill="#f7c948"/>
<path d="M70 300 L150 180 L200 250 L250 170 L330 300 Z" fill="#4f7cac"/>
<path d="M90 310 L155 220 L200 270 L245 210 L315 310 Z" fill="#2f6b4f"/>
<path d="M120 310 L150 265 L175 292 L200 260 L230 298 L260 270 L285 310 Z" fill="#3f8a63"/>
<path d="M125 265 L150 220 L170 250 Z" fill="#eef4f8"/>
<path d="M230 225 L250 170 L280 250 Z" fill="#eef4f8"/>
<ellipse cx="200" cy="322" rx="70" ry="14" fill="#2b7bb9"/>
<path d="M125 95 q10 -10 20 0 q10 -10 20 0" fill="none" stroke="#1e3a5f" stroke-width="5" stroke-linecap="round"/>
<path d="M225 88 q8 -8 16 0 q8 -8 16 0" fill="none" stroke="#1e3a5f" stroke-width="4" stroke-linecap="round"/>
</svg>`;

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });

async function waitPlan(p) {
  for (let i = 0; i < 100; i++) {
    const ok = await p.evaluate(() => {
      const s = window.__ss.getState();
      return !s.planning && !!s.plan;
    });
    if (ok) return;
    await p.waitForTimeout(200);
  }
}

/** Connect the page's own store and actions (same module URLs the app loaded). */
async function setup(p) {
  await p.goto(URL, { waitUntil: "networkidle" });
  await p.evaluate(async () => {
    const app = await (await fetch("/src/App.tsx")).text();
    const actionsUrl = app.match(/\/src\/lib\/actions\.ts(?:\?t=\d+)?/)?.[0] ?? "/src/lib/actions.ts";
    const actions = await import(/* @vite-ignore */ actionsUrl);
    const storeUrl = (await (await fetch(actionsUrl)).text()).match(/\/src\/store\.ts(?:\?t=\d+)?/)?.[0] ?? "/src/store.ts";
    window.__actions = actions;
    window.__ss = (await import(/* @vite-ignore */ storeUrl)).useStore;
  });
  await p.waitForTimeout(500);
}

async function dismissStart(p) {
  await p.evaluate(() => window.__ss.setState({ home: false }));
  await p.waitForTimeout(300);
}

async function loadDesign(p) {
  await dismissStart(p);
  await p.evaluate(async (svg) => {
    await window.__actions.openDroppedFile(new File([svg], "Alpine badge.svg", { type: "image/svg+xml" }));
  }, BADGE);
  await p.waitForFunction(() => window.__ss.getState().doc.objects.length > 0, null, { timeout: 20000 });
  await waitPlan(p);
  await p.evaluate(() => {
    const s = window.__ss.getState();
    s.select([]);
    window.__ss.setState({ doc: { ...s.doc, name: "Alpine badge" }, toasts: [] });
  });
  await p.waitForTimeout(900);
}

async function openDialog(p, name) {
  await p.evaluate((n) => window.__ss.getState().setDialog(n), name);
  await p.waitForTimeout(600);
}

/** Close whatever dialog is open without pressing Escape (which clears the selection). */
async function closeDialog(p) {
  await p.evaluate(() => window.__ss.getState().setDialog(null));
  await p.waitForTimeout(250);
}

/** Select objects by name (or the first object with a stitch type) and clear toasts. */
async function selectObjects(p, ...names) {
  await p.evaluate((names) => {
    const s = window.__ss.getState();
    const ids = [];
    for (const name of names) {
      const o = s.doc.objects.find((x) => x.name === name) ?? s.doc.objects.find((x) => x.stitch.type === name);
      if (o) ids.push(o.id);
    }
    s.select(ids);
    window.__ss.setState({ toasts: [] });
  }, names);
  await p.waitForTimeout(250);
}

/** Run a menu command by name through the command palette. */
async function runCommand(p, text) {
  await p.keyboard.press("Control+k");
  await p.waitForTimeout(350);
  await p.keyboard.type(text);
  await p.waitForTimeout(500);
  await p.keyboard.press("Enter");
  await p.waitForTimeout(900);
}

/** Render the sample cactus SVG to a PNG, optionally cropped to a square around the plant. */
async function cactusPng(crop = false) {
  const page = await browser.newPage({ viewport: { width: 600, height: 600 }, deviceScaleFactor: 1 });
  const style = crop
    ? "html,body{margin:0;overflow:hidden;background:#fff}svg{display:block;width:1200px;height:1200px;margin-left:-300px;margin-top:-165px}"
    : "html,body{margin:0;overflow:hidden;background:#fff}svg{display:block;width:600px;height:600px}";
  await page.setContent(`<style>${style}</style>${CACTUS_SVG}`);
  const png = await page.screenshot({ type: "png" });
  await page.close();
  return png;
}

/** Let the browser's own file chooser answer the first open-file request instead of the server folder dialog. */
async function localFilePicker(p) {
  let calls = 0;
  await p.route("**/api/health", (route) =>
    ++calls === 1 ? route.continue() : route.fulfill({ status: 503, contentType: "application/json", body: '{"yes":false}' }),
  );
}

/** A made-up folder listing for the Files browser, because the dev server has no cloud folder. */
async function mockFolder(p) {
  await p.route("**/api/files**", (route) => {
    if (route.request().method() !== "GET") return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    const path = new globalThis.URL(route.request().url()).searchParams.get("path") ?? "";
    const now = Date.UTC(2026, 11, 15, 14, 30);
    const data =
      path === "Orders"
        ? { path, folders: [], files: [{ name: "rose.yes", size: 48213, modified: now - 86400000 }] }
        : {
            path,
            folders: [
              { name: "Orders", modified: now - 3 * 86400000 },
              { name: "Samples", modified: now - 9 * 86400000 },
            ],
            files: [
              { name: "Alpine badge.yes", size: 48213, modified: now },
              { name: "Rose cardigan.dst", size: 128400, modified: now - 2 * 86400000 },
              { name: "Cactus digitize.png", size: 93211, modified: now - 5 * 86400000 },
              { name: "Golden rose.svg", size: 23110, modified: now - 6 * 86400000 },
            ],
          };
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data) });
  });
}

/** Remove any toasts so they do not cover the screen in a shot. */
async function clearToasts(p) {
  await p.evaluate(() => window.__ss.setState({ toasts: [] }));
  await p.waitForTimeout(200);
}

async function fresh(width = W, height = H, dsf = DSF, touch = false, prepare = null) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dsf,
    ...(touch ? { hasTouch: true, isMobile: true } : {}),
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  if (prepare) await prepare(p);
  await setup(p);
  return { ctx, p, errors };
}

async function shot(p, name, clip) {
  await p.mouse.move(1, 1).catch(() => {});
  await p.waitForTimeout(250);
  const path = join(OUT, `${name}.jpg`);
  const opts = { path, type: "jpeg", quality: 82 };
  if (clip) opts.clip = clip;
  await p.screenshot(opts);
  console.log(`${name}: ok`);
}

/** The largest visible dialog box, with a small margin, or the whole window. */
async function dialogClip(p, margin = 0) {
  const rect = await p.evaluate(() => {
    const boxes = [...document.querySelectorAll('[role="dialog"]')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 120 && r.height > 80);
    boxes.sort((a, b) => b.width * b.height - a.width * a.height);
    const r = boxes[0];
    return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
  });
  if (!rect) return undefined;
  const vp = p.viewportSize();
  const x = Math.max(0, rect.x - margin);
  const y = Math.max(0, rect.y - margin);
  return {
    x,
    y,
    width: Math.min(vp.width - x, rect.w + margin * 2),
    height: Math.min(vp.height - y, rect.h + margin * 2),
  };
}

async function dialogShot(p, name) {
  await p.waitForTimeout(300);
  const clip = await dialogClip(p);
  await shot(p, name, clip);
}

/** A fresh phone-sized touch page with the sample badge loaded. */
async function phone(prepare = null, load = true) {
  const r = await fresh(PHONE.w, PHONE.h, 2, true, prepare);
  if (load) await loadDesign(r.p);
  return r;
}

/** Run one phone capture; a failed step is logged and the next step still runs. */
async function phoneStep(p, label, fn) {
  try {
    await fn();
  } catch (e) {
    console.log(`${label}: ${e.message.split("\n")[0]}`);
    await closeDialog(p).catch(() => {});
    await p.keyboard.press("Escape").catch(() => {});
    await p.waitForTimeout(250);
  }
}

const SHOTS = {
  async start() {
    const { ctx, p } = await fresh();
    await p.waitForTimeout(700);
    await shot(p, "start");
    await ctx.close();
  },

  async editor() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await p.evaluate(() => window.__ss.getState().setViewMode("realistic"));
    await waitPlan(p);
    await p.waitForTimeout(1000);
    await shot(p, "editor");
    await ctx.close();
  },

  async views() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    const crops = [];
    for (const mode of ["vector", "stitch", "realistic"]) {
      await p.evaluate((m) => window.__ss.getState().setViewMode(m), mode);
      await waitPlan(p);
      await p.waitForTimeout(900);
      await p.mouse.move(1, 1);
      const box = await p.evaluate(() => {
        const c = [...document.querySelectorAll("canvas")].find((c) => c.getBoundingClientRect().width > 300);
        const r = c?.parentElement?.getBoundingClientRect();
        return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
      });
      const clip = box
        ? {
            x: box.x + box.width * 0.07,
            y: box.y + box.height * 0.05,
            width: box.width * 0.86,
            height: box.height * 0.9,
          }
        : undefined;
      const file = join(TMP, `view-${mode}.jpg`);
      await p.screenshot({ path: file, type: "jpeg", quality: 84, ...(clip ? { clip } : {}) });
      crops.push({ mode, data: readFileSync(file).toString("base64") });
    }
    // three views side by side with a label above each (docs/wiki/images/views.jpg)
    const sheet = await browser.newPage({ viewport: { width: 1500, height: 800 }, deviceScaleFactor: 1 });
    const cards = crops
      .map(
        ({ mode, data }) => `<figure><figcaption>${mode[0].toUpperCase() + mode.slice(1)} view</figcaption><img src="data:image/jpeg;base64,${data}"></figure>`,
      )
      .join("");
    await sheet.setContent(`<style>
      body{margin:0;background:#120f1c;font-family:system-ui,sans-serif;color:#ece7f7}
      main{display:flex;gap:14px;padding:16px}
      figure{margin:0;flex:1;min-width:0}
      figcaption{font-size:17px;font-weight:600;margin:0 0 8px 2px}
      img{display:block;width:100%;border-radius:10px;border:1px solid #3a3152}
    </style><main>${cards}</main>`);
    await sheet.waitForTimeout(400);
    const wrap = await sheet.locator("main").boundingBox();
    await sheet.screenshot({ path: join(OUT, "views.jpg"), type: "jpeg", quality: 84, clip: wrap });
    console.log("views: ok");
    await sheet.close();
    await ctx.close();
  },

  async panels() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await p.evaluate(() => {
      const s = window.__ss.getState();
      const o = s.doc.objects.find((o) => o.name === "path 5") ?? s.doc.objects[4];
      s.select([o.id]);
      window.__ss.setState({ inspectorTab: "selection", outlineTab: "layers" });
      s.setViewMode("stitch");
    });
    await p.waitForTimeout(700);
    await shot(p, "properties-selection");

    await p.evaluate(() => {
      const s = window.__ss.getState();
      s.select([]);
      window.__ss.setState({ inspectorTab: "design" });
      s.setViewMode("realistic");
    });
    await p.waitForTimeout(800);
    await shot(p, "design-tab");

    await p.evaluate(() => window.__ss.setState({ outlineTab: "issues" }));
    await p.waitForTimeout(500);
    await shot(p, "issues");
    await ctx.close();
  },

  async export() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "export");
    await dialogShot(p, "export");
    await ctx.close();
  },

  async print() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "production");
    await p.waitForTimeout(700);
    await dialogShot(p, "print");
    await ctx.close();
  },

  async needles() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "needles");
    await dialogShot(p, "needles");
    await ctx.close();
  },

  async preferences() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "settings");
    await dialogShot(p, "preferences");
    await ctx.close();
  },

  async fonts() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "fonts");
    await dialogShot(p, "fonts");
    await ctx.close();
  },

  async digitize() {
    // render the sample SVG to a PNG in the browser, for the digitizer to read
    const svgPage = await browser.newPage({ viewport: { width: 800, height: 800 }, deviceScaleFactor: 1 });
    await svgPage.setContent(`<style>html,body{margin:0;overflow:hidden;background:#fff}svg{display:block;width:800px;height:800px}</style>${CACTUS_SVG}`);
    const png = await svgPage.screenshot({ type: "png" });
    await svgPage.close();
    const { ctx, p } = await fresh();
    await dismissStart(p);
    await p.evaluate(
      async (bytes) => {
        await window.__actions.openDroppedFile(new File([new Uint8Array(bytes)], "cactus.png", { type: "image/png" }));
      },
      [...png],
    );
    // wait for the digitizer to finish tracing and enable Add to design
    const add = p.getByRole("button", { name: "Add to design", exact: true });
    for (let i = 0; i < 120; i++) {
      if ((await add.isEnabled().catch(() => false)) && !(await p.locator("body").innerText()).includes("Tracing")) break;
      await p.waitForTimeout(300);
    }
    await p.waitForTimeout(900);
    await dialogShot(p, "digitize");

    // add the result to the design and show it in the realistic view
    await add.click();
    await p.waitForTimeout(1600);
    await waitPlan(p);
    await p.evaluate(() => {
      const s = window.__ss.getState();
      s.select([]);
      s.setViewMode("realistic");
      window.__ss.setState({ doc: { ...s.doc, name: "Cactus" } });
    });
    await waitPlan(p);
    await p.waitForTimeout(1100);
    await shot(p, "digitize-result");
    await ctx.close();
  },

  async lettering() {
    const { ctx, p } = await fresh();
    await dismissStart(p);
    await p.evaluate(() => window.__ss.getState().setTool("text"));
    await p.mouse.click(700, 360);
    const textarea = p.getByLabel("Edit lettering text");
    await textarea.waitFor({ timeout: 5000 });
    await textarea.fill("Yes");
    await p.waitForTimeout(1200);
    await textarea.press("Escape");
    await p.waitForTimeout(1600);
    await p.evaluate(() => window.__ss.getState().setViewMode("realistic"));
    await waitPlan(p);
    await p.waitForTimeout(700);
    await shot(p, "lettering");
    await ctx.close();
  },

  async palette() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await p.keyboard.press("Control+k");
    await p.waitForTimeout(400);
    await p.keyboard.type("satin");
    await p.waitForTimeout(500);
    await dialogShot(p, "command-palette");
    await ctx.close();
  },

  async shortcuts() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "shortcuts");
    await dialogShot(p, "shortcuts");
    await ctx.close();
  },

  async mobile() {
    const ctx = await browser.newContext({ viewport: { width: PHONE.w, height: PHONE.h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    await setup(p);
    await loadDesign(p);
    await p.evaluate(() => window.__ss.getState().setViewMode("realistic"));
    await waitPlan(p);
    await p.waitForTimeout(900);
    await shot(p, "mobile-editor");

    await p.getByRole("button", { name: "Menu", exact: true }).click();
    await p.waitForTimeout(600);
    await shot(p, "mobile-menu");
    await p.locator('[role="dialog"] button[aria-label="Close"]:visible').first().click();
    await p.waitForTimeout(400);

    await p.locator('button[aria-label^="Tools"]').first().click();
    await p.waitForTimeout(600);
    await shot(p, "mobile-tools");
    await p.locator('[role="dialog"] button[aria-label="Close"]:visible').first().click();
    await p.waitForTimeout(400);

    await p.getByRole("button", { name: /Canvas menu/ }).click();
    await p.waitForTimeout(500);
    await shot(p, "mobile-canvas");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(300);

    const props = p.getByRole("button", { name: /Properties/i }).first();
    if (await props.count()) {
      await props.click();
      await p.waitForTimeout(600);
      await shot(p, "mobile-properties");
    }
    await ctx.close();
  },

  async mobileSheets() {
    const ctx = await browser.newContext({ viewport: { width: PHONE.w, height: PHONE.h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    await setup(p);
    await loadDesign(p);
    await p.evaluate(() => window.__ss.getState().setViewMode("realistic"));
    await waitPlan(p);
    await p.waitForTimeout(900);
    await p
      .getByRole("button", { name: /Layers/i })
      .first()
      .click();
    await p.waitForTimeout(700);
    await shot(p, "mobile-layers");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(500);
    await p.evaluate(() => {
      const s = window.__ss.getState();
      const o = s.doc.objects.find((x) => x.name === "path 5");
      if (o) s.select([o.id]);
    });
    await p.evaluate(() => window.__actions.nudge(4, 0));
    await p.waitForTimeout(400);
    await p
      .getByRole("button", { name: /History/i })
      .first()
      .click();
    await p.waitForTimeout(700);
    await shot(p, "mobile-history");
    await ctx.close();
  },

  async effects() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await runCommand(p, "Roughen");
    await dialogShot(p, "effects");
    await ctx.close();
  },

  async outline() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await openDialog(p, "outline");
    await dialogShot(p, "outline");
    await ctx.close();
  },

  async convert() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await runCommand(p, "Fill to centre line");
    // wait for the live preview to finish so Apply is enabled
    for (let i = 0; i < 100; i++) {
      const ready = await p.evaluate(() => {
        const d = document.querySelector('[role="dialog"][aria-label="Convert shapes"]');
        const apply = d && [...d.querySelectorAll("button")].find((b) => b.textContent.trim() === "Apply");
        return !!apply && !apply.disabled && !d.innerText.includes("Working");
      });
      if (ready) break;
      await p.waitForTimeout(250);
    }
    await dialogShot(p, "convert");
    await ctx.close();
  },

  async route() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 10");
    await runCommand(p, "Auto-route running");
    await dialogShot(p, "route");
    await ctx.close();
  },

  async repeat() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await openDialog(p, "repeat");
    await dialogShot(p, "repeat");
    await ctx.close();
  },

  async rebuild() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await openDialog(p, "rebuild");
    await p.waitForTimeout(500);
    await dialogShot(p, "rebuild");
    await ctx.close();
  },

  async border() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await openDialog(p, "border");
    await dialogShot(p, "border");
    await ctx.close();
  },

  async quilt() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "circle 1");
    await openDialog(p, "quilt");
    await p.waitForTimeout(500);
    await dialogShot(p, "quilt");
    await ctx.close();
  },

  async ith() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "ith");
    await p.waitForTimeout(600);
    await dialogShot(p, "ith");
    await ctx.close();
  },

  async styles() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await openDialog(p, "styles");
    await p.waitForTimeout(400);
    await p.locator('[role="dialog"] input').first().fill("Alpine fill");
    await p.getByRole("button", { name: "Save style", exact: true }).click();
    await p.waitForTimeout(600);
    await dialogShot(p, "styles");
    await ctx.close();
  },

  async photo() {
    const file = join(TMP, "cactus-photo.png");
    writeFileSync(file, await cactusPng(true));
    const { ctx, p } = await fresh(W, H, DSF, false, localFilePicker);
    await loadDesign(p);
    await openDialog(p, "photo");
    await p.waitForTimeout(400);
    const [chooser] = await Promise.all([
      p.waitForEvent("filechooser", { timeout: 6000 }).catch(() => null),
      p.getByRole("button", { name: /Open a picture/i }).click(),
    ]);
    if (!chooser) throw new Error("the picture chooser did not open");
    await chooser.setFiles(file);
    for (let i = 0; i < 80; i++) {
      const ready = await p.evaluate(() => {
        const d = [...document.querySelectorAll('[role="dialog"]')].find((e) => e.getBoundingClientRect().width > 200);
        return !!d && d.innerText.includes("Stitch colours") && !d.innerText.includes("Reading the picture");
      });
      if (ready) break;
      await p.waitForTimeout(250);
    }
    await p.waitForTimeout(600);
    await dialogShot(p, "photo");
    await ctx.close();
  },

  async appliqueCut() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await runCommand(p, "Make appliqué");
    await p.waitForTimeout(800);
    await openDialog(p, "appliquecut");
    await dialogShot(p, "applique-cut");
    await ctx.close();
  },

  async specialty() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await openDialog(p, "specialty");
    await dialogShot(p, "specialty");
    await ctx.close();
  },

  async knockdown() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await openDialog(p, "knockdown");
    await p.waitForTimeout(500);
    await dialogShot(p, "knockdown");
    await ctx.close();
  },

  async crossstitch() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await openDialog(p, "crossstitch");
    await dialogShot(p, "cross-stitch-shapes");
    await ctx.close();
  },

  async swatches() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await openDialog(p, "swatches");
    await p.waitForTimeout(400);
    const cols = p.locator('[role="dialog"] input[aria-label="Columns"]').first();
    await cols.click();
    await cols.press("Control+a");
    await cols.type("1");
    await cols.press("Tab");
    await p.waitForTimeout(400);
    await dialogShot(p, "swatches");
    await ctx.close();
  },

  async calibrate() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "calibrate");
    await p.waitForTimeout(500);
    await dialogShot(p, "calibrate");
    await ctx.close();
  },

  async screen() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "screen");
    await dialogShot(p, "screen");
    await ctx.close();
  },

  async cloud() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "cloud");
    await p.waitForTimeout(600);
    await dialogShot(p, "cloud");
    await ctx.close();
  },

  async rename() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5", "path 4", "circle 3");
    await openDialog(p, "rename");
    await p.waitForTimeout(300);
    await dialogShot(p, "rename");
    await ctx.close();
  },

  async smartEdit() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await openDialog(p, "smartedit");
    await p.waitForTimeout(600);
    await dialogShot(p, "smart-edit");
    await ctx.close();
  },

  async history() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    await p.evaluate(() => window.__actions.nudge(6, 0));
    await p.waitForTimeout(200);
    await p.evaluate(() => window.__actions.nudge(0, 6));
    await p.waitForTimeout(200);
    await selectObjects(p, "path 5");
    await p.evaluate(() => window.__actions.nudge(-3, 4));
    await p.waitForTimeout(400);
    await openDialog(p, "history");
    await p.waitForTimeout(400);
    await p.locator('[role="dialog"]').getByRole("button", { name: "Compare", exact: true }).nth(1).click();
    await p.waitForTimeout(2000);
    await dialogShot(p, "history");
    await ctx.close();
  },

  async files() {
    const { ctx, p } = await fresh(W, H, DSF, false, mockFolder);
    await loadDesign(p);
    await openDialog(p, "files");
    await p.waitForFunction(() => !!document.querySelector('[role="dialog"]')?.innerText.includes("Orders"), null, { timeout: 8000 });
    await p.waitForTimeout(600);
    await clearToasts(p);
    await dialogShot(p, "files");
    await ctx.close();
  },

  async dstWorkshop() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "dstworkshop");
    await p.waitForTimeout(700);
    await dialogShot(p, "dst-workshop");
    await ctx.close();
  },

  async mockup() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "mockup");
    await p.waitForTimeout(1800);
    await dialogShot(p, "mockup");
    await ctx.close();
  },

  async reference() {
    const file = join(TMP, "cactus-reference.png");
    writeFileSync(file, await cactusPng(false));
    const { ctx, p } = await fresh(W, H, DSF, false, localFilePicker);
    await loadDesign(p);
    const add = p.locator('span[title^="Reference pictures"]').locator("..").locator("button").first();
    const [chooser] = await Promise.all([p.waitForEvent("filechooser", { timeout: 6000 }).catch(() => null), add.click()]);
    if (!chooser) throw new Error("the picture chooser did not open");
    await chooser.setFiles(file);
    await p.waitForTimeout(5500);
    await shot(p, "reference");
    await ctx.close();
  },

  async digitizeCross() {
    const png = await cactusPng(false);
    const { ctx, p } = await fresh();
    await dismissStart(p);
    await p.evaluate(
      async (bytes) => {
        await window.__actions.openDroppedFile(new File([new Uint8Array(bytes)], "cactus.png", { type: "image/png" }));
      },
      [...png],
    );
    await p.waitForTimeout(1800);
    await p.waitForFunction(
      () => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Cross stitch" && b.getBoundingClientRect().width > 0),
      null,
      {
        timeout: 15000,
      },
    );
    await p
      .locator("button")
      .filter({ hasText: /^Cross stitch$/ })
      .first()
      .click();
    const add = p.getByRole("button", { name: "Add to design", exact: true });
    for (let i = 0; i < 120; i++) {
      const busy = await p.evaluate(() => /Tracing|Working|Stylizing/i.test(document.body.innerText));
      if (!busy && (await add.isEnabled().catch(() => false))) break;
      await p.waitForTimeout(300);
    }
    await p.waitForTimeout(1300);
    await dialogShot(p, "digitize-cross");
    await ctx.close();
  },

  async docs() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "docs");
    await p.waitForTimeout(1400);
    await dialogShot(p, "docs");
    await ctx.close();
  },

  async licenses() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "licenses");
    await dialogShot(p, "licenses");
    await ctx.close();
  },

  async about() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "about");
    await dialogShot(p, "about");
    await ctx.close();
  },

  async updates() {
    const noUpdates = (page) =>
      page.route(/\/cloud\/releases\/latest/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"doc":null}' }));
    const { ctx, p } = await fresh(W, H, DSF, false, noUpdates);
    await loadDesign(p);
    await openDialog(p, "updates");
    for (let i = 0; i < 40; i++) {
      const done = await p.evaluate(() => /up to date|newer build/i.test(document.body.innerText));
      if (done) break;
      await p.waitForTimeout(250);
    }
    await dialogShot(p, "updates");
    await ctx.close();
  },

  async preferencesDigitizer() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "settings");
    await p.locator('[role="dialog"]').getByRole("button", { name: "Digitizer", exact: false }).first().click();
    await p.waitForTimeout(500);
    await dialogShot(p, "preferences-digitizer");
    await ctx.close();
  },

  async preferencesFiles() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "settings");
    await p.locator('[role="dialog"]').getByRole("button", { name: "Files & data", exact: false }).first().click();
    await p.waitForTimeout(500);
    await dialogShot(p, "preferences-files");
    await ctx.close();
  },

  async preferencesKeyboard() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "settings");
    await p.locator('[role="dialog"]').getByRole("button", { name: "Keyboard", exact: false }).first().click();
    await p.waitForTimeout(500);
    await dialogShot(p, "preferences-keyboard");
    await ctx.close();
  },

  async player() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await p.evaluate(() => window.__ss.getState().setViewMode("realistic"));
    await waitPlan(p);
    await p.waitForTimeout(1000);
    await p.getByRole("button", { name: /^Animate/i }).click();
    await p.waitForTimeout(1100);
    await shot(p, "player");
    await ctx.close();
  },

  async finished() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await p.evaluate(() => window.__ss.getState().setViewMode("realistic"));
    await runCommand(p, "Following the design");
    await p.evaluate(() => window.__ss.setState({ showJumps: true, toasts: [] }));
    await p.waitForTimeout(400);
    await waitPlan(p);
    await p.waitForTimeout(1400);
    const canvasClip = async () => {
      await p.mouse.move(1, 1);
      const box = await p.evaluate(() => {
        const c = [...document.querySelectorAll("canvas")].find((c) => c.getBoundingClientRect().width > 300);
        const r = c?.parentElement?.getBoundingClientRect();
        return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
      });
      return box ? { x: box.x + box.width * 0.07, y: box.y + box.height * 0.05, width: box.width * 0.86, height: box.height * 0.9 } : undefined;
    };
    const off = join(TMP, "finished-off.jpg");
    const clipOff = await canvasClip();
    await p.screenshot({ path: off, type: "jpeg", quality: 84, ...(clipOff ? { clip: clipOff } : {}) });
    await p.evaluate(() => window.__ss.getState().set({ finished: true }));
    await p.waitForTimeout(1200);
    const on = join(TMP, "finished-on.jpg");
    const clipOn = await canvasClip();
    await p.screenshot({ path: on, type: "jpeg", quality: 84, ...(clipOn ? { clip: clipOn } : {}) });
    // before and after side by side with a label above each (docs/wiki/images/finished.jpg)
    const sheet = await browser.newPage({ viewport: { width: 1500, height: 800 }, deviceScaleFactor: 1 });
    const fig = (label, file) =>
      `<figure><figcaption>${label}</figcaption><img src="data:image/jpeg;base64,${readFileSync(file).toString("base64")}"></figure>`;
    await sheet.setContent(`<style>
      body{margin:0;background:#120f1c;font-family:system-ui,sans-serif;color:#ece7f7}
      main{display:flex;gap:14px;padding:16px}
      figure{margin:0;flex:1;min-width:0}
      figcaption{font-size:17px;font-weight:600;margin:0 0 8px 2px}
      img{display:block;width:100%;border-radius:10px;border:1px solid #3a3152}
    </style><main>${fig("Basting and jump threads shown", off)}${fig("Finished piece on", on)}</main>`);
    await sheet.waitForTimeout(400);
    const wrap = await sheet.locator("main").boundingBox();
    await sheet.screenshot({ path: join(OUT, "finished.jpg"), type: "jpeg", quality: 84, clip: wrap });
    console.log("finished: ok");
    await sheet.close();
    await ctx.close();
  },

  async optimise() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await p.getByRole("button", { name: "What Optimise may change" }).click();
    await p.waitForTimeout(500);
    await shot(p, "optimise");
    await ctx.close();
  },

  async density() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await p.evaluate(() => window.__ss.getState().setViewMode("stitch"));
    await waitPlan(p);
    await p.evaluate(() => window.__ss.getState().set({ showDensity: true }));
    await p.waitForTimeout(2200);
    await shot(p, "density");
    await ctx.close();
  },

  async light() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await p.evaluate(() => window.__ss.getState().setViewMode("realistic"));
    await waitPlan(p);
    await p.evaluate(() => window.__ss.getState().setTheme("light"));
    await p.waitForTimeout(1600);
    await shot(p, "light");
    await ctx.close();
  },

  async shapePicker() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await p.evaluate(() => window.__ss.getState().setTool("rect"));
    await p.waitForTimeout(400);
    await p
      .locator('button[aria-haspopup="dialog"]')
      .filter({ hasText: /Rectangle|Shape|Star|Heart/i })
      .first()
      .click();
    await p.waitForTimeout(500);
    await dialogShot(p, "shape-picker");
    await ctx.close();
  },

  async styleGrid() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await selectObjects(p, "path 5");
    const style = p.locator('[aria-controls="stitch-style-grid"]').first();
    await style.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    await style.click();
    await p.waitForTimeout(500);
    await p.evaluate(() => document.getElementById("stitch-style-grid")?.scrollIntoView({ block: "center" }));
    await p.waitForTimeout(400);
    await shot(p, "style-grid");
    await ctx.close();
  },

  async largeExport() {
    const { ctx, p } = await fresh();
    await loadDesign(p);
    await openDialog(p, "largeexport");
    await p.waitForTimeout(700);
    await dialogShot(p, "large-export");
    await ctx.close();
  },

  async mobileStart() {
    const { ctx, p } = await fresh(PHONE.w, PHONE.h, 2, true);
    await p.waitForTimeout(1400);
    await shot(p, "mobile-start");
    await ctx.close();
  },

  async mobileLook() {
    {
      const { ctx, p } = await phone();
      await phoneStep(p, "mobile-fonts", async () => {
        await openDialog(p, "fonts");
        await p.waitForTimeout(900);
        await shot(p, "mobile-fonts");
      });
      await ctx.close();
    }
    {
      const { ctx, p } = await phone();
      await phoneStep(p, "mobile-shape-picker", async () => {
        await p.evaluate(() => window.__ss.getState().setTool("rect"));
        await p.waitForTimeout(500);
        await p
          .locator('button[aria-haspopup="dialog"]')
          .filter({ hasText: /Rectangle|Shape|Star|Heart/i })
          .first()
          .click();
        await p.waitForTimeout(600);
        await shot(p, "mobile-shape-picker");
      });
      await ctx.close();
    }
    {
      const { ctx, p } = await phone();
      await phoneStep(p, "mobile-style-grid", async () => {
        await selectObjects(p, "path 5");
        await p
          .getByRole("button", { name: /Properties/i })
          .first()
          .click();
        await p.waitForTimeout(700);
        const grow = p.getByRole("button", { name: "Grow the panel" });
        if (await grow.count()) {
          await grow.first().click();
          await p.waitForTimeout(500);
        }
        const style = p.locator('[aria-controls="stitch-style-grid"]').first();
        await style.scrollIntoViewIfNeeded();
        await p.waitForTimeout(300);
        await style.click();
        await p.waitForTimeout(600);
        await p.evaluate(() => document.getElementById("stitch-style-grid")?.scrollIntoView({ block: "center" }));
        await p.waitForTimeout(500);
        await shot(p, "mobile-style-grid");
      });
      await ctx.close();
    }
  },

  async mobilePhoneCore() {
    const { ctx, p } = await phone();
    await p.evaluate(() => window.__ss.getState().setViewMode("realistic"));
    await waitPlan(p);
    await p.waitForTimeout(700);
    await phoneStep(p, "mobile-menu-file", async () => {
      await p.getByRole("button", { name: "Menu", exact: true }).click();
      await p.waitForTimeout(500);
      await p.locator('[role="dialog"] button', { hasText: "File" }).first().click();
      await p.waitForTimeout(500);
      await shot(p, "mobile-menu-file");
      await p.keyboard.press("Escape");
      await p.waitForTimeout(250);
      await p.keyboard.press("Escape");
      await p.waitForTimeout(250);
    });
    await phoneStep(p, "mobile-designs", async () => {
      await p.locator('button[aria-label^="Designs"]').first().click();
      await p.waitForTimeout(600);
      await shot(p, "mobile-designs");
      await p.keyboard.press("Escape");
      await p.waitForTimeout(400);
    });
    await selectObjects(p, "path 5");
    await phoneStep(p, "mobile-options", async () => {
      await p
        .getByRole("button", { name: /path 5 options/i })
        .first()
        .click();
      await p.waitForTimeout(600);
      await shot(p, "mobile-options");
      await p.keyboard.press("Escape");
      await p.waitForTimeout(400);
    });
    await phoneStep(p, "mobile-properties-object", async () => {
      await p
        .getByRole("button", { name: /Properties/i })
        .first()
        .click();
      await p.waitForTimeout(700);
      await shot(p, "mobile-properties-object");
      await p.getByRole("button", { name: "Close the panel" }).first().click();
      await p.waitForTimeout(400);
    });
    await phoneStep(p, "mobile-issues", async () => {
      await p
        .getByRole("button", { name: /Layers/i })
        .first()
        .click();
      await p.waitForTimeout(600);
      await p
        .getByRole("tab", { name: /Issues/i })
        .first()
        .click();
      await p.waitForTimeout(600);
      await shot(p, "mobile-issues");
      await p.getByRole("button", { name: "Close the panel" }).first().click();
      await p.waitForTimeout(400);
    });
    await phoneStep(p, "mobile-density", async () => {
      await p.evaluate(() => {
        const s = window.__ss.getState();
        s.select([]);
        s.setViewMode("stitch");
        window.__ss.setState({ showDensity: true, toasts: [] });
      });
      await p.waitForTimeout(2400);
      await shot(p, "mobile-density");
      await p.evaluate(() => window.__ss.setState({ showDensity: false }));
      await p.waitForTimeout(400);
    });
    await phoneStep(p, "mobile-player", async () => {
      await p.evaluate(() => {
        const s = window.__ss.getState();
        s.select([]);
        s.setViewMode("realistic");
      });
      await waitPlan(p);
      await p.waitForTimeout(900);
      await runCommand(p, "Stitch-out player");
      await p.waitForTimeout(1300);
      await shot(p, "mobile-player");
      await p.evaluate(() => window.__ss.setState({ anim: { ...window.__ss.getState().anim, index: null }, toasts: [] }));
      await p.waitForTimeout(500);
    });
    await phoneStep(p, "mobile-light", async () => {
      await p.evaluate(() => {
        window.__ss.getState().setTheme("light");
        window.__ss.setState({ toasts: [] });
      });
      await p.waitForTimeout(1400);
      await shot(p, "mobile-light");
      await p.evaluate(() => window.__ss.getState().setTheme("dark"));
      await p.waitForTimeout(700);
    });
    await phoneStep(p, "mobile-lettering", async () => {
      await p.evaluate(() => {
        const s = window.__ss.getState();
        s.select([]);
        s.setTool("text");
        window.__ss.setState({ toasts: [] });
      });
      await p.waitForTimeout(400);
      await p.touchscreen.tap(195, 480);
      await p.waitForTimeout(800);
      const ta = p.getByLabel("Edit lettering text");
      await ta.fill("Yes");
      await p.waitForTimeout(700);
      await ta.press("Escape");
      await p.waitForTimeout(900);
      await p.evaluate(() => window.__ss.getState().setViewMode("realistic"));
      await waitPlan(p);
      await p.waitForTimeout(900);
      await shot(p, "mobile-lettering");
    });
    await ctx.close();
  },

  async mobileFeatureDialogs() {
    const { ctx, p } = await phone();
    const dialog = async (label, name, wait = 600) => {
      await phoneStep(p, label, async () => {
        await openDialog(p, name);
        await p.waitForTimeout(wait);
        await clearToasts(p);
        await shot(p, label);
        await closeDialog(p);
      });
    };
    await dialog("mobile-export", "export");
    await dialog("mobile-large-export", "largeexport", 800);
    await dialog("mobile-print", "production", 900);
    await dialog("mobile-needles", "needles");
    await phoneStep(p, "mobile-preferences", async () => {
      await openDialog(p, "settings");
      await p.waitForTimeout(500);
      await shot(p, "mobile-preferences");
      const dlg = p.locator('[role="dialog"]').first();
      await dlg.getByRole("button", { name: "Digitizer", exact: false }).first().click();
      await p.waitForTimeout(500);
      await shot(p, "mobile-preferences-digitizer");
      await dlg.getByRole("button", { name: "Files & data", exact: false }).first().click();
      await p.waitForTimeout(500);
      await shot(p, "mobile-preferences-files");
      await dlg.getByRole("button", { name: "Keyboard", exact: false }).first().click();
      await p.waitForTimeout(500);
      await shot(p, "mobile-preferences-keyboard");
      await closeDialog(p);
    });
    await dialog("mobile-shortcuts", "shortcuts");
    await selectObjects(p, "path 5");
    await dialog("mobile-outline", "outline");
    await dialog("mobile-repeat", "repeat");
    await dialog("mobile-rebuild", "rebuild", 900);
    await dialog("mobile-border", "border");
    await selectObjects(p, "circle 1");
    await dialog("mobile-quilt", "quilt", 900);
    await dialog("mobile-ith", "ith", 1000);
    await selectObjects(p, "path 5");
    await phoneStep(p, "mobile-styles", async () => {
      await openDialog(p, "styles");
      await p.waitForTimeout(400);
      await p.locator('[role="dialog"] input').first().fill("Alpine fill");
      await p.getByRole("button", { name: "Save style", exact: true }).click();
      await p.waitForTimeout(700);
      await shot(p, "mobile-styles");
      await closeDialog(p);
    });
    await dialog("mobile-specialty", "specialty");
    await dialog("mobile-knockdown", "knockdown", 900);
    await dialog("mobile-cross-stitch-shapes", "crossstitch");
    await phoneStep(p, "mobile-swatches", async () => {
      await openDialog(p, "swatches");
      await p.waitForTimeout(500);
      const cols = p.locator('[role="dialog"] input[aria-label="Columns"]').first();
      await cols.click();
      await cols.press("Control+a");
      await cols.type("1");
      await cols.press("Tab");
      await p.waitForTimeout(500);
      await shot(p, "mobile-swatches");
      await closeDialog(p);
    });
    await dialog("mobile-calibrate", "calibrate", 800);
    await dialog("mobile-screen", "screen");
    await selectObjects(p, "path 5");
    await dialog("mobile-smart-edit", "smartedit", 900);
    await selectObjects(p, "path 5", "path 4", "circle 3");
    await dialog("mobile-rename", "rename", 500);
    await dialog("mobile-cloud", "cloud", 900);
    await dialog("mobile-dst-workshop", "dstworkshop", 1000);
    await dialog("mobile-mockup", "mockup", 1900);
    await dialog("mobile-docs", "docs", 1400);
    await dialog("mobile-licenses", "licenses");
    await dialog("mobile-about", "about");
    await phoneStep(p, "mobile-effects", async () => {
      await selectObjects(p, "path 5");
      await runCommand(p, "Roughen");
      await p.waitForTimeout(500);
      await shot(p, "mobile-effects");
      await closeDialog(p);
    });
    await phoneStep(p, "mobile-convert", async () => {
      await selectObjects(p, "path 5");
      await runCommand(p, "Fill to centre line");
      for (let i = 0; i < 100; i++) {
        const ready = await p.evaluate(() => {
          const d = document.querySelector('[role="dialog"][aria-label="Convert shapes"]');
          const apply = d && [...d.querySelectorAll("button")].find((b) => b.textContent.trim() === "Apply");
          return !!apply && !apply.disabled && !d.innerText.includes("Working");
        });
        if (ready) break;
        await p.waitForTimeout(250);
      }
      await p.waitForTimeout(400);
      await shot(p, "mobile-convert");
      await closeDialog(p);
    });
    await phoneStep(p, "mobile-route", async () => {
      await selectObjects(p, "path 10");
      await runCommand(p, "Auto-route running");
      await p.waitForTimeout(600);
      await shot(p, "mobile-route");
      await closeDialog(p);
    });
    await phoneStep(p, "mobile-applique-cut", async () => {
      await selectObjects(p, "path 5");
      await runCommand(p, "Make appliqué");
      await p.waitForTimeout(900);
      await openDialog(p, "appliquecut");
      await p.waitForTimeout(500);
      await shot(p, "mobile-applique-cut");
      await closeDialog(p);
    });
    await ctx.close();
  },

  async mobileMedia() {
    {
      const file = join(TMP, "cactus-photo-mobile.png");
      writeFileSync(file, await cactusPng(true));
      const { ctx, p } = await phone(localFilePicker);
      await phoneStep(p, "mobile-photo", async () => {
        await openDialog(p, "photo");
        await p.waitForTimeout(500);
        const [chooser] = await Promise.all([
          p.waitForEvent("filechooser", { timeout: 6000 }).catch(() => null),
          p.getByRole("button", { name: /Open a picture/i }).click(),
        ]);
        if (!chooser) throw new Error("the picture chooser did not open");
        await chooser.setFiles(file);
        for (let i = 0; i < 80; i++) {
          const ready = await p.evaluate(() => {
            const d = [...document.querySelectorAll('[role="dialog"]')].find((e) => e.getBoundingClientRect().width > 200);
            return !!d && d.innerText.includes("Stitch colours") && !d.innerText.includes("Reading the picture");
          });
          if (ready) break;
          await p.waitForTimeout(250);
        }
        await p.waitForTimeout(700);
        await shot(p, "mobile-photo");
      });
      await ctx.close();
    }
    {
      const png = await cactusPng(false);
      const { ctx, p } = await fresh(PHONE.w, PHONE.h, 2, true);
      await setup(p);
      await dismissStart(p);
      await phoneStep(p, "mobile-digitize", async () => {
        await p.evaluate(
          async (bytes) => {
            await window.__actions.openDroppedFile(new File([new Uint8Array(bytes)], "cactus.png", { type: "image/png" }));
          },
          [...png],
        );
        const add = p.getByRole("button", { name: "Add to design", exact: true });
        for (let i = 0; i < 120; i++) {
          const ok = (await add.isEnabled().catch(() => false)) && !(await p.locator("body").innerText()).includes("Tracing");
          if (ok) break;
          await p.waitForTimeout(300);
        }
        await p.waitForTimeout(900);
        await shot(p, "mobile-digitize");
      });
      await ctx.close();
    }
    {
      const png = await cactusPng(false);
      const { ctx, p } = await fresh(PHONE.w, PHONE.h, 2, true);
      await setup(p);
      await dismissStart(p);
      await phoneStep(p, "mobile-digitize-cross", async () => {
        await p.evaluate(
          async (bytes) => {
            await window.__actions.openDroppedFile(new File([new Uint8Array(bytes)], "cactus.png", { type: "image/png" }));
          },
          [...png],
        );
        await p.waitForTimeout(1800);
        await p.waitForFunction(
          () => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Cross stitch" && b.getBoundingClientRect().width > 0),
          null,
          { timeout: 15000 },
        );
        await p
          .locator("button")
          .filter({ hasText: /^Cross stitch$/ })
          .first()
          .click();
        const add = p.getByRole("button", { name: "Add to design", exact: true });
        for (let i = 0; i < 120; i++) {
          const busy = await p.evaluate(() => /Tracing|Working|Stylizing/i.test(document.body.innerText));
          if (!busy && (await add.isEnabled().catch(() => false))) break;
          await p.waitForTimeout(300);
        }
        await p.waitForTimeout(1300);
        await shot(p, "mobile-digitize-cross");
      });
      await ctx.close();
    }
    {
      const noUpdates = (page) =>
        page.route(/\/cloud\/releases\/latest/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"doc":null}' }));
      const { ctx, p } = await phone(noUpdates);
      await phoneStep(p, "mobile-updates", async () => {
        await openDialog(p, "updates");
        for (let i = 0; i < 40; i++) {
          const done = await p.evaluate(() => /up to date|newer build/i.test(document.body.innerText));
          if (done) break;
          await p.waitForTimeout(250);
        }
        await shot(p, "mobile-updates");
      });
      await ctx.close();
    }
    {
      const file = join(TMP, "cactus-reference-mobile.png");
      writeFileSync(file, await cactusPng(false));
      const { ctx, p } = await phone(localFilePicker);
      await phoneStep(p, "mobile-reference", async () => {
        await p.keyboard.press("Control+k");
        await p.waitForTimeout(400);
        await p.keyboard.type("Add reference picture");
        await p.waitForTimeout(500);
        const [chooser] = await Promise.all([p.waitForEvent("filechooser", { timeout: 6000 }).catch(() => null), p.keyboard.press("Enter")]);
        if (!chooser) throw new Error("the picture chooser did not open");
        await chooser.setFiles(file);
        await p.waitForTimeout(4500);
        // Put the picture over the badge and leave adjust mode, so the cactus shows on the phone screen.
        await p.evaluate(() => {
          const s = window.__ss.getState();
          window.__ss.setState({
            refEdit: null,
            doc: { ...s.doc, references: (s.doc.references ?? []).map((r) => ({ ...r, placement: "over", opacity: 0.65 })) },
            toasts: [],
          });
        });
        await p.waitForTimeout(900);
        await shot(p, "mobile-reference");
      });
      await ctx.close();
    }
  },

  async mobileCoverage() {
    {
      // command palette and Optimise search
      const { ctx, p } = await phone();
      await p.waitForTimeout(900);
      await phoneStep(p, "mobile-command-palette", async () => {
        await clearToasts(p);
        await p.keyboard.press("Control+k");
        await p.waitForTimeout(350);
        await p.keyboard.type("file");
        await p.waitForTimeout(800);
        await clearToasts(p);
        await shot(p, "mobile-command-palette");
      });
      await phoneStep(p, "mobile-optimise", async () => {
        await p.keyboard.press("Escape");
        await p.waitForTimeout(300);
        await p.evaluate(() => window.__ss.setState({ toasts: [] }));
        await p.keyboard.press("Control+k");
        await p.waitForTimeout(350);
        await p.keyboard.type("Optimise");
        await p.waitForTimeout(800);
        await clearToasts(p);
        await shot(p, "mobile-optimise");
      });
      await ctx.close();
    }
    {
      // three view modes as a phone sheet
      const { ctx, p } = await phone();
      await p.waitForTimeout(900);
      const cards = [];
      for (const mode of ["vector", "stitch", "realistic"]) {
        await p.evaluate((m) => window.__ss.getState().setViewMode(m), mode);
        await waitPlan(p);
        await p.waitForTimeout(1000);
        await clearToasts(p);
        await p.waitForTimeout(250);
        const file = join(TMP, `mobile-view-${mode}.jpg`);
        await p.screenshot({ path: file, type: "jpeg", quality: 84 });
        cards.push({ mode, data: readFileSync(file).toString("base64") });
      }
      const sheet = await browser.newPage({ viewport: { width: 1320, height: 1020 }, deviceScaleFactor: 1 });
      const figs = cards
        .map(
          ({ mode, data }) =>
            `<figure><figcaption>${mode[0].toUpperCase() + mode.slice(1)} view</figcaption><img src="data:image/jpeg;base64,${data}"></figure>`,
        )
        .join("");
      await sheet.setContent(`<style>
      body{margin:0;background:#1c120c;font-family:system-ui,sans-serif;color:#f4e9df}
      main{display:flex;gap:14px;padding:16px}
      figure{margin:0;flex:1;min-width:0}
      figcaption{font-size:17px;font-weight:600;margin:0 0 8px 2px}
      img{display:block;width:100%;border-radius:10px;border:1px solid #443025}
    </style><main>${figs}</main>`);
      await sheet.waitForTimeout(400);
      const wrap = await sheet.locator("main").boundingBox();
      await sheet.screenshot({ path: join(OUT, "mobile-views.jpg"), type: "jpeg", quality: 84, clip: wrap });
      console.log("mobile-views: ok");
      await sheet.close();
      await ctx.close();
    }
    {
      // basting and finished piece as a phone sheet
      const { ctx, p } = await phone();
      await p.evaluate(() => window.__ss.getState().setViewMode("realistic"));
      await waitPlan(p);
      await runCommand(p, "Following the design");
      await p.evaluate(() => window.__ss.setState({ showJumps: true, finished: false }));
      await p.waitForTimeout(700);
      await waitPlan(p);
      await p.waitForTimeout(1400);
      await clearToasts(p);
      const off = join(TMP, "mobile-finished-off.jpg");
      await p.screenshot({ path: off, type: "jpeg", quality: 84 });
      await p.evaluate(() => window.__ss.getState().set({ finished: true }));
      await p.waitForTimeout(1200);
      await clearToasts(p);
      const on = join(TMP, "mobile-finished-on.jpg");
      await p.screenshot({ path: on, type: "jpeg", quality: 84 });
      const sheet = await browser.newPage({ viewport: { width: 980, height: 1040 }, deviceScaleFactor: 1 });
      const fig = (label, file) =>
        `<figure><figcaption>${label}</figcaption><img src="data:image/jpeg;base64,${readFileSync(file).toString("base64")}"></figure>`;
      await sheet.setContent(`<style>
      body{margin:0;background:#1c120c;font-family:system-ui,sans-serif;color:#f4e9df}
      main{display:flex;gap:14px;padding:16px}
      figure{margin:0;flex:1;min-width:0}
      figcaption{font-size:17px;font-weight:600;margin:0 0 8px 2px}
      img{display:block;width:100%;border-radius:10px;border:1px solid #443025}
    </style><main>${fig("Basting and jump threads shown", off)}${fig("Finished piece on", on)}</main>`);
      await sheet.waitForTimeout(400);
      const wrap = await sheet.locator("main").boundingBox();
      await sheet.screenshot({ path: join(OUT, "mobile-finished.jpg"), type: "jpeg", quality: 84, clip: wrap });
      console.log("mobile-finished: ok");
      await sheet.close();
      await ctx.close();
    }
    {
      // auto-digitize result on the phone
      const png = await cactusPng(false);
      const { ctx, p } = await fresh(PHONE.w, PHONE.h, 2, true);
      await setup(p);
      await dismissStart(p);
      await phoneStep(p, "mobile-digitize-result", async () => {
        await p.evaluate(
          async (bytes) => {
            await window.__actions.openDroppedFile(new File([new Uint8Array(bytes)], "cactus.png", { type: "image/png" }));
          },
          [...png],
        );
        const add = p.getByRole("button", { name: "Add to design", exact: true });
        for (let i = 0; i < 120; i++) {
          const ok = (await add.isEnabled().catch(() => false)) && !(await p.locator("body").innerText()).includes("Tracing");
          if (ok) break;
          await p.waitForTimeout(300);
        }
        await p.waitForTimeout(500);
        await add.click();
        await p.waitForTimeout(1600);
        await waitPlan(p);
        await p.evaluate(() => {
          const s = window.__ss.getState();
          s.select([]);
          s.setViewMode("realistic");
          window.__ss.setState({ doc: { ...s.doc, name: "Cactus" } });
        });
        await waitPlan(p);
        await p.waitForTimeout(1400);
        await clearToasts(p);
        await shot(p, "mobile-digitize-result");
      });
      await ctx.close();
    }
    {
      // Files browser with a sample folder (the dev server has no cloud folder)
      const { ctx, p } = await phone(mockFolder);
      await phoneStep(p, "mobile-files", async () => {
        await openDialog(p, "files");
        await p.waitForFunction(() => !!document.querySelector('[role="dialog"]')?.innerText.includes("Orders"), null, { timeout: 8000 });
        await p.waitForTimeout(600);
        await clearToasts(p);
        await shot(p, "mobile-files");
      });
      await ctx.close();
    }
  },
};

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SHOTS);
for (const name of names) {
  if (!SHOTS[name]) {
    console.log(`${name}: no such shot`);
    continue;
  }
  try {
    await SHOTS[name]();
  } catch (e) {
    console.log(`${name}: ${e.message.split("\n")[0]}`);
  }
}
await browser.close();
rmSync(TMP, { recursive: true, force: true });
