"""Materials and low-poly helpers shared by build_props.py and build_sets.py.

Imported for its side effect on lib.PALETTE. Every model in the game shares one material table, so a
name must have the same values wherever it is used.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

import lib

lib.PALETTE.update({
    # kit, badges and debris
    'strap_white': ('#ffffff', 0.0, 0.85, {}),
    'strap_weave': ('#dcdcdc', 0.0, 0.9, {}),
    'shard': ('#cfeeff', 0.1, 0.06, {}),
    'cloth_soft': ('#8fd0c4', 0.0, 0.88, {}),
    # street
    'asphalt': ('#4b5059', 0.0, 0.92, {}),
    'pavement': ('#a9adb0', 0.0, 0.9, {}),
    'kerb': ('#d3d5d3', 0.0, 0.85, {}),
    'road_line': ('#f3f0e4', 0.0, 0.8, {}),
    'brick_red': ('#a4503f', 0.0, 0.85, {}),
    'brick_cream': ('#e2cfa9', 0.0, 0.85, {}),
    'brick_blue': ('#5b7f9c', 0.0, 0.85, {}),
    'shop_teal': ('#2f8c87', 0.0, 0.6, {}),
    'pane_lit': ('#ffdf9a', 0.0, 0.3, {'emit': ('#ffd27a', 0.7)}),
    'lamp_glow': ('#fff0cf', 0.0, 0.4, {'emit': ('#ffe3a6', 1.4)}),
    'signal_green': ('#2be07a', 0.0, 0.35, {'emit': ('#22d870', 1.2)}),
    'sky_street': ('#a9c4d4', 0.0, 1.0, {'emit': ('#9dbccd', 0.25)}),
    # beach
    'sand': ('#eed9a6', 0.0, 0.95, {}),
    'sand_wet': ('#cfae78', 0.0, 0.6, {}),
    'sea': ('#2fa7bd', 0.0, 0.16, {}),
    'sea_deep': ('#1d7fa8', 0.0, 0.16, {}),
    'surf': ('#f7fcfb', 0.0, 0.7, {}),
    'palm_leaf': ('#3f9a4c', 0.0, 0.6, {}),
    'palm_leaf_dark': ('#2c7a40', 0.0, 0.65, {}),
    'sky_beach': ('#9fdcef', 0.0, 1.0, {'emit': ('#93d5ea', 0.3)}),
    'cloud': ('#ffffff', 0.0, 1.0, {'emit': ('#ffffff', 0.25)}),
    # moon
    'regolith': ('#8b8d93', 0.0, 0.98, {}),
    'regolith_light': ('#a6a8ad', 0.0, 0.98, {}),
    'regolith_dark': ('#64666d', 0.0, 0.98, {}),
    'sky_moon': ('#0b0d16', 0.0, 1.0, {}),
    'star': ('#ffffff', 0.0, 0.5, {'emit': ('#ffffff', 1.8)}),
    'earth_sea': ('#2f7fd6', 0.0, 0.5, {'emit': ('#2b74c4', 0.35)}),
    # abilities
    'cheese': ('#ffcb45', 0.0, 0.5, {}),
    'cheese_dark': ('#dc9a1e', 0.0, 0.6, {}),
    'pickle': ('#5d8f2c', 0.0, 0.34, {}),
    'pickle_light': ('#8fbc4a', 0.0, 0.4, {}),
    'flame': ('#ff6a1f', 0.0, 0.5, {'emit': ('#ff5a10', 1.1)}),
    'flame_hot': ('#ffd75a', 0.0, 0.5, {'emit': ('#ffc83a', 1.5)}),
    'sunshine': ('#ffc62e', 0.0, 0.5, {'emit': ('#ffb21a', 1.0)}),
    'tea': ('#a5521d', 0.0, 0.12, {}),
    'sky_print': ('#7fc4ea', 0.0, 0.4, {}),
    'hill': ('#4f9d57', 0.0, 0.6, {}),
    'hill_far': ('#7fbf9a', 0.0, 0.6, {}),
    'earth_land': ('#58b368', 0.0, 0.7, {'emit': ('#4aa05a', 0.3)}),
})


def low_glass(k, loc, r, coat='glass_purple', bulge=.3, n=22):
    """A lens front like lib's, at a fifth of the triangles."""
    h = r * bulge
    ts = (1, .8, .6, .4, .2, 0)
    prof = [(r * t, h * (1 - t * t)) for t in ts]
    k.lathe(prof, loc, ['glass_rim', coat, 'glass_core'], '-Y', n, mat_ids=[0, 1, 1, 2, 2])
    x, y, z = loc
    k.box((r * .34, .008, r * .3), (x - r * .34, y - h * .82, z + r * .36), 'glint', 0, 1, (0, 25, 0))


def rod(k, r, h, loc, m, axis='Z', n=10, r2=None, rot=(0, 0, 0)):
    """A plain cylinder with crisp ends, for small parts."""
    r2 = r if r2 is None else r2
    k.lathe([(0, -h / 2), (r, -h / 2), (r2, h / 2), (0, h / 2)], loc, m, axis, n, rot)


def sectors(k, prof, loc, mats, n=16, per=2, rot=(0, 0, 0)):
    """A lathe about Z whose colour changes around it, like a beach ball."""
    bm = bmesh.new()
    rings = []
    for r, z in prof:
        if r < 1e-6:
            rings.append([bm.verts.new((0, 0, z))] * n)
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            loop = list(dict.fromkeys((a[i], a[j], b[j], b[i])))
            if len(loop) > 2:
                bm.faces.new(loop).material_index = (i // per) % len(mats)
    return k._emit(bm, list(mats), Matrix.Translation(loc) @ lib.euler(rot))


def blob(k, r, loc, m, squash=1.0, n=12, rings=6, rot=(0, 0, 0)):
    """A sphere, or half-flattened one."""
    prof = [(r * math.sin(math.pi * i / rings), -r * math.cos(math.pi * i / rings) * squash) for i in range(rings + 1)]
    prof[0], prof[-1] = (0, prof[0][1]), (0, prof[-1][1])
    k.lathe(prof, loc, m, 'Z', n, rot)


def ribbon(k, points, across, width, thick, mats, every=1):
    """A flat band along points. across is the direction of its width at each point."""
    for i in range(len(points) - 1):
        a, b = Vector(points[i]), Vector(points[i + 1])
        d = b - a
        w = Vector(across[i]).normalized()
        u = d.normalized()
        nrm = u.cross(w).normalized()
        w = nrm.cross(u)
        m = Matrix((u, w, nrm)).transposed().to_4x4()
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=Vector((d.length + thick * .7, width, thick)), verts=bm.verts)
        k._emit(bm, mats[(i // every) % len(mats)], Matrix.Translation((a + b) / 2) @ m)


def sheet(k, nx, ny, place, thick, m):
    """A surface from place(u, v) with u and v from 0 to 1, given some thickness downwards."""
    bm = bmesh.new()
    top = [[bm.verts.new(place(i / nx, j / ny)) for i in range(nx + 1)] for j in range(ny + 1)]
    low = [[bm.verts.new(Vector(v.co) - Vector((0, 0, thick))) for v in row] for row in top]
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((top[j][i], top[j][i + 1], top[j + 1][i + 1], top[j + 1][i]))
            bm.faces.new((low[j][i], low[j + 1][i], low[j + 1][i + 1], low[j][i + 1]))
    edge = ([(0, i) for i in range(nx + 1)] + [(j, nx) for j in range(1, ny + 1)]
            + [(ny, i) for i in range(nx - 1, -1, -1)] + [(j, 0) for j in range(ny - 1, 0, -1)])
    for (j0, i0), (j1, i1) in zip(edge, edge[1:] + edge[:1]):
        bm.faces.new((top[j0][i0], low[j0][i0], low[j1][i1], top[j1][i1]))
    return k._emit(bm, m, Matrix.Identity(4))


def triangles(objs):
    return sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)


def clear():
    lib.reset()
    return bpy.context.scene
