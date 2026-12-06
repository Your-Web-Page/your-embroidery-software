// The assistant's knowledge of the app: the desktop/phone guide that ships in
// Help ▸ Docs, and the live menu model behind both the desktop menus and the
// phone's command sheet. Built when a message is sent, so labels and disabled
// reasons are current.

import { buildMenus } from "../components/menuModel";
import { pageById } from "../docs/pages";
import { NARROW_PX, isNarrow } from "./panelActions";
import { buildAppKnowledge, GUIDE_PAGE_ID, REFERENCE_PAGE_IDS, type ReferencePage, type Shell } from "./appKnowledgeFormat";

export { GUIDE_PAGE_ID, REFERENCE_PAGE_IDS } from "./appKnowledgeFormat";

/** The shell the user is in right now (the same 860 px boundary as the app). */
export function currentShell(): Shell {
  return isNarrow() ? "phone" : "desktop";
}

/** Everything the assistant is told about this app, for the shell in hand. */
export function appKnowledge(platform: Shell = currentShell()): string {
  const guide = pageById(GUIDE_PAGE_ID)?.body ?? "";
  const references = REFERENCE_PAGE_IDS.flatMap((id): ReferencePage[] => {
    const page = pageById(id);
    return page ? [{ title: page.title, body: page.body }] : [];
  });
  return buildAppKnowledge(platform, buildMenus(), guide, references, NARROW_PX);
}
