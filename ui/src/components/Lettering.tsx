import { Check, FontCase as ALargeSmall, LinkSlash as Unlink, Magnifier as Search, Text as Type, TextAlignCenter as AlignCenter, TextAlignJustify as AlignJustify, TextAlignLeft as AlignLeft, TextAlignRight as AlignRight, Xmark as X } from "@gravity-ui/icons";
import { LetterSpacing, TextArc } from "../icons/stitch";
import { useEffect, useMemo, useRef, useState } from "react";
import * as opentype from "opentype.js";
import {
  embroideryFonts,
  embroideryIndex,
  fontKind,
  fontLabel,
  fontSetList,
  loadFont,
  setOutlineFonts,
  type EmbroideryFont,
  type FontEntry,
  type FontSet,
  type OutlineFont,
} from "../lib/fonts";
import { objectBoundsCached, unionBoxes } from "../lib/geometry";
import { members, sizeForFont, startSize, type TextSpec, type TextStyle } from "../lib/text";
import { lockedToast, selectedTextGroup, textLocked, updateText } from "../lib/textOps";
import { threadSlot, type ThreadSlot } from "../lib/textSettle";
import { googleFontList } from "../lib/googleFonts";
import { useStore } from "../store";
import type { FillParams } from "../types";
import { Dialog, Num, Row, Section, Seg, Slider, Toggle, SelectBox, Btn, TextArea, TextInput } from "./ui";
import { BatchSection, FontSection, VARIANT_LABELS } from "./LetteringTools";
import { TransformPanel } from "./TransformPanel";
import { NeedlePicker } from "./NeedlePicker";
import { CommandsSection } from "./CommandsSection";
import { ElementInfoSection } from "./ElementInfo";
import { safeSetItem, storedItem } from "../lib/storage";
import { cssToken } from "../lib/cssToken";

/** Reactive spec of a lettering group. */
export function useTextSpec(group: string | null): TextSpec | null {
  return useStore((s) => (group ? (s.doc.objects.find((o) => o.text?.group === group)?.text ?? null) : null));
}

/** Reactive "is the selection one lettering?" */
export function useSelectedTextGroup(): string | null {
  useStore((s) => s.selection);
  useStore((s) => s.doc);
  return selectedTextGroup();
}

/** The loaded embroidery font of a key (null while loading or for outline fonts). */
function useEmbroideryFont(key: string | undefined): EmbroideryFont | null {
  const [font, setFont] = useState<EmbroideryFont | null>(null);
  useEffect(() => {
    let live = true;
    setFont(null);
    if (key && fontKind(key) === "embroidery")
      loadFont(key)
        .then((f) => {
          if (live && f.kind === "embroidery") setFont(f);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
  return font;
}

/** The loaded outline font of a key (null while loading or for embroidery fonts). */
function useOutlineFont(key: string | undefined): OutlineFont | null {
  const [font, setFont] = useState<OutlineFont | null>(null);
  useEffect(() => {
    let live = true;
    setFont(null);
    if (key && fontKind(key) === "outline")
      loadFont(key)
        .then((f) => {
          if (live && f.kind === "outline") setFont(f);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
  return font;
}

/** Outline fonts: weight along a variable font's wght axis, or the family's installed faces. */
function OutlineWeight({ group, spec, font }: { group: string; spec: TextSpec; font: OutlineFont | null }) {
  if (!font) return null;
  const ax = font.weightAxis;
  if (ax) {
    const value = Math.max(ax.min, Math.min(ax.max, Number.isFinite(spec.weight) ? spec.weight! : ax.def));
    return (
      <Row label="Weight" title={`Weight of the letters along this font's weight axis (${ax.min}–${ax.max})`}>
        <Slider min={ax.min} max={ax.max} step={1} digits={0} value={value} onChange={(v) => updateText(group, { weight: v })} />
      </Row>
    );
  }
  const faces = font.faces;
  if (faces && faces.length > 1) {
    const cur = faces.find((f) => f.key === spec.font) ?? faces.reduce((a, b) => (Math.abs(a.weight - 400) <= Math.abs(b.weight - 400) ? a : b), faces[0]);
    return (
      <Row label="Weight" title="Choose a weight of this font family installed in the app">
        <SelectBox value={cur.key} onChange={(e) => updateText(group, { font: e.target.value, weight: undefined })}>
          {faces.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
        </SelectBox>
      </Row>
    );
  }
  return (
    <Row label="Weight" title="This font has one weight only, so there is no other weight to pick">
      <span className="p-0 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Single weight</span>
    </Row>
  );
}

const STYLES: { id: TextStyle; label: string; title: string }[] = [
  { id: "fill", label: "Fill", title: "Tatami fill — staggered rows of stitches across each letter (best for larger lettering)" },
  { id: "border", label: "Satin edge", title: "Satin column stitched around every letter outline" },
  { id: "fillBorder", label: "Fill + edge", title: "Tatami fill finished with a crisp satin border on top" },
  { id: "outline", label: "Outline", title: "Triple running stitch outline for a light, hand-stitched look" },
];

const FILL_NAMES: Partial<Record<FillParams["method"], string>> = {
  tatami: "Tatami",
  cross: "Cross stitch",
  contour: "Contour",
  spiral: "Spiral",
  meander: "Meander",
  circular: "Circular",
  guided: "Guided",
  radial: "Radial",
  stipple: "Stipple",
  curved: "Curved",
};
const LETTER_FILLS: FillParams["method"][] = ["tatami", "cross", "contour", "meander", "curved"];

/** Embroidery fonts: the letters' fill — the font's own by default. */
function LetterFill({ group, spec, fontFill, fontScales }: { group: string; spec: TextSpec; fontFill?: FillParams["method"]; fontScales?: boolean }) {
  if (!fontFill) return null;
  const cur = spec.fill ?? "font";
  const crosses = (cur === "font" && fontFill === "cross") || cur === "cross";
  // unset: as the font says (Ink/Stitch scale_cross_stitch_pattern)
  const grow = spec.crossScale ?? !!fontScales;
  return (
    <>
      <Row label="Fill" title="Fill pattern for the filled areas of these letters — keep the font's own fill or switch to another">
        <SelectBox value={cur} onChange={(e) => updateText(group, { fill: e.target.value as TextSpec["fill"] })}>
          <option value="font">Font's own · {FILL_NAMES[fontFill] ?? fontFill}</option>
          {LETTER_FILLS.filter((m) => m !== fontFill).map((m) => (
            <option key={m} value={m}>
              {FILL_NAMES[m]}
            </option>
          ))}
        </SelectBox>
      </Row>
      {crosses && cur === "font" && (
        <Row
          label="Crosses"
          title={`Keep the font's cross size (bigger letters get more crosses) or scale the crosses with the letters · This font's default: ${fontScales ? "Grow with letters" : "Font size"}`}
        >
          <Seg
            value={!!grow}
            options={
              [
                [false, "Font size", "Keep the font's designed cross size — bigger letters use more crosses"],
                [true, "Grow with letters", "Scale crosses proportionally with letter size — preserves the exact pattern at any size"],
              ] as const
            }
            onChange={(v) => updateText(group, { crossScale: v })}
          />
        </Row>
      )}
    </>
  );
}

function FontButton({ spec }: { spec: TextSpec }) {
  const [, rerender] = useState(0);
  useEffect(() => {
    embroideryIndex()
      .then(() => rerender((n) => n + 1))
      .catch(() => {});
  }, []);
  return (
    <Btn size="small" className="justify-between gap-1" title="Choose an embroidery or outline font" onClick={() => useStore.getState().setDialog("fonts")}>
      <Type width={13} height={13} />
      <span>{fontLabel(spec.font)}</span>
      {fontKind(spec.font) === "embroidery" && (
        <span className="rounded-[var(--r-full)] bg-default px-1.5 py-0.5 text-xs font-medium" title="Pre-digitized embroidery font — each letter already has satin columns and underlay">
          stitched
        </span>
      )}
    </Btn>
  );
}

function AlignSeg({ spec, group }: { spec: TextSpec; group: string }) {
  const icons = { left: <AlignLeft width={13} height={13} />, center: <AlignCenter width={13} height={13} />, right: <AlignRight width={13} height={13} />, block: <AlignJustify width={13} height={13} /> };
  const titles = {
    left: "Align text to the left",
    center: "Centre text horizontally",
    right: "Align text to the right",
    block: "Block justify — spread every line to match the width of the longest line",
  };
  const block = spec.align === "block" || spec.align === "blockLetters";
  return (
    <Seg
      value={block ? "block" : spec.align}
      onChange={(v) => {
        if (v === "block" && block) return;
        updateText(group, { align: v });
      }}
      label="Alignment"
      options={(["left", "center", "right", "block"] as const).map((a) => [a, icons[a], titles[a]] as const)}
    />
  );
}

/** Context bar for a selected lettering. */
export function TextBar({ group }: { group: string }) {
  const spec = useTextSpec(group);
  if (!spec) return null;
  const outline = fontKind(spec.font) === "outline";
  return (
    <div className="flex min-h-[calc(var(--sp-unit)*11)] items-center gap-2.5 bg-transparent px-3.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
      <span className="flex min-w-0 max-w-[calc(var(--sp-unit)*55)] items-center gap-2 font-semibold text-[var(--text)] max-[480px]:max-w-[calc(var(--sp-unit)*30)]">
        <Type width={14} height={14} />
        <span className="truncate">“{spec.content.split("\n")[0]}”</span>
      </span>
      <FontButton spec={spec} />
      <label className="inline-flex h-[calc(var(--sp-unit)*6.5)] items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-[var(--muted)] [&_input]:w-[calc(var(--sp-unit)*13)] [&_input]:border-0 [&_input]:bg-transparent [&_input]:p-0 [&_input]:text-right [&_input]:tabular-nums [&_input]:text-[var(--text)]" title="Capital-letter height in millimetres">
        <ALargeSmall width={14} height={14} />
        <span className="sr-only">Capital-letter height</span>
        <Num value={spec.size} unit="mm" step={0.5} min={2} max={200} onChange={(v) => updateText(group, { size: v })} />
      </label>
      {outline && (
        <Seg
          value={spec.style}
          onChange={(v) => updateText(group, { style: v as TextStyle })}
          label="Outline style"
          options={STYLES.map((s) => [s.id, s.label, s.title] as const)}
        />
      )}
      <AlignSeg spec={spec} group={group} />
      <label className="inline-flex h-[calc(var(--sp-unit)*6.5)] items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-[var(--muted)] [&_input]:w-[calc(var(--sp-unit)*13)] [&_input]:border-0 [&_input]:bg-transparent [&_input]:p-0 [&_input]:text-right [&_input]:tabular-nums [&_input]:text-[var(--text)]" title="Arc (bend) — positive arches upward, negative dips downward">
        <TextArc width={13} height={13} />
        <span className="sr-only">Arc</span>
        <Num value={spec.arc} unit="°" step={5} min={-330} max={330} digits={0} onChange={(v) => updateText(group, { arc: v })} />
      </label>
      <label className="inline-flex h-[calc(var(--sp-unit)*6.5)] items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-[var(--muted)] [&_input]:w-[calc(var(--sp-unit)*13)] [&_input]:border-0 [&_input]:bg-transparent [&_input]:p-0 [&_input]:text-right [&_input]:tabular-nums [&_input]:text-[var(--text)]" title="Extra horizontal space between letters in millimetres">
        <LetterSpacing width={13} height={13} />
        <span className="sr-only">Letter spacing</span>
        <Num value={spec.letterSpacing} unit="mm" step={0.1} min={-10} max={50} onChange={(v) => updateText(group, { letterSpacing: v })} />
      </label>
      <Btn size="small" title="Edit this text directly on the canvas" onClick={() => useStore.getState().set({ editingText: group })}>
        Edit text
      </Btn>
    </div>
  );
}

/** Properties panel section for a selected lettering. */
export function TextProperties({ group }: { group: string }) {
  const spec = useTextSpec(group);
  const doc = useStore((s) => s.doc);
  const [draft, setDraft] = useState(spec?.content ?? "");
  const typing = useRef(false);
  const emb = useEmbroideryFont(spec?.font);
  const outlineFont = useOutlineFont(spec?.font);
  const fontFill = useStore((s) => s.doc.objects.find((o) => o.text?.group === group)?.text?.fontFill);
  useEffect(() => {
    if (!typing.current) setDraft(spec?.content ?? "");
  }, [spec?.content]);
  if (!spec) return null;
  const outline = fontKind(spec.font) === "outline";
  // the character objects of this lettering (transform, commands and info act on all of them)
  const groupObjects = doc.objects.filter((o) => o.text?.group === group);
  // the lettering's thread slots (main, edge or each font colour) for the needle board
  const slots = new Map<ThreadSlot, typeof groupObjects>();
  for (const o of groupObjects) {
    if (!o.text) continue;
    const slot = threadSlot(o.text);
    slots.set(slot, [...(slots.get(slot) ?? []), o]);
  }
  const slotOrder = (s: ThreadSlot) => (typeof s === "number" ? s : s === "thread" ? 100 : 101);
  const threadSlots = [...slots].sort(([a], [b]) => slotOrder(a) - slotOrder(b));
  const slotLabel = (s: ThreadSlot, multiple = false) =>
    typeof s === "number" ? `Colour ${s + 1}` : s === "borderThread" ? "Edge colour" : multiple ? "Main colour" : "Colour";
  const live = (patch: Partial<TextSpec>) => {
    // locked: refused before an (empty) undo step is taken
    if (textLocked(group)) return lockedToast();
    if (!typing.current) {
      useStore.getState().checkpoint();
      typing.current = true;
    }
    updateText(group, patch, true);
  };
  const range = emb ? [emb.size * emb.minScale, emb.size * emb.maxScale] : null;
  const outOfRange = !!range && range[1] > range[0] && (spec.size < range[0] * 0.98 || spec.size > range[1] * 1.02);
  const count = members(doc.objects, group).length;
  return (
    <div className="px-3 pt-2.5 pb-5">
      <div className="flex items-center gap-2 pt-0.5 pb-2 text-[length:var(--fs-md)] font-semibold">
        <Type width={15} height={15} />
        <span className="min-w-0 flex-1">Lettering</span>
        <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">
          {count} object{count === 1 ? "" : "s"}
        </span>
      </div>
      <Section title="Text">
        <TextArea
          aria-label="Lettering text"
          placeholder="Type text…"
          style={{ width: "100%", height: "calc(var(--sp-unit) * 16)", fontSize: "var(--fs-lg)"}}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (e.target.value.trim()) live({ content: e.target.value });
          }}
          onBlur={() => {
            typing.current = false;
            setDraft(spec.content);
          }}
        />
        <Row label="Font" title="Choose a pre-digitized embroidery font or an outline font">
          <FontButton spec={spec} />
        </Row>
        {outline && <OutlineWeight group={group} spec={spec} font={outlineFont} />}
        <Row label="Cap height" title="Capital-letter height in millimetres — stay within an embroidery font's recommended range for clean stitches">
          <Slider min={3} max={80} step={0.5} unit="mm" value={spec.size} onChange={(v) => updateText(group, { size: v })} />
        </Row>
        <Row label="Letter spacing" title="Extra horizontal space between letters in millimetres — negative pulls letters closer, positive spreads them out">
          <Slider min={-3} max={10} step={0.1} unit="mm" value={spec.letterSpacing} onChange={(v) => updateText(group, { letterSpacing: v })} />
        </Row>
        <Row label="Word spacing" title="Extra space between words in millimetres">
          <Slider min={-5} max={20} step={0.1} unit="mm" value={spec.wordSpacing ?? 0} onChange={(v) => updateText(group, { wordSpacing: v })} />
        </Row>
        <Row label="Line spacing" title="Line height as a multiple of capital-letter height — higher values add more space between lines">
          <Slider min={0.6} max={2.5} step={0.05} unit="×" value={spec.lineSpacing} onChange={(v) => updateText(group, { lineSpacing: v })} />
        </Row>
        <Row label="Align" title="Horizontal alignment for multi-line text">
          <AlignSeg spec={spec} group={group} />
        </Row>
        {(spec.align === "block" || spec.align === "blockLetters") && (
          <Row
            label="One-word lines"
            title="Block alignment widens spaces between words — choose whether single-word lines keep normal spacing or spread their letters"
          >
            <Seg
              value={spec.align}
              options={
                [
                  ["block", "Keep", "Keep normal letter spacing on lines with only one word"],
                  ["blockLetters", "Spread letters", "Spread the letters across the full line width on single-word lines"],
                ] as const
              }
              onChange={(v) => updateText(group, { align: v })}
            />
          </Row>
        )}
      </Section>
      {spec.path && (
        <Section title="On a path">
          <Row label="Place" className="row-seg" title="Where the text sits along the path">
            <Seg
              full
              value={spec.pathAlign ?? "center"}
              options={
                [
                  ["start", "Start", "Start the text at the beginning of the path"],
                  ["center", "Centre", "Centre the text along the path"],
                  ["end", "End", "Align the end of the text with the end of the path"],
                  ["stretch", "Stretch", "Spread letters evenly from the start to the end of the path"],
                ] as const
              }
              onChange={(v) => updateText(group, { pathAlign: v })}
            />
          </Row>
          <Row label="Side" title="Place letters above the path or below it (running in the opposite direction)">
            <Seg
              value={!!spec.pathFlip}
              options={
                [
                  [false, "Above", "Place letters on top of the path"],
                  [true, "Below", "Place letters underneath the path"],
                ] as const
              }
              onChange={(v) => updateText(group, { pathFlip: v })}
            />
          </Row>
          <Btn
            variant="subtle"
            size="small"
            onClick={() => updateText(group, { path: undefined })}
            title="Detach text from the path and return to a straight line"
          >
            Off the path
          </Btn>
        </Section>
      )}
      <Section title="Shape">
        <Row label="Arc" title="Bend the text along a circle — positive arches upward, negative dips downward">
          <Slider min={-330} max={330} step={1} digits={0} unit="°" value={spec.arc} onChange={(v) => updateText(group, { arc: v })} />
        </Row>
        <Row label="Rotation" title="Rotate the entire lettering block in degrees">
          <Num value={spec.rotation} unit="°" step={5} digits={1} onChange={(v) => updateText(group, { rotation: v })} />
        </Row>
      </Section>
      <Section title="Stitches">
        {outline ? (
          <>
            <Row label="Style" title="How outline font letters are stitched — tatami fill, satin edge, both, or running-stitch outline">
              <SelectBox value={spec.style} onChange={(e) => updateText(group, { style: e.target.value as TextStyle })}>
                {STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </SelectBox>
            </Row>
            {(spec.style === "fill" || spec.style === "fillBorder") && (
              <Row label="Fill angle" title="Angle of the tatami fill stitch rows inside the letters (in degrees)">
                <Slider min={-90} max={90} step={1} digits={0} unit="°" value={spec.fillAngle} onChange={(v) => updateText(group, { fillAngle: v })} />
              </Row>
            )}
            {(spec.style === "border" || spec.style === "fillBorder") && (
              <Row
                label="Edge width"
                title="Width of the satin border around each letter in millimetres — wider edges are bolder but can close up small letters"
              >
                <Slider min={0.5} max={4} step={0.1} unit="mm" value={spec.borderWidth} onChange={(v) => updateText(group, { borderWidth: v })} />
              </Row>
            )}
            <Row
              label="Letters"
              title="Whole shape stitches all letters as one merged shape. Each letter stitches the letters one by one in reading order, so crossing script letters overlap like an embroidery font — also kept after Convert to shapes and Add an outline / Add a fill"
            >
              <Seg
                value={!!spec.perLetter}
                options={
                  [
                    [false, "Whole shape", "Stitch the whole line as one merged shape"],
                    [true, "Each letter", "Stitch each letter on its own, in reading order, so overlapping letters cross"],
                  ] as const
                }
                onChange={(v) => updateText(group, { perLetter: v ? true : undefined })}
              />
            </Row>
          </>
        ) : (
          <>
            <LetterFill group={group} spec={spec} fontFill={fontFill} fontScales={emb?.scaleCrossStitch} />
            {emb && emb.variants.length > 1 && (
              <Row label="Direction" title="Stitching direction for fonts digitized in more than one direction">
                <Seg
                  value={spec.variant && emb.variants.includes(spec.variant) ? spec.variant : emb.variant}
                  onChange={(v) => updateText(group, { variant: v === emb.variant ? undefined : v })}
                  label="Stitching direction"
                  options={emb.variants.map((v) => [v, VARIANT_LABELS[v]?.arrow ?? v, `${VARIANT_LABELS[v]?.name ?? v}${v === emb.variant ? " (font default)" : ""}`] as const)}
                />
              </Row>
            )}
            <Row
              label="Back and forth"
              title={
                emb && !emb.reversible
                  ? "This font is digitized to stitch in one direction only, so alternating lines cannot be reversed"
                  : "Stitch every second line in reverse so each line starts where the previous one ended — reduces jump stitches"
              }
            >
              {emb && !emb.reversible ? (
                <span className="p-0 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
                  Not for this font
                </span>
              ) : (
                <Toggle on={!!spec.backAndForth} onChange={(v) => updateText(group, { backAndForth: v })} />
              )}
            </Row>
            <Row label="Trims" className="row-seg" title="Add thread trims after every letter, word or line — trims already built into the font are always kept">
              <Seg
                full
                value={spec.trims ?? "never"}
                options={
                  [
                    ["never", "None", "No extra trims added — trims already built into the font are always kept"],
                    ["letter", "Letters", "Trim thread after every letter — cleaner back, slower sew-out"],
                    ["word", "Words", "Trim thread between words — hides long jumps across spaces"],
                    ["line", "Lines", "Trim thread at the end of each line"],
                  ] as const
                }
                onChange={(v) => updateText(group, { trims: v })}
              />
            </Row>
            <p className={`px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] ${outOfRange ? "font-semibold text-[var(--warning-text)]" : "text-[var(--muted)]"}`}>
              Pre-digitized embroidery font — every letter already carries its own satin columns and underlay.
              {range &&
                (range[1] > range[0]
                  ? ` Designed for ${range[0].toFixed(0)}–${range[1].toFixed(0)} mm${outOfRange ? " — outside this range stitches get too dense or too loose." : "."}`
                  : ` Designed for ${range[0].toFixed(0)} mm.`)}
            </p>
          </>
        )}
        {!outline && <FontSection spec={spec} font={emb} />}
        {!outline && emb?.sortable && (
          <Row
            label="Colour order"
            className="row-seg"
            title="Sew the font's colours in turn across the whole text, each line or each word — reduces colour changes at the machine"
          >
            <Seg
              full
              value={spec.colorSort ?? "off"}
              options={
                [
                  ["off", "As drawn", "Sew each letter's colours in reading order"],
                  ["all", "Text", "Group each colour across the entire text — fewest colour changes"],
                  ["line", "Line", "Group colours within each line"],
                  ["word", "Word", "Group colours within each word"],
                ] as const
              }
              onChange={(v) => updateText(group, { colorSort: v })}
            />
          </Row>
        )}
      </Section>
      {threadSlots.length > 0 && (
        <Section title="Needle">
          {threadSlots.length > 1 ? (
            threadSlots.map(([slot, objs]) => (
              <div key={String(slot)} className="[&+&]:mt-2 [&+&]:border-t [&+&]:border-[var(--border)] [&+&]:pt-2">
                <div className="mb-1 text-[length:var(--fs-sm)] text-[var(--muted)]">{slotLabel(slot, true)}</div>
                <NeedlePicker objects={objs} />
              </div>
            ))
          ) : (
            <NeedlePicker objects={threadSlots[0][1]} subject="this lettering" />
          )}
        </Section>
      )}
      <BatchSection group={group} spec={spec} />
      <Section title="Transform" defaultOpen={false}>
        <TransformPanel objects={groupObjects} />
      </Section>
      <CommandsSection objects={groupObjects} />
      <ElementInfoSection ids={groupObjects.map((o) => o.id)} />
      <div style={{ display: "flex", gap: "var(--sp-1-5)", marginTop: "var(--sp-2-5)"}}>
        <Btn size="small" title="Edit this text directly on the canvas" onClick={() => useStore.getState().set({ editingText: group })}>
          Edit on canvas
        </Btn>
        <Btn
          variant="subtle"
          size="small"
          title="Turn letters into ordinary stitch objects — no longer editable as text (Undo restores it). For overlapping script letters, set Letters to Each letter first"
          onClick={() =>
            useStore.getState().commit((d) => ({ ...d, objects: d.objects.map((o) => (o.text?.group === group ? { ...o, text: undefined } : o)) }))
          }
        >
          <Unlink width={12} height={12} /> Convert to shapes
        </Btn>
      </div>
    </div>
  );
}

/** Floating editor that appears under a lettering while typing. */
export function TextEditorOverlay() {
  const group = useStore((s) => s.editingText);
  const doc = useStore((s) => s.doc);
  const view = useStore((s) => s.view);
  const ref = useRef<HTMLTextAreaElement>(null);
  const spec = useTextSpec(group);
  const [value, setValue] = useState(spec?.content ?? "");
  const started = useRef(false);
  useEffect(() => {
    // a locked lettering can't be edited (double-click on the canvas or in Layers)
    if (group && textLocked(group)) {
      lockedToast();
      useStore.getState().set({ editingText: null });
      return;
    }
    setValue(spec?.content ?? "");
    started.current = false;
    setTimeout(() => {
      ref.current?.focus();
      ref.current?.select();
    }, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group]);
  if (!group || !spec) return null;
  const box = unionBoxes(members(doc.objects, group).map(objectBoundsCached)) ?? { x: spec.anchor[0], y: spec.anchor[1], w: 0, h: 0 };
  const left = view.ox + (box.x + box.w / 2) * view.scale;
  const top = view.oy + (box.y + box.h) * view.scale + 12;
  const close = () => {
    const s = useStore.getState();
    if (!value.trim() && !textLocked(group)) {
      // emptied text removes the lettering (not a locked one)
      s.commit((d) => ({ ...d, objects: d.objects.filter((o) => o.text?.group !== group) }));
    }
    s.set({ editingText: null });
  };
  return (
    <div className="pointer-events-auto absolute z-[var(--z-float)] flex -translate-x-1/2 flex-col items-center gap-1" style={{ left, top}} onPointerDown={(e) => e.stopPropagation()}>
      <TextArea
        ref={ref}
        className="min-w-[calc(var(--sp-unit)*55)] max-w-[calc(var(--sp-unit)*105)] resize-none rounded-[var(--r-lg)] border-[1.5px] border-[var(--select)] bg-[var(--bg-3)] px-2.5 py-2 text-center text-[length:var(--fs-xl)] font-medium leading-[var(--lh-ui)] text-[var(--text)] shadow-[var(--shadow)]"
        aria-label="Edit lettering text"
        value={value}
        rows={Math.min(6, value.split("\n").length)}
        placeholder="Type text…"
        onChange={(e) => {
          setValue(e.target.value);
          if (!e.target.value.trim()) return;
          if (!started.current) {
            useStore.getState().checkpoint();
            started.current = true;
          }
          updateText(group, { content: e.target.value }, true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
            e.preventDefault();
            close();
          }
          e.stopPropagation();
        }}
        onBlur={close}
      />
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[var(--r-full)] border border-[var(--border)] bg-[var(--bg-3)] px-2 py-0.5 text-[length:var(--fs-xs)] text-[var(--muted)]">
        <Check width={11} height={11} /> Esc or click outside to finish · Enter for a new line
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Font picker

function OutlinePreview({ entry, text }: { entry: FontEntry; text: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // the folder holds hundreds of fonts: a preview is read when its card comes
  // into view, not all of them when the list opens
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        io.disconnect();
        setSeen(true);
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!seen) return;
    let cancel = false;
    loadFont(entry.key)
      .then((f) => {
        if (cancel || f.kind !== "outline" || !ref.current) return;
        const c = ref.current;
        const dpr = window.devicePixelRatio || 1;
        c.width = 420 * dpr;
        c.height = 124 * dpr;
        const g = c.getContext("2d")!;
        g.clearRect(0, 0, c.width, c.height);
        const size = 72 * dpr;
        const w = f.font.getAdvanceWidth(text, size);
        const k = Math.min(1, (c.width - 32 * dpr) / w);
        const p = (f.font as opentype.Font).getPath(text, 16 * dpr, 94 * dpr, size * k);
        p.fill = cssToken("--specimen-ink", "#222");
        p.draw(g);
      })
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, [seen, entry.key, text]);
  return <canvas ref={ref} className="block h-[calc(var(--sp-unit)*31)] w-full [[data-theme=dark]_&]:invert [[data-theme=dark]_&]:hue-rotate-180 max-[860px]:h-11" />;
}

export function FontPickerDialog({ onClose }: { onClose: () => void }) {
  const group = selectedTextGroup();
  const spec = useTextSpec(group);
  const current = spec?.font;
  const sample = (spec?.content.split("\n")[0] || "Yes").slice(0, 16);
  const [tab, setTab] = useState("");
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  // the Google collection alone holds nearly 2000 families: draw the first
  // cards at once, the rest on demand, so the dialog opens at once
  const [shown, setShown] = useState(48);
  useEffect(() => setShown(48), [tab, query, tag]);
  // one tab per font folder in the app (public/fonts/sets.json): Windows,
  // Google, Ink/Stitch, Custom, and any folder added there later
  const [sets, setSets] = useState<{ set: FontSet; fonts: FontEntry[] }[] | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const out: { set: FontSet; fonts: FontEntry[] }[] = [];
      for (const set of await fontSetList()) {
        const fonts =
          set.kind === "google"
            ? await googleFontList().catch(() => [])
            : set.kind === "embroidery"
              ? await embroideryFonts().catch(() => [])
              : await setOutlineFonts(set);
        out.push({ set, fonts });
      }
      if (live) setSets(out);
    })();
    return () => {
      live = false;
    };
  }, []);
  // open on the folder of the font the lettering uses now, else the first
  useEffect(() => {
    if (!sets?.length || tab) return;
    const hit = current ? sets.find((s) => s.fonts.some((f) => f.key === current)) : undefined;
    setTab((hit ?? sets[0]).set.id);
  }, [sets, current, tab]);
  const active = sets?.find((s) => s.set.id === tab) ?? sets?.[0] ?? null;
  const library = useMemo(() => active?.fonts ?? [], [active]);
  const embroidery = active?.set.kind === "embroidery";
  // the most common keywords as quick filters
  const tags = useMemo(() => {
    if (!embroidery) return [];
    const n = new Map<string, number>();
    for (const f of library) for (const k of f.keywords ?? []) n.set(k, (n.get(k) ?? 0) + 1);
    return [...n.entries()]
      .filter(([, c]) => c >= 3)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 18)
      .map(([k]) => k);
  }, [library, embroidery]);
  const list = useMemo(() => {
    let all = library;
    if (embroidery && tag) all = all.filter((f) => f.keywords?.includes(tag));
    const q = query.trim().toLowerCase();
    return q
      ? all.filter(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            f.description?.toLowerCase().includes(q) ||
            f.keywords?.some((k) => k.toLowerCase().includes(q)) ||
            f.original?.toLowerCase().includes(q),
        )
      : all;
  }, [library, embroidery, query, tag]);

  const choose = async (key: string) => {
    if (group) {
      useStore.getState().toast(`Loading ${fontLabel(key)}…`);
      // Ink/Stitch keeps the scale, within the new font's range
      const [to, from] = await Promise.all([loadFont(key).catch(() => null), spec ? loadFont(spec.font).catch(() => null) : null]);
      const size = to && spec ? sizeForFont(spec.size, from, to) : undefined;
      await updateText(group, { font: key, ...(size !== undefined && size !== spec?.size ? { size } : {}) });
    } else {
      // new text starts at the font's own size
      let d: Record<string, unknown> = {};
      try {
        d = JSON.parse(storedItem("yes.textDefaults") ?? "{}");
      } catch {
        /* unreadable: start afresh */
      }
      const to = await loadFont(key).catch(() => null);
      safeSetItem("yes.textDefaults", JSON.stringify({ ...d, font: key, ...(to?.kind === "embroidery" ? { size: startSize(to) } : {}) }));
      useStore.getState().toast(`${fontLabel(key)} will be used for new text`);
    }
    onClose();
  };
  return (
    <Dialog
      live
      xwide
      className="sm:max-h-[92vh]"
      title="Fonts"
      onClose={onClose}
      footer={
        <>
          <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Every font is in the app's own fonts folder.</span>
          <div className="min-w-0 flex-1" />
          <Btn onClick={onClose}>Close</Btn>
        </>
      }
    >
      <div className="flex flex-col gap-2 max-[860px]:sticky max-[860px]:top-0 max-[860px]:z-[2] max-[860px]:border-b max-[860px]:border-[var(--border)] max-[860px]:bg-[var(--panel)] max-[860px]:px-3 max-[860px]:py-2.5">
        <div className="flex flex-wrap items-center gap-2.5 max-[860px]:flex-nowrap max-[860px]:flex-col max-[860px]:items-stretch max-[860px]:gap-2">
          {sets === null ? (
            <span className="text-[length:var(--fs-sm)] text-[var(--muted)]">Loading fonts…</span>
          ) : (
            <Seg
              value={active?.set.id ?? null}
              onChange={(v) => setTab(v)}
              label="Font collection"
              options={sets.map(({ set, fonts }) => [set.id, `${set.name}${fonts.length ? ` (${fonts.length})` : ""}`, `The fonts in ${set.base}`] as const)}
            />
          )}
          <div className="flex h-[calc(var(--sp-unit)*6.5)] flex-1 items-center gap-1.5 rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-3)] py-0 pr-1 pl-2 text-[var(--muted)] focus-within:border-[var(--select)] max-[860px]:h-10 max-[860px]:w-full max-[860px]:flex-none">
            <Search width={13} height={13} />
            <TextInput
              className="w-full text-left"
              value={query}
              aria-label="Search fonts"
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search fonts"
            />
            {query && (
              <Btn type="button" variant="subtle" size="small" iconOnly aria-label="Clear the font search" title="Clear the search" onClick={() => setQuery("")}>
                <X width={13} height={13} />
              </Btn>
            )}
          </div>
        </div>
      </div>
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)] max-[860px]:hidden" style={{ padding: "var(--sp-1-5) var(--sp-0-5)"}}>
        {embroidery
          ? "Hand-digitized embroidery fonts with built-in satin columns and underlay — cleanest stitch quality within their designed size range. Each font carries its own licence (Help ▸ Licences)."
          : active?.set.kind === "google"
            ? "The Google Fonts collection, each family shown in its own lettering, stitched as an outline font. Every family is in the app's fonts folder. Each comes with a free licence (SIL Open Font License or Apache 2.0)."
            : "Vector fonts stitched automatically as fill, satin edge, fill + edge or outline — they scale freely to any size, though embroidery fonts usually sew cleaner at small sizes. These come from the app's own fonts folder, so they are always here."}
      </p>
      {embroidery && tags.length > 0 && (
        <div className="flex flex-wrap gap-1 px-0.5 pb-2 max-[860px]:flex-nowrap max-[860px]:overflow-x-auto max-[860px]:px-3 max-[860px]:py-2 max-[860px]:[scrollbar-width:none] max-[860px]:[&::-webkit-scrollbar]:hidden">
          {tags.map((t) => (
            <Btn key={t} variant={tag === t ? "primary" : "secondary"} size="small" className="rounded-[var(--r-full)]" onClick={() => setTag(tag === t ? null : t)}>
              {t}
            </Btn>
          ))}
        </div>
      )}
      <div className="grid max-h-[72vh] grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3 overflow-auto p-0.5 max-[860px]:max-h-none max-[860px]:grid-cols-2 max-[860px]:gap-2 max-[860px]:overflow-visible max-[860px]:px-3 max-[860px]:pt-2.5 max-[860px]:pb-4 max-[300px]:grid-cols-1">
        {list.slice(0, shown).map((f) => (
          <Btn
            key={f.key}
            variant={f.key === current ? "primary" : "secondary"}
            size="large"
            className="flex h-auto min-w-0 max-w-full flex-col items-stretch gap-1 rounded-[var(--r-lg)] border border-[var(--border)] p-2 text-left text-[var(--text)] hover:border-[var(--border-strong)] max-[860px]:gap-0.5 max-[860px]:rounded-[var(--r-md)]"
            onClick={() => choose(f.key)}
            title={[f.description, f.original && `Based on ${f.original}`, f.license].filter(Boolean).join("\n") || f.name}
          >
            <div className="flex h-[calc(var(--sp-unit)*34)] w-full items-center justify-center overflow-hidden rounded-[var(--r-md)] bg-[var(--paper)] text-[var(--paper-text)] max-[860px]:h-11 max-[860px]:rounded-[var(--r-sm)]">
              {f.kind === "embroidery" && f.preview ? (
                <img src={f.preview} alt="" loading="lazy" className="max-h-[calc(var(--sp-unit)*33)] max-w-full object-contain [[data-theme=dark]_&]:invert-[.9] max-[860px]:max-h-11" />
              ) : f.kind === "embroidery" ? (
                <span style={{ fontSize: "var(--fs-md)", color: "var(--muted)"}}>Embroidery font</span>
              ) : (
                <OutlinePreview entry={f} text={sample} />
              )}
            </div>
            <b className="min-w-0 text-[length:var(--fs-md)] max-[860px]:w-full max-[860px]:max-w-full max-[860px]:truncate max-[860px]:text-[length:var(--fs-sm)]">{f.name}</b>
            {f.description && <span className="line-clamp-2 overflow-hidden text-[length:var(--fs-xs)] text-[var(--muted)] max-[860px]:hidden">{f.description}</span>}
            {f.kind === "embroidery" && !!f.size && (
              <span className="text-[length:var(--fs-xs)] text-[var(--faint)] max-[860px]:text-[length:var(--fs-2xs)]">
                {f.minScale && f.maxScale && f.maxScale > f.minScale
                  ? `${(f.size * f.minScale).toFixed(0)}–${(f.size * f.maxScale).toFixed(0)} mm`
                  : `${f.size.toFixed(0)} mm`}
                {" · "}
                {f.glyphs} character{f.glyphs === 1 ? "" : "s"}
                {f.direction === "rtl" ? " · right-to-left" : ""}
              </span>
            )}
            {f.kind === "embroidery" && f.license && (/\bNC\b/.test(f.license) || /non.?commercial/i.test(f.license)) && (
              <span className="text-[length:var(--fs-xs)] font-semibold text-[var(--warning-text)] max-[860px]:text-[length:var(--fs-2xs)]" title={f.license}>
                Non-commercial licence
              </span>
            )}
          </Btn>
        ))}
        {list.length > shown && (
          <div className="col-span-full flex justify-center py-2">
            <Btn variant="secondary" onClick={() => setShown((n) => n + 120)}>
              Show more fonts ({list.length - shown} left)
            </Btn>
          </div>
        )}
        {!list.length && (
          <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            {sets === null
              ? "Loading the app's fonts…"
              : query || tag
                ? "No fonts match your filter — try another search term or clear the selected tag."
                : `No fonts in this folder yet — put a .ttf or .otf file in ui/public${active?.set.base ?? "/fonts"} and add it to that folder's index.json.`}
          </p>
        )}
      </div>
    </Dialog>
  );
}
