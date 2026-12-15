// Lettering tools in the Lettering properties: batch lettering (many files
// from a list of texts), the font section (sample sheet, font info) and the
// font editor (metadata, spacing, kerning) with a live preview.

import { FileCode as FileJson, FileZipper as FileArchive, LayoutCells as LayoutGrid, TrashBin as Trash2 } from "@gravity-ui/icons";
import { useEffect, useMemo, useState } from "react";
import { fontLabel, inkFontInfo, loadFont, removeInkFont, saveInkFontInfo, type EmbroideryFont } from "../lib/fonts";
import { batchTexts, FONT_INFO_DEFAULTS, fontJsonText, kerningRows, withFontInfo } from "../lib/letteringTools";
import { EXPORT_FORMAT_LABEL } from "../lib/exportPolicy";
import { enc, saveFile } from "../lib/platform";
import type { TextSpec } from "../lib/text";
import { layoutText } from "../lib/textLayout";
import { batchLettering, insertFontSample, refreshLetterings, selectGroup } from "../lib/textOps";
import { makeZip } from "../lib/zip";
import { emptyDoc, useStore } from "../store";
import type { DesignObject, Thread } from "../types";
import { DesignView } from "../canvas/DesignView";
import { Dialog, Num, Row, Section, Seg, Toggle, SelectBox, Btn, TextArea, TextInput } from "./ui";
import { safeSetItem, storedItem } from "../lib/storage";
import { cssToken } from "../lib/cssToken";

/** Stitch directions of embroidery font variants. */
export const VARIANT_LABELS: Record<string, { arrow: string; name: string }> = {
  ltr: { arrow: "→", name: "Left to right" },
  rtl: { arrow: "←", name: "Right to left" },
  ttb: { arrow: "↓", name: "Top to bottom" },
  btt: { arrow: "↑", name: "Bottom to top" },
};

// ---------------------------------------------------------------------------
// Batch lettering

const BATCH_KEY = "yes.batchLettering";
const SEPARATORS: [string, string][] = [
  ["", "New line"],
  [";", "Semicolon ;"],
  [",", "Comma ,"],
  ["|", "Bar |"],
];

function loadBatch(): { text: string; separator: string } {
  try {
    const v = JSON.parse(storedItem(BATCH_KEY) ?? "{}");
    return { text: v.text ?? "", separator: v.separator ?? "" };
  } catch {
    return { text: "", separator: "" };
  }
}

/** Batch lettering: one file per text, in a ZIP. */
export function BatchSection({ group, spec }: { group: string; spec: TextSpec }) {
  const [state, setState] = useState(loadBatch);
  const [busy, setBusy] = useState<string | null>(null);
  const patch = (p: Partial<typeof state>) => {
    const next = { ...state, ...p };
    setState(next);
    safeSetItem(BATCH_KEY, JSON.stringify(next));
  };
  const texts = useMemo(() => batchTexts(state.text, state.separator), [state.text, state.separator]);
  const run = async () => {
    if (!texts.length) return;
    const s = useStore.getState();
    setBusy("0");
    try {
      const { files, failed } = await batchLettering(group, texts, (d, n) => setBusy(`${d}/${n}`));
      for (const f of failed.slice(0, 3)) s.toast(`Batch: ${f}`, "error");
      if (!files.length) return;
      const name = `${(s.doc.name || "lettering").replace(/[\\/:*?"<>|]+/g, "_")}-batch.zip`;
      const saved = await saveFile(name, makeZip(files), [{ name: "ZIP archive", extensions: ["zip"] }]);
      if (saved) s.toast(`Exported ${files.length} file${files.length === 1 ? "" : "s"} to ${name}`, "success");
    } catch (e) {
      s.toast(`Batch lettering failed: ${(e as Error).message}`, "error");
    } finally {
      setBusy(null);
    }
  };
  const total = texts.length;
  const exportTitle = !texts.length
    ? "Enter at least one text above to export"
    : busy !== null
      ? "Exporting batch archive…"
      : `Export ${texts.length} text${texts.length === 1 ? "" : "s"} as ${total} numbered DST file${total === 1 ? "" : "s"} in a ZIP (e.g. 000-Anna.dst, 001-Ben.dst)`;
  return (
    <Section title="Batch lettering" defaultOpen={false}>
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ paddingTop: "var(--sp-0-5)"}}>
        Export one DST per text — ideal for names, numbers or team lists. Each entry replaces this lettering using its font, size, spacing, colours
        {spec.path ? " and path" : ""}; the rest of the design is included.
      </p>
      <TextArea
        aria-label="Texts for batch lettering"
        style={{ width: "100%", height: "calc(var(--sp-unit) * 21)", fontSize: "var(--fs-md)"}}
        placeholder={state.separator ? `Anna${state.separator}Ben${state.separator}Cleo` : "Anna\nBen\nCleo"}
        value={state.text}
        onChange={(e) => patch({ text: e.target.value })}
      />
      <Row
        label="Separator"
        title="How entries in the list are separated. When using a character other than New line, type \n inside an entry to insert a line break"
      >
        <SelectBox style={{ width: "100%"}} value={state.separator} onChange={(e) => patch({ separator: e.target.value })}>
          {SEPARATORS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </SelectBox>
      </Row>
      <Row label="Format" title="Every file in the batch is a DST">
        <b>{EXPORT_FORMAT_LABEL}</b>
      </Row>
      <Btn size="small" style={{ width: "100%", marginTop: "var(--sp-1-5)"}} disabled={!total || busy !== null} onClick={run} title={exportTitle}>
        <FileArchive width={13} height={13} />
        {busy !== null
          ? ` Exporting ${busy}…`
          : total
            ? ` Export ${texts.length} text${texts.length === 1 ? "" : "s"} (${total} DST file${total === 1 ? "" : "s"})`
            : " Add texts"}
      </Btn>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Font: sample sheet

/** The Font section of an embroidery-font lettering. */
export function FontSection({ spec, font }: { spec: TextSpec; font: EmbroideryFont | null }) {
  const [width, setWidth] = useState(() => Number(storedItem("yes.sampleWidth")) || 180);
  const sample = async () => {
    safeSetItem("yes.sampleWidth", String(width));
    const g = await insertFontSample(spec.font, { size: spec.size, maxWidth: width, variant: spec.variant });
    if (g) {
      selectGroup(g);
      useStore.getState().toast(`Sample sheet of ${fontLabel(spec.font)}`, "success");
    } else useStore.getState().toast("This font has no characters to sample", "error");
  };
  const variants = (font?.variants ?? []).map((v) => VARIANT_LABELS[v]?.arrow ?? v).join(" ");
  return (
    <Section title="Font" defaultOpen={false}>
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ paddingTop: "var(--sp-0-5)"}}>
        {font ? (
          <>
            {font.name} · {font.names.size} character{font.names.size === 1 ? "" : "s"} · {font.size.toFixed(0)} mm at 100%
            {font.variants.length > 1 ? ` · directions ${variants}` : ""}
            {font.reversible ? "" : " · one-way only"}
          </>
        ) : (
          "Loading font…"
        )}
      </p>
      <Row label="Sample width" title="Maximum line width of the generated sample sheet in millimetres">
        <Num value={width} unit="mm" step={10} min={20} max={1000} digits={0} onChange={setWidth} />
      </Row>
      <Btn size="small" onClick={sample} title="Insert every character of this font as a new lettering at this size to check letters, spacing and kerning">
        <LayoutGrid width={12} height={12} /> Insert sample sheet
      </Btn>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Font editor

type Info = Record<string, unknown>;
type Tab = "info" | "settings" | "spacing" | "kerning";
const PREVIEW_THREADS: Thread[] = [{ id: "preview", name: "Preview", color: "#1f2a56", brand: "", code: "" }];

const str = (v: unknown, d = "") => (typeof v === "string" ? v : v == null ? d : String(v));
const num = (v: unknown, d: number) => (typeof v === "number" && isFinite(v) ? v : d);
const map = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, number>) : {});
/** Metadata as saved: keywords without empty entries. */
const cleanInfo = (info: Info): Info => (Array.isArray(info.keywords) ? { ...info, keywords: (info.keywords as string[]).filter(Boolean) } : info);

/** Adjacent letter pairs of a text (per word), for kerning. */
function textPairs(text: string): string[] {
  const out = new Set<string>();
  for (const w of text.split(/\s+/)) {
    const cs = Array.from(w);
    for (let i = 1; i < cs.length; i++) out.add(`${cs[i - 1]} ${cs[i]}`);
  }
  return [...out];
}

export function FontInfoDialog({ fontKey, onClose }: { fontKey: string; onClose: () => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [font, setFont] = useState<EmbroideryFont | null>(null);
  const [tab, setTab] = useState<Tab>("spacing");
  const [text, setText] = useState("AVATAR Wave To\nThe quick fox");
  const [preview, setPreview] = useState<DesignObject[]>([]);
  const previewDoc = useMemo(() => ({ ...emptyDoc(), threads: PREVIEW_THREADS, objects: preview }), [preview]);
  const [filter, setFilter] = useState("");
  const [pair, setPair] = useState<[string, string]>(["", ""]);
  useEffect(() => {
    inkFontInfo(fontKey).then((i) => setInfo(i ? { ...FONT_INFO_DEFAULTS, ...i } : null));
    loadFont(fontKey).then((f) => f.kind === "embroidery" && setFont(f));
  }, [fontKey]);
  // live preview with the edited metrics
  useEffect(() => {
    if (!font || !info) return;
    let live = true;
    const f = withFontInfo(font, info);
    const t = setTimeout(() => {
      layoutText(
        {
          group: "preview",
          content: text || "Aa",
          font: fontKey,
          size: f.size,
          letterSpacing: 0,
          lineSpacing: 1,
          align: "left",
          arc: 0,
          rotation: 0,
          anchor: [0, 0],
          style: "fill",
          borderWidth: 1,
          fillAngle: 45,
          thread: "preview",
          borderThread: "preview",
        },
        f,
      )
        .then((o) => live && setPreview(o.map((x) => ({ ...x, thread: "preview" }))))
        .catch(() => {});
    }, 120);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [font, info, text, fontKey]);
  if (!info) return null;
  const set = (k: string, v: unknown) => setInfo({ ...info, [k]: v });
  const setIn = (k: "horiz_adv_x" | "kerning_pairs", key: string, v: number | null) => {
    const m = { ...map(info[k]) };
    if (v === null) delete m[key];
    else m[key] = v;
    set(k, m);
  };
  const glyphs = (Array.isArray(info.glyphs) ? (info.glyphs as string[]) : [...(font?.names ?? [])]).slice().sort();
  const q = filter.trim();
  const advDefault = info.horiz_adv_x_default == null || info.horiz_adv_x_default === "" ? null : num(info.horiz_adv_x_default, 0);
  const kern = map(info.kerning_pairs);
  const filteredKern = kerningRows(kern).filter((r) => !q || r.left.includes(q) || r.right.includes(q));
  const baseSize = num(info.size, 0);
  const minScale = num(info.min_scale, 1);
  const maxScale = num(info.max_scale, 1);
  const apply = async () => {
    const s = useStore.getState();
    try {
      await saveInkFontInfo(fontKey, cleanInfo(info));
      const n = await refreshLetterings(fontKey);
      s.toast(`${str(info.name, "Font")} saved${n ? ` · ${n} lettering${n === 1 ? "" : "s"} updated` : ""}`, "success");
      onClose();
    } catch (e) {
      s.toast(`Could not save the font: ${(e as Error).message}`, "error");
    }
  };
  const exportJson = async () => {
    const { glyphs: g, ...rest } = cleanInfo(info);
    const out = { ...rest, glyphs: g ?? glyphs };
    const saved = await saveFile("font.json", enc.encode(fontJsonText(out)), [{ name: "Font metadata (JSON)", extensions: ["json"] }]);
    if (saved) useStore.getState().toast("Saved font.json — place it alongside the font's SVG files", "success");
  };
  const remove = async () => {
    const used = useStore.getState().doc.objects.some((o) => o.text?.font === fontKey);
    if (
      !confirm(
        `Remove ${str(info.name, "this font")} from your installed fonts?${used ? " Letterings in this design that use it will no longer be editable as text." : ""}`,
      )
    )
      return;
    await removeInkFont(fontKey);
    useStore.getState().toast(`${fontLabel(fontKey)} removed`);
    onClose();
  };
  const field = (label: string, k: string, title?: string, area?: boolean) => (
    <label className="my-3 grid gap-1.5" title={title}>
      <span className="text-[length:var(--fs-sm)] font-medium text-[var(--muted)]">{label}</span>
      {area ? (
        <TextArea style={{ width: "100%", height: "calc(var(--sp-unit) * 13.5)"}} value={str(info[k])} onChange={(e) => set(k, e.target.value)} />
      ) : (
        <TextInput value={str(info[k])} onChange={(e) => set(k, e.target.value)} />
      )}
    </label>
  );
  const seg = (k: string, opts: [string, string][], title?: string) => (
    <div title={title}>
      <Seg value={str(info[k])} onChange={(v) => set(k, v)} options={opts} />
    </div>
  );
  const kernRow = (key: string, left: string, right: string) => (
    <div key={key} className="grid min-h-8 grid-cols-[70px_1fr_28px] items-center gap-2">
      <label className="font-mono text-[length:var(--fs-lg)]" style={{ fontSize: "var(--fs-lg)"}}>
        {left} {right}
      </label>
      <span title="Positive pulls the right character closer; negative pushes it further apart (font units, px)">
        <Num
          value={kern[key] ?? kern[left + right] ?? 0}
          unit="px"
          step={0.5}
          digits={1}
          onChange={(v) => setIn("kerning_pairs", kern[key] === undefined && kern[left + right] !== undefined ? left + right : key, v || null)}
        />
      </span>
      {kern[key] !== undefined || kern[left + right] !== undefined ? (
        <Btn
          variant="subtle"
          size="small"
          iconOnly
          title="Remove this kerning pair"
          aria-label="Remove this kerning pair"
          onClick={() => setIn("kerning_pairs", kern[key] !== undefined ? key : left + right, null)}
        >
          <Trash2 width={12} height={12} />
        </Btn>
      ) : (
        <span />
      )}
    </div>
  );
  return (
    <Dialog
      live
      wide
      title={`Font info — ${str(info.name, fontLabel(fontKey))}`}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={exportJson} title="Save a font.json file with these settings to place alongside the font's SVG files">
            <FileJson width={13} height={13} /> Save font.json…
          </Btn>
          <Btn variant="subtle" onClick={remove} title="Remove this font from your installed fonts">
            <Trash2 width={13} height={13} /> Remove font
          </Btn>
          <div className="min-w-0 flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" onClick={apply} title="Save these changes and update every lettering using this font">
            Apply
          </Btn>
        </>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 300px", gap: "var(--sp-3-5)"}}>
        <div>
          <Seg
            style={{ marginBottom: "var(--sp-2)"}}
            value={tab}
            options={
              [
                ["info", "Info", "Font name, description, licence and search keywords"],
                ["settings", "Settings", "Designed size, safe scale range, direction and stitch behaviour"],
                ["spacing", "Spacing", "Line height, space width and per-character horizontal spacing"],
                ["kerning", "Kerning", "Fine spacing adjustments between specific pairs of characters"],
              ] as const
            }
            onChange={(v) => setTab(v)}
          />
          {tab === "info" && (
            <>
              {field("Name", "name", "Display name shown in the font picker")}
              {field("Description", "description", "Short summary of the font style or best uses", true)}
              {field("Licence", "font_license", "Licence terms shown in the font picker and licence list")}
              <label className="my-3 grid gap-1.5" title="Comma-separated tags used as quick filter chips in the font picker">
                <span className="text-[length:var(--fs-sm)] font-medium text-[var(--muted)]">Keywords</span>
                <TextInput
                  value={Array.isArray(info.keywords) ? (info.keywords as string[]).join(", ") : str(info.keywords)}
                  onChange={(e) =>
                    set(
                      "keywords",
                      e.target.value
                        .split(",")
                        .map((k) => k.trim())
                        .filter((k, i, a) => k || i === a.length - 1),
                    )
                  }
                />
              </label>
              {field("Original font", "original_font", "The typeface or source this embroidery font is based on")}
              {field("Original font URL", "original_font_url", "Optional web link to the original typeface or author")}
            </>
          )}
          {tab === "settings" && (
            <>
              <Row label="Size" title="Capital-letter height in millimetres at 100% — the size the letters were digitized for">
                <Num value={baseSize} unit="mm" step={0.5} min={0} digits={1} onChange={(v) => set("size", v)} />
              </Row>
              <Row label="Min scale" title="Smallest recommended scale (1 = 100%) — warns when lettering is shrunk below this size">
                <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <Num value={minScale} step={0.05} min={0.05} max={10} digits={2} onChange={(v) => set("min_scale", v)} />
                  {baseSize > 0 && <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">{(baseSize * minScale).toFixed(1)} mm</span>}
                </span>
              </Row>
              <Row label="Max scale" title="Largest recommended scale (1 = 100%) — warns when lettering is enlarged above this size">
                <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <Num value={maxScale} step={0.05} min={0.05} max={10} digits={2} onChange={(v) => set("max_scale", v)} />
                  {baseSize > 0 && <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">{(baseSize * maxScale).toFixed(1)} mm</span>}
                </span>
              </Row>
              <Row label="Default direction" title="Stitching direction used by default unless a lettering selects another">
                <SelectBox style={{ width: "100%"}} value={str(info.default_variant, "ltr")} onChange={(e) => set("default_variant", e.target.value)}>
                  {(font?.variants ?? ["ltr"]).map((v) => (
                    <option key={v} value={v}>
                      {VARIANT_LABELS[v]?.arrow} {VARIANT_LABELS[v]?.name ?? v}
                    </option>
                  ))}
                </SelectBox>
              </Row>
              <Row label="Text direction" title="Reading direction of the script — right to left for Arabic, Hebrew and similar scripts">
                {seg("text_direction", [
                  ["ltr", "Left to right"],
                  ["rtl", "Right to left"],
                ])}
              </Row>
              <Row label="Letter case" title="Force typed text to capitals or lowercase — useful for single-case fonts">
                {seg("letter_case", [
                  ["", "As typed"],
                  ["upper", "Upper"],
                  ["lower", "Lower"],
                ])}
              </Row>
              <Row
                label="Default character"
                title="Fallback character shown when typed text includes a character missing from this font (a space leaves a blank gap)"
              >
                <TextInput style={{ width: "calc(var(--sp-unit) * 15)"}} value={str(info.default_glyph, "\uFFFD")} onChange={(e) => set("default_glyph", e.target.value)} />
              </Row>
              <Row label="Back and forth" title="Allow letterings to stitch every second line in reverse to reduce travel stitches">
                <Toggle on={info.reversible !== false} onChange={(v) => set("reversible", v)} />
              </Row>
              <Row label="Colour sort" title="Allow multicolour letterings to group and sew each colour in one pass">
                <Toggle on={info.sortable === true} onChange={(v) => set("sortable", v)} />
              </Row>
            </>
          )}
          {tab === "spacing" && (
            <>
              <Row label="Line height" title="Vertical distance from one line baseline to the next in font units (px)">
                <Num value={num(info.leading, 100)} unit="px" step={1} digits={1} onChange={(v) => set("leading", v)} />
              </Row>
              <Row label="Space" title="Width of the space between words in font units (px)">
                <Num value={num(info.horiz_adv_x_space, 20)} unit="px" step={0.5} digits={1} onChange={(v) => set("horiz_adv_x_space", v)} />
              </Row>
              <Row
                label="Advance"
                title="Default horizontal step from one character to the next in font units (px). When off, each character uses its own width"
              >
                <div style={{ display: "flex", gap: "var(--sp-1-5)", alignItems: "center"}}>
                  <Toggle
                    on={advDefault !== null}
                    onChange={(v) => set("horiz_adv_x_default", v ? 50 : null)}
                    title="Use a fixed default advance instead of each character's own width"
                  />
                  {advDefault !== null ? (
                    <Num value={advDefault} unit="px" step={0.5} digits={1} onChange={(v) => set("horiz_adv_x_default", v)} />
                  ) : (
                    <span className="p-0 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
                      Character width
                    </span>
                  )}
                </div>
              </Row>
              <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Per-character advances — 0 px uses the default. Enter a value to override a character's spacing.</p>
              <TextInput
                placeholder="Filter characters"
                title="Filter the character list by typing one or more letters"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                style={{ width: "100%", marginBottom: "var(--sp-1-5)"}}
              />
              <div style={{ maxHeight: "calc(var(--sp-unit) * 55)", overflow: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: "var(--sp-0-5) var(--sp-2-5)"}}>
                {glyphs
                  .filter((g) => !q || g.includes(q))
                  .map((g) => {
                    const v = map(info.horiz_adv_x)[g];
                    return (
                      <div
                        key={g}
                        className="grid min-h-8 grid-cols-[34px_1fr] items-center gap-2"
                        style={{ gridTemplateColumns: "34px 1fr"}}
                        title={
                          v === undefined
                            ? "Using the default advance — enter a value to change this character's spacing"
                            : "Custom advance — set to 0 px to go back to the default"
                        }
                      >
                        <label className="font-mono text-[length:var(--fs-lg)]" style={{ fontSize: "var(--fs-lg)"}}>
                          {g}
                        </label>
                        <Num value={v ?? 0} unit="px" step={0.5} digits={1} onChange={(n) => setIn("horiz_adv_x", g, n || null)} />
                      </div>
                    );
                  })}
              </div>
            </>
          )}
          {tab === "kerning" && (
            <>
              <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ paddingTop: "0"}}>
                Kerning nudges the right character of a pair closer (positive, px) or further away (negative). Pairs from the preview text appear first.
              </p>
              <div style={{ maxHeight: "calc(var(--sp-unit) * 37.5)", overflow: "auto"}}>
                {textPairs(text)
                  .filter((k) => k.split(" ").every((c) => font?.names.has(c)))
                  .map((k) => {
                    const [l, r] = k.split(" ");
                    return kernRow(k, l, r);
                  })}
              </div>
              <div style={{ display: "flex", gap: "var(--sp-1-5)", margin: "var(--sp-2) 0", alignItems: "center"}}>
                <TextInput
                  style={{ width: "calc(var(--sp-unit) * 11)"}}
                  placeholder="A"
                  aria-label="Left character"
                  title="Left character of the kerning pair"
                  value={pair[0]}
                  onChange={(e) => setPair([e.target.value, pair[1]])}
                />
                <TextInput
                  style={{ width: "calc(var(--sp-unit) * 11)"}}
                  placeholder="V"
                  aria-label="Right character"
                  title="Right character of the kerning pair"
                  value={pair[1]}
                  onChange={(e) => setPair([pair[0], e.target.value])}
                />
                <Btn
                  size="small"
                  disabled={!pair[0] || !pair[1]}
                  title={
                    !pair[0] || !pair[1] ? "Enter both a left and right character to add a kerning pair" : `Add kerning adjustment for “${pair[0]}${pair[1]}”`
                  }
                  onClick={() => {
                    setIn("kerning_pairs", `${pair[0]} ${pair[1]}`, kern[`${pair[0]} ${pair[1]}`] ?? 1);
                    setFilter(pair[0]);
                    setPair(["", ""]);
                  }}
                >
                  Add pair
                </Btn>
                <TextInput
                  placeholder="Filter pairs"
                  title="Filter saved kerning pairs by character"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  style={{ flex: 1}}
                />
              </div>
              <div style={{ maxHeight: "calc(var(--sp-unit) * 45)", overflow: "auto"}}>
                {filteredKern.slice(0, 400).map((r) => kernRow(r.key, r.left, r.right))}
                {filteredKern.length > 400 && (
                  <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Showing first 400 of {filteredKern.length.toLocaleString()} pairs — type in Filter pairs to narrow the list.</p>
                )}
                {!Object.keys(kern).length && <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">No kerning pairs yet — adjust any pair from the preview above or add one below.</p>}
              </div>
            </>
          )}
        </div>
        <div>
          <label className="my-3 grid gap-1.5" title="Type sample words or letter pairs to inspect spacing and kerning live">
            <span className="text-[length:var(--fs-sm)] font-medium text-[var(--muted)]">Preview</span>
            <TextArea style={{ width: "100%", height: "var(--sp-12)"}} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div style={{ height: "calc(var(--sp-unit) * 56)", borderRadius: "var(--r-md)", border: "1px solid var(--border)"}}>
            <DesignView doc={previewDoc} plan={null} mode="vector" fabricColor={cssToken("--paper", "#ffffff")} pad={10} />
          </div>
          <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Live outlines at the font's designed size — Apply updates every lettering using this font.</p>
        </div>
      </div>
    </Dialog>
  );
}
