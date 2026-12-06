// Edit ▸ History: the versions the undo history keeps, oldest first, each with
// what that step changed. Click one to go to it; the versions after it stay
// available as Redo and can be picked from here too. HistoryBody is the list on
// its own, for the phone's History panel.

import { useMemo } from "react";
import { changesBetween, describeChange, HISTORY_LIMIT } from "../lib/history";
import { useStore } from "../store";
import { Dialog } from "./ui";

interface Row {
  /** The version's place in the kept history. */
  at: number;
  label: string;
  now: boolean;
  undone: boolean;
}

export function HistoryDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog wide title="History" onClose={onClose}>
      <HistoryBody />
    </Dialog>
  );
}

/** The versions and their list, without the dialog around them. */
export function HistoryBody() {
  const past = useStore((s) => s.past);
  const future = useStore((s) => s.future);
  const doc = useStore((s) => s.doc);
  const trimmed = useStore((s) => s.historyTrimmed);
  const rows = useMemo<Row[]>(() => {
    const versions = [...past, doc, ...future];
    return versions.map((d, i) => ({
      at: i,
      label: i ? describeChange(changesBetween(versions[i - 1], d)) : trimmed ? "The oldest change kept" : "The design as it opened",
      now: i === past.length,
      undone: i > past.length,
    }));
  }, [past, future, doc, trimmed]);
  const changes = past.length;
  return (
    <>
      <p className="hint" style={{ marginTop: 0 }}>
        {changes
          ? trimmed
            ? `The history holds the last ${HISTORY_LIMIT} steps`
            : `${changes} change${changes === 1 ? "" : "s"} since the design opened`
          : future.length
            ? `${future.length} step${future.length === 1 ? "" : "s"} undone — click one to go forward`
            : "No changes yet"}{" "}
        · click a step to go to it; the steps after it stay available as Redo.
      </p>
      <ol className="hl">
        {rows.map((r) => (
          <li key={r.at} className={r.now ? "hl-now" : r.undone ? "hl-undone" : ""}>
            <button
              className="hl-row"
              disabled={r.now}
              title={
                r.now
                  ? "The design as it is now"
                  : r.undone
                    ? "Undone — click to go forward to this step"
                    : `Go back ${past.length - r.at} step${past.length - r.at === 1 ? "" : "s"}`
              }
              onClick={() => useStore.getState().jumpHistory(r.at)}
            >
              <span className="hl-n">{r.undone ? "↷" : r.at + 1}</span>
              <span className="hl-what">{r.label}</span>
              {r.now && <span className="hl-tag">Now</span>}
              {r.undone && <span className="hl-tag">Redo</span>}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}
