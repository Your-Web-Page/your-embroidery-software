// File ▸ Export each group: one DST per top-level group in a ZIP.
// The groups Divide for hoops makes ("Hoop 1 · top left") become one file per
// hoop, each holding that section's objects; any other grouping of the design
// works the same way.

import { useMemo } from "react";
import { FileArchive } from "lucide-react";
import { exportSections, sectionsZipName } from "../lib/exportFiles";
import { dstFileName, EXPORT_FORMAT_HINT, EXPORT_FORMAT_LABEL } from "../lib/exportPolicy";
import { designSections, sectionFileBase, startAt } from "../lib/sections";
import { uniqueNames } from "../lib/zip";
import { useStore } from "../store";
import { Dialog, Btn } from "./ui";

export function GroupExportDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const sections = useMemo(() => designSections(doc), [doc]);
  const name = doc.name || "design";
  // the ZIP's own naming, so the list shows exactly the files it writes
  const files = useMemo(() => uniqueNames(sections.map((s) => sectionFileBase(name, s))).map(dstFileName), [sections, name]);
  // each section starts the needle on its own start crosshair
  const starts = useMemo(() => sections.map((s) => startAt(doc, s)), [sections, doc]);
  const none = !sections.length;
  const doExport = () => {
    onClose();
    void exportSections(name);
  };
  return (
    <Dialog
      wide
      title="Export each group"
      onClose={onClose}
      footer={
        <>
          <div className="spacer" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" disabled={none} onClick={doExport} title={none ? "The design has no groups to split" : undefined}>
            <FileArchive size={14} /> Export {none ? "" : `${sections.length} file${sections.length === 1 ? "" : "s"}`}
          </Btn>
        </>
      }
    >
      {none ? (
        <div>
          <p>
            This design has no groups to split. <b>Object ▸ Divide for hoops…</b> cuts a design that is bigger than the frame into hoop-sized sections and
            groups each one; grouping objects by hand (<b>Object ▸ Group</b>) works too.
          </p>
          <p className="hint">Each group then becomes a DST of its own in the ZIP, named after the group.</p>
          <Btn
            onClick={() => {
              onClose();
              useStore.getState().setDialog("hoopsplit");
            }}
          >
            Divide for hoops…
          </Btn>
        </div>
      ) : (
        <>
          <p style={{ marginTop: 0 }}>
            <b>
              {sections.length} file{sections.length === 1 ? "" : "s"}
            </b>{" "}
            — one per group, each with that group's objects; objects no group holds go in an <b>Ungrouped</b> file. A shop sewing a big design hoop by hoop gets
            the file for each hooping.
          </p>
          <div className="row" style={{ marginBottom: 10 }}>
            <span className="grow">Format</span>
            <b title={EXPORT_FORMAT_HINT}>{EXPORT_FORMAT_LABEL}</b>
          </div>
          <div className="hint" style={{ marginBottom: 4 }}>
            Saved as <b>{sectionsZipName(name)}</b>. Each file begins the needle on its own start crosshair, the first thing it sews. The alignment crosshair in
            the gap is only for the laser:
          </div>
          <ol className="ge-files">
            {files.map((f, i) => (
              <li key={i}>
                <span className="ge-name">{f}</span>
                <span className="hint">
                  {starts[i]
                    ? `starts at ${starts[i]![0].toFixed(1)} × ${starts[i]![1].toFixed(1)} mm, on its start crosshair`
                    : `${sections[i].ids.length} object${sections[i].ids.length === 1 ? "" : "s"}`}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Dialog>
  );
}
