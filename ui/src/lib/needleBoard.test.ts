// Needle board helpers: which needle a design thread is sewn on, what a needle
// colour change does to the board and threaded parts, clone targets, merging
// thread entries, and machine copies (npm run test:match needleBoard).

import type { DesignObject, Thread } from "../types";
import { mergeThreads } from "./copies";
import { assignedToNeedle, autoAssignNeedles, designColours, needleOfThread, needleRecolour, recolouredThreads, threadTargets, usedThreadIds } from "./needleBoard";
import { ownMachineCopy, spoolsOf, type MachineSetup } from "./needleSetup";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  console.log((ok ? "ok   " : "FAIL ") + msg);
  if (!ok) failed++;
};

const red = { color: "#c8102e", name: "Red", brand: "", code: "" };
const green = { color: "#1f7a3d", name: "Green", brand: "", code: "" };

// a thread knows the needle it is sewn on
check(needleOfThread({ needle: 0 }) === 0, "needle 0 is a real needle");
check(needleOfThread({ needle: 2 }) === 2, "a thread remembers its needle");
check(needleOfThread(undefined) === -1 && needleOfThread({}) === -1, "no needle link is off the board");
check(needleOfThread({ needle: -1 }) === -1 && needleOfThread({ needle: 1.5 }) === -1, "a bad needle link is off the board");

// what changing one needle's colour does to the board and the threads
const threads: Thread[] = [
  { id: "t1", name: "Madeira Red", color: "#c8102e", brand: "Madeira", code: "1234", needle: 0 },
  { id: "t2", name: "Green", color: "#1f7a3d", brand: "", code: "", needle: 1 },
];
const plain = [red, green];
const plan = needleRecolour(plain, 0, "#3366cc", threads);
check(!!plan && plan.spools[0].color === "#3366cc" && plan.spools[1].color === "#1f7a3d", "only the chosen needle changes on the board");
check(plan?.next.color === "#3366cc" && plan?.next.name === "#3366CC", "the plan names the new colour and spool");
check(needleRecolour(plain, 1, "#1F7A3D", threads) === null, "the same colour in another letter case changes nothing");
check(needleRecolour(plain, 9, "#3366cc", threads) === null, "a missing needle changes nothing");
const shared = needleRecolour([red, { ...red, name: "Second red" }], 0, "#3366cc", threads);
check(!!shared && shared.spools[1].color === "#c8102e" && shared.spools[1].name === "Second red", "another needle with the old colour keeps its spool");

// brand and code clear when a chart thread moves to a far colour
const changed = recolouredThreads(threads, 0, { color: "#3366cc", name: "#3366CC", brand: "", code: "" });
check(
  changed[0].color === "#3366cc" && changed[0].name === "#3366CC" && changed[0].needle === 0,
  "the thread takes the new colour and name and keeps its needle",
);
check(changed[0].brand === "" && changed[0].code === "", "an old chart brand and code are cleared for a far colour");
check(changed[1] === threads[1], "other threads stay as they are");
const sharedThreads: Thread[] = [
  { ...threads[0] },
  { id: "t3", name: "Second red", color: "#c8102e", brand: "", code: "", needle: 1 },
  { id: "t4", name: "Loose red", color: "#c8102e", brand: "", code: "" },
];
const moved = recolouredThreads(sharedThreads, 0, green);
check(
  moved[0].color === "#1f7a3d" && moved[1] === sharedThreads[1] && moved[2] === sharedThreads[2],
  "another needle and a loose thread of the old colour stay red",
);
const noLinked = sharedThreads.slice(1);
check(recolouredThreads(noLinked, 0, green) === noLinked, "a needle with no linked thread changes no design thread");
const custom = recolouredThreads([{ id: "t", name: "Custom", color: "#c8102e", brand: "", code: "", needle: 0 }], 0, green);
check(custom[0].color === "#1f7a3d" && custom[0].brand === "" && custom[0].code === "", "a custom thread keeps no brand and takes the new colour");

// putting a design colour on a needle takes the colour loaded in that needle
const movedToNeedle = assignedToNeedle(threads, ["t1"], 1, green);
check(movedToNeedle[0].needle === 1 && movedToNeedle[0].color === "#1f7a3d" && movedToNeedle[0].name === "Green", "a thread moved to a needle takes its colour and name");
check(movedToNeedle[1] === threads[1], "another thread on the target needle keeps its colour");
const onNeedle = [{ ...threads[0], needle: 1, color: "#1f7a3d" }];
check(assignedToNeedle(onNeedle, ["t1"], 1, green) === onNeedle, "a thread already on the needle in that colour does not change");
const stayed = assignedToNeedle(threads, ["t1"], 0, red);
check(stayed === threads, "a thread on its own needle in the same colour does not change");

// a board with no saved spools fills from the design's needle-linked threads
const setup3: MachineSetup = { id: "doc", name: "Generic", base: "doc", needles: 3, threads: [], hoops: [] };
const linked = [{ color: "#1e5aa8", name: "Blue", brand: "", code: "", needle: 1 }];
const filled = spoolsOf(setup3, linked);
check(filled[1].color === "#1e5aa8", "a needle-linked thread fills the board at its own needle");
check(filled[0].color !== "#1e5aa8" && filled[2].color !== "#1e5aa8", "a linked thread does not fill another needle by position");

// threads linked to different needles stay apart when designs are merged
const linkedRed: Thread = { id: "r1", name: "Red", color: "#c8102e", brand: "", code: "", needle: 0 };
const looseRed: Thread = { id: "r2", name: "Red", color: "#c8102e", brand: "", code: "" };
const mergedLoose = mergeThreads([looseRed], [linkedRed]);
check(mergedLoose.add.length === 1, "a needle-linked thread stays separate from an unlinked thread of its colour");
check(mergedLoose.add[0].needle === undefined, "a thread from another design starts unlinked when its needle is not here");
const mergedFresh = mergeThreads([], [linkedRed]);
check(mergedFresh.add.length === 1 && mergedFresh.add[0].needle === undefined, "a copied needle link is dropped when no matching needle thread exists");
const sameNeedle = mergeThreads([linkedRed], [{ ...linkedRed, id: "r3" }]);
check(sameNeedle.add.length === 0 && sameNeedle.map.get("r3") === "r1", "threads on the same needle reuse one entry");
const secondNeedle = mergeThreads([linkedRed], [{ ...linkedRed, id: "r4", needle: 1 }]);
check(secondNeedle.add.length === 1 && secondNeedle.map.get("r4") === "r4", "two needles of one colour keep their own threads");
check(secondNeedle.add[0].needle === undefined, "the second-needle thread from another design starts unlinked");

// colours are put on needles automatically: matching colours first, then free needles
const blue = { color: "#1e5aa8", name: "Blue", brand: "", code: "" };
const gold = { color: "#f2a900", name: "Gold", brand: "", code: "" };
const tRed: Thread = { id: "r", ...red };
const tBlue: Thread = { id: "b", ...blue };
const tGreen: Thread = { id: "g", ...green };
const tGold: Thread = { id: "y", ...gold };
const autoA = autoAssignNeedles([tRed, tBlue, tGreen], ["r", "b", "g"], [green, red, blue], { keep: false });
check(
  autoA.find((t) => t.id === "r")?.needle === 1 && autoA.find((t) => t.id === "b")?.needle === 2 && autoA.find((t) => t.id === "g")?.needle === 0,
  "each colour takes the needle loaded with it",
);
const autoB = autoAssignNeedles([tRed, tGold, tBlue], ["r", "y", "b"], [red, blue, green], { keep: false });
check(autoB.every((t) => needleOfThread(t) >= 0) && autoB.find((t) => t.id === "y")?.needle === 2, "a new colour takes a free needle");
const kept = autoAssignNeedles(
  [
    { ...tRed, needle: 2 },
    { ...tBlue, needle: 0 },
  ],
  ["r", "b"],
  [red, blue, green],
  { keep: true },
);
check(kept[0].needle === 2 && kept[1].needle === 0, "valid needle links stay when the machine is unchanged");
const keptShared = autoAssignNeedles(
  [
    { ...tRed, needle: 0 },
    { ...tBlue, needle: 0 },
    { ...tGold, needle: 1 },
  ],
  ["r", "b", "y"],
  [red, blue, green],
  { keep: true },
);
check(
  keptShared[0].needle === 0 && keptShared[1].needle === 0 && keptShared[2].needle === 1,
  "colours that share a needle keep sharing it when the machine is unchanged",
);
const keptSharedAndNew = autoAssignNeedles([{ ...tRed, needle: 0 }, { ...tBlue, needle: 0 }, { ...tGold }], ["r", "b", "y"], [red, blue, green], {
  keep: true,
});
check(
  keptSharedAndNew[0].needle === 0 && keptSharedAndNew[1].needle === 0 && keptSharedAndNew[2].needle === 1,
  "a new colour takes the free needle and leaves a shared pair together",
);
const rePicked = autoAssignNeedles(
  [
    { ...tRed, needle: 2 },
    { ...tBlue, needle: 0 },
  ],
  ["r", "b"],
  [red, blue, green],
  { keep: false },
);
check(rePicked[0].needle === 0 && rePicked[1].needle === 1, "a new machine puts colours on its own needles");
const many = autoAssignNeedles([tRed, tBlue, tGreen, tGold], ["r", "b", "g", "y"], [red, blue], { keep: false });
check(
  many.every((t) => t.needle === 0 || t.needle === 1),
  "more colours than needles all stay on the machine, sharing needles",
);
const sameList = autoAssignNeedles(autoB, ["r", "y", "b"], [red, blue, green], { keep: true });
check(sameList === autoB, "a design already on needles keeps the same thread list");
const badMarker: Thread = { id: "bad", ...red, needle: 9 };
const looseUnused: Thread = { id: "loose", ...gold };
const cleaned = autoAssignNeedles([tRed, badMarker, looseUnused], ["r"], [red, green], { keep: true });
check(cleaned[1].needle === undefined && cleaned[2] === looseUnused, "an unused thread with a missing needle is cleaned up");
const stale = autoAssignNeedles(
  [
    { ...tRed, needle: 1 },
    { ...tBlue, needle: 2 },
  ],
  ["r", "b"],
  [red, blue],
  { keep: true },
);
check(
  stale.every((t) => needleOfThread(t) >= 0 && needleOfThread(t) < 2) && stale[0].needle === 1 && stale[1].needle === 0,
  "a stale needle link is put back on a needle of the machine",
);

// a design lists its colours in part order with their part counts
const part = (id: string, thread: string): DesignObject => ({
  id,
  name: id,
  thread,
  visible: true,
  locked: false,
  paths: [],
  stitch: { type: "running" } as DesignObject["stitch"],
  trimAfter: false,
  stopAfter: false,
});
const design = { objects: [part("a", "r"), part("b", "b"), part("c", "r")], threads: [tBlue, tRed, tGold] };
check(usedThreadIds(design).join() === "r,b", "used colours follow the order of their first part");
const listed = designColours(design);
check(
  listed.length === 2 && listed[0].thread.id === "r" && listed[0].parts === 2 && listed[1].parts === 1,
  "colours list each colour once with its part count",
);
// a layered satin's inner thread is a colour the design sews; recipe-only refs are not
const layeredPart: DesignObject = {
  ...part("lad", "r"),
  stitch: { type: "satin", layered: { baseThread: "b" } } as DesignObject["stitch"],
  text: { group: "g", thread: "y", borderThread: "y", palette: ["g"] } as DesignObject["text"],
};
const layeredDoc = { objects: [layeredPart], threads: [tRed, tBlue, tGreen, tGold] };
check(usedThreadIds(layeredDoc).join() === "r,b", "layered satin inner thread is used; unused recipe colours are not");
const layeredColours = designColours(layeredDoc);
check(
  layeredColours.length === 2 && layeredColours[0].thread.id === "r" && layeredColours[1].thread.id === "b" && layeredColours[1].parts === 1,
  "colours list includes a layered satin's inner thread",
);

// the board shows the colour a needle actually sews
const ownSetup: MachineSetup = { id: "doc", name: "Mine", base: "doc", needles: 2, threads: [red, blue], hoops: [] };
const linkedGreen: Thread = { id: "lg", ...green, needle: 0 };
const shown = spoolsOf(ownSetup, [linkedGreen]);
check(shown[0].color === "#1f7a3d" && shown[1].color === "#1e5aa8", "the board shows a design colour assigned to its needle");

// several colours on one needle: only the loaded colour changes with the needle
const sharedNeedle: Thread[] = [
  { ...tRed, needle: 0 },
  { ...tBlue, needle: 0 },
  { ...tGreen, needle: 1 },
];
const loaded = recolouredThreads(sharedNeedle, 0, gold, red.color);
check(
  loaded[0].color === "#f2a900" && loaded[1].color === "#1e5aa8" && loaded[2] === sharedNeedle[2],
  "a needle colour change keeps another colour sharing that needle",
);
const one = recolouredThreads([{ ...tRed, needle: 0 }], 0, gold, blue.color);
check(one[0].color === "#f2a900", "a single colour on a needle follows its needle colour");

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
