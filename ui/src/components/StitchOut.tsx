// The stitch-out player: a timeline of the colour blocks under the canvas,
// the playback loop, following the needle and the stitch-out video.

import { ArrowLeftToLine, ArrowRightToLine, MagnifierMinus as ZoomOut, MagnifierPlus as ZoomIn, Pause, Play, Speedometer as Gauge, Video, Xmark as X } from "@gravity-ui/icons";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { BlockNext, BlockPrevious, ColorChange, FollowNeedle, GradientTool, MachineStop, Trim } from "../icons/stitch";
import { saveFile } from "../lib/platform";
import { startCapture, stopCapture } from "../canvas/viewport";
import { SPEEDS, blockAt, buildTimeline, playRate, speedLabel, tickStep, type Timeline, type TimelineBlock } from "../lib/stitchout";
import { colorSequence } from "../lib/threads";
import { useStore } from "../store";
import { FLAG, NO_OBJECT, type DesignObject, type PlanData } from "../types";
import { Btn, fmtTime, followPointer, SelectBox } from "./ui";
import { safeSetItem, storedItem } from "../lib/storage";

const colourTitle = (t: { name?: string; brand?: string; code?: string; color?: string }) =>
  [t.name, [t.brand, t.code].filter(Boolean).join(" "), (t.color ?? "").toUpperCase()].filter(Boolean).join(" · ");

// ---------------------------------------------------------------------------
// Playback

const timelines = new WeakMap<PlanData, { key: string; tl: Timeline }>();

/** The timeline of the current plan (cached per plan and machine timing). */
export function currentTimeline(): Timeline | null {
  const s = useStore.getState();
  return s.plan ? timelineOf(s.plan, s.doc.machine) : null;
}

function timelineOf(plan: PlanData, m: { spm: number; trimSeconds: number; colorChangeSeconds: number }): Timeline {
  const key = `${m.spm}|${m.trimSeconds}|${m.colorChangeSeconds}`;
  const hit = timelines.get(plan);
  if (hit && hit.key === key) return hit.tl;
  const tl = buildTimeline(plan, m);
  timelines.set(plan, { key, tl });
  return tl;
}

/** Moves the player to record `index` (stops playing). */
export function seek(index: number) {
  const s = useStore.getState();
  const total = s.plan?.flags.length ?? 0;
  if (!total) return;
  s.set({ anim: { ...s.anim, playing: false, index: Math.max(0, Math.min(total, Math.round(index))) } });
}

/** Opens the player without playing: the needle at the end, the whole design sewn. */
export function openPlayer() {
  const s = useStore.getState();
  const total = s.plan?.flags.length ?? 0;
  if (!total) return;
  if (s.viewMode === "vector") s.set({ viewMode: "realistic" });
  s.set({ anim: { ...s.anim, index: s.anim.index ?? total, playing: false } });
}

/** Opens the player (if closed) and plays from where it is, or from the start once finished. */
export function play() {
  const s = useStore.getState();
  const total = s.plan?.flags.length ?? 0;
  if (!total) return;
  const start = s.anim.index == null || s.anim.index >= total ? 0 : s.anim.index;
  if (s.viewMode === "vector") s.set({ viewMode: "realistic" });
  s.set({ anim: { ...s.anim, index: start, playing: true } });
}

export function togglePlay() {
  const s = useStore.getState();
  if (s.anim.playing) s.set({ anim: { ...s.anim, playing: false } });
  else play();
}

export function closePlayer() {
  const s = useStore.getState();
  s.set({ anim: { ...s.anim, playing: false, index: null } });
}

/** Steps to the start of the previous (-1) or next (+1) colour block. */
export function stepBlock(dir: -1 | 1) {
  const s = useStore.getState();
  const tl = currentTimeline();
  if (!tl) return;
  const i = s.anim.index ?? 0;
  const b = blockAt(tl, Math.min(i, tl.total - 1));
  if (dir > 0) seek(b + 1 < tl.blocks.length ? tl.blocks[b + 1].start : tl.total);
  // back: to this block's start, or the one before when already there
  else seek(i > tl.blocks[b].start ? tl.blocks[b].start : tl.blocks[Math.max(0, b - 1)].start);
}

/** Steps `n` records (stops playing). */
export function stepStitch(n: number) {
  const s = useStore.getState();
  seek((s.anim.index ?? s.plan?.flags.length ?? 0) + n);
}

let chasing = false;

/** Keeps the needle in view: playing glides the view towards it, scrubbing jumps. */
function follow(index: number, playing: boolean) {
  const s = useStore.getState();
  const plan = s.plan;
  const wrap = document.querySelector<HTMLElement>("[data-canvas-wrap]");
  if (!plan || !wrap || index < 1) return;
  const i = Math.min(index, plan.flags.length) - 1;
  const { scale, ox, oy } = s.view;
  const x = plan.coords[2 * i] * scale + ox;
  const y = plan.coords[2 * i + 1] * scale + oy;
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  const cx = w / 2;
  const cy = h / 2;
  const outside = x < w * 0.22 || x > w * 0.78 || y < h * 0.22 || y > h * 0.78;
  if (!playing) {
    if (outside) s.setView({ ox: ox + cx - x, oy: oy + cy - y });
    chasing = false;
    return;
  }
  if (outside) chasing = true;
  if (!chasing) return;
  const dx = cx - x;
  const dy = cy - y;
  if (Math.hypot(dx, dy) < 12) chasing = false;
  s.setView({ ox: ox + dx * 0.18, oy: oy + dy * 0.18 });
}

/** The playback loop and needle following; mounted once (in the bottom bar). */
export function usePlayback() {
  const playing = useStore((s) => s.anim.playing);
  const raf = useRef(0);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let carry = 0;
    const tick = (t: number) => {
      const s = useStore.getState();
      // a frame's timestamp can come before the effect started: never step back
      const dt = Math.max(0, Math.min(0.1, (t - last) / 1000));
      last = t;
      const n = s.plan?.flags.length ?? 0;
      carry += playRate(s.anim.speed, n) * dt;
      const step = Math.floor(carry);
      carry -= step;
      const next = Math.min(n, (s.anim.index ?? 0) + step);
      if (next !== s.anim.index || next >= n) s.set({ anim: { ...s.anim, index: next, playing: next < n } });
      if (next < n) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing]);
  useEffect(
    () =>
      useStore.subscribe((s, p) => {
        if (s.anim.follow && s.anim.index != null && (s.anim.index !== p.anim.index || !p.anim.follow)) follow(s.anim.index, s.anim.playing);
      }),
    [],
  );
}

let recording = false;

/** Records the stitch-out from the start at the player's speed and saves it as a WebM video. */
export async function recordVideo() {
  const s0 = useStore.getState();
  const total = s0.plan?.flags.length ?? 0;
  if (recording) return;
  if (!total || typeof MediaRecorder === "undefined") {
    s0.toast(total ? "Video recording isn't available on this system" : "Nothing to record yet: the design has no stitches", "error");
    return;
  }
  // WebM where the webview records it, else MP4 (WebKit)
  const mime = ["video/webm;codecs=vp9", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
  if (!mime) {
    s0.toast("Video recording isn't available on this system: it can't save WebM or MP4", "error");
    return;
  }
  const ext = mime.startsWith("video/mp4") ? "mp4" : "webm";
  recording = true;
  try {
    const canvas = startCapture();
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise<void>((r) => (rec.onstop = () => r()));
    if (s0.viewMode === "vector") s0.set({ viewMode: "realistic" });
    s0.toast("Recording the stitch-out…");
    rec.start();
    const s = useStore.getState();
    s.set({ anim: { ...s.anim, index: 0, playing: true } });
    await new Promise<void>((r) => {
      const unsub = useStore.subscribe((st) => {
        if (!st.anim.playing) {
          unsub();
          setTimeout(r, 800);
        }
      });
    });
    rec.stop();
    await done;
    stopCapture();
    const bytes = new Uint8Array(await new Blob(chunks, { type: mime.split(";")[0] }).arrayBuffer());
    await saveFile(`${s0.doc.name || "design"}-stitchout.${ext}`, bytes, [{ name: ext === "mp4" ? "MP4 video" : "WebM video", extensions: [ext] }]);
  } catch (e) {
    useStore.getState().toast(`Couldn't record the video: ${(e as Error).message}`, "error");
  } finally {
    // the canvas stops copying its frames whatever happened
    stopCapture();
    recording = false;
  }
}

// ---------------------------------------------------------------------------
// The panel

const HEIGHT_KEY = "yes.playerHeight";
const ROW = 30;
/** Height of a block's bar: room for its objects' names. */
const BAR = 16;
/** An object's part of a bar gets its name from this width (px). */
const SEG_LABEL_W = 44;
const RULER = 30;
const HEAD = 40;
const LABEL_W = 208;
/** Margins inside the track, so the first and last end markers show. */
const PAD_L = 12;
const PAD_R = 20;
const MIN_H = HEAD + RULER + ROW;
const MAX_ZOOM = 64;
const loadHeight = () => {
  const v = Number(storedItem(HEIGHT_KEY));
  return v >= MIN_H ? v : 220;
};

/** Merges markers closer than `gap` records (thousands of trims would only draw a solid line). */
function thin(at: number[], gap: number): number[] {
  const out: number[] = [];
  for (const a of at) if (!out.length || a - out[out.length - 1] >= gap) out.push(a);
  return out;
}

const pct = (i: number, total: number) => `${(100 * i) / Math.max(1, total)}%`;

interface RowInfo {
  block: TimelineBlock;
  color: string;
  title: string;
  name: string;
  seconds: number;
  /** The gradient this block is a colour of: its group, the layer's place and how many colours it has. */
  gradient?: { group: string; layer: number; of: number; first: boolean; last: boolean };
}

/** A stretch of a colour block one object sews (records [start, end)). */
interface Span {
  obj: number;
  start: number;
  end: number;
}

/** The objects of each block, in sew order: jumps and commands belong to the object before them. */
function objectSpans(plan: PlanData, blocks: TimelineBlock[]): Span[][] {
  return blocks.map((b) => {
    const out: Span[] = [];
    let cur: Span | null = null;
    for (let i = b.start; i < b.end; i++) {
      const o = plan.objects[i];
      if (o === NO_OBJECT || plan.flags[i] & (FLAG.JUMP | FLAG.TRIM | FLAG.STOP | FLAG.COLOR_CHANGE | FLAG.END)) {
        if (cur) cur.end = i + 1;
        continue;
      }
      if (cur && cur.obj === o) cur.end = i + 1;
      else out.push((cur = { obj: o, start: i, end: i + 1 }));
    }
    return out;
  });
}

/** Selects an object from the timeline: Shift, Ctrl or ⌘ adds it or takes it out. */
function selectObject(index: number, add: boolean) {
  const s = useStore.getState();
  const id = s.doc.objects[index]?.id;
  if (!id) return;
  if (!add) return s.select([id]);
  s.select(s.selection.includes(id) ? s.selection.filter((x) => x !== id) : [...s.selection, id]);
}

/** The objects in each block's bar: their names where there is room, the selected ones ringed. */
const Segments = memo(function Segments({ rows, spans, total, inner, tl }: { rows: RowInfo[]; spans: Span[][]; total: number; inner: number; tl: Timeline }) {
  const objects = useStore((s) => s.doc.objects);
  const selection = useStore((s) => s.selection);
  const sel = useMemo(() => new Set(selection), [selection]);
  return (
    <>
      {rows.map(({ block: b }) => (
        <div key={b.index} className="absolute z-[1] h-[var(--so-bar)]" style={{ top: ROW * b.index + (ROW - BAR) / 2, left: pct(b.start, total), width: pct(b.end - b.start, total)}}>
          {(spans[b.index] ?? []).map((sp) => {
            const o = objects[sp.obj];
            const w = ((sp.end - sp.start) / Math.max(1, total)) * inner;
            const n = tl.stitchAt[sp.end] - tl.stitchAt[sp.start];
            const isSel = !!(o && sel.has(o.id));
            return (
              <span
                key={sp.start}
                data-obj={o ? sp.obj : undefined}
                data-start={sp.start}
                className={`absolute top-0 bottom-0 flex min-w-[var(--sp-0-5)] cursor-pointer items-center overflow-hidden rounded-[var(--r-2xs)] [&+&]:shadow-[inset_1px_0_0_color-mix(in_srgb,var(--panel)_80%,transparent)] ${isSel ? "z-[1] shadow-[0_0_0_1.5px_var(--select),inset_0_0_0_1px_color-mix(in_srgb,var(--panel)_70%,transparent)]" : "hover:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--text)_55%,transparent)]"}`}
                style={{ left: pct(sp.start - b.start, b.end - b.start), width: pct(sp.end - sp.start, b.end - b.start)}}
                title={o ? `${o.name}\n${n.toLocaleString()} stitches\nClick: select · Shift+click: add · Double-click: go to its start` : undefined}
              >
                {o && w >= SEG_LABEL_W && (
                  <span
                    className={`pointer-events-none ml-0.5 max-w-[calc(100%-4px)] truncate rounded-[var(--r-2xs)] px-1 text-[length:var(--fs-2xs)] leading-3 ${isSel ? "bg-[var(--accent)] text-[var(--accent-fg)]" : "bg-[color-mix(in_srgb,var(--panel)_78%,transparent)] text-[var(--text)]"}`}
                  >
                    {o.name}
                  </span>
                )}
              </span>
            );
          })}
        </div>
      ))}
    </>
  );
});

/** The parts of the rows that don't move while playing. */
const Tracks = memo(function Tracks({ rows, total, gap }: { rows: RowInfo[]; total: number; gap: number }) {
  return (
    <>
      {rows.map(({ block: b, color, title }) => (
        <div key={b.index} className="pointer-events-none absolute right-0 left-0 h-[var(--so-row)]" style={{ top: ROW * b.index}}>
          <div className="pointer-events-auto absolute top-[calc(50%-var(--so-bar)/2)] h-[var(--so-bar)] min-w-[calc(var(--sp-unit)*0.75)] rounded-[var(--r-md)] bg-[color-mix(in_srgb,var(--c)_26%,var(--panel))] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--c)_50%,transparent)]" style={{ left: pct(b.start, total), width: pct(b.end - b.start, total), ["--c" as string]: color}} title={title}>
            {thin(b.trims, gap).map((t) => (
              <i key={`t${t}`} className="absolute -top-[calc(var(--sp-unit)*0.75)] -bottom-[calc(var(--sp-unit)*0.75)] z-[1] -ml-[calc(var(--sp-unit)*0.1875)] w-[calc(var(--sp-unit)*0.375)] rounded-[var(--r-2xs)] bg-[color-mix(in_srgb,var(--text)_50%,transparent)]" style={{ left: pct(t - b.start, b.end - b.start)}} />
            ))}
          </div>
          {b.stops.map((t) => (
            <span
              key={`s${t}`}
              className="pointer-events-auto absolute top-[calc(50%-9px)] z-[2] -ml-[calc(var(--sp-unit)*2.25)] grid size-[var(--sp-4-5)] place-items-center rounded-[var(--r-md)] border border-[var(--warning)] bg-[var(--bg-3)] text-[var(--warning-text)] shadow-[var(--shadow-sm)]"
              style={{ left: pct(t, total)}}
              title="The machine stops here, for example to lay appliqué fabric or foam, and waits for you to restart it"
            >
              <MachineStop width={11} height={11} />
            </span>
          ))}
          {b.ending !== "end" && (
            <span
              className={`pointer-events-auto absolute top-[calc(50%-9px)] z-[2] -ml-[calc(var(--sp-unit)*2.25)] grid size-[var(--sp-4-5)] place-items-center rounded-[var(--r-md)] border bg-[var(--bg-3)] shadow-[var(--shadow-sm)] ${b.ending === "stop" ? "border-[var(--warning)] text-[var(--warning-text)]" : "border-[var(--border-strong)] text-[var(--muted)]"}`}
              style={{ left: pct(b.end, total)}}
              title={
                b.ending === "color"
                  ? "Trim and change to the next colour"
                  : "The machine stops, for example to lay appliqué fabric or foam, and waits for you to restart it"
              }
            >
              {b.ending === "color" ? <ColorChange width={11} height={11} /> : <MachineStop width={11} height={11} />}
            </span>
          )}
        </div>
      ))}
    </>
  );
});

export function StitchOutPanel() {
  const index = useStore((s) => s.anim.index);
  const playing = useStore((s) => s.anim.playing);
  const speed = useStore((s) => s.anim.speed);
  const following = useStore((s) => s.anim.follow);
  const plan = useStore((s) => s.plan);
  const doc = useStore((s) => s.doc);
  const set = useStore((s) => s.set);
  const [height, setHeight] = useState(loadHeight);
  const [view, setView] = useState(600);
  const [zoom, setZoom] = useState(1);
  const [hover0, setHover] = useState<number | null>(null);
  // a hover position from a longer plan (the design got smaller under the pointer) is clamped
  const rowsRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  /** Scroll position to apply after a zoom renders (keeps the record under the pointer in place). */
  const pending = useRef<number | null>(null);
  /** The last click on an object's part of a bar (double-click detection). */
  const lastClick = useRef<{ start: number; t: number } | null>(null);
  const tl = useMemo(() => (plan ? timelineOf(plan, doc.machine) : null), [plan, doc.machine]);
  const seq = useMemo(() => colorSequence(doc, plan), [doc, plan]);
  const open = index != null;
  // the panel slides in and out (the canvas follows it, see Canvas keepInView):
  // it stays mounted while it closes
  const [phase, setPhase] = useState<"closed" | "opening" | "open" | "closing">(open ? "open" : "closed");
  useEffect(() => {
    setPhase(open ? "open" : "closed");
  }, [open]);

  // the track fills the body's width at zoom 1 (measured once the panel is there:
  // it mounts a render after `open` turns true)
  const mounted = phase !== "closed";
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setView(Math.max(120, el.clientWidth - LABEL_W)));
    ro.observe(el);
    setView(Math.max(120, el.clientWidth - LABEL_W));
    return () => ro.disconnect();
  }, [mounted]);
  const trackW = view * zoom;
  const inner = Math.max(1, trackW - PAD_L - PAD_R);

  useLayoutEffect(() => {
    if (pending.current != null && bodyRef.current) bodyRef.current.scrollLeft = pending.current;
    pending.current = null;
  }, [zoom]);

  const total = tl?.total ?? 0;
  const at = Math.max(0, Math.min(total, index ?? total));
  const cur = tl ? blockAt(tl, Math.min(at, Math.max(0, total - 1))) : 0;

  /** Zoom around a point of the body (px from its left edge). */
  const zoomTo = (z: number, px?: number) => {
    const body = bodyRef.current;
    const next = Math.max(1, Math.min(MAX_ZOOM, z));
    if (!body || next === zoom) return;
    const x = px ?? LABEL_W + (body.clientWidth - LABEL_W) / 2;
    const frac = (body.scrollLeft + x - LABEL_W - PAD_L) / inner;
    const nextInner = view * next - PAD_L - PAD_R;
    pending.current = Math.max(0, frac * nextInner + PAD_L + LABEL_W - x);
    setZoom(next);
  };
  // Ctrl / ⌘ + wheel zooms the timeline (React's wheel listeners can't prevent the page zoom)
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const r = body.getBoundingClientRect();
      zoomTo(zoom * Math.exp(-e.deltaY * 0.004), e.clientX - r.left);
    };
    body.addEventListener("wheel", wheel, { passive: false });
    return () => body.removeEventListener("wheel", wheel);
  });

  // keep the block being sewn in view, and the needle when zoomed in. Short
  // blocks one after another (an imported machine file): the list jumps
  // instead of starting a new glide every few frames
  const lastScroll = useRef(0);
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !open) return;
    const top = RULER + ROW * cur;
    if (top < body.scrollTop + RULER || top + ROW > body.scrollTop + body.clientHeight) {
      const now = performance.now();
      body.scrollTo({ top: Math.max(0, top - RULER - ROW), behavior: playing && now - lastScroll.current > 600 ? "smooth" : "auto" });
      lastScroll.current = now;
    }
  }, [cur, open, playing]);
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !open || zoom === 1 || !total) return;
    const x = LABEL_W + PAD_L + (at / total) * inner;
    const left = body.scrollLeft + LABEL_W + 24;
    const right = body.scrollLeft + body.clientWidth - 24;
    if (x < left || x > right) body.scrollLeft = Math.max(0, x - LABEL_W - (body.clientWidth - LABEL_W) * (playing ? 0.15 : 0.5));
  }, [at, zoom, open, total, inner, playing]);

  const rows: RowInfo[] = useMemo(() => {
    if (!tl || !plan) return [];
    const out = tl.blocks.map((b) => {
      const t = seq[b.index]?.thread ?? plan.threads[b.index];
      const name = t ? t.name || [t.brand, t.code].filter(Boolean).join(" ") || t.color.toUpperCase() : `Colour ${b.index + 1}`;
      const seconds = tl.secondsAt[b.end] - tl.secondsAt[b.start];
      // the object of the block's first stitch: is it a colour of a gradient?
      let obj: DesignObject | undefined;
      for (let i = b.start; i < b.end && !obj; i++) if (plan.objects[i] < doc.objects.length) obj = doc.objects[plan.objects[i]];
      const g = obj?.stitch.type === "fill" ? obj.stitch.gradient : undefined;
      const title = [
        `${b.index + 1}. ${t ? colourTitle(t) : name}`,
        g ? `Colour ${g.layer + 1} of ${g.stops.length} of a gradient (${obj!.name.replace(/ · colour \d+$/, "")})` : obj ? obj.name : "",
        `${b.stitches.toLocaleString()} stitches · ${fmtTime(seconds)} on the machine`,
        b.trims.length ? `${b.trims.length} trim${b.trims.length === 1 ? "" : "s"}` : "",
        b.stops.length ? `${b.stops.length} stop${b.stops.length === 1 ? "" : "s"}` : "",
      ]
        .filter(Boolean)
        .join("\n");
      return {
        block: b,
        color: t?.color ?? "#888",
        title,
        name,
        seconds,
        gradient: g ? { group: g.group, layer: g.layer, of: g.stops.length, first: false, last: false } : undefined,
      };
    });
    // a bracket joins the neighbouring rows of one gradient
    out.forEach((r, i) => {
      if (!r.gradient) return;
      r.gradient.first = out[i - 1]?.gradient?.group !== r.gradient.group;
      r.gradient.last = out[i + 1]?.gradient?.group !== r.gradient.group;
    });
    return out;
  }, [tl, seq, plan, doc.objects]);

  const spans = useMemo(() => (tl && plan ? objectSpans(plan, tl.blocks) : []), [tl, plan]);

  // an object selected elsewhere (the layers, the canvas): its first stretch comes into view
  const selection = useStore((s) => s.selection);
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !open || playing || !selection.length || !total) return;
    const ids = new Set(selection);
    for (const [k, list] of spans.entries()) {
      const sp = list.find((x) => ids.has(doc.objects[x.obj]?.id));
      if (!sp) continue;
      const top = RULER + ROW * k;
      if (top < body.scrollTop + RULER || top + ROW > body.scrollTop + body.clientHeight) body.scrollTop = Math.max(0, top - RULER - ROW);
      const x0 = LABEL_W + PAD_L + (sp.start / total) * inner;
      const x1 = LABEL_W + PAD_L + (sp.end / total) * inner;
      if (x1 < body.scrollLeft + LABEL_W || x0 > body.scrollLeft + body.clientWidth) body.scrollLeft = Math.max(0, x0 - LABEL_W - 24);
      return;
    }
    // only when the selection changes, not on every zoom or plan
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, open]);

  if (phase === "closed" || !tl || !total) return null;

  const stitches = tl.stitchAt[total];
  const gap = Math.max(1, Math.ceil((total * 3) / inner));
  const step = tickStep(stitches, inner, 80);
  const ticks: { at: number; label: number }[] = [];
  // the ruler counts stitches; the bars are laid out by records
  for (let v = 0, r = 0; v <= stitches; v += step) {
    while (r < total && tl.stitchAt[r] < v) r++;
    ticks.push({ at: r, label: v });
  }

  const recordAt = (clientX: number) => {
    const el = rowsRef.current;
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(total, Math.round(((clientX - r.left) / Math.max(1, r.width)) * total)));
  };
  // the track scrubs; a click on an object's part of a bar selects it (a drag from there still scrubs)
  const scrubFrom = (e: RPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (e.button !== 0) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const seg = (e.target as HTMLElement).closest<HTMLElement>("[data-obj]");
    const x0 = e.clientX;
    let scrubbing = !seg;
    if (scrubbing) seek(recordAt(e.clientX));
    const move = (ev: PointerEvent) => {
      if (!scrubbing && Math.abs(ev.clientX - x0) < 4) return;
      scrubbing = true;
      seek(recordAt(ev.clientX));
    };
    followPointer(el, move, (ev, cancelled) => {
      if (scrubbing || !seg || cancelled) return;
      // the captured pointer sends click and dblclick to the track: a second click on the same part goes to its start
      const start = Number(seg.dataset.start);
      const again = lastClick.current && lastClick.current.start === start && ev.timeStamp - lastClick.current.t < 400;
      lastClick.current = again ? null : { start, t: ev.timeStamp };
      if (again) seek(start);
      else selectObject(Number(seg.dataset.obj), ev.shiftKey || ev.ctrlKey || ev.metaKey);
    });
  };

  const resizeFrom = (e: RPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const y0 = e.clientY;
    const h0 = Math.min(height, fit);
    const max = Math.max(MIN_H, Math.min(fit, window.innerHeight * 0.6));
    let h = h0;
    const move = (ev: PointerEvent) => {
      h = Math.round(Math.max(MIN_H, Math.min(max, h0 + y0 - ev.clientY)));
      setHeight(h);
    };
    followPointer(window, move, () => safeSetItem(HEIGHT_KEY, String(h)));
  };

  // a few blocks: the panel is only as tall as they need
  const fit = HEAD + RULER + rows.length * ROW + 10;
  const sewn = tl.stitchAt[at];
  const block = rows[cur];
  const left = tl.secondsAt[total] - tl.secondsAt[at];
  const hover = hover0 != null && total > 0 ? Math.min(hover0, total - 1) : null;
  const hoverRow = hover != null ? rows[blockAt(tl, hover)] : null;
  const cuts = tl.blocks.reduce((n, b) => n + b.trims.length, 0) + tl.blocks.filter((b) => b.ending === "color").length;
  return (
    <section
      className={`relative [grid-row:2] grid min-h-0 min-w-0 grid-rows-[40px_minmax(0,1fr)] border-t border-[var(--border)] bg-[var(--panel)] transition-[height] duration-[var(--dur-base)] ease-[var(--ease)] ${phase !== "open" ? "overflow-hidden" : ""}`}
      style={{
        height: Math.min(height, fit),
        ["--so-label" as string]: `${LABEL_W}px`,
        ["--so-row" as string]: `${ROW}px`,
        ["--so-bar" as string]: `${BAR}px`,
     }}
      aria-label="Stitch-out"
    >
      <div className="absolute -top-[calc(var(--sp-unit)*0.75)] right-0 left-0 z-[8] h-1.5 cursor-ns-resize after:absolute after:top-px after:left-1/2 after:-ml-[var(--sp-4-5)] after:h-1 after:w-9 after:rounded-[var(--r-2xs)] after:bg-[var(--border-strong)] after:opacity-0 after:transition-opacity after:duration-[var(--dur-fast)] after:ease-[var(--ease)] hover:after:opacity-100" onPointerDown={resizeFrom} title="Drag to resize" />
      <div className="@container flex min-w-0 items-center gap-2.5 overflow-hidden border-b border-[var(--border)] bg-[var(--bg)] pr-2 pl-2.5 max-[460px]:gap-0.5 max-[460px]:pr-1 max-[460px]:pl-2">
        <div className="inline-flex shrink-0 items-center gap-px rounded-[var(--r-full)] border border-[var(--border)] bg-[var(--bg-3)] p-0.5 [&>button]:h-6 [&>button]:w-[calc(var(--sp-unit)*6.5)] [&>button]:min-w-0 [&>button]:rounded-[var(--r-full)] [&>button]:border-0 [&>button]:bg-transparent [&>button]:p-0 [&>button]:text-[var(--text)] [&>button:hover]:bg-[var(--bg-2)] [&>button:disabled]:opacity-35" role="group" aria-label="Transport">
          <Btn variant="subtle" size="small" iconOnly title="To the start (Home)" aria-label="To the start" onClick={() => seek(0)}>
            <ArrowLeftToLine width={14} height={14} />
          </Btn>
          <Btn variant="subtle" size="small" iconOnly title="Previous colour block (Shift+←)" aria-label="Previous colour block" onClick={() => stepBlock(-1)}>
            <BlockPrevious width={15} height={15} />
          </Btn>
          <Btn variant={playing ? "primary" : "secondary"} size="small" iconOnly className="-my-0.5 mx-0.5 h-7 w-8 rounded-[var(--r-full)]" title={playing ? "Pause" : "Play"} aria-label={playing ? "Pause" : "Play"} aria-pressed={playing} onClick={togglePlay}>
            {playing ? <Pause width={14} height={14} /> : <Play width={14} height={14} />}
          </Btn>
          <Btn variant="subtle" size="small" iconOnly title="Next colour block (Shift+→)" aria-label="Next colour block" onClick={() => stepBlock(1)}>
            <BlockNext width={15} height={15} />
          </Btn>
          <Btn variant="subtle" size="small" iconOnly title="To the end (End)" aria-label="To the end" onClick={() => seek(total)}>
            <ArrowRightToLine width={14} height={14} />
          </Btn>
        </div>
        <div className="flex items-baseline gap-2.5 whitespace-nowrap tabular-nums @max-[460px]:hidden">
          <span className="" title="Stitches sewn so far">
            <b className="text-[length:var(--fs-lg)] font-semibold tracking-[var(--track-snug)]">{sewn.toLocaleString()}</b>
            <span className="text-[length:var(--fs-sm)] text-[var(--muted)]"> / {stitches.toLocaleString()}</span>
          </span>
          <span className="rounded-[var(--r-full)] bg-[var(--accent-soft)] px-1.5 py-px text-[length:var(--fs-xs)] font-semibold text-[var(--accent-text)] @max-[980px]:hidden">{Math.round((100 * at) / total)}%</span>
          <span className="font-mono text-[length:var(--fs-sm)] @max-[700px]:hidden" title={`Machine time at ${doc.machine.spm} stitches/min, including trims and colour changes`}>
            {fmtTime(tl.secondsAt[at])}
            <span className="text-[length:var(--fs-sm)] text-[var(--muted)]"> / {fmtTime(tl.secondsAt[total])}</span>
          </span>
          {left > 0 && <span className="text-[length:var(--fs-xs)] text-[var(--faint)] @max-[980px]:hidden">{fmtTime(left)} left</span>}
        </div>
        {block && (
          <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-[var(--r-full)] bg-[var(--bg-2)] pr-2 pl-1.5 text-[length:var(--fs-sm)] whitespace-nowrap min-w-0 @max-[700px]:hidden" title={block.title}>
            <i className="size-3 shrink-0 rounded-[var(--r-full)] shadow-[inset_0_0_0_1px_var(--swatch-edge)]" style={{ background: block.color}} />
            <span className="tabular-nums text-[var(--muted)]">{cur + 1}</span>
            <span className="truncate @max-[820px]:hidden">{block.name}</span>
            {block.gradient && <GradientTool width={12} height={12} className="shrink-0 text-[var(--accent-text)]" />}
          </span>
        )}
        <div className="min-w-0 flex-1" />
        <div className="@container inline-flex shrink-0 items-center gap-px rounded-[var(--r-full)] border border-[var(--border)] bg-[var(--bg-3)] p-0.5 [&>button]:h-6 [&>button]:w-[calc(var(--sp-unit)*6.5)] [&>button]:min-w-0 [&>button]:rounded-[var(--r-full)] [&>button]:border-0 [&>button]:bg-transparent [&>button]:p-0 [&>button]:text-[var(--text)] [&>button:hover]:bg-[var(--bg-2)] [&>button:disabled]:opacity-35 @max-[560px]:hidden @max-[460px]:inline-flex" role="group" aria-label="Timeline zoom">
          <Btn variant="subtle" size="small" iconOnly title="Zoom out (Ctrl+wheel)" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => zoomTo(zoom / 2)}>
            <ZoomOut width={13} height={13} />
          </Btn>
          <Btn variant="subtle" size="small" className="w-auto min-w-[calc(var(--sp-unit)*8.5)] px-1 text-[length:var(--fs-xs)] font-semibold tabular-nums" title="Fit the whole stitch-out" onClick={() => zoomTo(1)}>
            {zoom === 1 ? "Fit" : `${zoom >= 10 ? Math.round(zoom) : zoom.toFixed(1).replace(/\.0$/, "")}×`}
          </Btn>
          <Btn variant="subtle" size="small" iconOnly title="Zoom in (Ctrl+wheel)" aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => zoomTo(zoom * 2)}>
            <ZoomIn width={13} height={13} />
          </Btn>
        </div>
        <label className="inline-flex h-[calc(var(--sp-unit)*6.5)] shrink-0 items-center gap-1 rounded-[var(--r-full)] border border-[var(--border)] bg-[var(--bg-3)] pr-1 pl-2 text-[var(--muted)] @max-[460px]:hidden" title="Playback speed (stitches per second)">
          <Gauge width={13} height={13} className="@max-[820px]:hidden" />
          <SelectBox value={String(speed)} onChange={(e) => set({ anim: { ...useStore.getState().anim, speed: +e.target.value } })}>
            {SPEEDS.map((v) => (
              <option key={v} value={v}>
                {speedLabel(v)}
              </option>
            ))}
          </SelectBox>
        </label>
        <Btn
          variant={following ? "primary" : "subtle"}
          size="small"
          iconOnly
          title="Follow the needle: keep it in view on the canvas"
          aria-label="Follow the needle"
          aria-pressed={following}
          onClick={() => set({ anim: { ...useStore.getState().anim, follow: !following } })}
        >
          <FollowNeedle width={15} height={15} />
        </Btn>
        <Btn variant="subtle" size="small" iconOnly title="Record a stitch-out video — plays from the start at this speed and saves it as a video file" aria-label="Record a stitch-out video" onClick={recordVideo}>
          <Video width={15} height={15} />
        </Btn>
        <Btn variant="subtle" size="small" iconOnly title="Close (Esc)" aria-label="Close" onClick={closePlayer}>
          <X width={15} height={15} />
        </Btn>
      </div>
      <div className="grid min-h-0 overflow-auto overscroll-contain [scrollbar-width:thin]" ref={bodyRef} style={{ ["--rows" as string]: rows.length, gridTemplateColumns: `${LABEL_W}px ${trackW}px`}}>
        <div className="sticky left-0 z-[6] border-r border-[var(--border)] bg-[var(--panel)]">
          <div className="sticky top-0 z-[1] flex h-[calc(var(--sp-unit)*7.5)] items-center justify-between border-b border-[var(--border)] bg-[var(--panel)] pr-2.5 pl-3.5 text-[length:var(--fs-xs)] tabular-nums text-[var(--faint)]">
            <span className="inline-flex items-center gap-1" title="Colour blocks, in sewing order: a new one starts at each colour change or stop">
              {rows.length} block{rows.length === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1" title="Cuts: trims and colour changes">
              <Trim width={11} height={11} /> {cuts}
            </span>
          </div>
          {rows.map(({ block: b, color, name, title, seconds, gradient }) => {
            const isSelectedBlock = b.index === cur;
            const isDone = b.index < cur;
            return (
              <Btn
                key={b.index}
                variant="transparent"
                size="small"
                className={`relative flex h-[var(--so-row)] w-full items-center justify-start gap-2 rounded-[var(--r-md)] border-0 bg-transparent pr-2.5 pl-3.5 text-left text-[length:var(--fs-sm)] font-normal hover:bg-[var(--bg-2)] ${isSelectedBlock ? "bg-[var(--accent-soft)]" : "text-[var(--text)]"} ${isDone ? "text-[var(--muted)]" : ""}`}
                title={`${title}\nClick: go to this block`}
                onClick={() => seek(b.start)}
              >
                {gradient && (
                  <span
                    className={`absolute left-[calc(var(--sp-unit)*1.25)] bottom-0 w-1 border-l-[1.5px] border-[var(--select)] ${gradient.first ? "top-2 rounded-tl-[var(--r-sm)] border-t-[1.5px]" : "top-0"} ${gradient.last ? "bottom-2 rounded-bl-[var(--r-sm)] border-b-[1.5px]" : ""}`}
                    aria-hidden
                  />
                )}
                <i
                  className="size-3 shrink-0 rounded-[var(--r-full)]"
                  style={{
                    background: color,
                    boxShadow: isDone
                      ? "inset 0 0 0 1px color-mix(in srgb, var(--text) 22%, transparent), 0 0 0 1.5px var(--panel), 0 0 0 2.5px color-mix(in srgb, var(--hoop) 75%, transparent)"
                      : "inset 0 0 0 1px var(--swatch-edge)",
                 }}
                />
                <span className="min-w-[var(--sp-3-5)] text-right text-[length:var(--fs-xs)] tabular-nums text-[var(--faint)]">{b.index + 1}</span>
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {gradient && <GradientTool width={11} height={11} className="shrink-0 text-[var(--accent-text)]" />}
                <span className="shrink-0 text-[length:var(--fs-xs)] tabular-nums text-[var(--faint)]">
                  {b.stitches.toLocaleString()} · {fmtTime(seconds)}
                </span>
              </Btn>
            );
          })}
        </div>
        <div className="relative min-w-0 cursor-col-resize touch-none select-none [--so-l:12px] [--so-r:20px]" onPointerDown={scrubFrom} onPointerMove={(e) => setHover(recordAt(e.clientX))} onPointerLeave={() => setHover(null)}>
          {/* the readout under the pointer: its own layer, above the ruler and the needle */}
          <div className="pointer-events-none sticky top-0 z-[6] mr-[var(--so-r)] ml-[var(--so-l)] h-0">
            {hover != null && hoverRow && (
              <div
                className={`pointer-events-none absolute top-[calc(var(--sp-unit)*1.25)] ml-2 flex h-5 items-center gap-1.5 rounded-[var(--r-full)] bg-[var(--inverse)] pr-2 pl-1.5 text-[length:var(--fs-xs)] leading-none whitespace-nowrap text-[var(--inverse-fg)] tabular-nums shadow-[var(--shadow-sm),0_0_0_1px_var(--inverse-edge)] ${hover / total > 0.7 ? "[transform:translateX(calc(-100%-18px))]" : ""}`}
                style={{ left: pct(hover, total)}}
              >
                <i className="size-2 shrink-0 rounded-[var(--r-full)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--inverse-fg)_40%,transparent)]" style={{ background: hoverRow.color}} />
                <b className="font-semibold">{tl.stitchAt[hover].toLocaleString()}</b>
                <span className="border-l border-[color-mix(in_srgb,var(--inverse-fg)_30%,transparent)] pl-1.5">{fmtTime(tl.secondsAt[hover])}</span>
                {plan && doc.objects[plan.objects[hover]] && (
                  <span className="max-w-[calc(var(--sp-unit)*40)] truncate border-l border-[color-mix(in_srgb,var(--inverse-fg)_30%,transparent)] pl-1.5 opacity-80">{doc.objects[plan.objects[hover]].name}</span>
                )}
              </div>
            )}
          </div>
          <div className="sticky top-0 z-[4] h-[calc(var(--sp-unit)*7.5)] border-b border-[var(--border)] bg-[var(--panel)]">
            <div className="absolute inset-y-0 right-[var(--so-r)] left-[var(--so-l)]">
              {ticks.map((t) => (
                <span
                  key={t.label}
                  className="pointer-events-none absolute top-0 h-[calc(var(--sp-unit)*5.5)] border-l border-[var(--ruler-line)] pt-1 pl-1 text-[length:var(--fs-2xs)] whitespace-nowrap text-[var(--ruler-text)] tabular-nums"
                  style={{ left: pct(t.at, total)}}
                >
                  {t.label.toLocaleString()}
                </span>
              ))}
              {/* the colour sequence, sewn part in full colour */}
              <div className="absolute right-0 bottom-1 left-0 h-1 rounded-[var(--r-2xs)] bg-[var(--bg-2)]">
                {rows.map(({ block: b, color }) => (
                  <i
                    key={b.index}
                    className="absolute top-0 bottom-0 first:rounded-l-[var(--r-2xs)] last:rounded-r-[var(--r-2xs)]"
                    style={{
                      left: pct(b.start, total),
                      width: pct(b.end - b.start, total),
                      ["--c" as string]: color,
                      ["--sewn" as string]: `${Math.max(0, Math.min(1, (at - b.start) / Math.max(1, b.end - b.start))) * 100}%`,
                      background: "linear-gradient(90deg, var(--c) var(--sewn), color-mix(in srgb, var(--c) 35%, var(--panel)) var(--sewn))",
                   }}
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="relative h-[calc(var(--rows)*var(--so-row))] mr-[var(--so-r)] ml-[var(--so-l)]" ref={rowsRef}>
            {rows.map(({ block: b }) => (
              <div
                key={b.index}
                className={`absolute h-[var(--so-row)] left-[calc(-1*var(--so-l))] right-[calc(-1*var(--so-r))] even:bg-[color-mix(in_srgb,var(--text)_2.5%,transparent)] ${b.index === cur ? "bg-[var(--accent-soft)]" : ""}`}
                style={{ top: ROW * b.index}}
              />
            ))}
            <Tracks rows={rows} total={total} gap={gap} />
            {rows.map(({ block: b, color }) =>
              at > b.start ? (
                <div
                  key={b.index}
                  className={`pointer-events-none absolute top-[calc(50%-var(--so-bar)/2)] h-[var(--so-bar)] min-w-[calc(var(--sp-unit)*0.75)] rounded-[var(--r-md)] bg-[var(--c)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--text)_16%,transparent),inset_0_1px_0_var(--gloss)] ${b.index === cur && at < b.end ? "rounded-r-[var(--r-2xs)]" : ""}`}
                  style={{
                    top: ROW * b.index + (ROW - BAR) / 2,
                    left: pct(b.start, total),
                    width: pct(Math.min(at, b.end) - b.start, total),
                    ["--c" as string]: color,
                 }}
                />
              ) : null,
            )}
            <Segments rows={rows} spans={spans} total={total} inner={inner} tl={tl} />
            {hover != null && <div className="pointer-events-none absolute top-0 bottom-0 z-[3] w-px bg-[color-mix(in_srgb,var(--text)_35%,transparent)]" style={{ left: pct(hover, total)}} />}
          </div>
          <div className="pointer-events-none absolute top-0 bottom-0 z-[5] -ml-px w-0.5 bg-[var(--select)]" style={{ left: PAD_L + (at / total) * inner}}>
            <span className="sticky top-0 -ml-[calc(var(--sp-unit)*1.25)] block h-3.5 w-3 rounded-t-[var(--r-xs)] rounded-b-[var(--r-md)] bg-[var(--select)]" />
          </div>
        </div>
      </div>
    </section>
  );
}
