import { chromium } from "playwright-core";

const browser = await chromium.launch({ executablePath: "C:/Users/abdul/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:1421/", { waitUntil: "networkidle" });
await page.getByLabel("Auth key").fill("test-auth-key-1234567890");
await page.getByRole("button", { name: "Unlock" }).click();
await page.waitForTimeout(1800);
await page.getByRole("button", { name: "New design" }).click();
await page.waitForTimeout(1600);
await page.evaluate(async () => {
  const m = await import("/src/store.ts");
  window.__s = m.useStore;
});
console.log("tools", await page.locator(".toolrail button").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label"))));
await page.getByRole("button", { name: "Shape", exact: true }).click();
await page.waitForTimeout(300);
console.log("tool", await page.evaluate(() => window.__s.getState().tool));
await page.mouse.move(500, 320);
await page.mouse.down();
await page.mouse.move(780, 540, { steps: 10 });
await page.mouse.up();
await page.waitForTimeout(500);
console.log("after rect", await page.evaluate(() => ({ objects: window.__s.getState().doc.objects.length, tool: window.__s.getState().tool, sel: window.__s.getState().selection })));
await page.screenshot({ path: "C:/Users/abdul/AppData/Local/Temp/yes-options/test3.jpg", type: "jpeg", quality: 80 });
await browser.close();
