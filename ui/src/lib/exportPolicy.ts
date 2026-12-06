// One export format for every design: DST. Imports stay broad — the engine
// reads every machine format it supports — but the editor writes no other
// stitch file, so a file leaving Yes is always something a machine can sew.

export const EXPORT_FORMAT = "dst";
export const EXPORT_FORMAT_LABEL = ".DST";
export const EXPORT_FORMAT_HINT = "Tajima — every machine";
export const EXPORT_FORMAT_NOTE = "DST is the only export format. Every embroidery format Yes supports can still be imported.";

/** The DST file name for a base name (the dialog and the writer share it). */
export const dstFileName = (base: string) => `${base}.${EXPORT_FORMAT}`;
