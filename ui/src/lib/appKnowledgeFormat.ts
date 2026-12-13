// What the assistant knows about the app itself: every page of the in-app
// guide (Help ▸ Docs) and every command in the menus, with its exact label,
// hint, shortcut and current availability. Pure formatting, so the test can
// run it in Node.

import { flattenMenuTree, type FlatMenu } from "./menuTree";

export type Shell = "desktop" | "phone";

/** The guide page that maps the desktop and phone shells. */
export const GUIDE_PAGE_ID = "reference-desktop-and-phone";

export interface DocumentationPage {
  title: string;
  body: string;
}

/** Every guide page except the shell guide, in reading order, for the prompt. */
export function documentationPages(pages: readonly (DocumentationPage & { id: string })[], guideId = GUIDE_PAGE_ID): DocumentationPage[] {
  return pages.filter((page) => page.id !== guideId).map(({ title, body }) => ({ title, body }));
}

/** The parts of a menu item the knowledge needs (the icons and actions are left out). */
export interface KnowledgeItem {
  label: string;
  hint?: string;
  kbd?: string;
  disabled?: boolean;
  disabledHint?: string;
  checked?: boolean;
  sub?: KnowledgeMenu[];
  /** Present on a command; an informational menu line has none. */
  run?: unknown;
}

export type KnowledgeMenu = KnowledgeItem | "-";

export type FlatCommand = FlatMenu<KnowledgeItem>;

/** Every runnable command, with the path that leads to it. */
export function flattenKnowledge(menus: Record<string, KnowledgeMenu[]>): FlatCommand[] {
  return flattenMenuTree(menus).filter((entry) => entry.item.run !== undefined);
}

/** The guide's Markdown as readable plain text: no images, link targets or tags. */
export function plainGuide(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<\/?kbd>/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * The full command catalog, grouped by menu. Each line carries the whole menu
 * path (the same path on both shells), the exact label, what it does, its
 * shortcut and, when it cannot run right now, the reason the app gives.
 */
export function commandCatalog(menus: Record<string, KnowledgeMenu[]>): string {
  const flat = flattenKnowledge(menus);
  const groups = new Map<string, string[]>();
  for (const { path, item } of flat) {
    const [menu, ...rest] = path;
    const name = menu ?? "Other";
    const where = [...rest, item.label].join(" ▸ ");
    const details = [
      item.hint,
      item.kbd ? `shortcut ${item.kbd}` : "",
      item.checked ? "on now" : "",
      item.disabled ? `unavailable in this state${item.disabledHint ? `: ${item.disabledHint}` : ""}` : "",
    ].filter(Boolean);
    const line = `- ${name} ▸ ${where}${details.length ? ` — ${details.join(" · ")}` : ""}`;
    const group = groups.get(name) ?? [];
    group.push(line);
    groups.set(name, group);
  }
  return [...groups].map(([menu, lines]) => [`### ${menu}`, ...lines].join("\n")).join("\n\n");
}

/**
 * The prompt section for one shell. `menus` is the live menu model, so labels,
 * hints, shortcuts and disabled reasons are the app's own words; `guide` is
 * the "Desktop and phone reference" page; `documentation` is every other page
 * of the guide, in reading order, so the assistant has the complete manual.
 */
export function buildAppKnowledge(
  platform: Shell,
  menus: Record<string, KnowledgeMenu[]>,
  guide: string,
  documentation: DocumentationPage[] = [],
  breakpoint = 860,
): string {
  const commands = flattenKnowledge(menus).length;
  const phone = platform === "phone";
  return [
    `APP KNOWLEDGE — the current app, its two shells, every command and the complete in-app guide.`,
    `CURRENT ENVIRONMENT: ${phone ? "phone / small tablet (mobile touch shell)" : "desktop (wide window)"}.`,
    `The app is called "Your Embroidery Software". The same design, commands and settings run in both shells: a desktop workspace above ${breakpoint} px and a touch shell at ${breakpoint} px or narrower.`,
    `HOW TO READ A LOCATION: the path after each command is shared. On the desktop it is Menu bar ▸ path ▸ label. On a phone it is ☰ Menu ▸ path ▸ label, and the same label can be typed into "Search every command". Direct controls (the Tools button and the canvas menu beside the zoom pill, task bar, view switches, player and layer-row buttons) are described in the guide below and often get there faster.`,
    `ANSWERING THE USER:
- When asked where something is, give the current environment's route first, with the exact label. If the other shell differs, add one short sentence with its route. If the user names a shell, answer for that shell instead.
- Use the guide's direct controls before a menu path when they are the natural route on the current shell.
- Keep the app's exact wording: do not rename menus, labels, tabs, panels or buttons.
- You cannot see the user's screen. If an answer depends on what is open or selected, say what you know and ask which panel, tool or selection they have.
- The complete documentation below covers every feature, panel, stitch method, preference, machine, file, workflow and troubleshooting step. Search it by page titles and headings before answering; prefer its wording over general knowledge.
- The live menu catalog is the authority on a command's current label, shortcut, checked state and availability; use the documentation for what it does and how the workflow fits together. If they disagree, follow the catalog and do not present the stale detail as current.
- If a function is not in the documentation or the catalog, do not invent it: say you cannot find it in this version and point to the phone's Docs book (or ☰ Menu / Help ▸ Docs; desktop: Help ▸ Docs) or the command search.
- The design context below is the user's current design; use it for design advice, but do not claim to see the canvas.`,
    `APP GUIDE — the in-app page "Desktop and phone reference":\n${plainGuide(guide)}`,
    documentation.length
      ? [
          `COMPLETE DOCUMENTATION — every other page of the in-app guide, in reading order. This is the full site-wide manual, not a summary. It uses the desktop tab and menu names unless a page says otherwise: on a phone, Properties ▸ Selection is Properties ▸ Object and a menu route starts at ☰ Menu; the guide above has the phone controls.`,
          ...documentation.map((page) => `### ${page.title}\n${plainGuide(page.body)}`),
        ].join("\n\n")
      : "",
    `COMPLETE MENU CATALOG — ${commands} commands built from the live menus. The labels, hints, shortcuts and disabled reasons are the app's own words.`,
    commandCatalog(menus),
    `END OF APP KNOWLEDGE.`,
  ]
    .filter((section) => section !== "")
    .join("\n\n");
}
