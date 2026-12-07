// The assistant's knowledge of the app: every page of the guide that ships in
// Help ▸ Docs, and the live menu model behind both the desktop menus and the
// phone's command sheet. Built when a message is sent, so labels and disabled
// reasons are current.

import { buildMenus } from "../components/menuModel";
import { DOC_PAGES, pageById } from "../docs/pages";
import { NARROW_PX, isNarrow } from "./panelActions";
import { buildAppKnowledge, GUIDE_PAGE_ID, type DocumentationPage, type Shell } from "./appKnowledgeFormat";

export { GUIDE_PAGE_ID } from "./appKnowledgeFormat";

/** The shell the user is in right now (the same 860 px boundary as the app). */
export function currentShell(): Shell {
  return isNarrow() ? "phone" : "desktop";
}

/**
 * Every guide page except the desktop/phone page, which is carried separately
 * so its shell map comes before the rest of the manual. `DOC_PAGES` is in the
 * guide's reading order and includes pages added later without another list.
 */
function completeDocumentation(): DocumentationPage[] {
  return DOC_PAGES.filter((page) => page.id !== GUIDE_PAGE_ID).map(({ title, body }) => ({ title, body }));
}

/** Everything the assistant is told about this app, for the shell in hand. */
export function appKnowledge(platform: Shell = currentShell()): string {
  const guide = pageById(GUIDE_PAGE_ID)?.body ?? "";
  return buildAppKnowledge(platform, buildMenus(), guide, completeDocumentation(), NARROW_PX);
}
