// Asks for a file in the container's folder: lib/platform opens the dialog
// (components/FilesDialog) and waits for its answer, which is a file from the
// folder, a file from this computer, or nothing (closed).
import { useStore } from "../store";
import type { FileFilter } from "./platform";

export interface FilesRequest {
  /** Open a file, or save one: the dialog shows its name field only to save. */
  mode: "open" | "save";
  /** The name it starts with (save). */
  name: string;
  /** What the folder shows: the extensions of the file being chosen. */
  filters: FileFilter[];
}

export type FilesAnswer = {
  /** `stored` is a file in the folder; `local` one from this computer. */
  kind: "stored" | "local";
  /** The file's name, without its folders. */
  name: string;
  /** The file's path relative to the folder (stored files only). */
  path?: string;
  /** Its bytes to open, or nothing to save (the caller writes them). */
  bytes?: Uint8Array;
};

let request: FilesRequest | null = null;
let answer: ((a: FilesAnswer | null) => void) | null = null;

/** What the dialog is asked for (it is open while this is set). */
export const filesRequest = (): FilesRequest | null => request;

/** Ask for a file in the folder; null when the dialog is closed. */
export function askFiles(req: FilesRequest): Promise<FilesAnswer | null> {
  return new Promise((resolve) => {
    request = req;
    answer = resolve;
    useStore.getState().setDialog("files");
  });
}

/**
 * Open the folder to look at its files (the Designs drawer), with no file to
 * choose. An earlier request that was never answered must not turn the folder
 * into an open or save dialog.
 */
export function browseStoredFiles(): void {
  answerFiles(null);
  useStore.getState().setDialog("files");
}

/** The dialog's answer: it closes and the caller goes on. */
export function answerFiles(a: FilesAnswer | null): void {
  const done = answer;
  request = null;
  answer = null;
  useStore.getState().setDialog(null);
  done?.(a);
}
