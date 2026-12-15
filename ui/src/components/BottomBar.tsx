import { ChevronUp, Video } from "@gravity-ui/icons";
import { Button, Description, Dropdown, Kbd, Label, Separator, Surface } from "@heroui/react";
import { StitchOut } from "../icons/stitch";
import { validCalibration } from "../lib/screen";
import { actualZoom, zoomPercent } from "../lib/zoom";
import { zoomMenu, type MenuItem } from "./menuModel";
import { closePlayer, openPlayer, recordVideo, usePlayback } from "./StitchOut";
import { useStore } from "../store";
import { fmtTime } from "./ui";

export function BottomBar() {
  const plan = useStore((s) => s.plan);
  const playerOpen = useStore((s) => s.anim.index != null);
  const total = plan?.flags.length ?? 0;
  usePlayback();

  const stats = plan?.stats;
  return (
    <Surface className="@container col-start-1 row-start-3 mx-2.5 my-1.5 flex min-h-11 min-w-0 items-center gap-2 self-center overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-2xl border border-border px-2.5 py-1 shadow-surface [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <ZoomButton />
      <Separator orientation="vertical" className="@max-[360px]:hidden h-5 shrink-0" />
      <span
        className="shrink-0 whitespace-nowrap text-xs text-muted tabular-nums"
        data-tip="Total stitches, design dimensions and estimated sewing time at the configured machine speed"
      >
        {(stats?.stitches ?? 0).toLocaleString()} stitches
        {stats && (
          <span className="@max-[540px]:hidden">{` · ${stats.width.toFixed(0)} × ${stats.height.toFixed(0)} mm · ${fmtTime(stats.seconds)}`}</span>
        )}
      </span>
      <div className="min-w-0 flex-1" />
      <Button
        size="sm"
        variant={playerOpen ? "primary" : "secondary"}
        className="@max-[420px]:hidden shrink-0"
        isDisabled={!total}
        onPress={() => (playerOpen ? closePlayer() : openPlayer())}
        aria-pressed={playerOpen}
        data-tip={
          !total
            ? "Add stitches to preview the stitch-out"
            : playerOpen
              ? "Close the stitch-out player (Esc)"
              : "Open the stitch-out player — a timeline of the colour blocks and their objects; press Play to watch the machine sew it"
        }
      >
        <StitchOut width={14} height={14} />
        <span className="@max-[540px]:hidden">Animate</span>
      </Button>
      <Button
        size="sm"
        variant="secondary"
        className="@max-[420px]:hidden shrink-0"
        onPress={recordVideo}
        isDisabled={!total}
        data-tip={!total ? "Add stitches to record a stitch-out video" : "Record the stitch-out from the start and save it as a video file"}
      >
        <Video width={14} height={14} />
        <span className="@max-[540px]:hidden">Video</span>
      </Button>
    </Surface>
  );
}

function ZoomButton() {
  const pct = useStore((s) => zoomPercent(actualZoom(s.view.scale, s.prefs.screenPxPerMm)));
  const calibrated = useStore((s) => validCalibration(s.prefs.screenPxPerMm));
  const items = zoomMenu(true);
  const actions = new Map<string, MenuItem>();
  items.forEach((it, idx) => {
    if (it !== "-") actions.set(`z-${idx}`, it);
  });
  const disabledKeys = new Set(
    items.flatMap((it, idx) => (it !== "-" && it.disabled ? [`z-${idx}`] : [])),
  );

  return (
    <Dropdown>
      <Button
        size="sm"
        variant="ghost"
        className="shrink-0 font-mono tabular-nums"
        aria-label={`Zoom ${pct}`}
        data-tip={`Zoom: ${pct} of the size it will be sewn${calibrated ? "" : " (roughly: the screen isn't calibrated)"}\nClick to fit, zoom to actual size or a step of it, or calibrate the screen · + and − zoom, 0 fits the hoop`}
      >
        {pct}
        <ChevronUp width={12} height={12} />
      </Button>
      <Dropdown.Popover placement="top start">
        <Dropdown.Menu
          aria-label="Zoom"
          disabledKeys={disabledKeys}
          onAction={(key) => {
            const it = actions.get(String(key));
            if (it && it !== "-") it.run?.();
          }}
        >
          {items.map((it, idx) =>
            it === "-" ? (
              <Separator key={`sep-${idx}`} />
            ) : (
              <Dropdown.Item
                key={`z-${idx}`}
                id={`z-${idx}`}
                textValue={it.label}
                data-tip={it.disabled && it.disabledHint ? it.disabledHint : it.hint}
              >
                <Label>{it.label}</Label>
                {it.hint && <Description>{it.hint}</Description>}
                {it.kbd && <Kbd className="ml-auto">{it.kbd}</Kbd>}
              </Dropdown.Item>
            ),
          )}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
