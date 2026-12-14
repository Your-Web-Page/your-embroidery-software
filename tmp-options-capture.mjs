import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const TMP = "C:/Users/abdul/AppData/Local/Temp/yes-options";
const SHOTS = path.join(TMP, "shots");
const OUT = "C:/Users/abdul/Desktop/filum/docs/wiki/images";
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const DIALOGS = [
  ["export", "Export"],
  ["largeexport", "Large design export"],
  ["digitize", "Auto-digitize"],
  ["fonts", "Fonts"],
  ["threads", "Threads and colours"],
  ["needles", "Machine settings"],
  ["settings", "Preferences"],
  ["production", "Print production"],
  ["threadlist", "Thread list"],
  ["rebuild", "Rebuild shapes"],
  ["files", "Files"],
  ["cloud", "Yes Cloud"],
  ["history", "History"],
  ["dstworkshop", "DST workshop"],
  ["docs", "Guide"],
  ["updates", "Updates"],
  ["rename", "Rename"],
  ["shortcuts", "Keyboard shortcuts"],
  ["about", "About"],
  ["licenses", "Licences"],
  ["repeat", "Repeat pattern"],
  ["outline", "Outlines and offsets"],
  ["effects", "Shape effects"],
  ["convert", "Convert"],
  ["swatches", "Test swatches"],
  ["calibrate", "Calibrate fabric"],
  ["screen", "Screen calibration"],
  ["crossstitch", "Cross stitch"],
  ["appliquecut", "Appliqué cutting file"],
  ["specialty", "Specialty stitching"],
  ["photo", "Photo stitch"],
  ["monogram", "Monogram"],
  ["border", "Border and frame"],
  ["quilt", "Quilt layout"],
  ["ith", "In-the-hoop"],
  ["smartedit", "Smart edit"],
  ["styles", "Logo styles"],
  ["mockup", "Mockup"],
  ["palette", "Command palette"],
  ["knockdown", "Knockdown"],
  ["route", "Route"],
];

const MENUS = [
  ["file", "File"],
  ["edit", "Edit"],
  ["view", "View"],
  ["object", "Object"],
  ["create", "Create"],
  ["path", "Path"],
  ["stitch", "Stitch"],
  ["threads", "Threads"],
  ["tools", "Tools"],
  ["help", "Help"],
];

const TABS = [
  ["appearance", "Appearance"],
  ["canvas", "Editing"],
  ["machine", "Machine"],
  ["export", "Export"],
  ["threads", "Threads"],
  ["digitizer", "Digitizer"],
  ["files", "Files & data"],
  ["keys", "Keyboard"],
];

const MOBILE = [
  ["editor", "Editor"],
  ["menu", "Menu"],
  ["file-menu", "File menu"],
  ["tools", "Tools"],
  ["canvas-menu", "Canvas menu"],
  ["designs", "Designs"],
  ["layers", "Layers"],
  ["properties", "Properties"],
  ["history", "History"],
  ["fonts", "Fonts"],
  ["threads", "Threads"],
  ["export", "Export"],
];

const report = { dialogs: [], tabs: [], menus: [], mobile: [], errors: [], desktop: {} };
const errors = [];
const browser = await chromium.launch({ executablePath: "C:/Users/abdul/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe", headless: true });

async function unlock(page) {
  await page.goto("http://localhost:1421/", { waitUntil: "networkidle" });
  await page.getByLabel("Auth key").fill("test-auth-key-1234567890");
  await page.getByRole("button", { name: "Unlock" }).click();
  await page.getByRole("button", { name: "New design" }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "New design" }).click();
  await page.waitForTimeout(1400);
  await page.evaluate(async () => {
    const m = await import("/src/store.ts");
    window.__s = m.useStore;
    const s = m.useStore.getState();
    s.setDialog(null);
    s.liveUpdate((d) => ({ ...d, name: "Options tour" }));
    s.set({ layout: { showOutline: true, showInspector: true }, outlineTab: "layers", inspectorTab: "selection" });
  });
  await page.waitForTimeout(500);
}

async function design(page) {
  await page.evaluate(async () => {
    const v = await import("/src/lib/view.ts");
    const s = window.__s.getState();
    const el = document.querySelector(".mstage");
    const r = el ? el.getBoundingClientRect() : { width: 1200, height: 650 };
    s.setView(v.fitView(r.width, r.height, { x: 0, y: 0, w: s.doc.hoop.width, h: s.doc.hoop.height }));
  });
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Shape (R)" }).click();
  await page.mouse.move(310, 190);
  await page.mouse.down();
  await page.mouse.move(700, 500, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(350);
  await page.getByRole("button", { name: "Ellipse (E)" }).click();
  await page.mouse.move(900, 260);
  await page.mouse.down();
  await page.mouse.move(1030, 380, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(350);
  await page.getByRole("button", { name: "Lettering (T)" }).click();
  await page.mouse.click(600, 640);
  await page.waitForTimeout(400);
  await page.keyboard.type("Yes");
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const s = window.__s.getState();
    const shapes = s.doc.objects.filter((o) => !o.text);
    if (shapes[0]) s.select([shapes[0].id]);
  });
  await page.waitForTimeout(500);
}

const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: "light" });
page.on("pageerror", (e) => errors.push(e.message));
await unlock(page);
await design(page);
const made = await page.evaluate(() => window.__s.getState().doc.objects.map((o) => o.name));
console.log("design objects:", made.join(", "));

await page.screenshot({ path: path.join(OUT, "option-desktop.jpg"), type: "jpeg", quality: 82 });

// The two docked panels, and the two tabs of each, for the panel sheet.
for (const [id, tab, file] of [
  ["layers", "layers", "panel-layers"],
  ["issues", "issues", "panel-issues"],
]) {
  await page.evaluate((t) => window.__s.getState().set({ outlineTab: t }), tab);
  await page.waitForTimeout(350);
  const el = page.locator(".side-panel.outline");
  if (await el.count()) await el.screenshot({ path: path.join(SHOTS, `${file}.png`) });
}
for (const [id, tab, file] of [
  ["selection", "selection", "panel-selection"],
  ["design", "design", "panel-design"],
]) {
  await page.evaluate((t) => window.__s.getState().set({ inspectorTab: t }), tab);
  await page.waitForTimeout(350);
  const el = page.locator(".side-panel.inspector");
  if (await el.count()) await el.screenshot({ path: path.join(SHOTS, `${file}.png`) });
}
await page.evaluate(() => window.__s.getState().set({ outlineTab: "layers", inspectorTab: "selection" }));

async function closeDialog() {
  await page.evaluate(() => window.__s.getState().setDialog(null));
  await page.waitForTimeout(120);
}

async function shootDialog(id, label) {
  await closeDialog();
  await page.evaluate((name) => {
    const s = window.__s.getState();
    const first = s.doc.objects.find((o) => !o.text) ?? s.doc.objects[0];
    if (first) s.select([first.id]);
    s.set({ home: false });
    s.setDialog(name);
  }, id);
  await page.waitForTimeout(id === "fonts" || id === "threads" ? 1400 : id === "updates" ? 2600 : id === "docs" ? 800 : 650);
  const dlgs = page.locator('[role="dialog"]:visible');
  const count = await dlgs.count();
  const dlg = dlgs.last();
  let title = "";
  if (count) {
    title = (await dlg.getAttribute("aria-label")) ?? "";
    try {
      await dlg.screenshot({ path: path.join(SHOTS, `dialog-${id}.png`) });
    } catch (e) {
      errors.push(`${id}: ${e.message}`);
    }
  } else {
    errors.push(`${id}: no dialog appeared`);
  }
  report.dialogs.push({ id, label, title, found: count > 0 });
  console.log("dialog", id, count ? `ok (${title})` : "MISSING");
  await closeDialog();
}

for (const [id, label] of DIALOGS) {
  if (id === "settings") continue;
  await shootDialog(id, label);
}

// Every Preferences tab.
await closeDialog();
for (const [id, label] of TABS) {
  await page.evaluate((tab) => {
    const s = window.__s.getState();
    s.set({ settingsTab: tab });
    s.setDialog("settings");
  }, id);
  await page.waitForTimeout(500);
  const dlg = page.locator('[role="dialog"]:visible').last();
  if (await dlg.count()) {
    const title = (await dlg.getAttribute("aria-label")) ?? "";
    await dlg.screenshot({ path: path.join(SHOTS, `settings-${id}.png`) });
    report.tabs.push({ id, label, title, found: true });
    console.log("settings", id, "ok", title);
  } else {
    errors.push(`settings-${id}: no dialog appeared`);
    report.tabs.push({ id, label, found: false });
  }
  await closeDialog();
}
await page.evaluate(() => window.__s.getState().set({ settingsTab: "appearance" }));

// Every menu, with its submenus, cropped to the menus themselves.
async function menuShot(name, label, file) {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  if (["File", "Edit", "View"].includes(name)) {
    await page.getByRole("menuitem", { name, exact: true }).click();
  } else {
    await page.getByRole("menuitem", { name: "More", exact: true }).click();
    await page.waitForTimeout(180);
    await page.locator(".menu-item-label", { hasText: name }).first().hover();
  }
  await page.waitForTimeout(350);
  const menus = page.locator(".menu:visible");
  const boxes = await menus.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );
  if (boxes.length) {
    const left = Math.max(0, Math.min(...boxes.map((b) => b.x)) - 8);
    const top = Math.max(0, Math.min(...boxes.map((b) => b.y)) - 8);
    const right = Math.min(1440, Math.max(...boxes.map((b) => b.x + b.w)) + 8);
    const bottom = Math.min(900, Math.max(...boxes.map((b) => b.y + b.h)) + 8);
    await page.screenshot({ path: path.join(SHOTS, `${file}.png`), clip: { x: left, y: top, width: right - left, height: bottom - top } });
    report.menus.push({ id: name.toLowerCase(), label, found: true, items: boxes.length });
    console.log("menu", name, "ok", boxes.length);
  } else {
    errors.push(`menu ${name}: no menu appeared`);
    report.menus.push({ id: name.toLowerCase(), label, found: false });
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(120);
}
await page.evaluate(() => window.__s.getState().set({ home: false }));
for (const [file, label] of MENUS) {
  await menuShot(label, label, `menu-${file}`);
}

// Phone: the same screens a thumb reaches.
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: "light" });
const mp = await mobile.newPage();
mp.on("pageerror", (e) => errors.push(`mobile: ${e.message}`));
await unlock(mp);
await mp.evaluate(() => window.__s.getState().setTool("rect"));
await mp.waitForTimeout(300);
await mp.mouse.move(95, 300);
await mp.mouse.down();
await mp.mouse.move(300, 500, { steps: 10 });
await mp.mouse.up();
await mp.waitForTimeout(500);
await mp.evaluate(() => {
  const s = window.__s.getState();
  if (s.doc.objects[0]) s.select([s.doc.objects[0].id]);
});
await mp.waitForTimeout(400);
console.log("mobile objects:", await mp.evaluate(() => window.__s.getState().doc.objects.length));
async function mshot(name, label, file) {
  await mp.screenshot({ path: path.join(SHOTS, `mobile-${file}.png`) });
  report.mobile.push({ id: name, label, found: true });
  console.log("mobile", name, "ok");
}
await mshot("editor", "Editor", "editor");
await mp.getByRole("button", { name: "Menu", exact: true }).click();
await mp.waitForTimeout(450);
await mshot("menu", "Menu", "menu");
await mp.getByRole("button", { name: /^File/ }).first().click();
await mp.waitForTimeout(400);
await mshot("file-menu", "File menu", "file-menu");
const scrim = mp.locator(".msheet-scrim");
if (await scrim.count()) await scrim.click({ force: true, timeout: 3000 }).catch(() => {});
await mp.waitForTimeout(350);
await mp.locator('button[aria-label^="Tools —"]').click();
await mp.waitForTimeout(450);
await mshot("tools", "Tools", "tools");
const toolsScrim = mp.locator(".msheet-scrim");
if (await toolsScrim.count()) await toolsScrim.click({ force: true, timeout: 3000 }).catch(() => {});
await mp.waitForTimeout(350);
await mp.getByRole("button", { name: "Canvas menu — view modes" }).click();
await mp.waitForTimeout(350);
await mshot("canvas-menu", "Canvas menu", "canvas-menu");
await mp.keyboard.press("Escape");
await mp.waitForTimeout(250);
await mp.getByRole("button", { name: /^Designs —/ }).click();
await mp.waitForTimeout(450);
await mshot("designs", "Designs", "designs");
const designScrim = mp.locator(".msheet-scrim");
if (await designScrim.count()) await designScrim.click({ force: true, timeout: 3000 }).catch(() => {});
await mp.waitForTimeout(300);
for (const [name, file] of [["Layers", "layers"], ["Properties", "properties"], ["History", "history"]]) {
  await mp.getByRole("button", { name, exact: true }).last().click();
  await mp.waitForTimeout(450);
  await mshot(file, name, file);
  await mp.getByRole("button", { name, exact: true }).last().click();
  await mp.waitForTimeout(250);
}
for (const [id, label, file] of [["fonts", "Fonts", "fonts"], ["threads", "Threads", "threads"], ["export", "Export", "export"]]) {
  await mp.evaluate((dialog) => window.__s.getState().setDialog(dialog), id);
  await mp.waitForTimeout(id === "fonts" || id === "threads" ? 1300 : 600);
  await mshot(file, label, file);
  await mp.evaluate(() => window.__s.getState().setDialog(null));
  await mp.waitForTimeout(250);
}

report.errors = errors;
fs.writeFileSync(path.join(TMP, "report.json"), JSON.stringify(report, null, 2));

// Contact sheets: screenshots at a readable size, each with its name under it.
const sheetPage = await browser.newPage({ viewport: { width: 1600, height: 1000 }, colorScheme: "light" });
async function sheet(title, items, file, cols, imgHeight, tileWidth) {
  const figures = items
    .filter((i) => i && fs.existsSync(path.join(SHOTS, i.file)))
    .map(
      (i) => `<figure><img src="${pathToFileURL(path.join(SHOTS, i.file)).href}" alt="${i.label}"><figcaption>${i.label}</figcaption></figure>`,
    )
    .join("\n");
  const html = `<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;padding:24px;background:#f5f1e9;font-family:ui-sans-serif,-apple-system,"Segoe UI",sans-serif;color:#24211d}
  h1{margin:0 0 18px;font-size:22px;font-weight:650;letter-spacing:-.01em}
  .grid{display:grid;grid-template-columns:repeat(${cols},${tileWidth}px);gap:18px}
  figure{margin:0;background:#fff;border:1px solid #ded8cc;border-radius:10px;overflow:hidden;box-shadow:0 1px 2px #0000000a}
  img{display:block;width:100%;height:${imgHeight}px;object-fit:contain;background:#eeebe4;border-bottom:1px solid #e7e1d6}
  figcaption{padding:9px 12px;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  </style><h1>${title}</h1><div class="grid">${figures}</div>`;
  const htmlPath = path.join(TMP, `sheet-${file}.html`);
  fs.writeFileSync(htmlPath, html);
  await sheetPage.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
  await sheetPage.waitForTimeout(350);
  await sheetPage.screenshot({ path: path.join(OUT, `option-${file}.jpg`), type: "jpeg", quality: 84, fullPage: true });
  console.log("sheet", file);
}

const dialogItems = DIALOGS.map(([id, label]) => ({ file: `dialog-${id}.png`, label }));
for (let i = 0; i < dialogItems.length; i += 6) {
  await sheet(`Dialogs ${i + 1}–${Math.min(i + 6, dialogItems.length)}`, dialogItems.slice(i, i + 6), `dialogs-${i / 6 + 1}`, 3, 300, 500);
}
await sheet("Menus and their commands", MENUS.map(([file, label]) => ({ file: `menu-${file}.png`, label })), "menus", 4, 330, 370);
await sheet("Preferences", TABS.map(([id, label]) => ({ file: `settings-${id}.png`, label })), "settings", 4, 300, 370);
await sheet("Panels", [
  { file: "panel-layers.png", label: "Layers" },
  { file: "panel-issues.png", label: "Issues" },
  { file: "panel-selection.png", label: "Properties — selection" },
  { file: "panel-design.png", label: "Properties — design" },
], "panels", 2, 420, 750);
await sheet("Phone", MOBILE.map(([file, label]) => ({ file: `mobile-${file}.png`, label })), "mobile", 4, 420, 370);

await browser.close();
console.log("ERRORS", errors.length ? errors : "none");
console.log("report", path.join(TMP, "report.json"));
