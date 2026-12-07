// The editor writes the machine formats the engine proves with a write → read
// round trip. DST is the default; imports stay broader than either list.

import { existsSync, readFileSync } from "node:fs";
import {
  DEFAULT_EXPORT_FORMAT,
  dstFileName,
  EXPORT_FORMAT,
  EXPORT_FORMAT_HINT,
  EXPORT_FORMAT_LABEL,
  EXPORT_FORMATS,
  exportFormatInfo,
  stitchFileName,
} from "./exportPolicy";
import { exportChecks, MACHINES } from "./machines";
import type { PlanStats } from "../types";

const check = (ok: boolean, name: string) => {
  if (!ok) throw new Error(name);
  console.log(`ok   ${name}`);
};

const ids = EXPORT_FORMATS.map((f) => f.id);
check(ids.join(",") === "dst,pes,pec,jef,exp,vp3,xxx,u01,tbf,sew", "Export offers DST, PES, PEC, JEF, EXP, VP3, XXX, U01, TBF and SEW");
check(DEFAULT_EXPORT_FORMAT === "dst", "DST is the default format");
check(
  EXPORT_FORMAT === "dst" && EXPORT_FORMAT_LABEL === ".DST" && EXPORT_FORMAT_HINT === EXPORT_FORMATS[0].hint,
  "the DST constants come from the format table",
);
check(new Set(ids).size === ids.length, "every format id is unique");
for (const f of EXPORT_FORMATS) {
  check(f.label === `.${f.ext.toUpperCase()}`, `${f.id}: the label is the extension`);
  check(f.name.length > 0 && f.hint.toLowerCase().includes(f.name.toLowerCase().split(" ")[0]), `${f.id}: the hint names the format`);
  const colour = f.note.toLowerCase();
  check(colour.includes("exact") || colour.includes("nearest") || colour.includes("no thread colours"), `${f.id}: the note says what the machine will show`);
  check(exportFormatInfo(f.id) === f, `${f.id}: lookup returns the entry`);
}
const everyId: string[] = ids;
check(!everyId.includes("svg") && !everyId.includes("yes"), "the machine export list holds no drawing or project format");
check(stitchFileName("design", "pes") === "design.pes", "a PES file name keeps its extension");
check(dstFileName("design") === "design.dst", "the DST helper still writes DST");
check(exportFormatInfo("nope").id === "dst", "an unknown format falls back to DST");

// The constants could stay right while a dialog quietly used another path.
// Check the real editor paths too; the test runs from ui/ (or the repo root).
const root = existsSync("src/components/ExportDialog.tsx") ? "" : "ui/";
const src = (path: string) => readFileSync(`${root}${path}`, "utf8");
const dialog = src("src/components/ExportDialog.tsx");
check(dialog.includes("EXPORT_FORMATS.map"), "the export dialog lists every format");
check(dialog.includes("setFormat(e.target.value as ExportFormat)"), "choosing a format updates the dialog");
check(dialog.includes("stitchFileName(fileName, format)"), "the export file name follows the chosen format");
check(dialog.includes("exportStitchFile(opts, fileName, format)"), "the export writes the chosen format");
check(dialog.includes(".machineColors(doc, format)"), "the machine colours are the chosen format's");
check(dialog.includes("format={format}"), "Send to machine sends the chosen format");
check(dialog.includes("{fmt.note}") && dialog.includes(".{fmt.ext}"), "the dialog shows the chosen format's note and extension");
check(!dialog.includes("EXPORT_FORMAT_LABEL") && !dialog.includes("EXPORT_FORMAT_NOTE"), "the dialog no longer uses the DST-only labels");

const files = src("src/lib/exportFiles.ts");
check(files.includes("engine.exportStitch(doc, format, opts)"), "the export helpers pass the format to the engine");
check(files.includes("format: string = DEFAULT_EXPORT_FORMAT"), "an unnamed export stays DST");
check(files.includes("stitchFileName(name, format)"), "the saved file name follows the format");
check(files.includes("stitchFileBytes(sectionDoc(s.doc, sections[i]), opts)") && files.includes("dstFileName(bases[i])"), "group export stays DST");
check(!files.includes("threadlist") && !files.includes("targetBytes"), "the export helpers only write design files");
check(!files.includes("engine.exportDst("), "the whole-design export no longer hard-codes DST");

const client = src("src/engine/client.ts");
check(client.includes('exportStitch(doc: StitchDocument, format = "dst"'), "the UI engine exposes a format argument");
check(client.includes("exportDst(doc: StitchDocument, opts: ExportOptions = {})"), "the DST wrapper stays for calibration and batches");
check(client.includes('machineColors(doc: StitchDocument, format = "dst"'), "machine colours take the format");

const worker = src("src/engine/worker.ts");
check(worker.includes("e.export(s(a, 0), s(a, 1), opt(a, 2))"), "the worker passes the format to wasm export");
check(worker.includes("e.machineColors(s(a, 0), s(a, 1), opt(a, 2))"), "the worker passes the format to machine colours");
check(!worker.includes("EXPORT_FORMAT"), "the worker has no hard-coded DST");

const group = src("src/components/GroupExportDialog.tsx");
check(!group.includes("EXPORT_FORMATS") && !group.includes("SelectBox"), "group export keeps its single shop format");
check(group.includes("EXPORT_FORMAT_LABEL") && group.includes("exportSections"), "group export writes DST");
check(!group.includes("thread colours"), "group export does not claim DST keeps thread colours");

const lettering = src("src/components/LetteringTools.tsx");
check(!lettering.includes("EXPORT_FORMATS") && !lettering.includes("state.formats"), "batch lettering stays DST");
check(lettering.includes("EXPORT_FORMAT_LABEL"), "batch lettering labels its files .DST");

const calibrate = src("src/components/CalibrateDialog.tsx");
check(calibrate.includes("engine.exportDst(swatch)"), "the calibration swatch is DST");
check(!calibrate.includes("EXPORT_FORMATS"), "calibration has no format chooser");

const settings = src("src/components/SettingsDialog.tsx");
check(settings.includes("EXPORT_FORMATS") && settings.includes("EXPORT_FORMAT_NOTE"), "Settings lists the exports and keeps the import promise");

// A plan still being made is not an empty design.
const pending = exportChecks({
  machine: MACHINES[0],
  frame: null,
  stats: null,
  hoop: { name: "test", width: 100, height: 100 },
  outsideHoop: false,
  planning: true,
});
check(pending.some((c) => c.id === "planning") && !pending.some((c) => c.id === "empty"), "a plan still being made says planning, not empty");

// Colour checks follow the format's own metadata: PES/JEF store a table colour,
// VP3/XXX/TBF the exact one, DST/EXP/U01 none.
const stats: PlanStats = {
  stitches: 10,
  jumps: 0,
  trims: 0,
  colorChanges: 1,
  stops: 0,
  width: 80,
  height: 80,
  threadM: 1,
  bobbinM: 1,
  seconds: 10,
  threadPerColorM: [1],
  stitchesPerColor: [10],
};
const base = { machine: MACHINES[0], frame: null, stats, hoop: { name: "test", width: 100, height: 100 }, outsideHoop: false };
const colourCheck = (format: string) => exportChecks({ ...base, format });
check(!colourCheck("pes").some((c) => c.id === "nocolours"), "PES does not claim it has no colours");
check(!colourCheck("vp3").some((c) => c.id === "nocolours"), "VP3 does not claim it has no colours");
check(
  colourCheck("dst").some((c) => c.id === "nocolours"),
  "DST says it stores no colours",
);

const menu = src("src/components/menuModel.ts");
check(!menu.includes("Export Ink/Stitch SVG"), "the SVG export command is gone");
check(!menu.includes("Export thread palette") && !menu.includes("Export thread list"), "thread list and palette exports are gone");

const cli = readFileSync(`${root}../crates/yes-cli/src/main.rs`, "utf8");
check(cli.includes("io::can_write(format)"), "the command line uses the engine's write policy");
check(!cli.includes('&& format != "json"'), "the command line does not write JSON");

const coreIo = readFileSync(`${root}../crates/yes-core/src/io.rs`, "utf8");
check(coreIo.includes("pub fn can_write"), "the engine has a write policy");
for (const ext of ["dst", "pes", "pec", "jef", "exp", "vp3", "xxx", "u01", "tbf", "sew"])
  check(coreIo.includes(`"${ext}"`), `the engine can write .${ext.toUpperCase()}`);
check(!coreIo.includes('let can_write = extension == "dst";'), "the engine no longer advertises DST alone");
console.log("all passed");
