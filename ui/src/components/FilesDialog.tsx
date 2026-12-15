// The editor's folder (server/main.mjs): a file browser over the server's
// account folder, with nested folders. It opens a file in a tab, or picks a
// name and folder to save in, and uploads, renames, makes and deletes folders
// and files. The dialog is also the Designs drawer's Files screen (browse mode).

import {
  ArrowUp,
  ArrowUpFromSquare as Upload,
  Check,
  ChevronRight,
  Display as MonitorDown,
  FileText,
  Folder,
  FolderPlus,
  Pencil,
  TrashBin as Trash2,
  Xmark as X,
} from "@gravity-ui/icons";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { openLocalDocument, openStoredDocument } from "../lib/actions";
import { answerFiles, filesRequest } from "../lib/filesDialog";
import { pickComputerFile } from "../lib/platform";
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

/** A file name typed in the save dialog: folder names before it (Orders/rose) put the file in those folders. */
function typedName(raw: string, suffix: string): { folders: string[]; leaf: string; path: string; error: string | null } {
  const trimmed = raw.trim();
  const parts = trimmed
    .replace(/\\/g, "/")
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return { folders: [], leaf: "", path: "", error: null };
  const bad = parts.find((p) => p.startsWith(".") || /[\\/:*?"<>|]/.test(p) || p.length > 120 || [...p].some((c) => c.charCodeAt(0) < 32));
  const rawLeaf = parts[parts.length - 1];
  const leaf = /\.[^./\\]+$/.test(rawLeaf) ? rawLeaf : `${rawLeaf}.${suffix}`;
  const folders = parts.slice(0, -1);
  const error = /[\\/]$/.test(trimmed)
    ? "Type a file name after the last folder."
    : bad
      ? bad.length > 120
        ? `“${bad.slice(0, 24)}…” is too long: use 120 characters or fewer.`
        : bad.startsWith(".")
          ? `“${bad}” starts with a dot — folders and files cannot start with a dot.`
          : `“${bad}” cannot be a folder or file name: do not use / \\ : * ? " < > |.`
      : null;
  return { folders, leaf, path: folders.length ? `${folders.join("/")}/${leaf}` : leaf, error };
}

const MAX_UPLOAD = 256 * 1024 * 1024;

const HINT = "text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]";
const ROW_STAT = "flex-none whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]";
const FILE_LIST =
  "my-[var(--sp-2)] flex max-h-[calc(var(--sp-unit)*85)] flex-col gap-[var(--sp-0-5)] overflow-y-auto rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg)] p-[var(--sp-0-5)]";
const FILE_ROW = "flex items-center gap-[var(--sp-0-5)] rounded-[var(--r-sm)] hover:bg-[var(--bg-2)] max-[860px]:min-h-10";
const ROW_ICON = "shrink-0 text-[var(--muted)]";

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
    const typed = typedName(name, suffix);
    if (!typed.leaf || typed.error) return;
    answerFiles({ kind: "stored", name: typed.leaf, path: joinPath(cwd, typed.path) });
  };

  /** The other way: a file on this computer, read or written by the browser. */
  const local = async () => {
    if (browse) {
      answerFiles(null);
      return openLocalDocument();
    }
    if (request?.mode !== "open") {
      const typed = typedName(name, suffix);
      return answerFiles({ kind: "local", name: typed.leaf || `${name.trim() || "design"}.${suffix}` });
    }
    setBusy(true);
    setError(null);
    try {
      const f = await pickComputerFile(request.filters);
      if (f) answerFiles({ kind: "local", name: f.name, path: f.path ?? undefined, bytes: f.bytes });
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
      // saving: open the new folder, so the file goes into it
      if (saving) moveTo(joinPath(cwd, clean));
      else await refresh();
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
  const typed = typedName(name, suffix);
  const chosen = typed.leaf;
  const nested = typed.folders.length > 0;
  const targetPath = joinPath(cwd, typed.path);
  const replaces = saving && !nested && !!chosen && (listing?.files ?? []).some((f) => f.name.toLowerCase() === chosen.toLowerCase());
  const folderClash = saving && !nested && !!chosen && folders.some((d) => d.name.toLowerCase() === chosen.toLowerCase());
  const saveBlocked = busy || !chosen || !!typed.error || folderClash;

  const renameRow = (folder: boolean) => {
    if (!renaming) return null;
    const nameOnly = baseName(renaming);
    return (
      <div className="flex items-center gap-[var(--sp-1-5)] rounded-[var(--r-sm)] bg-[var(--bg-2)] px-[var(--sp-2)] py-[var(--sp-1)]" key={`Edit ${renaming}`}>
        {folder ? <Folder className={ROW_ICON} width={14} height={14} /> : <FileText className={ROW_ICON} width={14} height={14} />}
        <TextInput
          autoFocus
          className="min-w-0 flex-1"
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
          icon={<Check width={13} height={13} />}
          disabled={busy || !renameDraft.trim()}
          onClick={() => void commitRename()}
          title="Keep this name"
        >
          Rename
        </Btn>
        <Btn variant="subtle" size="small" iconOnly onClick={() => setRenaming(null)} title="Cancel the rename" aria-label="Cancel the rename">
          <X width={14} height={14} />
        </Btn>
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
            icon={<MonitorDown width={14} height={14} />}
            title={saving ? "Save this file on this computer instead" : "Open a file on this computer instead"}
            onClick={() => void local()}
          >
            This computer…
          </Btn>
          <div className="flex-1" />
          <Btn onClick={close}>{browse ? "Close" : "Cancel"}</Btn>
          {saving && (
            <Btn variant="primary" disabled={saveBlocked} title={`Save ${targetPath} in the folder`} onClick={save}>
              {replaces ? "Replace" : "Save"}
            </Btn>
          )}
        </>
      }
    >
      <p className={`${HINT} mt-0`}>
        {browse
          ? "Every folder and file beside the editor. Open a file here, or upload, rename or delete one."
          : saving
            ? "Saved beside the editor, in the folder given to the container: it is still there after Your Embroidery Software is updated or rebuilt. Type folder names before the file name to save in them — Orders/rose puts the file in Orders."
            : "You can also drop a file into that folder from your computer, and open it here."}
      </p>
      {saving && (
        <label className="my-[var(--sp-3)] grid gap-[var(--sp-1-5)]">
          <span className="text-[length:var(--fs-sm)] font-medium text-[var(--muted)]">File name</span>
          <TextInput
            autoFocus
            value={name}
            placeholder={`design.${suffix}`}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !saveBlocked) save();
            }}
          />
        </label>
      )}
      {saving && typed.error && <p className={`${HINT} mt-0 text-[var(--danger-text)]`}>{typed.error}</p>}
      {saving && !typed.error && nested && (
        <p className={`${HINT} mt-0`}>
          Saves as <b>{targetPath}</b>. Missing folders are made for you.
        </p>
      )}
      <div className="my-[var(--sp-2)] flex flex-wrap items-center gap-[var(--sp-2)]">
        <nav className="flex min-w-0 flex-1 items-center gap-[var(--sp-0-5)] overflow-x-auto whitespace-nowrap" aria-label="Folder path">
          {crumbs.length === 0 ? (
            <span
              className="inline-flex flex-none items-center gap-1 rounded-[var(--r-sm)] px-1.5 py-1 text-[length:var(--fs-sm)] font-semibold text-[var(--text)]"
              aria-current="page"
            >
              <Folder width={13} height={13} />
              Files
            </span>
          ) : (
            <Btn
              variant="subtle"
              size="small"
              className="h-auto flex-none justify-start gap-1 px-1.5 py-1 font-normal text-[var(--muted)]"
              onClick={() => moveTo("")}
              title="Go to the main folder"
            >
              <Folder width={13} height={13} />
              Files
            </Btn>
          )}
          {crumbs.map((part, i) => {
            const path = crumbs.slice(0, i + 1).join("/");
            const last = i === crumbs.length - 1;
            return (
              <Fragment key={path}>
                <ChevronRight width={13} height={13} className="shrink-0 text-[var(--faint)]" aria-hidden="true" />
                {last ? (
                  <span
                    className="inline-flex flex-none items-center gap-1 rounded-[var(--r-sm)] px-1.5 py-1 text-[length:var(--fs-sm)] font-semibold text-[var(--text)]"
                    aria-current="page"
                  >
                    {part}
                  </span>
                ) : (
                  <Btn
                    variant="subtle"
                    size="small"
                    className="h-auto flex-none justify-start px-1.5 py-1 font-normal text-[var(--muted)]"
                    onClick={() => moveTo(path)}
                    title={`Go to ${part}`}
                  >
                    {part}
                  </Btn>
                )}
              </Fragment>
            );
          })}
        </nav>
        <div className="flex flex-none flex-wrap items-center gap-[var(--sp-1)]">
          {crumbs.length > 0 && (
            <Btn
              size="small"
              variant="subtle"
              icon={<ArrowUp width={14} height={14} />}
              disabled={busy}
              onClick={() => moveTo(parentPath(cwd))}
              title="Go up one folder"
            >
              Up
            </Btn>
          )}
          <Btn
            size="small"
            variant="subtle"
            icon={<FolderPlus width={14} height={14} />}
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
            icon={<Upload width={14} height={14} />}
            disabled={busy}
            onClick={() => uploadInput.current?.click()}
            title="Upload files into this folder"
          >
            Upload
          </Btn>
        </div>
      </div>
      <input ref={uploadInput} type="file" multiple hidden aria-label="Choose files to upload" onChange={(e) => void uploadFiles(e.currentTarget)} />
      {error && <p className={`${HINT} text-[var(--danger-text)]`}>{error}</p>}
      {!listing && !error && <p className={HINT}>Reading the folder…</p>}
      {listing && total === 0 && !creating && (
        <p className={HINT}>
          {saving
            ? "This folder is empty — your file would be the first here."
            : browse
              ? "This folder is empty — upload a file or make a folder."
              : "Nothing in this folder matches this file type."}
        </p>
      )}
      {listing && (total > 0 || creating) && (
        <div className={FILE_LIST}>
          {creating && (
            <div className="flex items-center gap-[var(--sp-1-5)] rounded-[var(--r-sm)] bg-[var(--bg-2)] px-[var(--sp-2)] py-[var(--sp-1)]">
              <FolderPlus className={ROW_ICON} width={14} height={14} />
              <TextInput
                autoFocus
                className="min-w-0 flex-1"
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
                icon={<Check width={13} height={13} />}
                disabled={busy || !folderName.trim()}
                onClick={() => void createFolder()}
                title="Make this folder"
              >
                Create
              </Btn>
              <Btn
                variant="subtle"
                size="small"
                iconOnly
                onClick={() => {
                  setCreating(false);
                  setFolderName("");
                }}
                title="Cancel the new folder"
                aria-label="Cancel the new folder"
              >
                <X width={14} height={14} />
              </Btn>
            </div>
          )}
          {folders.map((d) => {
            const path = joinPath(cwd, d.name);
            if (renaming === path) return renameRow(true);
            return (
              <div className={FILE_ROW} key={`Folder ${path}`}>
                <Btn
                  variant="subtle"
                  size="small"
                  className="h-auto min-w-0 flex-1 justify-start gap-[var(--sp-2)] px-[var(--sp-2)] py-[var(--sp-1-5)] font-normal"
                  disabled={busy}
                  onClick={() => moveTo(path)}
                  title={`Open folder ${d.name}`}
                  aria-label={`Open folder ${d.name}`}
                >
                  <Folder className="shrink-0 text-[var(--accent)]" width={14} height={14} />
                  <span className="flex-1 truncate">{d.name}</span>
                  <span className={ROW_STAT}>{when(d.modified)}</span>
                </Btn>
                <span className="flex flex-none gap-[var(--sp-0-5)] pr-[var(--sp-1)]">
                  <Btn
                    className="size-[calc(var(--sp-unit)*6.5)]"
                    variant="subtle"
                    size="small"
                    iconOnly
                    disabled={busy}
                    onClick={() => startRename(d.name)}
                    title={`Rename ${d.name}`}
                    aria-label={`Rename ${d.name}`}
                  >
                    <Pencil width={13} height={13} />
                  </Btn>
                  <Btn
                    className="size-[calc(var(--sp-unit)*6.5)]"
                    variant="subtle"
                    size="small"
                    iconOnly
                    disabled={busy}
                    onClick={() => void removeEntry(d.name, true)}
                    title={`Delete ${d.name}`}
                    aria-label={`Delete ${d.name}`}
                  >
                    <Trash2 width={13} height={13} />
                  </Btn>
                </span>
              </div>
            );
          })}
          {files.map((f) => {
            const path = joinPath(cwd, f.name);
            if (renaming === path) return renameRow(false);
            const selected = saving && !nested && f.name.toLowerCase() === chosen.toLowerCase();
            return (
              <div className={`${FILE_ROW}${selected ? " bg-[var(--bg-2)]" : ""}`} key={`File ${path}`}>
                <Btn
                  variant="subtle"
                  size="small"
                  className="h-auto min-w-0 flex-1 justify-start gap-[var(--sp-2)] px-[var(--sp-2)] py-[var(--sp-1-5)] font-normal"
                  disabled={busy}
                  title={saving ? `Name the file ${f.name}` : `Open ${f.name}`}
                  aria-label={saving ? `Name the file ${f.name}` : `Open ${f.name}`}
                  onClick={() => (saving ? setName(f.name) : void openFile(f))}
                >
                  <FileText className={ROW_ICON} width={14} height={14} />
                  <span className="flex-1 truncate">{f.name}</span>
                  <span className={ROW_STAT}>{size(f.size)}</span>
                  <span className={ROW_STAT}>{when(f.modified)}</span>
                </Btn>
                <span className="flex flex-none gap-[var(--sp-0-5)] pr-[var(--sp-1)]">
                  <Btn
                    className="size-[calc(var(--sp-unit)*6.5)]"
                    variant="subtle"
                    size="small"
                    iconOnly
                    disabled={busy}
                    onClick={() => startRename(f.name)}
                    title={`Rename ${f.name}`}
                    aria-label={`Rename ${f.name}`}
                  >
                    <Pencil width={13} height={13} />
                  </Btn>
                  <Btn
                    className="size-[calc(var(--sp-unit)*6.5)]"
                    variant="subtle"
                    size="small"
                    iconOnly
                    disabled={busy}
                    onClick={() => void removeEntry(f.name, false)}
                    title={`Delete ${f.name}`}
                    aria-label={`Delete ${f.name}`}
                  >
                    <Trash2 width={13} height={13} />
                  </Btn>
                </span>
              </div>
            );
          })}
        </div>
      )}
      {listing && folders.length > 0 && files.length === 0 && (
        <p className={HINT}>
          {saving
            ? "No files here match this type yet — this file can still be saved in this folder."
            : browse
              ? "No files in this folder yet."
              : "No files here match this file type — open a folder, or choose This computer."}
        </p>
      )}
      {saving && replaces && <p className={HINT}>There is already a {chosen} in the folder: saving replaces it.</p>}
      {folderClash && <p className={HINT}>There is already a folder called {chosen} here — choose another name.</p>}
    </Dialog>
  );
}
