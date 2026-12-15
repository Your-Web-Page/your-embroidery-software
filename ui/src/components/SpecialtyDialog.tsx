// Stitch ▸ Specialty stitching: chenille/moss surface textures, and honest
// positioning guides for sequin, cording and boring devices.

import { useMemo, useState } from "react";
import { applyTexture, createDeviceGuides, deviceCandidates, specialtyObjects, textureCandidates, type DeviceKind, type TextureKind } from "../lib/specialty";
import { needleOfThread } from "../lib/needleBoard";
import { ensureNeedleThread } from "../lib/needleBoardStore";
import { setupOfDesign, spoolsOf, useMachineSetups } from "../lib/needleSetup";
import { useStore } from "../store";
import { NeedleSelect } from "./NeedleSelect";
import { Btn, Dialog, Num, Row, Seg, Toggle } from "./ui";

type Mode = "texture" | "device";

export function SpecialtyDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  useMachineSetups();
  const spools = spoolsOf(setupOfDesign(doc.machine.profile), doc.threads);
  const firstThread = doc.objects.find((o) => selection.includes(o.id))?.thread ?? doc.threads[0]?.id ?? "";
  const firstNeedle = needleOfThread(doc.threads.find((t) => t.id === firstThread));
  const [needle, setNeedle] = useState(() => Math.max(0, firstNeedle));
  const safeNeedle = spools.length ? Math.min(Math.max(0, needle), spools.length - 1) : 0;
  const [mode, setMode] = useState<Mode>("texture");
  const [texture, setTexture] = useState<TextureKind>("chenille");
  const [spacing, setSpacing] = useState(0.8);
  const [stitchLength, setStitchLength] = useState(5);
  const [underlay, setUnderlay] = useState(true);
  const [angle, setAngle] = useState(0);
  const [device, setDevice] = useState<DeviceKind>("sequin");
  const [cordWidth, setCordWidth] = useState(2.5);
  const [coverWidth, setCoverWidth] = useState(4.5);
  const [holeDiameter, setHoleDiameter] = useState(3);

  const selected = useMemo(() => specialtyObjects(doc, selection), [doc, selection]);
  const textureCount = textureCandidates(doc, selection);
  const textChosen = selected.filter((o) => !!o.text).length;
  const linkedChosen = selected.filter((o) => o.stitch.type === "fill" && (o.stitch.gradient || o.stitch.tartan || o.stitch.ramp?.group)).length;
  const deviceCount = deviceCandidates(doc, selection);
  const hasSelection = selection.length > 0;
  const canApply = hasSelection && (mode === "texture" ? textureCount > 0 : deviceCount > 0);

  const apply = () => {
    const s = useStore.getState();
    try {
      if (mode === "texture") {
        const r = applyTexture(selection, texture, { spacing, stitchLength, underlay, angle });
        if (!r.changed) return s.toast("Select a visible, unlocked solid-colour closed shape — lettering and gradient layers keep their own recipe", "error");
        s.toast(
          `${texture === "chenille" ? "Chenille" : "Moss"} texture on ${r.changed} object${r.changed === 1 ? "" : "s"}${r.skipped ? ` · ${r.skipped} open, locked, lettering or linked skipped` : ""}`,
          "success",
        );
      } else {
        const threadId = ensureNeedleThread(safeNeedle, true) ?? undefined;
        const r = createDeviceGuides(selection, device, { cordWidth, coverWidth, holeDiameter, thread: threadId });
        if (!r.changed) return s.toast("Select at least one visible, unlocked object with a path", "error");
        s.toast(
          `${device === "sequin" ? "Sequin placement" : device === "cording" ? "Cord channel and cover" : "Bore mark"}${r.changed === 1 ? "" : "s"} added${r.skipped ? ` · ${r.skipped} skipped` : ""}`,
          "success",
        );
      }
      onClose();
    } catch (e) {
      s.toast(`Specialty stitching failed: ${(e as Error).message || e}`, "error");
    }
  };

  return (
    <Dialog
      wide
      title="Specialty stitching"
      onClose={onClose}
      footer={
        <>
          <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">{hasSelection ? `${selected.length} object${selected.length === 1 ? "" : "s"} selected` : "Select objects first"}</span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!canApply}
            onClick={apply}
            title={
              !hasSelection
                ? "Select one or more objects first"
                : mode === "texture"
                  ? "Make a chenille or moss textured fill from the selected closed shapes"
                  : "Add the device positioning guides to the design"
            }
          >
            {mode === "texture" ? "Apply texture" : "Add guides"}
          </Btn>
        </>
      }
    >
      <Seg
        value={mode}
        onChange={setMode}
        options={[
          ["texture", "Chenille & moss", "Soft surface textures made from ordinary fill stitches"],
          ["device", "Sequins, cording & boring", "Positioning geometry and stop marks for machine attachments"],
        ]}
        style={{ marginBottom: "var(--sp-3)"}}
      />

      {mode === "texture" ? (
        <>
          <Row label="Texture" title="Chenille: dense tatami with long, varied surface stitches. Moss: open meander texture.">
            <Seg
              value={texture}
              onChange={(v) => {
                setTexture(v);
                setSpacing(v === "chenille" ? 0.8 : 2.6);
                setStitchLength(v === "chenille" ? 5 : 3);
              }}
              options={[
                ["chenille", "Chenille", "Dense tatami with long, randomly varied surface stitches and an optional underlay"],
                ["moss", "Moss", "Open meander texture with short loops — a mossy, organic surface"],
              ]}
            />
          </Row>
          <Row
            label={texture === "chenille" ? "Row spacing" : "Meander size"}
            title={
              texture === "chenille"
                ? "Distance between the tatami rows. Closer rows are denser and heavier; 0.6–1.0 mm gives a full chenille texture."
                : "Size of the meander loops. Larger loops are more open and moss-like; smaller loops are denser."
            }
          >
            <Num value={spacing} unit="mm" step={0.1} min={texture === "chenille" ? 0.45 : 1} max={texture === "chenille" ? 2.5 : 8} onChange={setSpacing} />
          </Row>
          <Row
            label="Surface stitch"
            title="Longest surface stitch. Longer stitches catch more light and make the texture softer; the machine's maximum still applies."
          >
            <Num value={stitchLength} unit="mm" step={0.5} min={1.5} max={9} onChange={setStitchLength} />
          </Row>
          <Row label="Fill angle" title="Angle of the texture rows; an object that is already a fill keeps its own angle">
            <Num value={angle} unit="°" step={5} min={-90} max={90} digits={0} onChange={setAngle} />
          </Row>
          <Row label="Underlay" title="Sew a foundation under the texture. On for pile and stretch fabrics; off for light, open effects.">
            <Toggle on={underlay} onChange={setUnderlay} />
          </Row>
          <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
            {texture === "chenille"
              ? "This is a chenille-style surface sewn with ordinary tatami fill stitches — no special chenille attachment or proprietary chain-stitch command is needed or written."
              : "This is a moss-style open meander sewn with ordinary fill stitches. It stays a normal machine file; no specialist moss device is required."}
          </p>
          {!hasSelection && <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--accent-text)]">Select one or more closed shapes to texture.</p>}
          {hasSelection && !textureCount && (
            <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--accent-text)]">
              {selected.length === 0
                ? "The selected objects are hidden or locked."
                : textChosen && linkedChosen
                  ? "Lettering and gradient/tartan layers keep their own stitch recipe; choose a plain closed shape to texture."
                  : textChosen
                    ? "Lettering keeps its editable recipe — chenille or moss would replace it. Choose a plain closed shape to texture."
                    : linkedChosen
                      ? "This gradient/tartan layer is linked to its group; texturing it would detach it. Choose a plain closed shape."
                      : "None of the selected objects is a visible, unlocked closed shape. Chenille and moss fills need a closed outline."}
            </p>
          )}
        </>
      ) : (
        <>
          <Row label="Device" title="The machine attachment the guide is prepared for">
            <Seg
              value={device}
              onChange={setDevice}
              options={[
                ["sequin", "Sequin", "A placement run for a sequin attachment"],
                ["cording", "Cording", "Paired cord-channel lines plus a satin cover"],
                ["boring", "Boring", "A stopped cross mark at each hole position"],
              ]}
            />
          </Row>
          <Row label="Guide needle" title="Needle for the placement run, channel lines, cover satin or bore mark">
            <NeedleSelect
              value={safeNeedle}
              onChange={setNeedle}
              style={{ minWidth: "calc(var(--sp-unit) * 42.5)"}}
              title="Needle for the placement run, channel lines, cover satin or bore mark"
            />
          </Row>
          {device === "cording" ? (
            <>
              <Row label="Cord width" title="Gap between the two channel guide lines — the cord sits between them">
                <Num value={cordWidth} unit="mm" step={0.1} min={0.3} max={8} onChange={setCordWidth} />
              </Row>
              <Row label="Cover width" title="Width of the satin sewn over the cord after it is laid in the channel">
                <Num value={coverWidth} unit="mm" step={0.1} min={0.5} max={14} onChange={setCoverWidth} />
              </Row>
            </>
          ) : device === "boring" ? (
            <Row label="Hole size" title="Diameter of the diamond/cross mark; bore the hole at the stopped centre">
              <Num value={holeDiameter} unit="mm" step={0.5} min={0.6} max={12} onChange={setHoleDiameter} />
            </Row>
          ) : (
            <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]" style={{ marginTop: "0"}}>
              A single running placement path is created from each selected outline. Set the sequin device to follow the path; the file carries the stitch
              positions, not sequin codes.
            </p>
          )}
          <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
            {device === "sequin" &&
              "These guides deliberately do not claim native sequin commands: DST, PES, JEF and the other interchange formats do not carry them. Thread and set up the sequin device manually, then follow the stopped placement path."}
            {device === "cording" &&
              "Stop after the channel lines, lay the cord between them, then sew the cover satin. The machine file does not contain proprietary cording-device commands."}
            {device === "boring" &&
              "Stop at each cross and bore the hole with the machine's boring device. The cross is positioning geometry; no proprietary bore command is written into the file."}
          </p>
          {!hasSelection && <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--accent-text)]">Select one or more objects with an outline first.</p>}
          {hasSelection && !deviceCount && <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--accent-text)]">The selection has no usable paths.</p>}
        </>
      )}
    </Dialog>
  );
}
