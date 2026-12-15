// Floating bar while a reference picture is adjusted on the canvas: opacity,
// behind / over the stitches, grey, mirror, size, fit, lock, digitize, delete.

import { ArrowRotateLeft as RotateCcw, ArrowsExpand as Maximize, ArrowsExpandHorizontal as FlipHorizontal2, Check, Lock, TrashBin as Trash2 } from "@gravity-ui/icons";
import { Digitize } from "../icons/stitch";
import { pending } from "../lib/actions";
import { fitReferenceToHoop, referenceBytes, removeReference, updateReference } from "../lib/references";
import { useStore } from "../store";
import { Grip, Num, RangeSlider, Seg, useMovable, Btn } from "./ui";

export function ReferenceBar({ id }: { id: string }) {
  const r = useStore((s) => s.doc.references?.find((x) => x.id === id));
  const mv = useMovable("refbar");
  if (!r) return null;
  const set = (patch: Parameters<typeof updateReference>[1]) => updateReference(id, patch);
  const done = () => useStore.getState().set({ refEdit: null });
  // live while dragging the slider, one undo step at the end
  const opacityLive = (v: number) => updateReference(id, { opacity: v / 100 }, true);
  const aspect = r.width / r.height;
  return (
    <div
      className="absolute top-[calc(var(--sp-unit)*8.5)] left-[calc(var(--sp-unit)*8.5)] z-[15] flex max-w-[calc(100%-150px)] items-center gap-1.5 overflow-x-auto rounded-[var(--r-full)] border border-[var(--border)] bg-[var(--bg-3)] px-1.5 py-1 pl-3 text-xs whitespace-nowrap shadow-[var(--shadow)]"
      onPointerDown={(e) => e.stopPropagation()}
      style={{ transform: mv.moved ? `translate(${mv.off[0]}px, ${mv.off[1]}px)` : undefined}}
      data-movable
    >
      <Grip grip={mv.grip} vertical />
      <span className="max-w-[calc(var(--sp-unit)*35)] overflow-hidden font-semibold text-ellipsis" title={r.name}>
        {r.name}
      </span>
      <label className="inline-flex items-center gap-1 text-[var(--muted)]" title="Reference opacity — lower it so your stitches stand out clearly while tracing">
        <RangeSlider
          className="w-[calc(var(--sp-unit)*19)]"
          min={5}
          max={100}
          step={1}
          aria-label="Reference opacity"
          value={Math.round(r.opacity * 100)}
          // one undo step per drag or key press; a click that changes nothing leaves none
          onPointerDown={() => useStore.getState().checkpoint()}
          onPointerUp={() => useStore.getState().dropCheckpoint()}
          onKeyDown={(e) => {
            if (!e.repeat && /^(Arrow|Page|Home|End)/.test(e.key)) useStore.getState().checkpoint();
          }}
          onKeyUp={() => useStore.getState().dropCheckpoint()}
          onChange={(_, d) => opacityLive(d.value)}
        />
        <span className="text-[length:var(--fs-xs)] whitespace-nowrap text-[var(--muted)] tabular-nums">{Math.round(r.opacity * 100)}%</span>
      </label>
      <Seg
        label="Placement"
        value={r.placement}
        options={
          [
            ["behind", "Behind", "Place the picture behind your stitches"],
            ["over", "Over", "Overlay the picture on top of stitches like tracing paper"],
          ] as const
        }
        onChange={(v) => set({ placement: v })}
      />
      <Btn
        variant={r.grayscale ? "primary" : "subtle"}
        size="small"
        iconOnly
        aria-label="Greyscale"
        aria-pressed={!!r.grayscale}
        onClick={() => set({ grayscale: !r.grayscale })}
        title="Show in greyscale — helps coloured threads stand out while tracing"
      >
        <span className="block size-3.5 rounded-[var(--r-full)] border-[1.5px] border-current bg-[linear-gradient(90deg,currentColor_50%,transparent_50%)]" />
      </Btn>
      <Btn
        variant={r.flip ? "primary" : "subtle"}
        size="small"
        iconOnly
        aria-label="Mirror horizontally"
        aria-pressed={!!r.flip}
        onClick={() => set({ flip: !r.flip })}
        title="Mirror the reference picture horizontally"
      >
        <FlipHorizontal2 width={15} height={15} />
      </Btn>
      <div className="h-[var(--sp-4-5)] w-px bg-[var(--border)]" />
      <label className="inline-flex items-center gap-1 text-[var(--muted)]" title="Reference width — height scales in proportion">
        W
        <Num
          value={r.width}
          unit="mm"
          step={1}
          min={1}
          digits={1}
          onChange={(w) => set({ width: w, height: w / aspect, x: r.x + (r.width - w) / 2, y: r.y + (r.height - w / aspect) / 2 })}
        />
      </label>
      <label className="inline-flex items-center gap-1 text-[var(--muted)]" title="Reference height — width scales in proportion">
        H
        <Num
          value={r.height}
          unit="mm"
          step={1}
          min={1}
          digits={1}
          onChange={(h) => set({ height: h, width: h * aspect, x: r.x + (r.width - h * aspect) / 2, y: r.y + (r.height - h) / 2 })}
        />
      </label>
      <Btn variant="subtle" size="small" iconOnly aria-label="Fit to hoop" onClick={() => fitReferenceToHoop(id)} title="Scale and centre the picture inside the hoop">
        <Maximize width={15} height={15} />
      </Btn>
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        aria-label="Straighten"
        onClick={() => set({ rotation: 0 })}
        disabled={!r.rotation}
        title={r.rotation ? `Reset rotation from ${r.rotation}° back to 0°` : "Picture is already straight (0°)"}
      >
        <RotateCcw width={15} height={15} />
      </Btn>
      <div className="h-[var(--sp-4-5)] w-px bg-[var(--border)]" />
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        aria-label="Auto-digitize"
        title="Auto-digitize this picture into embroidery stitches"
        onClick={async () => {
          pending.image = await referenceBytes(r);
          useStore.getState().set({ refEdit: null });
          useStore.getState().setDialog("digitize");
        }}
      >
        <Digitize width={15} height={15} />
      </Btn>
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        aria-label="Lock picture"
        title="Lock the picture in place so you can't move it by accident (unlock in Layers ▸ References)"
        onClick={() => {
          set({ locked: true });
          done();
        }}
      >
        <Lock width={15} height={15} />
      </Btn>
      <Btn variant="subtle" size="small" iconOnly aria-label="Remove picture" title="Remove this reference picture from the design (Del)" onClick={() => removeReference(id)}>
        <Trash2 width={15} height={15} />
      </Btn>
      <Btn variant="primary" size="small" onClick={done} title="Finish adjusting the reference picture (Enter)">
        <Check width={14} height={14} /> Done
      </Btn>
    </div>
  );
}
