// The zoom pill at the canvas's bottom corner and the size readout near it:
// the whole hoop one tap away, what the design will sew, the tool selector and
// the canvas menu for the view modes. Undo and redo in the top bar step through
// while held, as the zoom buttons did before.
import { MagnifierMinus as ZoomOut, MagnifierPlus as ZoomIn } from "@gravity-ui/icons";
import { Button } from "@heroui/react";
import type { RefObject } from "react";
import { TOOL_ICONS } from "../../icons/toolIcons";
import { KEY_ZOOM, actualZoom, fit, zoomBy, zoomPercent } from "../../lib/zoom";
import { useStore } from "../../store";
import { Btn, fmtTime } from "../ui";
import { CanvasMenu } from "./CanvasMenu";
import { TOOL_INFO } from "./tools";

export function ZoomPill({
  onTools,
  toolsOpen,
  toolButtonRef,
}: {
  onTools: () => void;
  /** The tools drawer is open (the tool button reads as pressed). */
  toolsOpen: boolean;
  toolButtonRef?: RefObject<HTMLButtonElement | null>;
}) {
  const pct = useStore((s) => zoomPercent(actualZoom(s.view.scale, s.prefs.screenPxPerMm)));
  const tool = useStore((s) => s.tool);
  const ToolIcon = TOOL_ICONS[tool];
  const toolTitle = { "data-tip": `Tools — ${TOOL_INFO[tool].label}. Tap to choose another.` };
  return (
    <div className="absolute bottom-2 right-2 z-[2] flex items-center gap-0.5 rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-3)] p-0.5 shadow-[var(--shadow)]" role="toolbar" aria-label="Zoom, tools and canvas view">
      <Btn variant="subtle" size="small" iconOnly className="size-11 shrink-0" onClick={() => zoomBy(1 / KEY_ZOOM)} aria-label="Zoom out" title="Zoom out">
        <ZoomOut width={17} height={17} />
      </Btn>
      <Btn variant="subtle" size="small" className="h-11 min-w-14 shrink-0 px-2 text-xs tabular-nums" onClick={() => fit("hoop")} aria-label={`Zoom ${pct} — fit the hoop`} title="Fit the hoop — the whole frame on screen">
        {pct}
      </Btn>
      <Btn variant="subtle" size="small" iconOnly className="size-11 shrink-0" onClick={() => zoomBy(KEY_ZOOM)} aria-label="Zoom in" title="Zoom in">
        <ZoomIn width={17} height={17} />
      </Btn>
      <span className="mx-1 h-6 w-px bg-separator" aria-hidden />
      <Btn variant="secondary" size="small" className="h-11 shrink-0 px-3" onClick={() => fit("design")} aria-label="Fit the design" title="Fit the design — the whole design on screen">
        Fit
      </Btn>
      <span className="mx-1 h-6 w-px bg-separator" aria-hidden />
      <Button
        ref={toolButtonRef}
        variant="ghost"
        isIconOnly
        size="sm"
        className="size-11 shrink-0"
        aria-haspopup="dialog"
        aria-expanded={toolsOpen}
        aria-label={`Tools — ${TOOL_INFO[tool].label}`}
        {...toolTitle}
        onClick={onTools}
      >
        <ToolIcon width={17} height={17} />
      </Button>
      <CanvasMenu />
    </div>
  );
}

/** The stitches, millimetres and estimated time the design will sew, beside the zoom pill. */
export function SizeReadout() {
  const stats = useStore((s) => s.plan?.stats);
  if (!stats?.stitches) return null;
  return (
    <span className="pointer-events-none absolute bottom-2 left-2 z-[1] max-[430px]:bottom-[calc(var(--sp-unit)*15.5)] whitespace-nowrap rounded-[var(--r-sm)] bg-[color-mix(in_srgb,var(--bg-3)_88%,transparent)] px-1.5 py-0.5 text-[length:var(--fs-xs)] tabular-nums text-[var(--muted)]" title="Total stitches, the size the design will sew and the estimated sewing time">
      {stats.stitches.toLocaleString()} stitches · {stats.width.toFixed(0)} × {stats.height.toFixed(0)} mm · {fmtTime(stats.seconds)}
    </span>
  );
}
