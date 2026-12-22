"""Builds what abilities throw about: one object for every camera's ability.

blender -b -P blender/build_fx.py -- [--preview] [ids...]

Each becomes blender/models/fx_<camera id>.glb. The node is called Kit; anything that moves by itself
is a node of its own. They face -Y like the cameras, and are about as big as one. The origin is in the
middle, except for the ones that stand or lie on the table, which have theirs on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import extras  # noqa: E402
import lib  # noqa: E402
from extras import blob, low_glass, ribbon, rod, sectors  # noqa: E402
from lib import Kit, ROOT, euler  # noqa: E402

PROPS = {}


def prop(id_, yaw=-24, pitch=14):
    def deco(fn):
        PROPS[id_] = (fn, yaw, pitch)
        return fn
    return deco


# --------------------------------------------------------------- shapes used more than once

def ring(k, R, r, loc, m, axis='-Y', n=26, arc=360, rot=(0, 0, 0)):
    k.torus(R, r, loc, m, axis, n, 6, rot, arc)


def part(k, name, at):
    """Something that moves by itself: a node of its own at a point."""
    p = Kit()
    k.extra[name] = (p, at)
    return p


def disc(k, r, h, loc, m, axis='-Y', n=28):
    rod(k, r, h, loc, m, axis, n)


def heart(k, size, loc, m, depth=.03):
    pts = []
    for i in range(24):
        t = 2 * math.pi * i / 24
        pts.append((size * math.sin(t) ** 3, size * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16 + size * .1))
    k.extrude(pts, depth, loc, m, 'XZ', 0)


def scene(k, w, h, loc):
    """A holiday picture: sky, hills and a sun."""
    x, y, z = loc
    k.box((w, .02, h), loc, 'sky_print', 0)
    k.extrude([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, -h * .02), (w * .22, h * .14), (-w * .1, -h * .06), (-w / 2, h * .06)], .02, (x, y - .008, z), 'hill_far', 'XZ', 0)
    k.extrude([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, -h * .26), (w * .05, -h * .14), (-w / 2, -h * .22)], .02, (x, y - .016, z), 'hill', 'XZ', 0)
    disc(k, min(w, h) * .13, .02, (x - w * .24, y - .008, z + h * .26), 'print_sun', n=18)


def picture(k, w, h, border='print_white', loc=(0, 0, 0), tail=.1):
    x, y, z = loc
    k.box((w, .03, h), loc, border, .006, 1)
    scene(k, w * .84, h * .84 - tail * h, (x, y - .016, z + tail * h * .5))


def stripes(k, w, h, n, loc, colours, slant=.5):
    """Diagonal stripes across a strip."""
    x, y, z = loc
    step = w / n
    for i in range(n):
        a = -w / 2 + i * step
        d = h * slant
        k.extrude([(a, -h / 2), (a + step, -h / 2), (min(w / 2, a + step + d), h / 2), (min(w / 2, a + d), h / 2)], .012, (x, y, z), colours[i % len(colours)], 'XZ', 0)


# --------------------------------------------------------------- one-gold cameras

@prop('fx_aewon')
def fx_aewon(k):
    # The shutter speed dial, set to its fastest.
    k.knurl(.46, .2, (0, 0, 0), 'chrome', '-Y', 22, .025, .015)
    disc(k, .39, .03, (0, -.11, 0), 'black', n=36)
    for i, s in enumerate(('1000', '500', '250', '125', '60', '30', '15', 'B')):
        a = math.radians(90 - i * 45)
        k.text(s, .105 if i else .12, (.275 * math.cos(a), -.13, .275 * math.sin(a)), 'red' if i == 0 else 'ink', rot=-i * 45)
    disc(k, .09, .06, (0, -.13, 0), 'chrome', n=20)
    k.extrude([(-.05, .5), (.05, .5), (0, .42)], .06, (0, -.1, .06), 'red', 'XZ', 0)


@prop('fx_rxhundo')
def fx_rxhundo(k):
    for i, a in enumerate((24, 0, -24)):
        k.xf = Matrix.Translation((0, i * -.045 + .045, -.3)) @ euler((0, a, 0)) @ Matrix.Translation((0, 0, .34))
        picture(k, .46, .36, ('silver_blue', 'white', 'blue')[i], tail=0)
    k.xf = Matrix.Identity(4)


@prop('fx_instacks')
def fx_instacks(k):
    k.box((.44, .035, .58), (0, 0, 0), 'pink', .012, 1)
    k.box((.36, .02, .4), (0, -.015, .06), 'print_white', 0)
    heart(k, .14, (0, -.035, .07), 'red')
    k.text('xx', .1, (0, -.022, -.22), 'red', f='script')


@prop('fx_onestepp')
def fx_onestepp(k):
    picture(k, .5, .6, 'print_white', tail=.16)
    for i, c in enumerate(('blue', 'green', 'yellow', 'orange', 'red')):
        k.box((.05, .01, .05), (-.1 + i * .05, -.018, -.235), c, 0)
    for s in (-1, 1):
        for i, r in enumerate((.36, .45)):
            ring(k, r, .014, (0, 0, 0), 'white', '-Y', 8, 46, (0, -23 + (180 if s < 0 else 0), 0))


@prop('fx_zero12')
def fx_zero12(k):
    # A gimbal: whatever is in the middle stays level.
    ring(k, 1.02, .045, (0, 0, 0), 'black_soft', 'Z', 40)
    ring(k, .93, .035, (0, 0, 0), 'led_blue', 'X', 40)
    ring(k, .84, .03, (0, 0, 0), 'satin', '-Y', 40)
    for s in (-1, 1):
        k.cyl(.08, .12, (0, s * .98, 0), 'graphite', '-Y', n=16, seg=1)
        k.cyl(.07, .1, (0, 0, s * .9), 'graphite', 'Z', n=16, seg=1)


@prop('fx_kay1000')
def fx_kay1000(k):
    w, d, h = .74, .24, .92
    k.box((w - .04, d - .07, h - .06), (.02, 0, 0), 'offwhite', .004, 1)
    for s in (-1, 1):
        k.box((w, .035, h), (0, s * (d / 2 - .015), 0), 'green', .012, 1)
    k.box((.04, d, h), (-w / 2 + .01, 0, 0), 'green', .015, 2)
    y = -d / 2 - .004
    k.text('PHOTO', .16, (.02, y, .28), 'ink', f='wide')
    k.text('101', .3, (.02, y, .05), 'yellow', f='slab')
    k.box((.5, .012, .16), (.02, y, -.28), 'offwhite', 0)
    k.text('30% off', .1, (.02, y - .01, -.28), 'red')


@prop('fx_brownee')
def fx_brownee(k):
    # Say it.
    k.extrude([(-.5, -.36), (.52, 0), (-.5, .36)], .4, (0, 0, 0), 'cheese', 'XY', .03, 2)
    slope = math.degrees(math.atan2(.36, 1.02))
    for x, z, r in ((-.28, .06, .09), (.02, -.07, .07), (-.06, .11, .045), (.2, .05, .05), (-.4, -.11, .05)):
        y = -(.52 - x) * .36 / 1.02
        k.cyl(r, .03, (x, y - .003, z), 'cheese_dark', '-Y', .008, 16, seg=1, rot=(0, 0, slope))
    for x, y, r in ((-.3, .1, .08), (-.05, -.03, .06), (-.38, -.14, .05)):
        rod(k, r, .02, (x, y, .2), 'cheese_dark', n=16)


@prop('fx_tripp35')
def fx_tripp35(k):
    k.cyl(.2, .5, (0, 0, -.08), 'black', n=24, seg=1)
    k.cyl(.202, .18, (0, 0, .24), 'gold', n=24, seg=1)
    rod(k, .08, .07, (0, 0, .36), 'chrome', n=16)
    k.extrude([(.06, .2), (-.12, -.03), (-.01, -.03), (-.06, -.2), (.12, .05), (.01, .05)], .05, (0, -.2, -.08), 'signal_green', 'XZ', 0)


@prop('fx_see920')
def fx_see920(k):
    k.cyl(.13, .36, (0, .02, .1), 'satin', n=20, bevel=.09, seg=3)
    k.cyl(.135, .06, (0, .02, .06), 'black_soft', n=20, seg=1)
    ring(k, .2, .025, (0, .02, .02), 'graphite', '-Y', 12, 180, (0, 0, 0))
    rod(k, .025, .16, (0, .02, -.26), 'graphite')
    rod(k, .12, .04, (0, .02, -.35), 'graphite', n=16)
    ring(k, .5, .06, (0, -.12, 0), 'led_red', '-Y', 32)
    k.box((.09, .07, 1.0), (0, -.13, 0), 'led_red', .015, 1, (0, -45, 0))


# --------------------------------------------------------------- two gold

@prop('fx_coolpicks')
def fx_coolpicks(k):
    r = .46
    blob(k, r, (0, 0, 0), 'regolith_light', n=22, rings=14)
    for az, el, s in ((-20, 25, .15), (25, -10, .12), (-35, -25, .1), (5, -42, .09), (40, 32, .09), (0, 5, .06), (70, 5, .12), (-75, 0, .12), (-55, 38, .07), (150, 20, .15), (200, -20, .12)):
        a, e = math.radians(az - 90), math.radians(el)
        d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        blob(k, s, d * (r - s * .72), 'regolith', n=12, rings=6)


@prop('fx_eff3')
def fx_eff3(k):
    k.knurl(.4, .16, (0, 0, 0), 'satin', '-Y', 9, .08, .015)
    disc(k, .27, .2, (0, 0, 0), 'black', n=24)
    disc(k, .1, .24, (0, 0, 0), 'yellow', n=18)
    for i in range(5):
        a = math.radians(90 + i * 72)
        rod(k, .035, .22, (.185 * math.cos(a), 0, .185 * math.sin(a)), 'chrome', '-Y', 10)


@prop('fx_queue2')
def fx_queue2(k):
    ring(k, .46, .055, (0, 0, .12), 'chrome', '-Y', 36)
    disc(k, .44, .02, (0, .03, .12), 'white', n=36)
    disc(k, .3, .02, (0, .01, .12), 'glass_red', n=32)
    disc(k, .16, .02, (0, -.005, .12), 'glass_core', n=26)
    k.box((.1, .02, .08), (-.11, -.02, .27), 'glint', 0)
    k.box((.1, .1, .1), (.33, 0, -.21), 'chrome', .02, 1, (0, 45, 0))
    k.cyl(.075, .42, (.5, 0, -.38), 'red', 'Z', n=16, rot=(0, -45, 0), seg=1)


@prop('fx_eyetoi')
def fx_eyetoi(k):
    # A big cartoon glove, mid-wave.
    k.box((.5, .2, .46), (0, 0, 0), 'white', .09, 3)
    for i, (x, a, h) in enumerate(((-.19, -10, .34), (-.03, -3, .4), (.14, 5, .36))):
        k.cyl(.088, h, (x + math.sin(math.radians(a)) * .1, 0, .34), 'white', 'Z', n=14, bevel=.08, seg=3, rot=(0, a, 0))
    k.cyl(.085, .32, (-.32, 0, .04), 'white', 'Z', n=14, bevel=.078, seg=3, rot=(0, -55, 0))
    for x in (-.11, 0, .11):
        k.box((.025, .02, .16), (x, -.1, .02), 'black', .008, 1)
    k.cyl(.2, .1, (0, 0, -.27), 'blue', 'Z', n=20, seg=1)
    k.cyl(.17, .1, (0, 0, -.36), 'white', 'Z', n=20, seg=1)


@prop('fx_funsavior')
def fx_funsavior(k):
    k.knurl(.2, .26, (0, 0, -.13), 'yellow', 'Z', 14, .02, .01, r2=.26)
    k.lathe([(0, 0), (.27, 0), (.31, .06), (.25, .13), (.2, .15), (.22, .2), (.15, .27), (.1, .29), (.11, .33), (0, .42)], (0, 0, 0), 'pink', 'Z', 20)
    blob(k, .07, (0, 0, .44), 'red', n=12)
    for i in range(9):
        a = math.radians(i * 40)
        r, z = (.265, .1) if i % 2 else (.2, .2)
        k.box((.05, .018, .018), (r * math.cos(a), r * math.sin(a), z), ('blue', 'green', 'orange')[i % 3], 0, 1, (0, 30, i * 40))


@prop('fx_soffort')
def fx_soffort(k):
    sectors(k, [(0, -.12), (.13, -.11), (.2, -.05), (.215, 0), (.2, .05), (.13, .11), (0, .12)], (0, 0, 0), ('mint', 'white'), 16, 2, (90, 0, 0))
    for s in (-1, 1):
        k.lathe([(.03, 0), (.05, .05), (.17, .2), (.14, .19), (.04, .07), (0, .06)], (s * .17, 0, 0), 'mint', 'X' if s > 0 else '-X', 9)
    k.extrude([(0, -.02), (.12, .07), (.24, .05), (.32, .16), (.16, .2), (.03, .12)], .02, (.02, 0, .16), 'palm_leaf', 'XZ', .004, 1)


@prop('fx_quiksnapp')
def fx_quiksnapp(k):
    k.box((.84, .22, .56), (0, 0, 0), 'green', .05, 2)
    k.box((.84, .23, .1), (0, 0, .02), 'white', .01, 1)
    k.cyl(.17, .05, (0, -.12, 0), 'white', '-Y', n=26, seg=1)
    k.text('27', .22, (0, -.152, 0), 'red', f='slab')
    k.knurl(.17, .09, (.26, .02, .3), 'black', 'Z', 16, .02)
    k.cyl(.07, .04, (-.26, -.02, .3), 'red', n=16, seg=1)


def arrow_tip(k, R, deg, size, m, z=0):
    """A flat arrowhead lying on a circle, pointing the way round."""
    a = math.radians(deg)
    out = Vector((math.cos(a), math.sin(a)))
    on = Vector((-out.y, out.x))
    at = out * R
    pts = [at + on * size * 1.35, at + out * size * .8, at + on * size * .3, at - out * size * .8]
    k.extrude([tuple(p) for p in pts], .09, (0, 0, z), m, 'XY', .012, 1)


@prop('fx_miny4', pitch=48)
def fx_miny4(k):
    # Two arrows chasing each other round.
    for s in (0, 180):
        ring(k, 1, .055, (0, 0, 0), 'led_blue', 'Z', 22, 128, (0, 0, s))
        arrow_tip(k, 1, s + 128, .3, 'led_blue')


@prop('fx_maxx', pitch=52)
def fx_maxx(k):
    # The way round: a band on the ground with arrowheads, and the number front and back.
    for s in (0, 180):
        pts = []
        for r, way in ((1, 1), (.8, -1)):
            row = [(r * math.cos(math.radians(s - 62 + i * 8)), r * math.sin(math.radians(s - 62 + i * 8))) for i in range(16)]
            pts += row[::way]
        k.extrude(pts, .05, (0, 0, .04), 'offwhite', 'XY', 0)
        arrow_tip(k, .9, s + 58, .24, 'led_blue', .05)
    for y in (-.86, .86):
        k.text('360', .3, (0, y, .05), 'led_blue', 'top', 'wide', .02)


@prop('fx_zee9')
def fx_zee9(k):
    k.box((.56, .035, .44), (0, 0, 0), 'gloss', .008, 1)
    k.box((.44, .02, .26), (0, -.014, 0), 'yellow', 0)
    k.text('120', .19, (0, -.028, 0), 'black', f='wide')
    for i in range(7):
        for s in (-1, 1):
            k.box((.042, .012, .045), (-.234 + i * .078, -.016, s * .178), 'offwhite', 0)


# --------------------------------------------------------------- three gold

@prop('fx_alfa7')
def fx_alfa7(k):
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box((.22, .05, .05), (sx * .42, 0, sz * .5), 'signal_green', 0)
            k.box((.05, .05, .22), (sx * .51, 0, sz * .42), 'signal_green', 0)
    n = 12
    lid = [(.34 * math.cos(math.pi * i / n), .19 * math.sin(math.pi * i / n)) for i in range(n)]
    low = [(-x, -z) for x, z in lid]
    k.extrude(lid + low, .05, (0, 0, 0), 'white', 'XZ', .012, 1)
    disc(k, .15, .03, (0, -.03, 0), 'glass_blue', n=24)
    disc(k, .075, .03, (0, -.04, 0), 'glass_core', n=18)
    k.box((.045, .02, .045), (-.05, -.055, .06), 'glint', 0)


@prop('fx_komoodo')
def fx_komoodo(k):
    # Everything leans when the shutter rolls.
    lean = .5
    for i in range(5):
        z = .12 + i * .26
        x = (z - .7) * lean
        k.extrude([(-.8 + x, z - .08), (.8 + x, z - .08), (.8 + x + .08, z + .08), (-.8 + x + .08, z + .08)], .08, (0, 0, 0), 'red' if i % 2 == 0 else 'white', 'XZ', .012, 1)
    for s in (-1, 1):
        k.extrude([(s * .84 - .35 - .05, 0), (s * .84 - .35 + .05, 0), (s * .84 + .35 + .05, 1.36), (s * .84 + .35 - .05, 1.36)], .14, (0, 0, 0), 'black', 'XZ', .012, 1)


@prop('fx_six7')
def fx_six7(k):
    k.box((1.5, .09, 1.3), (0, .02, .72), 'black', .02, 1)
    k.box((1.36, .05, 1.16), (0, -.035, .72), 'chrome', .01, 1)
    k.box((.1, .01, 1.3), (-.25, -.064, .72), 'glint', 0, 1, (0, 32, 0))
    k.cyl(.06, 1.6, (0, .02, .04), 'satin', 'X', n=14, seg=1)


@prop('fx_tuff')
def fx_tuff(k):
    for i in range(8):
        ring(k, .84, .15, (0, 0, 0), 'orange' if i % 2 == 0 else 'white', 'Z', 5, 45, (0, 0, i * 45))
    for i in range(4):
        a = math.radians(67.5 + i * 90)
        k.box((.05, .33, .33), (.84 * math.cos(a), .84 * math.sin(a), 0), 'black_soft', .012, 1, (0, 0, 67.5 + i * 90 + 90))


@prop('fx_eoz5dee', pitch=50)
def fx_eoz5dee(k):
    w, d = 3.5, 2.75
    for s in (-1, 1):
        k.box((w, .26, .17), (0, s * (d / 2 - .13), .085), 'gold', .05, 2)
        k.box((.26, d, .17), (s * (w / 2 - .13), 0, .085), 'gold', .05, 2)
        k.box((w - .5, .06, .1), (0, s * (d / 2 - .29), .05), 'black', 0)
        k.box((.06, d - .5, .1), (s * (w / 2 - .29), 0, .05), 'black', 0)
        for t in (-1, 1):
            blob(k, .17, (s * (w / 2 - .13), t * (d / 2 - .13), .15), 'gold', .7, 14, 6)
    k.box((.9, .04, .12), (0, -d / 2 - .01, .09), 'black', .01, 1)
    k.text('24 x 36', .1, (0, -d / 2 - .035, .09), 'ink', f='slab')


@prop('fx_fxtree')
def fx_fxtree(k):
    k.box((.8, .56, .42), (0, 0, .27), 'black_soft', .04, 2)
    for s in (-1, 1):
        k.box((.05, .62, .1), (s * .34, 0, .05), 'graphite', .01, 1)
    k.cyl(.12, .2, (0, -.34, .3), 'graphite', '-Y', n=18, r2=.17, seg=1)
    disc(k, .13, .01, (0, -.44, .3), 'offwhite', n=18)
    k.text('FOG', .16, (0, -.05, .485), 'offwhite', 'top', f='wide')
    k.box((.07, .02, .07), (.29, -.285, .36), 'led_red', .01, 1)
    ring(k, .2, .025, (0, 0, .47), 'graphite', 'X', 10, 180, (0, 0, 0))


@prop('fx_x100vee')
def fx_x100vee(k):
    cols = ('red', 'orange', 'yellow', 'green', 'cloth_soft', 'blue', 'graphite')
    for i, c in enumerate(cols):
        a = -54 + i * 18
        k.xf = Matrix.Translation((0, i * .022 - .066, -.4)) @ euler((0, a, 0))
        k.box((.21, .018, .86), (0, 0, .4), 'print_white', .004, 1)
        k.box((.17, .012, .58), (0, -.008, .5), c, 0)
    k.xf = Matrix.Identity(4)
    k.cyl(.05, .22, (0, 0, -.38), 'gold', '-Y', n=14, seg=1)


@prop('fx_x2dee')
def fx_x2dee(k):
    prof = [(0, -.62), (.12, -.59), (.2, -.48), (.245, -.25), (.25, 0), (.24, .25), (.19, .47), (.11, .58), (0, .61)]
    k.lathe(prof, (0, 0, 0), 'pickle', '-Y', 16)
    for i in range(22):
        t = -.48 + .96 * ((i * 7) % 22) / 21
        a = i * 2.4
        r = .245 * (1 - (abs(t) / .66) ** 3)
        blob(k, .036, (r * math.cos(a), t, r * math.sin(a)), 'pickle_light', n=7, rings=4)
    k.box((.03, .1, .03), (0, .65, 0), 'pickle_light', .008, 1)


@prop('fx_sxseventea')
def fx_sxseventea(k):
    k.lathe([(0, -.3), (.36, -.3), (.42, -.25), (.4, -.24), (.2, -.26), (0, -.26)], (0, 0, 0), 'white', 'Z', 28)
    k.lathe([(.12, -.26), (.14, -.22), (.27, -.08), (.3, .12), (.28, .12), (.25, -.06), (0, -.12)], (0, 0, 0), 'white', 'Z', 28)
    rod(k, .28, .01, (0, 0, .06), 'tea', n=28)
    for i, c in enumerate(('blue', 'green', 'yellow', 'orange', 'red')):
        k.torus(.2875 + i * .0024, .012, (0, 0, -.06 + i * .024), c, 'Z', 28, 5)
    ring(k, .1, .025, (.32, 0, 0), 'white', '-Y', 14)
    for i, (x, h) in enumerate(((-.1, .3), (.06, .42), (.17, .26))):
        for j in range(3):
            ring(k, .05, .016, (x, 0, .16 + (j + .5) * h / 3), 'white', '-Y', 6, 180, (0, 90 if j % 2 else -90, 0))
    k.box((.09, .012, .12), (-.31, -.06, -.02), 'red', 0)


@prop('fx_mavick')
def fx_mavick(k):
    k.cyl(.2, .22, (0, .06, 0), 'black', '-Y', n=24, seg=1)
    k.knurl(.225, .12, (0, -.09, 0), 'black_soft', '-Y', 16, .015)
    k.cyl(.215, .04, (0, -.17, 0), 'orange', '-Y', n=24, seg=1)
    k.cyl(.205, .06, (0, -.21, 0), 'black', '-Y', n=24, seg=1)
    low_glass(k, (0, -.235, 0), .17, 'glass_blue', n=18)
    disc(k, .15, .02, (0, .18, 0), 'chrome', n=20)


@prop('fx_karmah', pitch=50)
def fx_karmah(k):
    rod(k, 1.3, .03, (0, 0, .015), 'graphite', n=40)
    k.torus(1.16, .05, (0, 0, .03), 'yellow', 'Z', 40, 4)
    k.text('H', 1.5, (0, 0, .034), 'ink', 'top', f='sans', depth=.012)
    for i in range(8):
        a = math.radians(22.5 + i * 45)
        blob(k, .06, (1.26 * math.cos(a), 1.26 * math.sin(a), .04), 'led_red', n=8, rings=5)


@prop('fx_superate')
def fx_superate(k):
    for y in (-.07, .07):
        ring(k, .46, .04, (0, y, 0), 'satin', '-Y', 32)
        for i in range(3):
            a = math.radians(90 + i * 120)
            k.box((.13, .03, .4), (.24 * math.cos(a), y, .24 * math.sin(a)), 'satin', 0, 1, (0, 90 - math.degrees(a), 0))
        disc(k, .13, .05, (0, y, 0), 'satin', n=18)
    k.lathe([(.16, -.05), (.39, -.05), (.39, .05), (.16, .05)], (0, 0, 0), 'film', '-Y', 30)
    disc(k, .05, .22, (0, 0, 0), 'black', n=12)
    pts = [Vector((.39, 0, 0)), Vector((.41, 0, -.2)), Vector((.5, 0, -.36)), Vector((.48, 0, -.52)), Vector((.6, 0, -.62))]
    ribbon(k, pts, [(0, 1, 0)] * 5, .09, .012, ('film',))


@prop('fx_ohem1')
def fx_ohem1(k):
    pts = [(.12, .62), (-.34, -.06), (-.06, -.06), (-.2, -.62), (.34, .14), (.06, .14)]
    k.extrude([(x * 1.12, z * 1.09) for x, z in pts], .1, (0, .03, 0), 'blue', 'XZ', .01, 1)
    k.extrude(pts, .14, (0, -.02, 0), 'flame_hot', 'XZ', .02, 1)


# --------------------------------------------------------------- four gold

@prop('fx_eozarr5')
def fx_eozarr5(k):
    k.lathe([(0, -.36), (.2, -.33), (.33, -.16), (.32, .02), (.2, .22), (.1, .44), (0, .72)], (0, .02, 0), 'flame', 'Z', 14)
    for s, h in ((-1, .4), (1, .3)):
        k.lathe([(0, -.2), (.12, -.14), (.14, 0), (.05, .22), (0, h)], (s * .24, .02, -.02), 'flame', 'Z', 10, (0, s * 14, 0))
    k.lathe([(0, -.3), (.14, -.27), (.21, -.14), (.17, .02), (.07, .2), (0, .36)], (0, -.15, -.02), 'flame_hot', 'Z', 12)
    k.text('8K', .24, (0, -.375, -.12), 'red', f='wide', depth=.012)


@prop('fx_geefx')
def fx_geefx(k):
    blob(k, .52, (0, 0, 0), 'sunshine', n=24, rings=14)
    for i in range(12):
        a = i * 30
        r = .82 if i % 2 == 0 else .74
        c = math.radians(a)
        k.lathe([(0, -.16), (.13, -.16), (0, .2 if i % 2 == 0 else .12)], (r * math.cos(c), 0, r * math.sin(c)), 'flame', 'X', 8, (0, -a, 0))


@prop('fx_emm6')
def fx_emm6(k):
    k.cyl(.44, .16, (0, 0, 0), 'chrome', '-Y', n=36, seg=2, bevel=.03)
    disc(k, .37, .02, (0, -.085, 0), 'white', n=36)
    for i in range(12):
        a = math.radians(i * 30)
        k.box((.025, .012, .07 if i % 3 else .11), (.31 * math.sin(a), -.1, .31 * math.cos(a)), 'black', 0, 1, (0, i * 30, 0))
    k.box((.03, .014, .36), (.075, -.112, .11), 'red', 0, 1, (0, 34, 0))
    disc(k, .045, .04, (0, -.11, 0), 'red', n=14)
    rod(k, .06, .1, (0, 0, .48), 'chrome')
    k.knurl(.1, .09, (0, 0, .56), 'chrome', 'Z', 10, .015)
    for s in (-1, 1):
        k.cyl(.05, .12, (s * .34, 0, .36), 'chrome', 'Z', n=12, rot=(0, s * 43, 0), seg=1)


@prop('fx_seeem500')
def fx_seeem500(k):
    k.lathe([(0, .14), (.12, .13), (.3, .05), (.42, 0), (0, 0)], (0, 0, 0), 'regolith_light', 'Z', 14)
    rod(k, .03, 1.7, (-.4, 0, .85), 'chrome', n=10)
    blob(k, .055, (-.4, 0, 1.72), 'gold', n=10)
    k.xf = Matrix.Translation((.4, 0, 0))
    k.xf = Matrix.Identity(4)
    n = 8
    for i in range(n):
        x0, x1 = -.38 + i * .125, -.38 + (i + 1) * .125
        y0, y1 = (.06 * math.sin(i * .9), .06 * math.sin((i + 1) * .9))
        a = math.degrees(math.atan2(y1 - y0, x1 - x0))
        k.box((.135, .022, .66), ((x0 + x1) / 2, (y0 + y1) / 2, 1.32), 'orange', 0, 1, (0, 0, a))
    k.text('H', .4, (.1, -.075, 1.32), 'ink', f='wide', depth=.02)
    rod(k, .018, 1.02, (.12, 0, 1.66), 'chrome', 'X', 8)


@prop('fx_xpann', pitch=24)
def fx_xpann(k):
    # A very wide picture, wrapped round.
    n, R, h = 26, 1.0, .62
    span = 250
    def at(i, r):
        a = math.radians(-90 - span / 2 + span * i / n)
        return Vector((r * math.cos(a), r * math.sin(a), 0))
    for i in range(n):
        a, b = at(i, R), at(i + 1, R)
        mid, turn = (a + b) / 2, math.degrees(math.atan2((b - a).y, (b - a).x))
        w = (b - a).length + .012
        k.box((w, .03, h), (mid.x, mid.y, 0), 'print_white', 0, 1, (0, 0, turn))
        low = .13 + .07 * math.sin(i * .7) + .04 * math.sin(i * 1.9)
        for m, z0, z1, out in (('sky_print', -.24, .24, .018), ('hill_far', -.24, -.24 + low + .12, .026), ('hill', -.24, -.24 + low * .8, .034)):
            for s in (-1, 1):
                p = mid * (1 + s * out)
                k.box((w, .008, z1 - z0), (p.x, p.y, (z0 + z1) / 2), m, 0, 1, (0, 0, turn))


@prop('fx_inspyre')
def fx_inspyre(k):
    k.lathe([(0, 0), (.05, .1), (.24, .42), (.31, .62), (.29, .78), (.19, .92), (0, .97)], (0, 0, 0), 'red', 'Z', 22)
    k.cyl(.14, .06, (0, -.28, .64), 'white', '-Y', n=20, seg=1)
    disc(k, .06, .04, (0, -.32, .64), 'black', n=14)


# --------------------------------------------------------------- five gold

@prop('fx_vrapture')
def fx_vrapture(k):
    w, h = 1.3, .84
    k.box((w, .08, h), (0, 0, 0), 'black', .02, 1)
    y = -.045
    stripes(k, w - .02, .15, 8, (0, y, h / 2 - .085), ('white', 'black'))
    k.text("DIRECTOR'S CUT", .125, (0, y, .14), 'ink', f='wide', spacing=.92)
    for z in (.04, -.16):
        k.box((w - .1, .01, .012), (0, y, z), 'ink', 0)
    k.text('Scene 1', .12, (-.33, y, -.06), 'ink')
    k.text('Take 97', .12, (.31, y, -.06), 'ink')
    k.text('REDD', .15, (0, y, -.29), 'red', f='wide')
    arm = Kit()
    arm.box((w, .08, .15), (w / 2, 0, .075), 'black', .012, 1)
    stripes(arm, w - .02, .13, 8, (w / 2, y, .075), ('black', 'white'), -.5)
    arm.cyl(.045, .11, (.06, 0, .06), 'chrome', '-Y', n=12, seg=1)
    k.extra['Arm'] = (arm, (-w / 2, 0, h / 2))


@prop('fx_bryo')
def fx_bryo(k):
    k.box((1.5, .08, .92), (0, 0, .78), 'black', .03, 2)
    k.box((1.4, .02, .82), (0, -.036, .78), 'screen', 0)
    for i in range(3):
        for j in range(2):
            x, z = -.46 + i * .46, .98 - j * .4
            k.box((.42, .02, .36), (x, -.045, z), ('mint', 'pink', 'yellow', 'cloth', 'orange', 'white')[i + j * 3], .01, 1)
            for s in (-1, 1):
                k.box((.035, .01, .07), (x + s * .06, -.058, z + .04), 'black', 0)
            k.box((.13, .01, .03), (x, -.058, z - .07), 'black', 0)
    k.extrude([(0, 0), (0, -.24), (.055, -.19), (.1, -.27), (.14, -.25), (.1, -.17), (.17, -.17)], .02, (.3, -.075, .72), 'ink', 'XZ', 0)
    rod(k, .05, .3, (0, .04, .2), 'graphite')
    k.box((.6, .34, .04), (0, .04, .03), 'graphite', .015, 1)


@prop('fx_twentybye', pitch=50)
def fx_twentybye(k):
    w, d = 2.9, 3.5
    k.box((w, d, .12), (0, 0, .06), 'print_white', .02, 1)
    k.xf = Matrix.Translation((0, .24, .12)) @ euler((-90, 0, 0))
    scene(k, w * .86, d * .72, (0, 0, 0))
    k.xf = Matrix.Identity(4)
    k.text('200 lb', .4, (0, -1.4, .122), 'black', 'top', f='script')


# --------------------------------------------------------------- the wild

@prop('fx_rolly')
def fx_rolly(k):
    n = 26
    pts = []
    for i in range(n + 1):
        t = i / n
        a = 2.3 * math.pi * 2 * t
        r = .1 + .38 * t
        pts.append(Vector((r * math.cos(a), 0, r * math.sin(a))))
    ribbon(k, pts, [(0, 1, 0)] * (n + 1), .3, .014, ('film',))
    for s in (-1, 1):
        for i in range(4, n, 2):
            p, q = pts[i], pts[i + 1]
            a = math.degrees(math.atan2((q - p).z, (q - p).x))
            k.box((.05, .035, .022), (p.x, s * .12, p.z), 'offwhite', 0, 1, (0, -a, 0))


@prop('fx_sinnar')
def fx_sinnar(k):
    k.box((3, .26, .5), (0, 0, 0), 'yellow', .04, 2)
    for s in (-1, 1):
        k.box((.12, .3, .54), (s * 1.48, 0, 0), 'black', .03, 1)
        k.cyl(.15, .28, (s * 1.02, 0, 0), 'black', '-Y', n=20, seg=1)
        disc(k, .11, .3, (s * 1.02, 0, 0), 'signal_green', n=18)
    k.box((.78, .28, .24), (0, 0, .06), 'black', .02, 1)
    k.cyl(.085, .64, (0, -.07, .07), 'signal_green', 'X', n=16, bevel=.03)
    k.cyl(.07, .16, (.12, -.1, .09), 'white', 'X', n=12, bevel=.05)
    for s in (-1, 1):
        k.box((.018, .19, .19), (s * .11, -.07, .07), 'black', 0)


@prop('fx_obscura')
def fx_obscura(k):
    w, h = 2.4, 1.8
    for s in (-1, 1):
        k.box((w, .14, .18), (0, 0, s * (h / 2 - .09)), 'gold', .04, 2)
        k.box((.18, .14, h), (s * (w / 2 - .09), 0, 0), 'gold', .04, 2)
    scene(k, w - .3, h - .3, (0, 0, 0))
    k.box((.11, .03, .5), (.5, -.03, -.22), 'wood', 0)
    k.lathe([(0, -.3), (.24, -.22), (.34, 0), (.22, .26), (0, .34)], (.5, -.04, .2), 'hill', 'Z', 12)
    k.box((.42, .1, .3), (-.42, -.05, -.32), 'white', .01, 1)
    k.extrude([(-.27, 0), (.27, 0), (0, .24)], .14, (-.42, -.05, -.17), 'red', 'XZ', .01, 1)


# --------------------------------------------------------------- the third round

@prop('fx_six45')
def fx_six45(k):
    # The mirror of a medium-format SLR, big as a door, hinged at the top. Arm is what comes down.
    k.box((1.5, .16, .16), (0, .02, .6), 'black', .03, 2)
    for s in (-1, 1):
        k.cyl(.11, .14, (s * .72, .02, .6), 'chrome', 'X', n=18, seg=1)
    m = Kit()
    m.box((1.36, .07, 1.06), (0, 0, -.55), 'satin', .02, 2)
    m.box((1.24, .03, .92), (0, -.035, -.55), 'glass_blue', .006, 1)
    for x, w in ((-.3, .16), (-.06, .07)):
        m.extrude([(x - w, -.95), (x, -.95), (x + .3, -.15), (x + .3 - w, -.15)], .012, (0, -.054, 0), 'shard', 'XZ', 0)
    k.extra['Arm'] = (m, (0, 0, .6))


@prop('fx_meetupp')
def fx_meetupp(k):
    # An invitation nobody can decline.
    k.box((1.16, .08, .98), (0, 0, 0), 'print_white', .03, 2)
    k.box((1.16, .1, .24), (0, -.004, .4), 'red', .03, 2)
    k.text('MEETING', .15, (0, -.06, .395), 'ink', f='wide', spacing=.86)
    for s in (-1, 1):
        k.torus(.07, .02, (s * .36, -.03, .52), 'chrome', 'X', 14, 6)
    disc(k, .27, .04, (0, -.05, -.12), 'black', n=30)
    disc(k, .235, .05, (0, -.054, -.12), 'white', n=30)
    h = part(k, 'Hand', (0, -.09, -.12))
    h.box((.03, .015, .2), (0, 0, .08), 'red', 0)
    k.box((.034, .02, .13), (.045, -.086, -.12), 'black', 0, 1, (0, 80, 0))
    k.text('1h, maybe 3', .105, (0, -.045, -.435), 'black', f='script')


@prop('fx_nikkonoss', pitch=46)
def fx_nikkonoss(k):
    # A pool of water: three rings of swell, with bubbles and a fish. Lies on the table.
    k.lathe([(0, .03), (.5, .04), (.72, .1), (.9, .05), (1.12, .13), (1.3, .05), (1.46, .02), (1.5, 0)], (0, 0, 0), ['sea_deep', 'sea', 'surf'], 'Z', 44, mat_ids=[0, 0, 1, 1, 2, 1, 2])
    for x, y, r in ((-.55, .4, .1), (.62, -.32, .13), (.3, .62, .08), (-.7, -.4, .07), (.8, .35, .06)):
        blob(k, r, (x, y, .16), 'shard', 1, 14, 8)
    f = part(k, 'Fish', (0, -.95, .3))
    blob(f, .15, (0, 0, 0), 'orange', .75, 14, 8)
    f.extrude([(.1, 0), (.3, .13), (.26, 0), (.3, -.13)], .04, (0, 0, 0), 'yellow', 'XZ', .008, 1)
    for s in (-1, 1):
        blob(f, .028, (-.08, s * .115, .04), 'white', 1, 8, 5)
        blob(f, .016, (-.095, s * .135, .045), 'black', 1, 6, 4)
    f.box((.05, .31, .05), (-.02, 0, 0), 'white', .01, 1)


@prop('fx_wundx')
def fx_wundx(k):
    # The pass that opens every door, on its lanyard.
    k.box((.86, .07, 1.16), (0, 0, -.12), 'print_white', .04, 2)
    k.box((.87, .08, .3), (0, 0, .28), 'red', .03, 2)
    k.text('PRESS', .235, (0, -.045, .275), 'ink', f='wide', spacing=.84)
    k.box((.36, .02, .4), (-.19, -.036, -.13), 'sky_print', .006, 1)
    blob(k, .1, (-.19, -.045, -.09), 'wood_light', 1, 14, 8)
    k.extrude([(-.15, 0), (.15, 0), (.1, .13), (-.1, .13)], .03, (-.19, -.05, -.32), 'graphite', 'XZ', .008, 1)
    k.box((.24, .03, .07), (-.19, -.1, -.04), 'black', .01, 1)
    for i, w in enumerate((.28, .22, .28, .16)):
        k.box((w, .012, .035), (.04 + w / 2 + .02, -.04, .02 - i * .085), 'graphite', 0)
    k.text('LET ME THROUGH', .075, (0, -.04, -.52), 'red', f='wide', spacing=.8)
    k.box((.2, .05, .06), (0, 0, .5), 'chrome', .015, 1)
    for s in (-1, 1):
        k.box((.075, .02, .62), (s * .15, .01, .8), 'red', 0, 1, (0, s * 27, 0))


@prop('fx_karousel')
def fx_karousel(k):
    # A screen on its stand. Three slides, of which one is on at a time: Slide1 to Slide3.
    k.box((2.3, .05, 1.6), (0, .06, 1.3), 'black', .02, 2)
    k.box((2.16, .03, 1.46), (0, .028, 1.3), 'print_white', 0)
    k.cyl(.075, 2.42, (0, .06, 2.14), 'satin', 'X', n=18, seg=1)
    rod(k, .04, .6, (0, .1, .3), 'graphite')
    for a in (30, 150, 270):
        k.xf = Matrix.Translation((0, .1, .14)) @ euler((0, 0, a))
        k.box((.5, .05, .04), (.24, 0, -.06), 'graphite', .01, 1, (0, 14, 0))
    k.xf = Matrix.Identity(4)
    w, h = 1.98, 1.28
    # the volcano
    a = part(k, 'Slide1', (0, 0, 1.3))
    a.box((w, .02, h), (0, 0, 0), 'graphite', 0)
    a.extrude([(-.95, -.62), (.95, -.62), (.26, .16), (-.26, .16)], .02, (0, -.012, 0), 'wood', 'XZ', 0)
    a.extrude([(-.26, .16), (.26, .16), (.34, .06), (.2, -.28), (.1, -.02), (-.04, -.42), (-.14, -.04), (-.32, .07)], .02, (0, -.022, 0), 'flame', 'XZ', 0)
    for x, z, r, m in ((-.1, .36, .15, 'flame_hot'), (.14, .44, .13, 'flame'), (.02, .55, .08, 'flame_hot'), (-.42, .3, .06, 'flame'), (.46, .34, .07, 'flame_hot')):
        disc(a, r, .02, (x, -.02, z), m, n=14)
    # the family
    b = part(k, 'Slide2', (0, 0, 1.3))
    scene(b, w, h, (0, 0, 0))
    for x, s, c, hat in ((-.42, 1, 'blue', 'wood'), (.02, .92, 'red', 'black'), (.36, .62, 'yellow', 'orange'), (.64, .5, 'mint', 'wood')):
        b.extrude([(x - .17 * s, -.6), (x + .17 * s, -.6), (x + .11 * s, -.6 + .52 * s), (x - .11 * s, -.6 + .52 * s)], .02, (0, -.034, 0), c, 'XZ', 0)
        disc(b, .13 * s, .02, (x, -.044, -.6 + .62 * s), 'wood_light', n=16)
        b.extrude([(x - .13 * s, -.6 + .66 * s), (x + .13 * s, -.6 + .66 * s), (x + .09 * s, -.6 + .78 * s), (x - .09 * s, -.6 + .78 * s)], .02, (0, -.054, 0), hat, 'XZ', 0)
        b.extrude([(x - .055 * s, -.6 + .58 * s), (x, -.6 + .54 * s), (x + .055 * s, -.6 + .58 * s), (x, -.6 + .505 * s)], .02, (0, -.056, 0), 'red', 'XZ', 0)
    # the dog
    c = part(k, 'Slide3', (0, 0, 1.3))
    c.box((w, .02, h), (0, 0, 0), 'mint', 0)
    c.box((w, .02, .3), (0, -.008, -.49), 'hill', 0)
    disc(c, .36, .02, (0, -.02, .02), 'wood_light', n=28)
    for s in (-1, 1):
        c.extrude([(s * .24, .3), (s * .5, .22), (s * .54, -.16), (s * .4, -.26), (s * .3, .0)][::s], .02, (0, -.03, 0), 'wood', 'XZ', 0)
        disc(c, .062, .02, (s * .14, -.034, .1), 'black', n=14)
        disc(c, .02, .02, (s * .14 - .02, -.044, .125), 'white', n=8)
    disc(c, .16, .02, (0, -.034, -.12), 'print_white', n=20)
    disc(c, .075, .02, (0, -.044, -.06), 'black', n=14)
    c.extrude([(-.06, -.2), (.06, -.2), (.055, -.36), (0, -.4), (-.055, -.36)], .02, (0, -.046, 0), 'pink', 'XZ', 0)


@prop('fx_mewtwo')
def fx_mewtwo(k):
    # A flash bulb going off, with a crown of light.
    blob(k, .3, (0, 0, .12), 'glint', 1, 22, 12)
    k.lathe([(.16, -.1), (.17, .0), (.13, .06), (.13, .22), (0, .24)], (0, 0, -.1), 'gold', 'Z', 20, rot=(180, 0, 0))
    for i in range(3):
        k.torus(.155, .018, (0, 0, -.2 - i * .055), 'gold', 'Z', 20, 5)
    for i in range(12):
        a = 360 / 12 * i
        n = .34 if i % 2 else .5
        k.extrude([(-.05, .42), (.05, .42), (0, .42 + n)], .05, (0, 0, .12), 'flame_hot' if i % 2 else 'print_white', 'XZ', 0, 1, (0, a, 0))


@prop('fx_durzt')
def fx_durzt(k):
    # A sheet of photographic paper with a camera appearing on it.
    k.box((1.5, .05, 1.8), (0, 0, 0), 'print_white', .01, 1)
    k.box((1.3, .02, 1.6), (0, -.022, 0), 'led_red', 0)
    k.box((.84, .02, .52), (0, -.036, -.1), 'black', .04, 2)
    k.extrude([(-.2, 0), (.2, 0), (.12, .16), (-.12, .16)], .02, (0, -.036, .15), 'black', 'XZ', 0)
    ring(k, .19, .035, (0, -.05, -.1), 'print_white', '-Y', 26)
    disc(k, .1, .02, (0, -.05, -.1), 'print_white', n=20)
    for a in (45, 135, 225, 315):
        k.xf = euler((0, a, 0))
        k.extrude([(-.06, .72), (.06, .72), (.06, .84), (.15, .84), (0, 1.0), (-.15, .84), (-.06, .84)], .03, (0, -.05, 0), 'print_white', 'XZ', 0)
    k.xf = Matrix.Identity(4)
    for x in (-.45, .45):
        k.box((.09, .1, .22), (x, -.01, .92), 'wood_light', .015, 1)
        rod(k, .03, .12, (x, -.01, .92), 'chrome', 'X', 10)


@prop('fx_panopticam')
def fx_panopticam(k):
    # Barrier tape between four cones, all round whoever is inside. Stands on the table.
    r = .78
    pts = [(r * math.cos(math.radians(45 + 90 * i)), r * math.sin(math.radians(45 + 90 * i))) for i in range(4)]
    for x, y in pts:
        k.box((.32, .32, .04), (x, y, .02), 'black', .01, 1)
        k.lathe([(.13, .04), (.095, .24), (.09, .24), (.07, .38), (.035, .62), (0, .62)], (x, y, 0), ['orange', 'white', 'orange'], 'Z', 16, mat_ids=[0, 0, 1, 2, 2])
    for i in range(4):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % 4]
        n = 8
        for j in range(n):
            t = (j + .5) / n
            z = .5 - .07 * math.sin(math.pi * t)
            along = math.degrees(math.atan2(y1 - y0, x1 - x0))
            k.box((math.hypot(x1 - x0, y1 - y0) / n * 1.02, .014, .12), (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z), 'black' if j % 2 else 'yellow', 0, 1, (0, 0, along))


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
