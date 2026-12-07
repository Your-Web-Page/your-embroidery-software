// Smart edit: three production fixes for a finished design. Reduction plans
// the exact stitch count before it commits; tiny objects are enlarged rather
// than thrown away; cap mode pre-distorts the geometry for a curved crown.

import { useEffect, useMemo, useState } from "react";
import { engine } from "../engine/client";
import {
  autoFixTiny,
  planCapWarp,
  planReduction,
  scanTiny,
  type CapWarpOptions,
  type ReductionReasons,
  type TinyCandidate,
  type TinyFixOptions,
} from "../lib/smartEdit";
import { useStore } from "../store";
import { Btn, Dialog, Num, Row, Seg, Slider, Toggle } from "./ui";

export type SmartEditTool = "reduce" | "tiny" | "cap";
type Tool = SmartEditTool;
type Scope = "selected" | "all";

// The menu can choose the tool the next opening starts on; the dialog itself
// still keeps all three tabs available. The menu then opens the dialog by name.
let openingTool: SmartEditTool = "reduce";
export function setSmartEditOpeningTool(tool: SmartEditTool = "reduce") {
  openingTool = tool;
}

const fmt = (n: number) => n.toLocaleString();
const dims = (w: number, h: number) => `${Math.round(w * 10) / 10} × ${Math.round(h * 10) / 10} mm`;

function reductionSkipped(r: ReductionReasons): string {
  const parts: string[] = [];
  if (r.lettering) parts.push(`${r.lettering} lettering`);
  if (r.locked) parts.push(`${r.locked} locked`);
  if (r.hidden) parts.push(`${r.hidden} hidden`);
  if (r.unsupported) parts.push(`${r.unsupported} line/manual`);
  if (r.unchanged) parts.push(`${r.unchanged} already at the limit`);
  return parts.join(" · ");
}

function tinyAction(c: TinyCandidate, opts: TinyFixOptions): string {
  if (c.action === "scale") return `enlarge ×${c.factor.toFixed(2)} → ${dims(Math.max(c.w * c.factor, opts.minSize), Math.max(c.h * c.factor, opts.minSize))}`;
  if (c.action === "remove") return "remove (empty)";
  if (c.reason === "lettering") return "left alone (lettering)";
  if (c.reason === "locked") return "left alone (locked)";
  if (c.reason === "hidden") return "left alone (hidden)";
  return `left alone (needs ×${c.factor.toFixed(1)} enlargement)`;
}

export function SmartEditDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const [tool, setTool] = useState<Tool>(openingTool);
  const [scope, setScope] = useState<Scope>(selection.length ? "selected" : "all");

  // --- reduction ----------------------------------------------------------
  const [percent, setPercent] = useState(20);
  const [includeUnderlay, setIncludeUnderlay] = useState(true);
  const [counts, setCounts] = useState<{ before: number; after: number } | null>(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState("");

  const ids = useMemo(() => (scope === "selected" ? selection : doc.objects.map((o) => o.id)), [scope, selection, doc.objects]);
  const reduction = useMemo(() => planReduction(doc, ids, { percent, includeUnderlay }), [doc, ids, percent, includeUnderlay]);

  useEffect(() => {
    let live = true;
    setCounts(null);
    setPlanError("");
    if (!reduction.changed) {
      setPlanBusy(false);
      return;
    }
    setPlanBusy(true);
    const t = setTimeout(() => {
      Promise.all([engine.planDetached(doc), engine.planDetached(reduction.doc)])
        .then(([before, after]) => {
          if (!live) return;
          setCounts({ before: before.stats.stitches, after: after.stats.stitches });
        })
        .catch((e: Error) => live && setPlanError(e.message || "The engine could not plan this change."))
        .finally(() => live && setPlanBusy(false));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [doc, reduction.doc, reduction.changed]);

  const saved = counts ? counts.before - counts.after : 0;
  const canReduce = reduction.changed > 0 && !planBusy && !planError && !!counts && saved > 0;
  const reduceTitle = !reduction.changed
    ? "Select fill, satin or appliqué objects first — running lines and lettering are not reduced"
    : planBusy
      ? "Planning the exact stitch count…"
      : planError
        ? "The engine could not plan this change"
        : !counts
          ? "Waiting for the stitch plan"
          : saved <= 0
            ? "These settings do not lower the stitch count"
            : "Apply this reduction; undo (Ctrl+Z) puts it back";

  // --- tiny objects -------------------------------------------------------
  const [minSize, setMinSize] = useState(2.5);
  const [minArea, setMinArea] = useState(4);
  const tinyOpts = useMemo<TinyFixOptions>(() => ({ minSize, minArea, maxScale: 8 }), [minSize, minArea]);
  const tiny = useMemo(() => scanTiny(doc, ids, tinyOpts), [doc, ids, tinyOpts]);
  const tinyCount = tiny.scaled + tiny.removed;
  const tinySkipped = [
    tiny.reasons.lettering ? `${tiny.reasons.lettering} lettering` : "",
    tiny.reasons.locked ? `${tiny.reasons.locked} locked` : "",
    tiny.reasons.hidden ? `${tiny.reasons.hidden} hidden` : "",
    tiny.reasons.tooThin ? `${tiny.reasons.tooThin} too thin to enlarge safely` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const applyTiny = () => {
    const s = useStore.getState();
    const liveIds = scope === "selected" ? s.selection : s.doc.objects.map((o) => o.id);
    const r = autoFixTiny(s.doc, liveIds, tinyOpts);
    if (!r.scaled && !r.removed) {
      s.toast("Nothing to repair with these limits", "info");
      return;
    }
    s.commit(() => r.doc);
    const skipped = r.skipped ? ` · ${r.skipped} left alone` : "";
    s.toast(
      `Repaired ${r.scaled + r.removed} tiny object${r.scaled + r.removed === 1 ? "" : "s"}: ${r.scaled} enlarged${r.removed ? `, ${r.removed} empty removed` : ""}${skipped}`,
      "success",
    );
    onClose();
  };

  // --- cap mode -----------------------------------------------------------
  const [radius, setRadius] = useState(60);
  const [xAdjust, setXAdjust] = useState(0);
  const [density, setDensity] = useState(0);
  const [anchor, setAnchor] = useState<"selection" | "hoop">("selection");
  const [setFabric, setSetFabric] = useState(true);
  const capOpts = useMemo<CapWarpOptions>(() => ({ radius, xAdjust, anchor, setFabric, density }), [radius, xAdjust, anchor, setFabric, density]);
  const cap = useMemo(() => planCapWarp(doc, ids, capOpts), [doc, ids, capOpts]);
  const capSkipped = [
    cap.reasons.lettering ? `${cap.reasons.lettering} lettering` : "",
    cap.reasons.locked ? `${cap.reasons.locked} locked` : "",
    cap.reasons.hidden ? `${cap.reasons.hidden} hidden` : "",
    cap.reasons.cloned ? `${cap.reasons.cloned} cloned` : "",
    cap.reasons.empty ? `${cap.reasons.empty} empty` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const applyCap = () => {
    const s = useStore.getState();
    const liveIds = scope === "selected" ? s.selection : s.doc.objects.map((o) => o.id);
    const r = planCapWarp(s.doc, liveIds, capOpts);
    if (!r.changed) {
      s.toast("Nothing to compensate — lettering, locked and hidden objects were left alone", "info");
      return;
    }
    s.commit(() => r.doc);
    const size = r.bounds ? ` · result ${dims(r.bounds.w, r.bounds.h)}` : "";
    s.toast(
      `Cap compensation applied to ${r.changed} object${r.changed === 1 ? "" : "s"}${size}${r.outsideHoop ? " · outside the hoop" : ""}`,
      r.outsideHoop ? "info" : "success",
    );
    onClose();
  };

  const applyReduction = () => {
    if (!canReduce) return;
    const s = useStore.getState();
    s.commit(() => reduction.doc);
    const pct = counts && counts.before ? Math.round((saved / counts.before) * 100) : 0;
    s.toast(
      `Reduced ${reduction.changed} object${reduction.changed === 1 ? "" : "s"} · ${fmt(counts!.before)} → ${fmt(counts!.after)} stitches (−${pct}%)`,
      "success",
    );
    onClose();
  };

  // The selected scope names objects in this document; a selected id that has
  // since gone is simply not a reduction candidate.
  const selectedCount = selection.filter((id) => doc.objects.some((o) => o.id === id)).length;
  const scopeRow = (
    <Row label="Apply to" title="Selected objects only, or every object in the design">
      <Seg
        value={scope}
        options={[
          ["selected", `Selected (${selectedCount})`, "Only the selected objects"],
          ["all", `Whole design (${doc.objects.length})`, "Every object in the design"],
        ]}
        onChange={(v) => setScope(v)}
      />
    </Row>
  );

  return (
    <Dialog
      wide
      title="Smart edit"
      onClose={onClose}
      footer={
        <>
          <span className="hint">
            {tool === "reduce"
              ? canReduce
                ? `${fmt(saved)} stitches saved (${Math.round((saved / Math.max(1, counts!.before)) * 100)}%)`
                : "Nothing to reduce yet"
              : tool === "tiny"
                ? tinyCount
                  ? `${tinyCount} object${tinyCount === 1 ? "" : "s"} to repair`
                  : "No tiny objects found"
                : cap.changed
                  ? `${cap.changed} object${cap.changed === 1 ? "" : "s"} to compensate`
                  : "Nothing to compensate"}
          </span>
          <div className="spacer" />
          <Btn onClick={onClose}>Cancel</Btn>
          {tool === "reduce" && (
            <Btn variant="primary" disabled={!canReduce} title={reduceTitle} onClick={applyReduction}>
              Apply reduction
            </Btn>
          )}
          {tool === "tiny" && (
            <Btn
              variant="primary"
              disabled={!tinyCount}
              title={tinyCount ? "Enlarge tiny objects about their centres and remove empty ones" : "No tiny objects to repair"}
              onClick={applyTiny}
            >
              Fix tiny objects
            </Btn>
          )}
          {tool === "cap" && (
            <Btn
              variant="primary"
              disabled={!cap.changed}
              title={cap.changed ? "Apply the curved-surface compensation" : "Nothing eligible in this scope"}
              onClick={applyCap}
            >
              Apply cap mode
            </Btn>
          )}
        </>
      }
    >
      <Seg
        style={{ marginBottom: 14 }}
        value={tool}
        options={[
          ["reduce", "Reduce stitches", "Lower the stitch count of dense fills and satins"],
          ["tiny", "Tiny objects", "Enlarge shapes too small to stitch cleanly"],
          ["cap", "Cap mode", "Compensate for the curved surface of a cap"],
        ]}
        onChange={setTool}
      />

      {tool === "reduce" && (
        <div style={{ display: "grid", gap: 9 }}>
          <p className="hint" style={{ marginTop: 0 }}>
            Fills become sparser, satin columns wider apart, and optional underlay is thinned where the object allows it. The engine plans both versions so the
            saving below is the real stitch count, not an estimate.
          </p>
          {scopeRow}
          <Row label="Reduction" title="How much sparser to make the rows and columns">
            <Slider value={percent} min={5} max={40} step={5} unit="%" digits={0} onChange={setPercent} />
          </Row>
          <Row label="Also thin underlay" title="Remove extra edge/cross underlay passes and thin non-automatic underlay spacing">
            <Toggle on={includeUnderlay} onChange={setIncludeUnderlay} />
          </Row>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 18,
              padding: "10px 12px",
              border: "1px solid var(--stroke, #d6d6d6)",
              borderRadius: 6,
              background: "var(--surface-2, rgba(127,127,127,.05))",
              minHeight: 44,
            }}
          >
            {planBusy ? (
              <span className="hint">Planning exact stitch counts…</span>
            ) : planError ? (
              <span className="hint warn">Could not plan the change: {planError}</span>
            ) : counts ? (
              <>
                <span className="hint">
                  Before <strong>{fmt(counts.before)}</strong>
                </span>
                <span aria-hidden>→</span>
                <span className="hint">
                  After <strong>{fmt(counts.after)}</strong>
                </span>
                <span className={saved > 0 ? "hint" : "hint warn"} style={{ marginLeft: "auto", fontWeight: 600 }}>
                  {saved > 0 ? `${fmt(saved)} fewer (${Math.round((saved / Math.max(1, counts.before)) * 100)}%)` : "No saving with these settings"}
                </span>
              </>
            ) : (
              <span className="hint">
                {reduction.changed
                  ? "Waiting for the exact stitch plan…"
                  : reduction.candidates
                    ? "None of these objects can be reduced — try the whole design or select fills/satins."
                    : "Select fill, satin or appliqué objects, or use the whole design."}
              </span>
            )}
          </div>
          {reduction.skipped > 0 && (
            <p className="hint">
              Left unchanged: {reductionSkipped(reduction.reasons) || `${reduction.skipped} objects`}. Running lines, manual stitches and lettering keep their
              stitch settings.
            </p>
          )}
          {scope === "selected" && !selectedCount && (
            <p className="hint warn">Nothing is selected. Choose “Whole design” or select the dense fills/satins on the canvas.</p>
          )}
        </div>
      )}

      {tool === "tiny" && (
        <div style={{ display: "grid", gap: 9 }}>
          <p className="hint" style={{ marginTop: 0 }}>
            Shapes smaller than the limits are enlarged about their own centre until they can be sewn; empty paths are removed. This is a repair, not the
            existing “Clean up tiny objects” command, which deletes them. Lettering, locked and hidden objects are never changed.
          </p>
          {scopeRow}
          <Row label="Smallest side" title="Every object should be at least this wide and tall">
            <Num value={minSize} unit="mm" step={0.1} min={0.5} max={10} onChange={setMinSize} />
          </Row>
          <Row label="Smallest area" title="Every object should cover at least this area">
            <Num value={minArea} unit="mm²" step={0.5} min={0} max={30} onChange={setMinArea} />
          </Row>
          <div style={{ display: "flex", gap: 18, flexWrap: "wrap", padding: "10px 12px", border: "1px solid var(--stroke, #d6d6d6)", borderRadius: 6 }}>
            <span className="hint">
              <strong>{tiny.scaled}</strong> enlarged
            </span>
            <span className="hint">
              <strong>{tiny.removed}</strong> empty removed
            </span>
            <span className="hint">
              <strong>{tiny.skipped}</strong> left alone
            </span>
            {tinySkipped && <span className="hint warn">{tinySkipped}</span>}
          </div>
          {tiny.candidates.length > 0 ? (
            <div>
              <div className="hint" style={{ marginBottom: 4 }}>
                Objects at these limits
              </div>
              <ul className="hint" style={{ margin: "0 0 0 16px", padding: 0, display: "grid", gap: 3, maxHeight: 190, overflow: "auto" }}>
                {tiny.candidates.slice(0, 12).map((c) => (
                  <li key={c.id}>
                    <strong>{c.name || "Object"}</strong> — {c.w.toFixed(1)} × {c.h.toFixed(1)} mm · {tinyAction(c, tinyOpts)}
                  </li>
                ))}
                {tiny.candidates.length > 12 && <li>…and {tiny.candidates.length - 12} more</li>}
              </ul>
            </div>
          ) : (
            <p className="hint">No objects fall below either the smallest-side or the smallest-area limit.</p>
          )}
          {tiny.reasons.tooThin > 0 && (
            <p className="hint warn">
              An object needing more than ×8 enlargement is usually a stray line or a slip of the pen. Delete or redraw those rather than stretching them across
              the hoop.
            </p>
          )}
          {scope === "selected" && !selectedCount && (
            <p className="hint warn">Nothing is selected. Choose “Whole design” or select the small objects on the canvas.</p>
          )}
        </div>
      )}

      {tool === "cap" && (
        <div style={{ display: "grid", gap: 9 }}>
          <p className="hint" style={{ marginTop: 0 }}>
            A cap crown is cylindrical: at a distance <em>y</em> from its centre the fabric follows an arc <em>R</em>·asin(<em>y</em>/<em>R</em>). The design is
            pre-distorted by that arc length so it looks right when wrapped around the crown. Use a radius that matches the cap frame; very tall designs may
            need a larger crown radius.
          </p>
          {scopeRow}
          <Row label="Crown radius" title="Radius of the cap's curved surface; the design is bent around it">
            <Slider value={radius} min={30} max={150} step={1} unit="mm" digits={0} onChange={setRadius} />
          </Row>
          <Row label="Horizontal adjustment" title="Widen or narrow the design across the crown (positive widens)">
            <Slider value={xAdjust} min={-15} max={15} step={1} unit="%" digits={0} onChange={setXAdjust} />
          </Row>
          <Row label="Tighten for pile" title="Make fills and satins denser to compensate for cap pile (positive = tighter)">
            <Slider value={density} min={0} max={15} step={1} unit="%" digits={0} onChange={setDensity} />
          </Row>
          <Row label="Anchor" title="Use the selected objects' centre or the hoop centre as the crown's middle">
            <Seg
              value={anchor}
              options={[
                ["selection", "Selection centre", "Bend about the middle of the selected objects"],
                ["hoop", "Hoop centre", "Bend about the middle of the hoop"],
              ]}
              onChange={setAnchor}
            />
          </Row>
          <Row label="Set fabric to cap" title="Also set the design's fabric so later presets start from cap values">
            <Toggle on={setFabric} onChange={setSetFabric} />
          </Row>
          <div style={{ display: "grid", gap: 5, padding: "10px 12px", border: "1px solid var(--stroke, #d6d6d6)", borderRadius: 6 }}>
            <span className="hint">
              {cap.bounds ? `Result ${dims(cap.bounds.w, cap.bounds.h)}` : "No visible result"} · crown centre {cap.center[0].toFixed(1)},{" "}
              {cap.center[1].toFixed(1)} mm
            </span>
            <span className="hint">
              {cap.changed} of {cap.candidates} object{cap.candidates === 1 ? "" : "s"} compensated
              {cap.skipped ? ` · ${capSkipped || `${cap.skipped} skipped`}` : ""}
            </span>
            {cap.clamped > 0 && (
              <span className="hint warn">
                {cap.clamped} object{cap.clamped === 1 ? "" : "s"} reach beyond the crown's half-turn and are clamped at the edge. Increase the radius or reduce
                the design height.
              </span>
            )}
            {cap.outsideHoop && (
              <span className="hint warn">The compensated design extends outside the current hoop. Fit it in the hoop or use a cap frame that holds it.</span>
            )}
          </div>
          {scope === "selected" && !selectedCount && (
            <p className="hint warn">Nothing is selected. Choose “Whole design” or select the objects to compensate.</p>
          )}
          {cap.skipped > 0 && cap.reasons.lettering > 0 && (
            <p className="hint">
              Lettering stays parametric and is left unchanged. Convert it to outlines first (Path ▸ Convert) if it must follow the cap curve.
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}
