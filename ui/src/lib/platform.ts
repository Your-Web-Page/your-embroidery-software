// Abstracts file access: native dialogs + filesystem in Tauri (desktop/mobile),
// the container's folder when the page is served by one (server/main.mjs), the
// account's Yes Cloud library (lib/cloudSync writes those), and <input type=file> /
// downloads (or the File System Access API) in a plain browser.

import { isCloudPath } from "./cloudAutosave";
import { askFiles } from "./filesDialog";
import { serverAvailable, writeStored } from "./serverFiles";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Tauri's Android shell: a webview on a phone, an app like a hosted page. */
export const isAndroid = typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);

/** Open a web page in the system browser (desktop) or a new tab (browser). */
export async function openExternal(url: string): Promise<void> {
  if (isTauri) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } else window.open(url, "_blank", "noopener,noreferrer");
}

export interface OpenedFile {
  name: string;
  path: string | null;
  bytes: Uint8Array;
}

export interface FileFilter {
  name: string;
  extensions: string[];
}

const accept = (filters: FileFilter[]) => filters.flatMap((f) => f.extensions.map((e) => (e === "*" ? "*" : `.${e}`))).join(",");

/** The browser's own picker: a file from this computer. */
export function pickLocalFile(filters: FileFilter[]): Promise<OpenedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept(filters);
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      resolve({ name: f.name, path: null, bytes: new Uint8Array(await f.arrayBuffer()) });
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/** A file from this computer: the shell's own dialog, or the browser's file input. */
export async function pickComputerFile(filters: FileFilter[]): Promise<OpenedFile | null> {
  if (!isTauri) return pickLocalFile(filters);
  const { open } = await import("@tauri-apps/plugin-dialog");
  const { readFile } = await import("@tauri-apps/plugin-fs");
  const path = await open({ multiple: false, directory: false, filters });
  if (!path || Array.isArray(path)) return null;
  const bytes = await readFile(path);
  return { name: path.split(/[\\/]/).pop() ?? path, path, bytes };
}

export async function openFile(filters: FileFilter[]): Promise<OpenedFile | null> {
  // the server folder is the one library across the browser and the apps; a
  // file on the computer stays one choice away ("This computer…")
  if (await serverAvailable()) {
    const a = await askFiles({ mode: "open", name: "", filters });
    if (!a?.bytes) return null;
    // the dialog read the folder's file; one from this computer comes with its bytes
    return { name: a.name, path: a.kind === "stored" ? (a.path ?? a.name) : (a.path ?? null), bytes: a.bytes };
  }
  if (isTauri) return pickComputerFile(filters);
  return pickLocalFile(filters);
}

/** Save a blob as a download in this browser: no page opens, the file goes to Downloads. */
export function downloadBytes(name: string, blob: Blob): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // the browser reads the blob after this, so keep it until the download has started
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

/** Save bytes with the app's own dialog: the Windows, macOS, Linux and Android shells. */
async function saveComputerFile(suggestedName: string, bytes: Uint8Array, filters: FileFilter[], existingPath?: string | null): Promise<string | null> {
  if (isAndroid) {
    // Android hands out a content:// URI from its picker, not a path: the
    // bytes go through the fs plugin, which opens the document itself
    const { save } = await import("@tauri-apps/plugin-dialog");
    const path = existingPath ?? (await save({ defaultPath: suggestedName, filters }));
    if (!path) return null;
    const { writeFile } = await import("@tauri-apps/plugin-fs");
    await writeFile(path, bytes);
    return path;
  }
  const { save } = await import("@tauri-apps/plugin-dialog");
  const { invoke } = await import("@tauri-apps/api/core");
  const path = existingPath ?? (await save({ defaultPath: suggestedName, filters }));
  if (!path) return null;
  // written next to the file first and then put in its place (src-tauri/src/safe_write.rs):
  // a save cut off by a crash or a full disk leaves the old file whole
  await invoke("save_file", bytes, { headers: { path: encodeURIComponent(path) } });
  return path;
}

/** Save bytes as a file on this computer: the app's own dialog, or in a browser the save picker (Chromium) or a download. */
async function saveLocalFile(suggestedName: string, bytes: Uint8Array, filters: FileFilter[]): Promise<string | null> {
  if (isTauri) return saveComputerFile(suggestedName, bytes, filters);
  const w = window as unknown as {
    showSaveFilePicker?: (o: unknown) => Promise<{ createWritable: () => Promise<{ write: (b: Uint8Array) => Promise<void>; close: () => Promise<void> }> }>;
  };
  if (w.showSaveFilePicker) {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName,
        types: filters.map((f) => ({ description: f.name, accept: { "application/octet-stream": f.extensions.map((e) => `.${e}`) } })),
      });
      const wr = await handle.createWritable();
      await wr.write(bytes);
      await wr.close();
      return suggestedName;
    } catch (e) {
      if ((e as Error).name === "AbortError") return null;
    }
  }
  downloadBytes(suggestedName, new Blob([bytes as BlobPart], { type: "application/octet-stream" }));
  return suggestedName;
}

/**
 * Save bytes. Returns what to save back to next time — a path on the desktop,
 * a name in the container's folder — or null when the save was cancelled.
 */
export async function saveFile(suggestedName: string, bytes: Uint8Array, filters: FileFilter[], existingPath?: string | null): Promise<string | null> {
  if (isCloudPath(existingPath)) {
    // a design from Yes Cloud saves back to its saved design there (lib/cloudSync)
    const { saveCloudProject, saveCloudCopy } = await import("./cloudSync");
    return (await saveCloudProject()) ? existingPath : (await saveCloudCopy(bytes, suggestedName)) ? suggestedName : null;
  }
  if (await serverAvailable()) {
    // a design opened from the folder saves back into it, without a dialog (Ctrl+S)
    if (existingPath && !/^([a-zA-Z]:[\\/]|[\\/])/.test(existingPath)) {
      await writeStored(existingPath, bytes);
      return existingPath;
    }
    // a local file opened on the desktop from "This computer…" saves back to its own path
    if (existingPath && isTauri) return saveComputerFile(suggestedName, bytes, filters, existingPath);
    const a = await askFiles({ mode: "save", name: suggestedName, filters });
    if (!a) return null;
    if (a.kind === "local") return saveLocalFile(a.name || suggestedName, bytes, filters);
    const path = a.path ?? a.name;
    await writeStored(path, bytes);
    return path;
  }
  if (isTauri) return saveComputerFile(suggestedName, bytes, filters, existingPath);
  return saveLocalFile(suggestedName, bytes, filters);
}

export const enc = new TextEncoder();
export const dec = new TextDecoder();

/** A file of a picked folder, read lazily. */
export interface FolderFile {
  path: string;
  text: () => Promise<string>;
  bytes: () => Promise<Uint8Array>;
}

/** A picked folder's files with these extensions (recursive, paths relative to it), read lazily. */
export async function openFolder(extensions: string[] = ["svg", "json"]): Promise<FolderFile[] | null> {
  const want = (name: string) => extensions.includes(name.split(".").pop()?.toLowerCase() ?? "");
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const { readDir, readTextFile, readFile } = await import("@tauri-apps/plugin-fs");
    const dir = await open({ directory: true, multiple: false });
    if (!dir || Array.isArray(dir)) return null;
    const out: FolderFile[] = [];
    const walk = async (d: string, rel: string, depth: number) => {
      if (depth > 3) return;
      for (const e of await readDir(d)) {
        const p = `${d}/${e.name}`;
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory) await walk(p, r, depth + 1);
        else if (want(e.name)) out.push({ path: r, text: () => readTextFile(p), bytes: () => readFile(p) });
      }
    };
    await walk(dir, "", 0);
    return out;
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    (input as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true;
    input.onchange = () => {
      const files = [...(input.files ?? [])].filter((f) => want(f.name));
      // strip the picked folder's own name: paths relative to it
      resolve(
        files.map((f) => ({
          path: (f.webkitRelativePath || f.name).split("/").slice(1).join("/") || f.name,
          text: () => f.text(),
          bytes: async () => new Uint8Array(await f.arrayBuffer()),
        })),
      );
    };
    input.click();
  });
}
