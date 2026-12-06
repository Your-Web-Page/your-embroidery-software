// Help ▸ Docs: the guide that ships with the app, page by page, with a search
// across every page and links that stay inside the reader.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { DOC_PAGES, pageById } from "../docs/pages";
import { Markdown } from "../docs/markdown";
import { Dialog, TextInput, Btn } from "./ui";

/** A page's text without picture and link targets: what a search should match. */
const readable = (body: string) => body.replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

export function DocsDialog({ onClose }: { onClose: () => void }) {
  const [id, setId] = useState("home");
  const [q, setQ] = useState("");
  const [back, setBack] = useState<string[]>([]);
  const [at, setAt] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const guide = useRef<HTMLDivElement>(null);
  const wideSearch = useRef<HTMLInputElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  // On a phone or a tablet, opening the guide must not raise the keyboard over
  // the page: focus the page itself, and leave its search for when it is wanted.
  // A mouse on a wide window can type at once, if the layout shows that search.
  useEffect(() => {
    returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const fine = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false;
    if (fine && wideSearch.current?.offsetParent) wideSearch.current.focus();
    else guide.current?.closest<HTMLElement>(".dialog-body")?.focus();
    // closing the guide puts the keyboard or reader back on the button that opened it
    return () => {
      returnTo.current?.focus();
      returnTo.current = null;
    };
  }, []);
  const query = q.trim().toLowerCase();
  const words = query ? query.split(/\s+/) : [];
  const pages = useMemo(
    () => (words.length ? DOC_PAGES.filter((p) => words.every((w) => `${p.title} ${readable(p.body)}`.toLowerCase().includes(w))) : DOC_PAGES),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the query is what the words come from
    [query],
  );
  const shown = pages.find((p) => p.id === id) ?? pages[0] ?? null;
  // the page on screen is what Back returns to, also while a search narrows the list
  const shownId = shown?.id ?? id;
  const open = useCallback(
    (next: string, anchor?: string) => {
      if (!pageById(next)) return;
      // a page opened from a link or the list shows itself, not the search results
      setQ("");
      setBack((b) => [...b.slice(-19), shownId]);
      setId(next);
      setAt(anchor ?? null);
      if (!anchor) body.current?.scrollTo({ top: 0 });
    },
    [shownId],
  );
  // a link with a #heading opens that page and scrolls to the heading
  useEffect(() => {
    if (at) body.current?.querySelector<HTMLElement>(`#${CSS.escape(at)}`)?.scrollIntoView({ block: "start" });
  }, [at, shownId]);
  const backId = back[back.length - 1];
  const backLabel = backId ? pageById(backId)?.title : undefined;
  const goBack = () => {
    if (!backId) return;
    setBack((b) => b.slice(0, -1));
    setId(backId);
    setAt(null);
    body.current?.scrollTo({ top: 0 });
  };
  return (
    <Dialog wide title="Documentation" onClose={onClose}>
      <div className="docs" ref={guide}>
        <div className="docs-compact">
          <TextInput placeholder="Search the guide…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the guide" />
          <select className="docs-picker" value={shown?.id ?? ""} onChange={(e) => open(e.target.value)} aria-label="Guide page">
            {pages.length ? (
              pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))
            ) : (
              <option value="">No page matches “{q.trim()}”</option>
            )}
          </select>
        </div>
        <aside className="docs-list">
          <TextInput
            ref={wideSearch}
            className="docs-search"
            placeholder="Search the guide…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search the guide"
          />
          <div className="docs-count hint">{words.length ? `${pages.length} page${pages.length === 1 ? "" : "s"} match` : `${DOC_PAGES.length} pages`}</div>
          {pages.map((p) => (
            <button key={p.id} className={`docs-tab ${shown?.id === p.id ? "on" : ""}`} onClick={() => open(p.id)} title={p.title}>
              {p.title}
            </button>
          ))}
          {!pages.length && <p className="hint">Nothing matches “{q.trim()}”.</p>}
        </aside>
        <div className="docs-body" ref={body}>
          {shown ? (
            <>
              {back.length > 0 && (
                <Btn variant="subtle" size="small" className="docs-back" onClick={goBack} title={`Back to ${backLabel}`}>
                  <ArrowLeft size={13} /> {backLabel}
                </Btn>
              )}
              <Markdown text={shown.body} onPage={open} />
            </>
          ) : (
            <p className="hint">{words.length ? `Nothing matches “${q.trim()}”.` : "Type a word the guide uses, such as “hoop”, “satin” or “export”."}</p>
          )}
        </div>
      </div>
    </Dialog>
  );
}
