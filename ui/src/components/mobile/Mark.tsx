// The mark at the start of a phone command row: the same tick and command icon
// the desktop's menus show. Kept in one place so every sheet stays aligned.
import { Check } from "@gravity-ui/icons";
import type { IconType } from "../../icons/iconTypes";

export type MenuIcon = IconType;

export function Mark({ checked, icon: Icon }: { checked?: boolean; icon?: MenuIcon }) {
  return (
    <span className={`inline-flex w-[calc(var(--sp-unit)*4.25)] flex-none justify-center ${Icon && !checked ? "text-[var(--muted)]" : "text-[var(--accent-text)]"}`} aria-hidden="true">
      {checked ? <Check width={14} height={14} /> : Icon ? <Icon width={14} height={14} /> : null}
    </span>
  );
}
