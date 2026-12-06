// Every command the menus offer, as a plain list for a phone: the command
// sheet searches it by name, and a menu's own sheet lists one menu's items.
// Menus are built for the current state, so opening a sheet shows what the
// desktop would show at that moment.
import { buildMenus, type MenuEntry, type MenuItem } from "../menuModel";

export const MENU_NAMES = ["File", "Edit", "Object", "Path", "Stitch", "Threads", "View", "Tools", "Help"];

export interface Found {
  /** File ▸ Auto-digitize picture… */
  path: string;
  item: MenuEntry;
}

/** Every runnable command, with the menu path that leads to it. */
export function everyCommand(search = ""): Found[] {
  const out: Found[] = [];
  const walk = (items: MenuItem[], path: string[]) => {
    for (const it of items) {
      if (it === "-") continue;
      if (it.sub) walk(it.sub, [...path, it.label]);
      else if (it.run) out.push({ path: path.join(" › "), item: it });
    }
  };
  for (const [name, items] of Object.entries(buildMenus())) walk(items, [name]);
  const q = search.trim().toLowerCase();
  if (!q) return out;
  const words = q.split(/\s+/);
  return out.filter(({ path, item }) => {
    const hay = `${path} ${item.label} ${item.hint ?? ""}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
