// Stitch style picker (line and fill styles as visual cards), a live preview
// of the object's own stitches, and preset chips for the common settings.

import {
  ChartAreaStacked,
  ChartBar,
  ChartColumn,
  ChartLine,
  Check,
  ChevronDown,
  CircleDashed,
  CirclesConcentric,
  CodeFork,
  GeoDots,
  Layers,
  LayoutCells,
  Pencil,
  PlusShape,
  Pulse,
  Route,
  Shapes4,
  Shuffle,
  Sliders,
  Sparkles,
  SquareBars,
  SquareDashed,
  Target,
} from "@gravity-ui/icons";
import { useEffect, useRef, useState } from "react";
import { holdsInkDefaults, inkChanges, inkDefaults } from "../lib/stitchDefaults";
import { defaultApplique, defaultFill, defaultGuide, defaultRunning, defaultSatin, fillMethodDefaults, objectBounds, restyledSatin } from "../lib/geometry";
import { defaultVector, makeGradient } from "../lib/gradient";
import { applyRamp } from "../lib/ramp";
import { collapseLayers } from "../lib/fillLayers";
import { makeTartan } from "../lib/tartan";
import { useStore } from "../store";
import type { DesignObject, StitchParams } from "../types";
import { FLAG } from "../types";
import { useEditTargets } from "./editTargets";
import { mapObjects } from "../lib/docEdit";
import { planBounds } from "../lib/planBounds";
import { withDefaults } from "../lib/fabricPresets";
import { addFill, addOutline, removeOutline, showOutline } from "../lib/fillOutline";
import { siblingOf, withFillAdded, withOutlineAdded } from "../lib/fillOutlineDoc";
import { Btn } from "./ui";
import { cssToken } from "../lib/cssToken";

type St = StitchParams;

interface Style {
  id: string;
  label: string;
  title: string;
  icon: React.ReactNode;
  matches: (st: St) => boolean;
  apply: (o: DesignObject) => St | "gradient" | "shading" | "tartan";
  /** Why the style is not available for this object (null: it is). */
  needs?: (o: DesignObject) => string | null;
}

/** The current parameters when the object already has this stitch type (without the type tag). */
const keep = (o: DesignObject, type: St["type"]): Record<string, unknown> => {
  if (o.stitch.type !== type) return {};
  const { type: _t, ...rest } = o.stitch as { type: string } & Record<string, unknown>;
  void _t;
  return rest;
};
const asSt = (x: object) => x as St;

export const LINE_STYLES: Style[] = [
  {
    id: "run",
    label: "Run",
    title: "Single running stitch — light outlines, fine details and travel lines",
    icon: <Route width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "running" && st.beanRepeats < 2 && !st.ripple && !st.stem && !st.motif && !st.zigzag,
    apply: (o) =>
      asSt({
        type: "running",
        ...defaultRunning(),
        ...keep(o, "running"),
        beanRepeats: 0,
        ripple: undefined,
        stem: undefined,
        motif: undefined,
        zigzag: undefined,
      }),
  },
  {
    id: "triple",
    label: "Triple",
    title: "Triple stitch — sewn back and forth three times per step for a bold, hand-stitched line",
    icon: <ChartLine width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "running" && st.beanRepeats >= 2 && st.beanRepeats < 4 && !st.ripple && !st.stem && !st.motif && !st.zigzag,
    apply: (o) =>
      asSt({
        type: "running",
        ...defaultRunning(),
        ...keep(o, "running"),
        beanRepeats: 2,
        ripple: undefined,
        stem: undefined,
        motif: undefined,
        zigzag: undefined,
      }),
  },
  {
    id: "heavy",
    label: "Heavy",
    title: "Heavy stitch — sewn five times per step for a thick, raised outline",
    icon: <ChartBar width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "running" && st.beanRepeats >= 4 && !st.ripple && !st.stem && !st.motif && !st.zigzag,
    apply: (o) =>
      asSt({
        type: "running",
        ...defaultRunning(),
        ...keep(o, "running"),
        beanRepeats: 4,
        ripple: undefined,
        stem: undefined,
        motif: undefined,
        zigzag: undefined,
      }),
  },
  {
    id: "stem",
    label: "Stem",
    title: "Stem stitch — overlapping slanted stitches for a textured, rope-like hand-sewn line",
    icon: <Sliders width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "running" && !!st.stem,
    apply: (o) =>
      asSt({
        type: "running",
        ...defaultRunning(),
        ...keep(o, "running"),
        length: 2.5,
        beanRepeats: 0,
        ripple: undefined,
        motif: undefined,
        zigzag: undefined,
        stem: { width: 0.8 },
      }),
  },
  {
    id: "motif",
    label: "Motif",
    title: "Motif run — repeats a small decorative pattern (wave, scallop, loop, diamond…) along the line",
    icon: <Sparkles width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "running" && !!st.motif,
    apply: (o) =>
      asSt({
        type: "running",
        ...defaultRunning(),
        ...keep(o, "running"),
        length: 1.5,
        beanRepeats: 0,
        ripple: undefined,
        stem: undefined,
        zigzag: undefined,
        motif: { kind: "wave", size: 4 },
      }),
  },
  {
    id: "ripple",
    label: "Ripple",
    title: "Ripple stitch — repeats shrinking copies inwards on closed shapes, or rows back and forth along open lines",
    icon: <CirclesConcentric width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "running" && !!st.ripple && !st.stem && !st.motif && !st.zigzag,
    apply: (o) =>
      asSt({
        type: "running",
        ...defaultRunning(),
        ...keep(o, "running"),
        zigzag: undefined,
        ripple: { lines: 10, minScale: 0, spacing: 2, rotation: 0, reverse: false, ...(o.stitch.type === "running" ? o.stitch.ripple : {}) },
      }),
  },
  {
    id: "satin",
    label: "Satin",
    title: "Satin column — dense side-to-side stitches for smooth, glossy borders and lettering",
    icon: <ChartColumn width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "satin" && st.method === "satin",
    apply: (o) => restyledSatin(o, asSt({ type: "satin", ...defaultSatin(), ...keep(o, "satin"), method: "satin", spacing: 0.4 })),
  },
  {
    id: "zigzag",
    label: "Zig-zag",
    title: "Zig-zag — open side-to-side stitches for light borders and tack-downs; on a single line, tilt the angle to create spokes",
    icon: <ChartLine width={40} height={28} aria-hidden />,
    matches: (st) => (st.type === "satin" && st.method === "zigzag") || (st.type === "running" && !!st.zigzag),
    apply: (o) =>
      o.paths.length === 1
        ? asSt({
            type: "running",
            ...defaultRunning(),
            ...keep(o, "running"),
            ripple: undefined,
            stem: undefined,
            motif: undefined,
            beanRepeats: 0,
            zigzag: (o.stitch.type === "running" && o.stitch.zigzag) || {
              width: o.stitch.type === "satin" ? o.stitch.width : 2,
              spacing: 1.4,
              pullComp: 0,
              angle: 0,
            },
          })
        : restyledSatin(o, asSt({ type: "satin", ...defaultSatin(), ...keep(o, "satin"), method: "zigzag", spacing: 1.4, centerWalk: false })),
  },
  {
    id: "sstitch",
    label: "S-stitch",
    title: "S-stitch — short slanted stitches in an S rhythm for a decorative corded edge",
    icon: <Shuffle width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "satin" && st.method === "sStitch",
    apply: (o) => restyledSatin(o, asSt({ type: "satin", ...defaultSatin(), ...keep(o, "satin"), method: "sStitch", spacing: 0.6, centerWalk: false })),
  },
  {
    id: "blanket",
    label: "Blanket",
    title: "Blanket (E-stitch) — classic hand-sewn look for securing raw appliqué edges",
    icon: <SquareBars width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "satin" && st.method === "eStitch",
    apply: (o) => restyledSatin(o, asSt({ type: "satin", ...defaultSatin(), ...keep(o, "satin"), method: "eStitch", spacing: 2, centerWalk: false })),
  },
];

export const FILL_STYLES: Style[] = [
  {
    id: "tatami",
    label: "Tatami",
    title: "Tatami fill — staggered rows of stitches; the standard flat fill for solid areas",
    icon: <SquareDashed width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "tatami" && !st.gradient && !st.ramp && (st.carve ?? "none") === "none",
    apply: (o) =>
      asSt({ type: "fill", ...defaultFill(), ...keep(o, "fill"), ...fillMethodDefaults("tatami"), gradient: undefined, ramp: undefined, carve: "none" }),
  },
  {
    id: "carved",
    label: "Carved",
    title: "Carved fill — aligns needle points into an embossed pattern (diamonds, waves, circles…) that catches the light",
    icon: <Layers width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "tatami" && !!st.carve && st.carve !== "none" && !st.gradient,
    apply: (o) =>
      asSt({
        type: "fill",
        ...defaultFill(),
        ...keep(o, "fill"),
        ...fillMethodDefaults("tatami"),
        gradient: undefined,
        ramp: undefined,
        carve: "diamonds",
        carveSize: 6,
      }),
  },
  {
    id: "shading",
    label: "Shading",
    title: "Shading — single-colour fill that fades from dense to open across the shape; drag its direction with the Gradient tool (G)",
    icon: <ChartAreaStacked width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && !!st.ramp && !st.ramp.group,
    apply: () => "shading",
  },
  {
    id: "cross",
    label: "Cross",
    title: "Cross stitch — a grid of tiny crosses for a hand-embroidered, pixel-art texture",
    icon: <PlusShape width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "cross",
    apply: (o) => asSt({ type: "fill", ...defaultFill(), ...keep(o, "fill"), ...fillMethodDefaults("cross"), gradient: undefined, ramp: undefined }),
  },
  {
    id: "tartan",
    label: "Tartan",
    title: "Tartan fill — a woven multi-colour plaid with intersecting stripes in a diagonal ribbed weave",
    icon: <LayoutCells width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "tartan",
    apply: () => "tartan",
    needs: (o) => (hasClosed(o) ? null : "Tartan requires a closed shape"),
  },
  {
    id: "curved",
    label: "Curved",
    title: "Curved fill — stitch rows bend to follow the outline of the shape for a contoured sheen",
    icon: <Route width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "curved" && !st.gradient,
    apply: (o) => asSt({ type: "fill", ...defaultFill(), ...keep(o, "fill"), ...fillMethodDefaults("curved"), gradient: undefined }),
  },
  {
    id: "flow",
    label: "Flow",
    title: "Flow fill — stitch rows follow the picture's shading and contours (from Auto-digitize)",
    icon: <Pulse width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "flow" && !st.gradient,
    apply: (o) => asSt({ type: "fill", ...defaultFill(), ...keep(o, "fill"), ...fillMethodDefaults("flow"), gradient: undefined }),
    needs: (o) =>
      o.stitch.type === "fill" && o.stitch.flow
        ? null
        : "Only for fills made by Auto-digitize with Flow fill, which follow the picture's shading and contours. For a gradient, choose Flow under Rows in the Gradient settings.",
  },
  {
    id: "contour",
    label: "Contour",
    title: "Contour fill — concentric rings that echo the shape's outline inwards",
    icon: <CirclesConcentric width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "contour",
    apply: (o) => asSt({ type: "fill", ...defaultFill(), ...keep(o, "fill"), ...fillMethodDefaults("contour"), gradient: undefined }),
  },
  {
    id: "spiral",
    label: "Spiral",
    title: "Spiral fill — one continuous spiral tracing the shape's outline inwards with no jump stitches",
    icon: <CircleDashed width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "spiral",
    apply: (o) => asSt({ type: "fill", ...defaultFill(), ...keep(o, "fill"), ...fillMethodDefaults("spiral"), gradient: undefined }),
  },
  {
    id: "radial",
    label: "Sunburst",
    title: "Sunburst fill — stitches radiate out from a centre point for petals, eyes and bursts",
    icon: <Target width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "radial",
    apply: (o) => asSt({ type: "fill", ...defaultFill(), ...keep(o, "fill"), ...fillMethodDefaults("radial"), gradient: undefined }),
  },
  {
    id: "hilbert",
    label: "Maze",
    title: "Maze fill — one continuous maze-like line with even texture and no jumps",
    icon: <CodeFork width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "hilbert",
    apply: (o) => asSt({ type: "fill", ...defaultFill(), ...keep(o, "fill"), ...fillMethodDefaults("hilbert"), gradient: undefined }),
  },
  {
    id: "stipple",
    label: "Stipple",
    title: "Stipple fill — free-flowing quilting line for a light, soft, flexible texture",
    icon: <GeoDots width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "stipple",
    apply: (o) => asSt({ type: "fill", ...defaultFill(), ...keep(o, "fill"), ...fillMethodDefaults("stipple"), gradient: undefined }),
  },
  {
    id: "meander",
    label: "Meander",
    title: "Meander fill — a continuous quilting line following a grid or decorative tile pattern for a light, low-stitch fill",
    icon: <Sliders width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "meander",
    apply: (o) => asSt({ type: "fill", ...defaultFill(), ...keep(o, "fill"), ...fillMethodDefaults("meander"), gradient: undefined }),
  },
  {
    id: "guided",
    label: "Guided",
    title: "Guided fill — stitch rows follow a guide line you can bend on the canvas",
    icon: <Pencil width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "guided",
    apply: (o) => {
      const prev = o.stitch.type === "fill" ? o.stitch.guide : undefined;
      const b = objectBounds(o);
      return asSt({
        type: "fill",
        ...defaultFill(),
        ...keep(o, "fill"),
        ...fillMethodDefaults("guided"),
        guide: prev ?? (b ? defaultGuide(b) : undefined),
        gradient: undefined,
      });
    },
  },
  {
    id: "circular",
    label: "Circular",
    title: "Circular fill — a round spiral centred on a point you can drag, ideal for circles and badges",
    icon: <CircleDashed width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && st.method === "circular",
    apply: (o) => asSt({ type: "fill", ...defaultFill(), ...keep(o, "fill"), ...fillMethodDefaults("circular"), gradient: undefined }),
  },
  {
    id: "gradient",
    label: "Gradient",
    title: "Gradient — blends two or more needle colours smoothly across the shape; drag its direction with the Gradient tool (G)",
    icon: <Sparkles width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "fill" && !!st.gradient,
    apply: () => "gradient",
  },
  {
    id: "applique",
    label: "Appliqué",
    title: "Appliqué — stitches a fabric patch in three steps: placement outline → tack-down → satin cover border",
    icon: <Shapes4 width={40} height={28} aria-hidden />,
    matches: (st) => st.type === "applique",
    apply: (o) => asSt({ type: "applique", ...defaultApplique(), ...keep(o, "applique") }),
  },
];

const hasClosed = (o: DesignObject) => o.paths.some((p) => p.closed && p.nodes.length >= 3);

/** Visual stitch style picker. */
export function StylePicker({ o }: { o: DesignObject }) {
  const closed = hasClosed(o);
  const targets = useEditTargets(o);
  const many = targets.length > 1;
  const doc = useStore((s) => s.doc);
  // a fill and an outline on the same shape: each half has its own style
  const isLine = o.stitch.type === "running" || o.stitch.type === "satin";
  const sib = siblingOf(doc, o);
  // the outline of this shape, when it has a fill and an outline: shown, hidden or removed here
  const outlineObj = sib ? (o.stitch.type === "fill" ? sib : isLine ? o : undefined) : undefined;
  // how many outlines this shape already has (a shape can carry several)
  const outlines = o.group
    ? doc.objects.filter((x) => x.id !== o.id && x.group === o.group && (x.stitch.type === "running" || x.stitch.type === "satin")).length
    : 0;
  /** Does this card style the other half of the pair (an outline on a fill, or a fill on an outline)? */
  const otherHalf = (s: Style) => (LINE_STYLES.includes(s) && o.stitch.type === "fill") || (FILL_STYLES.includes(s) && isLine);
  const styleShown = (s: Style) => (otherHalf(s) && sib ? sib : o);
  const activeFill = FILL_STYLES.find((s) => s.matches(styleShown(s).stitch));
  const activeLine = LINE_STYLES.find((s) => s.matches(styleShown(s).stitch));
  // the card grid stays folded so the stitch settings are in view; one click opens it
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [o.id]);
  /** Add the other half with this style, or restyle it when it is already there. */
  const pickOtherHalf = (s: Style, kind: "outline" | "fill") => {
    const st = useStore.getState();
    const plain = kind === "outline" ? { type: "running", ...defaultRunning(), beanRepeats: 0 } : { type: "fill", ...defaultFill() };
    const styleOf = (x: DesignObject): StitchParams => {
      const r = s.apply(x);
      return typeof r === "string" ? (plain as StitchParams) : r;
    };
    if (sib && !many) {
      const style = styleOf(sib);
      st.commit((d) => mapObjects(d, sib.id, (x) => ({ ...x, stitch: style })));
      st.select([sib.id]);
      return;
    }
    let next = st.doc;
    const made: string[] = [];
    for (const x of st.doc.objects.filter((y) => (many ? targets : [o.id]).includes(y.id))) {
      const res = kind === "outline" ? withOutlineAdded(next, [x.id], styleOf(x)) : withFillAdded(next, [x.id], styleOf(x));
      next = res.doc;
      made.push(...res.made);
    }
    if (!made.length) return st.toast(kind === "outline" ? "Select a closed shape to give an outline" : "Select a closed outline to give a fill", "error");
    st.commit(() => next);
    st.select(made);
    st.toast(`Added ${made.length} ${kind}${made.length > 1 ? "s" : ""} — the fill and the outline are grouped, so one click picks both`);
  };
  // several objects: each takes the style with its own settings carried over
  const pickMany = (s: Style) => {
    const ids = new Set(targets);
    useStore.getState().commit((d) => ({
      ...d,
      objects: d.objects.map((x) => {
        // a fill style only on closed shapes
        if (!ids.has(x.id) || s.needs?.(x) || (FILL_STYLES.includes(s) && !hasClosed(x))) return x;
        const r = s.apply(x);
        return typeof r === "string" ? x : { ...x, stitch: r };
      }),
    }));
  };
  const pickStyle = (s: Style) => {
    // an outline card on a fill, or a fill card on an outline: keep both
    if (otherHalf(s)) return pickOtherHalf(s, LINE_STYLES.includes(s) ? "outline" : "fill");
    if (many) return pickMany(s);
    const r = s.apply(o);
    if (r === "shading") {
      const b = objectBounds(o);
      if (!b) return;
      const err = applyRamp(o.id, [b.x + b.w * 0.1, b.y + b.h / 2], [b.x + b.w * 0.9, b.y + b.h / 2], "density");
      if (err) useStore.getState().toast(err, "error");
      else useStore.getState().toast("Shading applied — dense on the left, open on the right; drag a new direction with the Gradient tool (G)");
      return;
    }
    const st = useStore.getState();
    // a layer of a gradient or tartan: the set becomes one plain fill first (its other layers go)
    const layered = !o.clone && o.stitch.type === "fill" && (!!o.stitch.gradient || !!o.stitch.tartan);
    const reselect = (id: string | undefined) => {
      const now = useStore.getState();
      if (id && !now.selection.includes(id) && st.selection.includes(o.id)) now.select([...now.selection, id]);
    };
    if (r === "tartan") {
      if (o.stitch.type === "fill" && o.stitch.tartan) return;
      let kept: string | undefined = o.id;
      st.commit((d) => {
        const c = collapseLayers(d, o.id);
        kept = c.id;
        return c.id ? makeTartan(c.doc, c.id) : d;
      });
      reselect(kept);
      st.toast("Tartan created — one layer per colour; edit the stripes in the Tartan section");
      return;
    }
    if (r === "gradient") {
      const [a, b] = defaultVector([o]);
      if (!makeGradient(o.id, a, b)) return;
      st.toast("Gradient created — drag across the shape with the Gradient tool (G) to set its direction");
      return;
    }
    const style = r;
    if (!layered) {
      st.commit((d) => mapObjects(d, o.id, (x) => ({ ...x, stitch: style })));
      return;
    }
    // one undo step: the set collapsed, the style on the layer left
    const next: StitchParams =
      style.type === "fill" ? { ...style, gradient: undefined, tartan: undefined, ...(style.method === "tartan" ? { method: "tatami" as const } : {}) } : style;
    let kept: string | undefined;
    st.commit((d) => {
      const c = collapseLayers(d, o.id);
      kept = c.id;
      return { ...c.doc, objects: c.doc.objects.map((x) => (x.id === c.id ? { ...x, stitch: next } : x)) };
    });
    reselect(kept);
  };
  const card = (s: Style) => {
    // shading, gradients and tartans are made on one shape at a time
    const special = many && typeof s.apply(o) === "string";
    const missing = special ? `${s.label} works on one object at a time — select just one to use it` : (s.needs?.(o) ?? null);
    // the other half's style shows as on too, so a fill and an outline both light up
    const active = s.matches(styleShown(s).stitch);
    return (
      <Btn
        key={s.id}
        variant={active ? "primary" : "secondary"}
        size="small"
        className={`relative h-11 min-h-11 flex-col justify-center gap-0.5 rounded-[var(--r-md)] px-1 py-1 text-[length:var(--fs-2xs)] leading-none [&_svg]:h-4 [&_svg]:w-6 ${active ? "" : "text-[var(--muted)] hover:text-[var(--text)]"}`}
        title={missing ?? s.title}
        aria-pressed={active}
        disabled={!!missing}
        onClick={() => {
          pickStyle(s);
          setOpen(false);
        }}
      >
        {s.icon}
        <span className="max-w-full truncate">{s.label}</span>
        {active && (
          <span
            className="absolute right-0.5 top-0.5 grid size-3 place-items-center rounded-[var(--r-full)] bg-[var(--accent-fg)] text-[var(--accent)]"
            aria-hidden
          >
            <Check width={8} height={8} />
          </span>
        )}
      </Btn>
    );
  };
  const styleName =
    o.stitch.type === "none"
      ? "No stitches"
      : o.stitch.type === "manual"
        ? "Manual stitches"
        : [activeFill?.label, activeLine?.label].filter(Boolean).join(" + ") || "Style";
  const heading = (text: string) => (
    <div className="mb-1 mt-2 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-label)] text-[var(--muted)]">{text}</div>
  );
  return (
    <div className="mx-0.5 mb-2 mt-0.5">
      <div className="flex items-center gap-2">
        <span className="flex-none text-[length:var(--fs-xs)] font-medium text-[var(--muted)]">Style</span>
        <Btn
          variant="secondary"
          size="small"
          className="h-8 min-w-0 flex-1 justify-between gap-1.5 px-2 text-[length:var(--fs-sm)]"
          aria-expanded={open}
          aria-controls="stitch-style-grid"
          title="Change the stitch style"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {activeFill && (
              <span className="flex-none text-[var(--accent-text)] [&_svg]:h-3.5 [&_svg]:w-5" aria-hidden>
                {activeFill.icon}
              </span>
            )}
            {activeLine && (
              <span className="flex-none text-[var(--accent-text)] [&_svg]:h-3.5 [&_svg]:w-5" aria-hidden>
                {activeLine.icon}
              </span>
            )}
            <span className="truncate">{styleName}</span>
          </span>
          <ChevronDown width={12} height={12} className={`flex-none transition-transform${open ? " rotate-180" : ""}`} aria-hidden />
        </Btn>
      </div>
      {open && (
        <div id="stitch-style-grid" className="mt-0.5">
          {closed && (
            <>
              {heading("Fill")}
              <div className="grid grid-cols-4 gap-1">{FILL_STYLES.map(card)}</div>
              {heading(outlineObj ? "Outline" : "Outline style")}
              <div className="grid grid-cols-4 gap-1">{LINE_STYLES.map(card)}</div>
              {outlineObj && (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <Btn
                    variant="subtle"
                    size="small"
                    className="h-auto px-0"
                    title={outlineObj.visible ? "Hide the outline — it stays in the design, ready to show again" : "Show the outline again"}
                    onClick={() => showOutline(outlineObj.id, !outlineObj.visible)}
                  >
                    {outlineObj.visible ? "Hide the outline" : "Show the outline"}
                  </Btn>
                  <Btn
                    variant="subtle"
                    size="small"
                    className="h-auto px-0"
                    title="Remove the outline from the design — the fill stays"
                    onClick={() => removeOutline(outlineObj.id)}
                  >
                    Remove the outline
                  </Btn>
                </div>
              )}
            </>
          )}
          {!closed && (
            <>
              {heading("Line")}
              <div className="grid grid-cols-4 gap-1">{LINE_STYLES.map(card)}</div>
            </>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-2">
            {/* a shape can have several outlines: a running run to steady it, then a satin edge on top */}
            <Btn
              variant="secondary"
              size="small"
              className="h-7 gap-1 rounded-[var(--r-full)] px-2.5 text-[length:var(--fs-xs)]"
              title="Add an outline on the same paths and keep the stitch this part has — the parts are grouped, so one click picks them all. Add a running outline first to steady the shape, then a satin edge on top"
              onClick={() => addOutline()}
            >
              <PlusShape width={11} height={11} aria-hidden />
              {outlines ? "Add another outline" : "Add an outline"}
            </Btn>
            {closed && o.stitch.type !== "fill" && o.stitch.type !== "applique" && (
              <Btn
                variant="secondary"
                size="small"
                className="h-7 gap-1 rounded-[var(--r-full)] px-2.5 text-[length:var(--fs-xs)]"
                title="Add a fill under this outline on the same shape — the fill and the outline are grouped, so one click picks both"
                onClick={addFill}
              >
                <PlusShape width={11} height={11} aria-hidden />
                Add a fill
              </Btn>
            )}
            <Btn
              variant={o.stitch.type === "none" ? "primary" : "secondary"}
              size="small"
              className="h-7 gap-1 rounded-[var(--r-full)] px-2.5 text-[length:var(--fs-xs)]"
              aria-pressed={o.stitch.type === "none"}
              title="Keep this shape as a non-stitching guide — it will not appear in exported machine files"
              onClick={() => pickStyle({ ...LINE_STYLES[0], apply: () => ({ type: "none" }) })}
            >
              {o.stitch.type === "none" && <Check width={11} height={11} aria-hidden />}
              No stitches (guide)
            </Btn>
            {o.stitch.type === "manual" && (
              <span
                className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]"
                title="Imported individual stitches — choose a style above to replace with editable stitches"
              >
                Manual stitches (imported)
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** The object's own stitches from the current plan, with count and thread length. */
export function StitchPreview({ o }: { o: DesignObject }) {
  const plan = useStore((s) => s.plan);
  const index = useStore((s) => s.doc.objects.findIndex((x) => x.id === o.id));
  const color = useStore((s) => s.doc.threads.find((t) => t.id === o.thread)?.color ?? "#333");
  const ref = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !plan) return;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth || 240;
    const h = c.clientHeight || 90;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, c.width, c.height);
    const { coords, flags, objects } = plan;
    const b = planBounds(plan, (i) => objects[i] === index);
    if (!b) {
      if (label.current) label.current.textContent = "No stitches";
      return;
    }
    const [x0, y0, x1, y1] = [b.x, b.y, b.x + b.w, b.y + b.h];
    const pad = 6 * dpr;
    const k = Math.min((c.width - 2 * pad) / Math.max(x1 - x0, 0.1), (c.height - 2 * pad) / Math.max(y1 - y0, 0.1));
    const ox = (c.width - (x1 - x0) * k) / 2 - x0 * k;
    const oy = (c.height - (y1 - y0) * k) / 2 - y0 * k;
    let n = 0;
    let len = 0;
    for (const under of [true, false]) {
      g.beginPath();
      let pen = false;
      let px = 0;
      let py = 0;
      for (let i = 0; i < flags.length; i++) {
        if (objects[i] !== index || flags[i] & FLAG.COMMANDS) {
          pen = false;
          continue;
        }
        const isUnder = !!(flags[i] & (FLAG.UNDERLAY | FLAG.TRAVEL));
        const x = coords[2 * i] * k + ox;
        const y = coords[2 * i + 1] * k + oy;
        if (pen && isUnder === under) {
          g.moveTo(px, py);
          g.lineTo(x, y);
        }
        if (!under) {
          if (pen) len += Math.hypot(x - px, y - py) / k;
          n++;
        }
        px = x;
        py = y;
        pen = true;
      }
      g.strokeStyle = under ? cssToken("--stitch-underlay", "rgba(120,120,120,.45)") : color;
      g.lineWidth = Math.max(0.6, Math.min(1.6, k * 0.12)) * (under ? 0.7 : 1);
      g.stroke();
    }
    if (label.current) label.current.textContent = `${n.toLocaleString()} stitch${n === 1 ? "" : "es"} · ${(len / 1000).toFixed(2)} m thread`;
  });
  return (
    <div
      className="relative my-1 mb-2.5 overflow-hidden rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--canvas)] [&_canvas]:block [&_canvas]:h-[calc(var(--sp-unit)*18)] [&_canvas]:w-full"
      title="Live preview of this object's stitches (grey shows underlay and travel stitches)"
    >
      <canvas ref={ref} />
      <span
        className="absolute bottom-1 right-1.5 rounded-[var(--r-sm)] bg-[color-mix(in_srgb,var(--canvas)_80%,transparent)] px-1 text-[length:var(--fs-xs)] text-[var(--muted)]"
        ref={label}
      />
    </div>
  );
}

/** A row of preset chips. */
export function Presets<T>({ items, value, onPick, eq }: { items: [string, T, string?][]; value: T; onPick: (v: T) => void; eq?: (a: T, b: T) => boolean }) {
  const same = eq ?? ((a: T, b: T) => JSON.stringify(a) === JSON.stringify(b));
  return (
    <div className="mx-0.5 my-1 flex flex-wrap gap-1">
      {items.map(([label, v, title]) => (
        <Btn
          key={label}
          variant={same(value, v) ? "primary" : "secondary"}
          size="small"
          className="h-7 rounded-[var(--r-full)] px-2.5"
          title={title}
          onClick={() => onPick(v)}
        >
          {label}
        </Btn>
      ))}
    </div>
  );
}

/** Ink/Stitch's defaults for the object's stitch type: whether it holds them, and a button to put them back. */
export function StitchDefaults({ o }: { o: DesignObject }) {
  const values = inkDefaults(o.stitch);
  const targets = useEditTargets(o);
  if (!values) return null;
  const on = holdsInkDefaults(o.stitch);
  const changes = inkChanges(o.stitch);
  return (
    <div className="mx-0.5 my-1 flex items-center gap-2">
      <span className="text-[length:var(--fs-sm)] text-[var(--muted)]" title="Reset density, pull compensation and underlay settings to a preset">
        Defaults
      </span>
      <Btn
        variant={on ? "primary" : "secondary"}
        size="small"
        title={on ? "Using Ink/Stitch's default stitch settings" : `Reset to Ink/Stitch's default stitch settings\nChanges: ${changes.join(", ")}`}
        onClick={() => useStore.getState().commit((d) => mapObjects(d, targets, (x) => withDefaults(x, values)))}
      >
        {on && <Check width={11} height={11} />}
        Ink/Stitch
      </Btn>
      {!on && (
        <span
          className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]"
          title="Some stitch settings differ from the Ink/Stitch defaults — click Ink/Stitch to reset them"
        >
          Custom
        </span>
      )}
    </div>
  );
}
