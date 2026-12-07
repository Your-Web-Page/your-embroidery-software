// Monogram library: initials, a classic layout and a real stitched ornament
// frame, previewed schematically before it is placed in the hoop.

import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { uid } from "../lib/geometry";
import {
  createMonogram,
  fitMonogramToHoop,
  MONOGRAM_FRAMES,
  MONOGRAM_LAYOUTS,
  monogramExtent,
  monogramInitials,
  type MonogramFrame,
  type MonogramLayout,
} from "../lib/monogram";
import { DEFAULT_FONT, embroideryFonts, fontLabel, type FontEntry } from "../lib/fonts";
import { useStore } from "../store";
import type { Thread } from "../types";
import { Btn, Dialog, Num, Row, Seg, SelectBox, TextInput } from "./ui";

const LAYOUT_OPTIONS = MONOGRAM_LAYOUTS.map((l) => [l.id, l.label, l.hint] as const);

function Preview({ initials, layout, frame, color }: { initials: string; layout: MonogramLayout; frame: MonogramFrame; color: string }) {
  const letters = [...(initials || "A")];
  const count = letters.length;
  const xs = count === 1 ? [180] : count === 2 ? [125, 235] : [84, 180, 276];
  const sizes = count === 3 ? [34, 24, 34] : count === 2 ? [40, 40] : [48];
  const ys =
    layout === "oval"
      ? count === 3
        ? [111, 99, 111]
        : [108, 108]
      : layout === "diamond"
        ? count === 3
          ? [113, 95, 113]
          : [108, 108]
        : layout === "crest"
          ? count === 3
            ? [108, 101, 108]
            : [108, 108]
          : count === 3
            ? [110, 105, 110]
            : [108, 108];
  return (
    <div
      style={{
        display: "grid",
        placeItems: "center",
        background: "var(--bg-3, var(--panel))",
        border: "1px solid var(--border)",
        borderRadius: 8,
        minHeight: 238,
        overflow: "hidden",
      }}
    >
      <svg viewBox="0 0 360 220" width="100%" height="238" role="img" aria-label="Monogram preview" style={{ color, maxWidth: 520 }}>
        <g fill="none" stroke="currentColor" strokeWidth="1.7" opacity="0.9">
          {frame === "ellipse" && <ellipse cx="180" cy="108" rx="145" ry="86" />}
          {frame === "diamond" && <polygon points="180,17 327,108 180,201 33,108" />}
          {frame === "ribbon" && (
            <g>
              <path d="M176 166 C143 170 119 185 91 176 C68 169 70 154 88 157 C102 159 107 174 87 182" />
              <path d="M184 166 C217 170 241 185 269 176 C292 169 290 154 272 157 C258 159 253 174 273 182" />
              <ellipse cx="153" cy="168" rx="22" ry="11" transform="rotate(-18 153 168)" />
              <ellipse cx="207" cy="168" rx="22" ry="11" transform="rotate(18 207 168)" />
              <ellipse cx="180" cy="168" rx="7" ry="8" />
            </g>
          )}
          {frame === "laurel" && (
            <g fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.2">
              {Array.from({ length: 14 }, (_, i) => {
                const t = (i / 14) * Math.PI * 2 - Math.PI / 2;
                if (Math.abs(t + Math.PI / 2) < 0.36) return null;
                const x = 180 + Math.cos(t) * 145;
                const y = 110 + Math.sin(t) * 87;
                const deg = (Math.atan2(Math.cos(t) * 87, -Math.sin(t) * 145) * 180) / Math.PI;
                return <ellipse key={i} cx={x} cy={y} rx="19" ry="7" transform={`rotate(${deg} ${x} ${y})`} />;
              })}
            </g>
          )}
          {frame === "shield" && <path d="M35 32 H325 Q330 32 329 42 L317 112 Q303 166 180 205 Q57 166 43 112 L31 42 Q30 32 35 32 Z" />}
        </g>
        {letters.map((ch, i) => (
          <text
            key={`${ch}-${i}`}
            x={xs[i]}
            y={ys[i]}
            textAnchor="middle"
            fill="currentColor"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontSize={sizes[i]}
            fontWeight="600"
          >
            {ch}
          </text>
        ))}
      </svg>
    </div>
  );
}

export function MonogramDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const [raw, setRaw] = useState("ABC");
  const [layout, setLayout] = useState<MonogramLayout>("classic");
  const [frame, setFrame] = useState<MonogramFrame>("ellipse");
  const [size, setSize] = useState(60);
  const [font, setFont] = useState(DEFAULT_FONT);
  const [fonts, setFonts] = useState<FontEntry[]>([]);
  const [threadId, setThreadId] = useState(doc.threads[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const initials = monogramInitials(raw);
  const extent = monogramExtent(size);
  const chosen = doc.threads.find((t) => t.id === threadId) ?? doc.threads[0];
  const fits = extent.width <= doc.hoop.width + 0.5 && extent.height <= doc.hoop.height + 0.5;

  useEffect(() => {
    if (!doc.threads.some((t) => t.id === threadId)) setThreadId(doc.threads[0]?.id ?? "");
  }, [doc.threads, threadId]);

  useEffect(() => {
    let live = true;
    embroideryFonts()
      .then((all) => live && setFonts(all.filter((f) => f.kind === "embroidery" && (!f.download || f.installed))))
      .catch(() => live && setFonts([]));
    return () => {
      live = false;
    };
  }, []);

  const preview = useMemo(
    () => ({
      initials,
      layout,
      frame,
      color: chosen?.color ?? "#1f2a56",
    }),
    [initials, layout, frame, chosen?.color],
  );

  const add = async () => {
    if (!initials || busy) return;
    setBusy(true);
    const s = useStore.getState();
    let addedThread: Thread | undefined;
    let thread = chosen;
    if (!thread) {
      addedThread = { id: uid("t"), name: "Navy", color: "#1f2a56", brand: "", code: "" };
      thread = addedThread;
    }
    try {
      const made = await createMonogram({
        initials,
        layout,
        frame,
        size,
        font,
        thread: thread.id,
        center: [s.doc.hoop.width / 2, s.doc.hoop.height / 2],
      });
      if (!made.length) throw new Error("No monogram objects were created");
      const fitted = fitMonogramToHoop(made, s.doc.hoop);
      const objects = fitted.objects;
      s.addObjects(objects, addedThread ? [addedThread] : undefined);
      s.select(objects.map((o) => o.id));
      s.toast(
        `Monogram “${initials}” added · ${layout} layout${frame === "none" ? "" : ` with ${frame} frame`}${fitted.scaled ? " · fitted inside the hoop" : ""}`,
        "success",
      );
      onClose();
    } catch (e) {
      s.toast(`Monogram failed: ${(e as Error).message}`, "error");
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Monogram library"
      wide
      onClose={onClose}
      footer={
        <>
          <span className="hint">
            {initials
              ? `About ${extent.width} × ${extent.height} mm${fits ? "" : " — the placed result will be fitted to the hoop"}. Initials stay editable after placing.`
              : "Enter one to three letters or digits"}
          </span>
          <div className="spacer" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            onClick={add}
            disabled={!initials || busy}
            title={!initials ? "Enter one to three initials" : "Add the initials and ornament frame to the design"}
          >
            {busy ? <Loader2 size={14} className="ml-spin" /> : <Plus size={14} />} Add monogram
          </Btn>
        </>
      }
    >
      <p className="hint" style={{ marginTop: 0 }}>
        Choose the initials, layout and ornament. The letters are real parametric lettering: double-click them on the canvas to change the text again.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: 18, alignItems: "start" }}>
        <div>
          <Preview {...preview} />
          <p className="hint" style={{ marginBottom: 0 }}>
            Schematic preview — the canvas shows the exact stitched result after adding.
          </p>
        </div>
        <div>
          <Row label="Initials" title="Letters or digits, one to three (typically first, last, middle)">
            <TextInput
              value={raw}
              maxLength={3}
              aria-label="Monogram initials"
              onChange={(_, d) =>
                setRaw(
                  d.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .slice(0, 3),
                )
              }
              style={{ width: 110, letterSpacing: "0.18em", fontSize: 18, fontWeight: 600 }}
            />
          </Row>
          <Row label="Layout">
            <Seg value={layout} options={LAYOUT_OPTIONS} onChange={setLayout} />
          </Row>
          <Row label="Lettering font" title="The installed embroidery font the initials are digitized in">
            <SelectBox value={font} onChange={(e) => setFont(e.target.value)} style={{ width: "100%" }} aria-label="Monogram lettering font">
              {!fonts.length && <option value={DEFAULT_FONT}>{fontLabel(DEFAULT_FONT)}</option>}
              {fonts.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.name}
                </option>
              ))}
            </SelectBox>
          </Row>
          <Row label="Frame">
            <SelectBox value={frame} onChange={(e) => setFrame(e.target.value as MonogramFrame)} style={{ width: "100%" }} aria-label="Monogram ornament frame">
              {MONOGRAM_FRAMES.map((f) => (
                <option key={f.id} value={f.id} title={f.hint}>
                  {f.label}
                </option>
              ))}
            </SelectBox>
          </Row>
          <p className="hint" style={{ marginTop: -2 }}>
            {MONOGRAM_FRAMES.find((f) => f.id === frame)?.hint}
          </p>
          <Row label="Overall size" title="Approximate outer width of the finished monogram">
            <Num value={size} min={20} max={120} step={2} unit="mm" digits={0} onChange={setSize} />
          </Row>
          <Row label="Thread" title="The thread for both letters and ornament">
            {doc.threads.length ? (
              <SelectBox value={chosen?.id ?? ""} onChange={(e) => setThreadId(e.target.value)} style={{ width: "100%" }} aria-label="Monogram thread">
                {doc.threads.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.code ? `(${t.code})` : ""} · {t.color.toUpperCase()}
                  </option>
                ))}
              </SelectBox>
            ) : (
              <span className="hint">A navy thread will be added with the monogram.</span>
            )}
          </Row>
          <p className="hint">
            Placement is centred in the current hoop ({doc.hoop.width} × {doc.hoop.height} mm).
          </p>
        </div>
      </div>
    </Dialog>
  );
}
