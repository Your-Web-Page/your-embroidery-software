// Knockdown (laydown stitch): a light netting sewn first that flattens the pile
// of towels, fleece and faux fur so the embroidery doesn't sink in. One tool,
// two scopes:
//
// - Whole design: automatic — the engine lays the net under everything and it
//   follows every edit (a design setting, saved with the design).
// - Under the selection: an ordinary fill object under the selected objects
//   (their outline grown, or a rectangle / circle around them), editable and
//   reorderable like any other object.
//
// Both use the same words: reach, keep holes, stitch length, colour.

import { useState } from "react";
import { defaultDesignOptions } from "../lib/geometry";
import { createKnockdown, DEFAULT_KNOCKDOWN, type JoinStyle, type KnockdownSelectionOptions } from "../lib/knockdown";
import { useStore } from "../store";
import type { DesignOptions } from "../types";
import { Dialog, Num, Row, Seg, Toggle, Btn } from "./ui";
import { loadMerged, safeSetItem } from "../lib/storage";

type Scope = "design" | "selection";
let pendingScope: Scope | null = null;

/** Open the knockdown dialog (on the selection when there is one). */
export function openKnockdown(scope?: Scope) {
  pendingScope = scope ?? null;
  useStore.getState().setDialog("knockdown");
}

const KEY = "yes.knockdown";
const loadSelection = (): KnockdownSelectionOptions => {
  return loadMerged(KEY, DEFAULT_KNOCKDOWN);
};

const JOINS: [JoinStyle, string, string][] = [
  ["round", "Round", "Rounded outer corners — smooth and gentle on soft fabrics"],
  ["mitre", "Mitre", "Sharp pointed corners (clipped if longer than the mitre limit)"],
  ["bevel", "Bevel", "Flat-cut corners — avoids bulky points on tight turns"],
];

function ColourRow({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const fabricColor = useStore((s) => s.fabricColor);
  const color = value || fabricColor;
  const matches = color.toLowerCase() === fabricColor.toLowerCase();
  return (
    <Row label="Colour" title="Colour for the knockdown net — usually matched to the fabric so it blends in">
      <div className="flex items-center gap-[var(--sp-1-5)]">
        <input type="color" className="h-[var(--sp-6)] w-[calc(var(--sp-unit)*8.5)] cursor-pointer rounded-[var(--r-md)] border border-[var(--border)] bg-transparent p-0" value={color} onChange={(e) => onChange(e.target.value)} title="Choose knockdown colour" />
        <Btn
          variant="subtle"
          size="small"
          disabled={matches}
          title={matches ? "Already matches the current fabric colour" : "Match the current fabric colour so the net blends in"}
          onClick={() => onChange(fabricColor)}
        >
          Fabric
        </Btn>
      </div>
    </Row>
  );
}

/** The whole design's knockdown (a design setting: live, no Create). */
export function DesignKnockdownFields({ o, set }: { o: DesignOptions; set: (p: Partial<DesignOptions>) => void }) {
  const fabricColor = useStore((s) => s.fabricColor);
  const on = !!o.knockdown;
  return (
    <>
      <Row
        label="Knockdown"
        title="A light netting sewn first under the whole design to flatten fluffy fabrics like towels, fleece or faux fur — updates automatically as you edit"
      >
        <Toggle on={on} onChange={(v) => set(v ? { knockdown: true, knockdownColor: o.knockdownColor || fabricColor } : { knockdown: false })} />
      </Row>
      {on && (
        <>
          <Row label="Reach" title="How far the net extends beyond the edges of the design">
            <Num value={o.knockdownOffset ?? 2} unit="mm" step={0.5} min={0} max={15} onChange={(v) => set({ knockdownOffset: v })} />
          </Row>
          <Row label="Keep holes" title="Leave the fabric pile standing inside open holes (such as the insides of letters and gaps)">
            <Toggle on={!!o.knockdownHoles} onChange={(v) => set({ knockdownHoles: v })} />
          </Row>
          <Row label="Net" title="Single: one light layer. Crossed: two layers at 90° to hold down deep pile">
            <Seg
              value={o.knockdownLayers ?? 2}
              onChange={(v) => set({ knockdownLayers: v })}
              options={[
                [1, "Single", "One light layer of stitches — faster for short pile"],
                [2, "Crossed", "Two layers crossing at 90° — holds down deep towels and fleece"],
              ]}
            />
          </Row>
          <Row label="Spacing" title="Distance between rows — 1.5–2 mm for deep pile, 2–2.5 mm for medium pile">
            <Num value={o.knockdownSpacing ?? 2} unit="mm" step={0.25} min={0.5} max={6} onChange={(v) => set({ knockdownSpacing: v })} />
          </Row>
          <Row label="Stitch length" title="Longer stitches (around 4 mm) bridge over fabric loops smoothly without sinking in">
            <Num value={o.knockdownLength ?? 4} unit="mm" step={0.5} min={1} max={8} onChange={(v) => set({ knockdownLength: v })} />
          </Row>
          <Row label="Angle" title="Direction of the knockdown rows — 45° lies smoothly across most fabric weaves">
            <Num value={o.knockdownAngle ?? 45} unit="°" step={15} onChange={(v) => set({ knockdownAngle: v })} />
          </Row>
          <ColourRow value={o.knockdownColor ?? ""} onChange={(v) => set({ knockdownColor: v })} />
        </>
      )}
    </>
  );
}

/** A knockdown object under the selection. */
function SelectionKnockdownFields({ o, set }: { o: KnockdownSelectionOptions; set: (p: Partial<KnockdownSelectionOptions>) => void }) {
  return (
    <>
      <Row label="Reach" title="How far the knockdown extends beyond the selected objects (negative shrinks it inside)">
        <Num value={o.offset} unit="mm" step={0.5} min={-50} max={50} onChange={(v) => set({ offset: v })} />
      </Row>
      <Row label="Keep holes" title="Leave the fabric pile standing inside open holes (such as the insides of letters and gaps)">
        <Toggle on={o.keepHoles} onChange={(v) => set({ keepHoles: v })} />
      </Row>
      <Row label="Corners" title="Corner shape of the expanded knockdown outline">
        <Seg value={o.join} onChange={(v) => set({ join: v })} options={JOINS} />
      </Row>
      {(o.join === "mitre" || (o.frame === "rect" && o.frameJoin === "mitre")) && (
        <Row label="Mitre limit" title="Clips sharp pointed corners if they stick out further than this multiple of Reach — prevents long spikes">
          <Num value={o.mitreLimit} step={0.5} min={0.1} max={50} onChange={(v) => set({ mitreLimit: v })} />
        </Row>
      )}
      <Row label="Shape" title="Follow the design's outline, or place a rectangle or circle around it for an embossed frame look">
        <Seg
          value={o.frame}
          onChange={(v) => set({ frame: v })}
          options={[
            ["none", "Design", "Follow the outline of the selected objects"],
            ["rect", "Rectangle", "Place a rectangular knockdown patch around the selection"],
            ["circle", "Circle", "Place a circular knockdown patch around the selection"],
          ]}
        />
      </Row>
      {o.frame !== "none" && (
        <>
          <Row label="Shape margin" title="Extra space between the design outline and the outer rectangle or circle">
            <Num value={o.frameOffset} unit="mm" step={0.5} min={0} max={50} onChange={(v) => set({ frameOffset: v })} />
          </Row>
          {o.frame === "rect" && (
            <Row label="Shape corners" title="Corner style of the outer rectangle">
              <Seg value={o.frameJoin} onChange={(v) => set({ frameJoin: v })} options={JOINS} />
            </Row>
          )}
          <Row
            label="Cut out design"
            title="On: knocks down only the frame around the design for an embossed look. Off: flattens the entire shape including beneath the design"
          >
            <Toggle on={!o.frameOnly} onChange={(v) => set({ frameOnly: !v })} />
          </Row>
        </>
      )}
      <Row label="Stitch length" title="Long stitches bridge over fabric loops smoothly — rows are spaced automatically with a criss-cross underlay beneath">
        <Num value={o.stitchLength} unit="mm" step={0.5} min={0.5} max={10} onChange={(v) => set({ stitchLength: v })} />
      </Row>
      <ColourRow value={o.color} onChange={(v) => set({ color: v })} />
    </>
  );
}

export function KnockdownDialog({ onClose }: { onClose: () => void }) {
  const hasSel = useStore((s) => s.selection.length > 0);
  const options = useStore((s) => s.doc.options) ?? defaultDesignOptions();
  const [scope, setScope] = useState<Scope>(() => {
    const p = pendingScope;
    pendingScope = null;
    return p ?? (useStore.getState().selection.length ? "selection" : "design");
  });
  const [kd, setKd] = useState(loadSelection);
  const [busy, setBusy] = useState(false);
  const setSelection = (p: Partial<KnockdownSelectionOptions>) =>
    setKd((v) => {
      const next = { ...v, ...p };
      safeSetItem(KEY, JSON.stringify(next));
      return next;
    });
  const setDesign = (p: Partial<DesignOptions>) => useStore.getState().commit((d) => ({ ...d, options: { ...(d.options ?? defaultDesignOptions()), ...p } }));
  const create = async () => {
    setBusy(true);
    try {
      const n = await createKnockdown(kd);
      if (n) {
        useStore.getState().toast(`Knockdown with ${n} outline${n > 1 ? "s" : ""} created — sewn before the selection`, "success");
        onClose();
      } else {
        useStore.getState().toast("No knockdown outline could be created from the selected objects", "error");
        setBusy(false);
      }
    } catch (e) {
      useStore.getState().toast(String((e as Error).message ?? e), "error");
      setBusy(false);
    }
  };
  return (
    <Dialog
      live
      title="Knockdown"
      onClose={onClose}
      footer={
        scope === "design" ? (
          <>
            <div className="flex-1" />
            <Btn variant="primary" onClick={onClose}>
              Done
            </Btn>
          </>
        ) : (
          <>
            <div className="flex-1" />
            <Btn onClick={onClose}>Cancel</Btn>
            <Btn
              variant="primary"
              disabled={!hasSel || busy}
              onClick={create}
              title={
                !hasSel
                  ? "Select one or more objects on the canvas first"
                  : busy
                    ? "Building knockdown fill…"
                    : "Create an editable knockdown fill sewn beneath the selection"
              }
            >
              {busy ? "Working…" : "Create knockdown"}
            </Btn>
          </>
        )
      }
    >
      <Seg
        full
        style={{ marginBottom: "var(--sp-2-5)"}}
        value={scope}
        options={
          [
            ["design", "Whole design", "Automatic light netting under the entire design — updates with every edit"],
            ["selection", "Under the selection", "Creates an editable fill object sewn beneath the selected objects"],
          ] as const
        }
        onChange={(v) => setScope(v)}
      />
      {scope === "design" ? (
        <>
          <DesignKnockdownFields o={options} set={setDesign} />
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            A light netting sewn first to flatten fluffy fabrics like towels, fleece or faux fur. Saved with the design and updated with every edit.
          </p>
        </>
      ) : (
        <>
          {!hasSel && <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]">Select the objects to knock down first.</p>}
          <SelectionKnockdownFields o={kd} set={setSelection} />
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Creates an editable fill sewn beneath the selection — reorder, reshape or recolour it like any other object.</p>
        </>
      )}
    </Dialog>
  );
}
