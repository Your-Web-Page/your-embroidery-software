// Machine formats the editor can write. Imports are broader still: the engine
// reads every format it supports. DST stays the default because every machine
// reads it; the others follow their brand's colour convention.
//
// Every format here has an engine writer and survives the engine's
// write → read round-trip test (crates/yes-core/tests/end_to_end.rs).

export type ExportFormat = "dst" | "pes" | "pec" | "jef" | "exp" | "vp3" | "xxx" | "u01" | "tbf" | "sew";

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
  /** Whether the file stores no colours, the nearest brand-table colour, or the exact thread colours. */
  colors: "none" | "table" | "exact";
}

export const EXPORT_FORMATS: readonly ExportFormatInfo[] = [
  {
    id: "dst",
    label: ".DST",
    ext: "dst",
    name: "Tajima",
    hint: "Tajima — every machine",
    note: "DST stores no thread colours: the machine stops at every change — load the threads in this order.",
    colors: "none",
  },
  {
    id: "pes",
    label: ".PES",
    ext: "pes",
    name: "Brother",
    hint: "Brother — thread table",
    note: "PES stores the nearest colour in Brother's thread table for each block; load the threads in this order.",
    colors: "table",
  },
  {
    id: "pec",
    label: ".PEC",
    ext: "pec",
    name: "Brother (PEC)",
    hint: "Brother PEC — thread table",
    note: "PEC stores the nearest colour in Brother's thread table for each block; load the threads in this order.",
    colors: "table",
  },
  {
    id: "jef",
    label: ".JEF",
    ext: "jef",
    name: "Janome",
    hint: "Janome — thread table",
    note: "JEF stores the nearest colour in Janome's thread table for each block; load the threads in this order.",
    colors: "table",
  },
  {
    id: "exp",
    label: ".EXP",
    ext: "exp",
    name: "Melco",
    hint: "Melco — no colours",
    note: "EXP stores no thread colours: the machine stops at every change — load the threads in this order.",
    colors: "none",
  },
  {
    id: "vp3",
    label: ".VP3",
    ext: "vp3",
    name: "Pfaff",
    hint: "Pfaff — exact colours",
    note: "VP3 stores the exact thread colours: the machine shows these.",
    colors: "exact",
  },
  {
    id: "xxx",
    label: ".XXX",
    ext: "xxx",
    name: "Singer",
    hint: "Singer — exact colours",
    note: "XXX stores the exact thread colours: the machine shows these.",
    colors: "exact",
  },
  {
    id: "u01",
    label: ".U01",
    ext: "u01",
    name: "Barudan",
    hint: "Barudan — no colours",
    note: "U01 stores no thread colours: the machine stops at every change — load the threads in this order.",
    colors: "none",
  },
  {
    id: "tbf",
    label: ".TBF",
    ext: "tbf",
    name: "Tajima (TBF)",
    hint: "Tajima TBF — exact colours",
    note: "TBF stores the exact thread colours: the machine shows these.",
    colors: "exact",
  },
  {
    id: "sew",
    label: ".SEW",
    ext: "sew",
    name: "Janome (SEW)",
    hint: "Janome SEW — thread table",
    note: "SEW stores the nearest colour in Janome's thread table for each block; load the threads in this order.",
    colors: "table",
  },
];

const DST_FORMAT = EXPORT_FORMATS[0];
export const DEFAULT_EXPORT_FORMAT: ExportFormat = DST_FORMAT.id;
export const EXPORT_FORMAT: ExportFormat = DST_FORMAT.id;
export const EXPORT_FORMAT_LABEL = DST_FORMAT.label;
export const EXPORT_FORMAT_HINT = DST_FORMAT.hint;
export const EXPORT_FORMAT_NOTE = "DST is the default. Export also writes PES, PEC, JEF, EXP, VP3, XXX, U01, TBF and SEW; every one imports back.";

/** The details for a format id; an unknown id falls back to DST. */
export function exportFormatInfo(id: string): ExportFormatInfo {
  return EXPORT_FORMATS.find((f) => f.id === id) ?? EXPORT_FORMATS[0];
}

/** The machine file name for a base name and a format (the dialog and the writer share it). */
export const stitchFileName = (base: string, format: string = DEFAULT_EXPORT_FORMAT) => `${base}.${exportFormatInfo(format).ext}`;

/** The DST file name (calibration, lettering batches, group export). */
export const dstFileName = (base: string) => stitchFileName(base, "dst");
