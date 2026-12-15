// A dialog, menu or phone sheet is in front of the editor: keys must leave the
// design behind it alone. Every such surface carries one of these classes, so a
// window key handler has one test to make instead of its own list.

const OVERLAYS = "[role='dialog'], [role='menu'], [role='listbox'], [data-menu]";

/** Is a dialog, menu or phone sheet open over the editor? */
export const overlayOpen = () => typeof document !== "undefined" && !!document.querySelector(OVERLAYS);
