// Documentation check (part of `npm test`): every relative link and image in
// the guide and its indexes resolves, every heading anchor exists, every page
// is in the docs index and the in-app reading order, and Home or the sidebar
// links it.
//
//   node scripts/check-docs.mjs

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const WIKI = "docs/wiki";
const pages = readdirSync(WIKI)
  .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
  .sort();
const files = [...pages.map((f) => join(WIKI, f)), join(WIKI, "_Sidebar.md"), join(WIKI, "_Footer.md"), "docs/README.md", "README.md"];

const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

/** The heading anchors a Markdown file defines, as GitHub makes them. */
function anchors(file) {
  const text = readFileSync(file, "utf8");
  const seen = new Map();
  const out = new Set();
  for (const m of text.matchAll(/^#{1,6}\s+(.+?)\s*$/gm)) {
    const base = slug(m[1]);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.add(n ? `${base}-${n}` : base);
  }
  return out;
}

let bad = 0;
let links = 0;
for (const file of files) {
  if (!existsSync(file)) {
    console.log(`MISSING index file: ${file}`);
    bad++;
    continue;
  }
  const text = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
  for (const m of text.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const href = m[1];
    if (/^(https?:|mailto:)/.test(href) || href === "#") continue;
    links++;
    const [path, hash] = href.split("#");
    const target = path ? resolve(dirname(file), path) : file;
    if (!existsSync(target)) {
      console.log(`MISSING ${file}: ${href}`);
      bad++;
      continue;
    }
    if (hash && target.endsWith(".md")) {
      const got = anchors(target);
      // a same-page anchor to a heading with an emoji or punctuation still has to exist
      if (!got.has(hash)) {
        console.log(`ANCHOR ${file}: ${href}`);
        bad++;
      }
    }
  }
}

// The pages the in-app guide lists, and the ones it would otherwise sort at the end.
const orderBlock = readFileSync("ui/src/docs/pages.ts", "utf8").match(/const ORDER = \[([\s\S]*?)\];/)?.[1] ?? "";
const order = [...orderBlock.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
for (const name of order) {
  if (!existsSync(join(WIKI, `${name}.md`))) {
    console.log(`ORDER ${name}: no such page`);
    bad++;
  }
}

// The assistant receives the whole in-app guide, not a hand-picked subset.
const knowledge = readFileSync("ui/src/lib/appKnowledgeFormat.ts", "utf8");
const appKnowledge = readFileSync("ui/src/lib/appKnowledge.ts", "utf8");
const guideId = /GUIDE_PAGE_ID = "([^"]+)"/.exec(knowledge)?.[1];
if (!guideId) {
  console.log("AI DOCS: the guide page id is missing");
  bad++;
} else if (!pages.some((file) => file.replace(/\.md$/i, "").toLowerCase() === guideId.toLowerCase())) {
  console.log(`AI DOCS ${guideId}: no such page`);
  bad++;
}
if (!appKnowledge.includes("DOC_PAGES")) {
  console.log("AI DOCS: the assistant does not read every in-app documentation page");
  bad++;
}
if (!appKnowledge.includes("documentationPages(DOC_PAGES)")) {
  console.log("AI DOCS: the assistant does not pass the complete DOC_PAGES list through documentationPages");
  bad++;
}
if (!knowledge.includes("COMPLETE DOCUMENTATION")) {
  console.log("AI DOCS: the complete documentation prompt section is missing");
  bad++;
}
if (/REFERENCE_PAGE_IDS/.test(appKnowledge) || /REFERENCE_PAGE_IDS/.test(knowledge)) {
  console.log("AI DOCS: a hand-picked reference list is still used instead of the full guide");
  bad++;
}

// The menu reference must follow the menu model: every top-level menu gets its
// own section, and every top-level command label appears in that reference. This
// is what catches a new menu (or a renamed command) that the guide never gained.
const menuSource = readFileSync("ui/src/components/menuModel.ts", "utf8");
const menuFunction = menuSource.indexOf("export function buildMenus");
const menuReturn = menuSource.indexOf("return {", menuFunction);
const menuEnd = menuSource.indexOf("\n  };", menuReturn);
const menuBlock = menuFunction >= 0 && menuReturn >= 0 && menuEnd >= 0 ? menuSource.slice(menuReturn, menuEnd) : "";
const menuParts = menuBlock.split(/^    (\w+): \[/gm);
const menuKeys = menuParts.filter((_, i) => i % 2 === 1);
const menuReference = readFileSync(join(WIKI, "Reference-Menus.md"), "utf8");
const desktopReference = readFileSync(join(WIKI, "Reference-Desktop-and-Phone.md"), "utf8");
const mobileReference = readFileSync(join(WIKI, "Mobile-Editor.md"), "utf8");
if (menuKeys.length < 2) {
  console.log("MENU DOCS: the menu model's top-level menus could not be read");
  bad++;
} else {
  for (let i = 1; i < menuParts.length; i += 2) {
    const key = menuParts[i];
    const body = menuParts[i + 1] ?? "";
    const sectionStart = menuReference.indexOf(`\n## ${key}\n`);
    const nextSection = sectionStart >= 0 ? menuReference.indexOf("\n## ", sectionStart + 1) : -1;
    const section = sectionStart >= 0 ? menuReference.slice(sectionStart, nextSection < 0 ? undefined : nextSection) : "";
    if (!section) {
      console.log(`MENU DOCS: ${key} has no section in Reference-Menus.md`);
      bad++;
    }
    const row = new RegExp(`^\\|\\s*\\*\\*${key}\\*\\*\\s*\\|`, "m");
    if (!row.test(desktopReference) || !row.test(mobileReference)) {
      console.log(`MENU DOCS: ${key} is missing from the desktop or phone menu table`);
      bad++;
    }
    const labels = [...new Set([...body.matchAll(/\blabel: "([^"]+)"/g)].map((m) => m[1]))];
    for (const label of labels) {
      if (!section.includes(label)) {
        console.log(`MENU DOCS ${key}: “${label}” is missing from its Reference-Menus.md section`);
        bad++;
      }
    }
  }
}

// A prose menu-bar list is easy to leave behind when a menu is added. Check
// every page for the old File, Edit, Object, Path sequence, with or without
// Markdown emphasis around the labels.
for (const file of files.filter((f) => f.endsWith(".md"))) {
  const plain = readFileSync(file, "utf8").replace(/[*_`]/g, "");
  if (/\bFile,\s*Edit,\s*Object,\s*(?!Create,\s*)Path\b/.test(plain)) {
    console.log(`MENU DOCS ${file}: the menu-bar list leaves out Create`);
    bad++;
  }
}

// The phone tool table must use the tool label the drawer really shows, and
// route every tool through the canvas menu (there is no phone tool rail).
const guidePage = readFileSync(join(WIKI, "Reference-Desktop-and-Phone.md"), "utf8");
const toolsSource = readFileSync("ui/src/components/mobile/tools.ts", "utf8");
const toolInfoBlock = /export const TOOL_INFO[^{]*\{([\s\S]*?)\n\};/.exec(toolsSource)?.[1] ?? "";
const groupsBlock = /export const TOOL_GROUPS[^=]*= \[([\s\S]*?)\n\];/.exec(toolsSource)?.[1] ?? "";
const moreBlock = /export const MORE_TOOLS[^{]*\{([\s\S]*?)\};/.exec(toolsSource)?.[1] ?? "";
const toolLabels = new Map([...toolInfoBlock.matchAll(/^\s*(\w+): \{ label: "([^"]+)"/gm)].map((m) => [m[1], m[2]]));
const groupByTool = new Map();
for (const m of groupsBlock.matchAll(
  /\{ id: "[^"]+", label: (?:TOOL_INFO\.(\w+)\.label|"([^"]+)"), hint: (?:"[^"]*"|TOOL_INFO\.\w+\.hint), tools: \[([^\]]+)\] \}/g,
)) {
  const tools = [...m[3].matchAll(/"([^"]+)"/g)].map((tool) => tool[1]);
  const group = m[2] ?? toolLabels.get(m[1]) ?? m[1];
  for (const tool of tools) groupByTool.set(tool, group);
}
const moreLabel = /label: "([^"]+)"/.exec(moreBlock)?.[1] ?? "";
const moreTools = [...(/tools: \[([^\]]+)\]/.exec(moreBlock)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((tool) => tool[1]);
for (const tool of moreTools) groupByTool.set(tool, moreLabel);
const desktopTool = {
  Select: "select",
  Pan: "pan",
  Ruler: "ruler",
  "Edit nodes": "node",
  Cutter: "cut",
  "Split into satins": "split",
  Pen: "pen",
  Curvature: "curve",
  Freehand: "freehand",
  "Satin column": "satin",
  Shape: "rect",
  Ellipse: "ellipse",
  Lettering: "text",
  Gradient: "gradient",
  "Stitch direction": "guides",
  "Shape builder": "builder",
};
const toolSection = /## Tools and their words([\s\S]*?)(?=\n## )/.exec(guidePage)?.[1] ?? "";
const toolRows = toolSection.split("\n").filter((line) => line.startsWith("|") && !/^\|\s*-/.test(line) && !line.includes("Desktop menu label"));
if (!toolLabels.size || groupByTool.size < toolLabels.size) {
  console.log("PHONE TOOLS: the mobile tool labels or drawer groups are missing");
  bad++;
}
const seenTools = new Set();
for (const row of toolRows) {
  const cells = row
    .split("|")
    .slice(1, -1)
    .map((cell) => cell.trim());
  const desktop = /\*\*([^*]+)\*\*/.exec(cells[0] ?? "")?.[1];
  const button = /\*\*([^*]+)\*\*/.exec(cells[1] ?? "")?.[1];
  const where = cells[2] ?? "";
  const key = desktop ? desktopTool[desktop] : undefined;
  if (!key) {
    console.log(`PHONE TOOLS: no tool key for the table row “${desktop ?? row}”`);
    bad++;
    continue;
  }
  seenTools.add(key);
  if (button !== toolLabels.get(key)) {
    console.log(`PHONE TOOLS ${desktop}: button says “${button ?? ""}”, the app says “${toolLabels.get(key) ?? ""}”`);
    bad++;
  }
  if (!where.includes("Canvas menu") || !where.includes("Tools")) {
    console.log(`PHONE TOOLS ${desktop}: the route does not start from Canvas menu ▸ Tools`);
    bad++;
  }
  const group = groupByTool.get(key);
  if (!group || !where.includes(group)) {
    console.log(`PHONE TOOLS ${desktop}: the route does not name the “${group ?? "missing"}” drawer group`);
    bad++;
  }
}
for (const key of toolLabels.keys()) {
  if (!seenTools.has(key)) {
    console.log(`PHONE TOOLS: the mobile tool “${key}” is not in the table`);
    bad++;
  }
}
for (const file of pages) {
  const name = file.replace(/\.md$/, "");
  if (!order.includes(name)) {
    console.log(`ORDER ${file}: not in ui/src/docs/pages.ts ORDER`);
    bad++;
  }
}

// Every page can be reached from the guide's front page or its sidebar.
const home = readFileSync(join(WIKI, "Home.md"), "utf8");
const side = readFileSync(join(WIKI, "_Sidebar.md"), "utf8");
const index = readFileSync("docs/README.md", "utf8");
for (const file of pages) {
  if (!index.includes(`(wiki/${file})`)) {
    console.log(`INDEX ${file}: not in docs/README.md`);
    bad++;
  }
  if (file === "Home.md") continue;
  const linked = home.includes(`(${file})`) || side.includes(`(${file})`);
  if (!linked) {
    console.log(`UNLINKED ${file}: not in Home.md or _Sidebar.md`);
    bad++;
  }
}

const words = pages.reduce((n, f) => n + readFileSync(join(WIKI, f), "utf8").split(/\s+/).length, 0);
console.log(`docs check: ${pages.length} pages, ${links} relative links, ${words.toLocaleString()} words, ${bad} problem${bad === 1 ? "" : "s"}`);
process.exit(bad ? 1 : 0);
