// The menu model's invariants (root `npm run menus`; part of `npm test`):
//
//   - one home per command: no two commands share a label and a hint, and no
//     two share a shortcut;
//   - no dead line: every menu line either runs a command or is disabled with a
//     reason (the cross-stitch grid note).
//
// The model reads the real store and engine modules, so the browser globals
// they expect at import are stubbed here. The bundle goes to a temp folder.

import { build } from "esbuild";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** The browser globals the store, the engine client and the dialogs read. */
function stubBrowser() {
  const noop = () => {};
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    clear: () => values.clear(),
    key: (i) => [...values.keys()][i] ?? null,
    get length() {
      return values.size;
    },
  };
  const element = () => ({
    style: {},
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    addEventListener: noop,
    removeEventListener: noop,
    appendChild: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    setAttribute: noop,
    focus: noop,
  });
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  Object.defineProperty(globalThis, "sessionStorage", { value: storage, configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: { platform: "Win32", userAgent: "node", hardwareConcurrency: 4, clipboard: { writeText: async () => {} } },
    configurable: true,
  });
  const document = {
    createElement: element,
    body: element(),
    documentElement: element(),
    addEventListener: noop,
    removeEventListener: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    activeElement: null,
    visibilityState: "visible",
  };
  const window = {
    addEventListener: noop,
    removeEventListener: noop,
    innerWidth: 1200,
    innerHeight: 900,
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop }),
    localStorage: storage,
    navigator: globalThis.navigator,
    document,
    location: { href: "http://localhost/" },
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
  };
  Object.defineProperty(globalThis, "window", { value: window, configurable: true });
  globalThis.document = document;
  globalThis.matchMedia = window.matchMedia;
  globalThis.requestAnimationFrame = window.requestAnimationFrame;
  globalThis.cancelAnimationFrame = clearTimeout;
  globalThis.location = window.location;
  globalThis.fetch = async () => ({ ok: false, status: 0, json: async () => ({}), text: async () => "" });
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init) {
      this.type = type;
      Object.assign(this, init);
    }
  };
  globalThis.Worker = class Worker {
    postMessage() {}
    addEventListener() {}
    terminate() {}
  };
  globalThis.Image = class Image {};
  URL.createObjectURL = () => "blob:menu-check";
  URL.revokeObjectURL = noop;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const ui = path.resolve(here, "..");
const dir = mkdtempSync(path.join(tmpdir(), "yes-menus-"));
const bundle = path.join(dir, "menu.cjs");

try {
  await build({
    entryPoints: [path.join(ui, "src/components/menuModel.ts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    outfile: bundle,
    logLevel: "silent",
    jsx: "automatic",
    define: { "import.meta.env": "{}", "import.meta.url": '"file:///yes/engine/"' },
  });
  stubBrowser();
  const { buildMenus, flattenMenus } = await import(pathToFileURL(bundle).href);
  const menus = buildMenus();
  const flat = flattenMenus(menus);
  const where = (pathNames, item) => `${pathNames.join(" ▸ ")} ▸ ${item.label}`;
  const problems = [];

  const shortcuts = new Map();
  const hints = new Map();
  for (const { path: pathNames, item } of flat) {
    const at = where(pathNames, item);
    if (item.kbd) {
      const seen = shortcuts.get(item.kbd);
      if (seen) problems.push(`shortcut ${item.kbd} runs both ${seen} and ${at}`);
      else shortcuts.set(item.kbd, at);
    }
    if (item.hint) {
      const seen = hints.get(item.hint);
      if (seen) problems.push(`${at} and ${seen} say the same thing, so one is a copy of the other`);
      else hints.set(item.hint, at);
    }
  }

  const walk = (items, pathNames) => {
    for (const item of items) {
      if (item === "-") continue;
      if (item.sub) {
        walk(item.sub, [...pathNames, item.label]);
        continue;
      }
      if (!item.run && !item.disabled) problems.push(`${where(pathNames, item)} neither runs nor says why it is disabled`);
    }
  };
  for (const [name, items] of Object.entries(menus)) walk(items, [name]);

  if (problems.length) {
    console.error(`menu check: ${problems.length} problem${problems.length === 1 ? "" : "s"}`);
    for (const problem of problems) console.error(`  ${problem}`);
    process.exitCode = 1;
  } else {
    console.log(`menu check: ${flat.length} commands in ${Object.keys(menus).length} menus, one home each`);
  }
} catch (error) {
  console.error(`menu check failed: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
