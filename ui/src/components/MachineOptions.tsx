// Settings presets: the general ones and the starter machine. The machine
// itself, its hoops and its needles are set in Machine, hoop & needles.

import { SETTINGS_PRESETS } from "../lib/machines";

export function SettingsPresetOptions() {
  const groups = [...new Set(SETTINGS_PRESETS.map((p) => p.group))];
  return (
    <>
      {groups.map((g) => (
        <optgroup key={g} label={g}>
          {SETTINGS_PRESETS.filter((p) => p.group === g).map((p) => (
            <option key={p.id} value={p.id} title={p.hint}>
              {p.name}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}
