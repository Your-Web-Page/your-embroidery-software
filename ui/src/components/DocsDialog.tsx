// Help ▸ Docs: the guide that ships with the app, page by page, with a search
// across every page and links that stay inside the reader.

import { ArrowLeft } from "@gravity-ui/icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DOC_PAGES, pageById } from "../docs/pages";
import { Markdown } from "../docs/markdown";
import { Dialog, SelectBox, TextInput, Btn } from "./ui";

/** A page's text without picture and link targets: what a search should match. */
const readable = (body: string) => body.replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

const HINT = "text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]";
const DOC_BODY = [
  "min-h-0 overflow-auto pr-[var(--sp-2)] text-[length:var(--fs-md)] leading-[var(--lh-loose)] text-[var(--text)] max-[700px]:flex-1 max-[700px]:pr-0",
  "[&_h1]:mb-[var(--sp-1-5)] [&_h1]:mt-0 [&_h1]:text-[length:var(--fs-2xl)] [&_h1]:leading-[var(--lh-heading)]",
  "[&_h2]:mb-[var(--sp-1-5)] [&_h2]:mt-[var(--sp-4)] [&_h2]:text-[length:var(--fs-xl)] [&_h2]:leading-[var(--lh-heading)]",
  "[&_h3]:mb-[var(--sp-1-5)] [&_h3]:mt-[var(--sp-4)] [&_h3]:text-[length:var(--fs-lg)] [&_h3]:leading-[var(--lh-heading)]",
  "[&_h4]:mb-[var(--sp-1-5)] [&_h4]:mt-[var(--sp-4)] [&_h4]:text-[length:var(--fs-md)] [&_h4]:leading-[var(--lh-heading)]",
  "[&_p]:mb-[var(--sp-2-5)] [&_p]:mt-0",
  "[&_ul]:mb-[var(--sp-2-5)] [&_ul]:mt-0 [&_ul]:list-disc [&_ul]:pl-[var(--sp-5)]",
  "[&_ol]:mb-[var(--sp-2-5)] [&_ol]:mt-0 [&_ol]:list-decimal [&_ol]:pl-[var(--sp-5)]",
  "[&_li]:mb-[var(--sp-1)] [&_li]:mt-0",
  "[&_a]:text-[var(--accent-text)] [&_a]:no-underline hover:[&_a]:underline",
  "[&_code]:rounded-[var(--r-xs)] [&_code]:bg-[var(--bg-2)] [&_code]:px-[var(--sp-1)] [&_code]:py-px [&_code]:text-[length:var(--fs-sm)]",
  "[&_pre]:mb-[var(--sp-3)] [&_pre]:mt-0 [&_pre]:overflow-auto [&_pre]:rounded-[var(--r-sm)] [&_pre]:border [&_pre]:border-[var(--border)] [&_pre]:bg-[var(--bg-2)] [&_pre]:px-[var(--sp-2-5)] [&_pre]:py-[var(--sp-2)]",
  "[&_pre_code]:bg-transparent [&_pre_code]:p-0",
  "[&_blockquote]:mb-[var(--sp-3)] [&_blockquote]:mt-0 [&_blockquote]:rounded-[var(--r-sm)] [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--select)] [&_blockquote]:bg-[var(--accent-soft)] [&_blockquote]:px-[var(--sp-3)] [&_blockquote]:py-[var(--sp-2)]",
  "[&_blockquote_p:last-child]:mb-0",
  "[&_table]:mb-[var(--sp-3)] [&_table]:mt-0 [&_table]:border-collapse [&_table]:text-[length:var(--fs-sm)]",
  "[&_th]:border [&_th]:border-[var(--border)] [&_th]:bg-[var(--bg-2)] [&_th]:px-[var(--sp-1-5)] [&_th]:py-[var(--sp-1)] [&_th]:text-left [&_th]:align-top [&_th]:font-semibold",
  "[&_td]:border [&_td]:border-[var(--border)] [&_td]:px-[var(--sp-1-5)] [&_td]:py-[var(--sp-1)] [&_td]:text-left [&_td]:align-top",
  "[&_hr]:my-[var(--sp-4)] [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-[var(--border)]",
  "[&_figure]:mb-[var(--sp-3)] [&_figure]:mt-0",
  "[&_img]:max-w-full [&_img]:rounded-[var(--r-sm)] [&_img]:border [&_img]:border-[var(--border)]",
  "[&_figcaption]:mt-[var(--sp-1)] [&_figcaption]:text-[length:var(--fs-xs)] [&_figcaption]:text-[var(--muted)]",
].join(" ");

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
    else guide.current?.focus();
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
      <div
        className="grid h-[64vh] max-h-[calc(var(--sp-unit)*160)] min-h-[calc(var(--sp-unit)*80)] grid-cols-[220px_1fr] gap-[var(--sp-4)] outline-none max-[700px]:flex max-[700px]:h-full max-[700px]:max-h-none max-[700px]:flex-col max-[700px]:gap-0"
        ref={guide}
        tabIndex={-1}
      >
        <div className="mb-[var(--sp-2)] hidden grid-cols-[minmax(0,1fr)_minmax(0,42%)] gap-[var(--sp-1-5)] max-[700px]:grid max-[700px]:flex-none">
          <TextInput
            className="w-full min-w-0"
            placeholder="Search the guide…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search the guide"
          />
          <SelectBox className="w-full min-w-0" value={shown?.id ?? ""} onChange={(e) => open(e.target.value)} aria-label="Guide page">
            {pages.length ? (
              pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))
            ) : (
              <option value="">No page matches “{q.trim()}”</option>
            )}
          </SelectBox>
        </div>
        <aside className="flex min-h-0 flex-col gap-[var(--sp-0-5)] overflow-auto border-r border-[var(--border)] pr-[var(--sp-2)] max-[700px]:hidden">
          <TextInput
            ref={wideSearch}
            className="mb-[var(--sp-1)] w-full"
            placeholder="Search the guide…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search the guide"
          />
          <div className={`${HINT} px-[var(--sp-1-5)] pb-[var(--sp-1-5)] pt-0`}>
            {words.length ? `${pages.length} page${pages.length === 1 ? "" : "s"} match` : `${DOC_PAGES.length} pages`}
          </div>
          {pages.map((p) => (
            <Btn
              key={p.id}
              variant={shown?.id === p.id ? "secondary" : "subtle"}
              size="small"
              className="w-full justify-start whitespace-normal text-left"
              onClick={() => open(p.id)}
              title={p.title}
            >
              {p.title}
            </Btn>
          ))}
          {!pages.length && <p className={HINT}>Nothing matches “{q.trim()}”.</p>}
        </aside>
        <div className={DOC_BODY} ref={body}>
          {shown ? (
            <>
              {back.length > 0 && (
                <Btn variant="subtle" size="small" className="mb-[var(--sp-2)]" onClick={goBack} title={`Back to ${backLabel}`}>
                  <ArrowLeft width={13} height={13} /> {backLabel}
                </Btn>
              )}
              <Markdown text={shown.body} onPage={open} />
            </>
          ) : (
            <p className={HINT}>{words.length ? `Nothing matches “${q.trim()}”.` : "Type a word the guide uses, such as “hoop”, “satin” or “export”."}</p>
          )}
        </div>
      </div>
    </Dialog>
  );
}
