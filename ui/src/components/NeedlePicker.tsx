// The needle a selected part's colour sews on, inside the Properties panel's
// Needle section: select a part and pick the numbered machine needle for its
// colour. Every part of that colour follows it.

import { inkOn } from "../lib/threads";
import { needleOfThread } from "../lib/needleBoard";
import { setupOfDesign, spoolsOf, useMachineSetups } from "../lib/needleSetup";
import { assignToNeedle } from "../lib/needleBoardStore";
import { useStore } from "../store";
import type { DesignObject } from "../types";
import { Btn, Row } from "./ui";

/** Mixed: the selected objects sew on different needles. */
const MIXED = -2;

/** `subject` names what the parts belong to (e.g. "this lettering") in titles and toasts. */
export function NeedlePicker({ objects, subject }: { objects: DesignObject[]; subject?: string }) {
  const doc = useStore((s) => s.doc);
  // the board lives on the device, so redraw when it changes
  useMachineSetups();
  const setup = setupOfDesign(doc.machine.profile);
  const spools = spoolsOf(setup, doc.threads);
  const needleById = new Map(doc.threads.map((t) => [t.id, needleOfThread(t)]));
  const needles = objects.map((o) => {
    const n = needleById.get(o.thread) ?? -1;
    return n >= 0 && n < spools.length ? n : -1;
  });
  const sameNeedle = needles.length > 0 && needles.every((n) => n === needles[0]);
  const current = sameNeedle ? needles[0] : MIXED;
  const ids = objects.map((o) => o.id);
  const count = objects.length;
  const one = subject ?? (count === 1 ? objects[0].name || "Part" : "");
  const assign = (index: number) => {
    const r = assignToNeedle(ids, index);
    if (!r) return;
    const s = useStore.getState();
    if (subject) s.toast(`${subject.charAt(0).toUpperCase()}${subject.slice(1)} now sews with needle ${index + 1}`, "success");
    else if (r.count === 1) s.toast(`“${one}” now sews with needle ${index + 1}`, "success");
    else if (r.count > 1) s.toast(`${r.count} parts now sew with needle ${index + 1}`, "success");
  };
  const objectWord = subject ?? (count === 1 ? "this object" : "the selected objects");
  return (
    <div className="flex flex-col gap-1.5 pb-1">
      <Row
        label="Needle"
        className="!grid-cols-[minmax(0,1fr)] !gap-0.5 !min-h-0"
        title={`The needle on your machine that sews ${objectWord}. Pick a needle; every part of the colour follows it.`}
      >
        <div className="flex flex-wrap gap-1" role="group" aria-label="Needle">
          {spools.map((sp, i) => {
            const name = sp.name || sp.color.toUpperCase();
            const on = current === i;
            return (
              <Btn
                key={i}
                type="button"
                variant={on ? "primary" : "secondary"}
                size="small"
                iconOnly
                className="size-8 rounded-[var(--r-full)]"
                style={{ background: sp.color, color: inkOn(sp.color)}}
                aria-label={`Needle ${i + 1}: ${name}`}
                aria-pressed={on}
                title={`Needle ${i + 1} · ${name} — sew ${objectWord} with it`}
                onClick={() => assign(i)}
              >
                {i + 1}
              </Btn>
            );
          })}
        </div>
      </Row>
      {current === MIXED && <p className="m-0 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">These colours use different needles. Pick one to sew them all.</p>}
      {current === -1 && <p className="m-0 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">Pick the needle that sews this colour.</p>}
    </div>
  );
}
