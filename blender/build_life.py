"""Builds what brings the place to life: gold parts for upgraded cameras, passers-by and traffic for
every set, things at the back of the title screen, and the winners' podium.

blender -b -P blender/build_life.py -- [--preview] [ids...]

Each becomes blender/models/<id>.glb. The node is called Kit; anything that moves by itself is a node
of its own. Everything faces -Y, except traffic, which drives along +x. Origins are on the ground,
except for star_ring (middle of the lens), star_boot (the hip a leg turns about) and star_wing (where
it joins the back; it spreads towards +x).
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import extras  # noqa: E402
import lib  # noqa: E402
from build_sets import boat, taxi  # noqa: E402
from extras import blob, low_glass, rod, sheet  # noqa: E402
from lib import Kit, LEG_H, ROOT, euler  # noqa: E402

lib.PALETTE.update({
    'trophy': ('#ffc531', 0.3, 0.26, {}),
    'coat': ('#c9a06a', 0.0, 0.8, {}),
    'skin': ('#e8b48c', 0.0, 0.7, {}),
    'fur': ('#e58a3c', 0.0, 0.9, {}),
    'fur_light': ('#fbe3c4', 0.0, 0.9, {}),
    'carpet': ('#b3141f', 0.0, 0.95, {}),
    'focus': ('#ffffff', 0.0, 0.5, {'emit': ('#ffffff', 0.9)}),
    'bulb': ('#ffe9b0', 0.0, 0.4, {'emit': ('#ffd98a', 2.2)}),
})

PROPS = {}


def prop(id_, yaw=-24, pitch=14):
    def deco(fn):
        PROPS[id_] = (fn, yaw, pitch)
        return fn
    return deco


def part(k, name, at=(0, 0, 0)):
    """A node of its own."""
    kit = Kit()
    k.extra[name] = (kit, at)
    return kit


# --------------------------------------------------------------- gold parts for upgraded cameras

@prop('star_ring')
def star_ring(k):
    """Goes round any lens: the radius is one, and the game scales it to fit."""
    k.lathe([(.98, -.02), (1.1, -.02), (1.16, .05), (1.13, .12), (1.02, .12), (.98, .06)], (0, 0, 0), 'trophy', '-Y', 40)
    for i in range(12):
        a = 2 * math.pi * i / 12
        k.box((.05, .05, .12), (1.14 * math.sin(a), -.05, 1.14 * math.cos(a)), 'trophy', 0, 1, (0, math.degrees(a), 0))


@prop('star_boot', yaw=-50)
def star_boot(k):
    """Pulled over the boot a camera already has."""
    k.extrude([(-.19, -.004), (.118, -.004), (.118, .1), (.04, .142), (-.1, .128), (-.19, .07)], .19, (0, 0, -LEG_H), 'trophy', 'YZ', .03, 2)
    k.box((.205, .325, .03), (0, -.036, -LEG_H + .012), 'offwhite', .01, 1)
    k.torus(.068, .02, (0, .01, -LEG_H + .135), 'trophy', n=16, k=6)
    for s in (-1, 1):
        for i in range(2):
            k.box((.012, .03, .03), (s * .098, .03 + i * .05, -LEG_H + .06), 'red', 0, 1, (45, 0, 0))


@prop('star_wing', yaw=20)
def star_wing(k):
    """Feathers cut from a strip of film."""
    for i, (length, up) in enumerate(((.62, 62), (.66, 42), (.58, 22), (.44, 2))):
        a = math.radians(up)
        w = .125
        k.xf = Matrix.Translation((.04, .02 + i * .022, .02 * i)) @ euler((0, -up, 0))
        k.extrude([(0, -w * .35), (length * .8, -w / 2), (length, -w * .05), (length * .92, w / 2), (0, w * .35)], .02, (0, 0, 0), 'trophy', 'XZ', .006, 1)
        n = int(length / .1)
        for j in range(1, n):
            for s in (-1, 1):
                k.box((.034, .024, .02), (j * .1, 0, s * w * .33 * (.7 + .3 * j / n)), 'black_soft', 0)
        k.box((length * .62, .026, .034), (length * .47, 0, 0), 'film', 0)
    k.xf = Matrix.Identity(4)
    k.cyl(.075, .06, (.03, .05, .02), 'trophy', '-Y', .01, 16, seg=1)


# --------------------------------------------------------------- what each kind of camera is made of

@prop('bit_mirror', pitch=26)
def bit_mirror(k):
    k.box((.22, .02, .16), (0, 0, 0), 'black', .008, 1)
    k.box((.19, .012, .13), (0, -.012, 0), 'chrome', 0)
    for s in (-1, 1):
        rod(k, .014, .03, (s * .115, 0, .07), 'satin', 'X', 8)


@prop('bit_chip', pitch=26)
def bit_chip(k):
    k.box((.2, .022, .15), (0, 0, 0), 'green', .005, 1)
    k.box((.13, .016, .09), (0, -.016, 0), 'glass_purple', 0)
    for i in range(6):
        for s in (-1, 1):
            k.box((.016, .012, .03), (-.075 + i * .03, 0, s * .082), 'gold', 0)


@prop('bit_lens', pitch=26)
def bit_lens(k):
    k.torus(.1, .018, (0, 0, 0), 'black', '-Y', 20, 6)
    blob(k, .092, (0, 0, 0), 'shard', .3, 16, 6, (90, 0, 0))


@prop('bit_knob', pitch=36)
def bit_knob(k):
    k.knurl(.085, .06, (0, 0, 0), 'satin', 'Z', 10, .008)
    rod(k, .07, .01, (0, 0, .034), 'chrome', n=16)
    k.box((.05, .02, .012), (0, .02, .042), 'red', 0)
    rod(k, .022, .07, (0, 0, -.06), 'graphite', n=8)


@prop('bit_print', pitch=20)
def bit_print(k):
    k.box((.26, .014, .31), (0, 0, 0), 'print_white', .003, 1)
    k.box((.21, .008, .21), (0, -.009, .03), 'sky_print', 0)
    k.extrude([(-.105, -.075), (.105, -.075), (.105, .02), (.02, -.02), (-.105, .03)], .008, (0, -.013, .03), 'hill', 'XZ', 0)
    rod(k, .025, .008, (-.045, -.013, .09), 'print_sun', '-Y', 12)


@prop('bit_reel', pitch=20)
def bit_reel(k):
    for s in (-1, 1):
        k.torus(.13, .014, (0, s * .03, 0), 'satin', '-Y', 22, 5)
        for i in range(3):
            k.box((.26, .012, .03), (0, s * .03, 0), 'satin', 0, 1, (0, i * 60, 0))
    rod(k, .1, .045, (0, 0, 0), 'film', '-Y', 18)
    rod(k, .03, .09, (0, 0, 0), 'black', '-Y', 10)


@prop('bit_blade', pitch=30)
def bit_blade(k):
    for s in (-1, 1):
        k.extrude([(0, -.018), (s * .1, -.034), (s * .24, -.02), (s * .25, .012), (s * .1, .024), (0, .018)][::s], .014, (0, 0, 0), 'black', 'XY', 0, rot=(s * 9, 0, 0))
    rod(k, .032, .04, (0, 0, 0), 'orange', n=12)


@prop('bit_spring', pitch=16)
def bit_spring(k):
    pts = []
    for i in range(46):
        a = i * .62
        pts.append(Vector((.05 * math.cos(a), .05 * math.sin(a), -.11 + i * .0049)))
    for a, b in zip(pts, pts[1:]):
        d = b - a
        rot = d.to_track_quat('Z', 'Y').to_euler()
        rod(k, .009, d.length * 1.15, (a + b) / 2, 'chrome', n=5, rot=tuple(math.degrees(r) for r in rot))


@prop('bit_plug', pitch=26)
def bit_plug(k):
    k.box((.1, .06, .13), (0, 0, 0), 'black', .012, 1)
    k.box((.076, .036, .08), (0, 0, .1), 'satin', .004, 1)
    k.box((.06, .012, .02), (0, -.008, .142), 'black', 0)
    for i in range(3):
        rod(k, .028 - i * .005, .024, (0, 0, -.08 - i * .03), 'black_soft', n=10)


# --------------------------------------------------------------- the street

@prop('move_taxi', yaw=-30)
def move_taxi(k):
    taxi(k, (0, 0, 0), 0, 1.12)


@prop('move_van', yaw=-30)
def move_van(k):
    k.xf = Matrix.Scale(1.1, 4)
    k.extrude([(-1.45, .24), (1.4, .24), (1.46, .5), (1.4, .82), (1.02, .9), (.72, 1.5), (-1.45, 1.5)], 1.1, (0, 0, 0), 'shop_teal', 'XZ', .07, 2)
    k.box((2.1, 1.13, .1), (-.35, 0, .56), 'offwhite', 0)
    k.extrude([(.44, .94), (.94, .94), (.68, 1.38), (.44, 1.38)], 1.125, (0, 0, 0), 'window', 'XZ', 0)
    k.box((.03, .84, .46), (.88, 0, 1.17), 'window', 0, 1, (0, -26, 0))
    for sx in (-.85, .85):
        for sy in (-1, 1):
            k.cyl(.25, .16, (sx, sy * .5, .19), 'rubber', '-Y', .03, 18, seg=1)
            rod(k, .12, .17, (sx, sy * .505, .19), 'chrome', '-Y', 12)
    for sy in (-1, 1):
        k.box((.05, .22, .13), (1.45, sy * .36, .56), 'lamp_glow', .015, 1)
        k.box((.05, .1, .2), (-1.46, sy * .44, .62), 'led_red', .01, 1)
    k.text('FILM ON WHEELS', .19, (-.44, -.566, 1.1), 'ink', f='wide', spacing=.9, depth=.004)
    # a roll of film on the roof
    rod(k, .24, .8, (-.5, 0, 1.76), 'yellow', 'X', 20)
    for s in (-1, 1):
        rod(k, .26, .07, (-.5 + s * .42, 0, 1.76), 'black', 'X', 20)
    k.box((.7, .03, .22), (-.5, -.24, 1.74), 'red', 0)


def person(k, coat, hat, legs='graphite', bag='red'):
    """A peg-doll sightseer. Faces -Y; the legs and the arm with the camera are nodes of their own."""
    k.lathe([(0, .36), (.24, .36), (.27, .42), (.2, .86), (.13, 1.04), (0, 1.06)], (0, 0, 0), coat, 'Z', 18)
    k.box((.03, .02, .5), (0, -.205, .66), 'offwhite', 0, 1, (-12, 0, 0))
    blob(k, .17, (0, 0, 1.2), 'skin', 1, 16, 9)
    for s in (-1, 1):
        blob(k, .02, (s * .06, -.16, 1.22), 'black', 1, 8, 4)
    k.lathe([(0, .0), (.29, 0), (.29, .03), (.18, .05), (.16, .17), (0, .19)], (0, .01, 1.28), hat, 'Z', 18)
    k.torus(.178, .016, (0, .01, 1.35), 'black', 'Z', 18, 5)
    k.box((.12, .2, .22), (.27, .04, .6), bag, .03, 1)
    k.box((.02, .02, .62), (.13, .1, .82), bag, 0, 1, (0, 32, 0))
    for name, s in (('LegL', 1), ('LegR', -1)):
        leg = part(k, name, (s * .1, 0, .4))
        rod(leg, .06, .36, (0, 0, -.18), legs, n=10)
        leg.box((.13, .24, .09), (0, -.04, -.355), 'black', .03, 1)
    arm = part(k, 'Arm', (0, -.04, .86))
    for s in (-1, 1):
        rod(arm, .045, .34, (s * .17, -.12, -.04), coat, '-Y', 8, rot=(0, 0, s * 26))
    arm.box((.24, .1, .16), (0, -.3, -.02), 'black', .02, 1)
    rod(arm, .06, .08, (0, -.38, -.02), 'satin', '-Y', 14)
    rod(arm, .045, .012, (0, -.424, -.02), 'glass_blue', '-Y', 12)
    arm.box((.07, .04, .05), (.07, -.33, .08), 'flash', .005, 1)


@prop('move_tourist')
def move_tourist(k):
    person(k, 'coat', 'red')


@prop('move_tourist2')
def move_tourist2(k):
    person(k, 'blue', 'yellow', 'wood', 'orange')


@prop('move_pigeon', yaw=-60)
def move_pigeon(k):
    """Faces -Y. Kit is the body; the head pecks and the wings flap."""
    blob(k, .13, (0, .02, .17), 'grey', .82, 14, 7, (18, 0, 0))
    k.extrude([(-.05, 0), (.05, 0), (.07, .16), (-.07, .16)], .02, (0, .12, .16), 'graphite', 'XY', 0)
    for s in (-1, 1):
        rod(k, .009, .09, (s * .04, 0, .045), 'orange', n=5)
        k.box((.05, .07, .01), (s * .04, -.02, .006), 'orange', 0)
    head = part(k, 'Head', (0, -.08, .22))
    rod(head, .05, .1, (0, -.015, .05), 'shop_teal', n=10, r2=.04)
    blob(head, .055, (0, -.03, .12), 'grey', 1, 12, 6)
    head.lathe([(.018, 0), (0, .05)], (0, -.08, .115), 'orange', '-Y', 6)
    for s in (-1, 1):
        blob(head, .011, (s * .045, -.055, .13), 'black', 1, 6, 4)
        w = part(k, 'WingL' if s > 0 else 'WingR', (s * .07, 0, .22))
        w.extrude([(0, -.1), (s * .2, -.06), (s * .3, .04), (s * .18, .1), (0, .12)][::s], .016, (0, 0, 0), 'satin', 'XY', 0)
        w.box((.03, .16, .02), (s * .2, .02, 0), 'graphite', 0)


# --------------------------------------------------------------- the beach

@prop('move_wave', yaw=0, pitch=30)
def move_wave(k):
    """The foot of a wave, as wide as the sea: runs up the sand and back. y grows out to sea."""
    n = 54

    def edge(x):
        return .28 * math.sin(x * .55) + .14 * math.sin(x * 1.3 + 1)
    sheet(k, n, 3, lambda u, v: (-27 + 54 * u, edge(-27 + 54 * u) + 1.5 * v, .012 + .02 * v), .02, 'sea')
    sheet(k, n * 2, 1, lambda u, v: (-27 + 54 * u, edge(-27 + 54 * u) - .06 + (.2 + .07 * math.sin((-27 + 54 * u) * 3.1)) * v, .028), .02, 'surf')
    sheet(k, n * 2, 1, lambda u, v: (-27 + 54 * u, edge(-27 + 54 * u) + .62 + (.07 + .06 * math.sin((-27 + 54 * u) * 2.3)) * v, .034), .012, 'surf')


@prop('move_gull', yaw=-50)
def move_gull(k):
    blob(k, .15, (0, .02, 0), 'white', .72, 16, 8, (0, 0, 0))
    k.xf = Matrix.Scale(1.7, 4, (0, 1, 0))
    blob(k, .12, (0, .04, 0), 'white', .75, 14, 7)
    k.xf = Matrix.Identity(4)
    blob(k, .09, (0, -.23, .06), 'white', 1, 14, 7)
    k.lathe([(.03, 0), (.02, .08), (0, .11)], (0, -.3, .045), 'yellow', '-Y', 8)
    for s in (-1, 1):
        blob(k, .016, (s * .07, -.27, .085), 'black', 1, 6, 4)
        w = part(k, 'WingL' if s > 0 else 'WingR', (s * .08, 0, .04))
        w.extrude([(0, -.11), (s * .34, -.13), (s * .5, -.04), (s * .34, .08), (0, .13)][::s], .025, (0, 0, 0), 'satin', 'XY', .006, 1)
        w.extrude([(s * .48, -.05), (s * .8, .06), (s * .46, .03), (s * .34, .08)][::s], .02, (0, 0, 0), 'black_soft', 'XY', 0)
    k.extrude([(-.05, 0), (.05, 0), (.08, .15), (-.08, .15)], .02, (0, .2, 0), 'white', 'XY', 0)


@prop('move_crab', pitch=30)
def move_crab(k):
    """Goes sideways, along x."""
    blob(k, .2, (0, 0, .16), 'red', .6, 16, 8)
    for s in (-1, 1):
        rod(k, .014, .1, (s * .07, -.13, .27), 'red', n=6)
        blob(k, .036, (s * .07, -.13, .33), 'white', 1, 10, 5)
        blob(k, .018, (s * .07, -.16, .335), 'black', 1, 8, 4)
        rod(k, .03, .18, (s * .22, -.12, .18), 'red', 'X', 8, rot=(0, 0, -s * 34))
        k.xf = Matrix.Translation((s * .33, -.23, .2)) @ euler((0, 0, s * 20))
        for t in (-1, 1):
            k.extrude([(-.04, .02), (.04, .02), (.05, -.09), (.0, -.15), (-.03, -.08)], .06, (t * .035, 0, 0), 'orange', 'XY', .01, 1, (0, 0, t * 14))
        k.xf = Matrix.Identity(4)
    for name, off in (('LegsA', 0), ('LegsB', 1)):
        legs = part(k, name, (0, 0, .13))
        for s in (-1, 1):
            for i in range(2):
                y = -.04 + (i * 2 + (off if s > 0 else 1 - off)) * .055
                legs.box((.17, .028, .026), (s * .23, y, .01), 'red', 0, 1, (0, s * 18, 0))
                legs.box((.026, .026, .14), (s * .31, y, -.06), 'red', 0, 1, (0, -s * 12, 0))


@prop('move_boat', yaw=-10)
def move_boat(k):
    boat(k, 0, 0, 1.0)


# --------------------------------------------------------------- the moon

@prop('move_astro')
def move_astro(k):
    k.box((.4, .3, .46), (0, 0, .62), 'white', .1, 3)
    k.box((.36, .2, .44), (0, .22, .68), 'offwhite', .05, 2)
    k.box((.2, .03, .12), (0, -.155, .64), 'graphite', .01, 1)
    for i, m in enumerate(('led_red', 'signal_green', 'led_blue')):
        blob(k, .018, (-.055 + i * .055, -.175, .64), m, 1, 8, 4)
    blob(k, .24, (0, 0, 1.02), 'white', 1, 22, 12)
    k.xf = Matrix.Translation((0, -.075, 1.03)) @ Matrix.Scale(.8, 4, (0, 0, 1))
    blob(k, .195, (0, 0, 0), 'glass_amber', 1, 20, 10)
    k.xf = Matrix.Identity(4)
    k.box((.1, .02, .05), (-.14, -.16, .77), 'orange', 0)
    for name, s in (('LegL', 1), ('LegR', -1)):
        leg = part(k, name, (s * .11, 0, .42))
        rod(leg, .085, .28, (0, 0, -.14), 'white', n=12)
        leg.torus(.086, .016, (0, 0, -.12), 'grey', 'Z', 14, 5)
        leg.box((.17, .27, .12), (0, -.03, -.36), 'grey', .04, 2)
    for name, s in (('ArmL', 1), ('ArmR', -1)):
        arm = part(k, name, (s * .22, 0, .78))
        rod(arm, .07, .3, (s * .1, -.02, -.1), 'white', n=12, rot=(0, -s * 42, 0))
        blob(arm, .075, (s * .21, -.03, -.22), 'orange', 1, 10, 6)


@prop('move_ufo', pitch=6)
def move_ufo(k):
    k.lathe([(0, -.14), (.3, -.13), (.78, 0), (.8, .04), (.34, .15), (0, .16)], (0, 0, 0), 'satin', 'Z', 32)
    blob(k, .33, (0, 0, .13), 'glass_green', .85, 22, 10)
    # someone else's camera, pointed at us
    k.cyl(.12, .12, (0, 0, -.18), 'black', 'Z', .01, 18, seg=1)
    rod(k, .09, .02, (0, 0, -.245), 'glass_red', 'Z', 16)
    lamps = part(k, 'Lamps')
    for i in range(10):
        a = 2 * math.pi * i / 10
        blob(lamps, .05, (.62 * math.cos(a), .62 * math.sin(a), -.03), ('lamp_glow', 'signal_green')[i % 2], 1, 8, 5)


@prop('move_sat', yaw=-10)
def move_sat(k):
    k.box((.3, .3, .36), (0, 0, 0), 'gold', .02, 1)
    k.cyl(.1, .16, (0, 0, -.24), 'black', 'Z', .01, 16, seg=1)
    rod(k, .075, .02, (0, 0, -.33), 'glass_blue', 'Z', 14)
    for s in (-1, 1):
        rod(k, .018, .2, (s * .24, 0, 0), 'satin', 'X', 6)
        k.box((.7, .03, .32), (s * .68, 0, 0), 'satin', .006, 1)
        for i in range(4):
            k.box((.15, .036, .28), (s * (.42 + i * .17), 0, 0), 'glass_blue', 0)
    k.lathe([(0, 0), (.12, .03), (.2, .11), (.18, .11), (.1, .05), (0, .02)], (0, 0, .2), 'offwhite', 'Z', 16)


@prop('move_dust', pitch=30)
def move_dust(k):
    """A puff kicked up by a boot, or by the wind."""
    rng = random.Random(3)
    for i in range(6):
        a = 2 * math.pi * i / 6
        blob(k, rng.uniform(.09, .15), (.17 * math.cos(a), .17 * math.sin(a), .06), 'regolith_light', .7, 10, 5)
    blob(k, .15, (0, 0, .12), 'regolith_light', .8, 10, 6)


# --------------------------------------------------------------- the studio

@prop('move_plane', yaw=-60, pitch=24)
def move_plane(k):
    """A folded call sheet. Flies towards -Y."""
    bm = bmesh.new()
    nose, tail = Vector((0, -.42, 0)), Vector((0, .3, 0))
    keel = Vector((0, .28, -.13))
    for s in (-1, 1):
        wing = Vector((s * .3, .3, .06))
        a, b, c, d = (bm.verts.new(v) for v in (nose, tail + Vector((s * .02, 0, .02)), wing, keel))
        bm.faces.new((a, b, c))
        bm.faces.new((a, d, b))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.008)
    k._emit(bm, 'print_white', Matrix.Identity(4))
    k.box((.012, .3, .012), (.1, .12, .05), 'red', 0, 1, (0, 0, -16))


@prop('move_cat', yaw=-60)
def move_cat(k):
    """The studio cat. Walks towards -Y."""
    k.xf = Matrix.Translation((0, 0, .36)) @ Matrix.Scale(1.9, 4, (0, 1, 0))
    blob(k, .15, (0, 0, 0), 'fur', .95, 18, 9)
    k.xf = Matrix.Identity(4)
    for y in (-.02, .08, .18):
        k.torus(.128 - abs(y - .03) * .16, .02, (0, y, .372), 'brick_red', '-Y', 16, 5, arc=360)
    blob(k, .1, (0, -.21, .33), 'fur_light', .9, 12, 6)
    head = part(k, 'Head', (0, -.27, .46))
    blob(head, .135, (0, -.05, .05), 'fur', .92, 18, 9)
    blob(head, .06, (0, -.155, .015), 'fur_light', .75, 12, 6)
    blob(head, .018, (0, -.205, .035), 'pink', 1, 8, 4)
    for s in (-1, 1):
        head.lathe([(.055, 0), (.03, .07), (0, .12)], (s * .075, -.03, .14), 'fur', 'Z', 8, (0, s * 12, 0))
        blob(head, .026, (s * .055, -.155, .075), 'black', 1, 10, 5)
        blob(head, .008, (s * .05, -.178, .085), 'glint', 1, 6, 3)
        head.box((.15, .006, .006), (s * .12, -.17, .02), 'white', 0, 1, (0, s * 8, 0))
    for name, y, off in (('LegsA', -.17, 1), ('LegsB', .2, -1)):
        for s in (-1, 1):
            leg = part(k, f'{name}{"L" if s > 0 else "R"}', (s * .075, y, .28))
            rod(leg, .036, .25, (0, 0, -.12), 'fur', n=9)
            blob(leg, .045, (0, -.02, -.245), 'fur_light', .7, 10, 5)
    tail = part(k, 'Tail', (0, .28, .4))
    prev = Vector((0, 0, 0))
    for i in range(1, 8):
        t = i / 7
        p = Vector((0, .2 * math.sin(t * 2.2), .5 * t))
        d = p - prev
        rod(tail, .034 - .002 * i, d.length * 1.2, (p + prev) / 2, 'fur' if i < 6 else 'fur_light', n=8, rot=(-math.degrees(math.atan2(d.y, d.z)), 0, 0))
        prev = p


# --------------------------------------------------------------- behind the title

@prop('title_back', yaw=0, pitch=8)
def title_back(k):
    """A shelf of odds and ends at the back of the paper, there to be out of focus. The middle stays low, clear of the title."""
    def at(x, y=0, s=1.0, spin=0):
        k.xf = Matrix.Translation((x, y, 0)) @ euler((0, 0, spin)) @ Matrix.Scale(s, 4)
    # rolls of film, standing and lying
    for x, y, s, spin, m, cap in ((-6.1, .4, .95, 10, 'yellow', 'black'), (-4.9, -.3, .8, -20, 'green', 'white'), (6.3, .5, 1.7, 0, 'red', 'black')):
        at(x, y, s, spin)
        rod(k, .4, .9, (0, 0, .5), m, n=24)
        for z in (.05, .95):
            rod(k, .43, .1, (0, 0, z), cap, n=24)
        rod(k, .16, .16, (0, 0, 1.06), cap, n=16)
        k.box((.6, .03, .62), (.6, -.3, .5), 'film', 0)
    # a tower of books and boxes
    at(3.9, .3, 1.15, 8)
    for i, (w, d, h, m) in enumerate(((1.7, 1.1, .3, 'brick_blue'), (1.5, 1.0, .24, 'brick_cream'), (1.6, 1.0, .34, 'red'), (1.2, .9, .26, 'shop_teal'))):
        z = sum((.3, .24, .34, .26)[:i]) + h / 2
        k.box((w, d, h), (.06 * (-1) ** i, 0, z), m, .03, 1, (0, 0, (-1) ** i * 5))
    rod(k, .3, .5, (0, 0, 1.42), 'black', n=22)
    rod(k, .24, .03, (0, 0, 1.68), 'glass_purple', n=20)
    # two lamps on stands
    for x, y, h, aim in ((-7.4, .2, 3.4, 24), (8.0, .4, 3.7, -24)):
        at(x, y)
        for a in range(3):
            c = math.radians(90 + a * 120)
            rod(k, .035, 1.2, (.32 * math.cos(c), .32 * math.sin(c), .45), 'graphite', n=6, rot=(-34 * math.sin(c), 34 * math.cos(c), 0))
        rod(k, .045, h, (0, 0, h / 2), 'graphite', n=8)
        k.xf = k.xf @ Matrix.Translation((0, 0, h)) @ euler((-14, 0, aim))
        k.lathe([(0, .3), (.2, .3), (.62, -.2), (.58, -.2), (.16, .24), (0, .24)], (0, 0, 0), 'black', '-Y', 24, (0, 0, 180))
        blob(k, .24, (0, -.12, 0), 'bulb', 1, 16, 8)
    # fairy lights, hanging in two curves beside the title
    for i in range(13):
        t = i / 12
        x = -.6 + 9.4 * t
        z = 4.3 - .95 * math.sin(math.pi * ((t * 2) % 1))
        k.xf = Matrix.Translation((x, .9, z))
        blob(k, .12, (0, 0, 0), 'bulb', 1.2, 10, 6)
    k.xf = Matrix.Identity(4)


# --------------------------------------------------------------- winning a run

@prop('table_stand', yaw=-20, pitch=18)
def table_stand(k):
    """A turntable for product shots. The disc turns; its top is the ground the camera stands on."""
    k.cyl(1.34, .2, (0, 0, -.3), 'black', bevel=.04, n=56, seg=3)
    k.torus(1.335, .018, (0, 0, -.25), 'gold', n=56, k=8)
    k.box((.62, .16, .13), (0, -1.33, -.3), 'black', .03, 2)
    k.box((.3, .02, .07), (-.1, -1.415, -.3), 'glass_amber', .005, 1)
    k.cyl(.04, .05, (.2, -1.43, -.3), 'red', '-Y', .008, 16, seg=1)
    disc = part(k, 'Disc')
    disc.cyl(1.24, .15, (0, 0, -.115), 'white', bevel=.03, n=64, seg=3)
    disc.cyl(1.1, .012, (0, 0, -.036), 'offwhite', bevel=.004, n=64, seg=1)
    disc.cyl(.97, .02, (0, 0, -.034), 'rubber', bevel=.004, n=64, seg=1)
    # a mark for every ten degrees, and a longer one for every thirty
    for i in range(36):
        a = 2 * math.pi * i / 36
        long = i % 3 == 0
        disc.box((.018 if long else .011, .1 if long else .055, .006), (1.165 * math.sin(a), -1.165 * math.cos(a), -.038), 'red' if i == 0 else 'black', 0, 1, (0, 0, math.degrees(a)))


@prop('table_frame', yaw=-20, pitch=38)
def table_frame(k):
    """The focus frame that marks a place on the table when playing with the keyboard."""
    for sx in (-1, 1):
        for sy in (-1, 1):
            # white on black, so that it stands out on paper of any colour
            k.box((.46, .19, .06), (sx * .655, sy * .8, .04), 'black', .025, 2)
            k.box((.19, .46, .06), (sx * .8, sy * .655, .04), 'black', .025, 2)
            k.box((.36, .1, .09), (sx * .665, sy * .8, .07), 'focus', .025, 2)
            k.box((.1, .36, .09), (sx * .8, sy * .665, .07), 'focus', .025, 2)


@prop('win_podium', yaw=-16, pitch=16)
def win_podium(k):
    """Two steps for the team: the front row on the low one, the back row on the high one. Origin at the middle of the front edge."""
    for w, d, z, h in ((8.6, 5.6, 0, .4), (7.4, 2.7, .4, .55)):
        y = 5.6 - d / 2 if z else d / 2
        k.box((w, d, h), (0, y, z + h / 2), 'white', .05, 2)
        k.box((w + .06, d + .06, .08), (0, y, z + h - .11), 'gold', .02, 1)
        k.box((w - .5, .02, h - .2), (0, y - d / 2 - .01, z + h / 2 - .08), 'brick_cream', 0)
    # the carpet comes down over the steps
    k.box((2.3, 2.7, .03), (0, 4.25, .965), 'carpet', 0)
    k.box((2.3, .06, .57), (0, 2.86, .69), 'carpet', 0)
    k.box((2.3, 2.9, .03), (0, 1.45, .415), 'carpet', 0)
    k.box((2.3, .06, .42), (0, -.05, .22), 'carpet', 0)
    k.box((2.3, 5.4, .03), (0, -2.7, .02), 'carpet', 0)
    for s in (-1, 1):
        k.box((.07, 5.4, .034), (s * 1.06, -2.7, .022), 'gold', 0)
        # rope and posts beside the carpet
        for y in (-.9, -2.7, -4.5):
            rod(k, .16, .05, (s * 1.7, y, .03), 'gold', n=18)
            rod(k, .04, .8, (s * 1.7, y, .42), 'gold', n=10)
            blob(k, .08, (s * 1.7, y, .86), 'gold', 1, 12, 6)
        for y0 in (-.9, -2.7):
            pts = [Vector((s * 1.7, y0 - 1.8 * i / 8, .76 - .3 * math.sin(math.pi * i / 8))) for i in range(9)]
            for a, b in zip(pts, pts[1:]):
                d = b - a
                rod(k, .045, d.length * 1.1, (a + b) / 2, 'red', n=8, rot=(-math.degrees(math.atan2(d.y, d.z)), 0, 0))


@prop('win_cup', yaw=-20, pitch=10)
def win_cup(k):
    """A golden camera on a cup. It is as tall as two cameras."""
    k.cyl(.42, .22, (0, 0, .11), 'black', n=30, bevel=.03, seg=2)
    k.box((.44, .02, .1), (0, -.42, .11), 'trophy', .005, 1)
    k.lathe([(0, .2), (.34, .2), (.3, .27), (.1, .36), (.075, .5), (.12, .56), (.09, .6), (.24, .68), (.44, .9), (.52, 1.2), (.55, 1.22), (.52, 1.25), (.46, 1.22), (.38, .94), (0, .74)],
            (0, 0, 0), 'trophy', 'Z', 36)
    for s in (-1, 1):
        k.torus(.21, .038, (s * .55, 0, 1.0), 'trophy', '-Y', 20, 8)
    # the camera on top
    k.xf = Matrix.Translation((0, 0, 1.24))
    rod(k, .4, .05, (0, 0, -.02), 'trophy', n=28)
    k.box((.82, .34, .5), (0, 0, .28), 'trophy', .06, 3)
    k.extrude([(-.17, 0), (.17, 0), (.12, .15), (-.12, .15)], .26, (0, 0, .52), 'trophy', 'XZ', .02, 2)
    k.box((.84, .345, .06), (0, 0, .42), 'satin', .01, 1)
    k.cyl(.21, .2, (0, -.26, .26), 'trophy', '-Y', .02, 28, seg=1)
    k.knurl(.225, .07, (0, -.3, .26), 'trophy', '-Y', 20, .012)
    low_glass(k, (0, -.365, .26), .165, 'glass_amber')
    rod(k, .05, .06, (.27, 0, .55), 'red', n=14)
    rod(k, .07, .06, (-.27, 0, .55), 'satin', n=14)
    k.xf = Matrix.Identity(4)


@prop('win_cannon', yaw=-30)
def win_cannon(k):
    """Fires confetti, up and towards +x."""
    k.box((.7, .6, .1), (0, 0, .05), 'graphite', .02, 1)
    for s in (-1, 1):
        k.extrude([(-.26, .08), (.26, .08), (.06, .5), (-.06, .5)], .06, (0, s * .24, 0), 'red', 'XZ', .01, 1)
    k.xf = Matrix.Translation((0, 0, .46)) @ euler((0, 28, 0))
    k.lathe([(0, -.32), (.19, -.3), (.2, -.1), (.17, .42), (.22, .46), (.22, .54), (.16, .54), (.13, .1), (0, .08)], (0, 0, 0), ['yellow', 'black'], 'Z', 22,
            mat_ids=[0, 0, 0, 0, 0, 0, 1, 1])
    for z in (-.12, .2):
        k.torus(.19, .018, (0, 0, z), 'red', 'Z', 20, 5)
    k.xf = Matrix.Identity(4)


# --------------------------------------------------------------- output

def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    preview = '--preview' in args
    for id_ in [a for a in args if not a.startswith('--')] or list(PROPS):
        fn, yaw, pitch = PROPS[id_]
        lib.reset()
        k = Kit()
        fn(k)
        parts = [k.join('Kit')]
        for name, (kit, at) in k.extra.items():
            ob = kit.join(name)
            ob.location = at
            parts.append(ob)
        bpy.context.view_layer.update()
        lib.export_glb(os.path.join(ROOT, 'blender', 'models', id_ + '.glb'), parts)
        if preview:
            out = os.path.join(ROOT, 'blender', 'preview')
            os.makedirs(out, exist_ok=True)
            lib.frame_and_render(lib.setup_studio(256), parts, os.path.join(out, f'{id_}.webp'), yaw=yaw, pitch=pitch)
        print(f'BUILT {id_:14s} tris={extras.triangles(parts):5d}')


if __name__ == '__main__':
    main()
