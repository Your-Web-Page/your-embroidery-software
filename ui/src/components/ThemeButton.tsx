// The theme button in the headers: steps Dark → Light → System.
import { Display, Moon, Sun } from "@gravity-ui/icons";
import { nextTheme, type ThemePref } from "../lib/theme";
import { useStore } from "../store";
import { Btn } from "./ui";

const LABEL: Record<ThemePref, string> = { dark: "Dark", light: "Light", system: "System" };

export function ThemeButton({ className }: { className?: string }) {
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const next = nextTheme(theme);
  const Icon = theme === "light" ? Sun : theme === "system" ? Display : Moon;
  const title = `Theme: ${LABEL[theme]} — click for ${LABEL[next].toLowerCase()}`;
  return (
    <Btn
      variant="subtle"
      size="small"
      iconOnly
      className={className}
      aria-label={title}
      title={title}
      data-tip={title}
      onClick={() => setTheme(next)}
    >
      <Icon width={16} height={16} />
    </Btn>
  );
}
