// Large design pieces (npm run test:match largeDesign): the boxes of a split,
// the overlap on every seam, cutting the stitches at a piece's edge, and the
// frame line and entry marks that a piece sews last.

import { FLAG, type PlanData } from "../types";
import {
  clipRun,
  countsPerBox,
  coverRuns,
  entryPoint,
  boxFileName,
  planBounds,
  sewArea,
  sewOrderText,
  splitBoxes,
  splitPieces,
  SPLIT_DEFAULTS,
  type SplitOptions,
} from "./largeDesign";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};
const close = (a: number, b: number, eps = 0.005) => Math.abs(a - b) < eps;

// ---- the area a piece must fit ---------------------------------------------

const custom200 = { name: "Custom", width: 200, height: 200 };
const smallHoop = { name: "100 × 100", width: 100, height: 100 };
check(sewArea(smallHoop, { width: 200, height: 200 }).width === 100, "a hoop smaller than the machine keeps its size");
const capped = sewArea(custom200, { width: 100, height: 100 });
check(capped.width === 100 && capped.height === 100, "a custom hoop bigger than the machine is capped");
check(capped.name.includes("machine field"), "a capped area says the machine field is the limit");
const tall = sewArea(custom200, { width: 200, height: 120 });
check(tall.width === 200 && tall.height === 120, "only the axis the machine cannot reach is capped");
check(sewArea(custom200).width === 200, "without a machine the hoop is the area");
check(sewArea(custom200, { width: 0, height: 0 }).width === 200, "the generic machine has no field to cap with");

const opts = (patch: Partial<SplitOptions> = {}): SplitOptions => ({ ...SPLIT_DEFAULTS, rows: 2, cols: 2, overlap: 2, ...patch });

/** A plan of the given records: [x, y, flags]. */
const plan = (records: [number, number, number?][]): PlanData =>
  ({
    coords: Float32Array.from(records.flatMap(([x, y]) => [x, y])),
    flags: Uint8Array.from(records.map(([, , f]) => f ?? 0)),
    objects: new Uint32Array(records.length),
    threads: [],
    stats: { stitches: 0, jumps: 0, trims: 0, colorChanges: 0, stops: 0, width: 0, height: 0, seconds: 0 },
  }) as unknown as PlanData;

// ---- the boxes -------------------------------------------------------------
{
  const boxes = splitBoxes({ row: 0, col: 0, x0: 0, y0: 0, x1: 100, y1: 60 }, opts());
  const [a, b, , d] = boxes;
  check(boxes.length === 4, "a 2 × 2 split makes 4 pieces");
  check(a.x0 === 0 && a.y0 === 0, "the first piece keeps the design's own corner");
  check(close(d.x1, 100) && close(d.y1, 60), "the last piece keeps the other corner");
  check(close(a.x1 - a.x0, 51), "the first piece is its tile plus half the overlap");
  check(close(b.x0 - a.x1, -2), "the seam is the overlap wide: 2 mm of doubled stitches");
  check(close(boxes[2].y1 - boxes[2].y0, 31), "a piece in the lower row reaches across the seam");

  const many = splitBoxes({ row: 0, col: 0, x0: 0, y0: 0, x1: 120, y1: 80 }, opts({ rows: 4, cols: 3 }));
  check(many.length === 12, "4 × 3 split makes 12 pieces");
  check(many[11].row === 3 && many[11].col === 2, "the pieces run row by row, left to right");
  check(close(many[11].x1, 120), "the last column ends on the design's edge");
}

// ---- the design's box ------------------------------------------------------
{
  const p = plan([
    [10, 20],
    [30, 40],
    [99, 99, FLAG.END],
  ]);
  const b = planBounds(p);
  check(!!b && b.x0 === 10 && b.y0 === 20 && b.x1 === 30 && b.y1 === 40, "the design's box holds its stitches, not its commands");
  check(planBounds(plan([[0, 0, FLAG.END]])) === null, "a plan with commands only has no box");
}

// ---- cutting at the piece's edge -------------------------------------------
{
  const box = { row: 0, col: 0, x0: 0, y0: 0, x1: 10, y1: 10 };
  const cut = clipRun(
    [
      { x: -5, y: 5 },
      { x: 15, y: 5 },
    ],
    box,
  );
  check(cut.length === 1 && close(cut[0][0].x, 0) && close(cut[0][1].x, 10), "a stitch that crosses the piece keeps the crossing part");

  const back = clipRun(
    [
      { x: 1, y: 5 },
      { x: 5, y: 5 },
      { x: 5, y: 15 },
      { x: 5, y: 5 },
      { x: 9, y: 5 },
    ],
    box,
  );
  check(back.length === 2, "a line that leaves and comes back is two parts");
  check(close(back[0][back[0].length - 1].y, 10) && close(back[1][0].y, 10), "both parts end on the edge");

  const outside = clipRun(
    [
      { x: 20, y: 5 },
      { x: 30, y: 5 },
    ],
    box,
  );
  check(outside.length === 0, "a line outside the piece is dropped");
}

// ---- the plan's runs -------------------------------------------------------
{
  const runs = coverRuns(
    plan([
      [0, 0],
      [10, 0],
      [10, 0, FLAG.TRIM],
      [20, 0],
      [30, 0],
      [30, 0, FLAG.COLOR_CHANGE],
      [40, 0],
      [50, 0],
    ]),
  );
  check(runs.length === 3, "commands break the plan into runs");
  check(
    runs.every((r, i) => r.pts.length === 2 && r.block === (i === 2 ? 1 : 0)),
    "a colour change starts a new block",
  );
}

// ---- the pieces ------------------------------------------------------------
{
  const line = plan([
    [0, 10],
    [50, 10],
    [100, 10],
  ]);
  const o = opts({ rows: 1, cols: 2, overlap: 2 });
  const [left, right] = splitPieces(line, { ...o, marks: false, frame: false });
  const xs = (p: typeof left) => p.stitches.filter((s) => (s.flags & FLAG.COMMANDS) === 0).map((s) => s.x);
  // the left piece's entry mark is at x = 9, so the seam at 51 mm is 42 mm to its right
  check(close(Math.max(...xs(left)), 42), "the left piece reaches to the seam at 51 mm");
  check(close(Math.min(...xs(right)), -9), "the right piece reaches back over the same 2 mm");
  check(
    left.stitches.every((s) => close(s.y, -9)),
    "each piece is moved so its entry mark is the needle start",
  );
  check(close(left.width, 51), "the piece is its tile plus the overlap");
}

// ---- the frame line, sewn last ---------------------------------------------
{
  const line = plan([
    [0, 10],
    [50, 10],
    [100, 10],
  ]);
  const o = opts({ rows: 1, cols: 2, overlap: 2 });
  const [piece] = splitPieces(line, o);
  const lastCut = piece.stitches.findLastIndex((s) => s.flags & FLAG.TRIM);
  const frame = piece.stitches.slice(lastCut).filter((s) => (s.flags & FLAG.COMMANDS) === 0);
  const fx = frame.map((s) => s.x);
  check(frame.length > 20, "the frame line is a run of stitches");
  check(close(Math.min(...fx), -9) && close(Math.max(...fx), 42), "the frame line goes around the piece");
  check(lastCut > piece.stitches.length - frame.length - 2, "nothing follows the frame line");
}

// ---- the entry marks -------------------------------------------------------
{
  const line = plan([
    [0, 10],
    [50, 10],
    [100, 10],
  ]);
  const o = opts({ rows: 1, cols: 2, overlap: 2 });
  const [left, right] = splitPieces(line, o);
  const h = o.markSize / 2;
  const pts = (p: typeof left) => p.stitches.filter((s) => (s.flags & FLAG.COMMANDS) === 0).map((s) => [s.x, s.y]);
  const has = (list: number[][], x: number, y: number) => list.some(([px, py]) => close(px, x) && close(py, y));
  // a piece's records are moved so its own entry mark is (0, 0)
  const rel = (from: typeof left, to: typeof left) => {
    const [ax, ay] = entryPoint(from.box, o);
    const [bx, by] = entryPoint(to.box, o);
    return [bx - ax, by - ay];
  };
  check(has(pts(left), -h, -h), "a piece sews its own entry mark: the square's corner");
  check(has(pts(left), 0, 0), "the cross of the mark reaches the entry point itself");
  const neighbour = rel(left, right);
  check(has(pts(left), neighbour[0] - h, neighbour[1] - h), "a piece sews the entry mark of the piece to its right");
  check(has(pts(left), neighbour[0], neighbour[1]), "and its cross as well");
  check(has(pts(right), -h, -h), "the next piece sews that same square as its own mark");
  // the cross is short stitches, not one long jump over the mark
  const arms = pts(left).filter(([x, y]) => Math.abs(y) < 0.01 && x > -4 && x < 4);
  check(arms.length >= 4, "the cross is sewn in short stitches");
}

// ---- the piece list, names and counts --------------------------------------
{
  const p = plan([
    [0, 0],
    [10, 10],
  ]);
  const boxes = splitBoxes(planBounds(p)!, opts());
  const counts = countsPerBox(p, boxes);
  check(counts.reduce((a, b) => a + b, 0) === 2, "the counts add up to the design's stitches");
  const pieces = splitPieces(p, opts());
  check(boxFileName("rose", pieces[3].box) === "rose_r2c2.dst", "a file name carries its row and column from 1");

  const text = sewOrderText("rose", pieces, opts(), "400 × 240 mm");
  check(text.includes("rose — 4 pieces (2 rows × 2 columns)"), "the sheet says how many pieces");
  check(text.includes("rose_r1c1.dst"), "the sheet lists every piece");
  check(text.includes("frame line last"), "the sheet says the frame line is sewn last");
  check(text.includes("Hoop: 400 × 240 mm"), "the sheet names the hoop");
}

if (failed) process.exitCode = 1;
else console.log("all passed");
