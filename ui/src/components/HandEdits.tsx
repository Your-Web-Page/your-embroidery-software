// Stitch settings set by hand that a fabric preset leaves as they are: a dot
// after the setting's label (click it for the preset's value again) and a
// line under the stitch defaults with all of them and one Reset.

import { ArrowRotateLeft as RotateCcw } from "@gravity-ui/icons";
import { useMemo, type ReactNode } from "react";
import { calibratedDefaults, calibrationFor } from "../lib/calibration";
import { handEditsOffPreset, presetSetOf, resetHandEdits } from "../lib/fabricPresets";
import { settingText, valueText } from "../lib/stitchDefaults";
import { useStore } from "../store";
import type { DesignObject } from "../types";
import { Btn } from "./ui";

/** "0.35 mm", "on": a preset setting's value (its numbers are all lengths). */
const valueMm = (v: unknown) => (typeof v === "number" ? `${valueText(v)} mm` : valueText(v));

/** Where the values come from: the preset in force, else the standard values (with the fabric's calibration). */
const source = (preset: boolean) => (preset ? "preset's" : "standard");
const values = (n: number) => `${n} ${n === 1 ? "value" : "values"}`;

/**
 * The settings of `objects` set by hand that differ from what the preset
 * gives them (the fabric's calibration on top), while a preset or a
 * calibration is in force; none without either: nothing to keep them from.
 */
export function useHandEdits(objects: DesignObject[]): { preset: boolean; edits: ReturnType<typeof handEditsOffPreset> } {
  const options = useStore((s) => s.doc.options);
  const fabric = useStore((s) => s.doc.fabric);
  // re-read when the calibration dialog closes (the calibration lives on the device)
  useStore((s) => s.dialog);
  const preset = !!presetSetOf({ options });
  if (!preset && !calibrationFor(fabric)) return { preset, edits: [] };
  const cal = calibratedDefaults(fabric);
  return { preset, edits: objects.flatMap((o) => handEditsOffPreset({ options, fabric }, o, cal)) };
}

/** The objects `ids` with their settings set by hand (`keys` of them, else all) back to the preset's values: one undo step. */
function reset(ids: string[], keys?: string[]) {
  useStore.getState().commit((d) => resetHandEdits(d, ids, calibratedDefaults(d.fabric), keys));
}

/** The marker after the label of setting `key` (null when it isn't set by hand); a click resets it on `targets`. */
export function handMark({ preset, edits }: ReturnType<typeof useHandEdits>, key: string, targets: string[]): ReactNode {
  const edit = edits.find((e) => e.key === key);
  if (!edit) return null;
  return (
    <Btn
      variant="subtle"
      size="small"
      iconOnly
      className="size-5 p-0 align-middle"
      aria-label={`Back to the ${source(preset)} value`}
      title={`Set by hand — a new fabric or preset keeps it\nClick to go back to the ${source(preset)} ${valueMm(edit.preset)}`}
      onClick={(e) => {
        e.preventDefault();
        reset(targets, [edit.key]);
      }}
    >
      <RotateCcw width={10} height={10} />
    </Btn>
  );
}

/** "2 values set by hand · Reset" under the stitch defaults, for the objects the panel edits. */
export function HandEditsLine({ targets }: { targets: string[] }) {
  const all = useStore((s) => s.doc.objects);
  const { preset, edits } = useHandEdits(useMemo(() => all.filter((o) => targets.includes(o.id)), [all, targets]));
  if (!edits.length) return null;
  const n = edits.length;
  const list = [...new Map(edits.map((e) => [e.key, e])).values()].map((e) => `${settingText(e.key, e.value)} (${source(preset)} ${valueText(e.preset)})`);
  return (
    <div className="mb-1.5 mt-[-4px] flex items-center gap-1.5 text-[length:var(--fs-xs)] text-[var(--muted)]">
      <span className="size-1.5 flex-none rounded-[var(--r-full)] bg-[var(--accent-text)]" aria-hidden />
      <span title={`Kept when you change the fabric or preset:\n${list.join(", ")}`}>{values(n)} set by hand</span>
      <Btn
        variant="subtle"
        size="small"
        title={`Put the ${source(preset)} values back on ${n === 1 ? "this setting" : `these ${n} settings`} (Undo restores them)`}
        onClick={() => {
          reset(targets);
          useStore.getState().toast(`Reset ${values(n)} set by hand`, "success");
        }}
      >
        Reset
      </Btn>
    </div>
  );
}
