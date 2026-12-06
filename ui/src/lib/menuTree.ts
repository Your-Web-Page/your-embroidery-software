// Walking a menu tree into full paths. The desktop menu bar, the phone command
// sheet and the assistant all read the same nine menus, so the path logic has
// one owner here.

export interface MenuTreeNode {
  label: string;
  sub?: (MenuTreeNode | "-")[];
}

export interface FlatMenu<T> {
  path: string[];
  item: T;
}

/** Every leaf with the path that leads to it; separators are skipped. */
export function flattenMenuTree<T extends { label: string; sub?: (T | "-")[] }>(
  menus: Record<string, (T | "-")[]>,
  include: (item: T) => boolean = () => true,
): FlatMenu<T>[] {
  const out: FlatMenu<T>[] = [];
  const walk = (items: (T | "-")[], path: string[]) => {
    for (const item of items) {
      if (item === "-") continue;
      if (item.sub) {
        walk(item.sub, [...path, item.label]);
        continue;
      }
      if (include(item)) out.push({ path, item });
    }
  };
  for (const [menu, items] of Object.entries(menus)) walk(items, [menu]);
  return out;
}
