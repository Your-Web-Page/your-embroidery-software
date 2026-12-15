// Help ▸ Licences: Your Embroidery Software's own licence and every third-party component it
// ships (embroidery fonts, outline fonts, ported code, npm packages, Rust
// crates) with full licence texts. Data: public/licenses/third-party.json
// (scripts/gen-licenses.mjs) and public/fonts/inkstitch (scripts/bundle-fonts.mjs).

import { ArrowUpRightFromSquare as ExternalLink, ChevronDown, ChevronRight, Magnifier as Search } from "@gravity-ui/icons";
import { useEffect, useMemo, useState } from "react";
import { embroideryIndex, embroideryLicense, type EmbroideryIndex } from "../lib/fonts";
import { Dialog, ExtLink, Btn, TextInput } from "./ui";

interface Item {
  name: string;
  version: string;
  license: string;
  author: string;
  url: string;
  note?: string;
  files: { file: string; text: string | null }[];
}
interface ThirdParty {
  generated: string;
  /** licence text id (see texts) */
  app: { license: string; text: string };
  ported: Item[];
  npm: Item[];
  cargo: Item[];
  texts: Record<string, string>;
}

type Tab = "app" | "embroidery" | "ported" | "npm" | "cargo";

const HINT = "text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]";
const HINT_WARN = "text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--warning-text)]";
const PRE = "m-0 max-h-[calc(var(--sp-unit)*65)] overflow-auto whitespace-pre-wrap rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-2)] px-[var(--sp-2-5)] py-[var(--sp-2)] text-[length:var(--fs-xs)] leading-[var(--lh-copy)]";
const LIC_BODY = "pb-[var(--sp-2-5)] pl-[calc(var(--sp-unit)*7.25)] pr-[var(--sp-3)]";

let dataP: Promise<ThirdParty> | null = null;
const thirdParty = () => {
  if (!dataP) {
    dataP = fetch("/licenses/third-party.json").then((r) => r.json() as Promise<ThirdParty>);
    dataP.catch(() => (dataP = null));
  }
  return dataP;
};

/** Embroidery fonts as licence items; texts load when a row is opened. */
const fontItems = (ix: EmbroideryIndex): (Item & { fontId: string })[] =>
  ix.fonts.map((f) => ({
    fontId: f.id,
    name: f.name,
    version: "",
    license: f.license,
    author: f.original ? `Based on ${f.original}` : "",
    url: f.url,
    note: f.description,
    files: [],
  }));

function Row({ item, texts, loadText }: { item: Item; texts: Record<string, string>; loadText?: () => Promise<string> }) {
  const [open, setOpen] = useState(false);
  const [lazy, setLazy] = useState<string | null>(null);
  useEffect(() => {
    if (open && loadText && lazy === null) loadText().then((t) => setLazy(t || "No licence file is included with this font; see its stated licence."));
  }, [open, loadText, lazy]);
  return (
    <div className="[&+&]:border-t [&+&]:border-[var(--border)]">
      <Btn variant="subtle" size="small" className="h-auto w-full justify-start gap-[var(--sp-1-5)] rounded-[var(--r-md)] px-[var(--sp-2-5)] py-[var(--sp-1-5)] text-[length:var(--fs-md)] font-normal hover:bg-[var(--accent-soft)]" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? <ChevronDown width={13} height={13} /> : <ChevronRight width={13} height={13} />}
        <b>{item.name}</b>
        {item.version && <span className="text-[length:var(--fs-xs)] text-[var(--muted)]">{item.version}</span>}
        <span className="ml-auto" />
        <span className="max-w-[45%] truncate rounded-[var(--r-full)] border border-[var(--border)] px-2 py-0.5 text-[length:var(--fs-xs)] text-[var(--muted)]">{item.license}</span>
      </Btn>
      {open && (
        <div className={LIC_BODY}>
          {(item.author || item.url || item.note) && (
            <p className="mb-[var(--sp-1-5)] mt-0 flex flex-wrap gap-x-[var(--sp-3-5)] gap-y-[var(--sp-1)] text-[length:var(--fs-sm)] text-[var(--muted)]">
              {item.note && <span>{item.note}</span>}
              {item.author && <span>{item.author}</span>}
              {item.url && (
                <ExtLink className="text-[var(--accent-text)]" href={item.url}>
                  {item.url.replace(/^https?:\/\//, "")} <ExternalLink width={10} height={10} />
                </ExtLink>
              )}
            </p>
          )}
          {loadText ? (
            <pre className={PRE}>{lazy ?? "Loading…"}</pre>
          ) : item.files.length ? (
            item.files.map((f) => (
              <div key={f.file}>
                {item.files.length > 1 && <h4 className="mb-[var(--sp-1)] mt-[var(--sp-2)] text-[length:var(--fs-xs)] text-[var(--muted)]">{f.file}</h4>}
                <pre className={PRE}>{f.text ? texts[f.text] : ""}</pre>
              </div>
            ))
          ) : (
            <pre className={PRE}>Licensed under {item.license}.</pre>
          )}
        </div>
      )}
    </div>
  );
}

export function LicensesDialog({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<ThirdParty | null>(null);
  const [fonts, setFonts] = useState<EmbroideryIndex | null>(null);
  const [tab, setTab] = useState<Tab>("app");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    thirdParty()
      .then(setData)
      .catch((e) => setError(String(e)));
    embroideryIndex()
      .then(setFonts)
      .catch(() => {});
  }, []);
  const embroidery = useMemo(() => (fonts ? fontItems(fonts) : []), [fonts]);
  const lists: Record<Exclude<Tab, "app">, Item[]> = {
    embroidery,
    ported: data?.ported ?? [],
    npm: data?.npm ?? [],
    cargo: data?.cargo ?? [],
  };
  const tabs: [Tab, string][] = [
    ["app", "Your Embroidery Software"],
    ["embroidery", `Embroidery fonts (${embroidery.length})`],
    ["ported", "Ported code"],
    ["npm", `JavaScript (${lists.npm.length})`],
    ["cargo", `Rust (${lists.cargo.length})`],
  ];
  const q = query.trim().toLowerCase();
  const items =
    tab === "app"
      ? []
      : lists[tab].filter((i) => !q || i.name.toLowerCase().includes(q) || i.license.toLowerCase().includes(q) || i.author.toLowerCase().includes(q));
  // licence summary of the current list
  const summary = useMemo(() => {
    if (tab === "app") return "";
    const n = new Map<string, number>();
    for (const i of lists[tab]) n.set(i.license, (n.get(i.license) ?? 0) + 1);
    return [...n.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([l, c]) => `${l} ×${c}`)
      .join(" · ");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, data, embroidery]);

  return (
    <Dialog wide title="Licences" onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Licence lists">
          {tabs.map(([id, label]) => (
            <Btn key={id} variant={tab === id ? "primary" : "subtle"} size="small" onClick={() => setTab(id)}>
              {label}
            </Btn>
          ))}
        </div>
        {tab !== "app" && (
          <label className="flex min-w-40 flex-1 items-center gap-1.5">
            <Search width={13} height={13} />
            <TextInput
              className="w-full"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, licence or author…"
              aria-label="Search licences"
            />
          </label>
        )}
      </div>
      {error && <p className={HINT_WARN}>Could not load the licence list: {error}</p>}
      {tab === "app" ? (
        <div>
          <p className="mx-[var(--sp-0-5)] mb-[var(--sp-2-5)] mt-[var(--sp-1)] text-[length:var(--fs-md)] leading-[var(--lh-relaxed)]">
            Your Embroidery Software is free software: you can redistribute it and/or modify it under the terms of the <b>GNU General Public License</b> as
            published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It includes algorithms ported
            from Ink/Stitch (GPL-3.0) and its file library pystitch (MIT); the other tabs list every font, library and crate shipped with the app and their
            licences.
          </p>
          <p className={HINT}>
            Embroidery fonts come from the Ink/Stitch community collection
            {fonts?.commit ? ` (${fonts.source} @ ${fonts.commit.slice(0, 7)})` : ""}. Fonts may carry their own terms (most are SIL OFL 1.1) — check a font's
            licence before selling designs made with it.
            {data ? ` Licence list generated ${data.generated}.` : ""}
          </p>
          <pre className={`${PRE} max-h-[40vh]`}>{data ? (data.texts[data.app.text] ?? "") : "Loading…"}</pre>
        </div>
      ) : (
        <>
          <p className={`${HINT} px-[var(--sp-0-5)] py-[var(--sp-1-5)]`}>
            {tab === "embroidery" && "Every Ink/Stitch embroidery font with the licence file shipped by its author. "}
            {tab === "ported" && "Projects whose code or data Your Embroidery Software's engine is derived from. "}
            {tab === "npm" && "JavaScript packages in the app's user interface. "}
            {tab === "cargo" && "Rust crates compiled into the stitch engine and the desktop app (all platforms). "}
            {summary}
          </p>
          <div className="max-h-[54vh] overflow-auto rounded-[var(--r-md)] border border-[var(--border)]">
            {items.map((i) => (
              <Row
                key={`${i.name}@${i.version}`}
                item={i}
                texts={data?.texts ?? {}}
                loadText={"fontId" in i ? () => embroideryLicense((i as { fontId: string }).fontId).then((t) => t || "") : undefined}
              />
            ))}
            {!items.length && (
              <div className={`flex items-center gap-2 ${HINT}`}>
                <span>
                  {data || tab === "embroidery"
                    ? q
                      ? `No licence matches “${query.trim()}” — try a shorter name.`
                      : "No licences listed in this category."
                    : "Loading the licence list…"}
                </span>
                {q && (
                  <Btn variant="subtle" size="small" onClick={() => setQuery("")}>
                    Clear search
                  </Btn>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}
