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

// The guide and reference pages the AI asks for by id must be real pages.
const knowledge = readFileSync("ui/src/lib/appKnowledgeFormat.ts", "utf8");
const guideId = /GUIDE_PAGE_ID = "([^"]+)"/.exec(knowledge)?.[1];
const referenceBlock = /REFERENCE_PAGE_IDS = \[([\s\S]*?)\]/.exec(knowledge)?.[1] ?? "";
const aiIds = [guideId, ...[...referenceBlock.matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1])].filter(Boolean);
const pageIds = new Set(pages.map((file) => file.replace(/\.md$/i, "").toLowerCase()));
if (!guideId) {
  console.log("AI PAGE: the guide page id is missing");
  bad++;
}
if (!referenceBlock.trim()) {
  console.log("AI PAGE: the reference page ids are missing");
  bad++;
}
for (const id of aiIds) {
  if (!pageIds.has(id.toLowerCase())) {
    console.log(`AI PAGE ${id}: no such page`);
    bad++;
  }
}
for (const id of aiIds.slice(1)) {
  const file = pages.find((page) => page.replace(/\.md$/i, "").toLowerCase() === id.toLowerCase());
  if (file && !readFileSync(join(WIKI, file), "utf8").includes("Reference-Desktop-and-Phone.md")) {
    console.log(`AI PAGE ${id}: does not link to the desktop and phone reference`);
    bad++;
  }
}

// The phone tool table must use the tool label the rail button really shows
// (the corner of a family button opens the other tools under the family title).
const guidePage = readFileSync(join(WIKI, "Reference-Desktop-and-Phone.md"), "utf8");
const toolsSource = readFileSync("ui/src/components/mobile/tools.ts", "utf8");
const toolInfoBlock = /export const TOOL_INFO[^{]*\{([\s\S]*?)\n\};/.exec(toolsSource)?.[1] ?? "";
const groupsBlock = /export const RAIL_GROUPS[^{]*\{([\s\S]*?)\n\};/.exec(toolsSource)?.[1] ?? "";
const moreBlock = /export const MORE_TOOLS[^{]*\{([\s\S]*?)\};/.exec(toolsSource)?.[1] ?? "";
const toolLabels = new Map([...toolInfoBlock.matchAll(/^\s*(\w+): \{ label: "([^"]+)"/gm)].map((m) => [m[1], m[2]]));
const toolRail = new Map();
const groupTools = new Map();
for (const m of groupsBlock.matchAll(/^\s*(\w+): \{ id: "[^"]+", label: "([^"]+)", tools: \[([^\]]+)\]/gm)) {
  const tools = [...m[3].matchAll(/"([^"]+)"/g)].map((tool) => tool[1]);
  groupTools.set(m[2], tools);
  for (const tool of tools) toolRail.set(tool, m[2]);
}
const moreLabel = /label: "([^"]+)"/.exec(moreBlock)?.[1] ?? "";
const moreTools = [...(/tools: \[([^\]]+)\]/.exec(moreBlock)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((tool) => tool[1]);
if (moreLabel && moreTools.length) {
  groupTools.set(moreLabel, moreTools);
  for (const tool of moreTools) toolRail.set(tool, moreLabel);
}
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
if (!toolLabels.size || !toolRail.size) {
  console.log("PHONE TOOLS: the mobile tool labels are missing");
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
  const family = toolRail.get(key);
  const siblings = groupTools.get(family) ?? [];
  if (siblings.length > 1) {
    for (const name of [family, ...siblings.filter((tool) => tool !== key).map((tool) => toolLabels.get(tool) ?? tool)]) {
      if (!where.includes(name)) {
        console.log(`PHONE TOOLS ${desktop}: the family route does not name “${name}”`);
        bad++;
      }
    }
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
