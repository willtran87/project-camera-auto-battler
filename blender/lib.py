"""Shared modelling helpers for Autofocus.

Conventions
  * One Blender unit is roughly one camera width.
  * The front of a camera faces -Y, which glTF exports as +Z.
  * Camera parts are modelled with z = 0 at the bottom of the body; the finished
    body is then lifted onto its legs.
"""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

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
        return o2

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
        for i, (r, ln, m, style) in enumerate(segs):
            c = (x, y + sgn * (d + ln / 2), z)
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
