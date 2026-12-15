// Needle board helpers: which needle sews a colour, what a colour change does
// to the board and the design's threads, clone targets, and machine copies
// (npm run test:match needleBoard).

import type { DesignObject, Thread } from "../types";
import { needleRecolour, recolouredThreads, threadTargets } from "./needleBoard";
import { needleForColour, ownMachineCopy, type MachineSetup, type NeedleThread } from "./needleSetup";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  console.log((ok ? "ok   " : "FAIL ") + msg);
  if (!ok) failed++;
};

const red = { color: "#c8102e", name: "Red", brand: "", code: "" };
const green = { color: "#1f7a3d", name: "Green", brand: "", code: "" };
const board: NeedleThread[] = [red, green, { ...red, name: "Red again" }];

// which needle sews a colour
check(needleForColour(board, "#1f7a3d") === 1, "a colour finds its needle");
check(needleForColour(board, "#1F7A3D") === 1, "colour matching ignores letter case");
check(needleForColour(board, "#c8102e") === 0, "two needles with one colour pick the first");
check(needleForColour(board, "#000000") === -1, "a colour not on the board is off the board");
check(needleForColour(board, undefined) === -1 && needleForColour(board, null) === -1, "no colour is off the board");
check(needleForColour([], "#c8102e") === -1, "an empty board has no needle");

// what changing one needle's colour does to the board and the threads
const threads: Thread[] = [
  { id: "t1", name: "Madeira Red", color: "#c8102e", brand: "Madeira", code: "1234" },
  { id: "t2", name: "Green", color: "#1f7a3d", brand: "", code: "" },
];
const plain = [red, green];
const plan = needleRecolour(plain, 0, "#3366cc", threads);
check(!!plan && plan.recolor, "changing a needle colour recolours the old colour's threads");
check(plan?.spools[0].color === "#3366cc" && plan?.spools[1].color === "#1f7a3d", "only the chosen needle changes on the board");
check(plan?.oldColour === "#c8102e" && plan?.next.color === "#3366cc", "the plan names the old and new colours");
check(needleRecolour(plain, 1, "#1F7A3D", threads) === null, "the same colour in another letter case changes nothing");
check(needleRecolour(plain, 9, "#3366cc", threads) === null, "a missing needle changes nothing");
const kept = needleRecolour([red, { ...red, name: "Second red" }], 0, "#3366cc", threads);
check(!!kept && !kept.recolor && kept.spools[1].color === "#c8102e", "another needle with the old colour keeps the threads on it");

// brand and code clear when a chart thread moves to a far colour
const changed = recolouredThreads(threads, "#c8102e", { color: "#3366cc", name: "#3366CC", brand: "", code: "" });
check(changed[0].color === "#3366cc" && changed[0].name === "#3366CC", "the thread takes the new colour and name");
check(changed[0].brand === "" && changed[0].code === "", "an old chart brand and code are cleared for a far colour");
check(changed[1] === threads[1], "other threads stay as they are");
const custom = recolouredThreads([{ id: "t", name: "Custom", color: "#c8102e", brand: "", code: "" }], "#C8102E", green);
check(custom[0].color === "#1f7a3d" && custom[0].brand === "" && custom[0].code === "", "a custom thread keeps no brand and takes the new colour");

// clones follow their original, so the thread change goes to the original
const box = { id: "a" } as DesignObject;
const clone = { id: "b", clone: { of: "a" } } as DesignObject;
const chain = { id: "c", clone: { of: "b" } } as DesignObject;
const orphan = { id: "d", clone: { of: "gone" } } as DesignObject;
const objs = [box, clone, chain, orphan];
check(threadTargets(objs, ["b"]).join() === "a", "a clone's needle change goes to its original");
check(threadTargets(objs, ["c"]).join() === "a", "a clone of a clone reaches the original");
check(threadTargets(objs, ["b", "a"]).join() === "a", "selecting a clone and its original targets the original once");
check(threadTargets(objs, ["d"]).join() === "d", "a clone without its original keeps its own id");
check(threadTargets(objs, ["gone"]).length === 0, "an unknown id is left out");

// a listed machine becomes a copy of your own; a machine of yours stays
const generic: MachineSetup = { id: "doc", name: "Generic", base: "doc", needles: 1, threads: [], hoops: [] };
const copy = ownMachineCopy(generic, [red]);
check(copy.id.startsWith("my:") && copy.id !== generic.id, "a listed machine gets a new id of your own");
check(copy.name === "My machine" && copy.mine === true, "the copy is named My machine and is yours");
check(copy.threads.length === 1 && copy.threads[0].color === "#c8102e", "the copy carries the board's spools");
check(generic.threads.length === 0, "the listed machine itself is not changed");
const own: MachineSetup = { ...copy, threads: [red] };
check(ownMachineCopy(own, [green]) === own, "a machine of your own is kept, not copied");

if (failed) {
  console.error(`${failed} check${failed === 1 ? "" : "s"} failed`);
  process.exit(1);
}
