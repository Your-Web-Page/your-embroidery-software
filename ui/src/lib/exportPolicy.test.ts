// The editor has exactly one design export format. Imports are not part of
// this policy: the engine keeps reading every format it supports.

import { existsSync, readFileSync } from "node:fs";
import { EXPORT_FORMAT, EXPORT_FORMAT_HINT, EXPORT_FORMAT_LABEL, EXPORT_FORMAT_NOTE } from "./exportPolicy";

const check = (ok: boolean, name: string) => {
  if (!ok) throw new Error(name);
  console.log(`ok   ${name}`);
};

check(EXPORT_FORMAT === "dst", "the only export format is DST");
check(EXPORT_FORMAT_LABEL === ".DST", "the format label is .DST");
check(EXPORT_FORMAT_HINT.toLowerCase().includes("tajima"), "the label says whose format it is");
check(EXPORT_FORMAT_NOTE.includes("only export format"), "the note says DST is the only export format");
check(EXPORT_FORMAT_NOTE.includes("import"), "the note keeps the import promise");
for (const old of ["pes", "jef", "exp", "vp3", "xxx", "u01", "tbf", "sew", "svg", "yes", "png", "csv", "threadlist"])
  check(EXPORT_FORMAT !== old, `no ${old} export`);

// The constants could stay right while a dialog quietly grew another format.
// Check the real editor paths too; the test runs from ui/ (or the repo root).
const root = existsSync("src/components/ExportDialog.tsx") ? "" : "ui/";
const src = (path: string) => readFileSync(`${root}${path}`, "utf8");
const dialog = src("src/components/ExportDialog.tsx");
check(!/\bPES\b/.test(dialog) && !dialog.includes("png_") && !dialog.includes("setFmt("), "the export dialog has no other format controls");
check(dialog.includes("EXPORT_FORMAT") && dialog.includes("exportStitchFile"), "the export dialog uses the DST policy");
check(!dialog.includes(".dst"), "the export dialog takes the extension from the policy");
const group = src("src/components/GroupExportDialog.tsx");
check(!group.includes("engine.formats") && !group.includes("SelectBox"), "group export has no format chooser");
check(group.includes("EXPORT_FORMAT") && group.includes("exportSections"), "group export writes DST");
check(!group.includes("thread colours"), "group export does not claim DST keeps thread colours");
const lettering = src("src/components/LetteringTools.tsx");
check(!lettering.includes("QUICK_FORMATS") && !lettering.includes("state.formats"), "batch lettering has no format chooser");
const calibrate = src("src/components/CalibrateDialog.tsx");
check(calibrate.includes("engine.exportDst(swatch)"), "the calibration swatch is DST");
check(!calibrate.includes("setFmt(") && !calibrate.includes("engine.formats"), "calibration has no format chooser");
const menu = src("src/components/menuModel.ts");
check(!menu.includes("Export Ink/Stitch SVG"), "the SVG export command is gone");
check(!menu.includes("Export thread palette") && !menu.includes("Export thread list"), "thread list and palette exports are gone");
const files = src("src/lib/exportFiles.ts");
check(!files.includes("threadlist") && !files.includes("targetBytes"), "the export helpers only write design DSTs");
check(files.includes("engine.exportDst(") && !files.includes("engine.export("), "the export helper asks the engine for DST only");
const client = src("src/engine/client.ts");
check(client.includes("exportDst(") && !client.includes("  export(doc"), "the UI engine exposes DST only");
const cli = readFileSync(`${root}../crates/yes-cli/src/main.rs`, "utf8");
check(cli.includes("io::can_write(format)"), "the command line uses the engine's write policy");
check(!cli.includes('&& format != "json"'), "the command line does not write JSON");
const coreIo = readFileSync(`${root}../crates/yes-core/src/io.rs`, "utf8");
check(coreIo.includes('matches!(extension, "dst" | "yes")'), "the engine writes DST or a project");
check(coreIo.includes('let can_write = extension == "dst";'), "the engine advertises DST as its only machine writer");
console.log("all passed");
