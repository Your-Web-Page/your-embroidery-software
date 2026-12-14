// The zoom pill at the canvas's bottom corner and the size readout near it:
// the whole hoop one tap away, what the design will sew, the tool selector and
// the canvas menu for the view modes. Undo and redo in the top bar step through
// while held, as the zoom buttons did before.
import { ZoomIn, ZoomOut } from "lucide-react";
import type { RefObject } from "react";
import { TOOL_ICONS } from "../../icons/toolIcons";
import { KEY_ZOOM, actualZoom, fit, zoomBy, zoomPercent } from "../../lib/zoom";
import { useStore } from "../../store";
import { fmtTime } from "../ui";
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
  return (
    <div className="mzoom" role="toolbar" aria-label="Zoom, tools and canvas view">
      <button className="mzoom-btn" onClick={() => zoomBy(1 / KEY_ZOOM)} aria-label="Zoom out" title="Zoom out">
        <ZoomOut size={17} />
      </button>
      <button className="mzoom-pct" onClick={() => fit("hoop")} aria-label={`Zoom ${pct} — fit the hoop`} title="Fit the hoop — the whole frame on screen">
        {pct}
      </button>
      <button className="mzoom-btn" onClick={() => zoomBy(KEY_ZOOM)} aria-label="Zoom in" title="Zoom in">
        <ZoomIn size={17} />
      </button>
      <span className="mzoom-sep" aria-hidden />
      <button className="mzoom-fit" onClick={() => fit("design")} aria-label="Fit the design" title="Fit the design — the whole design on screen">
        Fit
      </button>
      <span className="mzoom-sep" aria-hidden />
      <button
        ref={toolButtonRef}
        className="mzoom-btn mzoom-tool"
        aria-haspopup="dialog"
        aria-expanded={toolsOpen}
        aria-label={`Tools — ${TOOL_INFO[tool].label}`}
        title={`Tools — ${TOOL_INFO[tool].label}. Tap to choose another.`}
        onClick={onTools}
      >
        <ToolIcon size={17} />
      </button>
      <CanvasMenu />
    </div>
  );
}

/** The stitches, millimetres and estimated time the design will sew, beside the zoom pill. */
export function SizeReadout() {
  const stats = useStore((s) => s.plan?.stats);
  if (!stats?.stitches) return null;
  return (
    <span className="msize" title="Total stitches, the size the design will sew and the estimated sewing time">
      {stats.stitches.toLocaleString()} stitches · {stats.width.toFixed(0)} × {stats.height.toFixed(0)} mm · {fmtTime(stats.seconds)}
    </span>
  );
}
