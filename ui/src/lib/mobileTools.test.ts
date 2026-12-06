// The phone rail keeps every tool reachable, once, and the less-used ones
// together behind More tools (npm run test:match mobileTools).

import { activeOf, MORE_TOOLS, RAIL, RAIL_GROUPS, TOOL_INFO } from "../components/mobile/tools";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};

const railGroups = RAIL.filter((id): id is string => id !== "-");
check(railGroups.length === Object.keys(RAIL_GROUPS).length, "the rail lists every drawing group and leaves More tools to the foot");
check(railGroups.every((id) => RAIL_GROUPS[id]), "every rail button names a group");
check(!railGroups.includes("more"), "More tools is pinned in the rail foot");

const placed = new Map<string, string>();
for (const group of [...Object.values(RAIL_GROUPS), MORE_TOOLS]) {
  for (const tool of group.tools) {
    check(!placed.has(tool), `${TOOL_INFO[tool].label} is in one group only`);
    placed.set(tool, group.id);
  }
}
const allTools = Object.keys(TOOL_INFO);
check(placed.size === allTools.length, "every tool is in a group");
check(allTools.every((tool) => placed.has(tool)), "no tool is missing from the rail");

check(
  MORE_TOOLS.tools.join(",") === "ruler,guides,split,builder,cut",
  "More tools holds Measure, Direction, Split, Builder and Cut",
);
check(
  MORE_TOOLS.tools.every((tool) => !railGroups.some((id) => RAIL_GROUPS[id].tools.includes(tool))),
  "a More tools item has no second button on the rail",
);

check(activeOf(RAIL_GROUPS.draw, "curve") === "curve", "a family button remembers the tool in hand");
check(activeOf(RAIL_GROUPS.draw, "select") === "pen", "a family button falls back to its first tool");
check(activeOf(MORE_TOOLS, "cut") === "cut", "More tools remembers its active tool");

if (failed) process.exit(1);
console.log("mobileTools: every tool once, the less-used ones in More tools");
