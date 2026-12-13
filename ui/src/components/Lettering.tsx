import { ALargeSmall, AlignCenter, AlignJustify, AlignLeft, AlignRight, Check, Download, Search, Type, Unlink } from "lucide-react";
import { LetterSpacing, TextArc } from "../icons/stitch";
import { useEffect, useMemo, useRef, useState } from "react";
import opentype from "opentype.js";
import {
  BUNDLED_OUTLINE,
  bundledOutline,
  embroideryFonts,
  embroideryIndex,
  fontKind,
  fontLabel,
  importedFonts,
  importFontFile,
  importInkFont,
  lettersToFont,
  loadFont,
  systemFonts,
  systemFontsSupported,
  type EmbroideryFont,
  type FontEntry,
} from "../lib/fonts";
import { objectBoundsCached, unionBoxes } from "../lib/geometry";
import { openFile, openFolder } from "../lib/platform";
import { MACHINE_EXT } from "../lib/actions";
import { members, sizeForFont, startSize, type TextSpec, type TextStyle } from "../lib/text";
import { lockedToast, selectedTextGroup, textLocked, updateText } from "../lib/textOps";
import { onDownloadsChange } from "../lib/downloadStore";
import { downloadGoogleFont, googleFontList, googlePreview } from "../lib/googleFonts";
import { useStore } from "../store";
import type { FillParams } from "../types";
import { Dialog, Num, Row, Section, Seg, Slider, Toggle, SelectBox, Btn, TextArea } from "./ui";
import { BatchSection, FontSection, VARIANT_LABELS } from "./LetteringTools";
import { TransformPanel } from "./TransformPanel";
import { CommandsSection } from "./CommandsSection";
import { ElementInfoSection } from "./ElementInfo";
import { safeSetItem } from "../lib/storage";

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
        <SelectBox style={{ width: "100%" }} value={cur} onChange={(e) => updateText(group, { fill: e.target.value as TextSpec["fill"] })}>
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
    <Btn size="small" className="font-btn" title="Choose an embroidery or outline font" onClick={() => useStore.getState().setDialog("fonts")}>
      <Type size={13} />
      <span>{fontLabel(spec.font)}</span>
      {fontKind(spec.font) === "embroidery" && (
        <span className="badge" title="Pre-digitized embroidery font — each letter already has satin columns and underlay">
          stitched
        </span>
      )}
    </Btn>
  );
}

function AlignSeg({ spec, group }: { spec: TextSpec; group: string }) {
  const icons = { left: <AlignLeft size={13} />, center: <AlignCenter size={13} />, right: <AlignRight size={13} />, block: <AlignJustify size={13} /> };
  const titles = {
    left: "Align text to the left",
    center: "Centre text horizontally",
    right: "Align text to the right",
    block: "Block justify — spread every line to match the width of the longest line",
  };
  const block = spec.align === "block" || spec.align === "blockLetters";
  return (
    <div className="seg" role="group" aria-label="Alignment">
      {(["left", "center", "right", "block"] as const).map((a) => (
        <button
          key={a}
          title={titles[a]}
          className={(a === "block" ? block : spec.align === a) ? "on" : ""}
          onClick={() => !(a === "block" && block) && updateText(group, { align: a })}
        >
          {icons[a]}
        </button>
      ))}
    </div>
  );
}

/** Context bar for a selected lettering. */
export function TextBar({ group }: { group: string }) {
  const spec = useTextSpec(group);
  if (!spec) return null;
  const outline = fontKind(spec.font) === "outline";
  return (
    <div className="contextbar">
      <span className="obj-name">
        <Type size={14} />
        <span>“{spec.content.split("\n")[0]}”</span>
      </span>
      <FontButton spec={spec} />
      <label className="ctx-field" title="Capital-letter height in millimetres">
        <ALargeSmall size={14} />
        <span className="sr-only">Capital-letter height</span>
        <Num value={spec.size} unit="mm" step={0.5} min={2} max={200} onChange={(v) => updateText(group, { size: v })} />
      </label>
      {outline && (
        <div className="seg" role="group" aria-label="Style">
          {STYLES.map((s) => (
            <button key={s.id} title={s.title} className={spec.style === s.id ? "on" : ""} onClick={() => updateText(group, { style: s.id })}>
              {s.label}
            </button>
          ))}
        </div>
      )}
      <AlignSeg spec={spec} group={group} />
      <label className="ctx-field" title="Arc (bend) — positive arches upward, negative dips downward">
        <TextArc size={13} />
        <span className="sr-only">Arc</span>
        <Num value={spec.arc} unit="°" step={5} min={-330} max={330} digits={0} onChange={(v) => updateText(group, { arc: v })} />
      </label>
      <label className="ctx-field" title="Extra horizontal space between letters in millimetres">
        <LetterSpacing size={13} />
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
  const fontFill = useStore((s) => s.doc.objects.find((o) => o.text?.group === group)?.text?.fontFill);
  useEffect(() => {
    if (!typing.current) setDraft(spec?.content ?? "");
  }, [spec?.content]);
  if (!spec) return null;
  const outline = fontKind(spec.font) === "outline";
  // the character objects of this lettering (transform, commands and info act on all of them)
  const groupObjects = doc.objects.filter((o) => o.text?.group === group);
  const live = (patch: Partial<TextSpec>) => {
    // locked: refused before an (empty) undo step is taken
    if (textLocked(group)) return lockedToast();
    if (!typing.current) {
      useStore.getState().checkpoint();
      typing.current = true;
    }
    updateText(group, patch, true);
  };
  const swatches = (cur: string | undefined, pick: (id: string) => void) => (
    <div className="thread-pick">
      {doc.threads.map((t) => (
        <button key={t.id} title={t.name} className={t.id === cur ? "on" : ""} style={{ background: t.color }} onClick={() => pick(t.id)} />
      ))}
    </div>
  );
  const threadPick = (key: "thread" | "borderThread") => swatches(spec[key], (id) => updateText(group, { [key]: id }));
  const palette = spec.palette;
  const range = emb ? [emb.size * emb.minScale, emb.size * emb.maxScale] : null;
  const outOfRange = !!range && range[1] > range[0] && (spec.size < range[0] * 0.98 || spec.size > range[1] * 1.02);
  const count = members(doc.objects, group).length;
  return (
    <div className="props">
      <div className="props-head">
        <Type size={15} />
        <span className="grow">Lettering</span>
        <span className="stat">
          {count} object{count === 1 ? "" : "s"}
        </span>
      </div>
      <Section title="Text">
        <TextArea
          aria-label="Lettering text"
          placeholder="Type text…"
          style={{ width: "100%", height: 64, fontSize: "var(--fs-lg)" }}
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
          <Row label="Place" title="Where the text sits along the path">
            <Seg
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
              <SelectBox style={{ width: "100%" }} value={spec.style} onChange={(e) => updateText(group, { style: e.target.value as TextStyle })}>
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
          </>
        ) : (
          <>
            <LetterFill group={group} spec={spec} fontFill={fontFill} fontScales={emb?.scaleCrossStitch} />
            {emb && emb.variants.length > 1 && (
              <Row label="Direction" title="Stitching direction for fonts digitized in more than one direction">
                <div className="seg">
                  {emb.variants.map((v) => (
                    <button
                      key={v}
                      title={`${VARIANT_LABELS[v]?.name ?? v}${v === emb.variant ? " (font default)" : ""}`}
                      className={(spec.variant && emb.variants.includes(spec.variant) ? spec.variant : emb.variant) === v ? "on" : ""}
                      onClick={() => updateText(group, { variant: v === emb.variant ? undefined : v })}
                    >
                      {VARIANT_LABELS[v]?.arrow ?? v}
                    </button>
                  ))}
                </div>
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
                <span className="hint" style={{ padding: 0 }}>
                  Not for this font
                </span>
              ) : (
                <Toggle on={!!spec.backAndForth} onChange={(v) => updateText(group, { backAndForth: v })} />
              )}
            </Row>
            <Row label="Trims" title="Add thread trims after every letter, word or line — trims already built into the font are always kept">
              <Seg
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
            <p className={`hint ${outOfRange ? "warn" : ""}`}>
              Pre-digitized embroidery font — every letter already carries its own satin columns and underlay.
              {range &&
                (range[1] > range[0]
                  ? ` Designed for ${range[0].toFixed(0)}–${range[1].toFixed(0)} mm${outOfRange ? " — outside this range stitches get too dense or too loose." : "."}`
                  : ` Designed for ${range[0].toFixed(0)} mm.`)}
            </p>
          </>
        )}
        {!outline && emb?.sortable && (
          <Row
            label="Colour order"
            title="Sew the font's colours in turn across the whole text, each line or each word — reduces colour changes at the machine"
          >
            <Seg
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
        {palette && palette.length > 1 ? (
          palette.map((tid, i) => (
            <Row key={i} label={`Colour ${i + 1}`}>
              {swatches(tid, (id) => {
                const next = [...palette];
                next[i] = id;
                updateText(group, { palette: next, ...(i === 0 ? { thread: id } : {}) });
              })}
            </Row>
          ))
        ) : (
          <Row label={spec.style === "fillBorder" && outline ? "Fill colour" : "Colour"}>{threadPick("thread")}</Row>
        )}
        {spec.style === "fillBorder" && outline && <Row label="Edge colour">{threadPick("borderThread")}</Row>}
      </Section>
      {!outline && <FontSection group={group} spec={spec} font={emb} />}
      <BatchSection group={group} spec={spec} />
      <Section title="Transform" defaultOpen={false}>
        <TransformPanel objects={groupObjects} />
      </Section>
      <CommandsSection objects={groupObjects} />
      <ElementInfoSection ids={groupObjects.map((o) => o.id)} />
      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
        <Btn size="small" title="Edit this text directly on the canvas" onClick={() => useStore.getState().set({ editingText: group })}>
          Edit on canvas
        </Btn>
        <Btn
          variant="subtle"
          size="small"
          title="Turn letters into ordinary stitch objects — no longer editable as text (Undo restores it)"
          onClick={() =>
            useStore.getState().commit((d) => ({ ...d, objects: d.objects.map((o) => (o.text?.group === group ? { ...o, text: undefined } : o)) }))
          }
        >
          <Unlink size={12} /> Convert to shapes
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
    <div className="text-editor" style={{ left, top }} onPointerDown={(e) => e.stopPropagation()}>
      <textarea
        ref={ref}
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
      <span className="text-editor-hint">
        <Check size={11} /> Esc or click outside to finish · Enter for a new line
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
        c.width = 220 * dpr;
        c.height = 46 * dpr;
        const g = c.getContext("2d")!;
        g.clearRect(0, 0, c.width, c.height);
        const size = 30 * dpr;
        const w = f.font.getAdvanceWidth(text, size);
        const k = Math.min(1, (c.width - 12 * dpr) / w);
        const p = (f.font as opentype.Font).getPath(text, 6 * dpr, 34 * dpr, size * k);
        p.fill = "#222";
        p.draw(g);
      })
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, [seen, entry.key, text]);
  return <canvas ref={ref} style={{ width: 220, height: 46 }} />;
}

/**
 * A Google family drawn in itself. Its webfont comes from Google Fonts when the
 * card scrolls into view, so every family in the list reads in its own
 * lettering without downloading the font for stitching.
 */
function GooglePreview({ family, text, eager }: { family: string; text: string; eager?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () =>
      googlePreview(family, text)
        .then(() => live && setReady(true))
        .catch(() => {});
    // the first cards load straight away, the rest as they scroll into view
    if (eager) {
      load();
      return () => {
        live = false;
      };
    }
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        load();
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => {
      live = false;
      io.disconnect();
    };
  }, [family, text, eager]);
  return (
    <span
      ref={ref}
      title={ready ? undefined : "Loading the preview…"}
      style={{ fontFamily: ready ? `"${family}", sans-serif` : undefined, fontSize: 24, opacity: ready ? 1 : 0.3 }}
    >
      {text}
    </span>
  );
}

/** The imported fonts' file names: a Google family with one is already downloaded. */
const importedFileNames = async () => new Set((await importedFonts()).filter((f) => f.key.startsWith("file:")).map((f) => f.key.slice(5)));

type Tab = "embroidery" | "outline" | "google" | "system";

export function FontPickerDialog({ onClose }: { onClose: () => void }) {
  const group = selectedTextGroup();
  const spec = useTextSpec(group);
  const current = spec?.font;
  const sample = (spec?.content.split("\n")[0] || "Yes").slice(0, 16);
  const [tab, setTab] = useState<Tab>(current && fontKind(current) === "embroidery" ? "embroidery" : "outline");
  const [query, setQuery] = useState("");
  const [library, setLibrary] = useState<FontEntry[]>([]);
  // the app's own font folder: bundled, and the fonts copied from this computer
  const [bundled, setBundled] = useState<FontEntry[]>(BUNDLED_OUTLINE);
  const [imported, setImported] = useState<FontEntry[]>([]);
  const [system, setSystem] = useState<FontEntry[] | null>(null);
  const [google, setGoogle] = useState<FontEntry[] | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  useEffect(() => {
    importedFonts().then(setImported);
    bundledOutline().then(setBundled);
    // the Google catalogue is loaded with the dialog, so its list and previews are ready
    importedFileNames()
      .then((files) => googleFontList(files))
      .then(setGoogle)
      .catch(() => setGoogle([]));
    const load = () =>
      embroideryFonts()
        .then(setLibrary)
        .catch(() => {});
    load();
    return onDownloadsChange(load);
  }, []);
  // the most common keywords as quick filters
  const tags = useMemo(() => {
    const n = new Map<string, number>();
    for (const f of library) for (const k of f.keywords ?? []) n.set(k, (n.get(k) ?? 0) + 1);
    return [...n.entries()]
      .filter(([, c]) => c >= 3)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 18)
      .map(([k]) => k);
  }, [library]);
  const list = useMemo(() => {
    // installed embroidery fonts (imported, copies, made from letters) first among the embroidery fonts
    const installed = imported.filter((f) => f.kind === "embroidery");
    let all =
      tab === "embroidery"
        ? [...installed, ...library]
        : tab === "outline"
          ? [...bundled, ...imported.filter((f) => f.kind === "outline")]
          : tab === "google"
            ? (google ?? [])
            : (system ?? []);
    if (tab === "embroidery" && tag) all = all.filter((f) => f.keywords?.includes(tag));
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
  }, [tab, bundled, library, imported, system, google, query, tag]);

  const choose = async (key: string) => {
    // a Google family: download it the first time, then pick the stored file like any imported font
    const g = key.startsWith("gfont:") ? google?.find((f) => f.key === key) : undefined;
    if (g) {
      if (!g.installed) {
        useStore.getState().toast(`Downloading ${g.name}…`);
        try {
          const fileKey = await downloadGoogleFont(g.key);
          setImported(await importedFonts());
          setGoogle(await googleFontList(await importedFileNames()));
          await choose(fileKey);
        } catch (e) {
          useStore.getState().toast(`${g.name}: ${(e as Error).message}`, "error");
        }
        return;
      }
      key = `file:${g.file}`;
    }
    const entry = library.find((f) => f.key === key);
    if (entry?.download && !entry.installed) {
      // not included: its licence is accepted and the font downloaded in Preferences
      onClose();
      useStore.getState().openSettings("downloads");
      return;
    }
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
        d = JSON.parse(localStorage.getItem("yes.textDefaults") ?? "{}");
      } catch {
        /* unreadable: start afresh */
      }
      const to = await loadFont(key).catch(() => null);
      safeSetItem("yes.textDefaults", JSON.stringify({ ...d, font: key, ...(to?.kind === "embroidery" ? { size: startSize(to) } : {}) }));
      useStore.getState().toast(`${fontLabel(key)} will be used for new text`);
    }
    onClose();
  };
  const importInk = async () => {
    const files = await openFolder();
    if (!files) return;
    try {
      const key = await importInkFont(files);
      setImported(await importedFonts());
      setTab("embroidery");
      await choose(key);
    } catch (e) {
      useStore.getState().toast(`Not an Ink/Stitch font: ${(e as Error).message}`, "error");
    }
  };
  const fromLetters = async () => {
    const files = await openFolder([...MACHINE_EXT, "svg"]);
    if (!files) return;
    const s = useStore.getState();
    s.toast("Building a font from the letter files…");
    try {
      const { key, letters } = await lettersToFont(files);
      setImported(await importedFonts());
      setTab("embroidery");
      await choose(key);
      useStore.getState().toast(`${fontLabel(key)}: ${letters} letters — fine-tune spacing and kerning in Lettering ▸ Font ▸ Edit font info`, "success");
    } catch (e) {
      s.toast(`Letters to font: ${(e as Error).message}`, "error");
    }
  };
  const importFont = async () => {
    const f = await openFile([{ name: "Fonts", extensions: ["ttf", "otf"] }]);
    if (!f) return;
    try {
      const key = await importFontFile(f.name, f.bytes);
      setImported(await importedFonts());
      setTab("outline");
      await choose(key);
    } catch (e) {
      useStore.getState().toast(`Not a usable font: ${(e as Error).message}`, "error");
    }
  };

  return (
    <Dialog
      live
      wide
      title="Fonts"
      onClose={onClose}
      footer={
        <>
          <Btn onClick={importFont} title="Import a TrueType (.ttf) or OpenType (.otf) font file to stitch as an outline font">
            Import TTF / OTF…
          </Btn>
          <Btn onClick={importInk} title="Import an Ink/Stitch embroidery font folder containing its font metadata and letter stitch files">
            Import Ink/Stitch font…
          </Btn>
          <Btn
            onClick={fromLetters}
            title="Build an embroidery font from a folder of single-letter stitch files (PES, DST, JEF… or SVG) named with the letter at the end, such as Font_A.pes, Font_B.pes"
          >
            Letters to font…
          </Btn>
          <div className="spacer" />
          <Btn onClick={onClose}>Close</Btn>
        </>
      }
    >
      <div className="font-tabs">
        <div className="seg">
          <button className={tab === "embroidery" ? "on" : ""} onClick={() => setTab("embroidery")}>
            Embroidery fonts ({library.length})
          </button>
          <button className={tab === "outline" ? "on" : ""} onClick={() => setTab("outline")}>
            Outline fonts ({bundled.length + imported.filter((f) => f.kind === "outline").length})
          </button>
          <button
            className={tab === "google" ? "on" : ""}
            onClick={async () => {
              setTab("google");
              if (google === null) {
                try {
                  setGoogle(await googleFontList(await importedFileNames()));
                } catch (e) {
                  useStore.getState().toast(`Google fonts: ${(e as Error).message}`, "error");
                  setGoogle([]);
                }
              }
            }}
            title="The Google Fonts collection — pick a family and it downloads to this device, then stitches as an outline font"
          >
            Google fonts{google ? ` (${google.length})` : ""}
          </button>
          <button
            className={tab === "system" ? "on" : ""}
            onClick={async () => {
              setTab("system");
              if (system === null) {
                try {
                  setSystem(await systemFonts());
                } catch {
                  setSystem([]);
                }
              }
            }}
          >
            System fonts
          </button>
        </div>
        <label className="ctx-field" style={{ flex: 1 }}>
          <Search size={13} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search fonts" style={{ width: "100%", textAlign: "left" }} />
        </label>
      </div>
      <p className="hint" style={{ padding: "6px 2px" }}>
        {tab === "embroidery" &&
          "Hand-digitized embroidery fonts with built-in satin columns and underlay — cleanest stitch quality within their designed size range. Each font carries its own licence (Help ▸ Licences); click an optional download to fetch it in Preferences ▸ Downloads."}
        {tab === "outline" &&
          "Vector fonts stitched automatically as fill, satin edge, fill + edge or outline — scales freely to any size, though embroidery fonts usually sew cleaner at small sizes. These come from the app's own fonts folder, so they are always here."}
        {tab === "google" &&
          "The Google Fonts collection, each family shown in its own lettering, stitched as an outline font. The families saved in the app's fonts folder are picked straight from it; any other family downloads to this device when you pick it. Every family comes with a free licence (SIL Open Font License or Apache 2.0)."}
        {tab === "system" &&
          (systemFontsSupported()
            ? "Fonts installed on this computer — stitched as outline fonts (the browser asks for permission once)."
            : "This browser can't list system fonts — import a TTF or OTF file instead.")}
      </p>
      {tab === "embroidery" && tags.length > 0 && (
        <div className="font-tags">
          {tags.map((t) => (
            <button key={t} className={`chip sm ${tag === t ? "on" : ""}`} onClick={() => setTag(tag === t ? null : t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="font-grid">
        {list.map((f, i) => (
          <button
            key={f.key}
            className={`font-card ${f.key === current ? "on" : ""} ${f.download && !f.installed ? "to-download" : ""}`}
            onClick={() => choose(f.key)}
            title={
              f.download === "google"
                ? `Google Fonts${f.license ? ` (${f.license})` : ""} — ${f.installed ? "downloaded; pick it to use it" : "click to download it to this device"}`
                : f.download && !f.installed
                  ? `Optional download (${f.license}) — download in Preferences ▸ Downloads`
                  : [f.description, f.original && `Based on ${f.original}`, f.license].filter(Boolean).join("\n") || f.name
            }
          >
            <div className="font-preview">
              {f.download === "google" ? (
                <GooglePreview family={f.name} text={sample} eager={i < 60} />
              ) : f.download && !f.installed ? (
                <span className="font-dl">
                  <Download size={16} />
                  Optional download
                </span>
              ) : f.kind === "embroidery" && f.preview ? (
                <img src={f.preview} alt="" loading="lazy" />
              ) : f.kind === "embroidery" ? (
                <span style={{ fontSize: "var(--fs-md)", color: "var(--muted)" }}>Installed font</span>
              ) : f.source === "system" ? (
                <span style={{ fontFamily: `"${f.description}", sans-serif`, fontSize: 24 }}>{sample}</span>
              ) : (
                <OutlinePreview entry={f.file ? { ...f, key: `file:${f.file}` } : f} text={sample} />
              )}
            </div>
            <b>{f.name}</b>
            {f.description && f.source !== "system" && <span className="font-desc">{f.description}</span>}
            {f.download === "google" && (
              <span className="font-meta">
                {f.installed ? "Downloaded" : "Click to download"} · {f.license}
              </span>
            )}
            {f.kind === "embroidery" && !!f.size && (
              <span className="font-meta">
                {f.minScale && f.maxScale && f.maxScale > f.minScale
                  ? `${(f.size * f.minScale).toFixed(0)}–${(f.size * f.maxScale).toFixed(0)} mm`
                  : `${f.size.toFixed(0)} mm`}
                {" · "}
                {f.glyphs} character{f.glyphs === 1 ? "" : "s"}
                {f.direction === "rtl" ? " · right-to-left" : ""}
              </span>
            )}
            {f.kind === "embroidery" && f.license && (/\bNC\b/.test(f.license) || /non.?commercial/i.test(f.license)) && (
              <span className="font-meta warn" title={f.license}>
                Non-commercial licence
              </span>
            )}
          </button>
        ))}
        {!list.length && (
          <p className="hint">
            {tab === "google" && google === null
              ? "Loading the Google Fonts catalogue…"
              : tab === "system" && system === null
                ? "Loading system fonts…"
                : tab === "google"
                  ? "No Google font matches your search — try another name."
                  : query || tag
                    ? "No fonts match your filter — try another search term or clear the selected tag."
                    : "No fonts here yet — import a TTF/OTF file or an embroidery font below."}
          </p>
        )}
      </div>
    </Dialog>
  );
}
