"""Yes logo: a white thread spiral with a needle on a navy tile.

Run it with `python assets/logo/yes_logo.py`. It writes the SVGs next to this
file: `yes-icon.svg` (the app icon) and `yes-glyph.svg` (the same mark without
the tile, for the icon set). The PNGs are rendered from the SVGs.

The mark is one thread: it starts at the lower left, runs up and over the top,
then curls into a loop that spirals inward. A needle, pink at its head and
violet at its point, comes in from the upper right and rests in the middle of
the loop. The word "Yes" sits under the mark in peach. The tile is a warm
dark gradient that matches the peach theme, so the white thread and the
peach-to-coral needle read at small sizes.

The glyph follows the icon set's rules (Lucide's grid, see
ui/src/icons/stitch.ts): 24 x 24 canvas, 2 px centred strokes, round caps and
joins. The wordmark outlines come from Sunflower Bold (SIL OFL 1.1), which is
bundled in ui/public/fonts/google/sunflower.
"""

import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))

# the tile and the ink
TILE_TOP = "#2b211b"
TILE_BOT = "#0b0503"
INK = "#fffaf5"
PEACH = "#fea572"
NEEDLE_HEAD = "#fea572"
NEEDLE_MID = "#f1735c"
NEEDLE_TIP = "#c9593d"

# --------------------------------------------------------------------------------------
# Geometry, in icon pixels (x right, y down, 64 x 64 canvas)

# The thread: up from the lower left, over the top, down the right side, then
# around the loop and inward to the middle.
SPIRAL = (
    "M22.2 28.3"
    "L22.2 23.4"
    "C22.2 18.7 26.1 15.7 30.4 15.7"
    "C33.3 15.7 35.5 16.8 36.9 18.5"
    "C38.2 20.0 38.5 22.3 37.7 24.0"
    "C36.8 25.9 34.8 26.8 32.6 26.4"
    "C30.6 26.0 29.4 24.3 29.5 22.4"
    "C29.6 20.7 31.0 19.3 32.8 19.3"
    "C33.3 19.3 33.7 19.6 33.9 20.0"
)
SPIRAL_WIDTH = 1.8

# The needle: a rounded head at the upper right and a tapered blade that ends
# in the middle of the loop.
HEAD = (40.2, 13.3)
TIP = (32.6, 22.4)
HEAD_R = 1.25
BLADE_W = 0.9

# The wordmark: "Yes" in Sunflower Bold, 9.07 wide and 2.7 high, under the mark.
WORD = (
    'M34.80 0L34.80-27.50L55.60-68L40.30-68L27.80-40.90L15.30-68L0-68L21-27.50L21 0L34.80 0ZM103.30-28.60L102.30-19.30L72.90-19.30Q73-14.70 75.30-12.65Q77.60-10.60 82.10-10.60L82.10-10.60Q91.40-10.60 98.70-11.20L98.70-11.20L101.50-11.50L101.70-1.60Q90.40 1.20 80.90 1.20L80.90 1.20Q69.60 1.20 64.50-4.80Q59.40-10.80 59.40-24.30L59.40-24.30Q59.40-51.20 81.50-51.20L81.50-51.20Q103.30-51.20 103.30-28.60L103.30-28.60ZM72.80-29.50L72.80-29.50L90.10-29.50Q90.10-35.50 88.25-37.85Q86.40-40.20 81.60-40.20L81.60-40.20Q76.80-40.20 74.85-37.75Q72.90-35.30 72.80-29.50ZM145.70-49.20L149-48.60L148.80-37.50Q142.50-38.30 138.25-38.70Q134-39.10 131.50-39.10L131.50-39.10Q126.50-39.10 125.10-38.20L125.10-38.20Q123.60-37.30 123.60-35.40L123.60-35.40Q123.60-33.50 125.60-32.70L125.60-32.70Q126.60-32.30 129.05-31.75Q131.50-31.20 135.60-30.50L135.60-30.50Q139.60-29.80 142.40-28.65Q145.20-27.50 147-25.70Q148.80-23.90 149.60-21.30Q150.40-18.70 150.40-15L150.40-15Q150.40 1.20 130.30 1.20L130.30 1.20Q123.80 1.20 114.30-0.60L114.30-0.60L111.10-1.20L111.50-12.40Q117.80-11.60 122.05-11.20Q126.30-10.80 128.80-10.80L128.80-10.80Q133.70-10.80 135.40-11.80L135.40-11.80Q137.10-12.70 137.10-14.60L137.10-14.60Q137.10-16.50 135.30-17.40L135.30-17.40Q133.50-18.20 125.70-19.60L125.70-19.60Q121.80-20.20 118.90-21.25Q116-22.30 114.10-24.05Q112.20-25.80 111.25-28.45Q110.30-31.10 110.30-35.10L110.30-35.10Q110.30-39.10 111.75-42.10Q113.20-45.10 115.75-47.10Q118.30-49.10 121.85-50.10Q125.40-51.10 129.60-51.10L129.60-51.10Q132.50-51.10 136.55-50.65Q140.60-50.20 145.70-49.20L145.70-49.20Z'
)
WORD_WIDTH = 9.07
WORD_HEIGHT = 2.7
WORD_CENTER_X = 29.7
WORD_TOP = 29.8

# The mark is centred in the tile at 1.3 x its reference size.
SCALE = 1.3
MARK_CX = 31.2
MARK_CY = 22.05


def n(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


def needle_path():
    """The blade as a closed outline from the head's shoulder to the point."""
    hx, hy = HEAD
    tx, ty = TIP
    dx, dy = tx - hx, ty - hy
    length = math.hypot(dx, dy)
    ux, uy = dx / length, dy / length
    px, py = -uy, ux
    sx, sy = hx + ux * 0.8, hy + uy * 0.8
    bx, by = tx - ux * 0.45, ty - uy * 0.45
    return (
        f"M{n(sx + px * BLADE_W)} {n(sy + py * BLADE_W)}"
        f"L{n(bx + px * 0.16)} {n(by + py * 0.16)}"
        f"Q{n(tx)} {n(ty)} {n(bx - px * 0.16)} {n(by - py * 0.16)}"
        f"L{n(sx - px * BLADE_W)} {n(sy - py * BLADE_W)}Z"
    )


def word_transform():
    sx = WORD_WIDTH / 150.4
    sy = WORD_HEIGHT / 69.2
    tx = WORD_CENTER_X - WORD_WIDTH / 2
    return f"translate({n(tx)} {n(WORD_TOP)}) scale({sx:.5f} {sy:.5f}) translate(0 68)"


def icon_svg():
    tx = 32 - MARK_CX * SCALE
    ty = 32 - MARK_CY * SCALE
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
        "<defs>"
        '<linearGradient id="tile" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">'
        f'<stop offset="0" stop-color="{TILE_TOP}"/><stop offset="1" stop-color="{TILE_BOT}"/>'
        "</linearGradient>"
        f'<linearGradient id="needle" x1="{HEAD[0]}" y1="{HEAD[1]}" x2="{TIP[0]}" y2="{TIP[1]}" gradientUnits="userSpaceOnUse">'
        f'<stop offset="0" stop-color="{NEEDLE_HEAD}"/><stop offset="0.45" stop-color="{NEEDLE_MID}"/><stop offset="1" stop-color="{NEEDLE_TIP}"/>'
        "</linearGradient>"
        "</defs>"
        '<rect width="64" height="64" rx="14" fill="url(#tile)"/>'
        f'<g transform="translate({n(tx)} {n(ty)}) scale({SCALE})">'
        f'<path d="{needle_path()}" fill="url(#needle)"/>'
        f'<circle cx="{HEAD[0]}" cy="{HEAD[1]}" r="{HEAD_R}" fill="{NEEDLE_HEAD}"/>'
        f'<path d="{SPIRAL}" fill="none" stroke="{INK}" stroke-width="{SPIRAL_WIDTH}" stroke-linecap="round" stroke-linejoin="round"/>'
        f'<g transform="{word_transform()}"><path d="{WORD}" fill="{PEACH}"/></g>'
        "</g></svg>\n"
    )


def glyph_svg():
    # the mark alone on the 24 px icon grid, centred with 2 px of padding
    s = 0.9
    tx = 12 - MARK_CX * s
    ty = 12 - 19.95 * s
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" '
        'stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round">'
        f'<g transform="translate({n(tx)} {n(ty)}) scale({s})">'
        f'<path d="{needle_path()}" fill="currentColor" stroke="none"/>'
        f'<circle cx="{HEAD[0]}" cy="{HEAD[1]}" r="{HEAD_R}" fill="currentColor" stroke="none"/>'
        f'<path d="{SPIRAL}" stroke-width="2.2"/>'
        "</g></svg>\n"
    )


def write_svgs():
    with open(os.path.join(HERE, "yes-icon.svg"), "w", encoding="utf-8", newline="\n") as f:
        f.write(icon_svg())
    with open(os.path.join(HERE, "yes-glyph.svg"), "w", encoding="utf-8", newline="\n") as f:
        f.write(glyph_svg())


if __name__ == "__main__":
    write_svgs()
    print("Wrote yes-icon.svg and yes-glyph.svg")
