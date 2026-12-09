// Dividing a design for hoops (npm run test:match hoopSplit): the fills cut at
// the seams, one group per section and the shapes left whole.

import type { DesignObject, StitchDocument, SubPath, Vec2 } from "../types";
import { objectBounds } from "./geometry";
import { CROSSHAIR_NAMES, gridFor, sectionName, splitForHoops, wholeCrossingSeams } from "./hoopSplit";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};

const rect = (x: number, y: number, w: number, h: number): DesignObject["paths"] => [
  { closed: true, nodes: [{ p: [x, y] }, { p: [x + w, y] }, { p: [x + w, y + h] }, { p: [x, y + h] }] },
];

const obj = (id: string, paths: DesignObject["paths"], stitch: DesignObject["stitch"], extra: Partial<DesignObject> = {}): DesignObject =>
  ({ id, name: id, thread: "t0", visible: true, locked: false, paths, stitch, trimAfter: false, stopAfter: false, ...extra }) as DesignObject;

const fillStitch = { type: "fill", method: "tatami", angle: 0, rowSpacing: 0.4 } as DesignObject["stitch"];

/** A cut piece's name is the shape's with " a"/" b" after it. */
const isPiece = (o: DesignObject) => o.name.startsWith("big");

const docOf = (objects: DesignObject[]): StitchDocument =>
  ({
    version: 1,
    name: "test",
    threads: [{ id: "t0", name: "Black", color: "#000000", brand: "", code: "" }],
    objects,
    hoop: { name: "200 × 200 mm", width: 200, height: 200 },
  }) as unknown as StitchDocument;

// how many sections a design needs
check(gridFor({ x: 0, y: 0, w: 300, h: 200 }, { width: 150, height: 150 }).cols === 2, "300 mm across a 150 mm hoop: two columns");
check(gridFor({ x: 0, y: 0, w: 300, h: 200 }, { width: 150, height: 150 }).rows === 2, "200 mm down a 150 mm hoop: two rows");
check(gridFor({ x: 0, y: 0, w: 120, h: 120 }, { width: 400, height: 400 }).cols === 1, "a design that fits needs one column");
check(gridFor({ x: 0, y: 0, w: 250, h: 150 }, { width: 150, height: 150 }).cols === 2, "250 mm across two 150 mm hoops needs two columns");
check(gridFor({ x: 0, y: 0, w: 310, h: 100 }, { width: 150, height: 150 }).cols === 3, "310 mm across two 150 mm hoops needs three columns");
check(sectionName(1, 1, 2, 2) === "Hoop 4 · bottom right", `the fourth section is the bottom right (${sectionName(1, 1, 2, 2)})`);
check(sectionName(0, 0, 3, 3) === "Hoop 1 · top left", "the first section is the top left");
check(sectionName(1, 1, 3, 3) === "Hoop 5 · middle centre", "the middle of a 3 × 3 grid is the centre");
check(sectionName(1, 1, 4, 4) === "Hoop 6 · row 2 column 2", `a grid past three names the row and column (${sectionName(1, 1, 4, 4)})`);

// a big fill cut into four, a satin and a line moved whole
const big = obj("big", rect(0, 0, 100, 100), fillStitch);
const satin = obj("satin", [{ closed: false, nodes: [{ p: [10, 12] }, { p: [40, 12] }] }], {
  type: "satin",
  width: 3,
  method: "satin",
} as DesignObject["stitch"]);
const line = obj("line", [{ closed: false, nodes: [{ p: [0, 95] }, { p: [100, 95] }] }], {
  type: "running",
  length: 2.5,
  tolerance: 0.2,
  repeats: 1,
  beanRepeats: 0,
} as DesignObject["stitch"]);
const doc = docOf([big, satin, line]);

const r = splitForHoops(doc, { cols: 2, rows: 2, crosshairs: true })!;
check(!!r, "a design is divided");
check(r.sections.length === 4, `four sections (${r.sections.length})`);
check(r.cut === 2, `the fill and the line are cut (${r.cut})`);
check(r.whole === 0, `nothing stays whole across a seam (${r.whole})`);
check(r.gap === 10, `the sections move 10 mm apart (${r.gap})`);
// a 2 × 2 grid: each section has two cut sides, so three crosses on each
check(r.crosshairs === 24, `three crosses on each of the two cut sides of each section (${r.crosshairs})`);
check(
  r.sections.every((sec) => {
    const names = sec.ids.map((id) => r.doc.objects.find((x) => x.id === id)?.name);
    return names[0] === CROSSHAIR_NAMES[2] && names.slice(-2).join() === CROSSHAIR_NAMES.slice(0, 2).join();
  }),
  "the start cross is sewn first and the two alignment crosses last, on top of the design",
);
const crosses = r.doc.objects.filter((x) => CROSSHAIR_NAMES.includes(x.name));
check(
  crosses.every((x) => (x.paths.length === 2 || x.paths.length === 4) && x.paths.every((p) => p.nodes.length === 2)),
  "a cross is straight lines through its point: two, or four arms from the centre for a start cross",
);
// the start cross is sewn from its centre, so the needle starts on the point
const starts = crosses.filter((x) => x.name === CROSSHAIR_NAMES[2]);
check(
  starts.length > 0 &&
    starts.every((x) => {
      const b = objectBounds(x)!;
      const p = x.paths[0].nodes[0].p;
      return Math.abs(p[0] - (b.x + b.w / 2)) < 1e-6 && Math.abs(p[1] - (b.y + b.h / 2)) < 1e-6;
    }),
  "a start cross is sewn from its centre, so the needle starts on the point",
);
const crossAt = (o: DesignObject) => {
  const b = objectBounds(o)!;
  return `${Math.round((b.x + b.w / 2) * 10) / 10},${Math.round((b.y + b.h / 2) * 10) / 10}`;
};
const first = objectBounds(crosses[0])!;
check(Math.round(first.w) === 24 && Math.round(first.h) === 24, `a cross is 24 mm across, past its 20 mm arms (${first.w} × ${first.h})`);
// a cross is a running line, sewn in the section's own thread
check(
  crosses.every((x) => x.stitch.type === "running" && x.thread === "t0"),
  "a cross is a running line in the design's thread",
);
// every cross sits on a cut line: x = 50 or 60, y = 50 or 60 with the 10 mm gap
const onCut = (o: DesignObject) => {
  const b = objectBounds(o)!;
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  return [50, 60].some((v) => Math.abs(cx - v) < 1e-6) || [50, 60].some((v) => Math.abs(cy - v) < 1e-6);
};
check(crosses.every(onCut), "every cross sits on a cut line, not inside a section");
// with no gap the pieces go back together: every cross lands on its neighbour's
const noGap = splitForHoops(doc, { cols: 2, rows: 2, gap: 0, crosshairs: true })!;
const points = noGap.doc.objects.filter((x) => CROSSHAIR_NAMES.includes(x.name)).map(crossAt);
const seen = new Map<string, number>();
for (const p of points) seen.set(p, (seen.get(p) ?? 0) + 1);
check(
  points.length === 24 && [...seen.values()].every((n) => n === 2),
  `with no gap every cross lands on the cross of its neighbour (${points.length} crosses on ${seen.size} points)`,
);
// a 1 × 2 grid: the row seam runs across, so three crosses on it in each section
const down = splitForHoops(doc, { cols: 1, rows: 2, crosshairs: true })!;
check(down.crosshairs === 6, `a horizontal cut alone: three crosses on each section's cut side (${down.crosshairs})`);
check(
  down.doc.objects
    .filter((x) => CROSSHAIR_NAMES.includes(x.name))
    .every((x) => [50, 60].some((v) => Math.abs(objectBounds(x)!.y + objectBounds(x)!.h / 2 - v) < 1e-6)),
  "the crosses of a horizontal cut sit on the cut line",
);
// a 3 × 3 grid: a corner section has two cut sides, an edge three, the middle four
const nineCross = splitForHoops(docOf([obj("all", rect(0, 0, 90, 90), fillStitch)]), { cols: 3, rows: 3, crosshairs: true })!;
check(nineCross.crosshairs === 72, `a 3 × 3 grid: three crosses on each cut side (${nineCross.crosshairs})`);
check(
  nineCross.sections.every((sec) => {
    const names = sec.ids.map((id) => nineCross.doc.objects.find((x) => x.id === id)?.name);
    const count = (n: string) => names.filter((m) => m === n).length;
    return CROSSHAIR_NAMES.every((n) => count(n) === count(CROSSHAIR_NAMES[0]));
  }),
  "every section gets the same number of each of the three crosses",
);
// turned off: nothing stitched for alignment
const noCross = splitForHoops(doc, { cols: 2, rows: 2, crosshairs: false })!;
check(noCross.crosshairs === 0 && !noCross.doc.objects.some((x) => /crosshair/.test(x.name)), "crosshairs off: none stitched");
// a 2 × 1 grid: the column seam runs down, so three crosses on it in each section
const across = splitForHoops(doc, { cols: 2, rows: 1, crosshairs: true })!;
check(across.crosshairs === 6, `a vertical cut alone: three crosses on each section's cut side (${across.crosshairs})`);
const acrossAt = across.doc.objects
  .filter((x) => CROSSHAIR_NAMES.includes(x.name))
  .map(crossAt)
  .sort();
check(
  acrossAt.every((p) => p.startsWith("50,") || p.startsWith("60,")),
  `they sit on the cut lines (${acrossAt.join(" ")})`,
);
// no gap: the crosses of two sections still meet
const tight = splitForHoops(doc, { cols: 2, rows: 2, gap: 0, crosshairs: true })!;
check(tight.gap === 0 && tight.crosshairs === 24, `with no gap the crosses still stitch (${tight.crosshairs})`);
check(wholeCrossingSeams(doc, 2, 2) === 0, `the dialog warns about no shape, since fills, satins and lines are all cut (${wholeCrossingSeams(doc, 2, 2)})`);
// the gap is used as chosen, and 0 is no gap at all
check(splitForHoops(doc, { cols: 2, rows: 2, gap: 25, crosshairs: true })!.gap === 25, "a 25 mm gap is kept");
check(splitForHoops(doc, { cols: 2, rows: 2, gap: 0, crosshairs: true })!.gap === 0, "a 0 mm gap keeps the sections together");
check(splitForHoops(doc, { cols: 2, rows: 2, gap: 900, crosshairs: true })!.gap === 400, "a gap past 400 mm stops at 400");
// the pieces move apart by the gap only, so the gap opens between them
const middles = r.doc.objects.filter(isPiece).map((x) => {
  const b = objectBounds(x)!;
  return `${Math.round(b.x + b.w / 2)},${Math.round(b.y + b.h / 2)}`;
});
check(middles.sort().join(" ") === "25,25 25,85 85,25 85,85", `the four pieces sit one cell and one gap apart (${middles.sort().join(" ")})`);
const pieces = r.doc.objects.filter(isPiece);
check(pieces.length === 4, `the big fill becomes four pieces (${pieces.length})`);
check(
  pieces.every((x) => x.paths.length === 1 && x.paths[0].nodes.length === 4),
  "each piece is a whole rectangle",
);
// each piece is in the hoop its middle lies in
const bucketsOf = (x: DesignObject) => {
  const b = x.paths.flatMap((p) => p.nodes.map((n) => n.p));
  const cx = b.reduce((s, q) => s + q[0], 0) / b.length;
  const cy = b.reduce((s, q) => s + q[1], 0) / b.length;
  return (cx < 50 ? "left" : "right") + "-" + (cy < 50 ? "top" : "bottom");
};
check(new Set(pieces.map(bucketsOf)).size === 4, "the four pieces sit one in each section");

// the group of a section is named after its hoop, and the pieces are in it
const topLeft = r.sections[0];
const g = r.doc.objects.find((x) => topLeft.ids.includes(x.id))?.group;
check(!!g && r.doc.groupNames?.[g] === "Hoop 1 · top left", `the first section's group is named for its hoop (${g && r.doc.groupNames?.[g]})`);
const nameOf = (id: string) => r.doc.objects.find((x) => x.id === id)?.name;
check(topLeft.ids.includes(satin.id) && topLeft.ids.some((id) => nameOf(id) === "big"), "the satin and a piece of the fill are in the first hoop");
// the line is cut at the seam, one piece in each hoop
const linePieces = r.doc.objects.filter((x) => x.name.startsWith("line") && x.id !== line.id);
check(linePieces.length === 2, `the line is cut into two pieces (${linePieces.length})`);
check(new Set(linePieces.map((x) => x.group)).size === 2, "the two pieces of the line are in different hoops");
check(
  linePieces.every((x) => {
    const b = objectBounds(x)!;
    return b.x + b.w <= 50.001 || b.x >= 54.999;
  }),
  "no piece of the line crosses the seam, and the gap opens between them",
);
check(r.doc.objects.length === 4 + 1 + 2 + 24, `four fill pieces, the satin, two line pieces and the crosses (${r.doc.objects.length})`);

// a two-rail satin column across the seam: each piece keeps both rails
const column = obj(
  "column",
  [
    { closed: false, nodes: [{ p: [0, 10] }, { p: [100, 10] }] },
    { closed: false, nodes: [{ p: [0, 14] }, { p: [100, 14] }] },
  ],
  { type: "satin", width: 4, method: "satin" } as DesignObject["stitch"],
);
const col = splitForHoops(docOf([column]), { cols: 2, rows: 1, gap: 0, crosshairs: false })!;
const colPieces = col.doc.objects.filter((x) => x.name.startsWith("column"));
check(colPieces.length === 2, `a satin column is cut into two pieces (${colPieces.length})`);
check(
  colPieces.every((x) => x.paths.length === 2),
  "each piece keeps both rails, so it is still a column",
);
check(
  colPieces.every((x) => {
    const b = objectBounds(x)!;
    return b.x + b.w <= 50.001 || b.x >= 49.999;
  }),
  "no piece of the satin crosses the seam",
);
check(col.whole === 0, `the satin is not left whole (${col.whole})`);

// a closed satin ring: both rails cross the seam twice, and each half is a ring half
const diamond = (r: number): SubPath => ({
  closed: true,
  nodes: [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ].map(([dx, dy]) => ({ p: [52 + dx * r, 50 + dy * r] as Vec2 })),
});
const ringSplit = splitForHoops(
  docOf([
    obj("back", rect(0, 0, 100, 100), fillStitch),
    obj("ring", [diamond(40), diamond(30)], { type: "satin", width: 10, method: "satin" } as DesignObject["stitch"]),
  ]),
  { cols: 2, rows: 1, gap: 0, crosshairs: false },
)!;
const ringPieces = ringSplit.doc.objects.filter((x) => x.name.startsWith("ring"));
check(ringPieces.length === 2, `a closed satin ring is cut into two halves (${ringPieces.length})`);
check(
  ringPieces.every((x) => x.paths.length === 2),
  "each half of the ring keeps both rails",
);
check(
  ringPieces.every((x) => {
    const b = objectBounds(x)!;
    return b.x + b.w <= 50.001 || b.x >= 49.999;
  }),
  "no half of the ring crosses the seam",
);
check(ringSplit.whole === 0, `the ring is not left whole (${ringSplit.whole})`);

// a shape that crosses only a horizontal seam: the box is away from x = 0, where a
// seam test could look by mistake
const offsetDoc = docOf([
  obj("field", rect(30, 0, 40, 100), fillStitch),
  obj("badge", rect(40, 40, 20, 20), { type: "satin", width: 3, method: "satin" } as DesignObject["stitch"], { locked: true }),
]);
check(wholeCrossingSeams(offsetDoc, 1, 2) === 1, "a locked satin across a horizontal seam is reported");
const offsetSplit = splitForHoops(offsetDoc, { cols: 1, rows: 2, crosshairs: true })!;
check(offsetSplit.whole === 1, `the split counts the satin across the horizontal seam (${offsetSplit.whole})`);
check(offsetSplit.cut === 1, `the fill is cut at the horizontal seam (${offsetSplit.cut})`);

// a locked fill keeps its shape
const locked = splitForHoops(docOf([obj("locked", rect(0, 0, 100, 100), fillStitch, { locked: true })]), { cols: 2, rows: 2, crosshairs: true })!;
check(locked.cut === 0, "a locked fill is not cut");
check(locked.whole === 1, "a locked fill crossing a seam is reported");
check(
  wholeCrossingSeams(docOf([obj("locked", rect(0, 0, 100, 100), fillStitch, { locked: true })]), 2, 2) === 1,
  "a locked fill is warned about before the split",
);
// the whole locked fill falls in one hoop, and its name carries the hoop
const lone = locked.sections[locked.sections.length - 1];
check(
  lone.ids.length === 7 && locked.doc.objects.find((x) => x.id === lone.ids[2])?.name === "locked · hoop 4",
  `a lone object is named for its hoop (${locked.doc.objects.map((x) => x.name).join(", ")})`,
);
check(
  locked.crosshairs === 6 && locked.sections.length === 1,
  `a locked fill stays whole: one section with three crosses on each of its two cut sides (${locked.crosshairs})`,
);
check(
  locked.doc.objects.some((x) => x.name === "Alignment crosshair"),
  "a hoop of one shape still gets its crosshairs",
);

// a 3 × 3 grid: nine sections, each with its own pieces
const nine = splitForHoops(docOf([obj("all", rect(0, 0, 90, 90), fillStitch)]), { cols: 3, rows: 3, crosshairs: true })!;
check(nine.sections.length === 9 && nine.cut === 1, `a 3 × 3 grid divides a fill into nine sections (${nine.sections.length})`);
check(nine.doc.objects.length === 9 + nine.crosshairs, `nine pieces and the crosses (${nine.doc.objects.length})`);

// one section asked for: nothing to do
check(splitForHoops(doc, { cols: 1, rows: 1, crosshairs: true }) === null, "one section is not a division");
check(splitForHoops(docOf([]), { cols: 2, rows: 2, crosshairs: true }) === null, "an empty design is not a division");

console.log(failed ? `${failed} FAILED` : "all passed");
if (failed) throw new Error(`${failed} hoop split checks failed`);
