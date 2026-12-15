// The needle a selected object sews on, and the colour of that needle, inside
// the Properties panel's Thread section: select an object, pick its needle,
// then change the needle's colour without leaving the object.

import { inkOn } from "../lib/threads";
import { needleForColour, setupOfDesign, spoolsOf, useMachineSetups } from "../lib/needleSetup";
import { assignToNeedle, changeNeedleColour } from "../lib/needleBoardStore";
import { useStore } from "../store";
import type { DesignObject } from "../types";
import { Row } from "./ui";

/** Mixed: the selected objects sew on different needles. */
const MIXED = -2;

/** `subject` names what the parts belong to (e.g. "this lettering") in titles and toasts. */
export function NeedlePicker({ objects, subject }: { objects: DesignObject[]; subject?: string }) {
  const doc = useStore((s) => s.doc);
  // the board lives on the device, so redraw when it changes
  useMachineSetups();
  const setup = setupOfDesign(doc.machine.profile);
  const spools = spoolsOf(setup, doc.threads);
  const colourOf = new Map(doc.threads.map((t) => [t.id, t.color.toLowerCase()]));
  const colours = objects.map((o) => colourOf.get(o.thread));
  const sameColour = colours.length > 0 && colours.every((c) => c === colours[0]);
  const needles = colours.map((c) => needleForColour(spools, c));
  const sameNeedle = needles.length > 0 && needles.every((n) => n === needles[0]);
  const current = sameNeedle ? needles[0] : MIXED;
  // every needle that carries the selection's colour (two needles can share one)
  const carrying = sameColour && colours[0] ? spools.map((sp, i) => (sp.color.toLowerCase() === colours[0] ? i : -1)).filter((i) => i >= 0) : [];
  const ids = objects.map((o) => o.id);
  const count = objects.length;
  const one = subject ?? (count === 1 ? objects[0].name || "Part" : "");
  const assign = (index: number) => {
    if (carrying.includes(index)) return;
    const r = assignToNeedle(ids, index);
    if (!r) return;
    const s = useStore.getState();
    if (subject) s.toast(`${subject.charAt(0).toUpperCase()}${subject.slice(1)} now sews with needle ${index + 1}`, "success");
    else if (r.count === 1) s.toast(`“${one}” now sews with needle ${index + 1}`, "success");
    else if (r.count > 1) s.toast(`${r.count} parts now sew with needle ${index + 1}`, "success");
  };
  const active = current >= 0 ? spools[current] : null;
  const objectWord = subject ?? (count === 1 ? "this object" : "the selected objects");
  const shared =
    carrying.length > 1
      ? `${carrying
          .slice(0, -1)
          .map((i) => i + 1)
          .join(", ")} and ${carrying[carrying.length - 1] + 1}`
      : "";
  return (
    <div className="needle-pick">
      <Row label="Needle" className="thread-stack" title={`The needle on your machine that sews ${objectWord}. Pick a needle for ${objectWord}.`}>
        <div className="needle-chips" role="group" aria-label="Needle">
          {spools.map((sp, i) => {
            const name = sp.name || sp.color.toUpperCase();
            const on = carrying.includes(i);
            return (
              <button
                key={i}
                type="button"
                className={`needle-chip ${on ? "on" : ""}`}
                style={{ background: sp.color, color: inkOn(sp.color) }}
                aria-label={`Needle ${i + 1}: ${name}`}
                aria-pressed={on}
                title={`Needle ${i + 1} · ${name} — sew ${objectWord} with it`}
                onClick={() => assign(i)}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      </Row>
      {active && current >= 0 && (
        <Row
          label="Needle colour"
          className="thread-stack"
          title={`Change the colour of the thread in needle ${current + 1}. Every part that sews with this needle changes colour too.`}
        >
          <span className="needle-colour">
            <input
              type="color"
              className="nd-swatch"
              value={active.color}
              aria-label={`Colour in needle ${current + 1}`}
              title={`Change the colour in needle ${current + 1} — every part on it changes too`}
              onChange={(e) => changeNeedleColour(current, e.target.value)}
            />
            <span className="needle-colour-meta">
              <b>{active.name || active.color.toUpperCase()}</b>
              <span className="stat">
                {active.color.toUpperCase()} · needle {current + 1}
              </span>
            </span>
          </span>
        </Row>
      )}
      {current === MIXED && <p className="hint needle-hint">These objects use different needles. Pick one to sew them all.</p>}
      {current === -1 && (
        <p className="hint needle-hint">
          {sameColour
            ? `This colour is not on a needle. Pick a needle to sew ${count === 1 ? "it" : "them"}.`
            : "These colours are not on a needle. Pick a needle to sew them all."}
        </p>
      )}
      {carrying.length > 1 && <p className="hint needle-hint">Needles {shared} share this colour.</p>}
    </div>
  );
}
