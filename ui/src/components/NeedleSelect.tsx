// A simple needle picker for dialogs that make new objects: the colours come
// from the machine's needles, not from a separate palette.

import type { CSSProperties } from "react";
import { setupOfDesign, spoolsOf, useMachineSetups } from "../lib/needleSetup";
import { useStore } from "../store";
import { SelectBox } from "./ui";

export function NeedleSelect({
  value,
  onChange,
  style,
  label = "Needle",
  title,
}: {
  value: number;
  onChange: (index: number) => void;
  style?: CSSProperties;
  label?: string;
  title?: string;
}) {
  const doc = useStore((s) => s.doc);
  useMachineSetups();
  const spools = spoolsOf(setupOfDesign(doc.machine.profile), doc.threads);
  return (
    <SelectBox value={String(value)} onChange={(e) => onChange(Number(e.target.value))} style={style} aria-label={label} title={title}>
      {spools.map((sp, i) => (
        <option key={i} value={i}>
          Needle {i + 1} · {sp.name || sp.color.toUpperCase()}
        </option>
      ))}
    </SelectBox>
  );
}
