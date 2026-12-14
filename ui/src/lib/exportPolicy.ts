// Machine files the editor can write: DST only. Every supported embroidery
// format still opens and imports; the engine keeps the other writers for the
// command line and for round-trip tests, but the editor offers no other export.
//
// DST stays the one format because every embroidery machine reads it. It stores
// no thread colours, so the machine stops at each colour change: load the
// threads in the order the Export dialog shows.

export type ExportFormat = "dst";

export interface ExportFormatInfo {
  id: ExportFormat;
  /** Extension with its dot, as the file name shows it. */
  label: string;
  /** Extension without the dot, as saveFile and the engine take it. */
  ext: string;
  name: string;
  /** Whose format it is and what it does with colours. */
  hint: string;
  /** What the machine will show for the design's colours. */
  note: string;
  /** DST stores no colours. */
  colors: "none";
}

const DST: ExportFormatInfo = {
  id: "dst",
  label: ".DST",
  ext: "dst",
  name: "Tajima",
  hint: "Tajima — every embroidery machine",
  note: "DST stores no thread colours: the machine stops at every change — load the threads in this order.",
  colors: "none",
};

export const EXPORT_FORMATS: readonly ExportFormatInfo[] = [DST];
export const DEFAULT_EXPORT_FORMAT: ExportFormat = DST.id;
export const EXPORT_FORMAT: ExportFormat = DST.id;
export const EXPORT_FORMAT_LABEL = DST.label;
export const EXPORT_FORMAT_HINT = DST.hint;
export const EXPORT_FORMAT_NOTE = "DST is the only machine export. PES, JEF and every other supported format still open and import.";

/** The details for the one export format. */
export function exportFormatInfo(_id?: string): ExportFormatInfo {
  return DST;
}

/** The DST machine file name for a base name. */
export const stitchFileName = (base: string, _format?: string) => `${base}.${DST.ext}`;

/** The DST file name (calibration, lettering batches and large designs). */
export const dstFileName = (base: string) => stitchFileName(base);
