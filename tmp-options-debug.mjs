import { chromium } from "playwright-core";

const browser = await chromium.launch({ executablePath: "C:/Users/abdul/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:1421/", { waitUntil: "networkidle" });
await page.getByLabel("Auth key").fill("test-auth-key-1234567890");
await page.getByRole("button", { name: "Unlock" }).click();
await page.getByRole("button", { name: "New design" }).waitFor({ timeout: 15000 });
await page.waitForTimeout(600);
await page.getByRole("button", { name: "New design" }).click();
await page.waitForTimeout(1600);
await page.evaluate(async () => {
  const m = await import("/src/store.ts");
  window.__s = m.useStore;
  const s = m.useStore.getState();
  s.setDialog(null);
});
await page.waitForTimeout(700);
console.log("state", await page.evaluate(() => {
  const s = window.__s.getState();
  const el = document.querySelector(".mstage");
  const r = el?.getBoundingClientRect();
  const at = document.elementFromPoint(310, 190);
  return { home: s.home, dialog: s.dialog, tool: s.tool, objects: s.doc.objects.length, scale: s.view.scale, stage: r && { x: r.x, y: r.y, w: r.width, h: r.height }, at: at && `${at.tagName}.${at.className}`, canvasCount: document.querySelectorAll("canvas").length };
}));
await page.getByRole("button", { name: "Shape (R)" }).click();
await page.waitForTimeout(400);
console.log("after tool", await page.evaluate(() => ({ tool: window.__s.getState().tool, at: document.elementFromPoint(310, 190)?.className })));
await page.mouse.move(310, 190);
await page.mouse.down();
await page.mouse.move(700, 500, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(800);
console.log("after drag", await page.evaluate(() => ({ objects: window.__s.getState().doc.objects.length, tool: window.__s.getState().tool, scale: window.__s.getState().view.scale })));
await page.evaluate(async () => {
  const v = await import("/src/lib/view.ts");
  const s = window.__s.getState();
  const el = document.querySelector(".mstage");
  const r = el.getBoundingClientRect();
  s.setView(v.fitView(r.width, r.height, { x: 0, y: 0, w: s.doc.hoop.width, h: s.doc.hoop.height }));
});
await page.waitForTimeout(600);
console.log("after fit", await page.evaluate(() => ({ scale: window.__s.getState().view.scale, objects: window.__s.getState().doc.objects.length })));
await page.screenshot({ path: "C:/Users/abdul/AppData/Local/Temp/yes-options/debug.jpg", type: "jpeg", quality: 80 });
await browser.close();
