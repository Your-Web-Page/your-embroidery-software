// Every command the desktop's menus hold, searchable and drillable: the sheet
// opens on the menus, a menu opens its commands, a command runs and the sheet
// closes. It reads the same menu model the menu bar reads, so every command,
// every check mark and every disabled state is the desktop's.
import { ArrowUturnCcwLeft as Undo2, Boxes3 as Boxes, ChevronLeft, ChevronRight, CircleQuestion as CircleHelp, Eye, FolderOpen, Magnifier as Search, Pencil as PenTool, Sparkles, VectorSquare as Spline, Xmark as X } from "@gravity-ui/icons";
import { Button, Drawer, InputGroup } from "@heroui/react";
import { useEffect, useMemo, useRef } from "react";
import { StitchSatin } from "../../icons/stitch";
import { flattenMenuTree, menuAt } from "../../lib/menuTree";
import type { MenuItem } from "../menuModel";
import { Mark, type MenuIcon } from "./Mark";

interface Command {
  id: string;
  label: string;
  hint?: string;
  /** The same icon the desktop menu shows for this command. */
  icon?: MenuIcon;
  checked?: boolean;
  disabled?: boolean;
  /** Why it is unavailable now: a finger has no tooltip, so the row says it. */
  disabledHint?: string;
  run: () => void;
}

interface Sub {
  label: string;
  items: MenuItem[];
  disabled?: boolean;
  /** Why it is unavailable now: the row says it, since a finger has no tooltip. */
  disabledHint?: string;
}

/** One level of the menus: the commands it runs, and the submenus it holds. */
function levelOf(items: MenuItem[]): { commands: Command[]; subs: Sub[] } {
  const commands: Command[] = [];
  const subs: Sub[] = [];
  items.forEach((it, i) => {
    if (it === "-") return;
    if (it.sub) subs.push({ label: it.label, items: it.sub, disabled: it.disabled, disabledHint: it.disabledHint });
    // A checked line without a command (the custom grid spacing) is shown too,
    // disabled: the phone must say why no grid step is ticked.
    else if (it.run || (it.disabled && it.checked !== undefined))
      commands.push({
        id: `${it.label}.${i}`,
        label: it.label,
        hint: it.hint,
        icon: it.icon,
        checked: it.checked,
        disabled: it.disabled,
        disabledHint: it.disabledHint,
        run: it.run ?? (() => {}),
      });
  });
  return { commands, subs };
}

/** Every command under a menu or submenu, for counting. */
const countIn = (items: MenuItem[]): number => {
  const { commands, subs } = levelOf(items);
  return commands.length + subs.reduce((sum, s) => sum + countIn(s.items), 0);
};

const searchOf = (q: string, path: string, c: Command) => q.split(/\s+/).every((w) => `${path} ${c.label} ${c.hint ?? ""}`.toLowerCase().includes(w));

/** A short signpost for each top-level menu: a tile reads faster than a list row. */
const MENU_CARDS: Record<string, { hint: string; icon: MenuIcon }> = {
  File: { hint: "Start, open, import, save and export", icon: FolderOpen },
  Edit: { hint: "Undo, clipboard, selection and settings", icon: Undo2 },
  Object: { hint: "Arrange, align, repeat and group", icon: Boxes },
  Create: { hint: "Borders, quilting and ready-made designs", icon: Sparkles },
  Path: { hint: "Nodes, effects, conversions and routing", icon: Spline },
  Stitch: { hint: "Appliqué, gradients and sewing options", icon: StitchSatin },
  View: { hint: "Canvas, panels, theme and zoom", icon: Eye },
  Tools: { hint: "The drawing and editing tools", icon: PenTool },
  Help: { hint: "Guides, licences and updates", icon: CircleHelp },
};

export function CommandSheet({
  entries,
  menu,
  search,
  onMenu,
  onSearch,
  onClose,
}: {
  entries: Record<string, MenuItem[]>;
  menu: string | null;
  search: string;
  onMenu: (next: string | null) => void;
  onSearch: (next: string) => void;
  onClose: () => void;
}) {
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!menu && !search && window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) searchRef.current?.focus();
  }, [menu, search]);

  const q = search.trim().toLowerCase();

  // every command with the path that leads to it: what a search looks at
  const all = useMemo(
    () =>
      flattenMenuTree(entries).flatMap(({ path, item }) => {
        if (!item.run) return [];
        const id = `${path.join(".")}.${item.label}`;
        return [
          {
            path: path.join(" › "),
            command: {
              id,
              label: item.label,
              hint: item.hint,
              icon: item.icon,
              checked: item.checked,
              disabled: item.disabled,
              disabledHint: item.disabledHint,
              run: item.run,
            },
          },
        ];
      }),
    [entries],
  );

  const found = useMemo(() => (q ? all.filter(({ path, command }) => searchOf(q, path, command)).slice(0, 60) : []), [all, q]);

  const run = (c: Command) => {
    if (c.disabled) return;
    onClose();
    // the sheet closes first, so a dialog opens over the canvas, not over it
    setTimeout(c.run, 0);
  };

  // "File", "View › Show", "View › Show › Grid spacing" … however deep it goes
  const path = menu ? menu.split(" › ") : [];
  const here = menuAt(entries, path) ?? [];
  const { commands, subs } = levelOf(here);
  const title = path.length ? path[path.length - 1] : "Menu";

  const back = () => {
    if (path.length > 1) onMenu(path.slice(0, -1).join(" › "));
    else if (path.length === 1) onMenu(null);
    else onClose();
  };

  useEffect(() => {
    if (!search && !menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      if (search) onSearch("");
      else {
        const parts = menu ? menu.split(" › ") : [];
        if (parts.length > 1) onMenu(parts.slice(0, -1).join(" › "));
        else onMenu(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [search, menu, onMenu, onSearch]);

  return (
    <Drawer.Backdrop
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <Drawer.Content placement="bottom">
        <Drawer.Dialog className="max-h-[calc(100dvh_-_56px)] gap-3 p-4" aria-label="Menu">
          <Drawer.Handle />
          <Drawer.Header className="flex flex-row items-center gap-2 border-b border-border px-0 pb-2.5">
            <Button variant="ghost" size="sm" isIconOnly onPress={back} aria-label={menu ? "Back" : "Close"} data-tip={menu ? "Back" : "Close"}>
              {menu ? <ChevronLeft width={19} height={19} /> : <X width={18} height={18} />}
            </Button>
            <Drawer.Heading className="min-w-0 flex-1 truncate">{title}</Drawer.Heading>
            <span className="text-xs text-muted">{q ? `${found.length} found` : menu ? `${countIn(here)}` : `${all.length}`}</span>
          </Drawer.Header>
          <div className="p-0">
            <InputGroup fullWidth>
              <InputGroup.Prefix>
                <Search width={16} height={16} aria-hidden />
              </InputGroup.Prefix>
              <InputGroup.Input
                ref={searchRef}
                type="text"
                enterKeyHint="search"
                value={search}
                placeholder="Search every command"
                aria-label="Search every command"
                onChange={(e) => {
                  if (menu) onMenu(null);
                  onSearch(e.target.value);
                }}
              />
              {search && (
                <InputGroup.Suffix>
                  <Button variant="ghost" size="sm" onPress={() => onSearch("")} aria-label="Clear the search" data-tip="Clear the search">
                    Clear
                  </Button>
                </InputGroup.Suffix>
              )}
            </InputGroup>
          </div>
          <Drawer.Body className="m-0 p-0">
            {q ? (
              found.length ? (
                found.map(({ path, command }) => (
                  <Button
                    key={`${path}.${command.id}`}
                    variant="ghost"
                    size="sm"
                    className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
                    isDisabled={command.disabled}
                    aria-pressed={command.checked === undefined ? undefined : command.checked}
                    data-tip={command.disabled && command.disabledHint ? command.disabledHint : command.hint}
                    onPress={() => run(command)}
                  >
                    <Mark checked={command.checked} icon={command.icon} />
                    <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
                      <span className="text-sm font-medium">{command.label}</span>
                      <small className="text-xs text-muted">{command.disabled && command.disabledHint ? `${path} — ${command.disabledHint}` : path}</small>
                    </span>
                  </Button>
                ))
              ) : (
                <p className="px-3 py-4 text-center text-sm text-muted">No command has “{search.trim()}” in its name or menu.</p>
              )
            ) : menu ? (
              <>
                {commands.map((c) => (
                  <Button
                    key={c.id}
                    variant="ghost"
                    size="sm"
                    className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
                    isDisabled={c.disabled}
                    aria-pressed={c.checked === undefined ? undefined : c.checked}
                    data-tip={c.disabled && c.disabledHint ? c.disabledHint : c.hint}
                    onPress={() => run(c)}
                  >
                    <Mark checked={c.checked} icon={c.icon} />
                    <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
                      <span className="text-sm font-medium">{c.label}</span>
                      {c.disabled && c.disabledHint ? <small className="text-xs text-muted">{c.disabledHint}</small> : c.hint ? <small className="text-xs text-muted">{c.hint}</small> : null}
                    </span>
                  </Button>
                ))}
                {subs.map((s) => (
                  <Button
                    key={s.label}
                    variant="ghost"
                    size="sm"
                    className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
                    isDisabled={s.disabled}
                    aria-haspopup="menu"
                    aria-expanded={false}
                    data-tip={s.disabled && s.disabledHint ? s.disabledHint : undefined}
                    onPress={() => onMenu([...path, s.label].join(" › "))}
                  >
                    <Mark />
                    <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
                      <span className="text-sm font-medium">{s.label}</span>
                      {s.disabled && s.disabledHint ? <small className="text-xs text-muted">{s.disabledHint}</small> : null}
                    </span>
                    <small className="ml-auto text-xs text-muted">{countIn(s.items)}</small>
                    <ChevronRight width={15} height={15} className="shrink-0" />
                  </Button>
                ))}
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {Object.keys(entries).map((name) => {
                  const card = MENU_CARDS[name];
                  const Icon = card?.icon;
                  return (
                    <Button
                      key={name}
                      variant="secondary"
                      size="sm"
                      className="flex h-full min-h-24 w-full flex-col items-start justify-start gap-2 whitespace-normal rounded-lg border border-border bg-surface p-3 text-left"
                      aria-label={card ? `${name} — ${card.hint}` : name}
                      data-tip={card ? `${name} — ${card.hint}` : name}
                      onPress={() => onMenu(name)}
                    >
                      <span className="flex w-full items-center justify-between">
                        <span className="inline-flex size-9 items-center justify-center rounded-md bg-accent-soft text-accent-soft-foreground" aria-hidden="true">
                          {Icon ? <Icon width={19} height={19} /> : name.slice(0, 1)}
                        </span>
                        <span className="ml-auto flex items-center gap-1">
                          <small className="text-xs text-muted">{countIn(entries[name])}</small>
                          <ChevronRight width={14} height={14} className="shrink-0" aria-hidden="true" />
                        </span>
                      </span>
                      <span className="font-semibold">{name}</span>
                      {card && <span className="text-xs text-muted">{card.hint}</span>}
                    </Button>
                  );
                })}
              </div>
            )}
          </Drawer.Body>
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  );
}
