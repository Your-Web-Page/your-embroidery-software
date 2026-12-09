// One file per group (npm run test:match sections): the sections, their order,
// what is left out, and the file names.

import type { DesignObject, StitchDocument } from "../types";
import { designSections, fileSlug, sectionDoc, sectionFileBase, startAt } from "./sections";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};

const obj = (id: string, group?: string, visible = true): DesignObject =>
  ({
    id,
    name: id,
    thread: "t0",
    visible,
    locked: false,
    paths: [],
    stitch: { type: "fill" } as DesignObject["stitch"],
    trimAfter: false,
    stopAfter: false,
    group,
  }) as DesignObject;

const doc = {
  objects: [obj("a", "h1"), obj("b", "h2"), obj("c", "h1"), obj("d", undefined), obj("e", "inner")],
  groupNames: { h1: "Hoop 1 · top left", h2: "Hoop 2 · top right", inner: "Birds" },
  groupParents: { inner: "h2" },
} as unknown as StitchDocument;

const sections = designSections(doc);
check(sections.length === 3, `three sections: h1, h2 and the loose object (${sections.length})`);
check(sections[0].name === "Hoop 1 · top left" && sections[0].ids.join(",") === "a,c", "the first section is the first group in sewing order");
check(sections[1].name === "Hoop 2 · top right" && sections[1].ids.join(",") === "b,e", "a nested group's objects are part of the outer section");
check(sections[2].name === "Ungrouped" && sections[2].ids.join(",") === "d", "objects no group holds go last");

const two = designSections({ ...doc, objects: [obj("a", "h1"), obj("b", "h2")] } as StitchDocument);
check(two.length === 2 && !two.some((s) => s.name === "Ungrouped"), "nothing ungrouped, no ungrouped section");

const none = designSections({ ...doc, objects: [obj("a"), obj("b", undefined, false)] } as unknown as StitchDocument);
check(none.length === 0, "a design without groups has no sections");

const hidden = designSections({ ...doc, objects: [obj("a", "h1", false), obj("b", "h2")] } as unknown as StitchDocument);
check(hidden.length === 1 && hidden[0].ids.join(",") === "b", "a group with nothing visible is left out");

const unnamed = designSections({
  ...doc,
  objects: [obj("a", "g1"), obj("b", "g2")],
  groupNames: undefined,
  groupParents: undefined,
} as unknown as StitchDocument);
check(unnamed.length === 2 && unnamed.every((s) => s.name === "Group"), "unnamed groups get a plain name");

// the section's own document
const part = sectionDoc(doc, sections[0]);
check(part.objects.map((o) => o.id).join(",") === "a,c", "the section document holds its objects only");
check(part.groupNames === undefined && part.groupParents === undefined, "the section document has no groups");
check(doc.objects.length === 5, "the design is unchanged");
check(part.options === undefined || part.options.origin === undefined, "a design without crosshairs keeps its own origin");

// a section starts at its own start crosshair, the first thing it sews. The
// alignment crosshair in the gap is only for the laser. An ordinary design has
// no start crosshair, so its sections start as the origin says.
const line = (id: string, group: string, x: number, y: number, name = id): DesignObject =>
  ({
    ...obj(id, group),
    name,
    paths: [{ closed: false, nodes: [{ p: [x - 1, y] }, { p: [x + 1, y] }] }],
    stitch: { type: "running" } as DesignObject["stitch"],
  }) as DesignObject;
const split = {
  version: 1,
  name: "split",
  threads: [],
  hoop: { name: "200 × 200 mm", width: 200, height: 200 },
  options: { origin: [50, 50] },
  objects: [
    line("s1", "g1", 40, 40, "Start crosshair"),
    line("p1", "g1", 20, 20),
    line("a1", "g1", 38, 38, "Alignment crosshair"),
    line("s2", "g2", 62, 62, "Start crosshair"),
    line("p2", "g2", 80, 80),
    line("a2", "g2", 72, 72, "Alignment crosshair"),
  ],
  groupNames: { g1: "Hoop 1 · top left", g2: "Hoop 2 · bottom right" },
} as unknown as StitchDocument;
const splitSections = designSections(split);
const first = startAt(split, splitSections[0]);
check(first?.[0] === 40 && first?.[1] === 40, `the first hoop starts on its own start crosshair (${first})`);
const second = startAt(split, splitSections[1]);
check(second?.[0] === 62 && second?.[1] === 62, `the second hoop starts on its own start crosshair, not the gap (${second})`);
const secondDoc = sectionDoc(split, splitSections[1]);
check(secondDoc.options?.origin?.[0] === 62 && secondDoc.options?.origin?.[1] === 62, "its file's origin is that point, so the needle starts there");
check(secondDoc.objects.length === 3, "the file holds that section's objects only");
check(sectionDoc(split, splitSections[0]).options?.origin?.[0] === 40, "the first hoop's file starts on its start crosshair too");
check(startAt(doc, sections[1]) === null, "sections with no crosshairs start where the origin says");

// file names
check(fileSlug("Hoop 1 · top left") === "Hoop-1-top-left", `the section's name becomes a file name (${fileSlug("Hoop 1 · top left")})`);
check(fileSlug("Ünïcode & spaces") === "Unicode-spaces", "accents are folded and signs dropped");
check(fileSlug("") === "section", "an empty name still gives a file name");
check(sectionFileBase("My design", sections[0]) === "My design_Hoop-1-top-left", `design and section name join (${sectionFileBase("My design", sections[0])})`);

console.log(failed ? `\n${failed} failed` : "sections: all passed");
