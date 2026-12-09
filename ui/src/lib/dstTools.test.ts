// Raw DST record operations (npm run test:match dstTools): editing, QC,
// merging, differential comparison, sidecar output and the checks that keep a
// hand-edited file readable by a machine.

import { FLAG, type DstPattern } from "../types";
import {
  addTieStitches,
  addBastingBox,
  alignRange,
  arrayRange,
  blocksOf,
  blockAtRecord,
  blockRanges,
  bounds,
  canDeleteRecord,
  clampSelection,
  cleanJumps,
  convertMoves,
  deleteBlock,
  defaultNeedles,
  densityGrid,
  diffPatterns,
  duplicateBlock,
  flagName,
  flagsForKind,
  insertTrim,
  insertRecord,
  insertTrimsForLongJumps,
  longJumps,
  mergeBlock,
  mergePatterns,
  mirrorPattern,
  moveBlock,
  normalizeEnd,
  preflight,
  rangeAfterDelete,
  rangeAfterInsert,
  recenterPattern,
  recordKind,
  recordWindow,
  replaceRecord,
  respaceRange,
  removeMicroStitches,
  removeRange,
  deleteRecord,
  duplicateRecord,
  returnToStart,
  reverseRange,
  rotatePattern,
  scalePattern,
  searchRecords,
  sidecarOf,
  snapRange,
  splitAt,
  statsOf,
  stitchHistogram,
  transformRange,
  withNeedles,
} from "./dstTools";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;
const pattern = (points: [number, number][], name = "test"): DstPattern => ({
  name,
  threads: [{ id: "t1", name: "Red", color: "#ff0000", brand: "Test", code: "1" }],
  stitches: [
    ...points.map(([x, y], i) => ({ x, y, flags: i === points.length - 1 ? 0 : 0 })),
    { x: points[points.length - 1]?.[0] ?? 0, y: points[points.length - 1]?.[1] ?? 0, flags: FLAG.END },
  ],
});
const x = (p: DstPattern) => p.stitches.map((s) => s.x);

const p = pattern([
  [0, 0],
  [10, 0],
  [10, 10],
]);
check(x(normalizeEnd(p)).length === 4, "a pattern keeps one end record");
check(bounds(p)?.w === 10 && bounds(p)?.h === 10, "bounds measure the penetration box");

const trimmed = insertTrim(p, 2);
check(trimmed.stitches[2].flags === FLAG.TRIM && trimmed.stitches.length === 5, "insert a trim at the needle position");

const one = replaceRecord(p, 1, { x: 12, y: 3, kind: "jump" });
check(one.stitches[1].x === 12 && one.stitches[1].y === 3 && recordKind(one.stitches[1]) === "jump", "edit one record's position and kind");
const insertedRecord = insertRecord(p, 1, { x: 4, y: 5, flags: flagsForKind("trim") });
check(insertedRecord.stitches.length === p.stitches.length + 1 && recordKind(insertedRecord.stitches[1]) === "trim", "insert one record before a record");
const deletedRecord = deleteRecord(p, 1);
check(deletedRecord.stitches.length === p.stitches.length - 1 && deletedRecord.stitches[1].x === 10, "delete one record and keep the end");
const copiedRecord = duplicateRecord(p, 1);
check(copiedRecord.stitches.length === p.stitches.length + 1 && copiedRecord.stitches[2].x === 10, "duplicate one record");
const editedEnd = replaceRecord(p, p.stitches.length - 1, { kind: "stitch" });
check(
  editedEnd.stitches.length === p.stitches.length + 1 && editedEnd.stitches[editedEnd.stitches.length - 1].flags === FLAG.END,
  "changing the end to a stitch keeps a valid end record",
);
const commandMove = replaceRecord(trimmed, 2, { x: 40, y: 40 });
check(commandMove.stitches[2].x === 10 && commandMove.stitches[2].y === 0, "command records cannot be moved independently of the needle");
check(canDeleteRecord(p, 1) && !canDeleteRecord(p, p.stitches.length - 1), "the end record cannot be deleted");
check(clampSelection(100, 4) === 3 && clampSelection(-2, 4) === 0, "selection stays inside the record list");
const distantWindow = recordWindow(12966, 1000);
check(distantWindow.from === 960 && distantWindow.from <= 1000 && distantWindow.to > 1000, "the record window follows a distant selection");
check(recordWindow(20, 100).from === 0 && recordWindow(20, 100).to === 20, "a short record list shows all records");

const cut = removeRange(p, 1, 2);
check(cut.stitches.length === 3 && x(cut)[1] === 10, "delete a record range and keep the end");

const [a, b] = splitAt(p, 2);
check(
  a.stitches.filter((s) => s.flags === FLAG.END).length === 1 && b.stitches.filter((s) => s.flags === FLAG.END).length === 1,
  "split gives both parts an end",
);
check(bounds(a)?.w === 10 && bounds(b)?.w === 0, "split keeps the second part's absolute position");

const q = pattern([
  [0, 0],
  [5, 0],
]);
const merged = mergePatterns(p, q, 20, 5);
check(
  merged.stitches.some((s) => s.flags === FLAG.TRIM),
  "merge cuts between the parts",
);
check(
  merged.stitches.some((s) => near(s.x, 25) && near(s.y, 5)),
  "merge applies the offset",
);

const rotated = rotatePattern(
  pattern([
    [0, 0],
    [10, 0],
  ]),
  90,
);
check(near(rotated.stitches[0].x, 5) && near(rotated.stitches[0].y, -5), "rotate around the centre");
const mirrored = mirrorPattern(
  pattern([
    [0, 0],
    [10, 4],
  ]),
  "horizontal",
);
check(near(mirrored.stitches[0].x, 10), "mirror horizontally");
const centred = recenterPattern(
  pattern([
    [10, 20],
    [30, 40],
  ]),
);
check(near(bounds(centred)!.x + bounds(centred)!.w / 2, 0), "recenter puts the box centre at the origin");

const converted = convertMoves(p, 0, 2, "jump");
check(converted.changed === 2 && converted.pattern.stitches.every((s, i) => i >= 2 || s.flags & FLAG.JUMP), "convert stitches to jumps");
const back = convertMoves(converted.pattern, 0, 2, "stitch");
check(back.changed === 2 && back.pattern.stitches.every((s, i) => i >= 2 || s.flags === 0), "convert jumps back to stitches");

const micro = removeMicroStitches(
  pattern([
    [0, 0],
    [0.1, 0],
    [1, 0],
    [1.1, 0],
    [2, 0],
  ]),
  0.3,
);
check(micro.removed === 2 && micro.pattern.stitches.filter((s) => s.flags === 0).length === 3, "remove micro-stitches");
const dupes = removeMicroStitches(
  pattern([
    [0, 0],
    [0, 0],
    [0, 0],
    [2, 0],
  ]),
  0.05,
);
check(dupes.removed === 2, "remove duplicate penetrations");

const long: DstPattern = {
  name: "long jump",
  threads: [],
  stitches: [
    { x: 0, y: 0, flags: 0 },
    { x: 35, y: 0, flags: FLAG.JUMP },
    { x: 35, y: 5, flags: 0 },
    { x: 35, y: 5, flags: FLAG.END },
  ],
};
const jumped = insertTrimsForLongJumps(long, 12.1);
check(jumped.added === 1 && jumped.pattern.stitches.some((s) => s.flags === FLAG.TRIM), "insert a trim before a long run");
check(longJumps(long, 12.1).length === 1, "report a long jump");
const sewnAfterTrim: DstPattern = {
  name: "sewn after trim",
  threads: [],
  stitches: [
    { x: 0, y: 0, flags: FLAG.TRIM },
    { x: 0, y: 0, flags: 0 },
    { x: 30, y: 0, flags: FLAG.JUMP },
    { x: 30, y: 0, flags: FLAG.END },
  ],
};
check(longJumps(sewnAfterTrim, 12.1)[0]?.trimmed === false, "a stitch between a trim and a long jump makes the jump untrimmed");
const trimmedRun: DstPattern = {
  name: "trimmed run",
  threads: [],
  stitches: [
    { x: 0, y: 0, flags: FLAG.TRIM },
    { x: 30, y: 0, flags: FLAG.JUMP },
    { x: 60, y: 0, flags: FLAG.JUMP },
    { x: 60, y: 0, flags: FLAG.END },
  ],
};
check(longJumps(trimmedRun, 12.1).length === 2 && longJumps(trimmedRun, 12.1).every((j) => j.trimmed), "every jump in a trimmed run stays marked trimmed");

const tied = addTieStitches(p, 0.5);
check(tied.added === 4 && tied.pattern.stitches.length === p.stitches.length + 4, "add tie-in and tie-off pairs");

const scaled = scalePattern(
  pattern([
    [0, 0],
    [10, 0],
    [20, 0],
  ]),
  2,
  12.1,
);
check(scaled.added > 0 && bounds(scaled.pattern)!.w === 40, "scaling re-splits long stitches");
check(scaled.pattern.stitches.filter((s) => s.flags === 0).length > 3, "scaling adds penetrations");

const home = returnToStart(p);
check(
  home.stitches.some((s) => s.flags === FLAG.JUMP && s.x === 0 && s.y === 0),
  "return-to-start jumps home",
);
check(home.stitches[home.stitches.length - 1].flags === FLAG.END && home.stitches[home.stitches.length - 1].x === 0, "return-to-start ends at the origin");

const stats = statsOf(p);
check(stats.stitches === 3 && stats.records === 4 && stats.width === 10, "stats count records and measure size");
const checks = preflight(p, { hoop: { width: 5, height: 5 } });
check(
  checks.some((c) => c.id === "hoop" && c.level === "error"),
  "preflight flags a design outside the hoop",
);
check(
  checks.some((c) => c.id === "stitches" && c.level === "ok"),
  "preflight reports the stitch count",
);

const d = diffPatterns(p, mergePatterns(p, q, 20, 0));
check(!d.same && d.first !== null && d.aRecords !== d.bRecords, "diff finds the extra records");
const rawDiff = diffPatterns(p, p, {
  aRecords: p.stitches,
  bRecords: [...p.stitches.slice(0, 2), { x: 10, y: 0, flags: FLAG.JUMP }, ...p.stitches.slice(2)],
});
check(rawDiff.raw && !rawDiff.same && rawDiff.aRecords !== rawDiff.bRecords, "raw diff sees a trim-run record the logical view folds away");
check(flagName(FLAG.TRIM) === "Trim" && flagName(0) === "Stitch", "record names");

const blocks = blocksOf(
  pattern([
    [0, 0],
    [1, 0],
  ]),
);
const threads = [
  { id: "t1", name: "Red", color: "#ff0000", brand: "Test", code: "1" },
  { id: "t2", name: "Blue", color: "#0000ff", brand: "Test", code: "2" },
];
const leading = {
  name: "leading",
  threads,
  stitches: [
    { x: 2, y: 2, flags: FLAG.COLOR_CHANGE },
    ...pattern([
      [0, 0],
      [1, 0],
    ]).stitches,
  ],
};
check(blocksOf(leading).length === 1 && blocksOf(leading)[0].stitches === 2, "a leading needle selection does not make an empty colour block");

const colourSplit = {
  name: "colour split",
  threads,
  stitches: [
    { x: 0, y: 0, flags: 0 },
    { x: 1, y: 0, flags: 0 },
    { x: 1, y: 0, flags: FLAG.COLOR_CHANGE },
    { x: 2, y: 0, flags: 0 },
    { x: 2, y: 0, flags: FLAG.END },
  ],
};
const [partA, partB] = splitAt(colourSplit, 3);
check(blocksOf(partA)[0].thread.id === "t1" && blocksOf(partB)[0].thread.id === "t2", "split parts keep local threads for their first colour block");
check(splitAt(colourSplit, 3)[2] === 1, "split after a colour change reports the second part's block");
const beforeColour = splitAt(colourSplit, 2);
check(beforeColour[2] === 1 && blocksOf(beforeColour[1])[0].thread.id === "t2", "split before a colour change still maps the second part to that colour");
const needles = withNeedles(blocks, defaultNeedles(blocks.length, 2));
check(needles[0].needle === 1, "needle assignment follows block order");
const side = sidecarOf(p, [7], "Badge");
check(side.format === "yes-dst-threads" && side.needles[0] === 7 && side.threads[0].needle === 7, "sidecar carries the needle map");

const grid = densityGrid(
  pattern([
    [0, 0],
    [1, 0],
    [1, 1],
  ]),
  1,
);
check(grid.counts.length > 0 && grid.max >= 1, "density grid counts penetrations");

const wide = densityGrid(
  pattern([
    [0, 0],
    [250, 250],
    [500, 500],
  ]),
  2,
  120,
);
check(wide.cell > 2 && wide.cols === 120 && wide.rows === 120, "a wide design grows the heatmap cell instead of clipping it");
check(wide.max === 1 && wide.counts.reduce((n, v) => n + v, 0) === 3, "far-apart penetrations stay in their own cells");

// --- Wilcom-style studio tools ---
const thread = (id: string, color: string) => ({ id, name: id, color, brand: "Test", code: id });
const multi: DstPattern = {
  name: "three blocks",
  threads: [thread("red", "#ff0000"), thread("blue", "#0000ff"), thread("green", "#00aa00")],
  stitches: [
    { x: 0, y: 0, flags: 0 },
    { x: 2, y: 0, flags: 0 },
    { x: 2, y: 0, flags: FLAG.COLOR_CHANGE },
    { x: 5, y: 0, flags: 0 },
    { x: 7, y: 0, flags: 0 },
    { x: 7, y: 0, flags: FLAG.COLOR_CHANGE },
    { x: 10, y: 0, flags: 0 },
    { x: 12, y: 0, flags: 0 },
    { x: 12, y: 0, flags: FLAG.END },
  ],
};
const spans = blockRanges(multi);
check(spans.length === 3 && spans[0].from === 0 && spans[0].to === 2 && spans[1].from === 3 && spans[1].to === 5, "block spans follow colour changes");
check(blockAtRecord(multi, 4) === 1 && blockAtRecord(multi, 7) === 2, "a record maps to its colour block");

const movedBlocks = moveBlock(multi, 0, 2);
check(
  blocksOf(movedBlocks)
    .map((b) => b.thread.id)
    .join(",") === "blue,green,red" && blocksOf(movedBlocks).every((b) => b.stitches === 2),
  "moving a block reorders the sewing sequence and its threads",
);
const mergedBlock = mergeBlock(multi, 1);
check(blocksOf(mergedBlock).length === 2 && blocksOf(mergedBlock)[0].stitches === 4, "merging a block keeps its stitches in the previous colour");
const copiedBlock = duplicateBlock(multi, 1);
check(blocksOf(copiedBlock).length === 4 && blocksOf(copiedBlock)[2].thread.id === "blue", "duplicating a block repeats its thread");
const cutBlock = deleteBlock(multi, 1);
check(
  blocksOf(cutBlock).length === 2 &&
    blocksOf(cutBlock)
      .map((b) => b.thread.id)
      .join(",") === "red,green",
  "deleting a block removes its records and thread",
);
check(blocksOf(deleteBlock(multi, 0)).length === 2, "the first block can be deleted when others remain");

const r2 = pattern([
  [0, 0],
  [10, 0],
]);
const shifted = transformRange(r2, 0, 2, { dx: 5, dy: 2 });
check(near(shifted.stitches[0].x, 5) && near(shifted.stitches[1].y, 2), "transform a range by moving it");
const turned = transformRange(r2, 0, 2, { rotate: 90 });
check(near(turned.stitches[0].x, 5) && near(turned.stitches[0].y, -5) && near(turned.stitches[1].y, 5), "transform a range by rotating it");
const doubled = transformRange(r2, 0, 2, { scale: 2 });
check(near(doubled.stitches[0].x, -5) && near(doubled.stitches[1].x, 15), "transform a range by scaling it");
const flippedRange = transformRange(r2, 0, 2, { mirror: "horizontal" });
check(near(flippedRange.stitches[0].x, 10) && near(flippedRange.stitches[1].x, 0), "transform a range by mirroring it");

const alignable = pattern([
  [0, 0],
  [10, 10],
  [20, 20],
]);
const left = alignRange(alignable, 1, 3, "left");
check(near(left.stitches[1].x, 0) && near(left.stitches[2].x, 10), "align a range to the design's left edge");
const top = alignRange(alignable, 1, 3, "top");
check(near(top.stitches[1].y, 0) && near(top.stitches[2].y, 10), "align a range to the design's top edge");
const snapped = snapRange(
  pattern([
    [1.2, 2.7],
    [3, 4],
  ]),
  0,
  2,
  0.5,
);
check(near(snapped.pattern.stitches[0].x, 1) && near(snapped.pattern.stitches[0].y, 2.5) && snapped.snapped === 1, "snap a range to a millimetre grid");

const reversed = reverseRange(
  pattern([
    [0, 0],
    [2, 0],
    [4, 0],
  ]),
  0,
  3,
);
check(near(reversed.pattern.stitches[0].x, 4) && near(reversed.pattern.stitches[2].x, 0) && reversed.reversed === 2, "reverse a range's sewing direction");
const respaced = respaceRange(
  pattern([
    [0, 0],
    [10, 0],
  ]),
  0,
  2,
  2.5,
);
check(respaced.changed === 1 && respaced.after === 5 && near(respaced.pattern.stitches[4].x, 10), "re-space a range at an even stitch length");

check(
  rangeAfterInsert([10, 20], 5).join(",") === "11,21" &&
    rangeAfterInsert([10, 20], 10).join(",") === "11,21" &&
    rangeAfterInsert([10, 20], 15).join(",") === "10,21" &&
    rangeAfterInsert([10, 20], 20).join(",") === "10,20",
  "inserting a record shifts or extends the selected range",
);
check(
  rangeAfterDelete([10, 20], 5).join(",") === "9,19" &&
    rangeAfterDelete([10, 20], 10).join(",") === "10,19" &&
    rangeAfterDelete([10, 20], 15).join(",") === "10,19" &&
    rangeAfterDelete([10, 20], 20).join(",") === "10,20",
  "deleting a record shifts or shrinks the selected range",
);

const arrayed = arrayRange(
  pattern([
    [0, 0],
    [5, 0],
  ]),
  0,
  2,
  { cols: 2, rows: 2, gapX: 2, gapY: 3 },
);
check(arrayed.copies === 3 && arrayed.pattern.stitches.some((s) => near(s.x, 7) && near(s.y, 0)), "repeat a range across a grid");
check(
  arrayed.pattern.stitches.some((s) => near(s.x, 12) && near(s.y, 3)),
  "array copies keep the range's shape",
);
const arrayAll = arrayRange(
  pattern([
    [0, 0],
    [5, 0],
  ]),
  0,
  3,
  { cols: 2, rows: 1 },
);
check(
  arrayAll.copies === 1 && arrayAll.pattern.stitches.filter((s) => s.flags & FLAG.END).length === 1,
  "repeating a range that includes the end keeps one end record",
);
check(
  arrayAll.pattern.stitches.some((s) => near(s.x, 10)),
  "a full-range repeat still copies its stitches",
);

const basted = addBastingBox(
  pattern([
    [0, 0],
    [10, 10],
  ]),
  { margin: 5, stitchLength: 3 },
);
check(basted.added > 8 && near(bounds(basted.pattern)!.w, 20) && near(bounds(basted.pattern)!.h, 20), "basting surrounds the design at its margin");
check(
  basted.pattern.stitches.some((s) => s.flags === FLAG.TRIM),
  "basting cuts in and out",
);

const cleaned = cleanJumps(
  {
    name: "jumps",
    threads: [],
    stitches: [
      { x: 0, y: 0, flags: 0 },
      { x: 30, y: 0, flags: FLAG.JUMP },
      { x: 30, y: 0, flags: 0 },
      { x: 30, y: 0, flags: FLAG.END },
    ],
  },
  { splitAbove: 12.1, removeBelow: 0 },
);
check(cleaned.split === 2 && cleaned.pattern.stitches.filter((s) => s.flags === FLAG.JUMP).length === 3, "long jumps split into legal steps");
const focusedClean = cleanJumps(
  {
    name: "jumps",
    threads: [],
    stitches: [
      { x: 0, y: 0, flags: 0 },
      { x: 30, y: 0, flags: FLAG.JUMP },
      { x: 30, y: 0, flags: 0 },
      { x: 30, y: 0, flags: FLAG.END },
    ],
  },
  { splitAbove: 12.1, removeBelow: 0 },
  { selected: 2, range: [1, 4] },
);
check(
  focusedClean.selected === 4 && focusedClean.pattern.stitches[4].flags === 0 && focusedClean.range[0] === 1 && focusedClean.range[1] === 6,
  "cleaning jumps keeps the selected stitch and range on the same records",
);
const deduped = cleanJumps(
  {
    name: "duplicate jump",
    threads: [],
    stitches: [
      { x: 0, y: 0, flags: 0 },
      { x: 0, y: 0, flags: FLAG.JUMP },
      { x: 5, y: 0, flags: 0 },
      { x: 5, y: 0, flags: FLAG.END },
    ],
  },
  { removeBelow: 0 },
);
check(deduped.removed === 1, "zero-length jumps are removed");

const hist = stitchHistogram(multi, 1);
check(hist.count === 3 && near(hist.mean, 2) && near(hist.median, 2) && near(hist.longest, 2), "stitch histogram measures penetration runs");
check(
  hist.bins.some((b) => b.count === 3),
  "stitch histogram bins the lengths",
);

check(searchRecords(multi, "#3").join(",") === "3", "search by record number");
check(searchRecords(multi, "kind:colour").join(",") === "2,5", "search by record kind");
check(searchRecords(multi, "x:5 y:0").join(",") === "3", "search by approximate coordinates");
const trimSearch = insertTrim(multi, 1);
check(searchRecords(trimSearch, "trim").length === 1, "search finds an inserted trim");

if (failed) process.exitCode = 1;
else console.log("all passed");
