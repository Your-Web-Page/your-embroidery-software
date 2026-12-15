// The container's folder first: it keeps the editor's settings (lib/serverSettings),
// so they are read before the editor loads and every browser opening the same
// container starts from them. With no folder this returns at once.
import { hydrateSettings } from "./lib/serverSettings";

// Older versions kept settings, the recovery copy and the session token on the
// device. Nothing stays there now: remove what they left behind before the
// editor asks the server for the settings.
try {
  localStorage.clear();
  sessionStorage.clear();
} catch {
  // a blocked storage has nothing to remove
}

void hydrateSettings()
  .catch(() => {
    // the settings this browser has are still there
  })
  .finally(() => {
    void import("./boot");
  });
