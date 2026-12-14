// The mark at the start of a phone command row: the same tick and command icon
// the desktop's menus show. Kept in one place so every sheet stays aligned.
import { Check } from "lucide-react";
import type { ComponentType } from "react";

export type MenuIcon = ComponentType<{ size?: number }>;

export function Mark({ checked, icon: Icon }: { checked?: boolean; icon?: MenuIcon }) {
  return (
    <span className={`mtick${Icon && !checked ? " ico" : ""}`} aria-hidden="true">
      {checked ? <Check size={14} /> : Icon ? <Icon size={14} /> : null}
    </span>
  );
}
