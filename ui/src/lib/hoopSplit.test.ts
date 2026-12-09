// Dividing a design for hoops (npm run test:match hoopSplit): the fills cut at
// the seams, one group per section and the shapes left whole.

import type { DesignObject, StitchDocument } from "../types";
import { objectBounds } from "./geometry";
import { gridFor, sectionName, splitForHoops, wholeCrossingSeams } from "./hoopSplit";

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
check(r.cut === 1, `the one fill is cut (${r.cut})`);
check(r.whole === 1, `only the line still crosses a seam (${r.whole})`);
check(r.gap === 10, `the sections move 10 mm apart (${r.gap})`);
// a 2 × 2 grid: the one corner where a column seam and a row seam meet, in each section
check(r.crosshairs === 4, `each section gets one start crosshair at its cut corner (${r.crosshairs})`);
check(r.alignments === 4, `and one alignment crosshair in the gap beside it (${r.alignments})`);
check(
  r.sections.every(
    (sec) =>
      r.doc.objects.find((x) => x.id === sec.ids[0])?.name === "Start crosshair" &&
      r.doc.objects.find((x) => x.id === sec.ids[sec.ids.length - 1])?.name === "Alignment crosshair",
  ),
  "the start crosshair opens the section and the alignment crosshair closes it, so it is sewn last",
);
check(r.withoutCrosshair.length === 0, "no section is too narrow for its crosshair");
const named = (o: DesignObject, name: string) => o.name === name;
const crosses = r.doc.objects.filter((x) => named(x, "Start crosshair"));
check(
  crosses.every((x) => x.paths.length === 4 && x.paths.every((p) => p.nodes.length === 2)),
  "a start crosshair is four straight arms from its centre",
);
check(
  crosses.every((x) => {
    const b = objectBounds(x)!;
    const p = x.paths[0].nodes[0].p;
    return Math.abs(p[0] - (b.x + b.w / 2)) < 1e-6 && Math.abs(p[1] - (b.y + b.h / 2)) < 1e-6;
  }),
  "its first stitch is the centre, so the needle starts on the point the section is measured from",
);
const crossAt = (o: DesignObject) => {
  const b = objectBounds(o)!;
  return `${Math.round(b.x + b.w / 2)},${Math.round(b.y + b.h / 2)}`;
};
// the corner where the column seam and the row seam meet on each section's side
const corners = (list: DesignObject[]) => list.map(crossAt).sort().join(" ");
check(corners(crosses) === "40,40 40,70 70,40 70,70", `the start crosshairs sit on the cut corners (${corners(crosses)})`);
// the alignment crosshairs sit outside the cut corner, in the 10 mm gap: 12 mm off
const aligns = r.doc.objects.filter((x) => named(x, "Alignment crosshair"));
check(corners(aligns) === "48,48 48,62 62,48 62,62", `the alignment crosshairs sit in the gap, outside the corner (${corners(aligns)})`);
const first = objectBounds(crosses[0])!;
check(Math.round(first.w) === 24 && Math.round(first.h) === 24, `a crosshair is 24 mm across, past its 20 mm arms (${first.w} × ${first.h})`);
// a crosshair is a running line, sewn in the section's own thread
check(
  crosses.every((x) => x.stitch.type === "running" && x.thread === "t0"),
  "a crosshair is a running line in the design's thread",
);
// a 1 × 2 grid: the column seam runs down, so two crosshairs along it in each section
const down = splitForHoops(doc, { cols: 1, rows: 2, crosshairs: true })!;
check(
  down.crosshairs === 4 && down.alignments === 2,
  `a vertical cut alone: two start crosshairs in each section and one alignment crosshair (${down.crosshairs}, ${down.alignments})`,
);
check(
  down.doc.objects.filter((x) => x.name === "Start crosshair").every((x) => objectBounds(x)!.x < 50 || objectBounds(x)!.x > 50),
  "the crosshairs of a vertical cut sit beside the seam, not on the design's outer edges",
);
// a 3 × 3 grid: four cut corners in the middle, two at an edge's middle, one in a corner section
const nineCross = splitForHoops(docOf([obj("all", rect(0, 0, 90, 90), fillStitch)]), { cols: 3, rows: 3, crosshairs: true })!;
check(
  nineCross.crosshairs === 9 && nineCross.alignments === 9,
  `a 3 × 3 grid: a start and an alignment crosshair at each section's cut corner (${nineCross.crosshairs}, ${nineCross.alignments})`,
);
check(
  nineCross.sections.every(
    (sec) =>
      sec.ids.filter((id) => nineCross.doc.objects.find((x) => x.id === id)?.name === "Start crosshair").length === 1 &&
      sec.ids.filter((id) => nineCross.doc.objects.find((x) => x.id === id)?.name === "Alignment crosshair").length === 1,
  ),
  "every section, middle and edge, has one of each",
);
// turned off: nothing stitched for alignment
const noCross = splitForHoops(doc, { cols: 2, rows: 2, crosshairs: false })!;
check(noCross.crosshairs === 0 && noCross.alignments === 0 && !noCross.doc.objects.some((x) => /crosshair/.test(x.name)), "crosshairs off: none stitched");
// a 2 × 1 grid: the row seam alone puts two crosshairs along it in each section
const across = splitForHoops(doc, { cols: 2, rows: 1, crosshairs: true })!;
check(
  across.crosshairs === 4 && across.alignments === 2,
  `a horizontal cut alone: two start crosshairs in each section and one alignment crosshair (${across.crosshairs}, ${across.alignments})`,
);
const acrossAt = across.doc.objects
  .filter((x) => x.name === "Start crosshair")
  .map(crossAt)
  .sort();
check(acrossAt.join(" ") === "40,10 40,90 70,10 70,90", `they sit beside the row seam, 10 mm in (${acrossAt.join(" ")})`);
// no gap: the crosshair moves half a section in, off the design
const tight = splitForHoops(doc, { cols: 2, rows: 2, gap: 0, crosshairs: true })!;
check(tight.gap === 0 && tight.alignments === 4, "with no gap the crosshairs still stitch, inside the section");
check(wholeCrossingSeams(doc, 2, 2) === 1, `the dialog warns about the one shape that stays whole across a seam (${wholeCrossingSeams(doc, 2, 2)})`);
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
check(!topLeft.ids.includes(line.id), "the line is in the hoop its middle falls in");
check(r.doc.objects.length === 4 + 2 + 8, `four pieces, the satin, the line and two crosshairs per section (${r.doc.objects.length})`);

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
  lone.ids.length === 3 && locked.doc.objects.find((x) => x.id === lone.ids[1])?.name === "locked · hoop 4",
  `a lone object is named for its hoop (${locked.doc.objects.map((x) => x.name).join(", ")})`,
);
check(
  locked.crosshairs === 1 && locked.alignments === 1 && locked.sections.length === 1,
  `a locked fill stays whole: one section with its two crosshairs (${locked.sections.length})`,
);
check(
  locked.doc.objects.some((x) => x.name === "Alignment crosshair"),
  "a hoop of one shape still gets its crosshairs",
);

// a 3 × 3 grid: nine sections, each with its own pieces
const nine = splitForHoops(docOf([obj("all", rect(0, 0, 90, 90), fillStitch)]), { cols: 3, rows: 3, crosshairs: true })!;
check(nine.sections.length === 9 && nine.cut === 1, `a 3 × 3 grid divides a fill into nine sections (${nine.sections.length})`);
check(nine.doc.objects.length === 9 + nine.crosshairs + nine.alignments, `nine pieces and two crosshairs per section (${nine.doc.objects.length})`);

// one section asked for: nothing to do
check(splitForHoops(doc, { cols: 1, rows: 1, crosshairs: true }) === null, "one section is not a division");
check(splitForHoops(docOf([]), { cols: 2, rows: 2, crosshairs: true }) === null, "an empty design is not a division");

console.log(failed ? `${failed} FAILED` : "all passed");
if (failed) throw new Error(`${failed} hoop split checks failed`);
