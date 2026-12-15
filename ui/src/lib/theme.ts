// The theme preference and how it becomes the page's light or dark theme.
// "system" follows the device's colour setting.

export type ThemePref = "dark" | "light" | "system";
export type ResolvedTheme = "light" | "dark";

export const DEFAULT_THEME: ThemePref = "dark";
/** The order the header button steps through. */
export const THEME_CYCLE: readonly ThemePref[] = ["dark", "light", "system"];

export const parseTheme = (raw: string | null | undefined): ThemePref =>
  raw === "light" || raw === "dark" || raw === "system" ? raw : DEFAULT_THEME;

export const nextTheme = (theme: ThemePref): ThemePref => {
  const at = THEME_CYCLE.indexOf(theme);
  return THEME_CYCLE[(at + 1) % THEME_CYCLE.length];
};

export const prefersDark = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-color-scheme: dark)").matches;

export const resolveTheme = (theme: ThemePref): ResolvedTheme =>
  theme === "system" ? (prefersDark() ? "dark" : "light") : theme;

/** Put the resolved theme on the page. Canvas previews listen for "yes:theme". */
export function applyTheme(theme: ThemePref): ResolvedTheme {
  const resolved = resolveTheme(theme);
  if (typeof document === "undefined") return resolved;
  const root = document.documentElement;
  if (root.dataset.theme !== resolved) {
    root.dataset.theme = resolved;
    if (typeof window !== "undefined") window.dispatchEvent(new Event("yes:theme"));
  }
  return resolved;
}

/** Follow the device's light/dark setting while it changes. Returns the cleanup. */
export function watchSystemTheme(apply: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => apply();
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
