// Edit ▸ History: the versions the undo history keeps, oldest first, each with
// what that step changed. Click one to go to it; the versions after it stay
// available as Redo and can be picked from here too. Every older or undone
// version can also be compared with the design as it is now, with exact stitch
// counts from the engine, and restored in one step. HistoryBody is the list on
// its own, for the phone's History panel.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { engine } from "../engine/client";
import { changesBetween, describeChange, HISTORY_LIMIT } from "../lib/history";
import { renderPicture } from "../lib/planImage";
import { useStore } from "../store";
import type { PlanData, StitchDocument } from "../types";
import { Btn, Dialog } from "./ui";

interface Row {
  /** The version's place in the kept history. */
  at: number;
  label: string;
  now: boolean;
  undone: boolean;
}

const STITCH_NAMES: Record<string, string> = {
  running: "line",
  satin: "satin",
  fill: "fill",
  applique: "appliqué",
  manual: "manual",
  none: "no stitch",
};

const visibleCount = (doc: StitchDocument) => doc.objects.filter((o) => o.visible).length;

const typeSummary = (doc: StitchDocument) => {
  const counts = new Map<string, number>();
  for (const o of doc.objects) counts.set(o.stitch.type, (counts.get(o.stitch.type) ?? 0) + 1);
  return [...counts.entries()].map(([type, n]) => `${STITCH_NAMES[type] ?? type}${n > 1 ? ` ×${n}` : ""}`).join(" · ") || "none";
};

const threadColours = (doc: StitchDocument) => doc.threads.map((t) => t.color.toLowerCase());

const sameColours = (a: string[], b: string[]) => a.length === b.length && a.every((c, i) => c === b[i]);

function Swatches({ doc }: { doc: StitchDocument }) {
  return (
    <span
      style={{ display: "inline-flex", gap: 3, flexWrap: "wrap", verticalAlign: "middle" }}
      title={doc.threads.map((t) => t.name || t.color).join(" · ") || "No threads"}
    >
      {doc.threads.length ? (
        doc.threads.map((t, i) => (
          <span
            key={`${t.id}-${i}`}
            title={`${t.name || "Thread"}${t.code ? ` · ${t.code}` : ""} · ${t.color}`}
            style={{ width: 11, height: 11, borderRadius: 3, background: t.color, border: "1px solid rgba(0,0,0,.28)" }}
          />
        ))
      ) : (
        <span className="hint">none</span>
      )}
    </span>
  );
}

function CompareLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "baseline", padding: "4px 0", borderBottom: "1px solid var(--border)" }}>
      <span className="hint" style={{ width: 92, flex: "none" }}>
        {label}
      </span>
      <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{children}</span>
    </div>
  );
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
  const versions = useMemo(() => [...past, doc, ...future], [past, doc, future]);
  const [compareAt, setCompareAt] = useState<number | null>(null);
  const [plans, setPlans] = useState<{ target: PlanData; now: PlanData } | null>(null);
  const [pictures, setPictures] = useState<{ target: string; now: string } | null>(null);
  const [planning, setPlanning] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const rows = useMemo<Row[]>(() => {
    return versions.map((d, i) => ({
      at: i,
      label: i ? describeChange(changesBetween(versions[i - 1], d)) : trimmed ? "The oldest change kept" : "The design as it opened",
      now: i === past.length,
      undone: i > past.length,
    }));
  }, [versions, past.length, trimmed]);
  const changes = past.length;
  const target = compareAt != null ? versions[compareAt] : null;
  const targetRow = compareAt != null ? rows[compareAt] : null;

  // a jump or undo can shorten the history while a comparison is open
  useEffect(() => {
    if (compareAt != null && !versions[compareAt]) setCompareAt(null);
  }, [compareAt, versions]);

  useEffect(() => {
    let live = true;
    setPlans(null);
    setPlanError(null);
    if (compareAt == null || !target || compareAt === past.length) {
      setPlanning(false);
      return;
    }
    setPlanning(true);
    // Both versions are planned away from the editor's own latest-wins lane, so
    // the comparison cannot disturb the canvas' current plan.
    const now = target === doc ? Promise.resolve(null) : engine.planDetached(doc);
    Promise.all([engine.planDetached(target), now])
      .then(([oldPlan, nowPlan]) => {
        if (!live) return;
        setPlans({ target: oldPlan, now: nowPlan ?? oldPlan });
        setPlanning(false);
      })
      .catch((e: Error) => {
        if (!live) return;
        setPlanError(e.message || "The versions could not be planned");
        setPlanning(false);
      });
    return () => {
      live = false;
    };
  }, [compareAt, target, doc, past.length]);

  // Small flat previews of both stitch plans: the numbers say how much changed,
  // the pictures say what changed.
  useEffect(() => {
    if (!plans) {
      setPictures(null);
      return;
    }
    try {
      const picture = (plan: PlanData) =>
        renderPicture(plan, { kind: "simple", dpi: 120, maxSide: 280, background: "white", lineWidth: 0.35 }).toDataURL("image/png");
      setPictures({ target: picture(plans.target), now: picture(plans.now) });
    } catch {
      setPictures(null);
    }
  }, [plans]);

  const jump = (at: number) => {
    setCompareAt(null);
    useStore.getState().jumpHistory(at);
  };

  const restore = () => {
    if (!targetRow || compareAt == null) return;
    const back = compareAt < past.length;
    if (
      !confirm(
        `${back ? "Restore" : "Go forward to"} version ${compareAt + 1}? The design as it is now stays in history as ${back ? "a redo" : "an undo"} step.`,
      )
    )
      return;
    jump(compareAt);
  };

  const change = target ? changesBetween(target, doc) : null;
  const targetColours = target ? threadColours(target) : [];
  const nowColours = threadColours(doc);
  const threadChanged = target ? change?.threads || !sameColours(targetColours, nowColours) : false;

  return (
    <>
      <p className="hint" style={{ marginTop: 0 }}>
        {changes
          ? trimmed
            ? `The history holds the last ${HISTORY_LIMIT} steps in this editing session`
            : `${changes} change${changes === 1 ? "" : "s"} since the design opened this session`
          : future.length
            ? `${future.length} step${future.length === 1 ? "" : "s"} undone — click one to go forward`
            : "No changes yet"}{" "}
        · click a step to go to it; the steps after it stay available as Redo. Use Compare to see its stitching against Now.
      </p>
      <ol className="hl">
        {rows.map((r) => (
          <li key={r.at} className={r.now ? "hl-now" : r.undone ? "hl-undone" : ""} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button
              className="hl-row"
              style={{ flex: 1, minWidth: 0 }}
              disabled={r.now}
              title={
                r.now
                  ? "The design as it is now"
                  : r.undone
                    ? "Undone — click to go forward to this step"
                    : `Go back ${past.length - r.at} step${past.length - r.at === 1 ? "" : "s"}`
              }
              onClick={() => jump(r.at)}
            >
              <span className="hl-n">{r.undone ? "↷" : r.at + 1}</span>
              <span className="hl-what">{r.label}</span>
              {r.now && <span className="hl-tag">Now</span>}
              {r.undone && <span className="hl-tag">Redo</span>}
            </button>
            {!r.now && (
              <Btn
                size="small"
                variant={compareAt === r.at ? "primary" : "subtle"}
                onClick={() => setCompareAt(compareAt === r.at ? null : r.at)}
                title={compareAt === r.at ? "Close this comparison" : `Compare version ${r.at + 1} with the design as it is now`}
              >
                Compare
              </Btn>
            )}
          </li>
        ))}
      </ol>

      {compareAt != null && target && targetRow && (
        <div style={{ marginTop: 12, padding: 12, border: "1px solid var(--border)", borderRadius: 8, background: "var(--bg)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
            <b style={{ flex: 1 }}>
              {targetRow.undone ? "Redo version" : "Version"} {compareAt + 1} <span className="hint">vs Now</span>
            </b>
            <Btn size="small" variant="subtle" onClick={() => setCompareAt(null)}>
              Done
            </Btn>
          </div>
          {pictures && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginBottom: 10 }}>
              {[
                { src: pictures.target, label: `Version ${compareAt + 1}` },
                { src: pictures.now, label: "Now" },
              ].map((p) => (
                <figure key={p.label} style={{ margin: 0, border: "1px solid var(--border)", borderRadius: 6, background: "#fff", overflow: "hidden" }}>
                  <img
                    src={p.src}
                    alt={`Stitches in ${p.label.toLowerCase()}`}
                    style={{ display: "block", width: "100%", height: 150, objectFit: "contain" }}
                  />
                  <figcaption className="hint" style={{ padding: "3px 7px", borderTop: "1px solid var(--border)" }}>
                    {p.label}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "0 16px" }}>
            <div>
              <CompareLine label="Objects">
                {target.objects.length} <span className="hint">({visibleCount(target)} visible)</span> → {doc.objects.length}{" "}
                <span className="hint">({visibleCount(doc)} visible)</span>
              </CompareLine>
              <CompareLine label="Stitching">
                {typeSummary(target)} → {typeSummary(doc)}
              </CompareLine>
              <CompareLine label="Threads">
                {target.threads.length} → {doc.threads.length} <span className="hint">{threadChanged ? "changed" : "same colours"}</span>
              </CompareLine>
              <CompareLine label="Colours">
                <span style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  <Swatches doc={target} />
                  <span className="hint">→</span>
                  <Swatches doc={doc} />
                </span>
              </CompareLine>
              <CompareLine label="Stitches">
                {planning ? (
                  <span className="hint">Planning both versions…</span>
                ) : planError ? (
                  <span className="hint warn" title={planError}>
                    Could not plan the versions
                  </span>
                ) : plans ? (
                  <>
                    {plans.target.stats.stitches.toLocaleString()} → {plans.now.stats.stitches.toLocaleString()}
                    <span className="hint">
                      {" "}
                      ({plans.now.stats.stitches - plans.target.stats.stitches >= 0 ? "+" : ""}
                      {(plans.now.stats.stitches - plans.target.stats.stitches).toLocaleString()})
                    </span>
                  </>
                ) : (
                  <span className="hint">—</span>
                )}
              </CompareLine>
              <CompareLine label="Size">
                {plans ? (
                  <>
                    {plans.target.stats.width.toFixed(1)} × {plans.target.stats.height.toFixed(1)} → {plans.now.stats.width.toFixed(1)} ×{" "}
                    {plans.now.stats.height.toFixed(1)} mm
                  </>
                ) : (
                  <span className="hint">—</span>
                )}
              </CompareLine>
            </div>
            <div>
              <CompareLine label="Name">
                {target.name === doc.name ? (
                  <span className="hint">{doc.name || "Untitled"}</span>
                ) : (
                  <>
                    {target.name || "Untitled"} → {doc.name || "Untitled"}
                  </>
                )}
              </CompareLine>
              <CompareLine label="Hoop">
                {target.hoop.name === doc.hoop.name && target.hoop.width === doc.hoop.width && target.hoop.height === doc.hoop.height ? (
                  <span className="hint">
                    {doc.hoop.name} · {doc.hoop.width} × {doc.hoop.height} mm
                  </span>
                ) : (
                  <>
                    {target.hoop.name} ({target.hoop.width} × {target.hoop.height}) → {doc.hoop.name} ({doc.hoop.width} × {doc.hoop.height})
                  </>
                )}
              </CompareLine>
              <CompareLine label="Change">{describeChange(changesBetween(target, doc))}</CompareLine>
              <CompareLine label="Then">
                <span className="hint">{targetRow.label}</span>
              </CompareLine>
            </div>
          </div>
          {planError && (
            <p className="hint warn" style={{ marginBottom: 0 }}>
              {planError}
            </p>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
            <span className="hint" style={{ flex: 1 }}>
              Restoring keeps the current version in history{compareAt < past.length ? " as a redo step" : ""}.
            </span>
            <Btn
              variant="primary"
              onClick={restore}
              title={`Go ${compareAt < past.length ? "back" : "forward"} to version ${compareAt + 1} — the current design stays in history`}
            >
              {compareAt < past.length ? "Restore this version" : "Go forward to this version"}
            </Btn>
          </div>
        </div>
      )}
    </>
  );
}
