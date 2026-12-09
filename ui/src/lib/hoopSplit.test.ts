// Dividing a design for hoops (npm run test:match hoopSplit): the fills cut at
// the seams, one group per section, the shapes left whole and the crosses.

import type { DesignObject, StitchDocument } from "../types";
import { objectBounds } from "./geometry";
import { gridFor, sectionName, splitForHoops, wholeCrossingSeams } from "./hoopSplit";
import { registrationMarks } from "./registration";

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

const centre = (o: DesignObject) => {
  const b = objectBounds(o)!;
  return [b.x + b.w / 2, b.y + b.h / 2];
};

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
// the crosses need room outside the art, so the grid fits the art plus that margin
check(gridFor({ x: 0, y: 0, w: 300, h: 200 }, { width: 150, height: 150 }, 10).cols === 3, "300 mm with 10 mm of margin each side needs three columns");
check(gridFor({ x: 0, y: 0, w: 120, h: 120 }, { width: 150, height: 150 }, 10).cols === 1, "a design with margin that fits still needs one column");
check(sectionName(1, 1, 2, 2) === "Hoop 4 · bottom right", `the fourth section is the bottom right (${sectionName(1, 1, 2, 2)})`);
check(sectionName(0, 0, 3, 3) === "Hoop 1 · top left", "the first section is the top left");
check(sectionName(1, 1, 3, 3) === "Hoop 5 · middle centre", "the middle of a 3 × 3 grid is the centre");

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

const r = splitForHoops(doc, { cols: 2, rows: 2, marks: true, markSize: 5 })!;
check(!!r, "a design is divided");
check(r.sections.length === 4, `four sections (${r.sections.length})`);
check(r.cut === 1, `the one fill is cut (${r.cut})`);
check(r.whole === 1, `only the line still crosses a seam (${r.whole})`);
// the seams of a 100 mm design are 50 mm long: two crosses at the top and bottom of each side
check(r.marks === 16, `two crosses at the ends of each side of both seams (${r.marks})`);
check(r.gap === 35, `the sections move 35 mm apart (${r.gap})`);
check(wholeCrossingSeams(doc, 2, 2) === 1, `the dialog warns about the one shape that stays whole across a seam (${wholeCrossingSeams(doc, 2, 2)})`);
const crosses = r.doc.objects.filter((x) => x.name === "Registration cross");
check(crosses.length === 16 && crosses.every((x) => x.thread === "t0"), "every cross uses the section's first thread");
// the editor's screen marks: one per cross, at its centre
const marks = registrationMarks(r.doc);
check(marks.length === 16, `one screen mark per cross (${marks.length})`);
check(marks[0]?.at[0] === 45 && marks[0]?.at[1] === 60 && marks[0]?.size === 5, "the first mark sits at the first cross");
check(registrationMarks({ objects: [] }).length === 0, "no objects: no screen marks");
check(registrationMarks({ objects: [{ ...crosses[0], visible: false }] }).length === 0, "a hidden cross has no screen mark");
// a small gap is raised so the two crosses of a seam keep a clear space between their tips
const tight = splitForHoops(doc, { cols: 2, rows: 2, marks: true, markSize: 5, gap: 12 })!;
check(tight.gap === 35, `a 12 mm gap becomes 35 mm with 5 mm crosses (${tight.gap})`);
const nearTop = tight.doc.objects
  .filter((x) => x.name === "Registration cross")
  .map((x) => objectBounds(x)!)
  .filter((b) => b.y < 10 && b.x > 40 && b.x < 80)
  .sort((a, b) => a.x - b.x);
check(nearTop.length === 2 && nearTop[0].x + nearTop[0].w < nearTop[1].x, "the two top crosses do not touch");
// the pieces move apart by the gap only, so the gap opens between them
const middles = r.doc.objects
  .filter((x) => x.name === "big")
  .map((x) => {
    const b = objectBounds(x)!;
    return `${Math.round(b.x + b.w / 2)},${Math.round(b.y + b.h / 2)}`;
  });
check(middles.sort().join(" ") === "110,110 110,25 25,110 25,25", `the four pieces sit one cell and one gap apart (${middles.sort().join(" ")})`);
// each hoop gets a cross at each seam side it has
const topLeftCrosses = r.sections[0].ids
  .map((id) => r.doc.objects.find((o) => o.id === id)!)
  .filter((o) => o.name === "Registration cross")
  .map((o) =>
    centre(o)
      .map((v) => Math.round(v))
      .join(","),
  );
check(
  topLeftCrosses.sort().join(" ") === "5,60 45,60 60,5 60,45".split(" ").sort().join(" "),
  `the top left hoop has two crosses at its right and two at its bottom (${topLeftCrosses.sort().join(" ")})`,
);
// a long seam gets two crosses on each side
const wide = splitForHoops(docOf([obj("wide", rect(0, 0, 200, 200), fillStitch)]), { cols: 2, rows: 2, marks: true, markSize: 5 })!;
check(wide.marks === 16, `a 100 mm seam gets two crosses at the ends of each side (${wide.marks})`);
const wideCrosses = wide.sections[0].ids
  .map((id) => wide.doc.objects.find((o) => o.id === id)!)
  .filter((o) => o.name === "Registration cross")
  .map((o) =>
    centre(o)
      .map((v) => Math.round(v))
      .join(","),
  );
check(
  wideCrosses.sort().join(" ") === "110,5 110,95 5,110 95,110".split(" ").sort().join(" "),
  `the first hoop of the wide design has two at the right and two at the bottom (${wideCrosses.sort().join(" ")})`,
);

const pieces = r.doc.objects.filter((x) => x.name === "big");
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
check(
  r.doc.objects.filter((x) => x.name === "Registration cross").every((x) => x.paths.length === 2),
  "a cross is two straight lines",
);
// the crosses are sewn first in their hoop
const firsts = r.doc.objects.filter((x) => x.group && x.name === "Registration cross").length;
check(firsts === 16, `each of the sixteen crosses is in a hoop group (${firsts})`);
check(
  r.sections.every((sec) => r.doc.objects.find((x) => x.id === sec.ids[0])?.name === "Registration cross"),
  "the crosses go first in each hoop",
);

// no crosses when they are turned off
const plain = splitForHoops(doc, { cols: 2, rows: 2, marks: false, markSize: 5 })!;
check(plain.marks === 0 && plain.doc.objects.length === 4 + 2, `no crosses: four pieces, the satin and the line (${plain.doc.objects.length})`);
check(plain.doc.objects.filter((x) => x.name === "Registration cross").length === 0, "nothing stitched for registration");

// a locked fill keeps its shape
const locked = splitForHoops(docOf([obj("locked", rect(0, 0, 100, 100), fillStitch, { locked: true })]), { cols: 2, rows: 2, marks: false, markSize: 5 })!;
check(locked.cut === 0, "a locked fill is not cut");
check(locked.whole === 1, "a locked fill crossing a seam is reported");
check(
  wholeCrossingSeams(docOf([obj("locked", rect(0, 0, 100, 100), fillStitch, { locked: true })]), 2, 2) === 1,
  "a locked fill is warned about before the split",
);
// a hoop with one object carries the hoop in the object's name
check(locked.doc.objects[0].name === "locked · hoop 4", `a lone object is named for its hoop (${locked.doc.objects[0].name})`);

// one section asked for: nothing to do
check(splitForHoops(doc, { cols: 1, rows: 1, marks: true, markSize: 5 }) === null, "one section is not a division");
check(splitForHoops(docOf([]), { cols: 2, rows: 2, marks: true, markSize: 5 }) === null, "an empty design is not a division");

console.log(failed ? `${failed} FAILED` : "all passed");
if (failed) throw new Error(`${failed} hoop split checks failed`);
