// The right-hand dock's panels: the design (hoop, fabric, machine, design
// options) and the selection's properties. The Layers panel, the Issues panel
// and the stitch options have files of their own.

import { Eye, EyeSlash as EyeOff, Lock, LockOpen as Unlock } from "@gravity-ui/icons";
import { HiddenStitchingSection, ObjectHiddenSection } from "./HiddenStitching";
import { StitchOptions } from "./StitchOptions";
import { CommandsSection } from "./CommandsSection";
import { MachineSettings } from "./MachineSettings";
import { FabricLookRows } from "./FabricLook";
import { openKnockdown } from "./KnockdownDialog";
import { TextProperties, useSelectedTextGroup } from "./Lettering";
import { TransformPanel } from "./TransformPanel";
import { NeedlePicker } from "./NeedlePicker";
import { defaultDesignOptions, nodeCount } from "../lib/geometry";
import { useStore } from "../store";
import type { DesignObject, DesignOptions } from "../types";
import { HoopShapeRow, MaterialSection } from "./MaterialPanel";
import { hoopCopy, rememberHoop, sameHoop, setupOfDesign, useMachineSetups } from "../lib/needleSetup";
import { fitHoopToDesign } from "../lib/actions";
import { Num, PatternInput, Row, Section, Toggle, SelectBox, Seg, Btn } from "./ui";
import { formatPattern, parsePattern } from "../lib/patterns";
import { guidePair, withRippleGuide } from "../lib/rippleGuide";
import { clonesOf, unlinkClone } from "../lib/clones";
import { applyPatterns, patternPair } from "../lib/stitchPatterns";
import { ElementInfoSection } from "./ElementInfo";
import { differingSettings, EditTargets, settingLabel } from "./editTargets";
import { mapObjects } from "../lib/docEdit";

const STITCH_TYPE_LABEL: Record<DesignObject["stitch"]["type"], string> = {
  fill: "Fill",
  satin: "Satin",
  running: "Running",
  applique: "Appliqué",
  manual: "Manual",
  none: "No stitch",
};

export function ScenePanel() {
  const doc = useStore((s) => s.doc);
  const commit = useStore((s) => s.commit);
  const fabricAll = useStore((s) => s.fabricAll);
  useMachineSetups();
  const setup = setupOfDesign(doc.machine.profile);
  const hoops = setup.hoops;
  const hoopIdx = hoops.findIndex((h) => sameHoop(h, doc.hoop));
  return (
    <div className="px-3 pb-5 pt-2.5">
      <Section title="Hoop">
        <Row label="Preset" title="Choose a standard embroidery hoop size, or enter custom dimensions below">
          <SelectBox
            style={{ width: "100%" }}
            value={hoopIdx}
            onChange={(e) => {
              const h = hoops[+e.target.value];
              if (h) {
                commit((d) => ({ ...d, hoop: hoopCopy(h) }));
                // the next new design starts in this hoop too, as in the title bar
                rememberHoop(h);
              }
            }}
          >
            <option value={-1}>Custom</option>
            {hoops.map((h, i) => (
              <option key={i} value={i}>
                {h.name}
              </option>
            ))}
          </SelectBox>
        </Row>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          <Row compact label="W" title="Hoop sewing area width in mm">
            <Num
              value={doc.hoop.width}
              unit="mm"
              step={5}
              min={20}
              onChange={(v) => commit((d) => ({ ...d, hoop: { ...d.hoop, width: v, name: "Custom" } }))}
            />
          </Row>
          <Row compact label="H" title="Hoop sewing area height in mm">
            <Num
              value={doc.hoop.height}
              unit="mm"
              step={5}
              min={20}
              onChange={(v) => commit((d) => ({ ...d, hoop: { ...d.hoop, height: v, name: "Custom" } }))}
            />
          </Row>
        </div>
        <HoopShapeRow />
        <Row
          label="Custom size"
          className="!grid-cols-[minmax(0,1fr)] !gap-1.5"
          title="Any frame: type its width and height above, or fit a hoop round the whole design"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <Btn
              variant="subtle"
              size="small"
              title={
                doc.objects.length
                  ? "A custom hoop round the whole design with a 10 mm margin, the design centred in it"
                  : "Add something to the design first, then fit a hoop round it"
              }
              onClick={fitHoopToDesign}
              disabled={!doc.objects.length}
            >
              Fit to design
            </Btn>
            <Btn
              variant="subtle"
              size="small"
              title="Change the machine, add or remove its hoops, and set the colour in each needle"
              onClick={() => useStore.getState().setDialog("needles")}
            >
              Machine settings…
            </Btn>
          </div>
        </Row>
        <Row label="Fabric inside" title="Fill the hoop with the fabric colour in the vector and stitch views. Off: the hoop is shown as an outline only">
          <Toggle on={fabricAll} onChange={(v) => useStore.getState().set({ fabricAll: v })} />
        </Row>
      </Section>
      <Section title="Fabric">
        <MaterialSection />
      </Section>
      <HiddenStitchingSection />
      <DesignOptionsSection />
      <MachineSettings />
      <Section title="Fabric look" defaultOpen={false}>
        <FabricLookRows />
      </Section>
    </div>
  );
}

/** Design-wide stitch processing (applied when the plan is built, objects stay as drawn). */
function DesignOptionsSection() {
  const doc = useStore((s) => s.doc);
  const o = doc.options ?? defaultDesignOptions();
  const set = (p: Partial<DesignOptions>) => useStore.getState().commit((d) => ({ ...d, options: { ...(d.options ?? defaultDesignOptions()), ...p } }));
  return (
    <Section title="Stitch processing">
      <Row label="Basting" title="Long stitches sewn first to hold fabric and stabiliser together (floating, hard-to-hoop items)">
        <SelectBox style={{ width: "100%" }} value={o.basting} onChange={(e) => set({ basting: e.target.value as DesignOptions["basting"] })}>
          <option value="none">None</option>
          <option value="box">Box around the design</option>
          <option value="contour">Following the design</option>
        </SelectBox>
      </Row>
      {o.basting !== "none" && (
        <>
          <Row label="Distance" title="Gap between the design and the basting stitch">
            <Num value={o.bastingMargin} unit="mm" step={1} min={0} max={40} onChange={(v) => set({ bastingMargin: v })} />
          </Row>
          <Row label="Stitch length" title="Length of each basting stitch — longer stitches are easier to unpick afterwards">
            <Num value={o.bastingLength} unit="mm" step={0.5} min={2} max={10} onChange={(v) => set({ bastingLength: v })} />
          </Row>
        </>
      )}
      <KnockdownRow o={o} set={set} />
      <Row
        label="Avoid holes"
        title="A fill's travel stitches keep off needle holes it already made, so the needle doesn't strike one spot again and again: less torn fabric, fewer broken needles"
      >
        <Toggle on={o.avoidHoles ?? true} onChange={(v) => set({ avoidHoles: v })} />
      </Row>
      <Row
        label="Hide travel"
        title="A gap of up to 12 mm to the next object that later stitching covers all along is sewn across instead of trimmed: fewer trims, faster sewing. Off: trimmed"
      >
        <Toggle on={o.hiddenTravel ?? true} onChange={(v) => set({ hiddenTravel: v })} />
      </Row>
    </Section>
  );
}

/** Knockdown in Design ▸ Stitch processing: on/off and what it is; the settings are in the knockdown dialog. */
function KnockdownRow({ o, set }: { o: DesignOptions; set: (p: Partial<DesignOptions>) => void }) {
  const fabricColor = useStore((s) => s.fabricColor);
  const on = !!o.knockdown;
  return (
    <Row label="Knockdown" title="A light mesh sewn first under the whole design to flatten pile fabrics like towels, fleece and faux fur">
      <span className="flex min-w-0 items-center gap-1.5">
        <Toggle on={on} onChange={(v) => set(v ? { knockdown: true, knockdownColor: o.knockdownColor || fabricColor } : { knockdown: false })} />
        {on && (
          <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">
            {(o.knockdownLayers ?? 2) === 2 ? "crossed" : "single"} · {o.knockdownSpacing ?? 2} mm
          </span>
        )}
        <Btn
          variant="subtle"
          size="small"
          title="Open knockdown stitch settings for the whole design or selected objects"
          onClick={() => openKnockdown("design")}
        >
          Edit…
        </Btn>
      </span>
    </Row>
  );
}

/** Properties of several selected objects: transform, align, colour. */
function MultiProperties({ objects }: { objects: DesignObject[] }) {
  const ids = objects.map((o) => o.id);
  const types = [...new Set(objects.map((o) => STITCH_TYPE_LABEL[o.stitch.type]))];
  return (
    <div className="px-3 pb-5 pt-2.5">
      <div className="flex items-center gap-2 pb-2 pt-0.5 text-[length:var(--fs-md)] font-semibold">
        <span className="min-w-0 flex-1">{objects.length} objects</span>
        <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">{types.join(" · ")}</span>
      </div>
      {(() => {
        const pair = guidePair(objects);
        if (!pair) return null;
        return (
          <Section title="Ripple guide">
            <p className="mx-0.5 my-1 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1-5)" }}>
              Copies of “{pair.ripple.name}” will follow “{pair.guide.name}”
              {pair.guide.stitch.type === "satin" && pair.guide.paths.length >= 2 ? ", fitted between its rails" : ""}. The guide object is absorbed into the
              ripple.
            </p>
            <Btn
              variant="primary"
              size="small"
              title="Attach the selected guide object to this ripple so copies follow its path"
              onClick={() => {
                useStore.getState().commit((d) => withRippleGuide(d, pair.ripple.id, pair.guide.id));
                useStore.getState().set({ selection: [pair.ripple.id] });
              }}
            >
              Use as ripple guide
            </Btn>
          </Section>
        );
      })()}
      {(() => {
        const pair = guidePair(objects) ? null : patternPair(objects);
        if (!pair) return null;
        return (
          <Section title="Stitch pattern" defaultOpen={false}>
            <p className="mx-0.5 my-1 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1-5)" }}>
              Apply over “{pair.target.name}”: lines add a needle drop wherever stitches cross them, and closed shapes omit needle drops inside them.
            </p>
            <Btn
              size="small"
              title="Attach the selected shapes as a stitch pattern on the target object"
              onClick={() => {
                useStore.getState().commit((d) =>
                  applyPatterns(
                    d,
                    pair.target.id,
                    pair.patterns.map((p) => p.id),
                  ),
                );
                useStore.getState().set({ selection: [pair.target.id] });
              }}
            >
              Use {pair.patterns.length > 1 ? `these ${pair.patterns.length}` : "it"} as stitch pattern
            </Btn>
          </Section>
        );
      })()}
      <Section title="Transform">
        <TransformPanel objects={objects} />
      </Section>
      <MultiStitchOptions objects={objects} />
      <Section title="Needle">
        <NeedlePicker objects={objects} />
      </Section>
      <CommandsSection objects={objects} />
      <ElementInfoSection ids={ids} />
    </div>
  );
}

const TYPE_LABEL: Record<string, string> = {
  fill: "Fill",
  satin: "Satin",
  running: "Line",
  applique: "Appliqué",
  manual: "Manual stitch",
  none: "No stitches",
  zigzag: "Zig-zag",
};

/**
 * Several objects selected: their stitch settings, one panel per stitch type,
 * each change going to every selected object of that type. Linked clones
 * follow their original and gradient or tartan layers are edited as a set,
 * so they're left out here.
 */
function MultiStitchOptions({ objects }: { objects: DesignObject[] }) {
  const editable = objects.filter((o) => !o.clone && !o.locked && !(o.stitch.type === "fill" && (o.stitch.gradient || o.stitch.tartan)));
  const skipped = objects.length - editable.length;
  const groups = new Map<string, DesignObject[]>();
  for (const o of editable) groups.set(o.stitch.type, [...(groups.get(o.stitch.type) ?? []), o]);
  if (!groups.size)
    return skipped ? (
      <Section title="Stitch options">
        <p className="mx-0.5 my-1 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
          Linked clones, locked objects, gradients and tartans are edited one at a time: select just one to change its stitch options.
        </p>
      </Section>
    ) : null;
  return (
    <>
      {[...groups].map(([type, objs]) => {
        const differ = differingSettings(objs);
        return (
          <Section
            key={type}
            title={`Stitch options · ${TYPE_LABEL[type] ?? type}${groups.size > 1 || objs.length !== objects.length ? ` (${objs.length})` : ""}`}
          >
            <p className="mx-0.5 my-1 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1-5)" }}>
              {objs.length > 1 ? `Changes apply to all ${objs.length}.` : "Changes apply to this one only."}
              {differ.length > 0 &&
                ` They differ in ${differ.slice(0, 5).map(settingLabel).join(", ")}${differ.length > 5 ? ` and ${differ.length - 5} more` : ""}: the values shown are the first one's.`}
            </p>
            <EditTargets.Provider value={objs.map((o) => o.id)}>
              <StitchOptions o={objs[0]} />
            </EditTargets.Provider>
          </Section>
        );
      })}
      {skipped > 0 && (
        <p className="mx-0.5 my-1 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
          {skipped} not included: linked clones, locked objects, gradients and tartans are edited one at a time.
        </p>
      )}
    </>
  );
}

export function PropertiesPanel() {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const textGroup = useSelectedTextGroup();
  if (textGroup) return <TextProperties group={textGroup} />;
  const sel = doc.objects.filter((o) => selection.includes(o.id));
  // the colour layers of one gradient are edited as one object
  const gradGroup = sel[0]?.stitch.type === "fill" ? sel[0].stitch.gradient?.group : undefined;
  const oneGradient = !!gradGroup && sel.every((x) => x.stitch.type === "fill" && x.stitch.gradient?.group === gradGroup);
  if (sel.length > 1 && !oneGradient) return <MultiProperties objects={sel} />;
  if (!sel.length)
    return (
      <div className="px-3 pb-5 pt-2.5">
        <div className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]" style={{ padding: "var(--sp-2-5) var(--sp-0-5)" }}>
          Select an object to see its stitch and transform settings. Hoop, fabric and machine settings are under Design.
        </div>
      </div>
    );
  const o = oneGradient
    ? [...sel].sort(
        (a, b) => ((a.stitch as { gradient?: { layer: number } }).gradient?.layer ?? 0) - ((b.stitch as { gradient?: { layer: number } }).gradient?.layer ?? 0),
      )[0]
    : sel[0];
  return (
    <div className="px-3 pb-5 pt-2.5">
      <div className="flex items-center gap-2 pb-2 pt-0.5 text-[length:var(--fs-md)] font-semibold">
        <span
          className="size-3.5 flex-none rounded-[var(--r-sm)] border border-[var(--swatch-edge)]"
          style={{ background: doc.threads.find((t) => t.id === o.thread)?.color }}
        />
        <span className="min-w-0 flex-1">{o.name}</span>
        <Btn
          variant="transparent"
          size="small"
          iconOnly
          className="size-7 min-w-7 p-0"
          title={o.visible ? "Hide object (hidden objects are not stitched or exported)" : "Show object on the canvas and in the stitch-out"}
          onClick={() => useStore.getState().updateObject(o.id, { visible: !o.visible })}
        >
          {o.visible ? <Eye width={14} height={14} /> : <EyeOff width={14} height={14} />}
        </Btn>
        <Btn
          variant="transparent"
          size="small"
          iconOnly
          className="size-7 min-w-7 p-0"
          title={o.locked ? "Unlock object so it can be edited on the canvas" : "Lock object so it can't be moved or edited by accident"}
          onClick={() => useStore.getState().updateObject(o.id, { locked: !o.locked })}
        >
          {o.locked ? <Unlock width={14} height={14} /> : <Lock width={14} height={14} />}
        </Btn>
      </div>
      <Section title="Transform">
        <TransformPanel objects={[o]} />
        <Row label="Nodes" title="Total path points in this object">
          {nodeCount(o)}
        </Row>
      </Section>
      {!oneGradient && (
        <Section title="Needle">
          <NeedlePicker objects={[o]} />
        </Section>
      )}
      {!!o.patterns?.length && (
        <Section title="Stitch patterns">
          <PatternList o={o} />
        </Section>
      )}
      {o.clone ? (
        <Section title="Clone">
          <CloneInfo o={o} />
        </Section>
      ) : (
        <Section title="Stitch options">
          <StitchOptions o={o} />
        </Section>
      )}
      {!o.clone && <ObjectHiddenSection o={o} />}
      <CommandsSection objects={oneGradient ? sel : [o]} />
      <ElementInfoSection ids={oneGradient ? sel.map((x) => x.id) : [o.id]} />
    </div>
  );
}

/** A linked clone: what it follows, its own fill angle, and unlinking it. */
function CloneInfo({ o }: { o: DesignObject }) {
  const doc = useStore((s) => s.doc);
  const link = o.clone!;
  const src = doc.objects.find((x) => x.id === link.of);
  const fill = o.stitch.type === "fill" ? o.stitch : null;
  const setLink = (patch: Partial<typeof link>) => useStore.getState().updateObject(o.id, { clone: { ...link, ...patch } });
  return (
    <>
      <p className="mx-0.5 my-1 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1-5)" }}>
        Follows “{src?.name ?? "?"}”: its shape and stitch settings, moved, turned and scaled with this clone. Edit the original to update all its clones.
      </p>
      {fill && (
        <Row label="Own angle" title="Keep a custom fill angle on this clone instead of rotating the original's angle with it">
          <span className="flex min-w-0 items-center gap-1.5">
            <Toggle on={link.angle != null} onChange={(on) => setLink({ angle: on ? fill.angle : undefined })} />
            {link.angle != null && <Num value={link.angle} step={5} min={-180} max={180} digits={0} unit="°" onChange={(v) => setLink({ angle: v })} />}
          </span>
        </Row>
      )}
      <div className="flex min-w-0 items-center gap-1.5" style={{ marginTop: "var(--sp-1-5)" }}>
        {src && (
          <Btn size="small" title="Select the original object that this clone follows" onClick={() => useStore.getState().select([src.id])}>
            Select original
          </Btn>
        )}
        <Btn
          variant="subtle"
          size="small"
          title="Turn this into an independent copy that no longer follows the original"
          onClick={() => useStore.getState().commit((d) => mapObjects(d, o.id, (x) => unlinkClone(x)))}
        >
          Unlink
        </Btn>
      </div>
    </>
  );
}

/** Below an original: how many clones follow it. */
export function cloneCount(doc: { objects: DesignObject[] }, id: string) {
  return clonesOf(doc as never, id).length;
}

/** The stitch patterns drawn over an object: what each does, its interval, removing it. */
function PatternList({ o }: { o: DesignObject }) {
  const pats = o.patterns ?? [];
  const set = (k: number, patch: Partial<(typeof pats)[number]> | null) =>
    useStore.getState().updateObject(o.id, { patterns: pats.flatMap((p, i) => (i !== k ? [p] : patch ? [{ ...p, ...patch }] : [])) });
  return (
    <>
      {pats.map((p, k) => (
        <div key={k} className="mb-2 border-b border-[var(--border)] pb-2 last:mb-0 last:border-b-0 last:pb-0">
          <Row label={`Pattern ${k + 1}`} title="Lines add a needle drop wherever stitches cross them; closed shapes omit needle drops inside them">
            <Seg
              value={p.add && p.remove ? "both" : p.add ? "add" : p.remove ? "remove" : null}
              options={[
                ["add", "Add points", "Add needle drops where stitches cross this pattern"],
                ["remove", "Leave out", "Omit needle drops inside this pattern"],
                ["both", "Both", "Both add needle drops along the edge and omit points inside"],
              ]}
              onChange={(v) => set(k, v === "add" ? { add: true, remove: false } : v === "remove" ? { add: false, remove: true } : { add: true, remove: true })}
            />
          </Row>
          {p.add && (
            <Row
              label="Interval"
              title="Which crossings get a needle drop, in turn — e.g. “2” for every second crossing or “2 1” for a repeating rhythm — plus how many crossings to skip first"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <PatternInput
                  value={p.interval}
                  placeholder="1"
                  parse={(t) => parsePattern(t, { min: 1, max: 20, integer: true })}
                  format={(v) => (v?.length ? formatPattern(v) : "")}
                  onChange={(v) => set(k, { interval: v })}
                />
                <span title="Number of crossings to skip before starting the interval">
                  <Num
                    label="Crossings to skip first"
                    value={p.offset}
                    step={1}
                    min={0}
                    max={50}
                    digits={0}
                    unit="skip"
                    onChange={(v) => set(k, { offset: Math.round(v) })}
                  />
                </span>
              </span>
            </Row>
          )}
          <Btn variant="subtle" size="small" title="Remove this stitch pattern from the object" onClick={() => set(k, null)}>
            Remove pattern
          </Btn>
        </div>
      ))}
    </>
  );
}
