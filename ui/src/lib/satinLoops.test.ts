// Satin on shapes with loops (npm run test:match): switching a non-satin shape
// with more than one path, at least one a closed loop, to a satin style gives
// one band per path, so two loops sew as two borders instead of one satin
// column between them. Real satin columns and two open lines keep their rails.

import type { DesignObject, StitchParams, SubPath } from "../types";
import { defaultSatin, defaultStitch, restyledSatin, satinBandsPerOutline } from "./geometry";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${msg}`);
  if (!ok) failed++;
};
const loop = (r: number): SubPath => ({
  closed: true,
  nodes: [0, 90, 180, 270].map((deg) => ({ p: [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)] as [number, number] })),
});
const open = (): SubPath => ({ closed: false, nodes: [{ p: [0, 0] }, { p: [20, 0] }] });
const obj = (type: StitchParams["type"], paths: SubPath[], extra: Partial<StitchParams> = {}): DesignObject =>
  ({
    id: "o",
    name: "o",
    thread: "t",
    visible: true,
    locked: false,
    paths,
    stitch: { ...(type === "satin" ? { type, ...defaultSatin() } : defaultStitch(type)), ...extra },
    trimAfter: false,
    stopAfter: false,
  }) as DesignObject;
const restyle = (o: DesignObject) => restyledSatin(o, { type: "satin", ...defaultSatin(), method: "satin", spacing: 0.4 } as StitchParams);
const banded = (st: StitchParams) => st.type === "satin" && st.multi === true;

// a ring (outer edge and hole) or two loops side by side
const ring = restyle(obj("fill", [loop(20), loop(10)]));
check(banded(ring), "two loops: one band per path");
check(satinBandsPerOutline({ ...obj("satin", [loop(20), loop(10)]), stitch: ring }), "two loops: Thickness, not Column width");
check(banded(restyle(obj("running", [loop(10), loop(10)]))), "two loops side by side: one band per path");
check(banded(restyle(obj("fill", [loop(20), loop(10), loop(4)]))), "three loops: one band per path");
check(banded(restyle(obj("fill", [loop(20), open()]))), "a loop and an open line: one band per path");
// a single loop is a centre-line band as before; an empty sub-path does not count
const one = restyle(obj("fill", [loop(20), { closed: false, nodes: [] }]));
check(one.type === "satin" && !one.multi, "one loop and an empty sub-path: one centre line");
// two open lines stay two rails, as before
const lines = restyle(obj("running", [open(), open()]));
check(lines.type === "satin" && !lines.multi, "two open lines stay two rails");
// a real satin column stays two rails (an imported satin ring or band)
const column = obj("satin", [loop(20), loop(10)], { multi: false });
check(!banded(restyle(column)), "an existing two-rail satin keeps its rails");
const multi = obj("satin", [loop(20), loop(10)], { multi: true });
check(restyledSatin(multi, multi.stitch) === multi.stitch, "an existing band-per-outline satin keeps multi");

if (failed) throw new Error(`${failed} satin loop check(s) failed`);
