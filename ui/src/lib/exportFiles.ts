// Export files: the chosen machine format for a design and one DST per group
// in a ZIP for shops. Other file kinds (projects, pictures, thread charts) are
// not design exports.

import { engine } from "../engine/client";
import { useStore } from "../store";
import type { ExportOptions, StitchDocument } from "../types";
import { saveFile } from "./platform";
import { blocksOf, defaultNeedles, sidecarOf } from "./dstTools";
import { uniqueNames, zip } from "./zip";
import { cleanFileName, machineById } from "./machines";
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
    // DST cannot store thread colours or needles: keep the manifest beside it.
    if (path && format === "dst") {
      try {
        const read = await engine.readDst(bytes);
        // DST has no colours: the manifest comes from the design's thread list.
        const plan = await engine.exportPlan(s.doc);
        read.pattern.threads = plan.threads.length ? plan.threads : s.doc.threads;
        const head = Math.max(1, machineById(s.doc.machine.profile ?? "").needles ?? 1);
        const needles = s.doc.needles?.length ? s.doc.needles : defaultNeedles(blocksOf(read.pattern).length, head);
        const sidecar = sidecarOf(read.pattern, needles, name);
        await saveFile(`${file.replace(/\.dst$/i, "")}.threads.json`, new TextEncoder().encode(`${JSON.stringify(sidecar, null, 2)}\n`), [
          { name: "Thread manifest", extensions: ["json"] },
        ]);
      } catch {
        // The DST itself is valid; a missing manifest is reported by the workshop, not the export.
      }
    }
  } catch (e) {
    s.toast(`Export failed: ${(e as Error).message}`, "error");
  }
}

/** The ZIP's file name, as the group dialog shows it. */
export function sectionsZipName(name: string): string {
  return `${cleanFileName(name) || "design"}_groups.zip`;
}

/** One file per top-level group in a ZIP: the hoop sections Divide for hoops makes ("design_Hoop-1-top-left.dst"), or any groups the design has. The shop's files stay DST. */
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
      const section = sections[i];
      const sectionDesign = sectionDoc(s.doc, section);
      const bytes = await stitchFileBytes(sectionDoc(s.doc, sections[i]), opts);
      entries.push({ name: dstFileName(bases[i]), bytes });
      // Keep the colour/needle map with each DST in the shop ZIP.
      try {
        const read = await engine.readDst(bytes);
        const plan = await engine.exportPlan(sectionDesign);
        read.pattern.threads = plan.threads.length ? plan.threads : s.doc.threads;
        const head = Math.max(1, machineById(s.doc.machine.profile ?? "").needles ?? 1);
        const baseNeedles = s.doc.needles ?? [];
        const fallback = defaultNeedles(blocksOf(read.pattern).length, head);
        const needles = read.pattern.threads.map((thread, i) => {
          const global = s.doc.threads.findIndex((t) => t.id === thread.id || (t.color === thread.color && t.name === thread.name && t.code === thread.code));
          return (global >= 0 ? baseNeedles[global] : undefined) ?? fallback[i] ?? (i % head) + 1;
        });
        const sidecar = sidecarOf(read.pattern, needles, bases[i]);
        entries.push({ name: `${bases[i]}.threads.json`, bytes: new TextEncoder().encode(`${JSON.stringify(sidecar, null, 2)}\n`) });
      } catch {
        // The DST is still a valid shop file without a manifest.
      }
    }
    const file = sectionsZipName(name);
    const path = await saveFile(file, zip(entries), [{ name: "ZIP archive", extensions: ["zip"] }]);
    if (path) s.toast(`Exported ${file} · ${count} file${count === 1 ? "" : "s"}`, "success");
  } catch (e) {
    s.toast(`Export failed: ${(e as Error).message}`, "error");
  }
}
