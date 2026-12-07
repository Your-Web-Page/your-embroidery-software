// The zoom pill at the canvas's bottom corner and the size readout near it:
// the whole hoop one tap away, what the design will sew, and the canvas menu
// holding the tools and view modes. Undo and redo in the top bar step through
// while held, as the zoom buttons did before.
import type { RefObject } from "react";
import { KEY_ZOOM, actualZoom, fit, zoomBy, zoomPercent } from "../../lib/zoom";
import { useStore } from "../../store";
import { fmtTime } from "../ui";
import { CanvasMenu } from "./CanvasMenu";

export function ZoomPill({ onTools, menuButtonRef }: { onTools: () => void; menuButtonRef?: RefObject<HTMLButtonElement | null> }) {
  const pct = useStore((s) => zoomPercent(actualZoom(s.view.scale, s.prefs.screenPxPerMm)));
  return (
    <div className="mzoom" role="toolbar" aria-label="Canvas tools and zoom">
      <button className="mzoom-btn" onClick={() => zoomBy(1 / KEY_ZOOM)} aria-label="Zoom out" title="Zoom out">
        −
      </button>
      <button className="mzoom-pct" onClick={() => fit("hoop")} aria-label={`Zoom ${pct} — fit the hoop`} title="Fit the hoop — the whole frame on screen">
        {pct}
      </button>
      <button className="mzoom-btn" onClick={() => zoomBy(KEY_ZOOM)} aria-label="Zoom in" title="Zoom in">
        +
      </button>
      <span className="mzoom-sep" aria-hidden />
      <button className="mzoom-fit" onClick={() => fit("design")} aria-label="Fit the design" title="Fit the design — the whole design on screen">
        Fit
      </button>
      <span className="mzoom-sep" aria-hidden />
      <CanvasMenu onTools={onTools} buttonRef={menuButtonRef} />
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
