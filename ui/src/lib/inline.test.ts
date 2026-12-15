// The guide's inline reader (npm run test:match inline): text with pictures,
// links, code, keys — and bold or italic round any of them.

import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { inline, type InlineCtx } from "../docs/inline";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};

const ctx: InlineCtx = {
  onPage: () => {},
  hasPage: (id) => id === "getting-started",
  image: () => "",
  external: () => {},
};
const html = (text: string) => renderToStaticMarkup(createElement(Fragment, null, ...inline(text, ctx, "t")));

// a bold link: the form the guide's own home page uses
check(
  html("**[Getting started](Getting-Started.md)**") === '<strong><a href="#doc-getting-started">Getting started</a></strong>',
  `a bold page link (${html("**[Getting started](Getting-Started.md)**")})`,
);
check(html("**<kbd>A</kbd>**") === "<strong><kbd>A</kbd></strong>", `a bold key (${html("**<kbd>A</kbd>**")})`);
check(html("***both***") === "<strong><em>both</em></strong>", `bold and italic (${html("***both***")})`);
check(
  html("**Gaps longer than *Trim jumps over***") === "<strong>Gaps longer than <em>Trim jumps over</em></strong>",
  `italic inside bold (${html("**Gaps longer than *Trim jumps over***")})`,
);
check(
  html("[**x**](https://example.com)") === '<a href="https://example.com" target="_blank" rel="noreferrer"><strong>x</strong></a>',
  `bold inside a link label (${html("[**x**](https://example.com)")})`,
);
check(html("* not a pair") === "* not a pair", "an unmatched star stays text");
check(html("** open") === "** open", "an unmatched bold marker stays text");
check(!html("plain **bold** text").includes("**"), "no markers leak from a plain bold run");
check(html("[label](Missing-Page.md)") === '<span class="italic text-[var(--faint)]" title="Not part of the built-in guide">label</span>', "a page the guide has not got");

// a link to a heading keeps its anchor, so the reader can scroll to it
const anchored = renderToStaticMarkup(createElement(Fragment, null, ...inline("[Hoop shapes](Getting-Started.md#first-design)", ctx, "a")));
check(anchored === '<a href="#doc-getting-started-first-design">Hoop shapes</a>', `an anchored page link (${anchored})`);
check(html("`a*b*`") === "<code>a*b*</code>", "code is taken as it is");

if (failed) throw new Error(`${failed} inline check${failed === 1 ? "" : "s"} failed`);
console.log("inline: all passed");
