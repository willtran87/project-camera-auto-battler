"""Builds the fourteen rival photographers who stand behind the table: blender/models/rival_<id>.glb

blender -b -P blender/build_people.py -- [--preview] [ids...]

A peg doll about as tall as one and a half cameras, facing -Y like they do. Kit is the body with its legs;
Head, ArmL and ArmR are nodes of their own, with their origins at the neck and the shoulders. The arms hang
down when nothing turns them.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402

import extras  # noqa: E402
import lib  # noqa: E402
from extras import blob, low_glass, rod  # noqa: E402
from lib import Kit, ROOT  # noqa: E402

lib.PALETTE.update({
    'hair_red': ('#b8431f', 0.0, 0.85, {}),
    'hair_grey': ('#c9c6c2', 0.0, 0.85, {}),
    'hair_dark': ('#241c1a', 0.0, 0.8, {}),
    'hair_brown': ('#5a3622', 0.0, 0.85, {}),
    'cardigan': ('#6fb7a2', 0.0, 0.9, {}),
    'shirt_grey': ('#8d97a3', 0.0, 0.9, {}),
    'tailcoat': ('#20222c', 0.0, 0.75, {}),
    'tweed': ('#8a7350', 0.0, 0.95, {}),
    'denim': ('#3b5a86', 0.0, 0.9, {}),
    'lipstick': ('#c22f45', 0.0, 0.45, {}),
})

PEOPLE = {}


def rival(id_):
    def deco(fn):
        PEOPLE[id_] = fn
        return fn
    return deco


def part(k, name, at):
    kit = Kit()
    k.extra[name] = (kit, at)
    return kit


# --------------------------------------------------------------- the body everybody shares

HIP, NECK, SHOULDER = .46, 1.12, 1.0


def body(k, coat, legs='graphite', shoes='black', skin='skin', wide=1.0, sleeve=None, hand=None, belly=0.0, skirt=False):
    """Legs, coat and arms. Returns the head to dress, and the arms in case they hold something."""
    w = .29 * wide
    if skirt:
        k.lathe([(0, .22), (w * 1.5, .22), (w * 1.18, .6), (w * .96, .82), (0, .84)], (0, 0, 0), coat, 'Z', 22)
    else:
        k.lathe([(0, HIP - .06), (w * .9, HIP - .06), (w, HIP), (w * 1.02, HIP + .12), (0, HIP + .16)], (0, 0, 0), legs, 'Z', 20)
    k.lathe([(0, HIP), (w * 1.06, HIP + .02), (w * (1.08 + belly), HIP + .2), (w * .94, .84), (w * .72, 1.02), (.1, NECK), (0, NECK + .01)], (0, 0, 0), coat, 'Z', 22)
    rod(k, .078, .1, (0, 0, NECK + .02), skin, n=12)
    for s in (-1, 1):
        rod(k, .088, HIP, (s * w * .5, 0, HIP / 2), skin if skirt else legs, n=12, r2=.1)
        k.box((.17, .3, .11), (s * w * .52, -.055, .055), shoes, .045, 2)
    arms = []
    for name, s in (('ArmL', 1), ('ArmR', -1)):
        arm = part(k, name, (s * w * .86, 0, SHOULDER))
        blob(arm, .098, (0, 0, 0), sleeve or coat, 1, 12, 6)
        rod(arm, .084, .4, (s * .035, -.01, -.19), sleeve or coat, n=10, r2=.092, rot=(-4, -s * 10, 0))
        blob(arm, .076, (s * .075, -.02, -.44), hand or skin, 1.1, 12, 6)
        arms.append(arm)
    head = part(k, 'Head', (0, 0, NECK + .05))
    blob(head, .235, (0, 0, .2), skin, 1.04, 22, 12)
    for s in (-1, 1):
        blob(head, .032, (s * .083, -.212, .225), 'black', 1.15, 10, 6)
        blob(head, .01, (s * .083 - .012, -.242, .24), 'glint', 1, 6, 4)
        blob(head, .045, (s * .232, .0, .2), skin, 1, 10, 6)
    blob(head, .034, (0, -.238, .165), skin, .9, 10, 6)
    return head, arms


def brows(h, m, tilt=0, z=.3):
    for s in (-1, 1):
        h.box((.085, .022, .02), (s * .085, -.212, z), m, .006, 1, (0, s * tilt, 0))


def smile(h, w=.1, m='black', z=.1):
    n = 6
    for i in range(n):
        a, b = (math.pi * (1 + (i + t) / n) for t in (0, 1))
        x0, z0, x1, z1 = w / 2 * math.cos(a), .03 * math.sin(a), w / 2 * math.cos(b), .03 * math.sin(b)
        h.box((math.hypot(x1 - x0, z1 - z0) * 1.2, .014, .014), ((x0 + x1) / 2, -.222, z + (z0 + z1) / 2), m, 0, 1, (0, -math.degrees(math.atan2(z1 - z0, x1 - x0)), 0))


def moustache(h, m, w=.17, droop=16):
    for s in (-1, 1):
        h.box((w / 2, .035, .036), (s * w * .24, -.235, .115), m, .014, 2, (0, s * droop, 0))


def glasses(h, m='black', r=.066, lens=None, z=.225):
    for s in (-1, 1):
        h.torus(r, .011, (s * .085, -.238, z), m, '-Y', 20, 6)
        if lens:
            h.cyl(r, .01, (s * .085, -.236, z), lens, '-Y', 0, 18)
        h.box((.012, .22, .014), (s * .2, -.12, z + .01), m, 0, 1, (0, 0, s * 24))
    h.box((.04, .012, .014), (0, -.246, z), m, 0)


def cap_hair(h, m, back=.02, low=.17):
    """Short hair that follows the skull, open at the face."""
    h.lathe([(.246, low - .02), (.25, .22), (.236, .33), (.17, .425), (0, .462)], (0, .024 + back, 0), m, 'Z', 22, (-14, 0, 0))


def camera(k, m='black', trim='satin', glass='glass_blue', z=.7, s=1.0):
    """What hangs on their chest."""
    for side in (-1, 1):
        k.box((.022, .02, .42), (side * .13, -.225 - .02, z + .23), 'red', 0, 1, (-20, side * -18, 0))
    y = -.36
    k.box((.27 * s, .12 * s, .17 * s), (0, y, z), m, .02, 2)
    k.box((.275 * s, .125 * s, .035 * s), (0, y, z + .068 * s), trim, .006, 1)
    k.box((.09 * s, .1 * s, .05 * s), (0, y, z + .105 * s), trim, .01, 1)
    k.cyl(.068 * s, .09 * s, (0, y - .1 * s, z), 'graphite', '-Y', .01, 18, seg=1)
    low_glass(k, (0, y - .147 * s, z), .05 * s, glass)


# --------------------------------------------------------------- the rivals

@rival('brenda')
def brenda(k):
    h, _ = body(k, 'cardigan', 'print_photo', 'pink', wide=1.05, skirt=True)
    # a cloud of curls, as soft as everything behind her subjects
    for x, y, z, r in ((0, .08, .42, .2), (-.17, .06, .36, .16), (.17, .06, .36, .16), (-.25, .06, .2, .15), (.25, .06, .2, .15), (0, .2, .28, .2), (-.18, .16, .08, .14), (.18, .16, .08, .14), (-.09, -.1, .43, .11), (.09, -.1, .43, .11)):
        blob(h, r, (x, y, z), 'hair_red', .95, 12, 7)
    glasses(h, 'gold', .078, 'shard')
    smile(h, .1, 'lipstick')
    # a scarf of out-of-focus lights
    k.torus(.17, .062, (0, 0, NECK - .03), 'pink', 'Z', 20, 8)
    for i, c in enumerate(('yellow', 'orange', 'mint', 'white', 'yellow', 'blue')):
        a = math.radians(200 + i * 28)
        blob(k, .036, (.205 * math.cos(a), .205 * math.sin(a), NECK - .02 + .02 * (i % 2)), c, 1, 8, 5)
    k.box((.13, .05, .42), (.16, -.24, .86), 'pink', .02, 1, (-8, 6, 0))
    camera(k, 'graphite', 'satin', 'glass_purple', .68, 1.15)


@rival('pete')
def pete(k):
    h, _ = body(k, 'shirt_grey', 'graphite', 'black', wide=.82)
    cap_hair(h, 'hair_brown')
    h.box((.3, .06, .05), (0, -.17, .38), 'hair_brown', .02, 2)
    glasses(h, 'black', .07, 'shard')
    brows(h, 'hair_brown', -8, .315)
    h.box((.08, .014, .014), (0, -.226, .085), 'black', 0)
    # a loupe on a headband, for looking closer than anybody asked
    h.torus(.245, .02, (0, .01, .335), 'black', 'Z', 26, 6, (-10, 0, 0))
    h.cyl(.07, .12, (.1, -.27, .41), 'chrome', '-Y', .012, 20, seg=1)
    low_glass(h, (.1, -.332, .41), .054, 'glass_green')
    k.extrude([(-.035, .2), (.035, .2), (.055, -.16), (0, -.24), (-.055, -.16)], .02, (0, -.262, .86), 'blue', 'XZ', .004, 1)
    k.box((.1, .03, .12), (-.12, -.25, .86), 'white', .008, 1)
    for i, c in enumerate(('red', 'blue', 'black')):
        rod(k, .009, .1, (-.148 + i * .027, -.262, .93), c, n=6)
    camera(k, 'black', 'orange', 'glass_blue', .62)


@rival('gus')
def gus(k):
    h, _ = body(k, 'orange', 'khaki', 'wood', 'skin_mid', wide=1.12, belly=.1)
    # palm-tree shirt
    for x, z, t in ((-.17, .72, 20), (.19, .8, -30), (-.06, .56, 60), (.2, .58, 10), (-.2, .92, -10)):
        for a in (-40, 0, 40):
            k.box((.03, .02, .1), (x + .02 * a / 40, -.31 + abs(x) * .24, z), 'palm_leaf', 0, 1, (0, a + t, 0))
    h.lathe([(0, .0), (.42, -.03), (.43, 0), (.23, .06), (.22, .18), (.13, .235), (0, .23)], (0, .0, .32), 'straw', 'Z', 26, (-8, 0, 0))
    h.torus(.23, .022, (0, .0, .395), 'red', 'Z', 24, 6, (-8, 0, 0))
    cap_hair(h, 'hair_grey', .02, .12)
    moustache(h, 'hair_grey', .24, 12)
    brows(h, 'hair_grey', -4)
    k.torus(.19, .03, (0, -.02, NECK - .06), 'offwhite', 'Z', 18, 6)
    camera(k, 'black', 'satin', 'glass_amber', .72)


@rival('dot')
def dot(k):
    h, (_, right) = body(k, 'hair_dark', 'graphite', 'black', 'skin', wide=.95, hand='orange')
    # a rubber apron
    k.extrude([(-.23, .3), (.23, .3), (.24, .72), (.12, .98), (-.12, .98), (-.24, .72)], .04, (0, -.3, 0), 'red', 'XZ', .012, 1)
    k.box((.2, .03, .12), (0, -.33, .56), 'crowd_red', .01, 1)
    k.text('DARK', .085, (0, -.325, .78), 'ink', f='wide', spacing=.86, depth=.003)
    # a bob, cut with a ruler
    h.lathe([(.27, .02), (.285, .12), (.27, .3), (.19, .43), (0, .475)], (0, .03, 0), 'hair_dark', 'Z', 24)
    h.box((.4, .1, .3), (0, -.215, .18), 'skin', .06, 3)
    h.box((.4, .06, .1), (0, -.235, .345), 'hair_dark', .02, 2)
    for s in (-1, 1):
        blob(h, .032, (s * .083, -.262, .225), 'black', 1.15, 10, 6)
        blob(h, .01, (s * .083 - .012, -.292, .24), 'glint', 1, 6, 4)
    h.box((.075, .02, .024), (0, -.266, .1), 'lipstick', .01, 2)
    # tongs
    for s in (-1, 1):
        right.box((.022, .02, .34), (-.08 + s * .025, -.06, -.58), 'chrome', .006, 1, (0, s * 5, 0))
    k.box((.13, .09, .13), (.0, -.35, .4), 'led_red', .02, 1)


@rival('iso')
def iso(k):
    h, (left, _) = body(k, 'tailcoat', 'tailcoat', 'gloss', 'skin', wide=1.0, hand='white', belly=.06)
    k.extrude([(-.09, NECK - .06), (.09, NECK - .06), (.12, .62), (0, .54), (-.12, .62)], .04, (0, -.29, 0), 'white', 'XZ', .01, 1)
    for s in (-1, 1):
        k.extrude([(0, 0), (s * .1, .045), (s * .1, -.045)][::s], .03, (0, -.32, NECK - .08), 'red', 'XZ', .006, 1)
    for z in (.88, .77, .66):
        blob(k, .018, (0, -.32, z), 'gold', 1, 8, 5)
    k.box((.32, .02, .07), (.0, -.3, .96), 'yellow', .004, 1, (0, 34, 0))
    # top hat, monocle, and a moustache with a noise floor of zero
    h.lathe([(0, 0), (.33, 0), (.335, .03), (.215, .04), (.2, .36), (.22, .42), (0, .42)], (0, .0, .34), 'gloss', 'Z', 28, (-5, 0, 0))
    h.torus(.212, .024, (0, .0, .405), 'yellow', 'Z', 26, 6, (-5, 0, 0))
    h.torus(.075, .012, (.085, -.24, .225), 'gold', '-Y', 22, 6)
    h.cyl(.072, .008, (.085, -.238, .225), 'shard', '-Y', 0, 20)
    rod(h, .005, .3, (.18, -.2, .09), 'gold', n=5, rot=(20, -18, 0))
    cap_hair(h, 'hair_dark', .02, .1)
    moustache(h, 'hair_dark', .26, -14)
    brows(h, 'hair_dark', -10, .31)
    rod(left, .022, .82, (.09, -.04, -.62), 'wood', n=8)
    blob(left, .05, (.09, -.04, -.2), 'gold', 1, 10, 6)


@rival('sid')
def sid(k):
    h, (left, _) = body(k, 'blue', 'denim', 'white', 'skin_mid', wide=.95)
    k.extrude([(-.13, .5), (.13, .5), (.16, .64), (-.16, .64)], .05, (0, -.29, 0), 'crowd_blue', 'XZ', .015, 1)
    k.lathe([(.12, 0), (.25, .02), (.24, .12), (.13, .1)], (0, .05, NECK - .08), 'blue', 'Z', 18)
    for s in (-1, 1):
        rod(k, .01, .2, (s * .05, -.27, .94), 'white', n=6, rot=(-8, 0, 0))
    k.text('#ME', .12, (0, -.312, .78), 'ink', f='wide', spacing=.86, depth=.003)
    # cap the wrong way round, sunglasses the right way round
    h.lathe([(.252, 0), (.25, .1), (.18, .2), (0, .235)], (0, .01, .25), 'red', 'Z', 24)
    h.extrude([(-.17, 0), (.17, 0), (.12, .2), (-.12, .2)], .03, (0, .2, .27), 'red', 'XY', .01, 1)
    h.box((.17, .04, .08), (0, -.235, .315), 'hair_dark', .02, 2, (0, 0, 0))
    for s in (-1, 1):
        h.box((.15, .035, .095), (s * .086, -.232, .222), 'gloss', .03, 3)
    h.box((.05, .03, .02), (0, -.244, .24), 'gloss', 0)
    smile(h, .16, 'white', .115)
    # the stick, with him at the other end of it
    rod(left, .02, 1.0, (.13, -.36, -.12), 'chrome', n=8, rot=(56, 0, 8))
    left.box((.19, .03, .3), (.2, -.8, .2), 'black', .02, 2, (12, 0, 8))
    left.box((.16, .01, .26), (.202, -.782, .204), 'screen', .008, 1, (12, 0, 8))


@rival('flash')
def flash(k):
    h, (left, _) = body(k, 'pink', 'offwhite', 'crowd_plum', 'skin', wide=1.2, belly=.08, skirt=True)
    for i, c in enumerate(('red', 'orange', 'yellow', 'green', 'blue')):
        k.torus(.392 - i * .012, .017, (0, 0, .32 + i * .04), c, 'Z', 28, 5)
    # a beehive, pearls, and glasses with wings
    for z, r in ((.36, .23), (.47, .2), (.57, .16), (.65, .1)):
        h.torus(r * .62, r * .5, (0, .05, z), 'hair_grey', 'Z', 20, 8)
    blob(h, .13, (0, .05, .69), 'hair_grey', .7, 14, 7)
    cap_hair(h, 'hair_grey', .02, .14)
    glasses(h, 'red', .07, 'shard')
    for s in (-1, 1):
        h.extrude([(s * .13, .02), (s * .21, .09), (s * .15, -.02)][::s], .014, (0, -.24, .25), 'red', 'XZ', 0)
    smile(h, .12, 'lipstick', .11)
    for i in range(13):
        a = math.radians(196 + i * 12.3)
        blob(k, .024, (.2 * math.cos(a), .235 * math.sin(a), NECK - .09 - .06 * math.sin(math.pi * i / 12)), 'print_white', 1, 8, 5)
    left.box((.3, .13, .22), (.1, -.02, -.66), 'crowd_plum', .04, 2)
    left.torus(.09, .014, (.1, -.02, -.53), 'gold', '-Y', 16, 6)
    # prints, for everybody
    for i in range(3):
        k.box((.16, .012, .19), (-.16 + i * .05, -.4 - i * .012, .64 + i * .02), 'print_white', .003, 1, (0, -14 + i * 12, 0))
        k.box((.125, .01, .125), (-.16 + i * .05, -.408 - i * .012, .665 + i * .02), ('print_photo', 'print_sun', 'mint')[i], 0, 1, (0, -14 + i * 12, 0))


@rival('rodrigo')
def rodrigo(k):
    h, (_, right) = body(k, 'hair_dark', 'hair_dark', 'black', 'skin_mid', wide=1.02)
    k.torus(.115, .035, (0, 0, NECK + .02), 'hair_dark', 'Z', 18, 7)
    # beret, beard, and a scarf thrown over the shoulder for the edit
    h.lathe([(.18, 0), (.29, .05), (.27, .12), (.12, .165), (0, .17)], (.05, .02, .355), 'red', 'Z', 24, (-6, 10, 0))
    rod(h, .014, .06, (.08, .02, .55), 'red', n=6)
    cap_hair(h, 'hair_dark', .02, .12)
    h.lathe([(0, -.05), (.1, -.03), (.19, .06), (.2, .13), (.12, .1), (0, .1)], (0, -.07, .0), 'hair_dark', 'Z', 18)
    moustache(h, 'hair_dark', .17, 10)
    brows(h, 'hair_dark', 14, .3)
    k.torus(.185, .055, (0, -.01, NECK - .07), 'crowd_red', 'Z', 20, 7)
    k.box((.14, .05, .5), (-.17, -.25, .82), 'crowd_red', .02, 1, (-7, -7, 0))
    for i in range(4):
        k.box((.022, .05, .06), (-.22 + i * .034, -.296, .55), 'crowd_red', 0)
    right.lathe([(.05, 0), (.06, .1), (.15, .36), (.17, .37), (.15, .38), (.05, .14), (0, .12)], (-.08, -.06, -.44), 'red', '-Y', 20)
    right.lathe([(.16, .365), (.172, .375), (.16, .385)], (-.08, -.06, -.44), 'white', '-Y', 20)


@rival('len')
def len_(k):
    h, _ = body(k, 'coat', 'wood', 'wood', 'skin', wide=1.0)
    for s in (-1, 1):
        k.extrude([(0, NECK - .1), (s * .15, NECK - .02), (s * .17, .86), (s * .04, .72)][::s], .03, (0, -.275, 0), 'tweed', 'XZ', .01, 1)
    k.box((.6, .56, .055), (0, 0, .62), 'tweed', .02, 1)
    k.box((.09, .04, .08), (0, -.32, .62), 'gold', .012, 1)
    # a lens cap for a hat, which explains a lot
    h.cyl(.32, .1, (0, .0, .43), 'black', n=34, bevel=.02)
    h.knurl(.325, .045, (0, .0, .43), 'black', 'Z', 40, .012)
    h.text('LEEKA', .12, (0, -.0, .482), 'ink', 'top', 'wide', spacing=.86, depth=.003)
    for s in (-1, 1):
        h.box((.06, .05, .05), (s * .29, 0, .45), 'graphite', .012, 1)
    cap_hair(h, 'hair_brown', .02, .13)
    brows(h, 'hair_brown', -16, .315)
    smile(h, .08, 'black', .1)
    k.torus(.02, .005, (0, -.3, .9), 'gold', '-Y', 10, 5)
    camera(k, 'black', 'chrome', 'glass_core', .78)
    k.cyl(.075, .03, (0, -.5, .78), 'black', '-Y', .006, 20, seg=1)


@rival('mildred')
def mildred(k):
    h, _ = body(k, 'silver_blue', 'offwhite', 'tailcoat', 'skin_dark', wide=1.02, skirt=True)
    # silver hair set in a perfect square format
    h.box((.52, .44, .3), (0, .05, .35), 'hair_grey', .1, 4)
    for s in (-1, 1):
        h.box((.1, .3, .26), (s * .235, .04, .15), 'hair_grey', .045, 3)
    brows(h, 'hair_grey', -5, .305)
    h.box((.08, .02, .026), (0, -.234, .1), 'lipstick', .01, 2)
    for s in (-1, 1):
        blob(h, .03, (s * .245, -.03, .115), 'gold', 1, 10, 6)
    k.torus(.15, .02, (0, -.01, NECK - .03), 'gold', 'Z', 20, 6)
    k.extrude([(-.14, NECK - .06), (.14, NECK - .06), (0, .8)], .03, (0, -.265, 0), 'white', 'XZ', .008, 1)
    # her camera is a cube, and it is held at the waist
    for s in (-1, 1):
        k.box((.022, .02, .36), (s * .14, -.26, .82), 'black', 0, 1, (-14, s * -12, 0))
    k.box((.26, .28, .24), (0, -.42, .6), 'black', .02, 2)
    k.box((.265, .285, .04), (0, -.42, .68), 'chrome', .006, 1)
    k.box((.2, .2, .1), (0, -.42, .77), 'black', .015, 1)
    k.cyl(.095, .12, (0, -.6, .6), 'graphite', '-Y', .01, 20, seg=1)
    low_glass(k, (0, -.665, .6), .07, 'glass_blue')


@rival('tina')
def tina(k):
    h, _ = body(k, 'khaki', 'denim', 'wood', 'skin', wide=.98, sleeve='offwhite')
    for s in (-1, 1):
        for z in (.6, .82):
            k.box((.15, .05, .13), (s * .155, -.272, z), 'khaki_dark', .015, 1)
            k.box((.16, .055, .04), (s * .155, -.276, z + .055), 'khaki', .01, 1)
    k.box((.02, .05, .5), (0, -.3, .76), 'gold', 0)
    cap_hair(h, 'hair_fair', .02, .15)
    h.lathe([(0, 0), (.07, .04), (.095, .2), (.05, .4), (0, .45)], (0, .3, .42), 'hair_fair', 'Z', 14, (150, 0, 0))
    h.torus(.06, .02, (0, .25, .38), 'orange', '-Y', 14, 6)
    h.lathe([(.255, 0), (.25, .09), (.18, .185), (0, .22)], (0, .01, .27), 'orange', 'Z', 24)
    h.extrude([(-.16, 0), (.16, 0), (.12, -.2), (-.12, -.2)], .03, (0, -.21, .28), 'orange', 'XY', .01, 1)
    brows(h, 'hair_fair', 4)
    smile(h, .11)
    # three legs of her own and three more on her back
    for i, x in enumerate((-.09, 0, .09)):
        k.cyl(.042, 1.3, (x + .1, .33, .92), 'black', n=12, bevel=.01, seg=1, rot=(0, 16, 0))
        k.cyl(.05, .07, (x + .1 - .06, .33, .7), 'red', n=12, bevel=.008, seg=1, rot=(0, 16, 0))
    k.box((.3, .14, .1), (.3, .33, 1.56), 'graphite', .02, 1, (0, 16, 0))
    k.cyl(.07, .16, (.33, .33, 1.68), 'red', 'X', n=14, bevel=.01, seg=1)
    camera(k, 'graphite', 'blue', 'glass_blue', .7)


@rival('bob')
def bob(k):
    h, (_, right) = body(k, 'shirt_grey', 'cloth', 'pink', 'skin', wide=1.1, belly=.1)
    # smart above the table, slippers and pyjamas below it
    k.box((.02, .04, .5), (0, -.32, .78), 'white', 0)
    k.extrude([(-.03, .16), (.03, .16), (.05, -.16), (0, -.22), (-.05, -.16)], .02, (0, -.335, .86), 'crowd_teal', 'XZ', .004, 1)
    for i in range(6):
        a = math.radians(i * 60)
        k.box((.022, .02, .05), (.0 + .2 * 0 + .15 + .055 * math.sin(a), -.29, .92 + .055 * math.cos(a)), ('led_blue', 'white', 'white', 'satin', 'satin', 'satin')[i], 0, 1, (0, math.degrees(a), 0))
    cap_hair(h, 'hair_brown', .05, .16)
    for s in (-1, 1):
        h.cyl(.085, .07, (s * .262, .0, .21), 'black', 'X', .02, 18, seg=1)
        h.cyl(.06, .02, (s * .3, .0, .21), 'led_blue', 'X', .004, 16, seg=1)
    h.torus(.275, .022, (0, .0, .21), 'black', '-Y', 26, 6, (0, 0, 0), 180)
    h.box((.018, .22, .018), (.25, -.14, .12), 'black', 0, 1, (0, 0, 26))
    blob(h, .032, (.19, -.25, .11), 'black', 1, 10, 6)
    glasses(h, 'graphite', .062, 'shard')
    h.box((.05, .02, .05), (0, -.23, .095), 'black', .02, 2)
    right.cyl(.075, .14, (-.09, -.06, -.5), 'offwhite', n=16, bevel=.01, seg=1)
    right.cyl(.062, .02, (-.09, -.06, -.428), 'wood', n=14, bevel=0)
    right.torus(.042, .012, (-.175, -.06, -.5), 'offwhite', '-Y', 14, 5)


@rival('dave')
def dave(k):
    h, (left, _) = body(k, 'yellow', 'crowd_red', 'offwhite', 'skin', wide=1.2, belly=.18)
    k.box((.34, .04, .2), (0, -.4, .74), 'red', .01, 1)
    k.text('9 QUID', .105, (0, -.424, .74), 'yellow', f='wide', spacing=.82, depth=.003)
    k.torus(.335, .03, (0, 0, .5), 'black', 'Z', 24, 6)
    # nothing on top but a sun visor
    h.torus(.243, .032, (0, 0, .3), 'green', 'Z', 26, 7, (-6, 0, 0))
    h.extrude([(-.2, 0), (.2, 0), (.14, -.22), (-.14, -.22)], .022, (0, -.2, .31), 'signal_green', 'XY', .008, 1)
    for s in (-1, 1):
        blob(h, .07, (s * .22, .08, .17), 'hair_brown', 1.1, 10, 6)
    brows(h, 'hair_brown', -8, .285)
    smile(h, .15, 'black', .12)
    # a string of cardboard cameras
    for i in range(3):
        a = -.5 + i * .5
        k.box((.17, .08, .12), (a * .5, -.42 - .03 * (i == 1), .55 - .03 * (i == 1)), ('yellow', 'green', 'blue')[i], .01, 1, (0, a * -20, 0))
        k.cyl(.034, .03, (a * .5, -.475 - .03 * (i == 1), .55 - .03 * (i == 1)), 'black', '-Y', .004, 14, seg=1)
    left.box((.2, .1, .14), (.09, -.05, -.55), 'yellow', .01, 1)
    left.box((.205, .105, .05), (.09, -.05, -.56), 'red', 0)
    left.cyl(.04, .04, (.09, -.11, -.55), 'black', '-Y', .004, 14, seg=1)


@rival('faye')
def faye(k):
    h, (left, right) = body(k, 'leather_plain', 'khaki', 'black', 'skin_dark', wide=.94)
    # a sheepskin collar and a white scarf in a wind nobody else can feel
    k.torus(.17, .07, (0, .01, NECK - .05), 'print_white', 'Z', 20, 7)
    for i in range(5):
        k.box((.17, .035, .11), (.2 + i * .13, .16, 1.06 + .035 * math.sin(i * 1.5)), 'white', .012, 1, (0, -20 * math.cos(i * 1.5), 0))
    k.box((.03, .04, .5), (0, -.3, .78), 'gold', 0)
    # flying helmet and goggles
    h.lathe([(.262, .06), (.27, .2), (.25, .33), (.18, .43), (0, .47)], (0, .03, 0), 'leather_plain', 'Z', 24)
    h.box((.38, .1, .28), (0, -.2, .17), 'skin_dark', .06, 3)
    for s in (-1, 1):
        blob(h, .032, (s * .083, -.247, .2), 'black', 1.15, 10, 6)
        blob(h, .01, (s * .083 - .012, -.277, .215), 'glint', 1, 6, 4)
        h.cyl(.085, .06, (s * .09, -.235, .36), 'gold', '-Y', .012, 20, seg=1)
        h.cyl(.066, .02, (s * .09, -.268, .36), 'glass_blue', '-Y', .004, 18, seg=1)
        h.box((.075, .04, .17), (s * .24, -.02, .02), 'leather_plain', .02, 1)
    h.torus(.272, .02, (0, .02, .35), 'black', 'Z', 24, 5)
    smile(h, .12, 'white', .09)
    # the remote control
    right.box((.26, .16, .07), (.09, -.17, -.42), 'offwhite', .025, 2)
    for x in (.02, .16):
        rod(right, .012, .06, (x, -.17, -.37), 'black', n=6)
        blob(right, .02, (x, -.17, -.335), 'red', 1, 8, 5)
    rod(right, .008, .24, (.18, -.1, -.28), 'black', n=5)


# --------------------------------------------------------------- output

def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    preview = '--preview' in args
    for id_ in [a for a in args if not a.startswith('--')] or list(PEOPLE):
        lib.reset()
        k = Kit()
        PEOPLE[id_](k)
        parts = [k.join('Kit')]
        for name, (kit, at) in k.extra.items():
            ob = kit.join(name)
            ob.location = at
            parts.append(ob)
        bpy.context.view_layer.update()
        lib.export_glb(os.path.join(ROOT, 'blender', 'models', f'rival_{id_}.glb'), parts)
        if preview:
            out = os.path.join(ROOT, 'blender', 'preview')
            os.makedirs(out, exist_ok=True)
            lib.frame_and_render(lib.setup_studio(256), parts, os.path.join(out, f'rival_{id_}.webp'), yaw=-18, pitch=12)
        print(f'BUILT rival_{id_:10s} tris={extras.triangles(parts):5d}')


if __name__ == '__main__':
    main()
