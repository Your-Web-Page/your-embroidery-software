// The guide that ships with the app (Help ▸ Docs): every wiki page in
// docs/wiki, inlined as text by Vite, so it reads offline and in the desktop
// app. A new page is picked up without touching this file; its title is its
// first heading. Pictures are bundled as assets, fetched when a page shows them.

export interface DocPage {
  /** The page's file name, lower case without `.md` ("getting-started"). */
  id: string;
  title: string;
  body: string;
}

/** The wiki pages, by file name without `.md`. */
const RAW = import.meta.glob("../../../docs/wiki/*.md", { eager: true, query: "?raw", import: "default" }) as Record<string, string>;

/** Reading order for the pages the guide has; a new page follows them, by name. */
const ORDER = [
  "Home",
  "Getting-Started",
  "Tour-of-the-Editor",
  "Feature-Index",
  "Mobile-Editor",
  "Drawing-and-Stitch-Types",
  "Lettering",
  "Create",
  "Threads-and-Colours",
  "Production-Tools",
  "Export-and-Print",
  "DST-Workshop",
  "Auto-Digitize",
  "Reference-Desktop-and-Phone",
  "Reference-Menus",
  "Reference-Panels",
  "Reference-Stitch-Settings",
  "Reference-Machines-and-Hoops",
  "Reference-Preferences",
  "Options-Gallery",
  "Reference-Files-and-Data",
  "Yes-Cloud",
  "Keyboard-Shortcuts",
  "FAQ",
  "Command-Line",
  "Building-from-Source",
];

// `_Sidebar.md` and `_Footer.md` are the wiki's own furniture, not pages
const PAGES = new Map(
  Object.entries(RAW)
    .filter(([path]) => !path.split("/").pop()!.startsWith("_"))
    .map(([path, body]) => [path.replace(/^.*\//, "").replace(/\.md$/, ""), body] as const),
);

const files = [...ORDER.filter((f) => PAGES.has(f)), ...[...PAGES.keys()].filter((f) => !ORDER.includes(f)).sort()];

/** In reading order; Home links to all of them. */
export const DOC_PAGES: DocPage[] = files.map((file) => {
  const id = file.toLowerCase();
  const body = PAGES.get(file)!;
  const heading = body.match(/^#\s+(.+?)\s*$/m)?.[1] ?? file.replace(/-/g, " ");
  return { id, title: id === "home" ? "The guide" : heading, body };
});

export const pageById = (id: string): DocPage | undefined => DOC_PAGES.find((p) => p.id === id);

/** Every picture in docs/wiki/images, by file name, as a bundled URL. */
const IMAGES = import.meta.glob("../../../docs/wiki/images/*", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

/** The URL of a guide picture (`images/editor.webp`), or "" when the guide has no such file. */
export function docImage(src: string): string {
  const file = src.replace(/^\.?\//, "").replace(/^images\//, "");
  const hit = Object.entries(IMAGES).find(([path]) => path.endsWith(`/${file}`));
  return hit ? hit[1] : "";
}
