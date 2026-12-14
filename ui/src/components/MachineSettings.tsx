// The machine of this design and how it sews: preset, stitch-out (ties,
// lock shapes, trims, stitch lengths) and the time estimate's values. Saved
// with the design, so it lives in the Design tab of the dock (each part is
// a collapsible section there).

import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { cutterOf } from "../lib/cuts";
import { currentPreset, DST_DEFAULTS, presetById } from "../lib/machines";
import { presetIdOf, profileOfSetup, setupOfDesign } from "../lib/needleSetup";
import { useStore } from "../store";
import { LockPicker } from "./LockPicker";
import { SettingsPresetOptions } from "./MachineOptions";
import { Num, Row, Section as DockSection, Toggle, SelectBox, Btn } from "./ui";

function Section({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <DockSection title={title} defaultOpen={false}>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </DockSection>
  );
}

export function MachineSettings() {
  const m = useStore((s) => s.doc.machine);
  const commit = useStore((s) => s.commit);
  const up = (p: Partial<typeof m>) => commit((d) => ({ ...d, machine: { ...d.machine, ...p } }));
  const { preset: found, modified } = currentPreset(m);
  // the settings the design started from; the machine itself is set in Machine, hoop & needles
  const preset = presetById(presetIdOf(m.profile)) ?? found;
  const setup = setupOfDesign(m.profile);
  const profile = profileOfSetup(setup);
  const apply = (id: string) => {
    const p = presetById(id);
    // the preset's values over the design's own: lock stitches (not part of a
    // preset) stay; a preset without a cutter clears the old one. The machine
    // and its hoops stay as they are.
    if (p) commit((d) => ({ ...d, machine: { ...d.machine, cutter: undefined, cutOver: undefined, ...p.values } }));
  };
  const needleWord = setup.needles === 1 ? "needle" : "needles";
  const hoopWord = setup.hoops.length === 1 ? "hoop" : "hoops";
  const fmtField = (w: number, h: number) => `${w / 10} × ${h / 10} cm`;
  const cut = cutterOf(m);
  return (
    <>
      <Section
        title="Machine"
        hint={`${setup.name}: ${setup.needles} ${needleWord} and ${setup.hoops.length} ${hoopWord}. Change the machine, its hoops and the needles in Machine, hoop & needles.`}
      >
        <Row label="Machine & hoop" title="The machine, its hoops and the needles are set in one place">
          <span className="dz-inline">
            <b>{setup.name}</b>
            <Btn size="small" onClick={() => useStore.getState().setDialog("needles")} title="Choose the machine, its hoop and the needle colours">
              Machine, hoop & needles…
            </Btn>
          </span>
        </Row>
        <Row label="Settings preset" title="Sets the stitch-out and time settings below; saved with the design">
          <span className="dz-inline">
            <SelectBox value={preset?.id ?? "custom"} onChange={(e) => apply(e.target.value)}>
              {!preset && <option value="custom">Custom</option>}
              <SettingsPresetOptions />
            </SelectBox>
            {preset && modified && (
              <>
                <span className="badge warn" title="Changed since the preset was applied">
                  edited
                </span>
                <Btn size="small" onClick={() => apply(preset.id)} title={`Back to the ${preset.name} settings`}>
                  <RotateCcw size={12} /> Reset
                </Btn>
              </>
            )}
          </span>
        </Row>
        {profile && (
          <div className="mc-card">
            <dl className="mc-facts">
              <div title="Number of needles — single-needle machines pause so you can rethread at every colour change">
                <dt>Needles</dt>
                <dd>{setup.needles}</dd>
              </div>
              <div title={profile.speed ? `${profile.speed.spm} stitches per minute — ${profile.speed.source}` : "Rated top embroidery speed"}>
                <dt>Top speed</dt>
                <dd>{profile.speed ? `${profile.speed.spm} stitches/min` : "—"}</dd>
              </div>
              <div title="Largest embroidery area the machine can sew">
                <dt>Field</dt>
                <dd>{profile.field.width > 0 ? fmtField(profile.field.width, profile.field.height) : "Any hoop"}</dd>
              </div>
              <div title="Stitch file formats this machine reads (preferred format first)">
                <dt>Reads</dt>
                <dd>{profile.formats.map((f) => "." + f.toUpperCase()).join(" ")}</dd>
              </div>
              {profile.maxStitches && (
                <div title={profile.maxStitches.source}>
                  <dt>Stitches</dt>
                  <dd>≤ {profile.maxStitches.value.toLocaleString()}</dd>
                </div>
              )}
              {profile.maxColorChanges && (
                <div title={profile.maxColorChanges.source}>
                  <dt>Colour changes</dt>
                  <dd>≤ {profile.maxColorChanges.value}</dd>
                </div>
              )}
            </dl>
            <p className="hint">Hoops: {setup.hoops.length ? setup.hoops.map((h) => h.name).join(", ") : "none yet — add one in Machine, hoop & needles"}.</p>
          </div>
        )}
      </Section>
      <Section title="Stitch-out">
        <Row label="Tie-in / tie-off" title="Tiny anchor stitches at the start and end of every piece so the thread won't unravel">
          <Toggle on={m.ties} onChange={(v) => up({ ties: v })} />
        </Row>
        {m.ties && (
          <>
            <Row label="Start lock" title="Anchor stitch shape where a piece begins so the thread stays secure">
              <LockPicker value={m.lockStart ?? "halfStitch"} onChange={(v) => up({ lockStart: v })} />
            </Row>
            <Row label="End lock" title="Anchor stitch shape where a piece ends so the thread won't pull loose">
              <LockPicker value={m.lockEnd ?? "halfStitch"} onChange={(v) => up({ lockEnd: v })} />
            </Row>
            {[m.lockStart, m.lockEnd].some((l) => l && l !== "halfStitch" && l !== "backForth") && (
              <Row label="Lock size" title="Scale of the shaped anchor stitches — larger locks hold tighter on loose fabrics">
                <Num value={m.lockScale ?? 100} unit="%" step={10} min={30} max={300} digits={0} onChange={(v) => up({ lockScale: v })} />
              </Row>
            )}
            {[m.lockStart, m.lockEnd].includes("backForth") && (
              <Row label="Lock length" title="Length of each back-and-forth anchor stitch">
                <Num value={m.lockLength ?? 0.7} unit="mm" step={0.1} min={0.2} max={3} onChange={(v) => up({ lockLength: v })} />
              </Row>
            )}
          </>
        )}
        <Row label="Trim jumps over" title="Jumps longer than this add a tie-off and thread cut instead of leaving a loose thread across the fabric">
          <Num value={m.trimDistance} unit="mm" step={0.5} min={0.5} onChange={(v) => up({ trimDistance: v })} />
        </Row>
        <Row label="Thread cutter" title="Which jumps your machine cuts by itself — the rest show as loose threads in the preview and count as hand trims">
          <SelectBox
            value={cut.kind}
            onChange={(e) => {
              const kind = e.target.value as typeof cut.kind;
              up(kind === "trims" ? { cutter: undefined, cutOver: undefined } : { cutter: kind, cutOver: kind === "jumps" ? cut.over : undefined });
            }}
          >
            <option value="trims">Cuts every trim</option>
            <option value="jumps">Cuts longer jumps only</option>
            <option value="none">None: snip by hand</option>
          </SelectBox>
        </Row>
        {cut.kind === "jumps" && (
          <Row
            label="Cuts jumps over"
            title="Match the jump trimming length set on your machine — shorter jumps stay as loose threads (Brother and Baby Lock: 5 mm by default, 5–50 mm)"
          >
            <Num value={cut.over} unit="mm" step={1} min={0} max={50} digits={0} onChange={(v) => up({ cutOver: v })} />
          </Row>
        )}
        <Row label="Min. stitch" title="Drop stitches shorter than this — prevents thread nests, stiff bumps and needle breaks">
          <Num value={m.minStitch} unit="mm" step={0.05} min={0} onChange={(v) => up({ minStitch: v })} />
        </Row>
        <Row label="Max. stitch" title="Split stitches longer than this — prevents loose loops that can snag and pull">
          <Num value={m.maxStitch} unit="mm" step={0.5} min={2} max={12.7} onChange={(v) => up({ maxStitch: v })} />
        </Row>
      </Section>
      <Section
        title="DST file"
        hint="DST has no trim command: a trim is a short run of jumps that returns to the same point. Different Tajima models expect different runs, so this profile is saved with the design and used for every DST export."
      >
        <Row label="Trim jumps" title="The run of jumps the machine reads as a trim; three is the interchange convention, some Tajima models trim on five.">
          <SelectBox value={String(m.dstTrimJumps ?? DST_DEFAULTS.trimJumps)} onChange={(e) => up({ dstTrimJumps: Number(e.target.value) })}>
            <option value="3">3 jumps — standard</option>
            <option value="5">5 jumps — Tajima profile</option>
            <option value="7">7 jumps</option>
            <option value="9">9 jumps</option>
          </SelectBox>
        </Row>
        <Row
          label="Trim jump size"
          title="Each jump in the trim run moves this far and returns. The run always nets zero, so the next stitch starts where it should."
        >
          <Num value={m.dstTrimSize ?? DST_DEFAULTS.trimSize} unit="mm" step={0.1} min={0.1} max={2} onChange={(v) => up({ dstTrimSize: v })} />
        </Row>
        <Row label="Wilcom terminator" title="Append 0x1A after the DST end record: some transfer tools and older machines expect it.">
          <Toggle on={!!m.dstTerminator} onChange={(v) => up({ dstTerminator: v })} />
        </Row>
        <Row label="Pad to 512 bytes" title="Zero-pad after the end record to a full 512-byte block for transfer tools that expect fixed-size files.">
          <Toggle on={!!m.dstPad} onChange={(v) => up({ dstPad: v })} />
        </Row>
      </Section>
      <Section
        title="Time estimates"
        hint="The rated top speed: dense designs with short stitches run slower. A one-needle machine waits for you to rethread at every colour change."
      >
        <Row label="Speed" title="Rated sewing speed in stitches per minute — used to estimate stitch-out time">
          <Num value={m.spm} unit="spm" step={50} min={100} digits={0} onChange={(v) => up({ spm: v })} />
        </Row>
        <Row label="Trim time" title="Estimated seconds added for each thread trim">
          <Num value={m.trimSeconds} unit="s" step={1} min={0} onChange={(v) => up({ trimSeconds: v })} />
        </Row>
        <Row label="Colour change" title="Estimated seconds added for each colour change (longer on single-needle machines while you rethread)">
          <Num value={m.colorChangeSeconds} unit="s" step={1} min={0} onChange={(v) => up({ colorChangeSeconds: v })} />
        </Row>
      </Section>
    </>
  );
}
