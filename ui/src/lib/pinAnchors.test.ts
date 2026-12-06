// Start and end on the selection's box (npm run test:match pinAnchors): the
// nine anchors, which one a pin is at, and where a hand-dragged pin lands.

import type { DesignObject, Vec2 } from "../types";
import { anchorIn, anchorOf, PIN_ANCHORS, snapPin } from "./pins";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};
const same = (a: Vec2 | null, b: Vec2, tol = 0.01) => !!a && Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol;

const box = { x: 20, y: 20, w: 40, h: 40 };
/** The whole selection: wider than the object inside it, as a group is. */
const group = { x: 0, y: 0, w: 200, h: 100 };

const quad = (x: number, y: number, w: number, h: number): DesignObject["paths"] => [
  {
    closed: true,
    nodes: [{ p: [x, y] }, { p: [x + w, y] }, { p: [x + w, y + h] }, { p: [x, y + h] }],
  },
];

const obj = (id: string, paths: DesignObject["paths"], stitch: DesignObject["stitch"]): DesignObject =>
  ({ id, name: id, thread: "t0", visible: true, locked: false, paths, stitch }) as DesignObject;

const fill = obj("fill", quad(20, 20, 40, 40), { type: "fill", method: "tatami", angle: 0, rowSpacing: 0.4 } as DesignObject["stitch"]);

// the nine places, on a box
const at = (anchor: (typeof PIN_ANCHORS)[number]["id"]) => anchorIn(box, anchor);
check(anchorIn(box, "center")[0] === 40 && anchorIn(box, "center")[1] === 40, "centre is the middle");
check(same(at("top-left"), [20, 20]), "top left is the corner");
check(same(at("top"), [40, 20]), "top centre is the middle of the top");
check(same(at("top-right"), [60, 20]), "top right is the corner");
check(same(at("left"), [20, 40]), "left centre is the middle of the left side");
check(same(at("right"), [60, 40]), "right centre is the middle of the right side");
check(same(at("bottom-left"), [20, 60]), "bottom left is the corner");
check(same(at("bottom"), [40, 60]), "bottom centre is the middle of the bottom");
check(same(at("bottom-right"), [60, 60]), "bottom right is the corner");
check(PIN_ANCHORS.length === 9, `nine places (${PIN_ANCHORS.length})`);
check(new Set(PIN_ANCHORS.map((a) => a.id)).size === 9, "each place once");
check(
  PIN_ANCHORS.every((a) => !!a.label),
  "each place has a name",
);

// the pin of a place is that place, on the object or away from it: the machine
// goes to it and on to the stitching (crates/yes/src/assemble.rs)
check(same(anchorIn(group, "center"), [100, 50]), "the selection's centre, though the object is elsewhere");
check(same(anchorIn(group, "top-left"), [0, 0]), "the selection's top left");
check(same(anchorIn(group, "bottom-right"), [200, 100]), "the selection's bottom right");

// which place a pin is at
check(anchorOf(anchorIn(group, "center"), group) === "center", "a pin at the selection's centre reads as the centre");
check(anchorOf(anchorIn(box, "bottom-right"), box) === "bottom-right", "a pin at a box's bottom right reads as that");
check(anchorOf(anchorIn(group, "top"), group) === "top", "a pin at the top of the selection");
check(anchorOf([33, 33], group) === null, "a pin placed by hand elsewhere reads as none of them");
check(anchorOf(undefined, group) === null, "an automatic pin reads as none of them");
// Export stores the picker's point rounded to two decimals and lights it again
check(
  PIN_ANCHORS.every((a) => {
    const p = anchorIn(group, a.id);
    return anchorOf([+p[0].toFixed(2), +p[1].toFixed(2)], group) === a.id;
  }),
  "each place is recognised after rounding to two decimals",
);

// a pin dropped on the canvas still lands on what it stitches
check(same(snapPin(fill, [100, 50], "start"), [60, 50]), "a pin dragged outside a fill lands on its edge");
check(same(snapPin(fill, [30, 30], "start"), [30, 30]), "a pin inside a fill stays where it is put");
check(same(snapPin(fill, [21, 21], "end"), [21, 21]), "a corner of a fill is kept for the end");

console.log(failed ? `${failed} FAILED` : "all passed");
if (failed) throw new Error(`${failed} pin anchor checks failed`);
