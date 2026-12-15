// The canvas's small-screen menu: the view controls kept beside the zoom pill.
import { Ellipsis as MoreHorizontal, Scissors } from "@gravity-ui/icons";
import { Button, Description, Dropdown, Header, Label, Separator } from "@heroui/react";
import { useStore } from "../../store";
import { VIEW_MODE_OPTIONS } from "../viewModeOptions";

/** The view modes button for the zoom pill: it opens the canvas views upwards. */
export function CanvasMenu() {
  const view = useStore((s) => s.viewMode);
  const finished = useStore((s) => s.finished);
  const set = useStore((s) => s.set);
  const setViewMode = useStore((s) => s.setViewMode);

  const selectedKeys = new Set<string>([view]);
  if (finished) selectedKeys.add("finished");
  const disabledKeys = view === "vector" ? new Set<string>(["finished"]) : undefined;

  return (
    <Dropdown>
      <Button
        variant="ghost"
        isIconOnly
        size="sm"
        aria-label="Canvas menu — view modes"
        data-tip="Canvas menu — view modes"
      >
        <MoreHorizontal width={16} height={16} />
      </Button>
      <Dropdown.Popover placement="top end">
        <Dropdown.Menu
          aria-label="Canvas view"
          selectionMode="multiple"
          selectedKeys={selectedKeys}
          disabledKeys={disabledKeys}
          onAction={(key) => {
            const k = String(key);
            if (k === "finished") set({ finished: !finished });
            else setViewMode(k as "vector" | "stitch" | "realistic");
          }}
        >
          <Dropdown.Section>
            <Header>Canvas view</Header>
            {VIEW_MODE_OPTIONS.map(({ id, label, icon: Icon }) => {
              const hint =
                id === "vector"
                  ? "Clean shapes for drawing and node editing"
                  : id === "stitch"
                    ? "Every stitch, as the machine sews it"
                    : "Thread sheen and fabric texture";
              return (
                <Dropdown.Item key={id} id={id} textValue={label} data-tip={hint}>
                  <Dropdown.ItemIndicator />
                  <Icon width={14} height={14} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Label>{label}</Label>
                    <Description>{hint}</Description>
                  </div>
                </Dropdown.Item>
              );
            })}
          </Dropdown.Section>
          <Separator />
          <Dropdown.Item
            id="finished"
            textValue="Finished piece"
            data-tip={view === "vector" ? "Switch to Stitch or Realistic view to use it" : "Hide jump threads and basting from the preview"}
          >
            <Dropdown.ItemIndicator />
            <Scissors width={14} height={14} />
            <div className="flex min-w-0 flex-1 flex-col">
              <Label>Finished piece</Label>
              <Description>
                {view === "vector" ? "Switch to Stitch or Realistic view to use it" : "Hide jump threads and basting from the preview"}
              </Description>
            </div>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
