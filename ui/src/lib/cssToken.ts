/** Reads a CSS theme token from the document root (for canvas and SVG code). */
export const cssToken = (name: string, fallback = ""): string => {
  if (typeof document === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
};
