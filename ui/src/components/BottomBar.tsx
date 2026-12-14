import { ChevronUp, Video } from "lucide-react";
import { useState } from "react";
import { StitchOut } from "../icons/stitch";
import { validCalibration } from "../lib/screen";
import { actualZoom, zoomPercent } from "../lib/zoom";
import { Menu } from "./MenuBar";
import { zoomMenu } from "./menuModel";
import { closePlayer, openPlayer, recordVideo, usePlayback } from "./StitchOut";
import { useStore } from "../store";
import { Btn, fmtTime, useDismiss } from "./ui";

export function BottomBar() {
  const plan = useStore((s) => s.plan);
  // only whether the player is open: the bar doesn't redraw on every stitch while it plays
  const playerOpen = useStore((s) => s.anim.index != null);
  const total = plan?.flags.length ?? 0;
  usePlayback();

  const stats = plan?.stats;
  return (
    <div className="bottombar">
      <ZoomButton />
      <div className="vsep" />
      <span className="stat" title="Total stitches, design dimensions and estimated sewing time at the configured machine speed">
        {(stats?.stitches ?? 0).toLocaleString()} stitches
        {stats && <span className="bb-more">{` · ${stats.width.toFixed(0)} × ${stats.height.toFixed(0)} mm · ${fmtTime(stats.seconds)}`}</span>}
      </span>
      <div className="spacer" />
      <Btn
        size="small"
        variant={playerOpen ? "primary" : "secondary"}
        disabled={!total}
        icon={<StitchOut size={14} />}
        onClick={() => (playerOpen ? closePlayer() : openPlayer())}
        aria-pressed={playerOpen}
        title={
          !total
            ? "Add stitches to preview the stitch-out"
            : playerOpen
              ? "Close the stitch-out player (Esc)"
              : "Open the stitch-out player — a timeline of the colour blocks and their objects; press Play to watch the machine sew it"
        }
      >
        <span className="bb-label">Animate</span>
      </Btn>
      <Btn
        size="small"
        icon={<Video size={14} />}
        onClick={recordVideo}
        disabled={!total}
        title={!total ? "Add stitches to record a stitch-out video" : "Record the stitch-out from the start and save it as a video file"}
      >
        <span className="bb-label">Video</span>
      </Btn>
    </div>
  );
}

/**
 * The zoom now, as a share of the size the design will be sewn (100%: actual
 * size); a click opens the zoom menu, the View menu's zoom commands.
 */
function ZoomButton() {
  const pct = useStore((s) => zoomPercent(actualZoom(s.view.scale, s.prefs.screenPxPerMm)));
  const calibrated = useStore((s) => validCalibration(s.prefs.screenPxPerMm));
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useDismiss(!!at, () => setAt(null), [".menu", ".bb-zoom"]);
  return (
    <>
      <Btn
        size="small"
        variant="subtle"
        className={`bb-zoom ${at ? "open" : ""}`}
        aria-haspopup="menu"
        aria-expanded={!!at}
        aria-label={`Zoom ${pct}`}
        title={`Zoom: ${pct} of the size it will be sewn${calibrated ? "" : " (roughly: the screen isn't calibrated)"}\nClick to fit, zoom to actual size or a step of it, or calibrate the screen · + and − zoom, 0 fits the hoop`}
        onClick={(e) => {
          if (at) return setAt(null);
          const r = e.currentTarget.getBoundingClientRect();
          setAt({ x: r.left, y: r.top - 2 });
        }}
      >
        {pct}
        <ChevronUp size={12} />
      </Btn>
      {at && <Menu items={zoomMenu(true)} x={at.x} y={at.y} up onClose={() => setAt(null)} />}
    </>
  );
}
