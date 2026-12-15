// Satin direction guides: the actions shared by the Properties panel and the
// stitch direction tool's context bar.

import { Sparkles, TrashBin as Trash2 } from "@gravity-ui/icons";
import { StitchAngle } from "../icons/stitch";
import { autoGuides, selectedSatin, setGuides } from "../lib/satinGuides";
import { clearOrientation, freeSides, orientationLines } from "../lib/satinSides";
import { useStore } from "../store";
import { replaceObject } from "../lib/docEdit";
import { Btn } from "./ui";

export function GuideActions({ compact = false }: { compact?: boolean }) {
  // re-render with the document
  useStore((s) => s.doc);
  const tool = useStore((s) => s.tool);
  const o = selectedSatin();
  if (!o) return <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">{compact ? "Choose a satin column" : ""}</span>;
  const { lines, pairs } = orientationLines(o);
  const n = lines.length;
  const replace = (next: typeof o) => useStore.getState().commit((d) => replaceObject(d, o.id, next));
  const auto = () => {
    const g = autoGuides(o);
    if (!g.length) useStore.getState().toast("No sharp corners found on this column");
    else {
      const f = freeSides(o);
      if (f.stitch.type === "satin") replace({ ...f, stitch: { ...f.stitch, guides: g } });
      else setGuides(o.id, g);
      useStore.getState().toast(`Added ${g.length} direction guide${g.length === 1 ? "" : "s"} at sharp corners`, "success");
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-[var(--sp-1-5)] [&>.stat]:min-w-[calc(var(--sp-unit)*13)]">
      <span
        className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]"
        title={
          pairs
            ? "Matching points on the two sides set the stitch angle along this column"
            : n
              ? `${n} direction guide${n > 1 ? "s" : ""} setting stitch angles along this column`
              : "No direction guides — stitches run straight across the column"
        }
      >
        {n ? `${n} ${pairs ? "point pair" : "guide"}${n > 1 ? "s" : ""}` : "Across"}
      </span>
      {!compact && tool !== "guides" && (
        <Btn size="small" title="Add, move or rotate direction guides on the canvas (D)" onClick={() => useStore.getState().setTool("guides")}>
          <StitchAngle width={12} height={12} /> Edit
        </Btn>
      )}
      <Btn
        variant="subtle"
        size="small"
        title="Add diagonal direction guides at every corner sharper than 30° so stitches fan smoothly round the turn — replaces any existing guides"
        onClick={auto}
      >
        <Sparkles width={12} height={12} /> Corners
      </Btn>
      {n > 0 && (
        <Btn
          variant="subtle"
          size="small"
          title={`Remove all ${pairs ? "point pairs" : "direction guides"} — stitches run straight across the column again`}
          aria-label={pairs ? "Remove all point pairs" : "Remove all direction guides"}
          onClick={() => replace(clearOrientation(o))}
        >
          <Trash2 width={12} height={12} />
        </Btn>
      )}
    </div>
  );
}
