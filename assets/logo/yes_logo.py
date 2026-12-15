"""Yes logo: a white thread spiral with a needle on a navy tile.

Run it with `python assets/logo/yes_logo.py`. It writes the SVGs next to this
file: `yes-icon.svg` (the app icon) and `yes-glyph.svg` (the same mark without
the tile, for the icon set). The PNGs are rendered from the SVGs.

The mark is one thread: it starts at the lower left, runs up and over the top,
then curls into a loop that spirals inward. A needle, pink at its head and
violet at its point, comes in from the upper right and rests in the middle of
the loop. The word "filum" sits under the mark in teal. The tile is a navy
gradient, so the white thread and the needle read at small sizes.

The glyph follows the icon set's rules (Lucide's grid, see
ui/src/icons/stitch.ts): 24 x 24 canvas, 2 px centred strokes, round caps and
joins. The wordmark outlines come from Sunflower Bold (SIL OFL 1.1), which is
bundled in ui/public/fonts/google/sunflower.
"""

import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))

# the tile and the ink
TILE_TOP = "#1f294c"
TILE_BOT = "#111730"
INK = "#f4f8ff"
TEAL = "#2cc7db"
NEEDLE_HEAD = "#e46fbe"
NEEDLE_MID = "#a566d8"
NEEDLE_TIP = "#5b49c8"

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

# The wordmark: "filum" in Sunflower Bold, 13.2 wide and 2.7 high, under the mark.
WORD = (
    'M34.10-50L34.10-38.60L22-38.60L22 0L8.60 0L8.60-38.60L3.20-38.60L3.20-50L8.60-50L8.60-52.20Q8.60-57.60 9.35-61.25Q10.10-64.90 11.80-67.10Q13.50-69.30 16.30-70.25Q19.10-71.20 23.20-71.20L23.20-71.20Q27.10-71.20 32.50-70.20L32.50-70.20L34.60-69.90L34.40-59Q32.20-59.10 30.35-59.15Q28.50-59.20 27-59.20L27-59.20Q24-59.20 23-57.60Q22-56 22-52.10L22-52.10L22-50L34.10-50ZM41.90 0L55.30 0L55.30-50L41.90-50L41.90 0ZM41.90-56.40L55.30-56.40L55.30-70L41.90-70L41.90-56.40ZM68.30 0L81.70 0L81.70-70L68.30-70L68.30 0ZM122.90-12.20L124.20-12.60L124.20-50L137.60-50L137.60 0L124.30 0L124.30-2.80Q117.20 1.20 111.80 1.20L111.80 1.20Q106.60 1.20 103.20-0.20Q99.80-1.60 97.80-4.60Q95.80-7.60 95-12.35Q94.20-17.10 94.20-23.80L94.20-23.80L94.20-50L107.60-50L107.60-23.60Q107.60-19.90 107.85-17.45Q108.10-15 108.85-13.50Q109.60-12 110.95-11.40Q112.30-10.80 114.60-10.80L114.60-10.80Q118.90-10.80 122.90-12.20L122.90-12.20ZM164.60-37.80L163.40-37.40L163.40 0L150 0L150-50L163.30-50L163.30-47.20Q170.10-51.20 175.10-51.20L175.10-51.20Q183.20-51.20 187.60-46.50L187.60-46.50Q196.80-51.20 204.40-51.20L204.40-51.20Q209.40-51.20 212.75-49.80Q216.10-48.40 218.15-45.45Q220.20-42.50 221.10-37.95Q222-33.40 222-27.10L222-27.10L222 0L208.60 0L208.60-26.70Q208.60-33.10 207.20-36.15Q205.80-39.20 201.60-39.20L201.60-39.20Q198.60-39.20 193.80-37.80L193.80-37.80L192.30-37.30Q192.50-33.50 192.60-30.70Q192.70-27.90 192.70-25.90L192.70-25.90L192.70 0L179.30 0L179.30-25.70Q179.30-29.40 179.05-32Q178.80-34.60 178.05-36.20Q177.30-37.80 175.90-38.50Q174.50-39.20 172.30-39.20L172.30-39.20Q168.50-39.20 164.60-37.80L164.60-37.80Z'
)
WORD_WIDTH = 13.2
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
    sx = WORD_WIDTH / 218.8
    sy = WORD_HEIGHT / 72.4
    tx = WORD_CENTER_X - WORD_WIDTH / 2
    return f"translate({n(tx)} {n(WORD_TOP)}) scale({sx:.5f} {sy:.5f}) translate(-3.2 71.2)"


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
        f'<g transform="{word_transform()}"><path d="{WORD}" fill="{TEAL}"/></g>'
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
