// Export files: the chosen machine format for a design and one DST per group
// in a ZIP for shops. Other file kinds (projects, pictures, thread charts) are
// not design exports.
//
// One export writes one file, so the save dialog appears once. The thread list
// stays in the design: a format that keeps colours (PES, VP3, XXX, TBF) needs
// no other file, and DST stores none by design.

import { engine } from "../engine/client";
import { useStore } from "../store";
import type { ExportOptions, StitchDocument } from "../types";
import { saveFile } from "./platform";
import { uniqueNames, zip } from "./zip";
import { cleanFileName } from "./machines";
import { designSections, sectionDoc, sectionFileBase } from "./sections";
import { DEFAULT_EXPORT_FORMAT, dstFileName, exportFormatInfo, stitchFileName } from "./exportPolicy";

/** The bytes a machine file export writes for a whole design. */
export function stitchFileBytes(doc: StitchDocument, opts: ExportOptions, format: string = DEFAULT_EXPORT_FORMAT): Promise<Uint8Array> {
  return engine.exportStitch(doc, format, opts);
}

/** Save the design as a machine file: DST when no format is given. */
export async function exportStitchFile(opts: ExportOptions, name: string, format: string = DEFAULT_EXPORT_FORMAT) {
  const s = useStore.getState();
  const fmt = exportFormatInfo(format);
  const file = stitchFileName(name, format);
  try {
    const bytes = await stitchFileBytes(s.doc, opts, format);
    const path = await saveFile(file, bytes, [{ name: fmt.name, extensions: [fmt.ext] }]);
    if (path) s.toast(`Exported ${file}`, "success");
  } catch (e) {
    s.toast(`Export failed: ${(e as Error).message}`, "error");
  }
}

/** The ZIP's file name, as the group dialog shows it. */
export function sectionsZipName(name: string): string {
  return `${cleanFileName(name) || "design"}_groups.zip`;
}

/** One file per top-level group in a ZIP ("design_Hoop-1-top-left.dst"): the groups the design is organised in. The shop's files stay DST. */
export async function exportSections(name: string, opts: ExportOptions = {}) {
  const s = useStore.getState();
  const sections = designSections(s.doc);
  if (!sections.length) return s.toast("The design has no groups to export: group its objects first (Object ▸ Group)", "error");
  const count = sections.length;
  s.toast(`Exporting ${count} file${count === 1 ? "" : "s"}…`);
  try {
    const entries = [];
    // The dialog lists these same unique base names, so its preview matches the ZIP.
    const bases = uniqueNames(sections.map((section) => sectionFileBase(name, section)));
    for (let i = 0; i < sections.length; i++) {
      const bytes = await stitchFileBytes(sectionDoc(s.doc, sections[i]), opts);
      entries.push({ name: dstFileName(bases[i]), bytes });
    }
    const file = sectionsZipName(name);
    const path = await saveFile(file, zip(entries), [{ name: "ZIP archive", extensions: ["zip"] }]);
    if (path) s.toast(`Exported ${file} · ${count} file${count === 1 ? "" : "s"}`, "success");
  } catch (e) {
    s.toast(`Export failed: ${(e as Error).message}`, "error");
  }
}
