// Lettering & logo styles for repeat orders: save the selected objects'
// stitching and threads, then apply the recipe to another selection. Shapes
// and lettering stay put; every stitch setting and colour follows the style.

import { useEffect, useMemo, useState } from "react";
import { useStore } from "../store";
import {
  applyStyleTemplate,
  deleteStyleTemplate,
  listStyleTemplates,
  renameStyleTemplate,
  saveSelectionAsTemplate,
  STITCH_KIND_LABEL,
  styleKinds,
  styleThreads,
  type StyleTemplate,
} from "../lib/styleTemplates";
import { Btn, Dialog, Row, TextInput, Toggle } from "./ui";

const kindLabel = (type: keyof typeof STITCH_KIND_LABEL) => STITCH_KIND_LABEL[type];

export function StyleTemplatesDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const [templates, setTemplates] = useState<StyleTemplate[]>(() => listStyleTemplates());
  const [selectedId, setSelectedId] = useState<string | null>(() => listStyleTemplates()[0]?.id ?? null);
  const [name, setName] = useState("");
  const [rename, setRename] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [applyNames, setApplyNames] = useState(false);
  const [busy, setBusy] = useState(false);
  const selected = useMemo(() => templates.find((t) => t.id === selectedId) ?? null, [templates, selectedId]);
  const selectedObjects = useMemo(() => doc.objects.filter((o) => selection.includes(o.id)), [doc.objects, selection]);
  const restylable = selectedObjects.filter((o) => !o.locked).length;
  const canSave = selectedObjects.length > 0;

  useEffect(() => {
    if (selected) setRename(selected.name);
    else setEditingName(false);
  }, [selected]);

  const refresh = (prefer?: string) => {
    const list = listStyleTemplates();
    setTemplates(list);
    setSelectedId((id) => (prefer && list.some((t) => t.id === prefer) ? prefer : list.some((t) => t.id === id) ? id : (list[0]?.id ?? null)));
  };

  const save = () => {
    const made = saveSelectionAsTemplate(name, doc, selection);
    if (!made) return;
    setName("");
    setEditingName(false);
    refresh(made.id);
  };

  const apply = async () => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await applyStyleTemplate(selected.id, { applyNames });
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (!selected) return;
    if (!confirm(`Delete the saved style “${selected.name}”? This cannot be undone.`)) return;
    if (deleteStyleTemplate(selected.id)) {
      setEditingName(false);
      refresh();
    }
  };

  const renameNow = () => {
    if (!selected) return;
    if (!rename.trim()) return;
    if (renameStyleTemplate(selected.id, rename)) {
      setEditingName(false);
      refresh(selected.id);
    }
  };

  return (
    <Dialog
      wide
      title="Lettering & logo styles"
      onClose={onClose}
      footer={
        <>
          <span className="hint">
            {selectedObjects.length
              ? `${selectedObjects.length} object${selectedObjects.length === 1 ? "" : "s"} selected`
              : "Select objects to save or apply a style"}
          </span>
          <div className="spacer" />
          <Btn onClick={onClose}>Close</Btn>
          <Btn
            variant="primary"
            disabled={!selected || !restylable || busy}
            title={
              !selected
                ? "Choose a saved style first"
                : !selectedObjects.length
                  ? "Select the objects to restyle"
                  : !restylable
                    ? "The selected objects are locked"
                    : busy
                      ? "Laying out the lettering with the saved style…"
                      : "Apply this style to the selection"
            }
            onClick={() => void apply()}
          >
            {busy ? "Applying…" : "Apply style"}
          </Btn>
        </>
      }
    >
      <p className="hint" style={{ marginTop: 0 }}>
        A style keeps every stitch setting, lettering style and thread colour of the selected objects in layer order. Applying it to a repeat order keeps the
        new shapes, font and layout where they are, and reuses the nearest spool when the colour is nearly identical; other colours are added as new threads.
      </p>

      <div style={{ padding: 10, marginBottom: 12, border: "1px solid var(--border)", borderRadius: 8, background: "var(--bg)" }}>
        <Row label="Save selection as" title="The selected objects' stitching, lettering style, names and thread colours are copied into the style">
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <TextInput
              value={name}
              placeholder={selectedObjects[0]?.name || "e.g. Club logo — gold satin"}
              onChange={(_, v) => setName(v.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
              style={{ flex: "1 1 220px", minWidth: 180 }}
            />
            <Btn
              variant="primary"
              disabled={!canSave}
              onClick={save}
              title={canSave ? "Save the current selection as a reusable style" : "Select one or more objects first"}
            >
              Save style
            </Btn>
          </div>
        </Row>
        <p className="hint" style={{ margin: "4px 0 0" }}>
          {canSave
            ? `${selectedObjects.length} object${selectedObjects.length === 1 ? "" : "s"} · ${selectedObjects.map((o) => kindLabel(o.stitch.type)).join(" · ")}`
            : "Select the finished lettering or logo whose recipe you want to reuse."}
        </p>
      </div>

      {!templates.length ? (
        <p className="hint warn">No saved styles yet. Select a finished lettering or logo, give it a name above, and save it here.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {templates.map((t) => {
            const on = t.id === selectedId;
            return (
              <div key={t.id}>
                <button
                  className={`fmt${on ? " on" : ""}`}
                  style={{ display: "block", width: "100%", cursor: "pointer" }}
                  onClick={() => {
                    setSelectedId(t.id);
                    setEditingName(false);
                  }}
                  title={`${t.objects.length} object${t.objects.length === 1 ? "" : "s"} · ${styleKinds(t)}`}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <b style={{ flex: 1 }}>{t.name}</b>
                    <span className="hint" style={{ flex: "none" }}>
                      {t.objects.length} object{t.objects.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
                    <span>{styleKinds(t)}</span>
                    <span className="hint">{new Date(t.updatedAt).toLocaleDateString()}</span>
                    <span style={{ display: "flex", gap: 3 }} title="Saved thread colours">
                      {styleThreads(t)
                        .slice(0, 10)
                        .map((thread) => (
                          <span
                            key={thread.id}
                            title={`${thread.name}${thread.code ? ` · ${thread.code}` : ""}`}
                            style={{ width: 12, height: 12, borderRadius: 3, background: thread.color, border: "1px solid rgba(0,0,0,.25)" }}
                          />
                        ))}
                    </span>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {selected && (
        <div style={{ marginTop: 14, padding: 12, border: "1px solid var(--border)", borderRadius: 8, background: "var(--bg)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <b style={{ flex: 1 }}>Selected style · {selected.name}</b>
            {editingName ? (
              <>
                <TextInput
                  value={rename}
                  onChange={(_, v) => setRename(v.value)}
                  onKeyDown={(e) => e.key === "Enter" && renameNow()}
                  style={{ flex: "1 1 200px", minWidth: 160 }}
                  aria-label="Style name"
                />
                <Btn size="small" variant="primary" onClick={renameNow} disabled={!rename.trim()}>
                  Rename
                </Btn>
                <Btn
                  size="small"
                  onClick={() => {
                    setEditingName(false);
                    setRename(selected.name);
                  }}
                >
                  Cancel
                </Btn>
              </>
            ) : (
              <>
                <Btn size="small" onClick={() => setEditingName(true)}>
                  Rename
                </Btn>
                <Btn size="small" variant="secondary" onClick={remove}>
                  Delete
                </Btn>
              </>
            )}
          </div>
          <Row
            label="Also apply object names"
            title="Give each selected object the name saved in this style — useful when the style names parts for the operator"
          >
            <Toggle on={applyNames} onChange={setApplyNames} />
          </Row>
          <p className="hint" style={{ marginBottom: 0 }}>
            {selectedObjects.length
              ? `${selected.objects.length} saved style${selected.objects.length === 1 ? "" : "s"} → ${restylable} selected object${restylable === 1 ? "" : "s"}. ${
                  selected.objects.length === 1
                    ? "The single style applies to every selected object."
                    : selectedObjects.length > selected.objects.length
                      ? "The saved styles repeat in order."
                      : "Styles are applied in layer order."
                }`
              : "Select the objects that should receive this style."}
            {restylable
              ? " Each colour is matched to an existing thread (exact or visually nearest); a colour the design doesn't have is added once."
              : selectedObjects.length
                ? " Unlock at least one selected object to apply the style."
                : ""}
          </p>
        </div>
      )}
    </Dialog>
  );
}
