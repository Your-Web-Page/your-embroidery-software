// Lock stitch styles with small previews drawn from the same shapes
// the engine uses (crates/yes/src/locks.rs).

import { ToggleButton, ToggleButtonGroup } from "@heroui/react";
import type { LockStyle } from "../types";

export const LOCKS: { id: LockStyle; label: string; d: string; hint: string }[] = [
  {
    id: "halfStitch",
    label: "Half stitch",
    d: "M 0,0 0,0.75 0,1.5 0,0.75 0,0",
    hint: "Half a stitch back and forth along the path — subtle, low-bulk anchor for everyday fills and lines",
  },
  {
    id: "backForth",
    label: "Back and forth",
    d: "M 0,0 0,0.7 0,1.4 0,0.7",
    hint: "Steps back and forth over a set distance — sturdy, flat anchor for medium and heavy fabrics",
  },
  {
    id: "arrow",
    label: "Arrow",
    d: "M 0.5,0.3 0.3,1.31 -0.11,0.68 H 0.9 L 0.5,1.31 0.4,0.31 V 0.31",
    hint: "Compact pointed knot that hides cleanly inside narrow satin columns",
  },
  {
    id: "bowtie",
    label: "Bowtie",
    d: "M 0,0 -0.39,0.97 0.3,0.03 0.14,1.02 0,0",
    hint: "Crisscrossing figure-eight knot — extra hold on stretchy knits or slippery fabrics",
  },
  {
    id: "cross",
    label: "Cross",
    d: "M 0,0 -0.7,-0.7 0.7,0.7 0,0 -0.7,0.7 0.7,-0.7 0,0",
    hint: "Small X stitched over the anchor point — strong lock that lies flat beneath dense fills",
  },
  {
    id: "star",
    label: "Star",
    d: "M 0.67,-0.2 C 0.27,-0.06 -0.22,0.11 -0.67,0.27 L 0.57,0.33 -0.5,-0.27 0,0.67 V 0",
    hint: "Multi-directional star knot — maximum grip on loose weaves, towels and high-wear items",
  },
  {
    id: "simple",
    label: "Simple",
    d: "M -0.03,0 0.09,0.81 0,1.49 V 0",
    hint: "Tiny loop along the stitch line — minimal bulk for fine detail and delicate fabrics",
  },
  {
    id: "triangle",
    label: "Triangle",
    d: "M -0.26,0.33 H 0.55 L 0,0.84 V 0",
    hint: "Three-point triangular knot — neat, reliable hold inside wider columns and fill corners",
  },
  {
    id: "zigzag",
    label: "Zig-zag",
    d: "M -0.25,0.2 0.17,0.77 -0.22,1.45 0.21,2.05 -0.03,3",
    hint: "Short zig-zag along the path — grips well along borders and satin edges",
  },
];

function Preview({ d }: { d: string }) {
  return (
    <svg viewBox="-1.1 -1 2.2 4.2" width="18" height="30" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="0.16" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx="0" cy="0" r="0.18" fill="currentColor" />
    </svg>
  );
}

export function LockPicker({ value, onChange }: { value: LockStyle; onChange: (v: LockStyle) => void }) {
  return (
    <ToggleButtonGroup
      className="flex flex-wrap gap-1"
      aria-label="Lock stitch style"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const next = [...keys][0];
        if (next != null) onChange(String(next) as LockStyle);
      }}
    >
      {LOCKS.map((l) => (
        <ToggleButton
          key={l.id}
          id={l.id}
          size="sm"
          isIconOnly
          className="size-9 p-0"
          data-tip={`${l.label} — ${l.hint}`}
          aria-label={l.label}
        >
          <Preview d={l.d} />
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
