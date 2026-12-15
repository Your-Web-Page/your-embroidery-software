// A small Markdown reader for the guide: what the wiki pages use — headings,
// paragraphs, lists (nested too), tables, quotes, fenced code, pictures, links
// and <kbd>. No HTML is interpreted, and no other Markdown is invented.

import { useMemo, type ReactNode } from "react";
import { openExternal } from "../lib/platform";
import { inline as renderInline } from "./inline";
import { docImage, pageById } from "./pages";

/** A page's text as blocks. */
export function Markdown({ text, onPage }: { text: string; onPage: (id: string) => void }) {
  const blocks = useMemo(() => blocksOf(text, onPage), [text, onPage]);
  return (
    <div className="text-[length:var(--fs-md)] leading-[var(--lh-loose)] text-[var(--text)] [&_a]:text-[var(--accent-text)] [&_a]:no-underline [&_a:hover]:underline [&_blockquote]:mb-[var(--sp-3)] [&_blockquote]:rounded-[var(--r-sm)] [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--select)] [&_blockquote]:bg-[var(--accent-soft)] [&_blockquote]:px-[var(--sp-3)] [&_blockquote]:py-[var(--sp-2)] [&_code]:rounded-[var(--r-xs)] [&_code]:bg-[var(--bg-2)] [&_code]:px-[var(--sp-1)] [&_code]:py-px [&_code]:text-[length:var(--fs-sm)] [&_hr]:my-[var(--sp-4)] [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-[var(--border)] [&_img]:max-w-full [&_img]:rounded-[var(--r-sm)] [&_img]:border [&_img]:border-[var(--border)] [&_kbd]:rounded-[var(--r-xs)] [&_kbd]:border [&_kbd]:border-b-2 [&_kbd]:border-[var(--border)] [&_kbd]:bg-[var(--bg-3)] [&_kbd]:px-[var(--sp-1)] [&_kbd]:py-px [&_kbd]:font-mono [&_kbd]:text-[length:var(--fs-2xs)] [&_kbd]:text-[var(--muted)] [&_li]:mb-[var(--sp-1)] [&_ol]:mb-[var(--sp-2-5)] [&_ol]:list-decimal [&_ol]:pl-[var(--sp-5)] [&_p]:mb-[var(--sp-2-5)] [&_pre]:mb-[var(--sp-3)] [&_pre]:overflow-auto [&_pre]:rounded-[var(--r-sm)] [&_pre]:border [&_pre]:border-[var(--border)] [&_pre]:bg-[var(--bg-2)] [&_pre]:px-[var(--sp-2-5)] [&_pre]:py-[var(--sp-2)] [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:mb-[var(--sp-3)] [&_table]:border-collapse [&_table]:text-[length:var(--fs-sm)] [&_td]:border [&_td]:border-[var(--border)] [&_td]:px-[var(--sp-1-5)] [&_td]:py-[var(--sp-1)] [&_td]:text-left [&_td]:align-top [&_th]:border [&_th]:border-[var(--border)] [&_th]:bg-[var(--bg-2)] [&_th]:px-[var(--sp-1-5)] [&_th]:py-[var(--sp-1)] [&_th]:text-left [&_th]:align-top [&_th]:font-semibold [&_ul]:mb-[var(--sp-2-5)] [&_ul]:list-disc [&_ul]:pl-[var(--sp-5)]">
      {blocks}
    </div>
  );
}

const heading = /^(#{1,4})\s+(.*)$/;
const bullet = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
const fence = /^\s*```/;
const rule = /^\s*(---+|\*\*\*+)\s*$/;
const quote = /^\s*>\s?/;
const tableRow = /^\s*\|/;

/** "Hoops and the frame" → "hoops-and-the-frame", for in-page links. */
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function blocksOf(text: string, onPage: (id: string) => void): ReactNode[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;
  const k = () => `b${key++}`;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    // fenced code, taken as it is
    if (fence.test(line)) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !fence.test(lines[i])) body.push(lines[i++]);
      i++;
      out.push(
        <pre key={k()}>
          <code>{body.join("\n")}</code>
        </pre>,
      );
      continue;
    }
    const h = line.match(heading);
    if (h) {
      const id = slug(h[2]);
      const H = `h${h[1].length}` as "h1" | "h2" | "h3" | "h4";
      const headingClass =
        H === "h1"
          ? "mt-0 mb-[var(--sp-1-5)] text-[length:var(--fs-2xl)] leading-[var(--lh-heading)]"
          : H === "h2"
            ? "mt-[var(--sp-4)] mb-[var(--sp-1-5)] text-[length:var(--fs-xl)] leading-[var(--lh-heading)]"
            : H === "h3"
              ? "mt-[var(--sp-4)] mb-[var(--sp-1-5)] text-[length:var(--fs-lg)] leading-[var(--lh-heading)]"
              : "mt-[var(--sp-4)] mb-[var(--sp-1-5)] text-[length:var(--fs-md)] leading-[var(--lh-heading)]";
      out.push(
        <H key={k()} id={id} className={headingClass}>
          {inline(h[2], onPage, `h${key}`)}
        </H>,
      );
      i++;
      continue;
    }
    if (rule.test(line)) {
      out.push(<hr key={k()} />);
      i++;
      continue;
    }
    // a table: a row of cells, then the |---|---| line
    if (tableRow.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const cells = (s: string) =>
        s
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const body: string[][] = [];
      while (i < lines.length && tableRow.test(lines[i])) body.push(cells(lines[i++]));
      out.push(
        <table key={k()}>
          <thead>
            <tr>
              {head.map((c, n) => (
                <th key={n}>{inline(c, onPage, `th${key}-${n}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, r) => (
              <tr key={r}>
                {row.map((c, n) => (
                  <td key={n}>{inline(c, onPage, `td${key}-${r}-${n}`)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }
    // a list: its items, with the lists inside them
    if (bullet.test(line)) {
      const [node, next] = listAt(lines, i, line.match(bullet)![1].length, onPage);
      out.push(<div key={k()}>{node}</div>);
      i = next;
      continue;
    }
    // a quote: its lines, blank ones starting a new paragraph
    if (quote.test(line)) {
      const body: string[] = [];
      while (i < lines.length && quote.test(lines[i])) body.push(lines[i++].replace(quote, ""));
      const paragraphs: string[][] = [[]];
      for (const l of body) {
        if (l.trim()) paragraphs[paragraphs.length - 1].push(l);
        else if (paragraphs[paragraphs.length - 1].length) paragraphs.push([]);
      }
      out.push(
        <blockquote key={k()}>
          {paragraphs
            .filter((p) => p.length)
            .map((p, n) => (
              <p key={n}>{inline(p.join(" "), onPage, `q${key}-${n}`)}</p>
            ))}
        </blockquote>,
      );
      continue;
    }
    // a picture on its own line
    const pic = line.match(/^\s*!\[([^\]]*)\]\(([^)]+)\)\s*$/);
    if (pic) {
      const src = docImage(pic[2]);
      out.push(
        src ? (
          <figure key={k()} className="mb-[var(--sp-3)]">
            <img src={src} alt={pic[1]} loading="lazy" />
            {pic[1] && <figcaption className="mt-[var(--sp-1)] text-[length:var(--fs-xs)] text-[var(--muted)]">{pic[1]}</figcaption>}
          </figure>
        ) : (
          <p key={k()} className="italic text-[var(--faint)]">
            [{pic[1] || "picture"}]
          </p>
        ),
      );
      i++;
      continue;
    }
    // a paragraph, until something else starts
    const body: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !heading.test(lines[i]) &&
      !bullet.test(lines[i]) &&
      !fence.test(lines[i]) &&
      !rule.test(lines[i]) &&
      !quote.test(lines[i]) &&
      !tableRow.test(lines[i]) &&
      !/^\s*!\[[^\]]*\]\([^)]+\)\s*$/.test(lines[i])
    )
      body.push(lines[i++]);
    out.push(<p key={k()}>{inline(body.join(" "), onPage, `p${key}`)}</p>);
  }
  return out;
}

/** The list at `start` (whose first item is indented `indent`), and where it ends. */
function listAt(lines: string[], start: number, indent: number, onPage: (id: string) => void): [ReactNode, number] {
  const ordered = /^\s*\d+\./.test(lines[start]);
  const items: { text: string; sub: ReactNode[] }[] = [];
  let i = start;
  while (i < lines.length) {
    const m = lines[i].match(bullet);
    if (!m) break;
    const ind = m[1].length;
    if (ind < indent) break;
    if (ind > indent) {
      // a list inside the item before it
      const [sub, next] = listAt(lines, i, ind, onPage);
      if (items.length) items[items.length - 1].sub.push(sub);
      i = next;
      continue;
    }
    items.push({ text: m[3], sub: [] });
    i++;
    // an indented line that is not a list item continues this item's text
    while (i < lines.length && lines[i].trim() && !bullet.test(lines[i]) && /^\s+\S/.test(lines[i])) {
      items[items.length - 1].text += ` ${lines[i].trim()}`;
      i++;
    }
  }
  // an indented paragraph after a list inside an item belongs to that item
  while (i < lines.length && items.length && lines[i].trim() && !bullet.test(lines[i]) && /^\s{2,}\S/.test(lines[i])) {
    items[items.length - 1].text += ` ${lines[i].trim()}`;
    i++;
  }
  // a blank line, then an indented paragraph: it still belongs to the item above
  let j = i;
  while (j < lines.length && !lines[j].trim()) j++;
  if (j < lines.length && items.length && !bullet.test(lines[j]) && new RegExp(`^\\s{${indent + 2},}\\S`).test(lines[j])) {
    let extra = "";
    while (j < lines.length && lines[j].trim() && !bullet.test(lines[j])) extra += ` ${lines[j++].trim()}`;
    items[items.length - 1].text += extra;
    i = j;
  }
  const rows = items.map((it, n) => (
    <li key={n}>
      {inline(it.text, onPage, `li${start}-${n}`)}
      {it.sub.length ? <div className="mt-[var(--sp-1)]">{it.sub}</div> : null}
    </li>
  ));
  return [ordered ? <ol key="l">{rows}</ol> : <ul key="l">{rows}</ul>, i];
}

/** Guide text with pictures, links, code, keys, bold and italic. */
function inline(text: string, onPage: (id: string) => void, key: string): ReactNode[] {
  return renderInline(text, { onPage, hasPage: (id) => !!pageById(id), image: docImage, external: (url) => void openExternal(url) }, key);
}
