// The editor writes DST only. Every other supported machine format remains
// import-only, and the engine keeps its writers for its own round-trip tests.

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
check(ids.join(",") === "dst", "Export offers DST only");
check(DEFAULT_EXPORT_FORMAT === "dst", "DST is the only export format");
check(
  EXPORT_FORMAT === "dst" && EXPORT_FORMAT_LABEL === ".DST" && EXPORT_FORMAT_HINT === EXPORT_FORMATS[0].hint,
  "the DST constants come from the format table",
);
check(exportFormatInfo("pes").id === "dst", "another format name falls back to DST");
check(stitchFileName("design") === "design.dst", "the machine file is always .dst");
check(stitchFileName("design", "pes") === "design.dst", "a non-DST name is still written as .dst");
check(dstFileName("design") === "design.dst", "the DST helper writes DST");

// The constants could stay right while a dialog quietly used another path.
const root = existsSync("src/components/ExportDialog.tsx") ? "" : "ui/";
const src = (path: string) => readFileSync(`${root}${path}`, "utf8");
const dialog = src("src/components/ExportDialog.tsx");
check(!dialog.includes("EXPORT_FORMATS"), "the export dialog has no format list");
check(!dialog.includes("setFormat("), "the export dialog has no format chooser");
check(dialog.includes("writes DST only"), "the export dialog says DST is the only export");
check(dialog.includes("exportStitchFile(opts, fileName)"), "the export writes DST");
check(dialog.includes(".machineColors(doc, format)"), "the machine colours are DST's");
check(!dialog.includes("format={format}"), "Send to machine has no format choice");

const files = src("src/lib/exportFiles.ts");
check(files.includes('engine.exportStitch(doc, "dst", opts)'), "the export helper writes DST directly");
check(!files.includes("format: string"), "the export helper takes no format argument");
check(files.includes("stitchFileName(name)"), "the saved file name is always DST");
check(!files.includes("threadlist") && !files.includes("targetBytes"), "the export helpers only write design files");

const settings = src("src/components/SettingsDialog.tsx");
check(
  ["Editing", "Digitizer", "Files & data", "Keyboard"].every((label) => settings.includes(`label: "${label}"`)),
  "Preferences has its four tabs",
);
check(!settings.includes('label: "Appearance"'), "Preferences has no Appearance tab");
check(!settings.includes("Highlight colour"), "Preferences has no highlight colour choices");
check(settings.includes(">Theme<"), "Preferences keeps the theme switch");
check(!settings.includes('label: "Machine"') && !settings.includes('label: "Export"'), "Preferences has no Machine or Export tab");

const menu = src("src/components/menuModel.ts");
check(!menu.includes("Batch export formats"), "the multi-format batch export is gone");
check(menu.includes("DST stitch file"), "the export command names DST");
check(menu.includes("Import artwork or embroidery"), "importing other formats stays");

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
check(
  exportChecks({ ...base, format: "dst" }).some((c) => c.id === "nocolours"),
  "DST says it stores no colours",
);
check(
  exportChecks({ ...base, format: "pes" }).some((c) => c.id === "nocolours"),
  "a non-DST request is still treated as DST",
);

const cli = readFileSync(`${root}../crates/yes-cli/src/main.rs`, "utf8");
check(cli.includes('format == "dst" || format == "yes"'), "the command line writes DST and projects only");
check(!cli.includes("io::can_write(format)"), "the command line no longer writes every engine format");

const coreIo = readFileSync(`${root}../crates/yes-core/src/io.rs`, "utf8");
check(coreIo.includes("pub fn can_write"), "the engine has a write policy");
console.log("all passed");
