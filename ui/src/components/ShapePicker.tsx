// The Shape tool's picker: every shape it draws, as a picture, in a dialog so
// the choice is one click instead of a dropdown of names.

import { ShapeGlyph } from "../icons/shapes";
import { SHAPE_KINDS, type ShapeKind } from "../lib/shapeOps";
import { Btn, Dialog } from "./ui";

export function ShapePickerDialog({ value, onPick, onClose }: { value: ShapeKind; onPick: (kind: ShapeKind) => void; onClose: () => void }) {
  return (
    <Dialog title="Shape" onClose={onClose}>
      <div className="grid grid-cols-3 gap-[var(--sp-1-5)]">
        {SHAPE_KINDS.map((s) => (
          <Btn
            key={s.kind}
            variant={s.kind === value ? "primary" : "secondary"}
            size="large"
            className="h-auto flex-col gap-2 py-3"
            title={`Draw ${s.name.toLowerCase()}s`}
            aria-pressed={s.kind === value}
            onClick={() => {
              onPick(s.kind);
              onClose();
            }}
          >
            <ShapeGlyph kind={s.kind} />
            {s.name}
          </Btn>
        ))}
      </div>
    </Dialog>
  );
}
