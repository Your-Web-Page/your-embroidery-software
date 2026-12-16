// Sewing commands of objects (per-object stitch-out commands):
// start and end point, what follows it (Automatic / Trim / Jump / Sew, see
// lib/links) and stop after, lock stitches, minimum stitch and
// jump. For several objects — a lettering's characters, a selection — the
// settings apply to all of them, and "after" means after the last one sewn.

import { LINK_CHOICES, connectionAfter, describeConnection, linkChoiceOf, tiesOf, tiesPatch } from "../lib/links";
import { objectBounds, unionBoxes } from "../lib/geometry";
import { AnchorGrid } from "./AnchorGrid";
import { useStore } from "../store";
import { setLinkChoice } from "./linkMenu";
import type { DesignObject } from "../types";
import { Num, Row, Section, Seg, Toggle, Btn } from "./ui";

/** A value of the object's own, or the design default (shown dimmed) until set. */
export function OwnValue({
  label,
  title,
  value,
  fallback,
  onChange,
}: {
  label: string;
  title: string;
  value: number | undefined;
  fallback: number;
  onChange: (v: number | undefined) => void;
}) {
  return (
    <Row label={label} title={title}>
      <span className="flex w-full min-w-0 items-center gap-1.5">
        <span
          className="min-w-0 flex-1"
          style={{ opacity: value == null ? 0.55 : 1}}
          title={
            value == null
              ? "Using the design default from Design ▸ Stitch-out — enter a value to override"
              : "Custom value for this object — click Default to inherit from Design ▸ Stitch-out"
          }
        >
          <Num value={value ?? fallback} step={0.1} min={0} max={20} unit="mm" onChange={(v) => onChange(v)} />
        </span>
        {value != null && (
          <Btn
            variant="subtle"
            size="small"
            className="shrink-0"
            title="Clear this override and use the design default from Design ▸ Stitch-out"
            onClick={() => onChange(undefined)}
          >
            Default
          </Btn>
        )}
      </span>
    </Row>
  );
}

const LOCKS = [
  ["both", "Both", "Sew anchor lock stitches at both the start (tie-in) and end (tie-out)"],
  ["start", "Start", "Sew anchor lock stitches only at the start (tie-in)"],
  ["end", "End", "Sew anchor lock stitches only at the end (tie-out)"],
  ["none", "None", "No lock stitches — only recommended when other stitches cover both ends"],
] as const;

export function CommandsSection({ objects }: { objects: DesignObject[] }) {
  const machine = useStore((s) => s.doc.machine);
  const order = useStore((s) => s.doc.objects);
  const plan = useStore((s) => s.plan);
  if (!objects.length) return null;
  const one = objects.length === 1 ? objects[0] : null;
  // "after": the last of them in the stitch order
  const last = [...objects].sort((a, b) => order.indexOf(a) - order.indexOf(b)).at(-1)!;
  const ids = new Set(objects.map((o) => o.id));
  const choice = linkChoiceOf(last);
  const conn = connectionAfter(plan, { objects: order }, last.id);
  const all = (p: Partial<DesignObject>) => useStore.getState().updateObject([...ids], p);
  // the selection's pins: its first object sewn starts, its last one ends
  const free = [...objects].filter((o) => !o.locked).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const pinFirst = free[0] ?? null;
  const pinLast = free.at(-1) ?? null;
  const selBox = unionBoxes(free.map(objectBounds));
  const ties = objects.every((o) => tiesOf(o) === tiesOf(objects[0])) ? tiesOf(objects[0]) : null;
  const same = <T,>(f: (o: DesignObject) => T) => (objects.every((o) => f(o) === f(objects[0])) ? f(objects[0]) : undefined);
  return (
    <Section title="Commands" defaultOpen={!!(one?.start || one?.end || choice !== "auto" || last.stopAfter)}>
      {(["start", "end"] as const).map((k) => {
        const target = k === "start" ? pinFirst : pinLast;
        return (
          <Row
            key={k}
            label={k === "start" ? "Start at" : "End at"}
            title={
              k === "start"
                ? "Where the machine begins: it cuts the thread, moves to this point of the selection, then jumps on to where the first object sewn really starts — drag the S pin on the canvas for anywhere else"
                : "Where the machine stops: after the last object sewn is finished and tied off, it moves to this point of the selection — drag the E pin on the canvas for anywhere else"
            }
          >
            <span className="flex w-full min-w-0 flex-wrap items-center gap-1.5">
              <AnchorGrid
                label={k === "start" ? "Start point" : "End point"}
                value={target?.[k]}
                box={selBox}
                disabled={!target}
                onPick={(p) => target && useStore.getState().updateObject(target.id, k === "start" ? { start: p } : { end: p })}
              />
              <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">{target?.[k] ? `${target[k]![0].toFixed(1)}, ${target[k]![1].toFixed(1)} mm` : "auto"}</span>
              {objects.some((o) => o[k]) && (
                <Btn
                  variant="subtle"
                  size="small"
                  title={k === "start" ? "Back to automatic: the nearest point to the previous object" : "Back to automatic: where the engine ends it"}
                  onClick={() => all(k === "start" ? { start: undefined } : { end: undefined })}
                >
                  Auto
                </Btn>
              )}
            </span>
          </Row>
        );
      })}

      <Row
        label="After it"
        className="row-seg"
        title={`What the needle does between ${one ? "this object" : "the last selected object"} and the next one — you can also click the line between two objects on the canvas (View ▸ Jump stitches)`}
      >
        <Seg
          full
          value={choice}
          options={LINK_CHOICES.map((c) => [c.id, c.label === "Automatic" ? "Auto" : c.label, c.hint] as const)}
          onChange={(id) => setLinkChoice([last.id], id)}
        />
      </Row>
      {conn && (
        <p className={`mb-2.5 my-1 text-[length:var(--fs-xs)] leading-[var(--lh-copy)] ${conn.visible && choice !== "auto" ? "text-[var(--warning-text)]" : "text-[var(--muted)]"}`}>
          {choice === "auto" ? "Automatic: " : "Now: "}
          {describeConnection(conn)}
        </p>
      )}
      <Row
        label="Stop after"
        title={`Pause the machine after sewing ${one ? "this object" : "the last selected object"} — useful for placing appliqué fabric, puff foam or checking alignment`}
      >
        <Toggle on={last.stopAfter} onChange={(v) => useStore.getState().updateObject(last.id, { stopAfter: v })} />
      </Row>
      <Row label="Locks" className="row-seg" title="Tiny anchor stitches (tie-in and tie-out) so the thread won't unravel — choose their shape in Design ▸ Stitch-out">
        <Seg full value={ties} options={LOCKS} onChange={(v) => all(tiesPatch(v))} />
      </Row>
      <Row
        label="Force lock"
        title="Always sew anchor locks at the end of this object and the start of the next, even without a trim between them — prevents unravelling if you hand-snip jump threads later"
      >
        <Toggle on={objects.every((o) => !!o.forceLock)} onChange={(v) => all({ forceLock: v || undefined })} />
      </Row>
      <OwnValue
        label="Min. stitch"
        title="Drop stitches shorter than this — prevents thread nests, stiff bumps and needle breaks. Default comes from Design ▸ Stitch-out"
        value={same((o) => o.minStitch)}
        fallback={machine.minStitch}
        onChange={(v) => all({ minStitch: v })}
      />
      {choice === "auto" && (
        <OwnValue
          label="Min. jump"
          title="Sew straight across gaps up to this length without locking or trimming — saves time on small jumps. Default matches the trim distance in Design ▸ Stitch-out"
          value={same((o) => o.minJump)}
          fallback={machine.trimDistance}
          onChange={(v) => all({ minJump: v })}
        />
      )}
    </Section>
  );
}
