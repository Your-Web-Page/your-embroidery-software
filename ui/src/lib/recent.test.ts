// Recent designs on the start screen: one row per design, the newest first,
// a cap, dirty recovery, the storage budget and how long ago it was used
// (npm run test:match recent).

import type { StitchDocument } from "../types";
import { fitRecent, MAX_RECENT, mergeRecent, recentWhen, sameDesign, type RecentDesign } from "./recent";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  } else console.log("ok  ", msg);
};
const doc = (name: string, objects = 1) => ({ name, objects: Array.from({ length: objects }, (_, i) => ({ id: `o${i}` })) }) as unknown as StitchDocument;

let list: RecentDesign[] = [];
list = mergeRecent(list, doc("One"), "/one.yes", 1_000, "id-one");
check(list.length === 1 && list[0].id === "id-one" && list[0].filePath === "/one.yes", "a design is remembered with its file");
list = mergeRecent(list, doc("Two"), null, 2_000);
check(list.length === 2 && list[0].doc.name === "Two" && list[0].filePath === null, "a new design goes first; an unsaved one has no path");
list = mergeRecent(list, doc("One renamed"), "/one.yes", 3_000);
check(list.length === 2 && list[0].id === "id-one" && list[0].doc.name === "One renamed", "the same file updates its row instead of adding one");
list = mergeRecent(list, doc("Two"), "/two.yes", 5_000, undefined, false, true);
check(list.length === 2 && list[0].filePath === "/two.yes", "saving an unsaved design gives its row the path");
list = mergeRecent(list, doc("Dirty design"), "/dirty.yes", 5_500, undefined, true);
check(list[0].dirty, "a design closed with unsaved changes keeps that state");
list = mergeRecent(list, doc("Dirty design"), "/dirty.yes", 5_600);
check(!list[0].dirty, "saving it clears the unsaved state");
const emptyBefore = list.length;
list = mergeRecent(list, doc("Empty", 0), null, 6_000);
check(list.length === emptyBefore, "an empty design with no file is not remembered");
list = mergeRecent(list, doc("Empty", 0), "/empty.yes", 6_100);
check(list.length === emptyBefore + 1 && list[0].filePath === "/empty.yes", "an empty design saved to a file is remembered");
const dirtyEmpty = mergeRecent([], doc("Empty draft", 0), null, 6_200, undefined, true);
check(dirtyEmpty.length === 1 && dirtyEmpty[0].dirty, "an empty design with unsaved changes is remembered");
for (let i = 0; i < MAX_RECENT + 3; i++) list = mergeRecent(list, doc(`Design ${i}`), `/d${i}.yes`, 10_000 + i);
check(list.length === MAX_RECENT && list[0].doc.name === `Design ${MAX_RECENT + 2}`, "the list keeps the newest designs and drops the rest");

check(sameDesign({ name: "A", filePath: "/a.yes" }, { name: "B", filePath: "/a.yes" }), "the same file matches by path");
check(sameDesign({ name: "A", filePath: null }, { name: "A", filePath: null }), "two unsaved designs match by name");
check(!sameDesign({ name: "A", filePath: null }, { name: "A", filePath: "/a.yes" }), "an unsaved design never matches a saved file");
check(!sameDesign({ name: "A", filePath: "/a.yes" }, { name: "A", filePath: "/b.yes" }), "two files with the same name stay apart");

// A saved file called Logo and a separate unsaved Logo are two designs: the
// pathless one must not take the saved file's path.
const savedLogo = mergeRecent([], doc("Logo"), "/saved/logo.yes", 1_000, "saved-logo");
const looseLogo = mergeRecent(savedLogo, doc("Logo"), null, 2_000, "loose-logo");
check(
  looseLogo.length === 2 && looseLogo[0].filePath === null && looseLogo[1].filePath === "/saved/logo.yes",
  "an unsaved design with a saved design's name stays separate",
);
const savedLoose = mergeRecent(looseLogo, doc("Logo"), "/new/logo.yes", 3_000, undefined, false, true);
check(
  savedLoose.length === 2 && savedLoose[0].filePath === "/new/logo.yes" && savedLoose[1].filePath === "/saved/logo.yes",
  "saving the unsaved design adopts its own row, not the other file",
);
const owned = mergeRecent([], doc("Old name"), null, 1_000, "owned");
check(owned.length === 1 && owned[0].id === "owned", "a tab gets its own row id");
const renamedOwned = mergeRecent(owned, doc("New name"), null, 2_000, undefined, false, false, "owned");
check(renamedOwned.length === 1 && renamedOwned[0].id === "owned" && renamedOwned[0].doc.name === "New name", "a tab's own row follows its name");
const forcedNew = mergeRecent(owned, doc("Old name"), null, 3_000, undefined, false, false, null);
check(forcedNew.length === 2 && forcedNew[1].id === "owned", "a rowless tab never takes a same-name row");

const withPicture = (name: string, at: number): RecentDesign => ({
  id: `id-${name}`,
  filePath: null,
  dirty: false,
  savedAt: at,
  doc: {
    name,
    objects: [{ id: name }],
    threads: [],
    references: [{ id: "pic", name: "picture.png", data: "x".repeat(400) }],
  } as unknown as StitchDocument,
});
const pictured = [withPicture("Newest", 2), withPicture("Older", 1)];
const bothBudget = JSON.stringify(pictured).length + 10;
const bothFit = fitRecent(pictured, bothBudget);
check(bothFit.length === 2, "the budget keeps both complete rows");
const tightBudget = JSON.stringify([pictured[0]]).length + 10;
const fitted = fitRecent(pictured, tightBudget);
check(fitted.length === 1 && fitted[0].doc.name === "Newest", "a tight budget drops the oldest design whole");
check(!!fitted[0].doc.references?.length, "the newest keeps its picture");
const smallest = fitRecent(pictured, 1);
check(smallest.length === 1 && smallest[0].doc.name === "Newest", "a tiny budget still keeps the newest design");
check(!!smallest[0].doc.references?.length, "even a tiny budget keeps the newest design whole");

check(recentWhen(10_000, 10_000) === "just now", "under a minute: just now");
check(recentWhen(10_000, 10_000 + 5 * 60_000) === "5 min ago", "minutes");
check(recentWhen(10_000, 10_000 + 2 * 3_600_000) === "2 hours ago", "hours");
check(recentWhen(10_000, 10_000 + 24 * 3_600_000) === "yesterday", "yesterday");

console.log(failed ? `${failed} FAILED` : "all passed");
if (failed) throw new Error(`${failed} recent design checks failed`);
