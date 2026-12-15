import { ChevronUp, Video } from "@gravity-ui/icons";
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
    <div className="@container col-start-1 row-start-3 mx-2.5 my-1.5 flex h-[calc(var(--sp-unit)*10.5)] min-w-0 items-center gap-2 self-center overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-[var(--r-2xl)] border border-[var(--border)] bg-[var(--bg-3)] px-2 shadow-[var(--shadow-sm)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <ZoomButton />
      <div className="@max-[360px]:hidden h-[var(--sp-4-5)] w-px shrink-0 bg-[var(--border)]" />
      <span
        className="shrink-0 text-[length:var(--fs-xs)] whitespace-nowrap text-[var(--muted)] tabular-nums"
        title="Total stitches, design dimensions and estimated sewing time at the configured machine speed"
      >
        {(stats?.stitches ?? 0).toLocaleString()} stitches
        {stats && (
          <span className="@max-[540px]:hidden">{` · ${stats.width.toFixed(0)} × ${stats.height.toFixed(0)} mm · ${fmtTime(stats.seconds)}`}</span>
        )}
      </span>
      <div className="min-w-0 flex-1" />
      <Btn
        size="small"
        variant={playerOpen ? "primary" : "secondary"}
        className={`@max-[420px]:hidden h-7 shrink-0 px-2 text-[length:var(--fs-xs)] font-medium ${playerOpen ? "bg-[var(--accent-soft)] text-[var(--accent-text)]" : "text-[var(--muted)]"}`}
        disabled={!total}
        icon={<StitchOut width={14} height={14} />}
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
        <span className="@max-[540px]:hidden">Animate</span>
      </Btn>
      <Btn
        size="small"
        className="@max-[420px]:hidden h-7 shrink-0 px-2 text-[length:var(--fs-xs)] font-medium text-[var(--muted)]"
        icon={<Video width={14} height={14} />}
        onClick={recordVideo}
        disabled={!total}
        title={!total ? "Add stitches to record a stitch-out video" : "Record the stitch-out from the start and save it as a video file"}
      >
        <span className="@max-[540px]:hidden">Video</span>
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
  useDismiss(!!at, () => setAt(null), ["[data-menu]", "[data-bb-zoom]"]);
  return (
    <>
      <Btn
        size="small"
        variant="subtle"
        data-bb-zoom=""
        className={`h-7 min-w-[calc(var(--sp-unit)*15)] flex-none justify-end gap-0.5 px-1.5 font-mono text-[length:var(--fs-xs)] font-medium text-[var(--text)] tabular-nums hover:bg-[var(--bg-2)] ${
          at ? "bg-[var(--bg-2)]" : ""
        }`}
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
        <ChevronUp width={12} height={12} />
      </Btn>
      {at && <Menu items={zoomMenu(true)} x={at.x} y={at.y} up onClose={() => setAt(null)} />}
    </>
  );
}
