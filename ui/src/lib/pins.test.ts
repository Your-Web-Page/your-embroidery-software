// Start and end pins: where they snap, and how they stay on an object that is
// released or edited (npm run test:match).

import type { DesignObject, StitchDocument, StitchParams, SubPath, Vec2 } from "../types";
import { releaseCompound } from "./pathOps";
import { followPins, keepPins, layerPins, setPins, snapPin } from "./pins";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  } else console.log("ok  ", msg);
};
const at = (p: Vec2 | undefined, q: Vec2, e = 1e-6) => !!p && Math.hypot(p[0] - q[0], p[1] - q[1]) < e;
const line = (pts: Vec2[], closed = false): SubPath => ({ closed, nodes: pts.map((p) => ({ p })) });
const obj = (paths: SubPath[], stitch: Partial<StitchParams> & { type: StitchParams["type"] }, pins: Partial<DesignObject> = {}): DesignObject =>
  ({ id: "o", name: "O", thread: "t", visible: true, locked: false, paths, stitch, trimAfter: false, stopAfter: false, ...pins }) as unknown as DesignObject;
const run = { type: "running" as const, length: 2.5 };

// a line: on it, at its nearest point; that near an end, on the end
const l = obj(
  [
    line([
      [0, 0],
      [30, 0],
    ]),
  ],
  run,
);
check(at(snapPin(l, [12, 4], "start"), [12, 0]), "a line's pin goes onto the line");
check(at(snapPin(l, [29, 1], "end"), [30, 0]), "near an end it goes on the end (sewn from there anyway)");
check(at(snapPin(l, [-5, -5]), [0, 0]), "beyond the line: its end");
// a line of two paths: the start on the first, the end on the last (as they are sewn)
const two = obj(
  [
    line([
      [0, 0],
      [30, 0],
    ]),
    line([
      [0, 10],
      [30, 10],
    ]),
  ],
  run,
);
check(at(snapPin(two, [15, 9], "start"), [15, 0]) && at(snapPin(two, [15, 1], "end"), [15, 10]), "start on the first path, end on the last");
// a motif is sewn from one of its ends
const motif = obj(
  [
    line([
      [0, 0],
      [30, 0],
    ]),
  ],
  { ...run, motif: { kind: "wave", size: 4 } } as never,
);
check(at(snapPin(motif, [12, 3], "start"), [0, 0]), "a motif's pin goes to its nearer end");
// a fill: anywhere inside, onto the edge from outside
const sq = obj(
  [
    line(
      [
        [0, 0],
        [20, 0],
        [20, 20],
        [0, 20],
      ],
      true,
    ),
  ],
  { type: "fill" },
);
check(at(snapPin(sq, [5, 6]), [5, 6]), "inside a fill it stays");
check(at(snapPin(sq, [25, 6]), [20, 6]), "outside a fill: onto its edge");
// a satin from a centre line: inside the column
const sat = obj(
  [
    line([
      [0, 0],
      [30, 0],
    ]),
  ],
  { type: "satin", width: 4 } as never,
);
check(at(snapPin(sat, [10, 1]), [10, 1]) && at(snapPin(sat, [10, 8]), [10, 2], 1e-3), "a satin's pin stays in its column");

const pinned = obj(
  [
    line([
      [0, 0],
      [30, 0],
    ]),
  ],
  run,
  { start: [5, 0], end: [25, 0] },
);
const far = keepPins({ start: [100, 100] }, [l]);
check(!far[0].start && !far[0].end, "a pin far from every piece is let go");
const near = keepPins({ start: [12, 1.5] }, [l]);
check(at(near[0].start, [12, 0]), "a pin near a piece goes onto it");
const doc = (o: DesignObject): StitchDocument => ({ objects: [o] }) as unknown as StitchDocument;
const comp = obj(
  [
    line([
      [0, 0],
      [30, 0],
    ]),
    line([
      [0, 10],
      [30, 10],
    ]),
  ],
  run,
  { start: [3, 10] },
);
const rel = releaseCompound(doc(comp), ["o"]).doc.objects;
check(rel.length === 2 && !rel[0].start && at(rel[1].start, [3, 10]), "released paths: the start goes with the path it is on");

// a node edit: a pin on the line stays on it; one placed beside it stays put
const edited = {
  ...pinned,
  paths: [
    line([
      [0, 0],
      [30, 6],
    ]),
  ],
};
const after = followPins(doc(edited), doc(pinned)).objects[0];
const onEdited = (p: Vec2 | undefined) => !!p && Math.abs(p[1] - p[0] / 5) < 1e-6;
check(onEdited(after.start) && onEdited(after.end) && after.start![0] < 6 && after.end![0] > 23, "pins on the line follow it");
const beside = { ...pinned, start: [10, 3] as Vec2 };
check(at(followPins(doc({ ...beside, paths: edited.paths }), doc(beside)).objects[0].start, [10, 3]), "a pin beside the line stays");
check(followPins(doc(pinned), doc(pinned)) !== null, "nothing edited: nothing changes");

// colour layers (gradient, tartan): the set begins at the first layer's start and ends at the last one's end
const [S, E, M]: Vec2[] = [
  [1, 1],
  [9, 9],
  [5, 5],
];
const made = [0, 1].map((i) => layerPins([{ start: S, end: E }], i, 2));
check(at(made[0].start, S) && !made[0].end && !made[1].start && at(made[1].end, E), "made from one shape: its start on the first layer, its end on the last");
const three = [0, 1, 2].map((i) => layerPins([{ start: S }, { end: M }, { end: E }], i, 3));
check(at(three[1].end, M) && at(three[2].end, E), "remade with as many layers: each keeps its own");
const more = [0, 1, 2, 3].map((i) => layerPins([{ start: S }, { end: E }], i, 4));
check(!more[1].end && at(more[3].end, E), "a colour added: the end goes to the new last layer");
check(at(layerPins([{ start: S }, { end: M }, { end: E }], 1, 2).end, E), "a colour removed: the set's end on the layer now last");
const back = setPins([{ start: S }, {}, { end: E }]);
check(at(back.start, S) && at(back.end, E), "back to one fill: the set's start and end");

console.log(failed ? `${failed} FAILED` : "all passed");
if (failed) throw new Error(`${failed} pin checks failed`);
