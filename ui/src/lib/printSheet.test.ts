// Print sheet (npm run test:match): per-colour counts and estimates, and the
// pages the chosen layouts make.

import { FLAG, type PlanData } from "../types";
import { blockStats, CUT_OFFSET_MM, cutLinePath, duration, jobSeconds, planTiles, PRINT_DEFAULTS, sheetHtml } from "./printSheet";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${msg}`);
  if (!ok) failed++;
};

const recs: [number, number, number][] = [
  [0, 0, FLAG.JUMP],
  [0, 0, 0],
  [1, 0, 0],
  [2, 0, 0],
  [2, 0, FLAG.TRIM],
  [2, 0, FLAG.STOP],
  [5, 5, FLAG.JUMP],
  [5, 5, 0],
  [5, 5, FLAG.TRIM],
  [5, 5, FLAG.COLOR_CHANGE],
  [9, 9, FLAG.JUMP],
  [9, 9, 0],
  [10, 9, 0],
  [10, 9, FLAG.END],
];
const plan: PlanData = {
  coords: new Float32Array(recs.flatMap(([x, y]) => [x, y])),
  flags: new Uint8Array(recs.map((r) => r[2])),
  objects: new Uint32Array(recs.length),
  threads: [
    { id: "a", name: "Red <b>", color: "#ff0000", brand: "Madeira", code: "1147" },
    { id: "b", name: "White", color: "#ffffff", brand: "", code: "" },
  ],
  stats: {
    stitches: 6,
    jumps: 3,
    trims: 2,
    colorChanges: 1,
    stops: 1,
    width: 10,
    height: 9,
    threadM: 0.03,
    bobbinM: 0.02,
    seconds: 1,
    threadPerColorM: [0.02, 0.01],
    stitchesPerColor: [4, 2],
  },
};
const b = blockStats(plan);
check(b.length === 2, "two colour blocks");
check(b[0].stitches === 4 && b[0].trims === 2 && b[0].stops === 1, `block 1: ${b[0].stitches} stitches, ${b[0].trims} trims, ${b[0].stops} stops`);
check(b[1].stitches === 2 && b[1].trims === 0, "block 2");
const s = { ...PRINT_DEFAULTS, spm: 600, timeTrim: 10, timeColorChange: 30, timeAdditional: 60 };
// 6 stitches at 600 spm = 0.6 s, 2 trims = 20 s, 1 colour change = 30 s, + 60 s
check(Math.abs(jobSeconds(b, s) - 110.6) < 1e-9, `job time ${jobSeconds(b, s)}`);
check(duration(3725) === "1 h 02 min" && duration(75) === "1 min 15 s" && duration(9) === "9 s", "durations");

const cutPath = "M -10 -10 L 20 -10 L 20 19 L -10 19 Z";
const input = {
  name: "Rose",
  width: 10,
  height: 9,
  blocks: b,
  threadM: 0.03,
  bobbinM: 0.02,
  overview: "data:,",
  blockPictures: ["data:,", "data:,"],
  materials: [],
  cutPath,
};
const job = { title: "", client: "ACME & Co", purchaseOrder: "", notes: ["use the <b>red</b>", ""], date: new Date(2026, 0, 2) };
const html = sheetHtml(input, job, s);
check((html.match(/<section class="page/g) ?? []).length === 2, "operator overview and detailed view by default");
check(html.includes("ACME &amp; Co") && html.includes("use the &lt;b&gt;red&lt;/b&gt;") && html.includes("Red &lt;b&gt;"), "user text escaped");
check(html.includes("<h1>Rose</h1>"), "the design name as title");
const all = sheetHtml(input, job, {
  ...s,
  views: { clientOverview: true, clientDetailed: true, operatorOverview: true, operatorDetailed: true, pattern: true, actualSize: false, info: true },
});
check((all.match(/<section class="page/g) ?? []).length === 1 + 2 + 1 + 1 + 1 + 1, "every layout: one detailed page per colour");
check(all.includes("size: A4") || all.includes("size: letter"), "paper size");

// actual-size template: true size on the chosen paper, tiled with marks when it is too big
// A4 tile: 180 x 253 mm; overlap 5 mm gives 175 x 248 mm steps
const one = planTiles(100, 80, "a4", 5);
check(one.cols === 1 && one.rows === 1 && one.tiles.length === 1 && one.tileW === 180 && one.tileH === 253, "small design fits one A4 sheet");
const big = planTiles(400, 600, "a4", 5);
check(big.cols === 3 && big.rows === 3 && big.tiles.length === 9, `400 x 600 mm design: ${big.cols} x ${big.rows} sheets`);
check(big.tiles[4].sheet === 5 && big.tiles[4].x === 175 && big.tiles[4].y === 248, "tile positions and sheet numbers");
const flush = planTiles(400, 600, "a4", 0);
check(flush.cols === 3 && flush.rows === 3 && flush.tiles[1].x === 180, "no overlap: sheets step by the full tile size");
const a3 = planTiles(500, 400, "a3", 5);
check(a3.cols === 2 && a3.rows === 2, `A3 paper takes bigger sheets (${a3.cols} x ${a3.rows})`);
const onlyActual = {
  ...s,
  views: { clientOverview: false, clientDetailed: false, operatorOverview: false, operatorDetailed: false, pattern: false, actualSize: true, info: false },
};
const smallSheet = sheetHtml(input, job, { ...onlyActual, views: { ...onlyActual.views, actualSize: true }, actualMarks: true });
check((smallSheet.match(/class="page actual"/g) ?? []).length === 1, "small design: one actual-size page");
check(
  smallSheet.includes("Actual size (1:1)") && smallSheet.includes("width:10mm;height:9mm") && smallSheet.includes("50 mm scale check"),
  "true-size trade with scale check",
);
check(
  !smallSheet.includes('<i class="cutline') && !smallSheet.includes('<i class="align"') && smallSheet.includes('<i class="crop'),
  "small design: corners only, no tile cut lines",
);
check(
  smallSheet.includes('class="cutlines"') && smallSheet.includes(cutPath) && smallSheet.includes('class="centercross"'),
  "small design: contour cut line and a centre cross",
);
check(smallSheet.includes('class="aligngrid"') && smallSheet.includes("10 mm grid"), "actual-size sheets have a grid");
const actualGrid25 = sheetHtml(input, job, { ...onlyActual, alignGrid: 25 });
check(actualGrid25.includes("transparent 0.15mm 25mm") && actualGrid25.includes("25 mm grid"), "actual-size grid spacing can be changed");
const smallLayout = planTiles(10, 9, s.paper, 5);
const mm = (v: number) => String(+v.toFixed(3));
const offX = (smallLayout.tileW - 10) / 2;
const offY = (smallLayout.tileH - 9) / 2;
check(
  smallSheet.includes(`left:${mm(offX)}mm;top:${mm(offY)}mm;width:10mm;height:9mm`) &&
    smallSheet.includes(`left:${mm(offX + 5)}mm;top:${mm(offY + 4.5)}mm`),
  "cut line and cross sit on the design box",
);
check(all.includes('class="cutlines"') && all.includes(cutPath) && all.includes('class="centercross"'), "full page pattern: cut line and centre cross");
const sample = cutLinePath(
  [
    { closed: true, nodes: [{ p: [15, 20] }, { p: [25, 20] }, { p: [25, 30] }] },
    { closed: false, nodes: [{ p: [0, 0] }, { p: [1, 1] }] },
  ],
  10,
  15,
);
check(sample === "M 5 5 L 15 5 L 15 15 Z", `cut line path translated to the design box (${sample})`);
check(CUT_OFFSET_MM === 10, "cut line offset is 10 mm");
const bigInput = { ...input, width: 400, height: 600, actualPictures: Array.from({ length: 9 }, () => "data:,") };
const bigSheet = sheetHtml(bigInput, job, onlyActual);
check((bigSheet.match(/class="page actual"/g) ?? []).length === 9, "large design: nine actual-size pages");
check(bigSheet.includes("Sheet 5 of 9") && bigSheet.includes("Row 2, Column 2"), "every sheet is named with its row and column");
check(
  bigSheet.includes('<i class="cutline v"') && bigSheet.includes('<i class="cutline h"') && bigSheet.includes('<i class="align"'),
  "cut lines and join marks on tiled sheets",
);
check(bigSheet.includes('class="cutlines"') && bigSheet.includes(cutPath), "contour cut line on tiled sheets");
check(bigSheet.includes("Cut along the dashed lines"), "cutting hint in the footer");
const plainSheet = sheetHtml(bigInput, job, { ...onlyActual, actualMarks: false });
check(
  !plainSheet.includes('<i class="cutline') &&
    !plainSheet.includes('<i class="align"') &&
    !plainSheet.includes('<i class="crop') &&
    !plainSheet.includes('class="cutlines"') &&
    !plainSheet.includes('class="centercross"'),
  "marks can be switched off",
);

const gridClamp = sheetHtml(input, job, { ...onlyActual, alignGrid: 0 });
check(gridClamp.includes("transparent 0.15mm 1mm") && gridClamp.includes("1 mm grid"), "grid spacing is clamped to at least 1 mm");

if (failed) throw new Error(`${failed} print sheet check(s) failed`);
console.log("all passed");
