// The container's folder (server/main.mjs): the designs, machine files,
// pictures and thread lists saved in it. They live outside the image, so
// updating or rebuilding Your Embroidery Software leaves them as they are. lib/platform opens
// this dialog to choose one, and keeps the editor's settings there too
// (lib/serverSettings).

import { FileText, MonitorDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { openLocalDocument, openStoredDocument } from "../lib/actions";
import { answerFiles, filesRequest } from "../lib/filesDialog";
import { pickLocalFile } from "../lib/platform";
import { readStored, storedFiles, type StoredFile } from "../lib/serverFiles";
import { Btn, Dialog, TextInput } from "./ui";

const size = (b: number) => (b >= 1024 * 1024 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} kB` : `${b} B`);

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Whether `name` is one of the files asked for ("*" takes everything). */
const accepts = (name: string, extensions: string[]) => extensions.some((e) => e === "*" || name.toLowerCase().endsWith(`.${e.toLowerCase()}`));

export function FilesDialog() {
  const [request] = useState(() => filesRequest());
  // The Designs drawer opens the folder on its own, with no file to choose:
  // it lists every file, and a tap opens that design in a tab of its own.
  const browse = !request;
  const extensions = useMemo(() => (browse ? ["*"] : [...new Set((request?.filters ?? []).flatMap((f) => f.extensions))]), [browse, request]);
  const suffix = extensions.find((e) => e !== "*") ?? "yes";
  const [files, setFiles] = useState<StoredFile[] | null>(null);
  const [name, setName] = useState(request?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => answerFiles(null);

  /** `name` with an extension on it (the file the save writes). */
  const fileName = (n: string) => {
    const t = n.trim();
    return /\.[^./\\]+$/.test(t) ? t : `${t}.${suffix}`;
  };

  useEffect(() => {
    let live = true;
    void storedFiles()
      .then((list) => live && setFiles(list.filter((f) => accepts(f.name, extensions))))
      .catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [extensions]);

  const open = async (f: StoredFile) => {
    setBusy(true);
    setError(null);
    try {
      const bytes = await readStored(f.name);
      if (!browse) return answerFiles({ kind: "stored", name: f.name, bytes });
      answerFiles(null);
      await openStoredDocument(f.name, bytes);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const save = () => answerFiles({ kind: "stored", name: fileName(name) });

  /** The other way: a file on this computer, read or written by the browser. */
  const local = async () => {
    if (browse) {
      answerFiles(null);
      return openLocalDocument();
    }
    if (request?.mode !== "open") return answerFiles({ kind: "local", name: fileName(name) });
    setBusy(true);
    setError(null);
    try {
      const f = await pickLocalFile(request.filters);
      if (f) answerFiles({ kind: "local", name: f.name, bytes: f.bytes });
      else setBusy(false);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const saving = request?.mode === "save";
  const chosen = fileName(name);
  const replaces = !!files?.some((f) => f.name.toLowerCase() === chosen.toLowerCase());

  return (
    <Dialog
      wide
      title={browse ? "The editor's folder" : saving ? "Save in Your Embroidery Software's folder" : "Open from Your Embroidery Software's folder"}
      onClose={close}
      footer={
        <>
          <Btn
            disabled={busy}
            icon={<MonitorDown size={14} />}
            title={saving ? "Save this file on this computer instead" : "Open a file on this computer instead"}
            onClick={() => void local()}
          >
            This computer…
          </Btn>
          <div className="spacer" />
          <Btn onClick={close}>{browse ? "Close" : "Cancel"}</Btn>
          {saving && (
            <Btn variant="primary" disabled={busy || !name.trim()} title={`Save ${chosen} in the folder`} onClick={save}>
              {replaces ? "Replace" : "Save"}
            </Btn>
          )}
        </>
      }
    >
      <p className="hint" style={{ marginTop: 0 }}>
        {browse
          ? "Every file beside the editor. Open one here, or drop a file into the folder from your computer."
          : saving
            ? "Saved beside the editor, in the folder given to the container: it is still there after Your Embroidery Software is updated or rebuilt."
            : "You can also drop a file into that folder from your computer, and open it here."}
      </p>
      {saving && (
        <label className="field">
          <span>File name</span>
          <TextInput
            autoFocus
            value={name}
            placeholder={`design.${suffix}`}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && name.trim()) save();
            }}
          />
        </label>
      )}
      {error && (
        <p className="hint" style={{ color: "var(--danger-text)" }}>
          {error}
        </p>
      )}
      {!files && !error && <p className="hint">Reading the folder…</p>}
      {files?.length === 0 && (
        <p className="hint">
          {saving
            ? "Nothing is saved in the folder yet — this file would be the first."
            : browse
              ? "Nothing is in the folder yet — save a design there, or open one from this computer."
              : "Nothing in the folder matches this file type."}
        </p>
      )}
      {!!files?.length && (
        <div className="files-list">
          {files.map((f) => (
            <button
              key={f.name}
              className={`files-row${saving && f.name === chosen ? " on" : ""}`}
              disabled={busy}
              title={saving ? `Name the file ${f.name}` : `Open ${f.name}`}
              onClick={() => (saving ? setName(f.name) : void open(f))}
              aria-label={saving ? `Name the file ${f.name}` : `Open ${f.name}`}
            >
              <FileText size={14} />
              <span className="nm">{f.name}</span>
              <span className="stat">{size(f.size)}</span>
              <span className="stat">{when(f.modified)}</span>
            </button>
          ))}
        </div>
      )}
      {saving && replaces && <p className="hint">There is already a {chosen} in the folder: saving replaces it.</p>}
    </Dialog>
  );
}
