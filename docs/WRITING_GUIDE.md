# Yes Writing & UI Explanation Guide

A design and copywriting guide for all user-facing text in Yes: labels, tooltips, status hints, empty states, toasts, errors, issues, and dialog helpers.

---

## 1. Voice and tone

Yes sounds like **a knowledgeable, patient embroiderer sitting beside you at the machine** — never like an academic paper, a compiler error, or a dry CAD manual.

- **Approachable, not cutesy.** Warm, plain, and reassuring without exclamation-mark hype, emojis, or slang.
- **Clear for beginners, fast for experts.** Keep visible labels short and scannable (1–3 words). Put the plain-English _what it does and why it matters_ in the tooltip or a brief inline hint.
- **Respectful and non-blaming.** When something won't sew well or can't run, explain the physical reason at the machine and give the next step.
- **Calm about trade-offs.** Embroidery is full of physical trade-offs (density vs. stiffness, trims vs. jump threads, pull vs. registration). Name the trade-off plainly so the user can choose with confidence.

---

## 2. Core principles

### 2.1 Explain _what_ happens and _why_ it matters

Never write a tooltip that merely repeats the label. Answer at least one of:

1. **What changes** when you adjust or click this?
2. **Why it matters at the machine** (e.g., stops fabric puckering, prevents thread nests, hides travel stitches)?
3. **Which direction does what** (e.g., smaller spacing = denser stitches; higher thread number = finer thread)?

| Avoid                                       | Prefer                                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `Row spacing`                               | `Distance between fill rows — smaller is denser and covers more fabric; larger is lighter and uses fewer stitches` |
| `Arrow: Arrow shape`                        | `Arrow — compact pointed knot that hides cleanly inside narrow satin columns`                                      |
| `Min. stitch: Shorter stitches are dropped` | `Drop stitches shorter than this — prevents thread nests, stiff bumps and needle breaks`                           |
| `Trim after` _(no tooltip)_                 | `Cut the thread after sewing this object instead of leaving a jump stitch to the next one`                         |

### 2.2 Speak in Yes's own voice — keep internals out of the UI

Users care about what their embroidery machine will sew, not which algorithm, JSON field, neural network, or upstream feature inspired a control.

- **Never leak implementation origins in tooltips or headings:** omit `(Ink/Stitch …)`, `(from its source)`, `(font.json: reversible false)`, `(horiz_adv_x_space, px)`, `(the font's default_variant)`, `(Kopf & Lischinski)`, `(flow-based difference of Gaussians)`, `MobileSAM`, `DexiNed`, `Informative Drawings`, `Tesseract`, or forum thread citations.
- **Mention Ink/Stitch only where interoperability genuinely matters to the user:**
  - Opening Ink/Stitch-compatible SVGs (the design export itself is a machine file)
  - Importing an Ink/Stitch font folder (`Import Ink/Stitch font…`)
  - Choosing the `Ink/Stitch` defaults preset (when matching Ink/Stitch stitch output)
  - Linking to `Help ▸ Ink/Stitch documentation` and attribution in `About` / `Licences`
- **Never name competing commercial editors** — describe the stitch behaviour in plain words (enforced automatically by `node scripts/check-wording.mjs`).

### 2.3 Translate embroidery, vector, and colour-science jargon

When an established embroidery term is the right short label (like _Tatami_, _Underlay_, or _Pull compensation_), keep the crisp label and explain it in plain English in its tooltip or inline note. When a term is pure CAD, math, or computer-vision jargon, replace it outright.

| Term                                                                                     | How to handle it in Yes                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tatami**                                                                               | Keep as the fill-style name; explain: _"Staggered rows of stitches — the standard flat fill for solid areas."_                                                                                                                                              |
| **Underlay**                                                                             | Keep; explain: _"Foundation stitches sewn first beneath the top layer to steady the fabric and stop it showing through."_                                                                                                                                   |
| **Pull compensation**                                                                    | Keep (avoid cryptic `Pull comp.` where space allows); explain: _"Stitches the shape slightly wider to counter thread tension pulling the fabric inwards."_                                                                                                  |
| **Bean / Triple stitch**                                                                 | Prefer **Triple** / **Heavy** in primary UI; explain: _"Sewn back and forth three (or five) times per step for a bold, hand-stitched line."_                                                                                                                |
| **Rails & rungs**                                                                        | Explain on first contact: _"the two outer edges (rails)"_ and _"cross-lines (rungs) that set stitch direction"_. Use **Direction guides** consistently in the Satin panel.                                                                                  |
| **Lock stitches / Tie-in & tie-out**                                                     | Explain: _"Tiny anchor stitches at the start and end so the thread won't unravel."_                                                                                                                                                                         |
| **Knockdown**                                                                            | Explain _why_: _"A light netting sewn first to flatten fluffy fabrics like towels, fleece or faux fur."_                                                                                                                                                    |
| **Appliqué**                                                                             | Always spell out the 3-step workflow when introducing it: _"placement outline → tack-down → satin cover border."_                                                                                                                                           |
| **Thread weight (75, 60, 40, 30, 12)**                                                   | Explicitly note _"Higher number = finer thread"_ and mark **40 wt** as standard.                                                                                                                                                                            |
| **ΔE / CIEDE2000**                                                                       | Never show bare `CIEDE2000`. Use _"colour difference (ΔE)"_ and include the visual scale where helpful: _"< 1 invisible, < 3 barely noticeable in thread, > 6 visibly different."_                                                                          |
| **spm**                                                                                  | Write _"stitches/min"_ or explain _"stitches per minute"_ in tooltips.                                                                                                                                                                                      |
| **Hilbert curve / Lattice / Random walk**                                                | Use plain visual names: **Maze** (_"One continuous maze-like line with even texture and no jumps"_), **Basic grids** instead of _Lattices_, **Quilting stipple / meander** instead of _random walk_.                                                        |
| **Depixelize / Bicubic / Direction field / Medial axis / Majority-filter / Re-quantise** | Replace with visual outcomes: _"turn pixel art into smooth shapes"_, _"blends smoothly across grid lines"_, _"follows the picture's shading and contours"_, _"centre line of thick strokes"_, _"clean up jagged edges"_, _"re-pick colours automatically"_. |
| **Warp / Weft / Sett / Twill**                                                           | Pair weaving terms with directions: _"Across (warp)"_, _"Down (weft)"_, _"stripe pattern"_, _"diagonal ribbed weave"_.                                                                                                                                      |
| **Glyph / Cap height / Leading / Counter**                                               | Prefer _"character"_ (where natural), _"capital-letter height"_, _"line height"_, _"insides of letters"_.                                                                                                                                                   |
| **GIMP palette (.gpl)**                                                                  | Call it _"Thread palette (.gpl)"_.                                                                                                                                                                                                                          |

### 2.4 Make state, scope, and consequences obvious

Users should never wonder _"Why can't I click this?"_, _"Did that actually save?"_, or _"Where did my object go?"_.

1. **Explain disabled controls.** Every disabled button or menu item should explain _why_ it is unavailable and what unlocks it (e.g., _"Select at least 3 objects to distribute them"_, _"Unlock this object in Layers to edit its size or position"_).
2. **Distinguish preview from applied changes.** If a popover or dialog previews settings without modifying the design until a button is clicked (such as thread matching options), say so visibly: _"Preview — click Fit all to apply."_
3. **Mark inherited defaults clearly.** When an object inherits a design-wide setting (dimmed value), tell the user in the tooltip (_"Using the design default from Design ▸ Stitch-out — enter a value to override for this object"_).
4. **Clarify destructive or transforming actions.**
   - If mirroring, skewing, or non-uniformly scaling lettering turns editable text into shapes, tell the user via a brief toast (and mention Undo restores it).
   - If an action replaces the original object (e.g. _Split into stripes_, _Test swatches_, _Cutwork_, _Corners_ replacing existing guides) or absorbs a selected guide line, state it clearly in the tooltip or toast.
   - Confirm destructive resets (_Reset preferences_, _Clear autosave_) and always give toast feedback after any reset action.
5. **Show honest progress and recovery.**
   - Name the active stage (_"Tracing shapes…"_, _"Planning stitches…"_, _"Calculating savings…"_, _"Exporting…"_).
   - Never leave a loading state stuck forever on error, and never expose raw HTTP status codes or `"Engine: …"` prefixes without plain guidance.

---

## 3. UI surface patterns

### 3.1 Labels and buttons

- **Length:** 1–3 words.
- **Case:** Sentence case (`Pull compensation`, `Auto-route satins`, `Remove hidden stitches`). Never lowercase stray labels (`cx`, `cy`, `points`, `bean`) — use human labels (`Centre X`, `Centre Y`, `Points`, `Bean repeats`).
- **Action verbs:** Start action buttons with a verb (`Export`, `Split into stripes`, `Apply 4 colours`, `Reset defaults`). Include counts when acting on a selection (`Split 3 lines for cutwork`).

### 3.2 Tooltips

Yes renders tooltips through a global, themed [`TooltipHost`](../ui/src/components/TooltipHost.tsx) that enhances every `title` attribute across the interface:

- **Fast & keyboard-accessible:** Appears after a short delay (360 ms) on pointer hover with quick handoff (80 ms) between neighbouring controls, and immediately on keyboard `:focus-visible`.
- **Works on disabled controls:** Hovering a disabled button or menu item still reveals its `title` so users always see _why_ it is disabled.
- **Structure:**
  - _Single fact:_ `Label or action — practical effect (Shortcut)`
  - _Multi-part (separate with `\n` when needed):_ first line states what it is/does; second line gives the trade-off, tip, or current state.
- **Keep it scannable:** Aim for 1–2 crisp sentences (under ~160 characters). Never paste paragraphs into a tooltip — if a user _must_ read it before acting, make it a visible `.hint` note instead.

### 3.3 Inline hints and callouts

Use visible `.hint` text (not just a hover tooltip) whenever:

- A prerequisite is missing (_"Select a fill shape and an open line together (Shift-click)"_)
- A control is preview-only until confirmed (_"Preview — click Fit all to apply"_)
- A non-obvious consequence applies (_"Replaces the selected object with a grid of swatches (Undo restores it)"_)
- Context bar help (`.ctx-help`): Keep high enough contrast (`--muted`, not `--faint`) and always mirror the full text in `title` so narrow windows never hide instructions behind an ellipsis.

### 3.4 Empty states

Every empty state answers two questions: **what lives here** and **how to start**.

- Good: `"No spools in My threads yet — add colours from your design or import a thread chart to track the spools you own."`
- Avoid: `"No match."` or `"No threads yet."`

### 3.5 Toasts and status feedback

- **Confirm what changed**, with proper singular/plural (`"Fitted 1 thread"` / `"Fitted 4 threads"`).
- **Report no-ops honestly:** If _Optimise stitch order_ finds the design is already optimal, say `"Already optimal — no colour changes or jumps could be reduced"` instead of showing `"3 → 3"` as a green success.
- **Never toast `"Added 0 …"` when the user cancels a file dialog.**
- **Severity tokens:** Use semantic styles — neutral for info, green (`.success`) for completed changes, amber (`--warn`) for cautions, red (`.error`) for failures.

### 3.6 Issues and pre-flight warnings

Follow a strict three-part structure:

1. **Title:** Short problem statement (`"Satin too wide"`, `"Outside the hoop"`).
2. **Detail:** Physical consequence at the machine + how to resolve (`"10.5 mm stitches can snag and loop. Split long stitches or switch to a fill."`).
3. **Fix button (when possible):** Concrete, reassuring verb (`"Split at 7 mm"`, `"Move inside"`).

---

## 4. Mechanics and house style

### 4.1 Spelling

Yes uses **British English** consistently across the UI:

- `colour`, `centre`, `optimise`, `minimise`, `maximise`, `stabiliser`, `licence` (noun) / `licensed`, `grey`, `travelling`, `inwards`, `outwards`, `bevelled`, `mitre`, `metres`.
- **Exception — industry standard:** `digitize`, `auto-digitize`, `digitizer`, `pre-digitized` (universal across machine embroidery and Yes's docs/website).

### 4.2 Numbers, units, and symbols

- **Percent:** No space before `%` (`100%`, `0%`, `50%`).
- **Units:** Space before units (`0.25 mm`, `1.5 m`, `120 g/m²`), **no space** before degree or multiplier signs (`15°`, `1×`, `2×`).
- **Dimensions:** Multiplication sign `×` with spaces (`100 × 100 mm`), not `x`.
- **Ellipsis:** Single `…` character attached directly to the word (`Open…`, `Export…`, `VP3…`), never `...` and never a leading space (`JEF …`).
- **Menu & panel breadcrumbs:** Always use `▸` with spaces (`Design ▸ Stitch-out ▸ Min. stitch`, `Edit ▸ Preferences ▸ Downloads`). Never mix `→` for menu navigation (`→` is reserved for directional transitions like `dense → open` or `3 → 1`).
- **Dashes & separators:**
  - `—` (spaced em dash) for explanations: `"Underlay — foundation stitches sewn first"`
  - `·` (spaced middle dot) for compact metadata: `"1,240 stitches · 85 × 42 mm · 2:10"`
  - `–` (en dash) for numeric ranges: `0–180°`, `10–110 mm`
- **Quotation marks:** Curly quotes `“…”` for user-entered search terms or filenames in prose, and straight apostrophes `'` in code strings unless matching existing typographic quotes.

### 4.3 Capitalisation and punctuation

- **Sentence case everywhere** (`Row spacing`, `Stitch direction`, `Auto-route satins`, `Generating stitches…`).
- **No trailing period** on labels, menu items, single-clause tooltips, status hints, or short toasts.
- **Use trailing periods** on multi-sentence helper paragraphs, empty states, and issue descriptions.

### 4.4 Keyboard shortcuts

- Always adapt modifier keys to the user's platform: `⌘` and `⌥` on macOS; `Ctrl` and `Alt` on Windows and Linux.
- Join keys with `+` and no spaces (`Ctrl+K`, `Ctrl+F`, `Shift+0`, `Alt+Drag`; on macOS `⌘K` or `⌘+K` consistently via the shared `mod` helper).
- Keep shortcut tips synced with live user preferences (e.g., nudge distances from `prefs.nudge` / `prefs.nodeNudge`), never hardcoded.

### 4.5 Naming consistency

Use one canonical name for each concept everywhere in menus, panels, tooltips, and the command palette:

- **Auto-digitize** (tool rail or phone Tools drawer, welcome card, menu `Auto-digitize picture…`)
- **Vector view / Stitch view / Realistic view**
- **Command palette** (`Ctrl+K`)
- **Direction guides** (for satin angle bars; mention _"rungs"_ only when explaining two-rail conversion)
- **Split longer** (for splitting long satin/fill/manual stitches)
- **Blanket (E-stitch)** (for appliqué blanket/E-stitch)
- **Closed shapes** (for pen/freehand closed loops)

---

## 5. Contributor checklist

Before merging any new control, dialog, or message, verify:

- [ ] Every interactive control (and every non-obvious read-only badge or input) has a clear `title` explaining **what it does and why**.
- [ ] Every disabled state explains **why it's disabled** and how to enable it.
- [ ] No `(Ink/Stitch …)` implementation tags, raw JSON keys, ML model codenames, or raw HTTP/engine error strings leak into user-facing copy.
- [ ] Unfamiliar embroidery or technical terms are explained in plain English on hover or inline.
- [ ] Spelling follows Yes house style (UK English + `digitize`), `%` has no leading space, menu paths use `▸`, and modifiers adapt to macOS.
- [ ] Singular/plural counts and empty/loading/error states are handled cleanly.
- [ ] `node scripts/check-wording.mjs` passes with 0 hits.
