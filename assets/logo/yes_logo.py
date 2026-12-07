"""yes logo: an "E" sewn in running stitches, built as Grease Pencil in Blender.

Run inside Blender (Text Editor > Run Script, the Blender MCP, or
`blender --background --python assets/logo/yeslogo.py`).
It builds a "yes Logo" scene, renders the PNGs and writes the SVGs
next to this file. The other scenes in the file are not touched.

The mark is an "E" on a deep-teal tile: the stem down the left and the three
arms off it, each run a row of running stitches rather than a solid stroke,
and a needle standing on the bottom arm's end, set away from the letter.
The glyph follows the icon set's rules (Lucide's grid, see
ui/src/icons/stitch.ts): 24 x 24 canvas, 3 px stitches with round caps, on
the pixel grid.
"""

import math
import os

import bpy

HERE = os.path.dirname(os.path.abspath(bpy.context.space_data.text.filepath)) if (
    getattr(bpy.context, "space_data", None) and getattr(bpy.context.space_data, "text", None)
    and bpy.context.space_data.text.filepath) else os.path.dirname(os.path.abspath(__file__))

# the app's colour (ui/src/lib/prefs.ts, APP_COLOR)
TILE = "#0f766e"
INK = "#ffffff"

# --------------------------------------------------------------------------------------
# Geometry, in icon pixels (x right, y down, 24 x 24 canvas)

# The "E" traced in stitches: the stem down the left, the three arms off it.
TOP_Y = 4.0
BOT_Y = 18.5
STEM_X = 5.0
ARM_END = 14.0
MID_END = 13.0
BOTTOM_END = 15.5
RIGHT_X = 16.0

# the stem, from the top arm down to the bottom arm
STEM_LINE = [(STEM_X, TOP_Y), (STEM_X, BOT_Y)]


# The "E" as runs of stitches, each run a straight line from one point to another.
TOP_ARM = ((STEM_X, TOP_Y), (ARM_END, TOP_Y))
MID_Y = BOT_Y - (BOT_Y - TOP_Y) / 2
MID_ARM = ((STEM_X, MID_Y), (MID_END, MID_Y))
BOTTOM_ARM = ((STEM_X, BOT_Y), (BOTTOM_END, BOT_Y))
# The needle, standing on the bottom arm's end, tipped away from the letter.
NEEDLE_BASE = (RIGHT_X + 1.0, BOT_Y + 1.0)  # where its point meets the cloth
NEEDLE_TIP = (RIGHT_X + 7.5, BOT_Y - 6.0)  # the blade's far end
NEEDLE_WIDE = 1.3  # half the blade's width

# The stitch sewn in at the end, across the free lower-right corner
DIAGONAL = ((RIGHT_X, BOT_Y - 3.0), (RIGHT_X + 4.0, BOT_Y + 1.0))

STITCH_LEN = 1.8
GAP = 1.1


def stitches(run, length=STITCH_LEN, gap=GAP):
    """Split a straight run into stitches with gaps between them, ends on the stitched line."""
    (x0, y0), (x1, y1) = run
    total = math.hypot(x1 - x0, y1 - y0)
    step = length + gap
    count = max(1, int(math.floor((total + gap) / step)))
    seg = (total - gap * (count - 1)) / count
    out = []
    for i in range(count):
        a = (i * (seg + gap)) / total
        b = (i * (seg + gap) + seg) / total
        out.append([(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a), (x0 + (x1 - x0) * b, y0 + (y1 - y0) * b)])
    return out


def dashed(p0, p1, length=1.6, gap=1.9):
    (x0, y0), (x1, y1) = p0, p1
    total = math.hypot(x1 - x0, y1 - y0)
    steps = max(1, int(round(total / (length + gap))))
    seg = (total - gap * (steps - 1)) / steps
    out = []
    for i in range(steps):
        a = (i * (seg + gap)) / total
        b = (i * (seg + gap) + seg) / total
        out.append([(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a), (x0 + (x1 - x0) * b, y0 + (y1 - y0) * b)])
    return out


def glyph():
    return {
        "E": stitches(STEM_LINE) + stitches(TOP_ARM) + stitches(MID_ARM) + stitches(BOTTOM_ARM),
    }


def needle():
    """The needle as a closed outline from NEEDLE_BASE to NEEDLE_TIP, with its eye."""
    (bx, by), (tx, ty) = NEEDLE_BASE, NEEDLE_TIP
    length = math.hypot(tx - bx, ty - by)
    ux, uy = (tx - bx) / length, (ty - by) / length
    px, py = -uy, ux
    w = NEEDLE_WIDE
    shoulder = 2.4
    sx, sy = tx - ux * shoulder, ty - uy * shoulder
    outline = [
        (bx + px * w * 0.6 - ux * 1.0, by + py * w * 0.6 - uy * 1.0),
        (bx + px * w, by + py * w),
        (sx + px * w, sy + py * w),
        (tx, ty),
        (sx - px * w, sy - py * w),
        (bx - px * w, by - py * w),
        (bx - px * w * 0.6 - ux * 1.0, by - py * w * 0.6 - uy * 1.0),
    ]
    eye = [
        (bx + ux * 2.0 + px * 0.45, by + uy * 2.0 + py * 0.45),
        (bx + ux * 3.8 + px * 0.45, by + uy * 3.8 + py * 0.45),
        (bx + ux * 3.8 - px * 0.45, by + uy * 3.8 - py * 0.45),
        (bx + ux * 2.0 - px * 0.45, by + uy * 2.0 - py * 0.45),
    ]
    return outline, eye


# --------------------------------------------------------------------------------------
# SVG output (same centrelines as the Grease Pencil strokes)

def n(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


def svg_glyph_paths():
    g = glyph()

    def d(lines):
        return f'<path d="{"".join(f"M{n(a[0])} {n(a[1])}L{n(b[0])} {n(b[1])}" for a, b in lines)}"/>'

    outline, eye = needle()

    def poly(points, fill):
        return f'<path d="{"M" + "L".join(f"{n(x)} {n(y)}" for x, y in points)}Z" fill="{fill}" stroke="none"/>'

    return f'<g stroke-width="3">{d(g["E"])}</g>{poly(outline, "currentColor")}{poly(eye, "{tile}")}'


def write_svgs():
    attrs = 'fill="none" stroke-linecap="round"'
    # Lucide-style glyph: currentColor, drop-in next to the other icons
    with open(os.path.join(HERE, "yes.svg"), "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" '
                f'stroke="currentColor" {attrs}>{svg_glyph_paths().replace("{tile}", "none")}</svg>\n')
    # App icon: the glyph on the tile, glyph canvas = 3/4 of the tile
    with open(os.path.join(HERE, "yes-icon.svg"), "w") as f:
        f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
                f'<rect width="64" height="64" rx="14" fill="{TILE}"/>'
                f'<g transform="translate(8 8) scale(2)" color="{INK}" stroke="{INK}" {attrs}>{svg_glyph_paths().replace("{tile}", TILE)}</g></svg>\n')
    # The favicon: the same mark, larger on the tile so it reads at 16 px
    with open(os.path.join(HERE, "yes-icon-32.svg"), "w") as f:
        f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
                f'<rect width="64" height="64" rx="14" fill="{TILE}"/>'
                f'<g transform="translate(5 5) scale(2.25)" color="{INK}" stroke="{INK}" {attrs}>{svg_glyph_paths().replace("{tile}", TILE)}</g></svg>\n')


# --------------------------------------------------------------------------------------
# Blender scene

def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h):
    h = h.lstrip("#")
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


def gp_material(name, stroke=None, fill=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    if not m.is_grease_pencil:
        bpy.data.materials.create_gpencil_data(m)
    gs = m.grease_pencil
    gs.show_stroke = stroke is not None
    gs.show_fill = fill is not None
    if stroke:
        gs.color = hex_rgba(stroke)
    if fill:
        gs.fill_color = hex_rgba(fill)
    return m


def to_world(p):
    # icon px -> front view: X right, Z up, canvas centred on the origin, 1 px = 1 unit
    return (p[0] - 12.0, 0.0, 12.0 - p[1])


def add_strokes(drawing, paths, radius, cyclic=False, fill=False):
    first = len(drawing.strokes)
    drawing.add_strokes([len(p) for p in paths])
    for i, p in enumerate(paths):
        s = drawing.strokes[first + i]
        s.cyclic = cyclic
        if fill:
            s.fill_id = 1  # strokes are only filled when they belong to a fill group
        s.start_cap = 0  # round
        s.end_cap = 0
        for pt, xy in zip(s.points, p):
            pt.position = to_world(xy)
            pt.radius = radius
            pt.opacity = 1.0


def new_gp_object(collection, name):
    old = bpy.data.objects.get(name)
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    data = bpy.data.grease_pencils.get(name)
    if data:
        bpy.data.grease_pencils.remove(data)
    data = bpy.data.grease_pencils.new(name)
    ob = bpy.data.objects.new(name, data)
    collection.objects.link(ob)
    return ob


def rounded_square(size, r, seg=16):
    h = size / 2
    pts = []
    for qx, qy, a0 in ((h - r, h - r, 0), (-h + r, h - r, 90), (-h + r, -h + r, 180), (h - r, -h + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((12 + qx + r * math.cos(a), 12 + qy + r * math.sin(a)))
    return pts


def build_scene(g):
    scene = bpy.data.scenes.get("yes Logo") or bpy.data.scenes.new("yes Logo")
    coll = scene.collection

    glyph_ob = new_gp_object(coll, "yes Glyph")
    glyph_ob.data.materials.append(gp_material("Logo Ink", stroke=INK))
    # the stitches carry their own width; the needle is a filled outline
    layer = glyph_ob.data.layers.new("E")
    layer.use_lights = False  # flat colour, the scene has no lights
    add_strokes(layer.frames.new(1).drawing, g["E"], radius=1.0)
    outline, eye = needle()
    needle_layer = glyph_ob.data.layers.new("Needle")
    needle_layer.use_lights = False
    add_strokes(needle_layer.frames.new(1).drawing, [outline], radius=0.0, cyclic=True, fill=True)
    # the eye shows the tile through the blade
    eye_ob = new_gp_object(coll, "yes Needle Eye")
    eye_ob.data.materials.append(gp_material("Logo Tile", fill=TILE))
    eye_layer = eye_ob.data.layers.new("Eye")
    eye_layer.use_lights = False
    add_strokes(eye_layer.frames.new(1).drawing, [eye], radius=0.0, cyclic=True, fill=True)
    eye_ob.location.y = 0.5  # in front of the glyph, behind nothing

    # Tile: the glyph's 24 px canvas is 3/4 of it, corner radius 14/64 as before
    tile_ob = new_gp_object(coll, "yes Tile")
    tile_ob.data.materials.append(gp_material("Logo Tile", fill=TILE))
    layer = tile_ob.data.layers.new("Tile")
    layer.use_lights = False
    add_strokes(layer.frames.new(1).drawing, [rounded_square(32, 7)], radius=0.0, cyclic=True, fill=True)
    tile_ob.location.y = 1.0  # behind the glyph
    tile_ob.rotation_euler = (0.0, 0.0, 0.0)

    cam_ob = bpy.data.objects.get("Logo Camera")
    if cam_ob is None:
        cam_ob = bpy.data.objects.new("Logo Camera", bpy.data.cameras.new("Logo Camera"))
        coll.objects.link(cam_ob)
    cam_ob.data.type = "ORTHO"
    cam_ob.data.ortho_scale = 32.0
    cam_ob.location = (0.0, -50.0, 0.0)
    cam_ob.rotation_euler = (math.radians(90), 0.0, 0.0)
    scene.camera = cam_ob

    r = scene.render
    r.engine = "BLENDER_EEVEE"
    r.resolution_x = r.resolution_y = 1024
    r.resolution_percentage = 100
    r.film_transparent = True
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    return scene, glyph_ob, tile_ob


def render(scene, path):
    scene.render.filepath = path
    with bpy.context.temp_override(scene=scene):
        bpy.ops.render.render(write_still=True, scene=scene.name)


def main(do_render=True):
    g = glyph()
    write_svgs()
    scene, _glyph_ob, _tile_ob = build_scene(g)
    if bpy.context.window:
        bpy.context.window.scene = scene
    if do_render:
        render(scene, os.path.join(HERE, "yes-1024.png"))
    return scene


if __name__ == "__main__":
    main()
