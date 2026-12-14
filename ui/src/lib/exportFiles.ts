// Export files: the chosen machine format for a design. Other file kinds
// (projects, pictures, thread charts) are not design exports.
//
// One export writes one file, so the save dialog appears once. The thread list
// stays in the design: a format that keeps colours (PES, VP3, XXX, TBF) needs
// no other file, and DST stores none by design.

import { engine } from "../engine/client";
import { useStore } from "../store";
import type { ExportOptions, StitchDocument } from "../types";
import { saveFile } from "./platform";
import { DEFAULT_EXPORT_FORMAT, exportFormatInfo, stitchFileName } from "./exportPolicy";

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
