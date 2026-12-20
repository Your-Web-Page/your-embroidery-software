import { Grip as GripVertical, GripHorizontal } from "@gravity-ui/icons";
import {
  Button as HeroButton,
  Checkbox as HeroCheckbox,
  ColorArea,
  ColorField,
  ColorPicker,
  ColorSlider,
  ColorSwatch,
  Disclosure,
  Header as HeroHeader,
  Input as HeroInput,
  InputGroup,
  Label as HeroLabel,
  Link as HeroLink,
  ListBox,
  Modal,
  Select as HeroSelect,
  Separator,
  Slider as HeroSlider,
  Switch as HeroSwitch,
  TextArea as HeroTextArea,
  ToggleButton as HeroToggleButton,
  ToggleButtonGroup as HeroToggleButtonGroup,
  type ButtonProps as HeroButtonProps,
  type SelectProps as HeroSelectProps,
} from "@heroui/react";
import {
  Children,
  Fragment,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { openExternal } from "../lib/platform";
import { useScrollHint } from "../lib/useScrollHint";
import { loadJson, safeSetItem } from "../lib/storage";

const modKey = typeof navigator !== "undefined" && /Mac/.test(navigator.platform) ? "⌘" : "Ctrl";

/** The label of the Row a control sits in: its accessible name when it has none of its own. */
const RowLabel = createContext<string | null>(null);
function useRowLabel(): string | undefined {
  return useContext(RowLabel) ?? undefined;
}

/** The controls a dialog can reach: visible and enabled. */
export function focusableIn(root: HTMLElement): HTMLElement[] {
  return [
    ...root.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]):not([tabindex="-1"]), textarea:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((el) => el.getClientRects().length > 0);
}

/**
 * Keeps Tab inside `root` (a dialog or a sheet): the focus wraps from the last
 * control to the first and back. Returns whether it moved the focus.
 */
export function trapTab(e: React.KeyboardEvent, root: HTMLElement | null): boolean {
  if (e.key !== "Tab" || !root) return false;
  const f = focusableIn(root);
  if (!f.length) return false;
  const first = f[0];
  const last = f[f.length - 1];
  const here = document.activeElement as HTMLElement | null;
  if (e.shiftKey && (here === first || here === root || !here || !root.contains(here))) {
    e.preventDefault();
    last.focus();
    return true;
  }
  if (!e.shiftKey && (here === last || !here || !root.contains(here))) {
    e.preventDefault();
    first.focus();
    return true;
  }
  return false;
}

/**
 * Modal focus for a dialog or a sheet: remembers what had the focus, moves the
 * focus inside (unless a field already took it), and gives it back on close —
 * unless a command opened another surface, which keeps the focus.
 */
export function useModalFocus<T extends HTMLElement>(ref: RefObject<T | null>) {
  useEffect(() => {
    const node = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    if (node && !node.contains(document.activeElement)) node.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement as HTMLElement | null;
      if (!previous || !document.contains(previous)) return;
      if (active && active !== document.body && !(node?.contains(active) ?? false)) return;
      previous.focus({ preventScroll: true });
    };
  }, [ref]);
}

/** A HeroUI Button for every action in the editor. */
export function Btn({
  variant = "secondary",
  size = "medium",
  className = "",
  icon,
  iconOnly = false,
  type = "button",
  children,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  type?: "button" | "submit" | "reset";
  variant?: "primary" | "secondary" | "subtle" | "transparent";
  size?: "small" | "medium" | "large";
  icon?: ReactElement;
  iconOnly?: boolean;
}) {
  const heroVariant = variant === "primary" ? "primary" : variant === "secondary" ? "secondary" : "ghost";
  const heroSize = size === "small" ? "sm" : size === "large" ? "lg" : "md";
  const { disabled, value, title, "aria-label": ariaLabel, ...rest } = props;
  const tip = title ? { "data-tip": title } : {};
  return (
    <HeroButton
      type={type}
      className={className || undefined}
      variant={heroVariant}
      size={heroSize}
      isIconOnly={iconOnly}
      isDisabled={disabled}
      value={value != null ? String(value) : undefined}
      aria-label={ariaLabel ?? (iconOnly && title ? title : undefined)}
      {...(tip as object)}
      {...(rest as HeroButtonProps)}
    >
      {icon}
      {children}
    </HeroButton>
  );
}

type SelectOption = { kind: "option"; id: string; label: ReactNode; text: string; disabled?: boolean; title?: string };
type SelectGroup = { kind: "group"; id: string; label: string; options: SelectOption[] };

function optionText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(optionText).join("");
  if (isValidElement(node)) return optionText((node.props as { children?: ReactNode }).children);
  return "";
}

function readSelectChildren(children: ReactNode): (SelectOption | SelectGroup)[] {
  const out: (SelectOption | SelectGroup)[] = [];
  const visit = (nodes: ReactNode, group?: SelectGroup) => {
    Children.forEach(nodes, (node, i) => {
      if (!isValidElement(node)) return;
      if (node.type === Fragment) {
        visit((node.props as { children?: ReactNode }).children, group);
        return;
      }
      const props = node.props as {
        value?: string | number;
        children?: ReactNode;
        disabled?: boolean;
        title?: string;
        label?: ReactNode;
      };
      if (node.type === "optgroup") {
        const g: SelectGroup = { kind: "group", id: `g${out.length}-${i}`, label: optionText(props.label), options: [] };
        visit(props.children, g);
        out.push(g);
        return;
      }
      if (node.type === "option") {
        const text = optionText(props.children);
        const option: SelectOption = {
          kind: "option",
          id: props.value != null ? String(props.value) : text,
          label: props.children,
          text,
          disabled: props.disabled,
          title: props.title,
        };
        if (group) group.options.push(option);
        else out.push(option);
      }
    });
  };
  visit(children);
  return out;
}

/** A HeroUI Select. */
export function SelectBox({
  className = "",
  size: _size,
  onChange,
  children,
  value,
  defaultValue,
  disabled,
  title,
  id,
  style,
  fullWidth = true,
  "aria-label": ariaLabel,
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "size" | "onChange"> & {
  size?: "small" | "medium" | "large";
  fullWidth?: boolean;
  onChange?: (event: React.ChangeEvent<HTMLSelectElement>, data: { value: string }) => void;
}) {
  const row = useRowLabel();
  const options = readSelectChildren(children);
  const label = ariaLabel ?? (title ? title : row);
  const renderOption = (o: SelectOption) => (
    <ListBox.Item key={o.id} id={o.id} textValue={o.text} isDisabled={o.disabled}>
      {o.title ? <span data-tip={o.title}>{o.label}</span> : o.label}
      <ListBox.ItemIndicator />
    </ListBox.Item>
  );
  const triggerExtras = { style, id, ...(title ? { "data-tip": title } : {}) };
  return (
    <HeroSelect
      fullWidth={fullWidth}
      selectedKey={value != null ? String(value) : undefined}
      defaultSelectedKey={defaultValue != null ? String(defaultValue) : undefined}
      isDisabled={disabled}
      aria-label={label}
      onSelectionChange={(key) => {
        if (key == null) return;
        const next = String(key);
        onChange?.({ target: { value: next } } as React.ChangeEvent<HTMLSelectElement>, { value: next });
      }}
      {...(props as HeroSelectProps<object>)}
    >
      <HeroSelect.Trigger className={className || undefined} {...triggerExtras}>
        <HeroSelect.Value />
        <HeroSelect.Indicator />
      </HeroSelect.Trigger>
      <HeroSelect.Popover>
        <ListBox>
          {options.map((o) =>
            o.kind === "group" ? (
              <ListBox.Section key={o.id}>
                <HeroHeader>{o.label}</HeroHeader>
                {o.options.map(renderOption)}
              </ListBox.Section>
            ) : (
              renderOption(o)
            ),
          )}
        </ListBox>
      </HeroSelect.Popover>
    </HeroSelect>
  );
}

/** A HeroUI Input. */
export function TextInput({
  className = "",
  size: _size,
  ref,
  onChange,
  title,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "onChange"> & {
  size?: "small" | "medium" | "large";
  ref?: Ref<HTMLInputElement>;
  onChange?: (event: React.ChangeEvent<HTMLInputElement>, data: { value: string }) => void;
}) {
  const row = useRowLabel();
  const tip = title ? { "data-tip": title } : {};
  return (
    <HeroInput
      ref={ref}
      fullWidth
      className={className || undefined}
      {...tip}
      {...props}
      aria-label={props["aria-label"] ?? row}
      onChange={onChange ? (event) => onChange(event, { value: event.currentTarget.value }) : undefined}
    />
  );
}

/** A HeroUI TextArea. */
export function TextArea({
  className = "",
  size: _size,
  ref,
  onChange,
  title,
  ...props
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "size" | "onChange"> & {
  size?: "small" | "medium" | "large";
  ref?: Ref<HTMLTextAreaElement>;
  onChange?: (event: React.ChangeEvent<HTMLTextAreaElement>, data: { value: string }) => void;
}) {
  const row = useRowLabel();
  const tip = title ? { "data-tip": title } : {};
  return (
    <HeroTextArea
      ref={ref}
      fullWidth
      className={className || undefined}
      {...tip}
      {...props}
      aria-label={props["aria-label"] ?? row}
      onChange={onChange ? (event) => onChange(event, { value: event.currentTarget.value }) : undefined}
    />
  );
}

/** A HeroUI Checkbox. */
export function CheckBox({
  checked,
  defaultChecked,
  onChange,
  label,
  title,
  disabled,
  id,
  className = "",
  ...props
}: {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (event: Event, data: { checked: boolean | "indeterminate" }) => void;
  label?: ReactNode;
  title?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const row = useRowLabel();
  const labelName = props["aria-label"] ?? (label ? undefined : row);
  const tip = title ? { "data-tip": title } : {};
  return (
    <HeroCheckbox
      id={id}
      isSelected={checked}
      defaultSelected={defaultChecked}
      isDisabled={disabled}
      aria-label={labelName}
      {...tip}
      onChange={(value) => onChange?.(new Event("change"), { checked: value })}
    >
      <HeroCheckbox.Content className={className || undefined}>
        <HeroCheckbox.Control>
          <HeroCheckbox.Indicator />
        </HeroCheckbox.Control>
        {label != null && <HeroLabel>{label}</HeroLabel>}
      </HeroCheckbox.Content>
    </HeroCheckbox>
  );
}

/** A HeroUI Slider. */
export function RangeSlider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  onPointerDown,
  onPointerUp,
  onKeyDown,
  onKeyUp,
  "aria-label": label,
  disabled,
  className = "",
  size: _size,
}: {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange?: (event: Event, data: { value: number }) => void;
  onPointerDown?: React.PointerEventHandler<HTMLDivElement>;
  onPointerUp?: React.PointerEventHandler<HTMLDivElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  onKeyUp?: React.KeyboardEventHandler<HTMLDivElement>;
  "aria-label"?: string;
  disabled?: boolean;
  className?: string;
  size?: "small" | "medium" | "large";
}) {
  const row = useRowLabel();
  const name = label ?? row;
  const current = Math.min(max, Math.max(min, value));
  const slider = (
    <HeroSlider
      className={className || "w-full min-w-0"}
      minValue={min}
      maxValue={max}
      step={step}
      value={current}
      isDisabled={disabled}
      aria-label={name}
      onChange={(next) => onChange?.(new Event("input"), { value: typeof next === "number" ? next : (next[0] ?? value) })}
    >
      <HeroSlider.Track>
        <HeroSlider.Fill />
        <HeroSlider.Thumb aria-label={name} />
      </HeroSlider.Track>
    </HeroSlider>
  );
  if (!onPointerDown && !onPointerUp && !onKeyDown && !onKeyUp) return slider;
  return (
    <div className="flex w-full min-w-0 items-center" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onKeyDown={onKeyDown} onKeyUp={onKeyUp}>
      {slider}
    </div>
  );
}

export function Num({
  value,
  onChange,
  unit,
  step = 0.1,
  min,
  max,
  digits = 2,
  live = false,
  disabled = false,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  digits?: number;
  live?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  const row = useRowLabel();
  const fmt = (v: number) => (Number.isFinite(v) ? String(+v.toFixed(digits)) : "");
  const [text, setText] = useState(fmt(value));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setText(fmt(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, focus]);
  const commit = (t: string) => {
    let v = parseFloat(t.replace(",", "."));
    if (!Number.isFinite(v)) return setText(fmt(value));
    if (min != null) v = Math.max(min, v);
    if (max != null) v = Math.min(max, v);
    if (v !== value) onChange(v);
    setText(fmt(v));
  };
  const inputProps = {
    value: text,
    "aria-label": label ?? row,
    disabled,
    onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
      setFocus(true);
      const el = e.currentTarget;
      requestAnimationFrame(() => {
        if (document.activeElement === el) el.select();
      });
    },
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
      setFocus(false);
      commit(e.currentTarget.value);
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const t = e.target.value;
      setText(t);
      if (!live) return;
      let v = parseFloat(t.replace(",", "."));
      if (!Number.isFinite(v)) return;
      if (min != null) v = Math.max(min, v);
      if (max != null) v = Math.min(max, v);
      onChange(v);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const k = (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
        let v = +(value + k).toFixed(6);
        if (min != null) v = Math.max(min, v);
        if (max != null) v = Math.min(max, v);
        onChange(v);
      }
    },
  };
  if (!unit) return <HeroInput fullWidth className="min-w-0 tabular-nums" {...inputProps} />;
  return (
    <InputGroup fullWidth className="min-w-0">
      <InputGroup.Input className="min-w-0 tabular-nums" {...inputProps} />
      <InputGroup.Suffix className="text-xs text-muted">{unit}</InputGroup.Suffix>
    </InputGroup>
  );
}

export function Slider({
  value,
  onChange,
  onLive,
  min,
  max,
  step,
  unit,
  digits = 2,
}: {
  value: number;
  onChange: (v: number) => void;
  onLive?: (v: number) => void;
  min: number;
  max: number;
  step: number;
  unit?: string;
  digits?: number;
}) {
  const row = useRowLabel();
  const [live, setLive] = useState<number | null>(null);
  return (
    <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_4.75rem] items-center gap-1.5">
      <HeroSlider
        className="w-full min-w-0"
        minValue={min}
        maxValue={max}
        step={step}
        value={Math.min(max, Math.max(min, live ?? value))}
        aria-label={row}
        onChange={(next) => {
          const v = typeof next === "number" ? next : next[0];
          if (v == null) return;
          setLive(v);
          onLive?.(v);
        }}
        onChangeEnd={(next) => {
          const v = typeof next === "number" ? next : next[0];
          if (v != null && v !== value) onChange(v);
          setLive(null);
        }}
      >
        <HeroSlider.Track>
          <HeroSlider.Fill />
          <HeroSlider.Thumb aria-label={row} />
        </HeroSlider.Track>
      </HeroSlider>
      <Num value={live ?? value} onChange={onChange} unit={unit} step={step} digits={digits} />
    </div>
  );
}

/** A HeroUI Link that opens externally. */
export function ExtLink({ href, children, className, title }: { href: string; children: ReactNode; className?: string; title?: string }) {
  const titleAttr = { "data-tip": title ?? href };
  return (
    <HeroLink
      href={href}
      className={className}
      {...titleAttr}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => {
        e.preventDefault();
        void openExternal(href);
      }}
    >
      {children}
    </HeroLink>
  );
}

/** A HeroUI ToggleButtonGroup segmented control. */
export function Seg<T extends string | number | boolean>({
  value,
  options,
  onChange,
  label,
  full,
  disabled,
  className,
  style,
}: {
  value: T | null;
  options: readonly (readonly [T, ReactNode, string?])[];
  onChange: (v: T) => void;
  label?: string;
  full?: boolean;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const row = useRowLabel();
  const keyOf = (id: T) => (typeof id === "boolean" ? (id ? "true" : "false") : String(id));
  return (
    <HeroToggleButtonGroup
      className={`flex-wrap${className ? ` ${className}` : ""}`}
      fullWidth={full}
      style={style}
      aria-label={label ?? row}
      selectionMode="single"
      disallowEmptySelection
      isDisabled={disabled}
      selectedKeys={value == null ? [] : [keyOf(value)]}
      onSelectionChange={(keys) => {
        const next = [...keys][0];
        if (next == null) return;
        const picked = options.find(([id]) => keyOf(id) === String(next));
        if (picked) onChange(picked[0]);
      }}
    >
      {options.map(([id, text, title]) => (
        <HeroToggleButton key={String(id)} id={keyOf(id)} size="sm" {...(title ? { "data-tip": title } : {})}>
          {text}
        </HeroToggleButton>
      ))}
    </HeroToggleButtonGroup>
  );
}

export function Toggle({ on, onChange, title, disabled }: { on: boolean; onChange: (v: boolean) => void; title?: string; disabled?: boolean }) {
  const row = useRowLabel();
  const tip = title ? { "data-tip": title } : {};
  return (
    <HeroSwitch size="sm" isSelected={on} aria-label={row} isDisabled={disabled} onChange={onChange} {...tip}>
      <HeroSwitch.Content>
        <HeroSwitch.Control>
          <HeroSwitch.Thumb />
        </HeroSwitch.Control>
      </HeroSwitch.Content>
    </HeroSwitch>
  );
}

/** A labelled setting row aligned to HeroUI field heights. */
export function Row({ label, children, title, mark, className, compact = false }: { label: string; children: ReactNode; title?: string; mark?: ReactNode; className?: string; compact?: boolean }) {
  const id = useId();
  return (
    <div
      data-row=""
      className={`grid min-h-9 items-center ${className?.includes("row-seg") ? "grid-cols-1 gap-1.5 py-1" : compact ? "grid-cols-[auto_minmax(0,1fr)] gap-2" : "grid-cols-[5.75rem_minmax(0,1fr)] gap-2 @max-[270px]:grid-cols-1 @max-[270px]:gap-1 @max-[270px]:py-1"}${className ? ` ${className}` : ""}`}
      data-tip={title}
    >
      <HeroLabel id={id} className="inline-flex items-center gap-1 text-sm leading-tight text-muted">
        {label}
        {mark}
      </HeroLabel>
      <div role="group" aria-labelledby={id} className="flex min-w-0 items-center">
        <RowLabel.Provider value={label}>{children}</RowLabel.Provider>
      </div>
    </div>
  );
}

export const SectionScope = createContext<{ scope: string; query: string } | null>(null);
const SectionDepth = createContext(0);

const OPEN_KEY = "yes.sections";
const openMemory: Record<string, boolean> = loadJson(OPEN_KEY, {});
type SectionCmd = { scope: string; depth: number; title: string; kind: "open" | "solo" };
const sectionListeners = new Set<(c: SectionCmd) => void>();
const mountedSections = new Set<string>();
let pendingSection: { scope: string; depth: number; title: string } | null = null;

export function openSection(scope: string, title: string) {
  if (!mountedSections.has(`${scope}:0:${title}`)) pendingSection = { scope, depth: 0, title };
  sectionListeners.forEach((f) => f({ scope, depth: 0, title, kind: "open" }));
}

export function Section({ title, children, defaultOpen = true, extra }: { title: string; children: ReactNode; defaultOpen?: boolean; extra?: ReactNode }) {
  const ctx = useContext(SectionScope);
  const depth = useContext(SectionDepth);
  const scope = ctx?.scope;
  const key = scope ? `${scope}:${depth}:${title}` : null;
  const [open, setOpenState] = useState(() => (key && key in openMemory ? openMemory[key] : defaultOpen));
  const setOpen = (v: boolean) => {
    setOpenState(v);
    if (!key) return;
    openMemory[key] = v;
    safeSetItem(OPEN_KEY, JSON.stringify(openMemory));
  };
  const setRef = useRef(setOpen);
  setRef.current = setOpen;
  useEffect(() => {
    if (!scope) return;
    const key = `${scope}:${depth}:${title}`;
    mountedSections.add(key);
    if (pendingSection && pendingSection.scope === scope && pendingSection.depth === depth && pendingSection.title === title) {
      pendingSection = null;
      setRef.current(true);
    }
    const f = (c: SectionCmd) => {
      if (c.scope !== scope || c.depth !== depth) return;
      if (c.kind === "solo") setRef.current(c.title === title);
      else if (c.title === title) setRef.current(true);
    };
    sectionListeners.add(f);
    return () => {
      mountedSections.delete(key);
      sectionListeners.delete(f);
    };
  }, [scope, depth, title]);
  const shown = open || !!ctx?.query;
  const sectionTitle = scope ? { "data-tip": `Click to expand or collapse · ${modKey}+click to open only this section` } : {};
  return (
    <Disclosure
      isExpanded={shown}
      onExpandedChange={(next) => setOpen(next)}
      className="py-1.5"
      data-section={title}
      data-depth={depth}
    >
      <Separator className="mb-1.5" />
      <div className="flex min-h-8 items-center gap-1.5">
        <Disclosure.Heading className="min-w-0 flex-1">
          <Disclosure.Trigger
            className="flex w-full items-center gap-1.5 rounded-sm px-1 py-1 text-left text-xs font-semibold text-muted hover:text-foreground"
            {...sectionTitle}
            onClick={(e) => {
              if (scope && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                sectionListeners.forEach((f) => f({ scope, depth, title, kind: "solo" }));
              }
            }}
          >
            <Disclosure.Indicator className="ms-0 size-3.5 shrink-0" />
            <span className="truncate">{title}</span>
          </Disclosure.Trigger>
        </Disclosure.Heading>
        {extra && <div className="ml-auto flex shrink-0 items-center">{extra}</div>}
      </div>
      <Disclosure.Content>
        <Disclosure.Body className="flex flex-col gap-1.5 p-0 pt-1">
          <SectionDepth.Provider value={depth + 1}>{children}</SectionDepth.Provider>
        </Disclosure.Body>
      </Disclosure.Content>
    </Disclosure>
  );
}

export function Dialog({
  title,
  children,
  footer,
  footerClass,
  className,
  onClose,
  wide,
  xwide,
  live,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  footerClass?: string;
  className?: string;
  onClose: () => void;
  wide?: boolean;
  xwide?: boolean;
  live?: boolean;
}) {
  const mv = useMovable(`dialog:${title.split(" — ")[0]}`);
  const attachBody = useScrollHint<HTMLDivElement>();
  return (
    <Modal.Backdrop
      isOpen
      variant={live ? "transparent" : "blur"}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      isDismissable={!live}
      onWheel={
        live
          ? (e) => {
              if (e.target !== e.currentTarget) return;
              const n = e.nativeEvent;
              document.querySelector("[data-canvas-wrap] canvas:last-of-type")?.dispatchEvent(
                new WheelEvent("wheel", {
                  deltaX: n.deltaX,
                  deltaY: n.deltaY,
                  deltaMode: n.deltaMode,
                  clientX: n.clientX,
                  clientY: n.clientY,
                  ctrlKey: n.ctrlKey,
                  shiftKey: n.shiftKey,
                  metaKey: n.metaKey,
                  bubbles: true,
                  cancelable: true,
                }),
              );
            }
          : undefined
      }
    >
      <Modal.Container placement="center" scroll="inside" size={wide || xwide ? "lg" : "md"}>
        <Modal.Dialog
          className={`${xwide ? "sm:max-w-[min(1280px,calc(100vw-2rem))]" : wide ? "sm:max-w-[min(900px,calc(100vw-2rem))]" : "sm:max-w-[min(600px,calc(100vw-2rem))]"}${className ? ` ${className}` : ""}`}
          aria-label={title}
          data-movable
          style={mv.moved ? { transform: `translate(${mv.off[0]}px, ${mv.off[1]}px)` } : undefined}
        >
          <Modal.CloseTrigger aria-label="Close" data-tip="Close (Esc)" />
          <Modal.Header className="pr-8" {...mv.grip} title="Drag to move · double-click to return to the centre">
            <Modal.Heading className="text-lg font-semibold leading-tight">{title}</Modal.Heading>
          </Modal.Header>
          <Separator className="my-3" />
          <Modal.Body className="py-1 text-foreground" ref={attachBody} tabIndex={0} data-dialog-body="">
            {children}
          </Modal.Body>
          {footer && (
            <>
              <Separator className="my-3" />
              <Modal.Footer className={footerClass || undefined}>{footer}</Modal.Footer>
            </>
          )}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}

export function followPointer(on: Window | Element, move: (ev: PointerEvent) => void, end?: (ev: PointerEvent, cancelled: boolean) => void) {
  const step = move as EventListener;
  const up = ((ev: PointerEvent) => {
    on.removeEventListener("pointermove", step);
    on.removeEventListener("pointerup", up);
    on.removeEventListener("pointercancel", up);
    end?.(ev, ev.type === "pointercancel");
  }) as EventListener;
  on.addEventListener("pointermove", step);
  on.addEventListener("pointerup", up);
  on.addEventListener("pointercancel", up);
}

export function placeNear(
  r: DOMRect,
  w: number,
  {
    align = "start",
    gap = 4,
    margin = 8,
    height,
    maxHeight = Infinity,
    minBelow = 0,
    flip = true,
  }: { align?: "start" | "end" | "center"; gap?: number; margin?: number; height?: number; maxHeight?: number; minBelow?: number; flip?: boolean } = {},
): { left: number; top: number; maxHeight?: number } {
  const x = align === "start" ? r.left : align === "end" ? r.right - w : r.left + r.width / 2 - w / 2;
  const left = Math.max(margin, Math.min(window.innerWidth - w - margin, x));
  if (height != null) {
    const below = r.bottom + gap;
    if (!flip) return { left, top: Math.min(below, Math.max(margin, window.innerHeight - height - margin)) };
    return { left, top: below + height > window.innerHeight - margin ? Math.max(margin, r.top - height - gap) : below };
  }
  const room = window.innerHeight - r.bottom - gap - margin;
  const above = r.top - gap - margin;
  const mh = Math.min(maxHeight, Math.max(room, above));
  return { left, top: room >= Math.min(minBelow, above) ? r.bottom + gap : Math.max(margin, r.top - gap - mh), maxHeight: mh };
}

export type Inside = Element | RefObject<Element | null> | string | null | undefined;

export function useDismiss(open: boolean, onClose: () => void, inside: Inside[], opts: { escape?: boolean } = {}) {
  const latest = useRef({ onClose, inside });
  latest.current = { onClose, inside };
  const escape = opts.escape !== false;
  useEffect(() => {
    if (!open) return;
    const within = (t: EventTarget | null) =>
      t instanceof Node &&
      latest.current.inside.some((x) => {
        if (!x) return false;
        if (typeof x === "string") return !!(t instanceof Element ? t : t.parentElement)?.closest(x);
        const el = x instanceof Element ? x : x.current;
        return !!el?.contains(t);
      });
    const down = (e: PointerEvent) => {
      if (!within(e.target)) latest.current.onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      latest.current.onClose();
    };
    window.addEventListener("pointerdown", down, true);
    if (escape) window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [open, escape]);
}

export const fmtTime = (s: number) => {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

const MOVED_KEY = "yes.popovers";
const moved: Record<string, [number, number]> = loadJson(MOVED_KEY, {});

export function useMovable(remember?: string) {
  const [off, setOff] = useState<[number, number]>(() => {
    const o = remember ? moved[remember] : undefined;
    return o && Math.abs(o[0]) < window.innerWidth * 0.8 && Math.abs(o[1]) < window.innerHeight * 0.8 ? o : [0, 0];
  });
  const save = (o: [number, number]) => {
    if (!remember) return;
    moved[remember] = o;
    safeSetItem(MOVED_KEY, JSON.stringify(moved));
  };
  const grip = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || (e.target as Element).closest?.("button,input,select,textarea,a")) return;
      e.preventDefault();
      e.stopPropagation();
      const el = e.currentTarget;
      const box = (el.closest("[data-movable]") as HTMLElement | null)?.getBoundingClientRect();
      el.setPointerCapture(e.pointerId);
      const [sx, sy, ox, oy] = [e.clientX, e.clientY, off[0], off[1]];
      let last: [number, number] = off;
      const move = (ev: PointerEvent) => {
        let dx = ev.clientX - sx;
        let dy = ev.clientY - sy;
        if (box) {
          const W = window.innerWidth;
          const H = window.innerHeight;
          dx = box.width <= W ? Math.max(-box.left, Math.min(W - box.right, dx)) : Math.max(W - box.right, Math.min(-box.left, dx));
          dy = box.height <= H ? Math.max(-box.top, Math.min(H - box.bottom, dy)) : Math.max(-box.top - box.height + 60, Math.min(-box.top, dy));
        }
        last = [ox + dx, oy + dy];
        setOff(last);
      };
      followPointer(el, move, () => save(last));
    },
    onDoubleClick: (e: React.MouseEvent) => {
      if ((e.target as Element).closest?.("button,input,select,textarea,a")) return;
      setOff([0, 0]);
      save([0, 0]);
    },
  };
  return { off, grip, moved: off[0] !== 0 || off[1] !== 0 };
}

export function Grip({ grip, vertical, label }: { grip: ReturnType<typeof useMovable>["grip"]; vertical?: boolean; label?: ReactNode }) {
  return (
    <div
      className={`flex cursor-grab select-none items-center gap-1.5 rounded-md text-xs font-semibold uppercase tracking-wider text-muted hover:bg-default-soft hover:text-foreground active:cursor-grabbing ${
        vertical ? "m-[-5px] mr-0.5 ml-[-8px] self-stretch flex-col px-1 py-0" : "m-[-4px] mb-0.5 px-1.5 py-1"
      }`}
      {...grip}
      data-tip="Drag to move · double-click to reset position"
    >
      {vertical ? <GripVertical width={14} height={14} /> : <GripHorizontal width={14} height={14} />}
      {label && <span>{label}</span>}
    </div>
  );
}

export function ColorInput({
  value,
  onChange,
  title,
  "aria-label": ariaLabel,
  shape = "square",
}: {
  value: string;
  onChange: (hex: string) => void;
  title?: string;
  "aria-label"?: string;
  shape?: "circle" | "square";
}) {
  const row = useRowLabel();
  const safe = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#000000";
  return (
    <ColorPicker value={safe} onChange={(c) => onChange(c.toString("hex"))}>
      <ColorPicker.Trigger className="shrink-0" aria-label={ariaLabel ?? title ?? row ?? "Choose colour"} data-tip={title}>
        <ColorSwatch color={safe} shape={shape} size="sm" />
      </ColorPicker.Trigger>
      <ColorPicker.Popover className="gap-2 p-2.5">
        <ColorArea colorSpace="hsb" xChannel="saturation" yChannel="brightness" className="h-36 w-full">
          <ColorArea.Thumb />
        </ColorArea>
        <ColorSlider colorSpace="hsb" channel="hue" className="w-full">
          <ColorSlider.Track>
            <ColorSlider.Thumb />
          </ColorSlider.Track>
        </ColorSlider>
        <ColorField aria-label="Hex colour">
          <ColorField.Group fullWidth>
            <ColorField.Input />
          </ColorField.Group>
        </ColorField>
      </ColorPicker.Popover>
    </ColorPicker>
  );
}

export function PatternInput({
  value,
  onChange,
  placeholder,
  unit,
  parse,
  format,
}: {
  value: number[] | undefined;
  onChange: (v: number[]) => void;
  placeholder?: string;
  unit?: string;
  parse: (text: string) => number[];
  format: (v: number[] | undefined) => string;
}) {
  const [text, setText] = useState(format(value));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setText(format(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(value), focus]);
  const commit = (t: string) => {
    const v = parse(t);
    if (JSON.stringify(v) !== JSON.stringify(value ?? [])) onChange(v);
    setText(format(v));
  };
  const inputProps = {
    value: text,
    placeholder,
    onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
      setFocus(true);
      const el = e.currentTarget;
      requestAnimationFrame(() => {
        if (document.activeElement === el) el.select();
      });
    },
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
      setFocus(false);
      commit(e.currentTarget.value);
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setText(e.target.value),
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
    },
  };
  if (!unit) return <HeroInput fullWidth className="min-w-0" {...inputProps} />;
  return (
    <InputGroup fullWidth className="min-w-0">
      <InputGroup.Input className="min-w-0" {...inputProps} />
      <InputGroup.Suffix className="text-xs text-muted">{unit}</InputGroup.Suffix>
    </InputGroup>
  );
}
