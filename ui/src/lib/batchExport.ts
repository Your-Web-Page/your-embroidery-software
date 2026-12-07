// Batch export: one design written in several machine formats at once, packed
// into a single ZIP. Each file goes through the same engine writer as the
// normal Export dialog, so every entry is a file the machine can actually read.

import type { ExportOptions, PlanStats, StitchDocument } from "../types";
import { stitchFileBytes } from "./exportFiles";
import { exportFormatInfo, stitchFileName } from "./exportPolicy";
import { cleanFileName } from "./machines";
import { zip } from "./zip";

export interface BatchFile {
  format: string;
  ext: string;
  name: string;
  bytes: Uint8Array;
}

export interface BatchResult {
  name: string;
  bytes: Uint8Array;
  files: BatchFile[];
}

/** The ZIP’s name: `design_formats.zip`. */
export function batchArchiveName(name: string): string {
  return `${cleanFileName(name) || "design"}_formats.zip`;
}

/**
 * Write one machine file for each chosen format, in the order given. A format
 * that cannot hold this design stops the batch with a message naming it, rather
 * than leaving a half-empty archive.
 */
export async function buildBatchFiles(
  doc: StitchDocument,
  formats: readonly string[],
  opts: ExportOptions = {},
  onProgress?: (done: number, total: number, format: string) => void,
): Promise<BatchFile[]> {
  const unique = [...new Set(formats)];
  if (!unique.length) throw new Error("Choose at least one machine format");
  const base = cleanFileName(doc.name || "design") || "design";
  const out: BatchFile[] = [];
  for (let i = 0; i < unique.length; i++) {
    const id = unique[i];
    const fmt = exportFormatInfo(id);
    onProgress?.(i, unique.length, fmt.id);
    let bytes: Uint8Array;
    try {
      bytes = await stitchFileBytes(doc, opts, id);
    } catch (e) {
      throw new Error(`${fmt.name} (${fmt.label}): ${(e as Error).message}`);
    }
    out.push({ format: id, ext: fmt.ext, name: stitchFileName(base, id), bytes });
  }
  onProgress?.(unique.length, unique.length, unique[unique.length - 1] ?? "");
  return out;
}

/** Build the files and pack them into the batch ZIP. */
export async function buildBatchArchive(
  doc: StitchDocument,
  formats: readonly string[],
  opts: ExportOptions = {},
  onProgress?: (done: number, total: number, format: string) => void,
): Promise<BatchResult> {
  const files = await buildBatchFiles(doc, formats, opts, onProgress);
  return {
    name: batchArchiveName(doc.name || "design"),
    bytes: zip(files.map((f) => ({ name: f.name, bytes: f.bytes }))),
    files,
  };
}

/**
 * A rough size for the format picker before anything is written. Embroidery
 * formats store about three bytes per stitch plus a header; the actual sizes
 * appear after the batch is built. `formats` is how many files will be written.
 */
export function estimateBatchBytes(stats: PlanStats | null, formats: number): number {
  if (!stats || formats < 1) return 0;
  // DST is close to 3 bytes a stitch; other formats carry headers and colour
  // tables, so give each file a little room.
  return Math.round(stats.stitches * 3 * formats + 2048 * formats);
}

/** “12 KB”, “1.4 MB” for the dialog’s size hints. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
