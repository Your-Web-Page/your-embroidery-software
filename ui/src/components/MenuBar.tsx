import { ArrowUturnCcwLeft as Undo2, ArrowUturnCwRight as Redo2, FloppyDisk as Save, Magnifier as Search } from "@gravity-ui/icons";
import { Button, Description, Dropdown, Header, Kbd, Label, Separator } from "@heroui/react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useShallow } from "zustand/react/shallow";
import { useDismiss } from "./ui";
import { saveDocument } from "../lib/actions";
import { useStore } from "../store";
import { buildMenus, mod, type MenuItem } from "./menuModel";
import { useWindowFocused, useWindowTitle, WindowControls } from "./WindowControls";
import { BrandMark } from "./BrandMark";
import { ThemeButton } from "./ThemeButton";

function collectActions(items: MenuItem[], prefix: string, map: Map<string, MenuItem>, disabled: Set<string>) {
  items.forEach((it, i) => {
    if (it === "-") return;
    const id = `${prefix}-${i}`;
    map.set(id, it);
    if (it.disabled) disabled.add(id);
    if (it.sub) collectActions(it.sub, id, map, disabled);
  });
}

function renderDropdownItems(items: MenuItem[], prefix: string, hints?: boolean) {
  return items.map((it, i) => {
    if (it === "-") return <Separator key={`${prefix}-sep-${i}`} />;
    const id = `${prefix}-${i}`;
    const tip = it.disabled && it.disabledHint ? it.disabledHint : it.hint;
    const itemNode = (
      <Dropdown.Item key={id} id={id} textValue={it.label} data-tip={tip}>
        {it.checked != null ? (
          <Dropdown.ItemIndicator />
        ) : it.icon ? (
          <it.icon width={14} height={14} />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <Label>{it.label}</Label>
          {hints && tip && <Description>{tip}</Description>}
        </div>
        {it.kbd && <Kbd className="ml-auto">{it.kbd}</Kbd>}
        {it.sub && <Dropdown.SubmenuIndicator />}
      </Dropdown.Item>
    );
    if (!it.sub) return itemNode;
    return (
      <Dropdown.SubmenuTrigger key={`${id}-sub`}>
        {itemNode}
        <Dropdown.Popover>
          <Dropdown.Menu aria-label={it.label}>
            {renderDropdownItems(it.sub, id, hints)}
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown.SubmenuTrigger>
    );
  });
}

function TopDropdown({ name, items }: { name: string; items: MenuItem[] }) {
  const actions = new Map<string, MenuItem>();
  const disabled = new Set<string>();
  collectActions(items, name, actions, disabled);
  const selected = new Set<string>();
  for (const [id, it] of actions) {
    if (it !== "-" && it.checked) selected.add(id);
  }
  const hasCheckable = [...actions.values()].some((it) => it !== "-" && it.checked != null);
  return (
    <Dropdown>
      <Button variant="ghost" size="sm">
        {name}
      </Button>
      <Dropdown.Popover placement="bottom start">
        <Dropdown.Menu
          aria-label={name}
          selectionMode={hasCheckable ? "multiple" : "none"}
          selectedKeys={selected}
          disabledKeys={disabled}
          onAction={(key) => {
            const it = actions.get(String(key));
            if (it && it !== "-" && !it.sub) it.run?.();
          }}
        >
          {renderDropdownItems(items, name)}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

export function MenuBar() {
  useStore(
    useShallow((st) => [
      st.tool,
      st.viewMode,
      st.selection,
      st.doc.options,
      st.doc.threadSources,
      st.past.length > 0,
      st.future.length > 0,
      st.showJumps,
      st.showUnderlay,
      st.showGrid,
      st.showDensity,
      st.smartGuides,
      st.theme,
      st.outlineTab,
      st.inspectorTab,
      st.layout,
      st.stitchColors,
      st.colorFocus,
      st.activeThread,
      st.prefs.hints,
      st.gridStep,
      st.prefs.snapPoints,
    ]),
  );
  const s = useStore.getState();
  const docName = useStore((st) => st.doc.name);
  const saved = useStore((st) => st.saved);
  const title = `${docName || "Untitled"}${saved ? "" : " •"} — Your Embroidery Software`;
  useWindowTitle(title);
  const focused = useWindowFocused();

  const wide = useSyncExternalStore(watchWideMenus, wideMenus, serverWide);
  const all = buildMenus();
  const primary = ["File", "Edit", "View"].filter((n) => all[n]);
  const extra = Object.keys(all).filter((n) => !primary.includes(n));
  const folded = !wide && extra.length > 0;
  const names = folded ? [...primary, "More"] : Object.keys(all);
  const menus: Record<string, MenuItem[]> = folded ? { ...all, More: extra.map((n) => ({ label: n, sub: all[n] })) } : all;

  return (
    <div
      className={`col-start-1 row-start-1 flex min-h-11 min-w-0 items-center gap-1 overflow-hidden border-b border-border bg-surface-secondary pr-2 pl-4 text-foreground select-none ${
        focused ? "" : "opacity-60"
      }`}
      data-tauri-drag-region
    >
      <BrandMark className="size-6 shrink-0 text-foreground" />
      <span className="pr-2 pl-1 font-sans text-lg font-bold tracking-wide text-foreground max-[1100px]:hidden" data-tauri-drag-region>
        Yes
      </span>
      <div className="flex min-w-0 items-center gap-0.5" aria-label="Main menu">
        {names.map((name) => (
          <TopDropdown key={name} name={name} items={menus[name] ?? []} />
        ))}
      </div>
      <Separator orientation="vertical" className="mx-1 h-5" />
      <Button variant="ghost" size="sm" isIconOnly aria-label="Save" data-tip={`Save design (${mod}S)`} onPress={() => saveDocument()}>
        <Save width={15} height={15} />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        isIconOnly
        aria-label="Undo"
        data-tip={s.past.length ? `Undo last change (${mod}Z)` : `Nothing to undo (${mod}Z)`}
        onPress={s.undo}
        isDisabled={!s.past.length}
      >
        <Undo2 width={15} height={15} />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        isIconOnly
        aria-label="Redo"
        data-tip={s.future.length ? `Redo last undone change (${mod}Shift+Z)` : `Nothing to redo (${mod}Shift+Z)`}
        onPress={s.redo}
        isDisabled={!s.future.length}
      >
        <Redo2 width={15} height={15} />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        isIconOnly
        aria-label="Command palette"
        data-tip={`Command palette — search any tool or menu command (${mod}K)`}
        onPress={() => s.setDialog("palette")}
      >
        <Search width={15} height={15} />
      </Button>
      <div className="min-w-6 flex-1 self-stretch max-[900px]:hidden" data-tauri-drag-region />
      <ThemeButton />
      <WindowControls />
    </div>
  );
}

const WIDE_MENUS_PX = 900;
const WIDE_MENUS_QUERY = `(min-width: ${WIDE_MENUS_PX}px)`;

const wideMenus = () => window.matchMedia(WIDE_MENUS_QUERY).matches;
const serverWide = () => true;

function watchWideMenus(onChange: () => void) {
  const mq = window.matchMedia(WIDE_MENUS_QUERY);
  let wide = mq.matches;
  const check = () => {
    if (mq.matches === wide) return;
    wide = mq.matches;
    onChange();
  };
  mq.addEventListener("change", check);
  window.addEventListener("resize", check);
  return () => {
    mq.removeEventListener("change", check);
    window.removeEventListener("resize", check);
  };
}

/**
 * Context menu positioned at pointer coordinates, rendered with HeroUI Menu.
 */
export function Menu({
  items,
  x,
  y,
  alt,
  up,
  label,
  hints,
  onClose,
  id,
}: {
  items: MenuItem[];
  x: number;
  y: number;
  alt?: number;
  id?: string;
  up?: boolean;
  label?: string;
  hints?: boolean;
  onClose: () => void;
  onBack?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ x, y });
  const room = up ? y - 4 : window.innerHeight - y - 4;
  const limit = Math.max(96, room);

  useDismiss(true, onClose, [ref, "[data-slot='popover']", "[role='menu']"]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let nx = x;
    if (x + w > window.innerWidth - 4) nx = alt != null ? alt - w : window.innerWidth - w - 4;
    const ny = up ? Math.max(4, y - h) : room >= 96 ? y : Math.max(4, window.innerHeight - h - 4);
    setPlace({ x: Math.max(4, nx), y: ny });
  }, [x, y, alt, up, room]);

  useEffect(() => {
    const onResize = () => {
      const el = ref.current;
      if (!el) return;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const r = up ? y - 4 : window.innerHeight - y - 4;
      let nx = x;
      if (x + w > window.innerWidth - 4) nx = alt != null ? alt - w : window.innerWidth - w - 4;
      const ny = up ? Math.max(4, y - h) : r >= 96 ? y : Math.max(4, window.innerHeight - h - 4);
      setPlace({ x: Math.max(4, nx), y: ny });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [x, y, alt, up]);

  const actions = new Map<string, MenuItem>();
  const disabled = new Set<string>();
  collectActions(items, "ctx", actions, disabled);
  const selected = new Set<string>();
  for (const [key, it] of actions) {
    if (it !== "-" && it.checked) selected.add(key);
  }

  const hasCheckable = [...actions.values()].some((it) => it !== "-" && it.checked != null);

  return createPortal(
    <div
      ref={ref}
      id={id}
      data-menu=""
      className="dropdown__popover fixed z-(--z-index-overlay) max-h-[calc(100vh-8px)]"
      style={{ left: place.x, top: place.y, maxHeight: limit }}
    >
      <Dropdown.Menu
        aria-label={label ?? "Context menu"}
        autoFocus="first"
        selectionMode={hasCheckable ? "multiple" : "none"}
        selectedKeys={selected}
        disabledKeys={disabled}
        onAction={(key) => {
          const it = actions.get(String(key));
          if (it && it !== "-" && !it.sub) {
            onClose();
            it.run?.();
          }
        }}
      >
        {label ? (
          <Dropdown.Section>
            <Header>{label}</Header>
            {renderDropdownItems(items, "ctx", hints)}
          </Dropdown.Section>
        ) : (
          <Fragment>{renderDropdownItems(items, "ctx", hints)}</Fragment>
        )}
      </Dropdown.Menu>
    </div>,
    document.body,
  );
}
