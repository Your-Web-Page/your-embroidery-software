// Leave the two big font libraries out of the app that Tauri builds.
//
// `tauri build` runs this right after `npm --prefix ui run build`
// (build.beforeBuildCommand in src-tauri/tauri.conf.json), then puts every file
// of ui/dist inside the executable. Two font folders are too big for that:
//
//   ui/public/fonts/windows   the Windows Fonts folder, about 665 MB
//                             (ui/scripts/bundle-system-fonts.mjs)
//   ui/public/fonts/google    the Google Fonts catalogue, about 1.4 GB
//                             (ui/scripts/download-google-fonts.mjs)
//
// Two gigabytes of assets make rustc ask for about 9 GB of memory while it
// compiles them into the app, so the build stops with a memory error ("memory
// allocation of 8973620827 bytes failed" on a GitHub Windows runner). Most
// Windows fonts may not be shipped to other people either: see the licence note
// in ui/scripts/bundle-system-fonts.mjs.
//
// The small font folders stay (Ink/Stitch and the three outline fonts beside the
// folders). `npm run build:web` and `npm --prefix ui run dev` keep every font, so
// the browser editor does not change.
//
//   YES_BUNDLE_FONTS=1 npx tauri build     keep them: a build for this PC only

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distFonts = path.join(root, "ui", "dist", "fonts");

if (process.env.YES_BUNDLE_FONTS === "1") {
  console.log("YES_BUNDLE_FONTS=1: every font folder stays in this build.");
  process.exit(0);
}

/** The font folders a Tauri build leaves out: about 2 GB together. */
const LEFT_OUT = ["windows", "google"];

for (const id of LEFT_OUT) {
  fs.rmSync(path.join(distFonts, id), { recursive: true, force: true });
}

// sets.json names the folders the Fonts dialog shows, so it names only the
// folders that are in the build. A folder that is not there reads as no fonts.
const setsFile = path.join(distFonts, "sets.json");
if (fs.existsSync(setsFile)) {
  const doc = JSON.parse(fs.readFileSync(setsFile, "utf8"));
  doc.sets = (doc.sets ?? []).filter((set) => !LEFT_OUT.includes(set.id));
  fs.writeFileSync(setsFile, `${JSON.stringify(doc, null, 1)}\n`);
}

console.log(`Left the ${LEFT_OUT.join(" and ")} font folders out of ui/dist (YES_BUNDLE_FONTS=1 keeps them).`);
