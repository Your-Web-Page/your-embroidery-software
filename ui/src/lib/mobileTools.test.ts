// The phone's Tools drawer keeps every tool reachable, once, and the
// less-used ones together under More tools (npm run test:match mobileTools).

import { MORE_TOOLS, TOOL_GROUPS, TOOL_INFO } from "../components/mobile/tools";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};

const ids = TOOL_GROUPS.map((group) => group.id);
check(new Set(ids).size === ids.length, "every kind of work has its own row");
check(
  TOOL_GROUPS.every((group) => group.tools.length > 0),
  "no row opens an empty list",
);
check(TOOL_GROUPS[TOOL_GROUPS.length - 1] === MORE_TOOLS, "More tools closes the drawer");

const placed = new Map<string, string>();
for (const group of TOOL_GROUPS) {
  check(!!group.label && !!group.hint, `${group.id} names itself and says what it holds`);
  for (const tool of group.tools) {
    check(!placed.has(tool), `${TOOL_INFO[tool].label} is in one group only`);
    placed.set(tool, group.id);
  }
}
const allTools = Object.keys(TOOL_INFO);
check(placed.size === allTools.length, "every tool is in a group");
check(
  allTools.every((tool) => placed.has(tool)),
  "no tool is missing from the drawer",
);

check(MORE_TOOLS.tools.join(",") === "ruler,guides,split,builder,cut", "More tools holds Measure, Direction, Split, Builder and Cut");

// A row with more than one tool opens its own list; the rest pick straight away.
const lists = TOOL_GROUPS.filter((group) => group.tools.length > 1).map((group) => group.id);
check(lists.join(",") === "draw,shape,more", "only Draw, Shapes and More tools open a list");

if (failed) process.exit(1);
console.log("mobileTools: every tool once, the less-used ones in More tools");
