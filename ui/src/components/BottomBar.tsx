import { ChevronUp, Focus, Video } from "lucide-react";
import { useState } from "react";
import { Spool, StitchOut } from "../icons/stitch";
import { validCalibration } from "../lib/screen";
import { actualZoom, zoomPercent } from "../lib/zoom";
import { Menu } from "./MenuBar";
import { zoomMenu } from "./menuModel";
import { closePlayer, openPlayer, recordVideo, usePlayback } from "./StitchOut";
import { useStore } from "../store";
import { selectThreadObjects } from "../lib/threadSelection";
import { Btn, fmtTime, SelectBox, useDismiss } from "./ui";
import { STITCH_COLORS, colorSequence, threadUsage } from "../lib/threads";
import { threadTitle } from "./ThreadPicker";

export function BottomBar() {
  const doc = useStore((s) => s.doc);
  const plan = useStore((s) => s.plan);
  // only whether the player is open: the bar doesn't redraw on every stitch while it plays
  const playerOpen = useStore((s) => s.anim.index != null);
  const activeThread = useStore((s) => s.activeThread);
  const colorFocus = useStore((s) => s.colorFocus);
  const stitchColors = useStore((s) => s.stitchColors);
  const set = useStore((s) => s.set);
  const total = plan?.flags.length ?? 0;
  usePlayback();

  const stats = plan?.stats;
  // threads in sew order (first use), with how many colour blocks each has
  const usage = threadUsage(doc, plan);
  const seq = colorSequence(doc, plan);
  const sewOrder: { t: (typeof doc.threads)[number]; n: number }[] = [];
  for (const b of seq) {
    const t = b.threadId ? doc.threads.find((x) => x.id === b.threadId) : undefined;
    if (!t) continue;
    const hit = sewOrder.find((x) => x.t.id === t.id);
    if (hit) hit.n++;
    else sewOrder.push({ t, n: 1 });
  }
  for (const t of doc.threads) if (!sewOrder.some((x) => x.t.id === t.id) && doc.objects.some((o) => o.thread === t.id)) sewOrder.push({ t, n: 0 });
  return (
    <div className="bottombar">
      <div className="swatches">
        {sewOrder.map(({ t, n }, i) => {
          const u = usage.get(t.id);
          return (
            <button
              key={t.id}
              title={`${i + 1}. ${threadTitle(t)}${u && u.stitches ? `\n${u.stitches.toLocaleString()} stitches · ${u.metres.toFixed(1)} m top thread${n > 1 ? ` · sewn in ${n} separate blocks` : ""}` : ""}\nClick: select its objects${colorFocus ? " and show only this colour" : ""} · Double-click: open Thread colours`}
              className={`${activeThread === t.id ? "active" : ""} ${colorFocus && activeThread !== t.id ? "dim" : ""}`}
              style={{ background: t.color }}
              onClick={() => selectThreadObjects(t.id)}
              onDoubleClick={() => useStore.getState().setDialog("threads")}
            >
              {n > 1 && <sub>{n}</sub>}
            </button>
          );
        })}
      </div>
      <div className="color-tools">
        <button
          className={`icon-btn ${colorFocus ? "on" : ""}`}
          style={{ border: 0, width: 24 }}
          aria-label="Focus active colour"
          aria-pressed={colorFocus}
          title={
            !activeThread
              ? "Click a thread swatch first to focus on one colour"
              : colorFocus
                ? "Showing only the active colour — click to show all colours"
                : "Show only the active colour (dim all others)"
          }
          disabled={!activeThread}
          onClick={() => set({ colorFocus: !colorFocus })}
        >
          <Focus size={15} />
        </button>
        <SelectBox
          className="stitch-colors"
          value={stitchColors}
          aria-label="Colour stitches by"
          title="Diagnostic view — colour stitches by thread, stitch length, sew order or object"
          onChange={(e) => set({ stitchColors: e.target.value as typeof stitchColors })}
        >
          {STITCH_COLORS.map((c) => (
            <option key={c.id} value={c.id} title={c.title}>
              {c.label}
            </option>
          ))}
        </SelectBox>
        <button
          className="icon-btn"
          style={{ border: 0, width: 24 }}
          aria-label="Thread colours"
          title="Open Thread colours — match spools and manage My threads"
          onClick={() => useStore.getState().setDialog("threads")}
        >
          <Spool size={15} />
        </button>
      </div>
      <div className="vsep" />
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
