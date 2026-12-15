// The app's own storage for this session: everything the editor keeps (its
// settings, the recovery copy, the session token, the server choice) lives in
// this tab's memory only. Nothing is written to the device: the server keeps
// the designs and settings, and closing or reloading the app starts clean and
// asks for the auth key again.

const items = new Map<string, string>();

export const memGet = (key: string): string | null => items.get(key) ?? null;
export const memSet = (key: string, value: string): void => {
  items.set(key, value);
};
export const memRemove = (key: string): void => {
  items.delete(key);
};
export const memKeys = (): string[] => [...items.keys()];
