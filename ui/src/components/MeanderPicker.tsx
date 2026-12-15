// Meander fill pattern: three basic grids or decorative meander tiles
// (bundled in the engine). Previews are drawn from the tiles' segments,
// repeated along their two repeat vectors.

import { ChevronDown, Magnifier as Search, Xmark as X } from "@gravity-ui/icons";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button as HeroButton } from "@heroui/react";
import { Btn, Grip, placeNear, useDismiss, useMovable, TextInput } from "./ui";
import { engine } from "../engine/client";
import type { MeanderPattern, MeanderTile } from "../types";

let tilesLoad: Promise<MeanderTile[]> | null = null;
export function loadTiles(): Promise<MeanderTile[]> {
  tilesLoad ??= engine.meanderTiles().catch(() => {
    tilesLoad = null;
    return [];
  });
  return tilesLoad;
}

function useTiles(): MeanderTile[] | null {
  const [tiles, setTiles] = useState<MeanderTile[] | null>(null);
  useEffect(() => {
    let live = true;
    loadTiles().then((t) => live && setTiles(t));
    return () => {
      live = false;
    };
  }, []);
  return tiles;
}

// the built-in basic grids as tiles (2.5 mm cells, as at the default scale)
const A = 2.5;
const H = (A * Math.sqrt(3)) / 2;
type Lattice = MeanderTile & { pattern: MeanderPattern; title: string };
const LATTICES: Lattice[] = [
  {
    pattern: "square",
    id: "square",
    name: "Square",
    title: "Square grid — crisp right-angle turns for a classic meander",
    shift0: [A, 0],
    shift1: [0, A],
    lines: [
      [0, 0, A, 0],
      [0, 0, 0, A],
    ],
  },
  {
    pattern: "triangle",
    id: "triangle",
    name: "Triangle",
    title: "Triangle grid — angular, zig-zagging quilting texture",
    shift0: [A, 0],
    shift1: [A / 2, H],
    lines: [
      [0, 0, A, 0],
      [0, 0, A / 2, H],
      [A, 0, A / 2, H],
    ],
  },
  {
    pattern: "hexagon",
    id: "hexagon-lattice",
    name: "Honeycomb",
    title: "Honeycomb grid — organic, cell-like quilting pattern",
    shift0: [Math.sqrt(3) * A, 0],
    shift1: [(Math.sqrt(3) * A) / 2, 1.5 * A],
    lines: [
      [0, 0, 0, A],
      [0, 0, (-Math.sqrt(3) * A) / 2, -0.5 * A],
      [0, 0, (Math.sqrt(3) * A) / 2, -0.5 * A],
    ],
  },
];

/** A tile repeated over a square window around its centre. */
export function TilePreview({ tile, size = 44 }: { tile: MeanderTile; size?: number }) {
  const d = useMemo(() => {
    const [a, b] = [tile.shift0, tile.shift1];
    const span = Math.max(
      Math.hypot(...a),
      Math.hypot(...b),
      ...tile.lines.flatMap(([x1, y1, x2, y2]) => [Math.abs(x1), Math.abs(y1), Math.abs(x2), Math.abs(y2)]),
    );
    const half = span * 1.25;
    const parts: string[] = [];
    const reach = Math.ceil((half * 2) / Math.max(1e-6, Math.min(Math.hypot(...a), Math.hypot(...b)))) + 2;
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++) {
        const ox = i * a[0] + j * b[0];
        const oy = i * a[1] + j * b[1];
        if (Math.abs(ox) > half + span || Math.abs(oy) > half + span) continue;
        for (const [x1, y1, x2, y2] of tile.lines)
          parts.push(`M${(x1 + ox).toFixed(2)} ${(y1 + oy).toFixed(2)}L${(x2 + ox).toFixed(2)} ${(y2 + oy).toFixed(2)}`);
      }
    return { path: parts.join(""), half };
  }, [tile]);
  return (
    <svg className="block flex-none rounded-[var(--r-sm)] bg-[var(--bg-2)] text-[var(--text)]" width={size} height={size} viewBox={`${-d.half} ${-d.half} ${2 * d.half} ${2 * d.half}`} aria-hidden>
      <path d={d.path} fill="none" stroke="currentColor" strokeWidth={1.1} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Pick the meander pattern: a basic grid (`tile` undefined) or a decorative tile. */
export function MeanderPicker({
  pattern,
  tile,
  onPick,
}: {
  pattern?: MeanderPattern;
  tile?: string;
  onPick: (p: { pattern?: MeanderPattern; tile?: string }) => void;
}) {
  const tiles = useTiles();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const cur: MeanderTile | undefined = tile ? tiles?.find((t) => t.id === tile) : LATTICES.find((l) => l.pattern === (pattern ?? "square"));
  return (
    <>
      <HeroButton
        ref={btn}
        variant={open ? "primary" : "secondary"}
        className="justify-between gap-2"
        onPress={() => setOpen((v) => !v)}
      >
        <span className="inline-flex items-center gap-2">
          {cur ? <TilePreview tile={cur} size={26} /> : <span className="block flex-none rounded-[var(--r-sm)] bg-[var(--bg-2)] text-[var(--text)]" style={{ width: "calc(var(--sp-unit) * 6.5)", height: "calc(var(--sp-unit) * 6.5)"}} />}
          <span>{cur?.name ?? tile ?? "Square"}</span>
        </span>
        <ChevronDown width={13} height={13} />
      </HeroButton>
      {open && btn.current && (
        <MeanderMenu
          anchor={btn.current}
          tiles={tiles ?? []}
          pattern={pattern}
          tile={tile}
          onPick={(p) => {
            onPick(p);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function MeanderMenu({
  anchor,
  tiles,
  pattern,
  tile,
  onPick,
  onClose,
}: {
  anchor: HTMLElement;
  tiles: MeanderTile[];
  pattern?: MeanderPattern;
  tile?: string;
  onPick: (p: { pattern?: MeanderPattern; tile?: string }) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");
  const [pos, setPos] = useState({ left: 0, top: 0, maxHeight: 420 });
  const mv = useMovable();
  useLayoutEffect(() => {
    const p = placeNear(anchor.getBoundingClientRect(), 336, { align: "end", maxHeight: 460, minBelow: 360 });
    setPos({ left: p.left, top: p.top, maxHeight: p.maxHeight! });
  }, [anchor]);
  useDismiss(true, onClose, [ref, anchor]);
  const s = q.trim().toLowerCase();
  const shown = tiles.filter((t) => !s || t.id.toLowerCase().includes(s) || t.name.toLowerCase().includes(s));
  const lattices = LATTICES.filter((l) => !s || l.name.toLowerCase().includes(s));
  return createPortal(
    <div
      className="fixed z-[var(--z-popover)] flex w-[calc(var(--sp-unit)*84)] flex-col gap-2 overflow-hidden rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--overlay)] p-2 text-[var(--overlay-foreground)] shadow-[var(--shadow-md)]"
      ref={ref}
      style={{ ...pos, transform: mv.moved ? `translate(${mv.off[0]}px, ${mv.off[1]}px)` : undefined}}
      data-movable
    >
      <Grip grip={mv.grip} label="Meander pattern" />
      <label className="flex flex-1 items-center gap-1 rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--field-background)] py-0 pr-1 pl-2 text-[var(--field-placeholder)] focus-within:border-[var(--select)]">
        <Search width={13} height={13} />
        <TextInput autoFocus placeholder={`Search ${tiles.length + LATTICES.length} patterns`} value={q} onChange={(e) => setQ(e.target.value)} />
        {q && (
          <Btn variant="subtle" size="small" iconOnly onClick={() => setQ("")} title="Clear search" aria-label="Clear search">
            <X width={12} height={12} />
          </Btn>
        )}
      </label>
      <div className="mx-[-4px] min-h-0 flex-1 overflow-y-auto px-1">
        {lattices.length > 0 && (
          <>
            <div className="sticky top-0 z-[1] bg-[var(--overlay)] px-1.5 pt-1.5 pb-1 text-[length:var(--fs-xs)] font-semibold tracking-[var(--track-label)] text-[var(--muted)] uppercase">Basic grids</div>
            <div className="grid grid-cols-5 gap-1 px-0.5 pt-0.5 pb-1.5">
              {lattices.map((l) => (
                <Btn
                  key={l.id}
                  variant={!tile && (pattern ?? "square") === l.pattern ? "primary" : "secondary"}
                  size="small"
                  className="h-auto min-w-0 flex-col gap-1 rounded-[var(--r-md)] border border-transparent bg-transparent p-2 text-[length:var(--fs-2xs)] font-normal text-[var(--muted)] hover:bg-[var(--bg-2)] hover:text-[var(--text)]"
                  title={l.title}
                  onClick={() => onPick({ pattern: l.pattern, tile: undefined })}
                >
                  <TilePreview tile={l} />
                  <span className="max-w-full truncate">{l.name}</span>
                </Btn>
              ))}
            </div>
          </>
        )}
        {shown.length > 0 && (
          <>
            <div className="sticky top-0 z-[1] bg-[var(--overlay)] px-1.5 pt-1.5 pb-1 text-[length:var(--fs-xs)] font-semibold tracking-[var(--track-label)] text-[var(--muted)] uppercase">Decorative tiles · {shown.length}</div>
            <div className="grid grid-cols-5 gap-1 px-0.5 pt-0.5 pb-1.5">
              {shown.map((t) => (
                <Btn
                  key={t.id}
                  variant={tile === t.id ? "primary" : "secondary"}
                  size="small"
                  className="h-auto min-w-0 flex-col gap-1 rounded-[var(--r-md)] border border-transparent bg-transparent p-2 text-[length:var(--fs-2xs)] font-normal text-[var(--muted)] hover:bg-[var(--bg-2)] hover:text-[var(--text)]"
                  title={`${t.name} — decorative meander tile`}
                  onClick={() => onPick({ tile: t.id })}
                >
                  <TilePreview tile={t} />
                  <span className="max-w-full truncate">{t.name}</span>
                </Btn>
              ))}
            </div>
          </>
        )}
        {!shown.length && !lattices.length && (
          <p className="px-2.5 py-1.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            No pattern matches “{q}”.
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
}
