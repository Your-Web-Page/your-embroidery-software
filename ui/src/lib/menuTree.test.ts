// A menu path opens the level it names, however deep (the phone command
// sheet), and the palette sees the same path (npm run test:match menuTree).

import { flattenMenuTree, menuAt } from "./menuTree";

interface Item {
  label: string;
  run?: () => void;
  sub?: (Item | "-")[];
}

const grid: Item[] = [
  { label: "Automatic", run: () => {} },
  { label: "5 mm", run: () => {} },
];

const menus: Record<string, (Item | "-")[]> = {
  View: [
    { label: "Vector view", run: () => {} },
    "-",
    {
      label: "Show",
      sub: [
        { label: "Grid", run: () => {} },
        { label: "Grid spacing", sub: grid },
        "-",
        { label: "Density map", run: () => {} },
      ],
    },
    { label: "Theme", sub: [{ label: "Dark", run: () => {} }] },
  ],
};

const root = menuAt(menus, ["View"]);
const show = menuAt(menus, ["View", "Show"]);
const spacing = menuAt(menus, ["View", "Show", "Grid spacing"]);

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};

check(!!root && root.length === 4, "the root menu keeps its separators and submenus");
check(!!show && show.length === 4 && show[0] !== "-" && show[0].label === "Grid", "a submenu opens its own items in order");
check(!!spacing && spacing.length === 2 && spacing[1] !== "-" && spacing[1].label === "5 mm", "a submenu inside a submenu opens the deepest items");
check(menuAt(menus, ["View", "Show", "Missing"]) === null, "a path that names no menu has nothing to show");
check(menuAt(menus, ["Missing"]) === null, "an unknown root menu has nothing to show");
check(menuAt(menus, []) === null, "no path is not a menu");

const leaves = flattenMenuTree(menus);
const deep = leaves.find(({ item }) => item.label === "5 mm");
check(!!deep && deep.path.join(" › ") === "View › Show › Grid spacing", "the palette keeps the full path to a nested command");
check(leaves.filter(({ item }) => item.label === "Grid").length === 1, "a nested command appears once in the palette");

if (failed) process.exit(1);
console.log("menuTree: nested menus and paths");
