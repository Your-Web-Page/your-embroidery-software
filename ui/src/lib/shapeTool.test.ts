// The shapes the Shape tool draws (npm run test:match).

import { flattenSubPath } from "./bezier";
import { ellipsePath } from "./geometry";
import { SHAPE_KINDS, shapeName, shapeToolPath } from "./shapeOps";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};

const box = { x: 10, y: 20, w: 100, h: 80 };
const opts = (radius: number) => ({ radius, sides: 6, inner: 0.5 });

/** The box the shape's outline covers. */
function bounds(pts: [number, number][]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

check(SHAPE_KINDS.length === 25, "the tool offers every shape it draws");

// the shapes fitted from a sampled outline, not built from corners
const sampled = new Set(["ellipse", "squircle", "capsule", "arch", "leaf", "shield", "heart", "teardrop", "moon", "flower"]);

// a polygon or star is inscribed in the box: its corners stay on the box, its sides inside it
const inscribed = (kind: string) => kind === "polygon" || kind === "star";

for (const { kind, name } of SHAPE_KINDS) {
  const sp = shapeToolPath(kind, box, opts(0));
  check(sp.closed && sp.nodes.length >= 3, `${name}: a closed outline (${sp.nodes.length} points)`);
  const b = bounds(flattenSubPath(sp));
  check(b.x0 >= box.x - 0.6 && b.y0 >= box.y - 0.6 && b.x1 <= box.x + box.w + 0.6 && b.y1 <= box.y + box.h + 0.6, `${name}: stays in the box`);
  check(
    inscribed(kind)
      ? b.x1 - b.x0 >= box.w * 0.5 && b.y1 - b.y0 >= box.h * 0.5
      : Math.abs(b.x0 - box.x) < 0.6 && Math.abs(b.y0 - box.y) < 0.6 && Math.abs(b.x1 - (box.x + box.w)) < 0.6 && Math.abs(b.y1 - (box.y + box.h)) < 0.6,
    inscribed(kind) ? `${name}: covers the box it is dragged over` : `${name}: fills the box it is dragged over`,
  );
  // smooth shapes are fitted to a handful of curves, not sampled points
  if (sampled.has(kind)) check(sp.nodes.length < 60, `${name}: a few curves, not ${sp.nodes.length} points`);
}

// the ellipse is the Ellipse tool's own outline, not a fitted copy of it
const ellipse = shapeToolPath("ellipse", box, opts(0));
const ellipseRef = ellipsePath(box.x + box.w / 2, box.y + box.h / 2, box.w / 2, box.h / 2);
const sameHandle = (a?: [number, number], b?: [number, number]) => (a === undefined && b === undefined) || (!!a && !!b && a[0] === b[0] && a[1] === b[1]);
check(
  ellipse.nodes.length === ellipseRef.nodes.length &&
    ellipse.nodes.every(
      (n, k) =>
        n.p[0] === ellipseRef.nodes[k].p[0] &&
        n.p[1] === ellipseRef.nodes[k].p[1] &&
        sameHandle(n.i, ellipseRef.nodes[k].i) &&
        sameHandle(n.o, ellipseRef.nodes[k].o),
    ),
  "ellipse: exactly the four-curve outline the Ellipse tool draws",
);

// the sides choose the shape: polygon corners, star points, gear teeth and flower petals
check(shapeToolPath("polygon", box, { ...opts(0), sides: 8 }).nodes.length === 8, "8-gon: 8 corners");
check(shapeToolPath("star", box, opts(0)).nodes.length === 12, "6-point star: 12 corners");
check(shapeToolPath("gear", box, { ...opts(0), sides: 8 }).nodes.length === 32, "8-tooth gear: 4 corners a tooth");
check(shapeToolPath("cross", box, opts(0)).nodes.length === 12, "cross: 12 corners");
check(shapeToolPath("arrow", box, opts(0)).nodes.length === 7, "arrow: 7 corners");
check(shapeToolPath("lightning", box, opts(0)).nodes.length === 6, "lightning: 6 corners");
check(shapeToolPath("triangle", box, opts(0)).nodes.length === 3, "triangle: 3 corners");
check(shapeToolPath("diamond", box, opts(0)).nodes.length === 4, "diamond: 4 corners");
check(shapeToolPath("parallelogram", box, opts(0)).nodes.length === 4, "parallelogram: 4 corners");
check(shapeToolPath("trapezoid", box, opts(0)).nodes.length === 4, "trapezoid: 4 corners");
check(shapeToolPath("tag", box, opts(0)).nodes.length === 5, "tag: 5 corners");
check(shapeToolPath("chevron", box, opts(0)).nodes.length === 6, "chevron: 6 corners");
check(shapeToolPath("plaque", box, opts(0)).nodes.length === 8, "plaque: 8 corners");
check(shapeToolPath("banner", box, opts(0)).nodes.length === 10, "banner: 10 corners");

// rounded corners: curves at the corners (0 mm leaves them sharp)
const sharp = shapeToolPath("cross", box, opts(0));
const round = shapeToolPath("cross", box, opts(6));
check(!sharp.nodes.some((n) => n.i || n.o), "sharp cross: no curves");
check(
  round.nodes.some((n) => n.i || n.o),
  "rounded cross: curved corners",
);
const b = bounds(flattenSubPath(round));
check(b.x0 <= box.x + 0.6 && b.x1 >= box.x + box.w - 0.6, "rounded cross: the arms still reach the box");

check(shapeName("rect", 6) === "Rectangle", "rect: Rectangle");
check(shapeName("rect", 6, 4) === "Rounded rectangle", "rect with corners: Rounded rectangle");
check(shapeName("polygon", 7) === "7-gon", "polygon: 7-gon");
check(shapeName("star", 5) === "5-point star", "star: 5-point star");
check(shapeName("heart", 6) === "Heart", "heart: Heart");
check(shapeName("moon", 6) === "Crescent moon", "moon: Crescent moon");

console.log(failed ? `${failed} FAILED` : "all passed");
if (failed) throw new Error(`${failed} shape checks failed`);
