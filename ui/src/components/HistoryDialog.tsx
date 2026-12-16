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

const HINT = "text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]";
const HINT_WARN = "text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--warning-text)]";
const HL_N = "w-7 text-right text-[length:var(--fs-xs)] tabular-nums text-[var(--faint)]";
const HL_TAG = "text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[var(--track-label)] text-[var(--accent-text)]";

function Swatches({ doc }: { doc: StitchDocument }) {
  return (
    <span
      className="inline-flex flex-wrap gap-[calc(var(--sp-unit)*0.75)] align-middle"
      title={doc.threads.map((t) => t.name || t.color).join(" · ") || "No colours"}
    >
      {doc.threads.length ? (
        doc.threads.map((t, i) => (
          <span
            key={`${t.id}-${i}`}
            title={`${t.name || "Colour"}${t.code ? ` · ${t.code}` : ""} · ${t.color}`}
            className="size-[calc(var(--sp-unit)*2.75)] rounded-[var(--r-xs)] border border-[var(--swatch-edge)]"
            style={{ background: t.color}}
          />
        ))
      ) : (
        <span className={HINT}>none</span>
      )}
    </span>
  );
}

function CompareLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 border-b border-[var(--border)] py-1">
      <span className={`w-[calc(var(--sp-unit)*23)] flex-none ${HINT}`}>
        {label}
      </span>
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</span>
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
      <p className={`${HINT} mt-0`}>
        {changes
          ? trimmed
            ? `The history holds the last ${HISTORY_LIMIT} steps in this editing session`
            : `${changes} change${changes === 1 ? "" : "s"} since the design opened this session`
          : future.length
            ? `${future.length} step${future.length === 1 ? "" : "s"} undone — click one to go forward`
            : "No changes yet"}{" "}
        · click a step to go to it; the steps after it stay available as Redo. Use Compare to see its stitching against Now.
      </p>
      <ol className="m-0 max-h-[62vh] list-none overflow-auto p-0">
        {rows.map((r) => (
          <li key={r.at} className="flex items-center gap-1">
            <Btn
              variant={r.now ? "secondary" : "subtle"}
              size="small"
              className={`h-auto min-h-8 min-w-0 flex-1 items-center justify-start gap-2 whitespace-normal py-1.5 text-left font-normal${r.now ? " bg-[var(--accent-soft)]" : ""}${r.undone ? " text-[var(--muted)]" : ""}`}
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
              <span className={`${HL_N} shrink-0`}>{r.undone ? "↷" : r.at + 1}</span>
              <span className={`min-w-0 flex-1 text-left text-[length:var(--fs-sm)]${r.undone ? " line-through decoration-[var(--border-strong)]" : ""}`}>{r.label}</span>
              {r.now && <span className={`${HL_TAG} shrink-0`}>Now</span>}
              {r.undone && <span className={`${HL_TAG} shrink-0`}>Redo</span>}
            </Btn>
            {!r.now && (
              <Btn
                size="small"
                variant={compareAt === r.at ? "primary" : "subtle"}
                className="shrink-0"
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
        <div className="mt-3 rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--bg)] p-3">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <b className="flex-1">
              {targetRow.undone ? "Redo version" : "Version"} {compareAt + 1} <span className={HINT}>vs Now</span>
            </b>
            <Btn size="small" variant="subtle" onClick={() => setCompareAt(null)}>
              Done
            </Btn>
          </div>
          {pictures && (
            <div className="mb-2.5 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
              {[
                { src: pictures.target, label: `Version ${compareAt + 1}` },
                { src: pictures.now, label: "Now" },
              ].map((p) => (
                <figure key={p.label} className="m-0 overflow-hidden rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--paper)]">
                  <img
                    src={p.src}
                    alt={`Stitches in ${p.label.toLowerCase()}`}
                    className="block h-[calc(var(--sp-unit)*37.5)] w-full object-contain"
                  />
                  <figcaption className={`${HINT} border-t border-[var(--border)] px-[calc(var(--sp-unit)*1.75)] py-[calc(var(--sp-unit)*0.75)]`}>
                    {p.label}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-x-4">
            <div>
              <CompareLine label="Objects">
                {target.objects.length} <span className={HINT}>({visibleCount(target)} visible)</span> → {doc.objects.length}{" "}
                <span className={HINT}>({visibleCount(doc)} visible)</span>
              </CompareLine>
              <CompareLine label="Stitching">
                {typeSummary(target)} → {typeSummary(doc)}
              </CompareLine>
              <CompareLine label="Colours">
                {target.threads.length} → {doc.threads.length} <span className={HINT}>{threadChanged ? "changed" : "same colours"}</span>
              </CompareLine>
              <CompareLine label="Colours">
                <span className="flex flex-wrap items-center gap-1.5">
                  <Swatches doc={target} />
                  <span className={HINT}>→</span>
                  <Swatches doc={doc} />
                </span>
              </CompareLine>
              <CompareLine label="Stitches">
                {planning ? (
                  <span className={HINT}>Planning both versions…</span>
                ) : planError ? (
                  <span className={HINT_WARN} title={planError}>
                    Could not plan the versions
                  </span>
                ) : plans ? (
                  <>
                    {plans.target.stats.stitches.toLocaleString()} → {plans.now.stats.stitches.toLocaleString()}
                    <span className={HINT}>
                      {" "}
                      ({plans.now.stats.stitches - plans.target.stats.stitches >= 0 ? "+" : ""}
                      {(plans.now.stats.stitches - plans.target.stats.stitches).toLocaleString()})
                    </span>
                  </>
                ) : (
                  <span className={HINT}>—</span>
                )}
              </CompareLine>
              <CompareLine label="Size">
                {plans ? (
                  <>
                    {plans.target.stats.width.toFixed(1)} × {plans.target.stats.height.toFixed(1)} → {plans.now.stats.width.toFixed(1)} ×{" "}
                    {plans.now.stats.height.toFixed(1)} mm
                  </>
                ) : (
                  <span className={HINT}>—</span>
                )}
              </CompareLine>
            </div>
            <div>
              <CompareLine label="Name">
                {target.name === doc.name ? (
                  <span className={HINT}>{doc.name || "Untitled"}</span>
                ) : (
                  <>
                    {target.name || "Untitled"} → {doc.name || "Untitled"}
                  </>
                )}
              </CompareLine>
              <CompareLine label="Hoop">
                {target.hoop.name === doc.hoop.name && target.hoop.width === doc.hoop.width && target.hoop.height === doc.hoop.height ? (
                  <span className={HINT}>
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
                <span className={HINT}>{targetRow.label}</span>
              </CompareLine>
            </div>
          </div>
          {planError && (
            <p className={`${HINT_WARN} mb-0`}>
              {planError}
            </p>
          )}
          <div className="mt-[var(--sp-2-5)] flex items-center gap-2">
            <span className={`flex-1 ${HINT}`}>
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
