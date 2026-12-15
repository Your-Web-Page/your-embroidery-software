// The editor's folder (server/main.mjs): a file browser over the server's
// account folder, with nested folders. It opens a file in a tab, or picks a
// name and folder to save in, and uploads, renames, makes and deletes folders
// and files. The dialog is also the Designs drawer's Files screen (browse mode).

import { ArrowUp, Check, ChevronRight, FileText, Folder, FolderPlus, MonitorDown, Pencil, Trash2, Upload, X } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { openLocalDocument, openStoredDocument } from "../lib/actions";
import { answerFiles, filesRequest } from "../lib/filesDialog";
import { pickLocalFile } from "../lib/platform";
import {
  createStoredFolder,
  deleteStoredFile,
  deleteStoredFolder,
  readStored,
  renameStored,
  storedListing,
  writeStored,
  type StoredFile,
  type StoredListing,
} from "../lib/serverFiles";
import { Btn, Dialog, TextInput } from "./ui";

const size = (b: number) => (b >= 1024 * 1024 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} kB` : `${b} B`);

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Whether `name` is one of the files asked for ("*" takes everything). */
const accepts = (name: string, extensions: string[]) => extensions.some((e) => e === "*" || name.toLowerCase().endsWith(`.${e.toLowerCase()}`));

const joinPath = (dir: string, name: string) => (dir ? `${dir}/${name}` : name);
const parentPath = (path: string) => path.split("/").slice(0, -1).join("/");
const baseName = (path: string) => path.split("/").pop() || path;

const MAX_UPLOAD = 256 * 1024 * 1024;

export function FilesDialog() {
  const [request] = useState(() => filesRequest());
  // The Designs drawer opens the folder on its own, with no file to choose:
  // it lists every file, and a tap opens that design in a tab of its own.
  const browse = !request;
  const extensions = useMemo(() => (browse ? ["*"] : [...new Set((request?.filters ?? []).flatMap((f) => f.extensions))]), [browse, request]);
  const suffix = extensions.find((e) => e !== "*") ?? "yes";
  const [cwd, setCwd] = useState("");
  const [listing, setListing] = useState<StoredListing | null>(null);
  const [name, setName] = useState(request?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const uploadInput = useRef<HTMLInputElement>(null);

  const close = () => answerFiles(null);

  /** `name` with an extension on it (the file the save writes). */
  const fileName = (n: string) => {
    const t = n.trim();
    return /\.[^./\\]+$/.test(t) ? t : `${t}.${suffix}`;
  };

  useEffect(() => {
    let live = true;
    setListing(null);
    setError(null);
    void storedListing(cwd)
      .then((next) => {
        if (live) setListing(next);
      })
      .catch((e) => {
        if (!live) return;
        setError((e as Error).message);
        setListing(null);
      });
    return () => {
      live = false;
    };
  }, [cwd]);

  const refresh = async (): Promise<void> => {
    try {
      setListing(await storedListing(cwd));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const moveTo = (dir: string) => {
    if (dir === cwd) return;
    setCreating(false);
    setFolderName("");
    setRenaming(null);
    setRenameDraft("");
    setError(null);
    setCwd(dir);
  };

  const openFile = async (f: StoredFile) => {
    const path = joinPath(cwd, f.name);
    setBusy(true);
    setError(null);
    try {
      const bytes = await readStored(path);
      if (!browse) return answerFiles({ kind: "stored", name: f.name, path, bytes });
      answerFiles(null);
      await openStoredDocument(path, bytes);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const save = () => {
    const chosen = fileName(name);
    answerFiles({ kind: "stored", name: chosen, path: joinPath(cwd, chosen) });
  };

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

  const startRename = (entry: string) => {
    setCreating(false);
    setFolderName("");
    setRenaming(joinPath(cwd, entry));
    setRenameDraft(entry);
    setError(null);
  };

  const commitRename = async () => {
    if (!renaming) return;
    const clean = renameDraft.trim();
    const old = baseName(renaming);
    if (!clean || clean === old) {
      setRenaming(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await renameStored(renaming, clean);
      setRenaming(null);
      setRenameDraft("");
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const createFolder = async () => {
    const clean = folderName.trim();
    if (!clean) return;
    setBusy(true);
    setError(null);
    try {
      await createStoredFolder(cwd, clean);
      setFolderName("");
      setCreating(false);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const removeEntry = async (entry: string, folder: boolean) => {
    const path = joinPath(cwd, entry);
    const question = folder ? `Delete the folder “${entry}” and everything in it?` : `Delete “${entry}”?`;
    if (!confirm(question)) return;
    setBusy(true);
    setError(null);
    try {
      if (folder) await deleteStoredFolder(path);
      else await deleteStoredFile(path);
      if (renaming === path) setRenaming(null);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const uploadFiles = async (input: HTMLInputElement) => {
    const picked = [...(input.files ?? [])];
    if (!picked.length) return;
    const existing = new Set((listing?.files ?? []).map((f) => f.name.toLowerCase()));
    const clashes = picked.filter((f) => existing.has(f.name.toLowerCase()));
    if (clashes.length && !confirm(`Replace ${clashes.map((f) => f.name).join(", ")} in this folder?`)) {
      input.value = "";
      return;
    }
    setBusy(true);
    setError(null);
    try {
      for (const file of picked) {
        if (file.size > MAX_UPLOAD) throw new Error(`${file.name} is larger than 256 MB.`);
        await writeStored(joinPath(cwd, file.name), new Uint8Array(await file.arrayBuffer()));
      }
      await refresh();
    } catch (e) {
      setError((e as Error).message);
      await refresh();
    } finally {
      setBusy(false);
      input.value = "";
    }
  };

  const folders = listing?.folders ?? [];
  const files = (listing?.files ?? []).filter((f) => accepts(f.name, extensions));
  const total = folders.length + files.length;
  const crumbs = cwd ? cwd.split("/") : [];
  const saving = request?.mode === "save";
  const chosen = fileName(name);
  const replaces = saving && (listing?.files ?? []).some((f) => f.name.toLowerCase() === chosen.toLowerCase());
  const folderClash = saving && folders.some((d) => d.name.toLowerCase() === chosen.toLowerCase());

  const renameRow = (folder: boolean) => {
    if (!renaming) return null;
    const nameOnly = baseName(renaming);
    return (
      <div className="files-row editing" key={`Edit ${renaming}`}>
        {folder ? <Folder size={14} /> : <FileText size={14} />}
        <TextInput
          autoFocus
          className="files-rename"
          value={renameDraft}
          aria-label={`New name for ${nameOnly}`}
          onChange={(e) => setRenameDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && renameDraft.trim()) void commitRename();
            if (e.key === "Escape") {
              e.stopPropagation();
              e.nativeEvent.stopImmediatePropagation();
              setRenaming(null);
            }
          }}
        />
        <Btn
          size="small"
          variant="primary"
          icon={<Check size={13} />}
          disabled={busy || !renameDraft.trim()}
          onClick={() => void commitRename()}
          title="Keep this name"
        >
          Rename
        </Btn>
        <button type="button" className="icon-btn files-action" onClick={() => setRenaming(null)} title="Cancel the rename" aria-label="Cancel the rename">
          <X size={14} />
        </button>
      </div>
    );
  };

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
            <Btn variant="primary" disabled={busy || !name.trim() || folderClash} title={`Save ${chosen} in the folder`} onClick={save}>
              {replaces ? "Replace" : "Save"}
            </Btn>
          )}
        </>
      }
    >
      <p className="hint" style={{ marginTop: 0 }}>
        {browse
          ? "Every folder and file beside the editor. Open a file here, or upload, rename or delete one."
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
              if (e.key === "Enter" && name.trim() && !folderClash) save();
            }}
          />
        </label>
      )}
      <div className="files-toolbar">
        <nav className="files-crumbs" aria-label="Folder path">
          {crumbs.length === 0 ? (
            <span className="files-crumb on" aria-current="page">
              <Folder size={13} />
              Files
            </span>
          ) : (
            <button type="button" className="files-crumb" onClick={() => moveTo("")} title="Go to the main folder">
              <Folder size={13} />
              Files
            </button>
          )}
          {crumbs.map((part, i) => {
            const path = crumbs.slice(0, i + 1).join("/");
            const last = i === crumbs.length - 1;
            return (
              <Fragment key={path}>
                <ChevronRight size={13} className="files-sep" aria-hidden="true" />
                {last ? (
                  <span className="files-crumb on" aria-current="page">
                    {part}
                  </span>
                ) : (
                  <button type="button" className="files-crumb" onClick={() => moveTo(path)} title={`Go to ${part}`}>
                    {part}
                  </button>
                )}
              </Fragment>
            );
          })}
        </nav>
        <div className="files-actions">
          {crumbs.length > 0 && (
            <Btn size="small" variant="subtle" icon={<ArrowUp size={14} />} disabled={busy} onClick={() => moveTo(parentPath(cwd))} title="Go up one folder">
              Up
            </Btn>
          )}
          <Btn
            size="small"
            variant="subtle"
            icon={<FolderPlus size={14} />}
            disabled={busy || creating}
            onClick={() => {
              setCreating(true);
              setFolderName("");
              setRenaming(null);
              setError(null);
            }}
            title="Make a new folder here"
          >
            New folder
          </Btn>
          <Btn
            size="small"
            variant="subtle"
            icon={<Upload size={14} />}
            disabled={busy}
            onClick={() => uploadInput.current?.click()}
            title="Upload files into this folder"
          >
            Upload
          </Btn>
        </div>
      </div>
      <input ref={uploadInput} type="file" multiple hidden aria-label="Choose files to upload" onChange={(e) => void uploadFiles(e.currentTarget)} />
      {error && (
        <p className="hint" style={{ color: "var(--danger-text)" }}>
          {error}
        </p>
      )}
      {!listing && !error && <p className="hint">Reading the folder…</p>}
      {listing && total === 0 && !creating && (
        <p className="hint">
          {saving
            ? "This folder is empty — your file would be the first here."
            : browse
              ? "This folder is empty — upload a file or make a folder."
              : "Nothing in this folder matches this file type."}
        </p>
      )}
      {listing && (total > 0 || creating) && (
        <div className="files-list">
          {creating && (
            <div className="files-row editing">
              <FolderPlus size={14} />
              <TextInput
                autoFocus
                className="files-rename"
                value={folderName}
                placeholder="Folder name"
                aria-label="New folder name"
                onChange={(e) => setFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && folderName.trim()) void createFolder();
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    e.nativeEvent.stopImmediatePropagation();
                    setCreating(false);
                    setFolderName("");
                  }
                }}
              />
              <Btn
                size="small"
                variant="primary"
                icon={<Check size={13} />}
                disabled={busy || !folderName.trim()}
                onClick={() => void createFolder()}
                title="Make this folder"
              >
                Create
              </Btn>
              <button
                type="button"
                className="icon-btn files-action"
                onClick={() => {
                  setCreating(false);
                  setFolderName("");
                }}
                title="Cancel the new folder"
                aria-label="Cancel the new folder"
              >
                <X size={14} />
              </button>
            </div>
          )}
          {folders.map((d) => {
            const path = joinPath(cwd, d.name);
            if (renaming === path) return renameRow(true);
            return (
              <div className="files-row folder" key={`Folder ${path}`}>
                <button
                  type="button"
                  className="files-main"
                  disabled={busy}
                  onClick={() => moveTo(path)}
                  title={`Open folder ${d.name}`}
                  aria-label={`Open folder ${d.name}`}
                >
                  <Folder size={14} />
                  <span className="nm">{d.name}</span>
                  <span className="stat">{when(d.modified)}</span>
                </button>
                <span className="files-row-actions">
                  <button
                    type="button"
                    className="icon-btn files-action"
                    disabled={busy}
                    onClick={() => startRename(d.name)}
                    title={`Rename ${d.name}`}
                    aria-label={`Rename ${d.name}`}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn files-action"
                    disabled={busy}
                    onClick={() => void removeEntry(d.name, true)}
                    title={`Delete ${d.name}`}
                    aria-label={`Delete ${d.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </span>
              </div>
            );
          })}
          {files.map((f) => {
            const path = joinPath(cwd, f.name);
            if (renaming === path) return renameRow(false);
            const selected = saving && f.name.toLowerCase() === chosen.toLowerCase();
            return (
              <div className={`files-row${selected ? " on" : ""}`} key={`File ${path}`}>
                <button
                  type="button"
                  className="files-main"
                  disabled={busy}
                  title={saving ? `Name the file ${f.name}` : `Open ${f.name}`}
                  aria-label={saving ? `Name the file ${f.name}` : `Open ${f.name}`}
                  onClick={() => (saving ? setName(f.name) : void openFile(f))}
                >
                  <FileText size={14} />
                  <span className="nm">{f.name}</span>
                  <span className="stat">{size(f.size)}</span>
                  <span className="stat">{when(f.modified)}</span>
                </button>
                <span className="files-row-actions">
                  <button
                    type="button"
                    className="icon-btn files-action"
                    disabled={busy}
                    onClick={() => startRename(f.name)}
                    title={`Rename ${f.name}`}
                    aria-label={`Rename ${f.name}`}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn files-action"
                    disabled={busy}
                    onClick={() => void removeEntry(f.name, false)}
                    title={`Delete ${f.name}`}
                    aria-label={`Delete ${f.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      )}
      {listing && folders.length > 0 && files.length === 0 && (
        <p className="hint">
          {saving
            ? "No files here match this type yet — this file can still be saved in this folder."
            : browse
              ? "No files in this folder yet."
              : "No files here match this file type — open a folder, or choose This computer."}
        </p>
      )}
      {saving && replaces && <p className="hint">There is already a {chosen} in the folder: saving replaces it.</p>}
      {folderClash && <p className="hint">There is already a folder called {chosen} here — choose another name.</p>}
    </Dialog>
  );
}
