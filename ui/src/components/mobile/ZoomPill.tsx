// The zoom pill at the canvas's bottom corner and the size readout near it.
import { MagnifierMinus as ZoomOut, MagnifierPlus as ZoomIn } from "@gravity-ui/icons";
import { Button, Chip, Separator, Toolbar } from "@heroui/react";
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
  toolsOpen: boolean;
  toolButtonRef?: RefObject<HTMLButtonElement | null>;
}) {
  const pct = useStore((s) => zoomPercent(actualZoom(s.view.scale, s.prefs.screenPxPerMm)));
  const tool = useStore((s) => s.tool);
  const ToolIcon = TOOL_ICONS[tool];
  return (
    <Toolbar
      isAttached
      className="absolute bottom-2 right-2 z-[2] gap-0.5 border border-border"
      aria-label="Zoom, tools and canvas view"
    >
      <Button variant="ghost" size="sm" isIconOnly onPress={() => zoomBy(1 / KEY_ZOOM)} aria-label="Zoom out" data-tip="Zoom out">
        <ZoomOut width={17} height={17} />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="min-w-14 px-2 text-xs tabular-nums"
        onPress={() => fit("hoop")}
        aria-label={`Zoom ${pct} — fit the hoop`}
        data-tip="Fit the hoop — the whole frame on screen"
      >
        {pct}
      </Button>
      <Button variant="ghost" size="sm" isIconOnly onPress={() => zoomBy(KEY_ZOOM)} aria-label="Zoom in" data-tip="Zoom in">
        <ZoomIn width={17} height={17} />
      </Button>
      <Separator orientation="vertical" />
      <Button
        variant="secondary"
        size="sm"
        onPress={() => fit("design")}
        aria-label="Fit the design"
        data-tip="Fit the design — the whole design on screen"
      >
        Fit
      </Button>
      <Separator orientation="vertical" />
      <Button
        ref={toolButtonRef}
        variant="ghost"
        isIconOnly
        size="sm"
        aria-haspopup="dialog"
        aria-expanded={toolsOpen}
        aria-label={`Tools — ${TOOL_INFO[tool].label}`}
        data-tip={`Tools — ${TOOL_INFO[tool].label}. Tap to choose another.`}
        onPress={onTools}
      >
        <ToolIcon width={17} height={17} />
      </Button>
      <CanvasMenu />
    </Toolbar>
  );
}

/** The stitches, millimetres and estimated time the design will sew, beside the zoom pill. */
export function SizeReadout() {
  const stats = useStore((s) => s.plan?.stats);
  if (!stats?.stitches) return null;
  return (
    <Chip
      size="sm"
      variant="soft"
      className="pointer-events-none absolute bottom-2 left-7 z-[1] border border-border bg-surface/90 shadow-surface whitespace-nowrap tabular-nums max-[560px]:bottom-13"
      data-tip="Total stitches, the size the design will sew and the estimated sewing time"
    >
      {stats.stitches.toLocaleString()} stitches · {stats.width.toFixed(0)} × {stats.height.toFixed(0)} mm · {fmtTime(stats.seconds)}
    </Chip>
  );
}
