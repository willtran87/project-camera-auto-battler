"""Builds what only the opening shows: a battlefield of dead tripods, the strap that flies behind the hero, and three
things seen from very close by. The sky, the ground's surface and the dust are rendered by build_vista.py.

blender -b -P blender/build_opening.py -- [--preview] [ids...]

Each becomes blender/models/<id>.glb. The node is called Kit; anything that moves by itself is a node of its
own. Distances are the game's: a camera is about one unit wide, and far away is +Y.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402

import extras  # noqa: E402
import lib  # noqa: E402
from extras import blob, ribbon, rod  # noqa: E402
from lib import Kit, ROOT, euler  # noqa: E402


def glow(hex_, power=1.0):
    """Lit from nowhere: black paint that shines in its own colour."""
    return ('#000000', 0.0, 1.0, {'emit': (hex_, power)})


lib.PALETTE.update({
    'ash': ('#6f6358', 0.0, 0.92, {}),
    'ash_light': ('#85786b', 0.0, 0.92, {}),
    'ash_dark': ('#4a423b', 0.0, 0.92, {}),
    'char': ('#24211f', 0.25, 0.62, {}),
    'rust': ('#6b3a2c', 0.3, 0.7, {}),
    'rag': ('#6d2a2c', 0.0, 0.95, {}),
    'strap_hero': ('#b5121b', 0.0, 0.94, {}),
    'strap_edge': ('#cfc0a8', 0.0, 0.94, {}),
    'ember': glow('#ff6a1c', 7),
    'ember_hot': glow('#ffb04a', 11),
    'cinder': ('#8b7f86', 0.0, 1.0, {}),
    'blade': ('#3c4046', 0.75, 0.36, {}),
    'blade_edge': ('#8f969e', 0.9, 0.26, {}),
    'iris_light': glow('#fff0d2', 2.2),
    # the inside of a camera
    'flock': ('#0c0c0d', 0.0, 0.96, {}),
    'crackle': ('#17181a', 0.1, 0.55, {}),
    'mirror': ('#f2f4f6', 1.0, 0.03, {}),
    'focus_screen': ('#d8d2c4', 0.0, 0.35, {'emit': ('#ffe2b8', 0.5)}),
    'curtain': ('#1f1d1c', 0.0, 0.88, {}),
    'emulsion': ('#6d5b52', 0.0, 0.26, {}),
    'emulsion_edge': ('#4c3e38', 0.0, 0.3, {}),
})

PROPS = {}


def prop(id_, yaw=-24, pitch=14):
    def deco(fn):
        PROPS[id_] = (fn, yaw, pitch)
        return fn
    return deco


def part(k, name, at=(0, 0, 0)):
    kit = Kit()
    k.extra[name] = (kit, at)
    return kit


# --------------------------------------------------------------- the field

def height(x, y):
    """Flat where the fighting is, low swells of dry earth everywhere else, and level again far away."""
    out = max(0, max(abs(x) - 10, y - 15, -y - 13)) / 15
    lift = min(1, out) ** 1.6 * min(1, 60 / max(60, math.hypot(x, y)) ** 1.0)
    soft = .5 + .5 * noise.noise(Vector((x * .055, y * .055, 1.7)))
    small = .05 * noise.noise(Vector((x * .42, y * .42, 6.2))) + .02 * noise.noise(Vector((x * 1.1, y * 1.1, 3.3)))
    return lift * (2.5 * soft + .7 * noise.noise(Vector((x * .17, y * .17, 4.1)))) + small * min(1, .35 + out)


def grave(k, x, y, s, lean, turn, rng, rag=False):
    """A monopod driven into the ground, with its handle for a crossbar: something between a sword and a cross."""
    k.xf = Matrix.Translation((x, y, height(x, y) - .12 * s)) @ euler((lean, 0, turn)) @ Matrix.Scale(s, 4)
    rod(k, .034, .8, (0, 0, .4), 'char', n=7)
    rod(k, .045, .62, (0, 0, 1.08), 'rust' if rng.random() < .3 else 'char', n=7)
    rod(k, .062, .09, (0, 0, .8), 'graphite', n=8)
    rod(k, .068, .34, (0, 0, 1.52), 'rubber', n=8)
    blob(k, .085, (0, 0, 1.76), 'graphite', 1, 8, 5)
    k.box((.27, .2, .045), (0, 0, 1.86), 'char', 0, 1, (0, 9, 0))
    rod(k, .024, .62, (.3, 0, 1.68), 'graphite', 'X', 6, rot=(0, 16, 0))
    rod(k, .04, .2, (.6, 0, 1.59), 'rubber', 'X', 7, rot=(0, 16, 0))
    if rag:
        # What is left of somebody's strap.
        pts = [(-.02, .05, 1.62)]
        for i in range(1, 8):
            pts.append((-.02 - i * .13, .06 + .05 * math.sin(i * 1.7), 1.62 - .012 * i * i + .05 * math.sin(i * 1.3)))
        ribbon(k, pts, [(0, .15, 1)] * 8, .1, .012, ['rag'])
    k.xf = Matrix.Identity(4)


def umbrella(k, x, y, s, lean, turn, rng):
    """A photographer's umbrella on its stand, with most of the cloth gone from its ribs."""
    k.xf = Matrix.Translation((x, y, height(x, y) - .1)) @ euler((lean, 0, turn)) @ Matrix.Scale(s, 4)
    rod(k, .045, 3.1, (0, 0, 1.55), 'char', n=8)
    rod(k, .075, .16, (0, 0, 1.3), 'graphite', n=8)
    for a in range(3):
        c = math.radians(a * 120 + 20)
        rod(k, .028, 1.1, (.34 * math.cos(c), .34 * math.sin(c), .4), 'char', n=6, rot=(-40 * math.sin(c), 40 * math.cos(c), 0))
    k.xf = k.xf @ Matrix.Translation((0, 0, 3.05)) @ euler((62, 0, 18))
    rod(k, .022, 1.5, (0, 0, .1), 'graphite', n=6)
    tips = []
    for i in range(8):
        a = 2 * math.pi * i / 8
        arc = [Vector((1.35 * math.sin(t) * math.cos(a), 1.35 * math.sin(t) * math.sin(a), 1.02 * math.cos(t) - .3)) for t in (0, .35, .7, 1.05, 1.32)]
        tips.append(arc)
        ribbon(k, arc, [(-math.sin(a), math.cos(a), 0)] * 5, .03, .02, ['graphite'])
    for i in (0, 1, 4, 6):
        a, b = tips[i], tips[(i + 1) % 8]
        last = 4 if i in (0, 4) else 3
        bm = bmesh.new()
        for j in range(last):
            quad = [a[j], a[j + 1], b[j + 1], b[j]]
            if j == last - 1:
                # Torn off in the middle.
                quad = [a[j], a[j].lerp(a[j + 1], rng.uniform(.5, 1)), a[j].lerp(b[j + 1], .5), b[j].lerp(b[j + 1], rng.uniform(.3, .9)), b[j]]
            pts = [bm.verts.new(p) for i2, p in enumerate(quad) if i2 == 0 or (p - quad[i2 - 1]).length > 1e-4]
            if (quad[0] - quad[-1]).length < 1e-4:
                bm.verts.remove(pts.pop())
            bm.faces.new(pts)
        k._emit(bm, 'rag' if i % 2 else 'char', Matrix.Identity(4))
    k.xf = Matrix.Identity(4)


def lamp(k, x, y, s, turn):
    """A softbox that came down, half buried."""
    k.xf = Matrix.Translation((x, y, height(x, y))) @ euler((58, 14, turn)) @ Matrix.Scale(s, 4)
    k.extrude([(-1, -.72), (1, -.72), (1, .72), (-1, .72)], .1, (0, 0, .5), 'char', 'XZ', .03, 1)
    k.extrude([(-.9, -.62), (.52, -.62), (.1, -.1), (.62, .2), (.2, .62), (-.9, .62)], .04, (0, -.07, .5), 'cinder', 'XZ', 0)
    k.lathe([(0, 0), (.95, .06), (.3, .8), (0, .8)], (0, .05, .5), 'char', '+Y', 4, (0, 45, 0))
    k.xf = Matrix.Identity(4)


def giant(k, x, y, s, lean, turn):
    """A tripod the size of a tower, for scale. One leg has given way."""
    k.xf = Matrix.Translation((x, y, -1)) @ euler((0, lean, turn)) @ Matrix.Scale(s, 4)
    for a, full in ((90, 1), (210, 1), (330, .56)):
        c = math.radians(a)
        foot = Vector((3.1 * math.cos(c), 3.1 * math.sin(c), 0))
        head = Vector((0, 0, 9.4))
        d = foot - head
        for t0, t1, r in ((0, .42, .3), (.42, .74, .22), (.74, 1, .15)):
            if t1 > full:
                break
            p, q = head + d * t0, head + d * t1
            ribbon(k, [p, q], [(-math.sin(c), math.cos(c), 0)], r * 2, r * 1.5, ['char'])
            ribbon(k, [q - d * .012, q + d * .012], [(-math.sin(c), math.cos(c), 0)], r * 2.6, r * 2.2, ['ash_dark'])
    rod(k, .75, 1.1, (0, 0, 9.5), 'char', n=12)
    k.box((2.2, 1.5, .4), (.2, 0, 10.5), 'char', .05, 1, (0, 14, 0))
    rod(k, .16, 3.4, (1.6, 0, 9.5), 'char', 'X', 8, rot=(0, 28, 0))
    k.xf = Matrix.Identity(4)


@prop('open_ground', yaw=0, pitch=16)
def open_ground(k):
    """The lie of the land: close together where it is seen from close by. What it is made of is laid over it in the game."""
    def spread(n, near, far):
        return [math.copysign(near * abs(u) + (far - near) * abs(u) ** 3, u) for u in (2 * i / n - 1 for i in range(n + 1))]
    xs, ys = spread(64, 26, 150), [y + 6 for y in spread(64, 26, 150)]
    bm = bmesh.new()
    vs = [[bm.verts.new((x, y, height(x, y))) for x in xs] for y in ys]
    for a, b in zip(vs, vs[1:]):
        for i in range(len(xs) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    k._emit(bm, 'ash', Matrix.Identity(4))


@prop('open_field', yaw=0, pitch=16)
def open_field(k):
    rng = random.Random(21)
    # the dead, near and far; the way between the two sides stays clear
    for x, y, s, lean, turn, rag in (
        (-3.9, -6.6, 1.25, -9, 16, True), (5.0, -7.4, 1.4, 11, 200, True), (-6.6, -3.2, 1.2, 8, -30, False), (6.8, -2.2, 1.3, -12, 24, False),
        (-7.6, 1.8, 1.35, -7, 170, True), (7.4, 3.4, 1.15, 14, 60, False), (-8.6, 6.6, 1.3, 10, -10, False), (8.9, 7.8, 1.45, -8, 195, True),
        (-5.6, 10.5, 1.2, -14, 45, False), (6.0, 12.4, 1.3, 9, 10, False), (-2.6, -10.2, 1.5, 7, 188, False), (9.6, -8.4, 1.3, -10, -20, True),
        (-9.8, -8.8, 1.4, 12, 15, True), (-11.6, -1.4, 1.5, -6, 175, False), (11.8, .4, 1.5, 8, 5, True),
    ):
        grave(k, x, y, s, lean, turn, rng, rag)
    for i in range(46):
        y = rng.uniform(14, 52)
        x = rng.uniform(-1, 1) * (12 + y * .62)
        if abs(x) < 3.2 and y < 30:
            continue
        s = rng.uniform(1.1, 1.9)
        k.xf = Matrix.Translation((x, y, height(x, y) - .1)) @ euler((rng.uniform(-16, 16), rng.uniform(-14, 14), rng.uniform(0, 360))) @ Matrix.Scale(s, 4)
        rod(k, .05, 1.9, (0, 0, .95), 'char', n=5)
        k.box((.28, .16, .1), (0, 0, 1.9), 'char', 0, 1)
        k.box((.66, .06, .06), (.24, 0, 1.6), 'char', 0, 1, (0, 15, 0))
    k.xf = Matrix.Identity(4)
    umbrella(k, -9.4, 3.6, 1.35, 9, 30, rng)
    umbrella(k, 10.4, 11.5, 1.6, -13, 160, rng)
    umbrella(k, 7.8, -5.4, 1.1, 15, 205, rng)
    lamp(k, -7.4, -6.4, 1.05, 35)
    lamp(k, 10.6, 4.2, 1.2, -50)
    giant(k, -31, 41, 1.75, 11, 24)
    giant(k, 34, 47, 2.1, -15, 200)

    # film, spilling out of the ground
    for x, y, turn, s in ((-4.9, -4.4, 20, 1.0), (4.4, -5.5, 150, 1.1), (8.0, 1.0, 80, 1.3), (-8.4, 9.2, -40, 1.4)):
        k.xf = Matrix.Translation((x, y, 0)) @ euler((0, 0, turn)) @ Matrix.Scale(s, 4)
        pts = [(-.9 + i * .16, .1 * math.sin(i * .9), .02 + .3 * abs(math.sin(i * .52)) * (1 - i / 15)) for i in range(14)]
        ribbon(k, pts, [(0, 1, 0)] * 14, .3, .012, ['film'])
        for j in range(1, 13):
            for e in (-1, 1):
                p = (Vector(pts[j]) + Vector(pts[min(13, j + 1)])) / 2
                k.box((.05, .035, .02), (p.x, p.y + e * .12, p.z), 'strap_edge', 0)
    k.xf = Matrix.Identity(4)


# --------------------------------------------------------------- the hero's strap

#: How long one link is. The game joins them up, so it has to know as well.
LINK = .1
#: How wide it is where each link begins: nothing where the ring goes through the lug, narrow for the tab, then the strap.
WIDE = [0, .08, .08, .08, .115] + [.15] * 20


@prop('open_strap', yaw=60, pitch=10)
def open_strap(k):
    """Half a strap, torn off. The ring that goes through the camera's lug, the tab that is folded around it and held by
    a slider, a leather end, and the strap itself. Each link starts at its own origin and reaches back; the game bends
    them in the wind."""
    # A split ring in the shape of a triangle, as old cameras have: its tip goes through the lug.
    b = LINK - .004
    ring = [(0, -.012, -.012), (0, b, -.047), (0, b, .047), (0, -.012, .012), (0, -.012, -.012)]
    ribbon(k, ring, [(1, 0, 0)] * 5, .013, .013, ['chrome'])
    for i in range(1, 24):
        s = part(k, f'S{i}', (0, i * LINK, 0))
        a, z = WIDE[i], WIDE[i + 1]
        if i < 4:
            # The webbing goes around the ring and comes back on itself.
            s.box((.02, LINK + .014, a - .008), (0, LINK / 2 - (.006 if i == 1 else 0), 0), 'black_soft', .004 if i == 1 else 0, 1)
        if i == 1:
            s.cyl(.016, a - .008, (0, -.004, 0), 'black_soft', 'Z', .003, 12)
        elif i == 2:
            # The slider: a frame with a bar across, and the webbing woven through.
            for y in (.012, .044, .076):
                s.box((.034, .013, a + .026), (0, y, 0), 'black', .004, 1)
            for e in (-1, 1):
                s.box((.034, .077, .013), (0, .044, e * (a / 2 + .0065)), 'black', .004, 1)
        elif i in (3, 4):
            # Leather, sewn on.
            y = .03 if i == 3 else -.006
            w = a if i == 3 else a - .002
            s.extrude([(y, -w / 2), (LINK + .008, -z / 2), (LINK + .008, z / 2), (y, w / 2)], .03, (0, 0, 0), 'leather', 'YZ', .003, 1)
            for j in range(4):
                u = y + .014 + j * (LINK - y) / 4
                for e in (-1, 1):
                    at = e * ((w + (z - w) * u / LINK) / 2 - .014)
                    s.box((.033, .012, .004), (0, u, at), 'strap_edge', 0, 1)
        elif i == 23:
            # Where it tore.
            s.extrude([(-.008, -a / 2), (LINK * .8, -a / 2), (LINK * .35, -a * .2), (LINK * 1.0, 0), (LINK * .5, a * .22), (LINK * .95, a / 2), (-.008, a / 2)],
                      .014, (0, 0, 0), 'strap_hero', 'YZ', 0)
        else:
            s.box((.014, LINK + .016, a), (0, LINK / 2, 0), 'strap_hero', 0, 1)
            for e in (-1, 1):
                s.box((.019, LINK + .016, .011), (0, LINK / 2, e * (a / 2 - .02)), 'strap_edge', 0, 1)


# --------------------------------------------------------------- from very close by

@prop('open_iris', yaw=0, pitch=0)
def open_iris(k):
    """The inside of a lens. Nine blades in front of a light; the game slides them in and turns the ring, by one stop at a time."""
    k.lathe([(1.0, .5), (1.0, .02), (1.05, -.05), (1.12, -.05)], (0, 0, 0), 'black', '-Y', 90)
    k.lathe([(1.62, .1), (1.66, .16), (1.74, .16), (1.8, .06), (2.7, .06)], (0, 0, 0), 'black_soft', '-Y', 90)
    ring = part(k, 'Ring')
    ring.lathe([(1.12, .0), (1.13, .09), (1.6, .13), (1.62, .1)], (0, 0, 0), 'black', '-Y', 90)
    stops = ['1.4', '2', '2.8', '4', '5.6', '8', '11', '16', '22']
    for i, s in enumerate(stops):
        a = math.radians(90 - i * 20)
        r = 1.39
        ring.text(s, .17, (r * math.cos(a), -.118, r * math.sin(a)), 'ink' if s != '22' else 'orange', f='sans', rot=math.degrees(a) - 90, depth=.004)
        for j in range(4):
            b = a - math.radians(j * 5)
            ring.box((.012, .012, .07 if j == 0 else .04), (1.2 * math.cos(b), -.103, 1.2 * math.sin(b)), 'ink' if j == 0 else 'grey', 0, 1, (0, 90 - math.degrees(b), 0))
    k.extrude([(-.05, .12), (.05, .12), (0, 0)], .02, (0, -.13, 1.66), 'red', 'XZ', 0)
    n = 9
    for i in range(n):
        b = part(k, f'B{i + 1}')
        # Its inner edge lies along the origin, bulging a hair, and the plate reaches outwards from there.
        edge = [(-1.35 + 2.7 * j / 16, .03 * (1 - (-1 + 2 * j / 16) ** 2)) for j in range(17)]
        # Each leans over the next, all the way round.
        b.xf = Matrix.Translation((0, .16, 0)) @ Matrix.Rotation(math.radians(3.4), 4, 'Z')
        b.extrude([*edge, (1.35, 1.12), (-1.35, 1.12)], .012, (0, 0, 0), 'blade', 'XZ', 0)
        b.extrude([*edge, *[(x, z + .02) for x, z in reversed(edge)]], .018, (0, 0, 0), 'blade_edge', 'XZ', 0)
        b.xf = Matrix.Identity(4)
    light = part(k, 'Light', (0, .9, 0))
    light.lathe([(0, 0), (1.5, 0)], (0, 0, 0), 'iris_light', '-Y', 60)


@prop('open_counter', yaw=-14, pitch=52)
def open_counter(k):
    """The corner of a top plate: how many frames have been used, and the lever that winds on to the next."""
    k.box((6.4, 4.2, .5), (0, .2, -.27), 'satin', .12, 4)
    k.box((6.4, .5, 1.1), (0, -2.0, -.85), 'leather_plain', .06, 2)
    k.box((6.5, .06, .05), (0, -1.55, .0), 'chrome', .01, 1)
    # the window
    k.lathe([(.86, -.02), (.9, .07), (.84, .1), (.74, .1), (.7, .02), (.7, -.12)], (-.55, -.1, 0), 'chrome', 'Z', 72)
    k.lathe([(0, -.012), (.71, -.012)], (-.55, -.1, 0), 'black', 'Z', 60)
    k.extrude([(-.055, .17), (.055, .17), (0, 0)], .02, (-.55, .44, .06), 'red', 'XY', 0)
    dial = part(k, 'Dial', (-.55, -.1, .012))
    dial.lathe([(0, 0), (.68, 0), (.68, .012), (0, .012)], (0, 0, 0), 'black', 'Z', 60)
    for i in range(40):
        a = math.radians(90 - i * 9)
        c, s = math.cos(a), math.sin(a)
        used = i <= 36
        if not used:
            continue
        hot = i == 36
        dial.box((.05 if i % 4 == 0 else .032, .016, .008), (.62 * c, .62 * s, .014), 'led_red' if hot else 'ink', 0, 1, (0, 0, math.degrees(a)))
        if i % 4 == 0:
            dial.text(str(i), .15 if hot else .115, (.475 * c, .475 * s, .016), 'led_red' if hot else 'ink', 'top', f='sans', rot=math.degrees(a) - 90, depth=.003)
    rod(dial, .05, .02, (0, 0, .02), 'chrome', n=20)
    # the lever, and the hub it turns on
    k.cyl(.62, .3, (1.75, .25, .14), 'satin', bevel=.05, n=60, seg=3)
    k.knurl(.5, .16, (1.75, .25, .36), 'chrome', teeth=40, depth=.02)
    k.cyl(.3, .05, (1.75, .25, .45), 'black', bevel=.01)
    lever = part(k, 'Lever', (1.75, .25, .2))
    arm = [(-.1, -.52), (.5, -.62), (1.1, -.86), (1.72, -1.2), (2.0, -1.5), (1.9, -1.68), (1.5, -1.5), (.95, -1.2), (.35, -.98), (-.2, -.9), (-.5, -.6), (-.4, -.4)]
    lever.extrude(arm, .13, (0, 0, 0), 'chrome', 'XY', .04, 3)
    lever.extrude([(1.5, -1.06), (1.76, -1.2), (2.06, -1.5), (1.92, -1.74), (1.5, -1.56), (1.28, -1.36)], .2, (0, 0, .01), 'black', 'XY', .06, 3)
    # the release, and a word along the edge
    k.cyl(.46, .1, (-2.3, .2, .03), 'chrome', bevel=.03, n=50)
    k.cyl(.3, .22, (-2.3, .2, .12), 'satin', bevel=.05, n=40, seg=3)
    k.cyl(.07, .03, (-2.3, .2, .23), 'black', bevel=.006, n=20)


@prop('open_mirror', yaw=0, pitch=0)
def open_mirror(k):
    """The hero without its lens. Behind the mount hangs the mirror, behind that the shutter, and behind that the film."""
    # the front of the body, with a round hole in it
    n = 72
    bm = bmesh.new()
    hole, rim = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        far = min(5.2 / max(1e-6, abs(c)), 3.6 / max(1e-6, abs(s)))
        hole.append(bm.verts.new((2.3 * c, 0, 2.3 * s)))
        rim.append(bm.verts.new((far * c, 0, far * s)))
    for i in range(n):
        bm.faces.new((hole[i], hole[(i + 1) % n], rim[(i + 1) % n], rim[i]))
    k._emit(bm, 'crackle', Matrix.Identity(4))
    # the mount: a polished ring, with the three ledges that hold a lens
    k.lathe([(1.9, .5), (1.9, -.1), (1.94, -.15), (2.36, -.15), (2.42, -.11), (2.42, .02)], (0, 0, 0), 'chrome', '-Y', 120)
    k.lathe([(2.42, .0), (2.5, -.05), (2.64, -.05), (2.7, .0)], (0, 0, 0), 'black', '-Y', 120)
    for mid in (92, 212, 332):
        arc = [math.radians(mid - 27 + 54 * i / 12) for i in range(13)]
        k.extrude([*[(1.93 * math.cos(a), 1.93 * math.sin(a)) for a in arc], *[(1.7 * math.cos(a), 1.7 * math.sin(a)) for a in reversed(arc)]], .07, (0, .0, 0), 'satin', 'XZ', .012, 2)
    for i in range(5):
        a = math.radians(i * 72 + 20)
        x, z = 2.15 * math.cos(a), 2.15 * math.sin(a)
        k.lathe([(0, -.012), (.07, -.012), (.085, .004), (.085, .03)], (x, -.152, z), 'satin', '-Y', 24)
        for turn in (0, 90):
            k.box((.1, .012, .018), (x, -.166, z), 'black', 0, 1, (0, turn + i * 31, 0))
    k.lathe([(0, .035), (.06, .03), (.08, 0)], (2.57 * math.cos(1.95), -.05, 2.57 * math.sin(1.95)), 'red', '-Y', 24)
    k.cyl(.055, .12, (-2.15, -.17, -.02), 'chrome', '-Y', .02, 20)
    # what lets go of the lens
    k.cyl(.3, .3, (3.15, -.12, -.9), 'satin', '-Y', .05, 40)
    k.lathe([(0, .012), (.19, 0), (.22, -.012)], (3.15, -.27, -.9), 'chrome', '-Y', 36)
    # the box behind it, lined with ridges so that nothing shines in there
    w, h, d = 1.72, 1.36, 2.5
    for x in (-w, w):
        k.box((.1, d, h * 2 + .2), (x + math.copysign(.05, x), d / 2 + .1, 0), 'flock', 0, 1)
        for i in range(12):
            k.box((.05, .05, h * 2), (x - math.copysign(.02, x), .5 + i * .17, 0), 'flock', .012, 1)
    k.box((w * 2 + .2, d, .1), (0, d / 2 + .1, -h - .05), 'flock', 0, 1)
    for i in range(9):
        k.box((w * 2, .05, .05), (0, .45 + i * .23, -h + .01), 'flock', .012, 1)
    # nothing to be seen past the sides of it
    for x in (-1, 1):
        k.box((1.0, .06, 5), (x * (w + .5), .42, 0), 'flock', 0, 1)
        k.box((w * 2 + .2, .06, 1.2), (0, .42, x * (h + .72)), 'flock', 0, 1)
    # the screen the picture falls on, in its frame, with a ring to focus by
    k.box((w * 2 + .2, .5, .3), (0, .18, h + .12), 'flock', .02, 1)
    k.box((3.0, 1.9, .04), (0, 1.35, h + .06), 'focus_screen', 0, 1)
    for x in (-1.58, 1.58):
        k.box((.14, 2.1, .1), (x, 1.35, h + .02), 'satin', .015, 2)
    k.box((3.3, .08, .1), (0, .36, h + .02), 'satin', .015, 2)
    k.torus(.34, .012, (0, 1.35, h + .035), 'black', 'Z', 40, 6)
    # what catches the mirror softly
    k.box((3.2, .16, .14), (0, .5, h - .06), 'rubber', .05, 3)
    # a lever that would close the lens down
    k.box((.09, .3, .5), (-1.56, .3, -.95), 'satin', .02, 2, (0, 12, 0))
    k.cyl(.07, .1, (-1.56, .12, -.74), 'chrome', '-Y', .02, 18)

    # hinged at the top, far edge; it hangs there at half a right angle
    m = part(k, 'Mirror', (0, 2.12, 1.12))
    long = 2.62
    m.xf = euler((45, 0, 0)) @ Matrix.Translation((0, -long / 2, 0))
    m.box((2.86, long, .05), (0, 0, .03), 'mirror', .012, 2)
    m.box((3.0, long + .1, .07), (0, 0, -.035), 'satin', .02, 2)
    for x in (-1.46, 1.46):
        m.box((.07, long * .9, .1), (x, 0, .01), 'satin', .015, 2)
    m.xf = Matrix.Identity(4)
    m.cyl(.06, 3.2, (0, 0, 0), 'chrome', 'X', .015, 18)

    # the opening the film lies behind: half as wide again as it is high, like every picture on 35 mm film
    y = 2.62
    gw, gh = 1.5, 1.0
    for x in (-1, 1):
        k.box((.5, .1, 3.4), (x * (gw + .25), y, 0), 'crackle', .02, 2)
        k.box((.05, .05, gh * 2), (x * (gw + .02), y - .05, 0), 'satin', .015, 2)
    for z in (-1, 1):
        k.box((4, .1, .7), (0, y, z * (gh + .35)), 'crackle', .02, 2)
        k.box((gw * 2, .05, .05), (0, y - .05, z * (gh + .02)), 'satin', .015, 2)
    # Two curtains of rubbered cloth, each with a metal edge. Both run from left to right as seen from here: the first
    # uncovers the film, the second covers it again.
    for name, side in (('First', -1), ('Second', 1)):
        c = part(k, name, (0, y + .16 + (.05 if side > 0 else 0), 0))
        # Hangs from its leading edge, which is where the origin is.
        c.box((3.6, .02, 2.9), (side * -1.8 if side > 0 else 1.8, 0, 0), 'curtain', 0, 1)
        c.box((.11, .05, 2.9), (0, -.01, 0), 'chrome', .015, 2)
        for i in range(6):
            c.cyl(.022, .02, (0, -.04, -1.0 + i * .4), 'satin', '-Y', .006, 10)
    # The film. Nothing has been taken on it yet, so its front is plain. Its holes, and the wheel that pulls it on by
    # them, are out of sight behind the edges of the opening, as they are in any camera.
    k.box((4.4, .012, 2.2), (0, y + .36, 0), 'emulsion', 0, 1)
    for z in (-1, 1):
        k.box((4.4, .012, .3), (0, y + .36, z * 1.25), 'emulsion_edge', 0, 1)
    # the plate that keeps it flat
    k.box((4.4, .06, 3.2), (0, y + .5, 0), 'graphite', 0, 1)


@prop('open_print', yaw=-12, pitch=20)
def open_print(k):
    """A print, picture side to the front. The picture itself is taken while the scene plays."""
    k.box((1.0, .016, 1.2), (0, 0, 0), 'print_white', .006, 2)
    k.box((.87, .006, .87), (0, -.009, .1), 'black', 0)


def rock(k, size, seed, m, rough=.34, fine=3):
    """A stone: a ball, knocked flat from a dozen sides and worn again."""
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=fine, radius=1)
    cuts = [(Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized(), rng.uniform(.5, .86)) for _ in range(15)]
    for v in bm.verts:
        for way, far in cuts:
            over = v.co.dot(way) - far
            if over > 0:
                v.co -= way * over * .94
        v.co *= 1 + rough * .3 * noise.noise(v.co * 1.7 + Vector((seed, 0, 0))) + rough * .16 * noise.noise(v.co * 5 + Vector((0, seed, 0)))
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    k._emit(bm, m, Matrix.Identity(4))


@prop('open_slab', pitch=26)
def open_slab(k):
    """A piece of the ground."""
    rock(k, (.62, .52, .24), 3, 'ash_light')


@prop('open_shard', pitch=26)
def open_shard(k):
    rock(k, (.3, .26, .46), 8, 'ash')


@prop('open_stone', pitch=26)
def open_stone(k):
    rock(k, (.42, .38, .3), 21, 'ash_dark', .5)


@prop('open_clod', pitch=26)
def open_clod(k):
    """What a shoe kicks up."""
    rock(k, (.5, .42, .36), 5, 'ash_dark', .6, 2)


@prop('open_spark', yaw=60, pitch=20)
def open_spark(k):
    """White-hot at its head, which leads along -Y, and a tail one long. The game makes it as wide and as long as it is fast."""
    n = 6
    def shell(rings, m):
        bm = bmesh.new()
        rows = [[bm.verts.new((r * math.cos(2 * math.pi * i / n), y, r * math.sin(2 * math.pi * i / n))) for i in range(n)] for y, r in rings]
        for a, b in zip(rows, rows[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1][::-1])
        k._emit(bm, m, Matrix.Identity(4))
    shell([(-.05, .12), (-.02, .38), (.05, .5), (.18, .45), (.4, .33)], 'ember_hot')
    shell([(.4, .33), (.68, .19), (1, .03)], 'ember')


@prop('open_splinter', yaw=30, pitch=30)
def open_splinter(k):
    """Torn out of the weatherboards of the great one: along the grain, and still glowing where it broke."""
    k.extrude([(-.5, -.03), (-.34, -.1), (.12, -.12), (.3, -.05), (.52, -.075), (.36, .015), (.5, .07), (.1, .1), (-.2, .075), (-.36, .1)], .05, (0, 0, 0), 'wood', 'XY', .008, 1)
    k.extrude([(-.42, -.055), (.1, -.09), (.24, -.02), (.06, .07), (-.3, .045)], .03, (0, 0, .032), 'char', 'XY', .008, 1)
    k.extrude([(.3, -.05), (.525, -.077), (.362, .015), (.505, .072), (.27, .085)], .056, (0, 0, 0), 'ember', 'XY', 0)


@prop('open_track', yaw=0, pitch=40)
def open_track(k):
    """What a shoe leaves behind in dry earth: the sole pressed in, and the earth it pushed aside around it. The outer edge lies
    below the ground, so that nobody sees where it ends. The sole is that of `make_leg` in lib.py, with its toe towards -Y."""
    wide, long, mid = .0925, .145, -.035
    def edge(x, y):
        # How far it is to the edge of the sole, less than nothing within it.
        dx, dy = abs(x) - (wide - .045), abs(y - mid) - (long - .045)
        return math.hypot(max(dx, 0), max(dy, 0)) + min(max(dx, dy), 0) - .045
    def high(x, y):
        d = edge(x, y)
        crumbs = noise.noise(Vector((x * 34, y * 34, 2.2))) + .5 * noise.noise(Vector((x * 80, y * 80, 7.1)))
        if d < 0:
            # Bars across the sole, and the wall around it.
            tread = .006 * (1 if math.sin((y - mid) * 2 * math.pi / .058) > .1 else 0) * min(1, -d / .014)
            return .003 + tread + .001 * crumbs
        # The heel pushes off, and most of the earth goes that way.
        rim = .034 + .014 * max(0, (y - mid) / long) + .012 * crumbs
        return .003 + (rim - .003) * min(1, d / .012) * max(0, 1 - max(0, d - .012) / .08) ** 1.5 - .016 * min(1, max(0, d - .03) / .06)
    def lines(a, b, n):
        return [a + (b - a) * i / n for i in range(n + 1)]
    xs, ys = lines(-wide - .095, wide + .095, 22), lines(mid - long - .095, mid + long + .095, 34)
    bm = bmesh.new()
    vs = [[bm.verts.new((x, y, -.09 if x in (xs[0], xs[-1]) or y in (ys[0], ys[-1]) else high(x, y))) for x in xs] for y in ys]
    for a, b in zip(vs, vs[1:]):
        for i in range(len(xs) - 1):
            f = bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
            # Pressed earth is darker.
            f.material_index = 1 if edge(*f.calc_center_median().xy) < 0 else 0
    me = k._emit(bm, ['ash', 'ash_dark'], Matrix.Identity(4)).data
    # An open sheet has no outside, and Blender may well pick the wrong one.
    if me.polygons[0].normal.z < 0:
        me.flip_normals()


@prop('open_ash', yaw=0, pitch=10)
def open_ash(k):
    """Embers on their way up, in a block of air 18 wide, 14 deep and 7 high. The next one starts where this ends."""
    rng = random.Random(12)
    for i in range(300):
        x, y, z = rng.uniform(-9, 9), rng.uniform(-7, 7), rng.uniform(0, 7)
        s = rng.uniform(.004, .009) if i % 6 else rng.uniform(.011, .016)
        m = 'cinder' if i % 7 == 0 else 'ember_hot' if i % 11 == 0 else 'ember'
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(v) for v in ((-s, 0, -s * .7), (s * .8, 0, -s), (s, 0, s * .6), (-s * .7, 0, s))])
        k._emit(bm, m, Matrix.Translation((x, y, z)) @ euler((rng.uniform(-40, 40), rng.uniform(0, 360), rng.uniform(-50, 50))))


# --------------------------------------------------------------- output

FLAT = ('open_ash', 'open_ground', 'open_track')


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    preview = '--preview' in args
    for id_ in [a for a in args if not a.startswith('--')] or list(PROPS):
        fn, yaw, pitch = PROPS[id_]
        lib.reset()
        k = Kit()
        fn(k)
        parts = [k.join('Kit', weighted=id_ not in FLAT)]
        for name, (kit, at) in k.extra.items():
            ob = kit.join(name, weighted=id_ not in FLAT)
            ob.location = at
            parts.append(ob)
        bpy.context.view_layer.update()
        lib.export_glb(os.path.join(ROOT, 'blender', 'models', id_ + '.glb'), parts)
        if preview:
            out = os.path.join(ROOT, 'blender', 'preview')
            os.makedirs(out, exist_ok=True)
            lib.frame_and_render(lib.setup_studio(512), parts, os.path.join(out, f'{id_}.webp'), yaw=yaw, pitch=pitch)
        print(f'BUILT {id_:14s} tris={extras.triangles(parts):5d}')


if __name__ == '__main__':
    main()
