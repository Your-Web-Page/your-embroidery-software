// Walking a menu tree into full paths. The desktop menu bar, the phone command
// sheet and the assistant all read the same nine menus, so the path logic has
// one owner here.

export interface FlatMenu<T> {
  path: string[];
  item: T;
}

/**
 * The items at a menu path (`["View", "Show"]`): the root menu's items, then
 * the chosen submenu's, however deep it goes. Null when the path has no menu.
 */
export function menuAt<T extends { label: string; sub?: (T | "-")[] }>(menus: Record<string, (T | "-")[]>, path: readonly string[]): (T | "-")[] | null {
  if (!path.length) return null;
  let items: (T | "-")[] | null = menus[path[0]] ?? null;
  for (let i = 1; i < path.length && items; i++) {
    const next: T | "-" | undefined = items.find((item) => item !== "-" && item.label === path[i] && !!item.sub);
    items = next && next !== "-" ? next.sub! : null;
  }
  return items;
}

/** Every leaf with the path that leads to it; separators are skipped. */
export function flattenMenuTree<T extends { label: string; sub?: (T | "-")[] }>(menus: Record<string, (T | "-")[]>): FlatMenu<T>[] {
  const out: FlatMenu<T>[] = [];
  const walk = (items: (T | "-")[], path: string[]) => {
    for (const item of items) {
      if (item === "-") continue;
      if (item.sub) {
        walk(item.sub, [...path, item.label]);
        continue;
      }
      out.push({ path, item });
    }
  };
  for (const [menu, items] of Object.entries(menus)) walk(items, [menu]);
  return out;
}
