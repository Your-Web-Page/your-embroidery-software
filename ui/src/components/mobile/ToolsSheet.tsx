// The tools drawer: HeroUI Drawer with HeroUI Button & RadioGroup.
import { ChevronLeft, ChevronRight, FileArrowDown as Import, Xmark as X } from "@gravity-ui/icons";
import { Button, Drawer, Label, Radio, RadioGroup } from "@heroui/react";
import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { TOOL_ICONS } from "../../icons/toolIcons";
import { Digitize } from "../../icons/stitch";
import { importFile } from "../../lib/actions";
import { useScrollHint } from "../../lib/useScrollHint";
import { useStore } from "../../store";
import type { Tool } from "../../types";
import { Mark } from "./Mark";
import { TOOL_GROUPS, TOOL_INFO } from "./tools";

export function ToolsSheet({ group, onGroup, onClose }: { group: string | null; onGroup: (next: string | null) => void; onClose: () => void }) {
  const tool = useStore((s) => s.tool);
  const attach = useScrollHint<HTMLDivElement>();
  const here = TOOL_GROUPS.find((g) => g.id === group) ?? null;
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) first.current?.focus();
  }, [here]);

  useEffect(() => {
    if (!here) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onGroup(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [here, onGroup]);

  const pick = (id: Tool) => {
    useStore.getState().setTool(id);
    onClose();
  };

  const open = (then: () => void) => {
    onClose();
    setTimeout(then, 0);
  };

  return (
    <Drawer.Backdrop
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <Drawer.Content placement="bottom">
        <Drawer.Dialog
          className="max-h-[78dvh] gap-3 p-4"
          aria-label={here ? here.label : "Tools"}
        >
          <Drawer.Handle />
          <Drawer.Header className="flex flex-row items-center gap-2 border-b border-border px-0 pb-2.5">
            <Button
              variant="ghost"
              size="sm"
              isIconOnly
              onPress={() => (here ? onGroup(null) : onClose())}
              aria-label={here ? "Back to every tool" : "Close"}
              data-tip={here ? "Back to every tool" : "Close"}
            >
              {here ? <ChevronLeft width={19} height={19} /> : <X width={18} height={18} />}
            </Button>
            <Drawer.Heading className="min-w-0 flex-1 truncate">{here ? here.label : "Tools"}</Drawer.Heading>
            <span className="text-xs text-muted">{here ? `${here.tools.length} tools` : `${TOOL_GROUPS.length} kinds`}</span>
          </Drawer.Header>
          <Drawer.Body ref={attach} className="m-0 p-0">
            {here ? (
              <RadioGroup
                aria-label={here.label}
                value={tool}
                onChange={(v) => pick(v as Tool)}
                className="flex flex-col gap-1"
              >
                {here.tools.map((t) => {
                  const Icon = TOOL_ICONS[t];
                  return (
                    <Radio
                      key={t}
                      value={t}
                      className="rounded-lg border border-border bg-surface data-[selected=true]:border-accent data-[selected=true]:bg-accent-soft"
                      data-tip={`${TOOL_INFO[t].label} — ${TOOL_INFO[t].hint}`}
                    >
                      <Radio.Content className="flex w-full flex-row items-center gap-3 px-3 py-2">
                        <Radio.Control className="shrink-0">
                          <Radio.Indicator />
                        </Radio.Control>
                        <Icon width={19} height={19} className="shrink-0" />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <Label>{TOOL_INFO[t].label}</Label>
                          <span className="text-xs text-muted">{TOOL_INFO[t].hint}</span>
                        </span>
                      </Radio.Content>
                    </Radio>
                  );
                })}
              </RadioGroup>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {TOOL_GROUPS.map((g, i) => {
                  const active = g.tools.includes(tool);
                  const multi = g.tools.length > 1;
                  const Icon = TOOL_ICONS[active ? tool : g.tools[0]];
                  return (
                    <Button
                      key={g.id}
                      ref={i === 0 ? first : undefined}
                      variant={active ? "secondary" : "ghost"}
                      className="flex h-full min-h-24 w-full flex-col items-start justify-start gap-2 whitespace-normal rounded-lg border border-border bg-surface p-3 text-left"
                      aria-current={active ? "true" : undefined}
                      data-tip={`${g.label} — ${active && multi ? `${TOOL_INFO[tool].label} in hand` : g.hint}`}
                      onPress={() => (multi ? onGroup(g.id) : pick(g.tools[0]))}
                    >
                      <span className="flex w-full items-center justify-between">
                        <span className="inline-flex size-9 items-center justify-center rounded-lg bg-default" aria-hidden="true">
                          <Icon width={21} height={21} />
                        </span>
                        {multi ? (
                          <ChevronRight width={16} height={16} className="ml-auto shrink-0" aria-hidden="true" />
                        ) : active ? (
                          <span className="inline-flex size-5 items-center justify-center">
                            <Mark checked />
                          </span>
                        ) : null}
                      </span>
                      <span className="font-semibold">{g.label}</span>
                      <span className="text-xs text-muted">{active && multi ? `${TOOL_INFO[tool].label} in hand` : g.hint}</span>
                    </Button>
                  );
                })}
              </div>
            )}
          </Drawer.Body>
          <Drawer.Footer className="mt-0 grid grid-cols-2 gap-2 border-t border-border pt-3">
            <Button variant="secondary" size="sm" fullWidth onPress={() => open(() => void importFile())} data-tip="Import SVG artwork, an embroidery file or a picture">
              <Import width={15} height={15} /> Import
            </Button>
            <Button
              variant="secondary"
              size="sm"
              fullWidth
              onPress={() => open(() => useStore.getState().setDialog("digitize"))}
              data-tip="Auto-digitize a picture into embroidery stitches"
            >
              <Digitize width={16} height={16} /> Auto-digitize
            </Button>
          </Drawer.Footer>
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  );
}

export function ToolRow({
  icon,
  label,
  hint,
  on,
  right,
  onClick,
  buttonRef,
  current,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  on: boolean;
  right?: ReactNode;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
  current?: boolean;
}) {
  return (
    <Button
      ref={buttonRef}
      variant={on ? "secondary" : "ghost"}
      className="flex h-auto min-h-14 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
      aria-current={current ? "true" : undefined}
      data-tip={`${label} — ${hint}`}
      onPress={onClick}
    >
      <span className="inline-flex size-5 shrink-0 items-center justify-center">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
        <span className="text-sm font-medium">{label}</span>
        <small className="text-xs text-muted">{hint}</small>
      </span>
      {right}
    </Button>
  );
}
