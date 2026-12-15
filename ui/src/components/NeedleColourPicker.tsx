// Needle colour picker for gradient stops and multicolour satin stripes: the
// colours come from the machine's needles, so picking a colour picks a needle.

import { inkOn } from "../lib/threads";
import { needleOfThread } from "../lib/needleBoard";
import { ensureNeedleThread } from "../lib/needleBoardStore";
import { setupOfDesign, spoolsOf, useMachineSetups } from "../lib/needleSetup";
import { useStore } from "../store";
import { Btn } from "./ui";

export function NeedleColourPicker({
  value,
  onPick,
  disabled,
  label = "Needle colour",
}: {
  value?: string;
  onPick: (threadId: string) => void;
  disabled?: boolean;
  label?: string;
}) {
  const doc = useStore((s) => s.doc);
  useMachineSetups();
  const spools = spoolsOf(setupOfDesign(doc.machine.profile), doc.threads);
  const current = needleOfThread(doc.threads.find((t) => t.id === value));
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
      {spools.map((sp, i) => {
        const name = sp.name || sp.color.toUpperCase();
        return (
          <Btn
            key={i}
            type="button"
            variant={current === i ? "primary" : "secondary"}
            size="small"
            iconOnly
            className="size-8 rounded-[var(--r-full)]"
            style={{ background: sp.color, color: inkOn(sp.color)}}
            disabled={disabled}
            aria-label={`Needle ${i + 1}: ${name}`}
            aria-pressed={current === i}
            title={`Needle ${i + 1} · ${name} — use this needle's colour`}
            onClick={() => {
              if (disabled) return;
              const id = ensureNeedleThread(i, false, false);
              if (id) onPick(id);
            }}
          >
            {i + 1}
          </Btn>
        );
      })}
    </div>
  );
}
