// The assistant's app knowledge: every command, both shells and the full guide
// text (npm run test:match appKnowledge).

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { buildAppKnowledge, commandCatalog, documentationPages, flattenKnowledge, plainGuide, type KnowledgeMenu } from "./appKnowledgeFormat";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

const menus: Record<string, KnowledgeMenu[]> = {
  File: [
    { label: "New design", hint: "Start a blank design", kbd: "Ctrl+N", run: true },
    "-",
    { label: "Export", sub: [{ label: "Export embroidery…", hint: "Write a stitch file", run: true }] },
  ],
  View: [{ label: "Panels", sub: [{ label: "Layers panel", hint: "Show or hide the layers", checked: true, run: true }] }],
  Threads: [
    { label: "About colours", hint: "Information only" },
    { label: "Select the active thread's objects", hint: "Select its objects", disabled: true, disabledHint: "Set the active thread first", run: true },
  ],
};

const guide = `# Desktop and phone reference

![A picture](images/one.png)

The **tool rail** is at the left. See [the menu reference](Reference-Menus.md).

<kbd>Ctrl</kbd>+<kbd>K</kbd> searches.`;

const flat = flattenKnowledge(menus);
check(flat.length === 4, "flattening finds every runnable command and skips separators");
check(
  flat.some((c) => c.path.join(" ▸ ") === "File ▸ Export" && c.item.label === "Export embroidery…"),
  "a submenu keeps its own path",
);
check(!flat.some((c) => c.item.label === "Panels"), "a submenu heading is not a command");
check(!flat.some((c) => c.item.label === "About colours"), "an informational menu line is not a command");

const catalog = commandCatalog(menus);
check(catalog.includes("File ▸ New design — Start a blank design · shortcut Ctrl+N"), "the catalog has the exact label, hint and shortcut");
check(catalog.includes("File ▸ Export ▸ Export embroidery… — Write a stitch file"), "the catalog has the full submenu path");
check(catalog.includes("View ▸ Panels ▸ Layers panel — Show or hide the layers · on now"), "the catalog reports a checked command");
check(
  catalog.includes("Threads ▸ Select the active thread's objects — Select its objects · unavailable in this state: Set the active thread first"),
  "the catalog reports a disabled command and the app's reason",
);

const phone = buildAppKnowledge("phone", menus, guide);
check(phone.includes("APP KNOWLEDGE"), "the prompt opens with its app knowledge section");
check(phone.includes("CURRENT ENVIRONMENT: phone / small tablet"), "the prompt names the phone shell");
check(phone.includes("Menu bar ▸ path ▸ label") && phone.includes("☰ Menu ▸ path ▸ label"), "the prompt spells out both location routes");
check(phone.includes("give the current environment's route first"), "the prompt tells the model which shell to answer for first");
check(phone.includes("APP GUIDE") && phone.includes("Desktop and phone reference"), "the guide page is part of the prompt");
check(phone.includes("The tool rail is at the left"), "the guide text is readable in the prompt");
check(!phone.includes("COMPLETE DOCUMENTATION"), "no empty documentation section is left in the prompt");
check(phone.includes("See the menu reference"), "guide links keep their words");
check(!phone.includes("![") && !phone.includes("](images/") && !phone.includes("<kbd>"), "guide pictures, image targets and tags are stripped");
check(!phone.includes("# Desktop and phone reference"), "guide headings are plain text");
check(phone.includes("COMPLETE MENU CATALOG — 4 commands"), "the prompt counts the commands");

const desktop = buildAppKnowledge("desktop", menus, guide);
check(desktop.includes("CURRENT ENVIRONMENT: desktop"), "the prompt names the desktop shell");
check(desktop.includes("COMPLETE MENU CATALOG — 4 commands"), "the desktop prompt has the same complete catalog");

const withDocumentation = buildAppKnowledge(
  "phone",
  menus,
  guide,
  [
    { title: "Panel reference", body: "# Panel reference\n**Stitch processing** holds the lock stitches." },
    { title: "Production tools", body: "# Production tools\n**Knockdown** prepares towels and fleece." },
  ],
  900,
);
check(
  withDocumentation.includes("COMPLETE DOCUMENTATION") && withDocumentation.includes("Panel reference"),
  "the complete documentation is part of the prompt",
);
check(
  withDocumentation.includes("Production tools") && withDocumentation.includes("Knockdown prepares towels and fleece"),
  "every documentation page is carried, not just the reference pages",
);
check(withDocumentation.includes("Stitch processing holds the lock stitches"), "documentation text is readable and stripped");
check(withDocumentation.includes("above 900 px") && withDocumentation.includes("at 900 px or narrower"), "the prompt uses the app's breakpoint");
check(
  withDocumentation.includes("Properties ▸ Selection is Properties ▸ Object"),
  "the documentation tells the model how to translate desktop names on a phone",
);

// The real guide files, not only synthetic pages: every page must reach the
// prompt, with only the shell guide carried separately.
const wikiDir = [resolve("docs/wiki"), resolve("../docs/wiki")].find((dir) => existsSync(dir)) ?? "";
const guideFiles = wikiDir
  ? readdirSync(wikiDir)
      .filter((file) => file.endsWith(".md") && !file.startsWith("_"))
      .map((file) => {
        const body = readFileSync(resolve(wikiDir, file), "utf8");
        return { id: file.replace(/\.md$/i, "").toLowerCase(), title: body.match(/^#\s+(.+?)\s*$/m)?.[1] ?? file, body };
      })
  : [];
const realDocumentation = documentationPages(guideFiles);
check(guideFiles.length >= 20, "the real guide files are available to the test");
check(realDocumentation.length === guideFiles.length - 1, "every guide page except the shell guide is passed to the assistant");
check(
  guideFiles
    .filter((page) => page.id !== "reference-desktop-and-phone")
    .every((page) => realDocumentation.some((doc) => doc.title === page.title && doc.body === page.body)),
  "the complete real guide keeps every page's title and body",
);

const plain = plainGuide(guide);
check(!plain.includes("**") && !plain.includes("](") && !plain.includes("<kbd>"), "plainGuide strips emphasis, links and tags");

if (failed) throw new Error(`${failed} app knowledge check(s) failed`);
