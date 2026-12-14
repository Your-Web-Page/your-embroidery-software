// Export files: one DST machine file for a design. Other file kinds (projects,
// pictures, thread charts) are not design exports.
//
// One export writes one file, so the save dialog appears once. The thread list
// stays in the design; DST stores no colours by design, and the Export dialog
// shows the order to load them. Imports remain open to every supported format.

import { engine } from "../engine/client";
import { useStore } from "../store";
import type { ExportOptions, StitchDocument } from "../types";
import { saveFile } from "./platform";
import { exportFormatInfo, stitchFileName } from "./exportPolicy";

/** The DST bytes a machine file export writes for a whole design. */
export function stitchFileBytes(doc: StitchDocument, opts: ExportOptions): Promise<Uint8Array> {
  return engine.exportStitch(doc, "dst", opts);
}

/** Save the design as a DST machine file. */
export async function exportStitchFile(opts: ExportOptions, name: string) {
  const s = useStore.getState();
  const fmt = exportFormatInfo("dst");
  const file = stitchFileName(name);
  try {
    const bytes = await stitchFileBytes(s.doc, opts);
    const path = await saveFile(file, bytes, [{ name: fmt.name, extensions: [fmt.ext] }]);
    if (path) s.toast(`Exported ${file}`, "success");
  } catch (e) {
    s.toast(`Export failed: ${(e as Error).message}`, "error");
  }
}
