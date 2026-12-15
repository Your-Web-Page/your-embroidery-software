// Break apart: converted outline-font letters, editable lettering, groups,
// multi-part shapes and pins (npm run test:match breakApart).

import type { DesignObject, StitchDocument, SubPath, Vec2 } from "../types";
import { breakApartDoc } from "./breakApart";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  } else console.log("ok  ", msg);
};

const square = (x: number, y: number, s = 2): SubPath => ({
  closed: true,
  nodes: [{ p: [x, y] }, { p: [x + s, y] }, { p: [x + s, y + s] }, { p: [x, y + s] }],
});
const line = (pts: Vec2[]): SubPath => ({ closed: false, nodes: pts.map((p) => ({ p })) });
const obj = (id: string, extra: Partial<DesignObject> = {}): DesignObject =>
  ({
    id,
    name: id,
    thread: "t",
    visible: true,
    locked: false,
    paths: [square(0, 0)],
    stitch: { type: "fill" },
    trimAfter: false,
    stopAfter: false,
    ...extra,
  }) as unknown as DesignObject;
const doc = (objects: DesignObject[]): StitchDocument => ({ objects }) as unknown as StitchDocument;

async function main() {
  // Converted Google Font text: one shape per letter, dots and holes stay with their letter.
  {
    const i = obj("letters", {
      name: "Hello (fill)",
      paths: [square(0, 0), square(0.6, 0.6, 0.5), square(10, 0)],
      textGlyphs: [
        { name: "i", paths: [0, 1] },
        { name: "o", paths: [2] },
      ],
      start: [0.2, 0.2],
      end: [10.2, 0.2],
    });
    const r = await breakApartDoc(doc([i]), ["letters"]);
    check(r.changed === 1 && r.made === 2, "converted outline lettering splits into one piece per letter");
    check(r.doc.objects.length === 2, "two letters give two objects");
    const first = r.doc.objects.find((o) => o.name === "Hello · i");
    const second = r.doc.objects.find((o) => o.name === "Hello · o");
    check(!!first && !!second, "letters are named for their character");
    check(first?.paths.length === 2 && second?.paths.length === 1, "the dot stays with its letter");
    check(
      r.doc.objects.every((o) => !o.textGlyphs && !o.text && !o.group),
      "letters are plain, ungrouped shapes",
    );
    check(!!first?.start && !first?.end && !!second?.end && !second?.start, "start and end pins follow their letters");
    check(r.ids.length === 2 && r.ids.includes(first!.id) && r.ids.includes(second!.id), "the new letters are selected");
  }

  // Editable outline lettering breaks into letters straight away.
  {
    const t = obj("t", {
      name: "Hi (fill)",
      paths: [square(0, 0), square(10, 0)],
      textGlyphs: [
        { name: "H", paths: [0] },
        { name: "i", paths: [1] },
      ],
      text: { content: "Hi", group: "tg", font: "google:x", size: 10 } as never,
    });
    const r = await breakApartDoc(doc([t]), ["t"]);
    check(r.changed === 1 && r.made === 2, "editable outline lettering splits per letter");
    check(r.doc.objects.length === 2 && r.doc.objects.every((o) => !o.text && !o.textGlyphs), "the split letters are shapes");
    check(
      r.doc.objects.every((o) => o.name !== "Hi (fill)"),
      "letter shapes get letter names",
    );
  }

  // Editable embroidery lettering sharing a text group breaks as one item.
  {
    const a = obj("a", { name: "A", text: { content: "AB", group: "tg", font: "emb:x", size: 10 } as never });
    const b = obj("b", { name: "B", text: { content: "AB", group: "tg", font: "emb:x", size: 10 } as never });
    const r = await breakApartDoc(doc([a, b]), ["a"], async () => null);
    check(r.changed === 2 && r.made === 2, "all letters of an editable lettering convert together");
    check(r.doc.objects.length === 2 && r.doc.objects.every((o) => !o.text), "selecting one lettering object converts the whole lettering");
    check(r.doc.objects.some((o) => o.id === "a") && r.doc.objects.some((o) => o.id === "b"), "converted lettering keeps its object ids");
  }

  // A single letter with a dot is already one piece: it is not split further.
  {
    const i = obj("i", {
      name: "i (fill)",
      paths: [square(0, 0), square(0.6, 0.6, 0.5)],
      textGlyphs: [{ name: "i", paths: [0, 1] }],
    });
    let called = false;
    const r = await breakApartDoc(doc([i]), ["i"], async () => {
      called = true;
      return null;
    });
    check(!r.changed && !called, "a single converted letter with a dot stays one piece");
  }

  // A multi-part shape splits, leaves its group, and the group cleans up.
  {
    const a = obj("a", { name: "Pair", group: "g", paths: [square(0, 0), square(10, 0)] });
    const b = obj("b", { name: "Other", group: "g", paths: [square(20, 0)] });
    const split = async (o: DesignObject): Promise<DesignObject[]> => [
      { ...o, id: "p1", paths: [o.paths[0]], group: o.group },
      { ...o, id: "p2", paths: [o.paths[1]], group: o.group },
    ];
    const r = await breakApartDoc(doc([a, b]), ["a"], split);
    check(r.changed === 1 && r.made === 2, "a multi-part shape splits into its parts");
    check(r.doc.objects.length === 3 && r.doc.objects.some((o) => o.id === "b"), "the other object stays");
    check(
      r.doc.objects.every((o) => !o.group),
      "the split parts and the lone group member leave the group",
    );
    check(r.ids.join(",") === "p1,p2", "only the split parts are selected");
  }

  // A grouped single shape breaks out of its group.
  {
    const a = obj("a", { group: "g" });
    const b = obj("b", { group: "g" });
    const r = await breakApartDoc(doc([a, b]), ["a"], async () => null);
    check(r.changed === 1 && r.made === 1 && r.converted === 0, "a grouped single shape is released from its group");
    check(
      r.doc.objects.every((o) => !o.group),
      "lone groups dissolve after releasing an object",
    );
  }

  // An embroidery letter with several paths is still one letter: no inside-letter split.
  {
    const a = obj("a", {
      name: "A",
      paths: [
        line([
          [0, 0],
          [1, 0],
        ]),
        line([
          [2, 0],
          [3, 0],
        ]),
      ],
      stitch: { type: "running" } as never,
      text: { content: "A", group: "tg", font: "emb:test", size: 10 } as never,
    });
    let called = false;
    const r = await breakApartDoc(doc([a]), ["a"], async () => {
      called = true;
      return null;
    });
    check(
      r.changed === 1 && r.made === 1 && !called && r.doc.objects[0].paths.length === 2 && !r.doc.objects[0].text,
      "a multi-path embroidery letter converts without splitting inside the letter",
    );
  }

  // Gradient, tartan and colour-blend layers stay with their shared shape.
  {
    const grad = { group: "g", layer: 0, angle: 0, from: [0, 0], to: [1, 0], stops: [] } as never;
    const a = obj("a", {
      name: "Gradient · colour 1",
      group: "g",
      paths: [square(0, 0), square(10, 0)],
      stitch: { type: "fill", gradient: grad } as never,
      textGlyphs: [
        { name: "A", paths: [0] },
        { name: "B", paths: [1] },
      ],
    });
    const b = obj("b", {
      name: "Gradient · colour 2",
      group: "g",
      paths: [square(0, 0), square(10, 0)],
      stitch: { type: "fill", gradient: grad } as never,
    });
    const r = await breakApartDoc(doc([a, b]), ["a"], async () => null);
    check(r.changed === 0 && r.skipped === 1 && !!r.error, "a gradient layer is refused with a clear message");
    check(r.doc.objects[0] === a && r.doc.objects[1] === b && r.doc.objects[0].group === "g", "the gradient group is left intact");
  }

  // Malformed saved glyph metadata falls back instead of throwing.
  {
    const a = obj("a", {
      name: "Bad (fill)",
      paths: [square(0, 0), square(10, 0)],
      textGlyphs: [null] as never,
    });
    const split = async (o: DesignObject): Promise<DesignObject[]> => [
      { ...o, id: "m1", paths: [o.paths[0]], textGlyphs: undefined },
      { ...o, id: "m2", paths: [o.paths[1]], textGlyphs: undefined },
    ];
    const r = await breakApartDoc(doc([a]), ["a"], split);
    check(r.made === 2 && r.doc.objects.every((o) => !o.textGlyphs), "malformed letter metadata falls back to geometric splitting");
  }

  // Stale glyph metadata falls back to splitting by outlines.
  {
    const a = obj("a", {
      name: "Old (fill)",
      paths: [square(0, 0), square(10, 0)],
      textGlyphs: [{ name: "x", paths: [0, 99] }],
    });
    const split = async (o: DesignObject): Promise<DesignObject[]> => [
      { ...o, id: "q1", paths: [o.paths[0]], textGlyphs: undefined, group: undefined },
      { ...o, id: "q2", paths: [o.paths[1]], textGlyphs: undefined, group: undefined },
    ];
    const r = await breakApartDoc(doc([a]), ["a"], split);
    check(r.made === 2 && r.doc.objects.every((o) => !o.textGlyphs), "stale outline metadata falls back to geometric splitting");
  }

  // A running line made of separate paths splits without the engine.
  {
    const l = obj("l", {
      name: "Lines",
      paths: [
        line([
          [0, 0],
          [1, 0],
        ]),
        line([
          [2, 0],
          [3, 0],
        ]),
      ],
      stitch: { type: "running" } as never,
    });
    const r = await breakApartDoc(doc([l]), ["l"]);
    check(r.made === 2 && r.doc.objects.every((o) => o.paths.length === 1), "a line made of several paths splits into separate lines");
    check(r.doc.objects.map((o) => o.name).join(",") === "Lines 1,Lines 2", "split lines are numbered");
  }

  // Already one piece and locked objects.
  {
    const one = obj("one");
    const r = await breakApartDoc(doc([one]), ["one"], async () => null);
    check(!r.changed && !r.error && r.doc.objects[0] === one, "a single shape is already one piece");
    const locked = obj("locked", { locked: true });
    const l = await breakApartDoc(doc([locked]), ["locked"], async () => null);
    check(!!l.error && l.doc.objects[0] === locked, "a locked item is not changed and says why");
  }

  if (failed) {
    console.error(`${failed} break-apart check${failed === 1 ? "" : "s"} failed`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
