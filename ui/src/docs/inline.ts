// The inline parts of a guide page: pictures, links, code, keys, and emphasis
// over all of them. Emphasis is parsed after the others are masked, so bold
// can wrap a link or a key: `**[Getting started](Getting-Started.md)**`.
// Elements are built without JSX, so Node can test the reader directly.

import { createElement, type MouseEvent, type ReactNode } from "react";

export interface InlineCtx {
  onPage: (id: string, anchor?: string) => void;
  hasPage: (id: string) => boolean;
  image: (src: string) => string;
  external: (url: string) => void;
}

const ATOMS = /(!\[[^\]]*\]\([^)]+\))|(\[([^\]]+)\]\(([^)]+)\))|(`([^`]+)`)|(<kbd>([\s\S]*?)<\/kbd>)/g;
// a private-use character, so no guide text can collide with a placeholder
const PLACEHOLDER = /\uE000(\d+)\uE000/g;

/** Text with its pictures, links, code and keys as elements, and emphasis round them. */
export function inline(text: string, ctx: InlineCtx, key: string): ReactNode[] {
  const atoms: ReactNode[] = [];
  const masked = text.replace(ATOMS, (m) => {
    atoms.push(atom(m, ctx, `${key}-a${atoms.length}`));
    return `\uE000${atoms.length - 1}\uE000`;
  });
  return emphasis(masked, ctx, key, atoms);
}

function atom(m: string, ctx: InlineCtx, key: string): ReactNode {
  if (m.startsWith("!")) {
    const pic = m.match(/!\[([^\]]*)\]\(([^)]+)\)/)!;
    const url = ctx.image(pic[2]);
    return url
      ? createElement("img", { key, src: url, alt: pic[1], loading: "lazy" })
      : createElement("span", { key, className: "italic text-[var(--faint)]" }, `[${pic[1] || "picture"}]`);
  }
  if (m.startsWith("<kbd>")) return createElement("kbd", { key }, m.slice(5, -6));
  if (m.startsWith("`")) return createElement("code", { key }, m.slice(1, -1));
  const link = m.match(/\[([^\]]+)\]\(([^)]+)\)/)!;
  const href = link[2];
  const label = inline(link[1], ctx, `${key}-l`);
  if (/\.md(#.*)?$/i.test(href)) {
    const hash = href.indexOf("#");
    const file = hash >= 0 ? href.slice(0, hash) : href;
    const anchor = hash >= 0 ? href.slice(hash + 1) : undefined;
    const page = file.replace(/^.*\//, "").replace(/\.md$/i, "").toLowerCase();
    return ctx.hasPage(page)
      ? createElement(
          "a",
          {
            key,
            href: anchor ? `#doc-${page}-${anchor}` : `#doc-${page}`,
            onClick: (e: MouseEvent) => {
              e.preventDefault();
              ctx.onPage(page, anchor);
            },
          },
          ...label,
        )
      : createElement("span", { key, className: "italic text-[var(--faint)]", title: "Not part of the built-in guide" }, ...label);
  }
  if (/^https?:/i.test(href))
    return createElement(
      "a",
      {
        key,
        href,
        target: "_blank",
        rel: "noreferrer",
        onClick: (e: MouseEvent) => {
          e.preventDefault();
          ctx.external(href);
        },
      },
      ...label,
    );
  return createElement("a", { key, href }, ...label);
}

/** Bold and italic, one inside the other too: `**a *b* c**` and `***both***`. */
function emphasis(text: string, ctx: InlineCtx, key: string, atoms: ReactNode[]): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  let n = 0;
  while (at < text.length) {
    const star = text.indexOf("*", at);
    if (star < 0) {
      out.push(...runs(text.slice(at), atoms));
      break;
    }
    let end = star;
    while (text[end] === "*") end++;
    if (end - star >= 2) {
      const close = closingBold(text, end);
      if (close) {
        if (star > at) out.push(...runs(text.slice(at, star), atoms));
        const id = `${key}-b${n++}`;
        out.push(createElement("strong", { key: id }, ...emphasis(text.slice(star + 2, close.start), ctx, id, atoms)));
        at = close.end;
        continue;
      }
    } else {
      const close = closingItalic(text, star + 1);
      if (close >= 0) {
        if (star > at) out.push(...runs(text.slice(at, star), atoms));
        const id = `${key}-i${n++}`;
        out.push(createElement("em", { key: id }, ...emphasis(text.slice(star + 1, close), ctx, id, atoms)));
        at = close + 1;
        continue;
      }
    }
    out.push(...runs(text.slice(at, end), atoms));
    at = end;
  }
  return out;
}

/** A run of plain text, with any masked pictures, links and keys put back. */
function runs(text: string, atoms: ReactNode[]): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(PLACEHOLDER)) {
    const i = m.index ?? 0;
    if (i > at) out.push(text.slice(at, i));
    out.push(atoms[Number(m[1])]);
    at = i + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** Where a `**` closes: content ends before the run's last two stars. */
function closingBold(text: string, from: number): { start: number; end: number } | null {
  for (let i = from; i < text.length; i++) {
    if (text[i] !== "*") continue;
    let j = i;
    while (text[j] === "*") j++;
    if (j - i >= 2) return { start: j - 2, end: j };
    i = j - 1;
  }
  return null;
}

/** The next single star after `from` (a run of two or more is bold, not italic). */
function closingItalic(text: string, from: number): number {
  for (let i = from; i < text.length;) {
    if (text[i] !== "*") {
      i++;
      continue;
    }
    let j = i;
    while (text[j] === "*") j++;
    if (j - i === 1) return i;
    i = j;
  }
  return -1;
}
