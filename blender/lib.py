"""Shared modelling helpers for Autofocus.

Conventions
  * One Blender unit is roughly one camera width.
  * The front of a camera faces -Y, which glTF exports as +Z.
  * Camera parts are modelled with z = 0 at the bottom of the body; the finished
    body is then lifted onto its legs.
"""
import math
import random
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LEG_H = 0.24


# --------------------------------------------------------------- scene

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    _fonts.clear()


# --------------------------------------------------------------- materials

_mats = {}

# name: (hex, metallic, roughness, extras)
PALETTE = {
    'black': ('#1d1e21', 0.0, 0.48, {}),
    'black_soft': ('#2a2b2f', 0.0, 0.62, {}),
    'rubber': ('#161719', 0.0, 0.82, {}),
    'graphite': ('#4a4d52', 0.55, 0.42, {}),
    'grey': ('#7d8288', 0.1, 0.5, {}),
    'chrome': ('#d9dbdd', 0.92, 0.24, {}),
    'satin': ('#c3c6c9', 0.8, 0.38, {}),
    'gold': ('#d3a448', 0.9, 0.3, {}),
    'white': ('#f1f1ee', 0.0, 0.42, {}),
    'offwhite': ('#e4e1d8', 0.0, 0.45, {}),
    'ink': ('#ffffff', 0.0, 0.5, {}),
    'red': ('#d3202a', 0.0, 0.36, {}),
    'orange': ('#f0701c', 0.0, 0.4, {}),
    'yellow': ('#f7c51e', 0.0, 0.4, {}),
    'blue': ('#1f62c4', 0.0, 0.4, {}),
    'green': ('#2f8f4e', 0.0, 0.4, {}),
    'mint': ('#a5dccb', 0.0, 0.38, {}),
    'pink': ('#f3b6c3', 0.0, 0.38, {}),
    'wood': ('#8a4f27', 0.0, 0.42, {}),
    'wood_light': ('#c79a63', 0.0, 0.6, {}),
    'champagne': ('#c9b48f', 0.35, 0.34, {}),
    'print_white': ('#fbfbf8', 0.0, 0.6, {}),
    'print_photo': ('#4f8fb8', 0.0, 0.3, {}),
    'print_sun': ('#f6b13c', 0.0, 0.3, {}),
    'leather': ('#222327', 0.0, 0.66, {'leather': True}),
    'leather_brown': ('#7a4526', 0.0, 0.6, {'leather': True}),
    'leather_tan': ('#b87a45', 0.0, 0.6, {'leather': True}),
    'leather_green': ('#1f5a45', 0.0, 0.6, {'leather': True}),
    'glass_rim': ('#0a0b10', 0.4, 0.06, {}),
    'glass_core': ('#05060b', 0.5, 0.03, {}),
    'glass_purple': ('#6a3fd0', 0.75, 0.08, {}),
    'glass_green': ('#1fa07a', 0.75, 0.08, {}),
    'glass_blue': ('#2b63e0', 0.75, 0.08, {}),
    'glass_amber': ('#e08a26', 0.75, 0.08, {}),
    'glass_red': ('#c92f4b', 0.75, 0.08, {}),
    'window': ('#27405a', 0.6, 0.08, {}),
    'flash': ('#eef3f6', 0.1, 0.18, {'emit': ('#ffffff', 0.25)}),
    'glint': ('#ffffff', 0.0, 0.3, {'emit': ('#ffffff', 1.6)}),
    'led_red': ('#ff2a2a', 0.0, 0.3, {'emit': ('#ff2020', 2.4)}),
    'led_blue': ('#48b7ff', 0.0, 0.3, {'emit': ('#38a8ff', 1.6)}),
    'screen': ('#2f86c9', 0.0, 0.15, {'emit': ('#2f9be0', 0.7)}),
    'screen_sun': ('#ffd469', 0.0, 0.2, {'emit': ('#ffc94d', 0.9)}),
    'lcd': ('#9fae96', 0.0, 0.22, {}),
    'paper': ('#f2b33d', 0.0, 0.92, {}),
    'foam': ('#33363b', 0.0, 0.95, {}),
    'foam_dark': ('#212327', 0.0, 0.95, {}),
    'cloth': ('#6fa7d8', 0.0, 0.85, {}),
    'softbox': ('#ffffff', 0.0, 0.6, {'emit': ('#fff4e2', 1.3)}),
    'tape': ('#e9e6dc', 0.0, 0.8, {}),
    'drone_light': ('#c9cdd1', 0.0, 0.46, {}),
    'drone_dark': ('#42464c', 0.15, 0.48, {}),
    'silver_blue': ('#8fa9c4', 0.35, 0.36, {}),
    'gloss': ('#0c0d11', 0.2, 0.1, {}),
    'film': ('#4a2f22', 0.1, 0.24, {}),
    'bellows': ('#8e1a22', 0.0, 0.7, {}),
}


def srgb(hex_):
    h = hex_.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def _leather_image():
    """Tileable pebbled-leather normal map, generated once per file."""
    name = 'leather_normal'
    if name in bpy.data.images:
        return bpy.data.images[name]
    n = 256
    rng = np.random.default_rng(7)
    pts = rng.random((420, 2)) * n
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    f1 = np.full((n, n), 1e9, np.float32)
    f2 = np.full((n, n), 1e9, np.float32)
    for px, py in pts:
        dx = np.abs(xx - px)
        dy = np.abs(yy - py)
        dx = np.minimum(dx, n - dx)
        dy = np.minimum(dy, n - dy)
        d = np.sqrt(dx * dx + dy * dy)
        closer = d < f1
        f2 = np.where(closer, f1, np.minimum(f2, d))
        f1 = np.where(closer, d, f1)
    height = np.clip((f2 - f1) / 7.0, 0, 1) ** 0.6
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 1.5
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 1.5
    nz = np.ones_like(gx)
    ln = np.sqrt(gx * gx + gy * gy + nz)
    rgba = np.stack([(-gx / ln) * .5 + .5, (-gy / ln) * .5 + .5, (nz / ln) * .5 + .5, nz], -1)
    img = bpy.data.images.new(name, n, n, alpha=False, is_data=True)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.update()
    img.pack()
    return img


def mat(name):
    if name in _mats:
        return _mats[name]
    hex_, metal, rough, extra = PALETTE[name]
    m = bpy.data.materials.new(name)
    if m.node_tree is None:
        m.use_nodes = True
    nt = m.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(bsdf.outputs[0], out.inputs[0])
    bsdf.inputs['Base Color'].default_value = srgb(hex_)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    if 'emit' in extra:
        col, strength = extra['emit']
        bsdf.inputs['Emission Color'].default_value = srgb(col)
        bsdf.inputs['Emission Strength'].default_value = strength
    if extra.get('leather'):
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = _leather_image()
        nrm = nt.nodes.new('ShaderNodeNormalMap')
        nrm.inputs['Strength'].default_value = 0.65
        nt.links.new(tex.outputs['Color'], nrm.inputs['Color'])
        nt.links.new(nrm.outputs['Normal'], bsdf.inputs['Normal'])
    _mats[name] = m
    return m


# --------------------------------------------------------------- fonts

_fonts = {}


def font(name):
    if name not in _fonts:
        _fonts[name] = bpy.data.fonts.load(os.path.join(HERE, 'fonts', name + '.woff2'))
    return _fonts[name]


# --------------------------------------------------------------- mesh kit

AXES = {
    'Z': Matrix.Identity(4),
    # local +Z maps onto the named direction
    '-Y': Matrix.Rotation(math.radians(90), 4, 'X'),
    '+Y': Matrix.Rotation(math.radians(-90), 4, 'X'),
    'X': Matrix.Rotation(math.radians(90), 4, 'Y'),
    '-X': Matrix.Rotation(math.radians(-90), 4, 'Y'),
}


def euler(rot):
    rx, ry, rz = (math.radians(a) for a in rot)
    return (Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X'))


class Kit:
    """Collects mesh parts, then joins them into a single object."""

    def __init__(self):
        self.parts = []
        self.xf = Matrix.Identity(4)
        # Parts the game moves by themselves, such as propellers: name -> (Kit, where its origin goes).
        self.extra = {}
        # Everything that is written on it: (part, words, which way it faces, how far the letters stand out).
        self.words = []
        # The segments of the last lens: (radius, middle, length, style).
        self.rings = []

    # -- internals
    def _emit(self, bm, mats, matrix):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('part')
        bm.to_mesh(me)
        bm.free()
        for m in ([mats] if isinstance(mats, str) else mats):
            me.materials.append(mat(m))
        me.transform(self.xf @ matrix)
        ob = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(ob)
        self.parts.append(ob)
        return ob

    @staticmethod
    def _bevel(bm, bevel, seg, angle=35):
        if bevel <= 0:
            return
        bm.edges.ensure_lookup_table()
        bm.normal_update()
        edges = [e for e in bm.edges
                 if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, offset_type='OFFSET', segments=seg,
                        profile=0.5, affect='EDGES', clamp_overlap=True)

    # -- primitives
    def box(self, size, loc, m, bevel=0.03, seg=3, rot=(0, 0, 0)):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
        self._bevel(bm, min(bevel, min(size) * 0.49), seg)
        return self._emit(bm, m, Matrix.Translation(loc) @ euler(rot))

    def cyl(self, r, h, loc, m, axis='Z', bevel=0.012, n=40, r2=None, seg=2, rot=(0, 0, 0)):
        """Cylinder centred on loc; r2 is the radius at the +axis end."""
        r2 = r if r2 is None else r2
        b = min(bevel, h * 0.45, r * 0.45, r2 * 0.45)
        prof = [(0, -h / 2)]
        for i in range(seg + 1):
            a = math.pi / 2 * i / seg
            prof.append((r - b + b * math.sin(a), -h / 2 + b - b * math.cos(a)))
        for i in range(seg + 1):
            a = math.pi / 2 * i / seg
            prof.append((r2 - b + b * math.cos(a), h / 2 - b + b * math.sin(a)))
        prof.append((0, h / 2))
        return self.lathe(prof, loc, m, axis, n, rot)

    def lathe(self, prof, loc, m, axis='-Y', n=48, rot=(0, 0, 0), mat_ids=None):
        """Revolve [(radius, distance along axis)]. mat_ids picks a material per band."""
        bm = bmesh.new()
        rings = []
        for r, z in prof:
            if r < 1e-6:
                rings.append([bm.verts.new((0, 0, z))])
            else:
                rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / n),
                                            r * math.sin(2 * math.pi * i / n), z)) for i in range(n)])
        for k in range(len(rings) - 1):
            a, b = rings[k], rings[k + 1]
            mid = mat_ids[k] if mat_ids else 0
            for i in range(n):
                j = (i + 1) % n
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    f = bm.faces.new((a[0], b[i], b[j]))
                elif len(b) == 1:
                    f = bm.faces.new((a[i], a[j], b[0]))
                else:
                    f = bm.faces.new((a[i], a[j], b[j], b[i]))
                f.material_index = mid
        return self._emit(bm, m, Matrix.Translation(loc) @ euler(rot) @ AXES[axis])

    def knurl(self, r, h, loc, m, axis='Z', teeth=32, depth=0.012, bevel=0.008, r2=None):
        """Cylinder with square-cut grip teeth around its rim."""
        r2 = r if r2 is None else r2
        bm = bmesh.new()
        n = teeth * 4
        rings = []
        for rr, z in ((r - bevel, -h / 2), (r, -h / 2 + bevel), (r2, h / 2 - bevel), (r2 - bevel, h / 2)):
            ring = []
            for i in range(n):
                cut = depth if (i % 4) in (0, 1) else 0
                a = 2 * math.pi * i / n
                ring.append(bm.verts.new(((rr - cut) * math.cos(a), (rr - cut) * math.sin(a), z)))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((a[i], a[j], b[j], b[i]))
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1])
        return self._emit(bm, m, Matrix.Translation(loc) @ AXES[axis])

    def extrude(self, pts, depth, loc, m, plane='XZ', bevel=0.02, seg=3, rot=(0, 0, 0), angle=25):
        """Extrude a 2D outline, centred on loc along the extrusion axis.

        plane 'XZ' = front silhouette, 'XY' = top-down outline, 'YZ' = side profile.
        """
        bm = bmesh.new()
        h = depth / 2

        def place(u, v, w):
            if plane == 'XZ':
                return (u, w, v)
            if plane == 'XY':
                return (u, v, w)
            return (w, u, v)

        lo = [bm.verts.new(place(u, v, -h)) for u, v in pts]
        hi = [bm.verts.new(place(u, v, h)) for u, v in pts]
        bm.faces.new(lo)
        bm.faces.new(hi)
        k = len(pts)
        for i in range(k):
            j = (i + 1) % k
            bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._bevel(bm, bevel, seg, angle)
        return self._emit(bm, m, Matrix.Translation(loc) @ euler(rot))

    def text(self, s, size, loc, m='ink', face='front', f='sans', depth=0.006, align='CENTER', rot=0, spacing=1.0):
        cu = bpy.data.curves.new('txt', 'FONT')
        cu.body = s
        cu.font = font(f)
        cu.size = size
        cu.extrude = depth
        cu.resolution_u = 2
        cu.space_character = spacing
        cu.align_x = align
        cu.align_y = 'CENTER'
        ob = bpy.data.objects.new('txt', cu)
        bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob)
        me.materials.clear()
        me.materials.append(mat(m))
        for p in me.polygons:
            p.material_index = 0
        orient = {
            'front': euler((90, 0, 0)),
            'back': euler((90, 0, 180)),
            'top': Matrix.Identity(4),
            'left': euler((90, 0, -90)),
            'right': euler((90, 0, 90)),
        }[face]
        spin = Matrix.Rotation(math.radians(rot), 4, 'Z')
        me.transform(self.xf @ Matrix.Translation(loc) @ orient @ spin)
        o2 = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(o2)
        self.parts.append(o2)
        self.words.append((o2, s, (self.xf.to_3x3() @ orient.to_3x3() @ Vector((0, 0, 1))).normalized(), depth))
        return o2

    def _bent(self, s, size, m, f, depth, spacing, face, bend, way):
        """Lettering that is not flat: written around the origin, bent, and then put where the kit is."""
        keep, self.xf = self.xf, Matrix.Identity(4)
        ob = self.text(s, size, (0, 0, 0), m, face, f, depth, spacing=spacing)
        self.xf = keep
        me = ob.data
        lo, hi = ([g(v.co[i] for v in me.vertices) for i in range(3)] for g in (min, max))
        bend(me.vertices, lo, hi)
        me.transform(keep)
        self.words[-1] = (ob, s, (keep.to_3x3() @ Vector(way)).normalized(), depth)
        return ob

    def around(self, s, size, r, z, m, f='sans', turn=0, spacing=1.0, depth=0.006):
        """Lettering that follows the front of an upright drum of radius r."""
        t = math.radians(turn)

        def bend(verts, lo, hi):
            for v in verts:
                a, d = v.co.x / r + t, r + .003 - v.co.y
                v.co = (d * math.sin(a), -d * math.cos(a), v.co.z + z)
        return self._bent(s, size, m, f, depth, spacing, 'front', bend, (math.sin(t), -math.cos(t), 0))

    def engrave(self, s, size, ring=-1, m='ink', f='sans', turn=0, spacing=1.0, o=0):
        """Lettering printed on top of a segment of the last lens. It follows the curve and is never longer than the segment."""
        r, (x, y, z), ln, style = self.rings[ring]
        assert style != 'knurl', f'{s}: nobody can read what is written on a grip'
        t = math.radians(turn)

        def bend(verts, lo, hi):
            fit = min(1, (ln - .032) / (hi[1] - lo[1]), 1.7 * r / (hi[0] - lo[0]))
            for v in verts:
                a, d = (v.co.x - (lo[0] + hi[0]) / 2) * fit / r + t, r + o + .003
                v.co = (x + d * math.sin(a), y + (v.co.y - (lo[1] + hi[1]) / 2) * fit, z + d * math.cos(a))
        return self._bent(s, size, m, f, 0, spacing, 'top', bend, (math.sin(t), 0, math.cos(t)))

    def torus(self, R, r, loc, m, axis='Z', n=40, k=10, rot=(0, 0, 0), arc=360):
        bm = bmesh.new()
        steps = n if arc >= 360 else n + 1
        rings = []
        for i in range(steps):
            a = math.radians(arc) * i / n
            c = Vector((math.cos(a), math.sin(a), 0))
            rings.append([bm.verts.new(c * (R + r * math.cos(2 * math.pi * j / k))
                                       + Vector((0, 0, r * math.sin(2 * math.pi * j / k)))) for j in range(k)])
        for i in range(n):
            a, b = rings[i], rings[(i + 1) % steps]
            for j in range(k):
                q = (j + 1) % k
                bm.faces.new((a[j], b[j], b[q], a[q]))
        return self._emit(bm, m, Matrix.Translation(loc) @ euler(rot) @ AXES[axis])

    # -- camera sub-assemblies
    def glass(self, x, y, z, r, coat='glass_purple', bulge=0.32, glint=True, facing='-Y'):
        """Coated front element. y is the plane of the element's rim."""
        h = r * bulge
        steps = 14
        prof, ids = [], []
        for i in range(steps + 1):
            t = 1 - i / steps
            prof.append((r * t, h * (1 - t * t)))
        for i in range(steps):
            t = 1 - (i + .5) / steps
            ids.append(0 if t > .8 else (1 if t > .4 else 2))
        self.lathe(prof, (x, y, z), ['glass_rim', coat, 'glass_core'], facing, 40, mat_ids=ids)
        if not glint:
            return
        sgn = -1 if facing == '-Y' else 1

        def patch(r0, r1, a0, a1, na=8, nr=3):
            bm = bmesh.new()
            grid = []
            for i in range(nr + 1):
                t = r0 + (r1 - r0) * i / nr
                row = []
                for j in range(na + 1):
                    a = math.radians(a0 + (a1 - a0) * j / na)
                    row.append(bm.verts.new((r * t * math.cos(a) * -sgn, sgn * (h * (1 - t * t) + 0.004),
                                             r * t * math.sin(a))))
                grid.append(row)
            for i in range(nr):
                for j in range(na):
                    bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
            ob = self._emit(bm, 'glint', Matrix.Translation((x, y, z)))
            # open patch: make sure it faces outwards
            me = ob.data
            if me.polygons and me.polygons[0].normal.y * sgn < 0:
                me.flip_normals()

        patch(.42, .74, 112, 158)
        patch(.56, .7, -50, -28, 4, 2)

    def lens(self, x, y, z, segs, coat='glass_purple', glass_r=None, recess=0.045, facing='-Y', glint=True):
        """Stack of barrel segments starting at the body face y.

        segs: (radius, length, material, style); style is smooth, knurl or cone:<r2>.
        Returns the y of the front rim.
        """
        sgn = -1 if facing == '-Y' else 1
        d = 0.0
        self.rings = []
        for i, (r, ln, m, style) in enumerate(segs):
            c = (x, y + sgn * (d + ln / 2), z)
            self.rings.append((r, c, ln, style))
            last = i == len(segs) - 1
            if last:
                g = glass_r or r * 0.78
                b = 0.012
                prof = [(r - b, 0), (r, b), (r, ln - b), (r - b, ln), (g + (r - g) * .35, ln),
                        (g + .004, ln - recess), (g * .9, ln - recess - .004)]
                self.lathe(prof, (x, y + sgn * d, z), m, facing, 48)
                self.glass(x, y + sgn * (d + ln - recess), z, g, coat, facing=facing, glint=glint)
            elif style == 'knurl':
                self.knurl(r, ln, c, m, facing, teeth=max(18, int(r * 110)), depth=0.013)
            elif style.startswith('cone:'):
                self.cyl(r, ln, c, m, facing, r2=float(style[5:]))
            else:
                self.cyl(r, ln, c, m, facing)
            d += ln
        return y + sgn * d

    def dial(self, r, h, loc, m='satin', top=None, teeth=26):
        x, y, z = loc
        self.knurl(r, h, (x, y, z + h / 2), m, 'Z', teeth, 0.008)
        self.cyl(r * .78, .012, (x, y, z + h + .004), top or m, 'Z', bevel=.004)

    def button(self, r, loc, m='chrome', collar=None):
        x, y, z = loc
        if collar:
            self.cyl(r * 1.5, .03, (x, y, z + .012), collar)
        self.cyl(r, .05, (x, y, z + .03), m, bevel=.012)

    def hotshoe(self, loc, m='satin'):
        x, y, z = loc
        self.box((.2, .17, .014), (x, y, z + .007), m, .004, 1)
        for s in (-1, 1):
            self.box((.03, .17, .03), (x + s * .085, y, z + .018), m, .006, 1)

    def lugs(self, w, z, y=0, m='chrome'):
        for s in (-1, 1):
            self.torus(.034, .009, (s * (w / 2 + .018), y, z), m, 'X', 16, 6)

    def photo(self, loc, w, h, rot=(0, 0, 0)):
        """A small instant print, picture side facing -Y."""
        keep = self.xf
        self.xf = keep @ Matrix.Translation(loc) @ euler(rot)
        self.box((w, .012, h), (0, 0, 0), 'print_white', .004, 1)
        self.box((w * .82, .006, h * .66), (0, -.006, h * .09), 'print_photo', .002, 1)
        self.box((w * .82, .006, h * .2), (0, -.009, -h * .13), 'green', .002, 1)
        self.cyl(w * .12, .006, (w * .2, -.009, h * .24), 'print_sun', '-Y', .001, 16)
        self.xf = keep

    # -- output
    def join(self, name, weighted=True):
        """Join every part into one shaded, box-UV'd object at the origin."""
        parts = self.parts
        for ob in parts:
            _box_uv(ob.data)
        bpy.ops.object.select_all(action='DESELECT')
        for ob in parts:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        if len(parts) > 1:
            bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.name = ob.data.name = name
        me = ob.data
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(38))
        if weighted:
            mod = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
            mod.keep_sharp = True
            mod.weight = 60
            bpy.ops.object.modifier_apply(modifier='wn')
        self.parts = []
        return ob



def check_words(k, edge=.01):
    """What is written on a kit and does not lie on it: hanging over an edge, sunk into something, or closer to an edge than that."""
    letters = {ob.name for ob, *_ in k.words}
    verts, faces = [], []
    for ob in k.parts:
        if ob.name not in letters:
            n = len(verts)
            verts += [v.co.copy() for v in ob.data.vertices]
            faces += [[n + i for i in p.vertices] for p in ob.data.polygons]
    tree = BVHTree.FromPolygons(verts, faces)
    wrong = []
    for ob, s, way, depth in k.words:
        me = ob.data
        me.update()
        most = {'hangs in the air': 0, 'is sunk in': 0, 'touches an edge': 0}
        n = 0
        for p in me.polygons:
            if p.normal.dot(way) < .5:
                continue
            u = p.normal.orthogonal().normalized()
            v = p.normal.cross(u)
            for i in p.vertices:
                q = me.vertices[i].co
                n += 1

                def gap(at):
                    hit = tree.ray_cast(at + p.normal * 1e-4, -p.normal, 2)[3]
                    return 9 if hit is None else hit - 2 * depth
                up = tree.ray_cast(q + p.normal * 1e-4, p.normal, .03)[3]
                if up is not None:
                    most['is sunk in'] += 1
                elif gap(q) > .006:
                    most['hangs in the air'] += 1
                elif any(gap(q + d * edge) > .011 for d in (u, v, -u, -v)):
                    most['touches an edge'] += 1
        assert n, f'{s}: no letters'
        wrong += [f'"{s}" {what} ({count / n:.0%})' for what, count in most.items() if count]
    return wrong


def drop_hidden(ob, tries=1800, glances=350000):
    """Take out faces that can't be seen from anywhere: ends of barrels inside barrels, backs of letters.

    First look at the model from outside, from all around, near and far: whatever shows is needed. From every other
    face, look out in all directions, from points all over it and from both its sides, because the game draws both.
    A face goes only when no look gets out. Shading and texture coordinates of what stays don't change.
    Returns how many faces went.
    """
    from mathutils.bvhtree import BVHTree
    me = ob.data
    co = [v.co.copy() for v in me.vertices]
    polys = [tuple(p.vertices) for p in me.polygons]
    normals = [p.normal.copy() for p in me.polygons]
    areas = [p.area for p in me.polygons]
    tree = BVHTree.FromPolygons(co, polys)
    me.calc_loop_triangles()
    tris = [[] for _ in polys]
    for t in me.loop_triangles:
        tris[t.polygon_index].append(tuple(t.vertices))

    # Always the same looks, so the same model comes out of every build.
    rnd = random.Random(7)
    lo = Vector([min(c[a] for c in co) for a in range(3)])
    hi = Vector([max(c[a] for c in co) for a in range(3)])
    mid, size = (lo + hi) / 2, (hi - lo).length / 2

    def way(a, b):
        z = 1 - 2 * a
        r = math.sqrt(max(0, 1 - z * z))
        return Vector((r * math.cos(2 * math.pi * b), r * math.sin(2 * math.pi * b), z))
    shown = set()
    for i in range(glances // 250):
        eye = mid + way(rnd.random(), rnd.random()) * size * (1.05, 1.4, 2.2, 5)[i % 4]
        for _ in range(250):
            to = Vector([rnd.uniform(lo[a], hi[a]) for a in range(3)])
            hit = tree.ray_cast(eye, to - eye)
            if hit[0] is not None:
                shown.add(hit[2])

    ways = [way((i + .5) / 4096, i * .6180339887 % 1) for i in range(4096)]

    def spots(i):
        """Close along the edges, where a face peeps out from under another, and all over the middle."""
        n, vs = normals[i], polys[i]
        inset = min(.0015, .12 * math.sqrt(areas[i]))
        for a, b in zip(vs, vs[1:] + vs[:1]):
            e = co[b] - co[a]
            if e.length < 1e-6:
                continue
            into = n.cross(e).normalized() * inset
            m = min(40, 1 + int(e.length / .025))
            for q in range(m):
                yield co[a] + e * ((q + .5) / m) + into
        for a, b, c in tris[i]:
            a, b, c = co[a], co[b], co[c]
            m = min(16, 1 + int(max((b - a).length, (c - a).length, (c - b).length) / .05))
            for q in range(m):
                for r in range(m - q):
                    u, v = (q + 1 / 3) / m, (r + 1 / 3) / m
                    yield a + (b - a) * u + (c - a) * v

    def seen(i):
        n = normals[i]
        pts = list(spots(i))
        # Every spot looks in directions of its own, so together they miss no narrow gap.
        for t in range(max(tries, len(pts) * 40)):
            d = ways[(t * 1597 + 11) % 4096]
            if tree.ray_cast(pts[t % len(pts)] + n * (2e-5 if d.dot(n) > 0 else -2e-5), d)[0] is None:
                return True
        return False
    gone = {i for i in range(len(polys)) if i not in shown and normals[i].length > .5 and not seen(i)}
    if not gone:
        return 0
    keep = np.empty(len(me.loops) * 3, np.float32)
    me.corner_normals.foreach_get('vector', keep)
    mark = me.attributes.new('was_normal', 'FLOAT_VECTOR', 'CORNER')
    mark.data.foreach_set('vector', keep)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in gone], context='FACES')
    bm.to_mesh(me)
    bm.free()
    left = np.empty(len(me.loops) * 3, np.float32)
    me.attributes['was_normal'].data.foreach_get('vector', left)
    me.attributes.remove(me.attributes['was_normal'])
    # As plain vectors: the usual way of setting them rounds, and no two corners would share a normal any more.
    if 'custom_normal' in me.attributes:
        me.attributes.remove(me.attributes['custom_normal'])
    me.attributes.new('custom_normal', 'FLOAT_VECTOR', 'CORNER').data.foreach_set('vector', left)
    me.update()
    now = np.empty(len(me.loops) * 3, np.float32)
    me.corner_normals.foreach_get('vector', now)
    assert abs(now - left).max() < 1e-5, 'the shading changed'
    return len(gone)

def _box_uv(me, scale=3.4):
    uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    vi = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', vi)
    out = np.empty((len(me.loops), 2), np.float32)
    for p in me.polygons:
        n = p.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        s = slice(p.loop_start, p.loop_start + p.loop_total)
        c = co[vi[s]]
        if ay >= ax and ay >= az:
            out[s] = c[:, (0, 2)]
        elif ax >= az:
            out[s] = c[:, (1, 2)]
        else:
            out[s] = c[:, (0, 1)]
    uv.data.foreach_set('uv', (out * scale).ravel())


# --------------------------------------------------------------- legs

def make_leg(name, x, boot, sock):
    """Stubby walking leg with its pivot at the hip."""
    k = Kit()
    k.cyl(.055, LEG_H * .75, (0, 0, -LEG_H * .4), 'graphite', bevel=.01, n=20)
    k.torus(.06, .016, (0, 0, -LEG_H * .28), 'rubber', n=20, k=8)
    k.torus(.06, .016, (0, 0, -LEG_H * .46), 'rubber', n=20, k=8)
    k.extrude([(-.17, 0), (.1, 0), (.1, .09), (.03, .125), (-.09, .11), (-.17, .06)], .17,
              (0, 0, -LEG_H), boot, 'YZ', .035, 3)
    k.box((.185, .29, .035), (0, -.035, -LEG_H + .018), sock, .014, 2)
    ob = k.join(name)
    ob.location = (x, 0, LEG_H + .02)
    return ob


# --------------------------------------------------------------- export + render

def export_glb(path, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
        export_cameras=False, export_lights=False, export_animations=False, export_tangents=False,
        export_image_format='JPEG', export_image_quality=85,
    )


def _area(loc, target, size, energy, color=(1, 1, 1)):
    li = bpy.data.lights.new('area', 'AREA')
    li.shape = 'DISK'
    li.size = size
    li.energy = energy
    li.color = color
    ob = bpy.data.objects.new('area', li)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def setup_studio(res=384):
    sc = bpy.context.scene
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines or not engines else engines[0]
    try:
        sc.eevee.taa_render_samples = 48
        sc.eevee.use_raytracing = True
    except AttributeError:
        pass
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.image_settings.file_format = 'WEBP'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.quality = 88
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = 0.45
    w = bpy.data.worlds.new('w')
    sc.world = w
    if w.node_tree is None:
        w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (.72, .78, .86, 1)
    bg.inputs[1].default_value = .55
    c = (0, 0, .6)
    _area((-2.6, -3.2, 3.4), c, 2.6, 260, (1, .97, .92))
    _area((3.4, -2.0, 1.8), c, 2.2, 110, (.86, .93, 1))
    _area((0.8, 3.2, 3.2), c, 2.0, 260)
    cam = bpy.data.cameras.new('cam')
    cam.lens = 85
    ob = bpy.data.objects.new('cam', cam)
    sc.collection.objects.link(ob)
    sc.camera = ob
    return ob


def frame_and_render(cam, objects, path, yaw=-28, pitch=16, pad=1.12):
    """Point the studio camera at objects so they fill the frame, then render."""
    bpy.context.view_layer.update()
    pts = [ob.matrix_world @ Vector(c) for ob in objects for c in ob.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    mid = (lo + hi) / 2
    y, p = math.radians(yaw), math.radians(pitch)
    d = Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p)))
    rot = (-d).to_track_quat('-Z', 'Y')
    inv = rot.inverted()
    # Tight fit on real vertices rather than bounding boxes.
    ext_x, ext_y, cx, cy = _screen_extent(objects, inv, mid)
    mid = mid + rot @ Vector((cx, cy, 0))
    half = max(ext_x, ext_y) * pad
    dist = half / math.tan(cam.data.angle / 2) + .6
    cam.location = mid + d * dist
    cam.rotation_euler = rot.to_euler()
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def _screen_extent(objects, inv, mid):
    lo = [1e9, 1e9]
    hi = [-1e9, -1e9]
    m3 = inv.to_matrix()
    for ob in objects:
        n = len(ob.data.vertices)
        co = np.empty(n * 3, np.float32)
        ob.data.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        mw = np.array(ob.matrix_world)
        w = co @ mw[:3, :3].T + mw[:3, 3] - np.array(mid)
        s = w @ np.array(m3).T
        for i in (0, 1):
            lo[i] = min(lo[i], float(s[:, i].min()))
            hi[i] = max(hi[i], float(s[:, i].max()))
    return ((hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[0] + lo[0]) / 2, (hi[1] + lo[1]) / 2)
