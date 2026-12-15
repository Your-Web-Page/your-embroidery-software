// Multicolour satin: split the selected satin into colour stripes across its
// width from its Properties section.

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { splitSatin, type Stripe } from "../lib/multicolorSatin";
import { needleOfThread } from "../lib/needleBoard";
import { ensureNeedleThread } from "../lib/needleBoardStore";
import { setupOfDesign, spoolsOf, useMachineSetups } from "../lib/needleSetup";
import { useStore } from "../store";
import type { DesignObject } from "../types";
import { NeedleColourPicker } from "./NeedleColourPicker";
import { Num, Row, Btn } from "./ui";

export function MulticolorSatin({ o }: { o: DesignObject }) {
  const doc = useStore((s) => s.doc);
  useMachineSetups();
  const spools = spoolsOf(setupOfDesign(doc.machine.profile), doc.threads);
  const currentNeedle = needleOfThread(doc.threads.find((t) => t.id === o.thread));
  const otherNeedle = spools.findIndex((_, i) => i !== currentNeedle);
  const other = otherNeedle >= 0 ? (doc.threads.find((t) => needleOfThread(t) === otherNeedle)?.id ?? o.thread) : o.thread;
  const [stripes, setStripes] = useState<Stripe[]>([
    { thread: o.thread, width: 1 },
    { thread: other, width: 1 },
  ]);
  const [overlap, setOverlap] = useState(0.2);
  const set = (i: number, p: Partial<Stripe>) => setStripes(stripes.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const split = () => {
    const parts = splitSatin(o, stripes, overlap);
    if (!parts) {
      useStore.getState().toast("Could not split this satin column — check that it has valid rails and at least two stripes", "error");
      return;
    }
    const s = useStore.getState();
    s.commit((d) => {
      const i = d.objects.findIndex((x) => x.id === o.id);
      const objects = [...d.objects];
      objects.splice(i, 1, ...parts);
      return { ...d, objects };
    });
    s.select(parts.map((p) => p.id));
    s.toast(`Split into ${parts.length} stripes (Undo restores the single column)`, "success");
  };
  return (
    <div className="mc-satin">
      <p className="hint" style={{ margin: "0 0 6px" }}>
        Widths are proportions across the column (e.g. 1× and 2× gives a 1:2 split). Replaces this column — Undo restores the single column.
      </p>
      {stripes.map((st, i) => (
        <div key={i} className="mc-stripe">
          <span className="stat">{i + 1}</span>
          <NeedleColourPicker value={st.thread} onPick={(t) => set(i, { thread: t })} label={`Stripe ${i + 1} needle`} />
          <span title="Relative width of this stripe compared with the others (e.g. 2× is twice as wide as 1×)">
            <Num value={st.width} step={0.5} min={0.1} max={10} digits={1} unit="×" onChange={(v) => set(i, { width: v })} />
          </span>
          {stripes.length > 2 && (
            <Btn
              variant="subtle"
              size="small"
              title="Remove this stripe"
              aria-label="Remove stripe"
              onClick={() => setStripes(stripes.filter((_, k) => k !== i))}
            >
              <Trash2 size={12} />
            </Btn>
          )}
        </div>
      ))}
      <div className="mc-actions">
        <Btn
          variant="subtle"
          size="small"
          title="Add another colour stripe across the satin column"
          onClick={() => {
            const used = new Set(stripes.map((st) => needleOfThread(doc.threads.find((t) => t.id === st.thread))));
            let next = spools.findIndex((_, i) => !used.has(i));
            if (next < 0 && spools.length) next = stripes.length % spools.length;
            setStripes([...stripes, { thread: (next >= 0 ? ensureNeedleThread(next, false, false) : null) ?? o.thread, width: 1 }]);
          }}
        >
          <Plus size={12} /> Stripe
        </Btn>
        <Row label="Overlap" title="How far each stripe tucks under its neighbour so no gap opens between colours on fabric">
          <Num value={overlap} step={0.1} min={0} max={1.5} unit="mm" onChange={setOverlap} />
        </Row>
        <Btn
          variant="primary"
          size="small"
          onClick={split}
          title="Replace this column with one satin column per stripe (the first keeps the underlay; Undo restores the single column)"
        >
          Split into stripes
        </Btn>
      </div>
    </div>
  );
}
