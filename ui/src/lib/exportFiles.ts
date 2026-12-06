// Export files: DST for every design and one DST per group in a ZIP. Other
// file kinds (projects, pictures, thread charts) are not design exports.

import { engine } from "../engine/client";
import { useStore } from "../store";
import type { ExportOptions, StitchDocument } from "../types";
import { saveFile } from "./platform";
import { uniqueNames, zip } from "./zip";
import { cleanFileName } from "./machines";
import { designSections, sectionDoc, sectionFileBase } from "./sections";
import { dstFileName, EXPORT_FORMAT } from "./exportPolicy";

/** The bytes a machine file export writes for a whole design. */
export function stitchFileBytes(doc: StitchDocument, opts: ExportOptions): Promise<Uint8Array> {
  return engine.exportDst(doc, opts);
}

/** Save the design as a DST file. */
export async function exportStitchFile(opts: ExportOptions, name: string) {
  const s = useStore.getState();
  const file = dstFileName(name);
  try {
    const bytes = await stitchFileBytes(s.doc, opts);
    const path = await saveFile(file, bytes, [{ name: EXPORT_FORMAT.toUpperCase(), extensions: [EXPORT_FORMAT] }]);
    if (path) s.toast(`Exported ${file}`, "success");
  } catch (e) {
    s.toast(`Export failed: ${(e as Error).message}`, "error");
  }
}

/** The ZIP's file name, as the group dialog shows it. */
export function sectionsZipName(name: string): string {
  return `${cleanFileName(name) || "design"}_groups.zip`;
}

/**
 * One DST per top-level group in a ZIP: the hoop sections Divide for hoops
 * makes ("design_Hoop-1-top-left.dst"), or any groups the design has.
 */
export async function exportSections(name: string, opts: ExportOptions = {}) {
  const s = useStore.getState();
  const sections = designSections(s.doc);
  if (!sections.length) return s.toast("The design has no groups to split: group its objects, or use Object ▸ Divide for hoops first", "error");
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
    if (path) s.toast(`Exported ${file} · ${entries.length} file${entries.length === 1 ? "" : "s"}`, "success");
  } catch (e) {
    s.toast(`Export failed: ${(e as Error).message}`, "error");
  }
}
