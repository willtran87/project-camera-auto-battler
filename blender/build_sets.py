"""Builds the other places a battle can happen: blender/models/set_<id>.glb, and the picture of
each one, the studio included, that the game shows when you choose: public/sets/<id>.webp

blender -b -P blender/build_sets.py -- [--shots] [--no-render] [ids...]
--shots also renders the game's own camera angles into blender/preview
--around only renders what a camera on the table sees all round it, which lenses reflect: public/sets/<id>-around.webp

A set has the same nodes as arena.glb and takes its place:
  Table, Sweep, Lights   scenery that casts no shadows (Sweep holds the playing surface, "paper")
  Props                  scenery that does
  Bench                  the studio's bench, untouched
The surface is flat, plain and as large as the studio's paper. Scenery stays outside x +-8.7 and behind
y 5.6. From the shop only the lowest unit or so of the back is in frame, while the title screen sees
about four units up, so the back row is built to work at both heights.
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
from build_arena import SWEEP_BACK, SWEEP_FRONT, SWEEP_W, at, bench  # noqa: E402
from extras import blob, ribbon, rod, sectors, sheet  # noqa: E402
from lib import Kit, ROOT  # noqa: E402

SCENES = {}
EDGE = SWEEP_W / 2
GROUND = -.06


def scene(id_):
    def deco(fn):
        SCENES[id_] = fn
        return fn
    return deco


def home(k):
    k.xf = Matrix.Identity(4)


def surface(k):
    """The part the game is played on."""
    k.box((SWEEP_W, SWEEP_BACK - SWEEP_FRONT, .05), (0, (SWEEP_BACK + SWEEP_FRONT) / 2, -.025), 'paper', 0)


def ground(k, m):
    k.box((60, 34, .6), (0, 4, GROUND - .3), m, 0)


def sky(k, m, h=14):
    """A painted backdrop that wraps round the back and sides."""
    pts = [(-28, -4), (-26, 4), (-20, 10.4), (-11, 13.4), (0, 14), (11, 13.4), (20, 10.4), (26, 4), (28, -4)]
    k.extrude(pts + [(x * 1.03, y + .5) for x, y in reversed(pts)], h, (0, 0, h / 2 - .2), m, 'XY', 0)


# --------------------------------------------------------------- street

def shop(k, x, y, w, h, wall, trim, name, sign='black', ink='ink', stripes=('red', 'offwhite'), door=1, face=0):
    at(k, (x, y, 0), (0, 0, face))
    k.box((w, 2.4, h), (0, 1.2, h / 2 - .06), wall, 0)
    k.box((w + .14, 2.5, .2), (0, 1.17, h), trim, .04, 1)
    k.box((w, .1, .26), (0, -.02, .07), trim, .02, 1)
    dx, wx, ww = door * (w / 2 - .62), -door * .5, w - 1.6
    k.box((ww + .18, .1, 1.28), (wx, -.03, .92), trim, .02, 1)
    k.box((ww, .06, 1.1), (wx, -.06, .92), 'pane_lit', 0)
    # a camera or two in the window
    for i in range(max(1, int(ww / .85))):
        cx = wx + (i - (int(ww / .85) - 1) / 2) * .8
        k.box((.44, .06, .28), (cx, -.1, .58), ('black', 'red', 'graphite')[i % 3], .02, 1)
        rod(k, .1, .06, (cx, -.14, .57), 'satin', '-Y', 12)
        rod(k, .065, .02, (cx, -.175, .57), 'glass_blue', '-Y', 12)
    k.box((.86, .1, 1.66), (dx, -.03, .8), trim, .02, 1)
    k.box((.6, .05, 1.05), (dx, -.07, 1.0), 'window', 0)
    k.box((.05, .06, .16), (dx - door * .34, -.1, .8), 'gold', .01, 1)
    n = max(5, round(w / .36)) // 2 * 2 + 1
    for i in range(n):
        ax = (i + .5 - n / 2) * (w - .1) / n
        k.box(((w - .1) / n, .85, .05), (ax, -.36, 1.84), stripes[i % 2], 0, 1, (24, 0, 0))
        k.box(((w - .1) / n, .04, .16), (ax, -.745, 1.6), stripes[i % 2], 0)
    k.box((w - .24, .12, .54), (0, -.05, 2.42), sign, .03, 1)
    k.text(name, .3, (0, -.115, 2.42), ink, f='wide', spacing=.92, depth=.004)
    cols = max(2, int(w / 1.25))
    z = 3.45
    while z < h - .5:
        for i in range(cols):
            ux = (i + .5 - cols / 2) * w / cols
            k.box((.74, .08, .9), (ux, -.02, z), trim, .015, 1)
            k.box((.58, .04, .74), (ux, -.05, z), 'pane_lit' if (i * 3 + int(z * 2) + int(w * 10)) % 4 == 0 else 'window', 0)
            k.box((.84, .16, .07), (ux, -.05, z - .47), trim, 0)
        z += 1.3


def taxi(k, loc, face=0, s=1.0):
    at(k, loc, (0, 0, face), s)
    k.extrude([(-1.2, .22), (1.2, .22), (1.24, .48), (1.08, .64), (-1.12, .66), (-1.24, .5)], 1.04, (0, 0, 0), 'yellow', 'XZ', .07, 2)
    k.extrude([(-.8, .6), (.66, .6), (.36, 1.06), (-.56, 1.06)], .9, (0, 0, 0), 'yellow', 'XZ', .05, 2)
    k.extrude([(-.66, .67), (.52, .67), (.31, .99), (-.5, .99)], .925, (0, 0, 0), 'window', 'XZ', 0)
    k.box((.07, .94, .34), (-.08, 0, .83), 'yellow', 0)
    k.box((.03, .72, .34), (.545, 0, .83), 'window', 0, 1, (0, -33, 0))
    k.box((.03, .72, .34), (-.705, 0, .84), 'window', 0, 1, (0, 27, 0))
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.cyl(.22, .16, (sx * .7, sy * .47, .16), 'rubber', '-Y', .03, 18, seg=1)
            rod(k, .11, .17, (sx * .7, sy * .475, .16), 'chrome', '-Y', 12)
            k.box((.05, .22, .12), (sx * 1.22, sy * .34, .47), 'lamp_glow' if sx > 0 else 'led_red', .015, 1)
        k.box((.1, 1.0, .1), (sx * 1.24, 0, .27), 'satin', .02, 1)
    for i in range(16):
        for sy in (-1, 1):
            k.box((.1, .02, .1), (-.8 + i * .1, sy * .522, .56 - .06 * (i % 2)), 'black', 0)
    k.box((.44, .2, .17), (-.1, 0, 1.13), 'lamp_glow', .03, 2)
    k.text('TAXXI', .11, (-.1, -.106, 1.13), 'black', f='wide', spacing=.9, depth=.003)


def lamppost(k, x, y, h=4.4, arm=1):
    at(k, (x, y, 0))
    k.cyl(.17, .3, (0, 0, .1), 'graphite', n=16, bevel=.04, seg=1)
    rod(k, .07, h, (0, 0, h / 2), 'graphite', n=10, r2=.05)
    k.cyl(.1, .1, (0, 0, .9), 'graphite', n=12, bevel=.02, seg=1)
    k.box((.95, .08, .08), (arm * .4, 0, h), 'graphite', .02, 1)
    k.lathe([(0, .16), (.12, .14), (.24, 0), (.2, -.02), (0, -.02)], (arm * .78, 0, h - .1), 'graphite', 'Z', 16)
    blob(k, .17, (arm * .78, 0, h - .14), 'lamp_glow', .8, 12, 6)


def traffic_light(k, x, y, face=0):
    at(k, (x, y, 0), (0, 0, face))
    rod(k, .06, 2.4, (0, 0, 1.2), 'graphite')
    k.cyl(.13, .16, (0, 0, .06), 'graphite', n=14, bevel=.03, seg=1)
    k.box((.36, .26, .98), (0, 0, 2.7), 'black', .05, 2)
    for z, m in ((3.0, 'led_red'), (2.7, 'graphite'), (2.4, 'signal_green')):
        rod(k, .11, .05, (0, -.14, z), m, '-Y', 14)
        k.box((.28, .14, .03), (0, -.18, z + .13), 'black', 0)


def bin_(k, x, y, m='shop_teal'):
    at(k, (x, y, 0))
    k.cyl(.3, .8, (0, 0, .42), m, n=18, r2=.34, bevel=.02, seg=1)
    for a in range(0, 360, 45):
        c = math.radians(a)
        k.box((.04, .04, .62), (.325 * math.cos(c), .325 * math.sin(c), .42), 'graphite', 0, 1, (0, 0, a))
    k.lathe([(.37, 0), (.37, .07), (.24, .24), (0, .28)], (0, 0, .82), 'graphite', 'Z', 18)
    k.box((.3, .06, .1), (0, -.3, .92), 'black', .01, 1, (-20, 0, 0))


def hydrant(k, x, y):
    at(k, (x, y, 0))
    k.cyl(.22, .1, (0, 0, .04), 'red', n=16, bevel=.02, seg=1)
    k.cyl(.15, .5, (0, 0, .32), 'red', n=16, bevel=.02, seg=1)
    blob(k, .18, (0, 0, .57), 'red', .8, 14, 6)
    rod(k, .05, .1, (0, 0, .75), 'gold', n=8)
    rod(k, .08, .46, (0, 0, .42), 'red', 'X', 12)
    rod(k, .055, .52, (0, 0, .42), 'gold', 'X', 8)
    rod(k, .09, .2, (0, -.13, .42), 'gold', '-Y', 12)


def cone(k, x, y):
    at(k, (x, y, 0))
    k.box((.5, .5, .06), (0, 0, .03), 'orange', .02, 1)
    k.lathe([(.19, 0), (.13, .26), (.095, .42), (.04, .66), (0, .67)], (0, 0, .05), ['orange', 'offwhite'], 'Z', 16, mat_ids=[0, 1, 0, 0])


def street_tree(k, x, y, s=1.0):
    at(k, (x, y, 0), s=s)
    k.box((.9, .9, .4), (0, 0, .18), 'brick_red', .05, 1)
    k.box((.74, .74, .04), (0, 0, .38), 'wood', 0)
    rod(k, .09, 1.2, (0, 0, .9), 'wood', r2=.06)
    for bx, by, bz, r in ((0, 0, 1.95, .62), (-.38, .1, 1.62, .42), (.4, -.05, 1.66, .45), (.05, -.3, 1.6, .4)):
        blob(k, r, (bx, by, bz), 'palm_leaf', .9, 12, 7)


def news_box(k, x, y, m='blue', face=0):
    at(k, (x, y, 0), (0, 0, face))
    for sx in (-1, 1):
        k.box((.06, .3, .36), (sx * .18, 0, .15), 'graphite', 0)
    k.box((.52, .44, .68), (0, 0, .62), m, .04, 2)
    k.box((.4, .02, .32), (0, -.222, .7), 'print_white', 0)
    k.box((.34, .02, .16), (0, -.23, .64), 'print_photo', 0)
    k.text('NEWZ', .09, (0, -.236, .79), 'black', f='wide', spacing=.9, depth=.003)
    k.box((.3, .04, .05), (0, -.23, .42), 'satin', .01, 1)


def hoarding(k, x, y, face=0):
    at(k, (x, y, 0), (0, 0, face))
    for sx in (-1.4, 1.4):
        k.box((.16, .16, 1.2), (sx, .1, .55), 'wood', .02, 1)
        k.box((.12, 1.5, .12), (sx, .75, .6), 'wood', .02, 1, (38, 0, 0))
    k.box((4.0, .16, 2.5), (0, 0, 2.3), 'wood', .03, 1)
    k.box((3.76, .06, 2.26), (0, -.08, 2.3), 'yellow', 0)
    k.text('SAY CHEEZ', .46, (0, -.115, 3.02), 'black', f='wide', spacing=.92, depth=.004)
    # an instant print of a wedge of cheese
    k.box((1.5, .03, 1.42), (0, -.12, 2.02), 'print_white', 0, 1, (0, 5, 0))
    k.box((1.26, .03, 1.02), (.01, -.14, 2.12), 'print_photo', 0, 1, (0, 5, 0))
    k.extrude([(-.46, -.2), (.44, -.2), (.44, .2)], .05, (0, -.17, 2.1), 'print_sun', 'XZ', .01, 1)
    for hx, hz, r in ((.1, 2.0, .06), (.3, 2.12, .05), (.3, 1.95, .035)):
        rod(k, r, .012, (hx, -.2, hz), 'orange', '-Y', 10)


@scene('street')
def street(kit):
    k = kit('Table')
    ground(k, 'asphalt')
    sky(k, 'sky_street')
    # the far pavement, in front of the shops, and the ones beyond the side roads
    k.box((60, 6, .1), (0, 12.0, -.04), 'pavement', .02, 1)
    k.box((60, .22, .14), (0, 9.0, -.05), 'kerb', .03, 1)
    # road markings behind: dashes, and a crossing in the middle
    for i in range(-9, 10):
        if i not in (0, 1):
            k.box((.85, .12, .02), (i * 1.65, 7.55, GROUND + .004), 'road_line', 0)
    for i in range(6):
        k.box((2.7, .28, .02), (.9, 6.35 + i * .46, GROUND + .004), 'road_line', 0)
    for s in (-1, 1):
        k.box((.2, 1.3, .02), (.9 + s * 1.75, 6.95 if s < 0 else 8.2, GROUND + .004), 'road_line', 0)
        for i in range(-3, 4):
            k.box((.12, .85, .02), (s * 12.6, i * 1.7, GROUND + .004), 'road_line', 0)
    for i in range(-9, 10):
        k.box((.85, .12, .02), (i * 1.65, -8.6, GROUND + .004), 'road_line', 0)

    k = kit('Sweep')
    surface(k)
    x0 = EDGE + .13
    k.box((SWEEP_W + .5, .26, .14), (0, SWEEP_BACK + .13, -.05), 'kerb', .03, 1)
    k.box((SWEEP_W + .5, .26, .1), (0, SWEEP_FRONT - .13, -.055), 'kerb', .02, 1)
    for s in (-1, 1):
        k.box((.26, SWEEP_BACK - SWEEP_FRONT, .14), (s * x0, (SWEEP_BACK + SWEEP_FRONT) / 2, -.05), 'kerb', .03, 1)
        # side pavements, laid in slabs
        for i in range(7):
            k.box((1.72, 1.5, .1), (s * (EDGE + 1.14), -4.02 + i * 1.53, -.05), 'pavement', .02, 1)
        k.box((.2, 10.9, .14), (s * (EDGE + 2.12), .5, -.05), 'kerb', .03, 1)

    k = kit('Lights')
    for s in (-1, 1):
        lamppost(k, s * 10.45, 4.9, 4.4, s)
    lamppost(k, -5.95, 9.5, 3.5, -1)
    lamppost(k, 13.0, 9.5, 3.5, -1)

    k = kit('Props')
    row = 10.2
    shop(k, -8.2, row, 4.0, 5.6, 'brick_red', 'offwhite', '1 HR FOTO', 'black', 'yellow', ('red', 'offwhite'))
    shop(k, -3.7, row, 4.6, 4.6, 'brick_cream', 'shop_teal', 'LENS CRAFTY', 'shop_teal', 'ink', ('shop_teal', 'offwhite'), -1)
    shop(k, 1.2, row, 4.6, 6.0, 'brick_blue', 'offwhite', 'FILM & CHIPS', 'red', 'ink', ('blue', 'offwhite'))
    hoarding(k, 6.0, row + .3)
    shop(k, 10.6, row, 4.4, 5.2, 'brick_red', 'brick_cream', "SNAPPY'S", 'yellow', 'black', ('yellow', 'offwhite'), -1)
    shop(k, -14.2, row - .4, 4.2, 4.8, 'brick_blue', 'offwhite', 'BOKEH BAR', 'black', 'pink', ('pink', 'offwhite'), 1, 18)
    shop(k, 16.2, row - .8, 4.4, 5.8, 'brick_cream', 'graphite', 'THE DARKROOM', 'red', 'ink', ('black', 'red'), 1, -22)
    taxi(k, (5.0, 6.75, GROUND), 0, 1.12)
    traffic_light(k, -1.27, 9.35)
    traffic_light(k, 3.2, 6.15)
    bin_(k, -9.75, 2.9)
    bin_(k, 9.8, -1.2)
    hydrant(k, -9.7, -1.9)
    news_box(k, 9.85, 1.0, 'blue', -12)
    news_box(k, 9.95, 1.75, 'red', -6)
    street_tree(k, -9.95, .5)
    street_tree(k, 9.9, 3.2)
    for x, y in ((9.6, -3.7), (10.2, -3.2), (-9.6, -3.9), (-10.25, 4.0)):
        cone(k, x, y)
    street_tree(k, -11.3, 9.7, 1.1)
    street_tree(k, 8.35, 9.55, 1.1)


# --------------------------------------------------------------- beach

def frond(k, base, yaw, length, droop, m, wide=.42):
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))

    def place(u, v):
        r = length * u
        z = .35 * length * u - droop * u * u
        w = (v - .5) * 2 * wide * math.sin(math.pi * min(1, .12 + u * .88)) ** .7
        z -= abs(w) * .55
        return (base[0] + r * c - w * s, base[1] + r * s + w * c, base[2] + z)
    sheet(k, 7, 2, place, .035, m)


def palm(k, x, y, h=4.3, lean=-.9, s=1.0):
    at(k, (x, y, GROUND), s=s)
    n = 9
    pts = [Vector((lean * (i / n) ** 2, 0, h * i / n)) for i in range(n + 1)]
    for i in range(n):
        d = pts[i + 1] - pts[i]
        tilt = math.degrees(math.atan2(d.x, d.z))
        r = .24 - .012 * i
        k.lathe([(0, -d.length / 2), (r * .84, -d.length / 2), (r, d.length / 2), (0, d.length / 2 + .01)],
                (pts[i] + pts[i + 1]) / 2, 'wood' if i % 2 else 'wood_light', 'Z', 10, (0, tilt, 0))
    top = pts[-1]
    for i in range(9):
        frond(k, top, i * 40 + 8, 1.9 + .25 * (i % 2), 1.55 + .3 * (i % 3), 'palm_leaf' if i % 2 else 'palm_leaf_dark')
    for i in range(3):
        a = math.radians(120 * i + 30)
        blob(k, .17, (top.x + .2 * math.cos(a), .2 * math.sin(a), h - .14), 'wood', 1, 10, 6)


def parasol(k, x, y, m=('red', 'offwhite'), h=2.9, r=1.75, tilt=(8, 10, 0)):
    at(k, (x, y, GROUND), tilt)
    rod(k, .05, h + .1, (0, 0, h / 2), 'offwhite')
    top = [(0, .72), (r * .35, .66), (r * .7, .44), (r, .06), (r, 0), (r * .7, .37), (r * .35, .59), (0, .65)]
    sectors(k, top, (0, 0, h - .5), m, 16, 2)
    blob(k, .08, (0, 0, h + .26), 'gold', 1, 10, 6)


def deckchair(k, x, y, face):
    at(k, (x, y, GROUND), (0, 0, face))
    for s in (-1, 1):
        k.box((.07, 1.75, .07), (s * .46, .1, .55), 'wood_light', .015, 1, (38, 0, 0))
        k.box((.07, 1.25, .07), (s * .4, -.05, .38), 'wood_light', .015, 1, (-34, 0, 0))
    for yy, z in ((.77, 1.08), (-.56, .06), (-.55, .74), (.45, .06)):
        k.box((.98, .07, .07), (0, yy, z), 'wood_light', .015, 1)
    pts = []
    for i in range(9):
        t = i / 8
        pts.append((0, .76 - 1.3 * t, 1.1 - .4 * t - .52 * math.sin(math.pi * t)))
    for i in range(5):
        w = .82 / 5
        shift = (i - 2) * w
        ribbon(k, [(shift, p[1], p[2]) for p in pts], [(1, 0, 0)] * 9, w, .025, ('blue' if i % 2 else 'offwhite',))


def bucket(k, x, y):
    at(k, (x, y, GROUND), (0, 0, 20))
    k.lathe([(0, 0), (.32, 0), (.44, .7), (.49, .7), (.49, .77), (.42, .77), (.4, .66), (0, .72)], (0, 0, 0), ['red', 'sand'], 'Z', 22,
            mat_ids=[0, 0, 0, 0, 0, 0, 1])
    k.torus(.46, .025, (0, 0, .74), 'offwhite', '-Y', 18, 6, arc=180)
    for i, m in enumerate(('yellow', 'offwhite', 'yellow')):
        k.box((.12, .03, .12), (-.17 + i * .17, -.375, .38), m, .01, 1, (-10, 45, 0))
    # the spade, stuck in the sand beside it
    k.xf = k.xf @ Matrix.Translation((.78, -.15, 0)) @ lib.euler((10, 14, 25))
    rod(k, .04, .8, (0, 0, .62), 'yellow')
    k.box((.3, .06, .07), (0, 0, 1.03), 'yellow', .02, 1)
    k.box((.32, .05, .44), (0, 0, .12), 'yellow', .02, 2)


def sandcastle(k, x, y, s=1.0):
    at(k, (x, y, GROUND), (0, 0, -14), s)
    k.box((1.5, 1.2, .42), (0, 0, .2), 'sand_wet', .05, 2)
    towers = [(-.65, -.5, .8, .26), (.65, -.5, .8, .26), (-.65, .5, .85, .26), (.65, .5, .85, .26), (0, .05, 1.3, .34)]
    for tx, ty, h, r in towers:
        k.cyl(r * 1.08, h, (tx, ty, h / 2), 'sand_wet', n=16, r2=r * .9, bevel=.02, seg=1)
        for i in range(5):
            a = 2 * math.pi * i / 5
            k.box((.11, .11, .13), (tx + r * .74 * math.cos(a), ty + r * .74 * math.sin(a), h + .05), 'sand_wet', .015, 1, (0, 0, math.degrees(a)))
    k.extrude([(-.13, 0), (.13, 0), (.13, .2), (.07, .3), (-.07, .3), (-.13, .2)], .05, (0, -.6, 0), 'wood', 'XZ', 0)
    rod(k, .018, .6, (0, .05, 1.55), 'offwhite', n=6)
    k.extrude([(0, 1.6), (.36, 1.72), (0, 1.84)], .02, (0, .05, 0), 'red', 'XZ', 0)


def ice_cream(k, x, y):
    at(k, (x, y, GROUND), (4, -8, 0))
    k.lathe([(0, -.1), (.4, 1.0), (.44, 1.0), (.44, 1.12), (0, 1.12)], (0, 0, 0), 'wood_light', 'Z', 18)
    for i in range(4):
        z = .3 + i * .2
        k.torus(.036 + z * .355, .014, (0, 0, z), 'wood', 'Z', 18, 5)
    blob(k, .46, (0, 0, 1.36), 'pink', .92, 16, 8)
    blob(k, .4, (.03, 0, 1.88), 'offwhite', .9, 16, 8)
    for i in range(7):
        a = 2 * math.pi * i / 7
        blob(k, .13, (.38 * math.cos(a), .38 * math.sin(a), 1.18 - .05 * (i % 2)), 'pink', 1, 8, 5)
    k.box((.1, .1, .62), (.2, .04, 2.28), 'wood', .015, 1, (0, 22, 0))
    blob(k, .1, (-.06, -.04, 2.29), 'red', 1, 10, 6)


def beach_ball(k, x, y, r=.5):
    at(k, (x, y, GROUND + r), (28, -24, 0))
    prof = [(r * math.sin(math.pi * i / 10), r * math.cos(math.pi * i / 10)) for i in range(11)]
    prof[0], prof[-1] = (0, r), (0, -r)
    sectors(k, prof, (0, 0, 0), ('red', 'offwhite', 'blue', 'offwhite', 'yellow', 'offwhite'), 18, 3)
    for s in (-1, 1):
        rod(k, .1, .02, (0, 0, s * r), 'offwhite', n=10)


def starfish(k, x, y, m='orange', s=1.0, spin=0):
    pts = []
    for i in range(10):
        a = math.radians(36 * i)
        r = .3 if i % 2 == 0 else .13
        pts.append((r * math.cos(a), r * math.sin(a)))
    at(k, (x, y, GROUND + .04), (0, 0, spin), s)
    k.extrude(pts, .1, (0, 0, 0), m, 'XY', .035, 1)


def flipflop(k, x, y, face, m='shop_teal'):
    at(k, (x, y, GROUND), (0, 0, face))
    sole = [(.19 * math.cos(a) * (1 + .18 * math.sin(a)), .42 * math.sin(a)) for a in (2 * math.pi * i / 16 for i in range(16))]
    k.extrude(sole, .07, (0, 0, .05), m, 'XY', .015, 1)
    for s in (-1, 1):
        k.box((.05, .34, .03), (s * .075, .1, .13), 'offwhite', .01, 1, (-14, 0, s * 26))


def surfboard(k, x, y):
    at(k, (x, y, GROUND - .25), (-6, 9, 14))
    n = 28
    pts = [(.42 * math.sin(2 * math.pi * i / n) * (1 - .14 * math.cos(2 * math.pi * i / n)), 1.6 - 1.6 * math.cos(2 * math.pi * i / n))
           for i in range(n)]
    k.extrude(pts, .12, (0, 0, 0), 'yellow', 'XZ', .04, 2)
    k.box((.07, .02, 2.9), (0, -.062, 1.62), 'offwhite', 0)
    for z in (1.0, 1.24):
        k.box((.78, .02, .12), (0, -.063, z), 'red', 0, 1, (0, 14, 0))


def boat(k, x, y, s=1.0):
    at(k, (x, y, -.02), (0, 0, 8), s)
    k.extrude([(-.9, .34), (-.7, 0), (.6, 0), (1.05, .4)], .5, (0, 0, 0), 'offwhite', 'XZ', .05, 1)
    k.box((1.7, .54, .07), (.02, 0, .34), 'red', .01, 1)
    rod(k, .03, 2.1, (.1, 0, 1.35), 'wood', n=8)
    k.extrude([(.18, .5), (.98, .56), (.18, 2.2)], .03, (0, 0, 0), 'yellow', 'XZ', 0)
    k.extrude([(.03, .56), (-.72, .56), (.03, 1.9)], .03, (0, 0, 0), 'offwhite', 'XZ', 0)


def lighthouse(k, x, y, s=1.0):
    at(k, (x, y, 0), s=s)
    blob(k, 1.5, (0, 0, -.1), 'pavement', .32, 14, 6)
    blob(k, .8, (-.9, .1, .0), 'regolith', .5, 10, 5)
    for i in range(5):
        r0, r1 = .5 - i * .05, .5 - (i + 1) * .05
        rod(k, r0, .46, (0, 0, .5 + i * .46), 'offwhite' if i % 2 else 'red', n=18, r2=r1)
    k.cyl(.36, .08, (0, 0, 2.62), 'graphite', n=18, bevel=.02, seg=1)
    rod(k, .19, .34, (0, 0, 2.82), 'lamp_glow', n=14)
    k.lathe([(.3, 0), (0, .3)], (0, 0, 2.98), 'red', 'Z', 16)


def cloud(k, x, z, s=1.0, y=13.0):
    at(k, (x, y, z), s=s)
    for bx, bz, r in ((0, 0, .5), (-.6, -.1, .36), (.62, -.08, .4), (-.28, .2, .36), (.32, .24, .34)):
        blob(k, r, (bx, 0, bz), 'cloud', .8, 12, 6)


@scene('beach')
def beach(kit):
    rng = random.Random(4)
    k = kit('Table')
    ground(k, 'sand')
    sky(k, 'sky_beach')

    def shore(x):
        return 7.9 + .28 * math.sin(x * .55) + .14 * math.sin(x * 1.3 + 1)

    def strip(lo, hi, z, wave=0.0, ny=2):
        def place(u, v):
            x = -27 + 54 * u
            a, b = lo(x), hi(x)
            y = a + (b - a) * v
            return (x, y, z + wave * math.sin(y * 2.6 + math.sin(x * .7)) * min(1, v * 5))
        return place
    sheet(k, 54, 2, strip(lambda x: shore(x) - .75, lambda x: shore(x) + .4, -.05), .03, 'sand_wet')
    sheet(k, 54, 10, strip(shore, lambda x: 14.4, -.025, .035), .06, 'sea')
    sheet(k, 54, 2, strip(lambda x: shore(x) - .1, lambda x: shore(x) + .2 + .08 * math.sin(x * 2.1), -.005), .04, 'surf')
    sheet(k, 54, 4, strip(lambda x: 11.0 + .1 * math.sin(x), lambda x: 14.4, .035, .03), .1, 'sea_deep')
    for i in range(26):
        x, y = rng.uniform(-13, 13), rng.uniform(9.0, 12.6)
        k.box((rng.uniform(.4, 1.0), .06, .03), (x, y, .03 if y < 11 else .08), 'surf', 0)
    for x, y, r in ((-11.8, 3.6, 1.6), (12.2, .4, 1.9), (-12.4, -2.8, 1.7), (11.9, 5.6, 1.5), (-12.6, 6.6, 1.8)):
        blob(k, r, (x, y, GROUND - .05), 'sand', .26, 18, 8)

    k = kit('Sweep')
    surface(k)
    # a beach mat: hemmed all round, with a fringe at the ends
    k.box((SWEEP_W + .5, .25, .07), (0, SWEEP_BACK + .125, -.03), 'offwhite', .015, 1)
    k.box((SWEEP_W + .5, .25, .06), (0, SWEEP_FRONT - .125, -.04), 'offwhite', .015, 1)
    for s in (-1, 1):
        k.box((.25, SWEEP_BACK - SWEEP_FRONT, .07), (s * (EDGE + .125), (SWEEP_BACK + SWEEP_FRONT) / 2, -.03), 'offwhite', .015, 1)
        for i in range(27):
            k.box((.3, .13, .03), (s * (EDGE + .38), SWEEP_FRONT + .15 + i * .387, -.045), 'orange' if i % 2 else 'offwhite', 0)

    k = kit('Lights')
    at(k, (-3.6, 13.55, 3.35))
    rod(k, .62, .06, (0, 0, 0), 'print_sun', '-Y', 32)
    for x, z, s in ((-7.6, 3.5, 1.0), (.4, 3.7, .8), (3.3, 2.9, .7), (9.2, 3.6, 1.1), (-13, 4.6, 1.5), (14, 5.2, 1.5), (-1.5, 6.4, 1.6), (6.6, 7.2, 1.7)):
        cloud(k, x, z, s)

    # out at sea, close enough to the sky that their shadows would land on it
    lighthouse(k, 4.9, 12.2)
    boat(k, -5.9, 11.7, 1.15)
    boat(k, .8, 12.9, .6)

    k = kit('Props')
    palm(k, -10.3, 6.0)
    palm(k, -12.4, 5.2, 3.4, -.5, .9)
    palm(k, 12.6, 7.0, 3.9, .8)
    surfboard(k, -7.9, 6.75)
    sandcastle(k, -10.35, 2.9, .92)
    ice_cream(k, -10.0, .35)
    bucket(k, -10.1, -2.2)
    starfish(k, -9.7, -3.9, 'orange', 1.0, 14)
    starfish(k, 10.6, -.3, 'pink', .8, 40)
    starfish(k, 3.4, 6.8, 'orange', .9, 5)
    parasol(k, 10.7, 4.6)
    deckchair(k, 10.4, 2.5, -24)
    beach_ball(k, 9.95, -1.7)
    flipflop(k, 9.65, -3.6, 12)
    flipflop(k, 10.2, -3.4, -8)
    parasol(k, 6.9, 7.0, ('shop_teal', 'offwhite'), 2.3, 1.25, (4, -9, 0))
    for i in range(16):
        s = rng.choice((-1, 1))
        at(k, (s * rng.uniform(9.4, 11.6), rng.uniform(-4.6, 5.4), GROUND), (0, 0, rng.uniform(0, 360)))
        blob(k, rng.uniform(.06, .11), (0, 0, .01), rng.choice(('offwhite', 'pavement', 'pink')), .6, 8, 5)


# --------------------------------------------------------------- moon

def crater(k, x, y, r):
    at(k, (x, y, GROUND - .005))
    k.lathe([(r * 1.55, 0), (r * 1.2, .1 * r ** .6), (r * 1.0, .2 * r ** .6), (r * .86, .16 * r ** .6), (r * .6, .035), (0, .02)], (0, 0, 0),
            ['regolith', 'regolith_light', 'regolith_dark'], 'Z', 26, mat_ids=[0, 1, 1, 2, 2])


def rock(k, x, y, r, rng, m='regolith_light', z=0.0):
    """A boulder: a coarse ball with its corners pushed about."""
    at(k, (x, y, GROUND + z), (0, 0, rng.uniform(0, 360)))
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2 if r > .3 else 1, radius=r)
    for v in bm.verts:
        v.co *= rng.uniform(.82, 1.12)
        v.co.z *= .72
    k._emit(bm, m, Matrix.Translation((0, 0, r * .4)))


def ridge(k, x, y, w, h, rng, m='regolith_dark'):
    at(k, (x, y, GROUND - .1))
    n = 9
    pts = [(-w / 2, 0)]
    for i in range(1, n):
        t = i / n
        pts.append((-w / 2 + w * t, h * math.sin(math.pi * t) * rng.uniform(.72, 1.05)))
    pts.append((w / 2, 0))
    k.extrude(pts, 1.4, (0, 0, 0), m, 'XZ', .3, 2)


def lander(k, x, y, s=1.0):
    at(k, (x, y, GROUND), (0, 0, 14), s)
    k.lathe([(0, .85), (1.05, .85), (1.2, 1.0), (1.2, 1.6), (1.05, 1.75), (0, 1.75)], (0, 0, 0), 'gold', 'Z', 8, (0, 0, 22.5))
    k.lathe([(0, 1.72), (.8, 1.72), (.92, 2.1), (.86, 2.6), (.5, 2.95), (0, 2.98)], (0, 0, 0), 'offwhite', 'Z', 10)
    k.lathe([(.2, .85), (.48, .42), (.42, .42), (0, .82)], (0, 0, 0), 'graphite', 'Z', 18)
    for i in range(4):
        a = 45 + 90 * i
        c, sn = math.cos(math.radians(a)), math.sin(math.radians(a))
        for z0, r0 in ((1.55, 1.1), (.95, 1.05)):
            p, q = Vector((r0 * c, r0 * sn, z0)), Vector((1.95 * c, 1.95 * sn, .16))
            d = q - p
            rod(k, .045, d.length, (p + q) / 2, 'satin', n=8, rot=(0, math.degrees(math.atan2(math.hypot(d.x, d.y), d.z)), a))
        k.lathe([(0, 0), (.3, 0), (.34, .06), (.1, .16), (0, .16)], (1.95 * c, 1.95 * sn, 0), 'gold', 'Z', 14)
    # hatch, porthole eyes, ladder, dish
    k.box((.5, .1, .56), (0, -.86, 2.1), 'graphite', .04, 1)
    for sx in (-1, 1):
        rod(k, .13, .06, (sx * .3, -.78, 2.62), 'chrome', '-Y', 14, rot=(-20, 0, 0))
        rod(k, .1, .07, (sx * .3, -.79, 2.62), 'glass_blue', '-Y', 14, rot=(-20, 0, 0))
        rod(k, .02, 1.6, (sx * .17, -1.3, .8), 'satin', n=6, rot=(-14, 0, 0))
    for i in range(6):
        k.box((.34, .04, .03), (0, -1.47 + i * .062, .15 + i * .25), 'satin', 0)
    k.text('OOPS', .2, (-.52, -1.13, 1.3), 'black', f='wide', spacing=.9, depth=.05)
    k.text('11', .26, (.48, -1.13, 1.3), 'black', f='wide', depth=.05)
    rod(k, .025, .6, (.45, .1, 3.15), 'satin', n=6)
    k.lathe([(0, 0), (.2, .05), (.34, .18), (.31, .18), (.18, .08), (0, .03)], (.45, .1, 3.4), 'offwhite', '-Y', 16, (-30, 0, 0))
    rod(k, .015, .5, (-.4, .1, 3.15), 'satin', n=6)
    blob(k, .05, (-.4, .1, 3.42), 'led_red', 1, 8, 5)


def flag(k, x, y):
    at(k, (x, y, GROUND), (0, 3, 6))
    rod(k, .035, 2.7, (0, 0, 1.35), 'chrome', n=8)
    blob(k, .07, (0, 0, 2.72), 'gold', 1, 8, 5)
    blob(k, .3, (0, 0, 0), 'regolith_light', .4, 10, 5)

    def cloth(u, v):
        return (1.6 * u, .09 * math.sin(u * 7) * u ** .5, 1.62 + 1.0 * v + .03 * math.sin(u * 9))
    # sheet() thickens downwards, so an upright flag is made from its outline instead
    bm = bmesh.new()
    nu = 10
    front = [[bm.verts.new(cloth(i / nu, j)) for i in range(nu + 1)] for j in (0, 1)]
    back = [[bm.verts.new(Vector(v.co) + Vector((0, .03, 0))) for v in line] for line in front]
    for i in range(nu):
        bm.faces.new((front[0][i], front[0][i + 1], front[1][i + 1], front[1][i]))
        bm.faces.new((back[0][i], back[1][i], back[1][i + 1], back[0][i + 1]))
        for j in (0, 1):
            bm.faces.new((front[j][i], front[j][i + 1], back[j][i + 1], back[j][i]))
    for i in (0, nu):
        bm.faces.new((front[0][i], front[1][i], back[1][i], back[0][i]))
    k._emit(bm, 'orange', Matrix.Identity(4))
    rod(k, .3, .02, (.82, -.09, 2.12), 'offwhite', '-Y', 24)
    rod(k, .2, .03, (.82, -.095, 2.12), 'black', '-Y', 20)
    rod(k, .07, .03, (.75, -.105, 2.2), 'offwhite', '-Y', 12)


def rover(k, x, y, face=0, s=1.0):
    at(k, (x, y, GROUND), (0, 0, face), s)
    k.box((1.9, .9, .12), (0, 0, .5), 'satin', .03, 1)
    for sx in (-1, 0, 1):
        for sy in (-1, 1):
            k.knurl(.3, .22, (sx * .82, sy * .62, .3), 'graphite', '-Y', 12, .03)
            rod(k, .14, .24, (sx * .82, sy * .62, .3), 'gold', '-Y', 12)
    for sy in (-1, 1):
        k.box((.4, .34, .1), (-.15, sy * .23, .64), 'orange', .03, 1)
        k.box((.1, .34, .46), (-.4, sy * .23, .84), 'orange', .03, 1, (0, -12, 0))
    k.box((.5, .8, .3), (-.8, 0, .72), 'gold', .04, 1)
    k.box((.08, .6, .3), (.52, 0, .74), 'black_soft', .02, 1, (0, 20, 0))
    rod(k, .025, 1.0, (.8, .25, 1.05), 'satin', n=6)
    k.lathe([(0, 0), (.24, .05), (.42, .2), (.39, .2), (.22, .08), (0, .03)], (.8, .22, 1.6), 'offwhite', '-Y', 18, (-34, 0, 20))
    # a mast camera, looking about
    rod(k, .03, .7, (.85, -.28, .9), 'satin', n=6)
    k.box((.34, .22, .24), (.85, -.28, 1.34), 'offwhite', .04, 2)
    rod(k, .085, .08, (.85, -.42, 1.34), 'black', '-Y', 14)
    rod(k, .06, .02, (.85, -.465, 1.34), 'glass_amber', '-Y', 12)


def solar(k, x, y, face):
    at(k, (x, y, GROUND), (0, 0, face))
    rod(k, .05, .8, (0, 0, .4), 'satin', n=8)
    k.box((.5, .5, .06), (0, 0, .03), 'satin', .01, 1)
    k.xf = k.xf @ Matrix.Translation((0, 0, .85)) @ lib.euler((34, 0, 0))
    k.box((1.5, .95, .05), (0, 0, 0), 'satin', .01, 1)
    for i in range(4):
        for j in (-1, 1):
            k.box((.33, .42, .02), (-.54 + i * .36, j * .225, .03), 'glass_blue', 0)


def left_behind(k, x, y, face):
    """The camera nobody had room to take home."""
    at(k, (x, y, GROUND), (0, 0, face))
    k.box((.62, .6, .56), (0, .1, .3), 'chrome', .05, 2)
    k.box((.56, .4, .5), (0, .4, .3), 'black_soft', .03, 1)
    k.cyl(.23, .3, (0, -.32, .3), 'black', '-Y', .02, 22, seg=1)
    extras.low_glass(k, (0, -.475, .3), .19, 'glass_amber')
    k.box((.44, .02, .09), (0, -.205, .54), 'black', 0)
    k.text('HASSLEBAD', .062, (0, -.218, .54), 'ink', f='wide', spacing=.9, depth=.003)


def crate(k, x, y, face, m='offwhite'):
    at(k, (x, y, GROUND), (0, 0, face))
    k.box((.95, .7, .6), (0, 0, .32), m, .05, 2)
    for sx in (-1, 1):
        k.box((.1, .74, .64), (sx * .32, 0, .32), 'graphite', .02, 1)
    k.box((.4, .02, .24), (0, -.355, .34), 'orange', 0)
    k.text('FRAGILE', .07, (0, -.37, .34), 'black', f='wide', spacing=.9, depth=.003)


@scene('moon')
def moon(kit):
    rng = random.Random(11)
    k = kit('Table')
    ground(k, 'regolith')
    sky(k, 'sky_moon')
    for x, y, r in ((-11.4, 3.4, .95), (11.9, .3, 1.05), (-10.6, -3.6, .62), (10.4, -3.9, .5), (.6, 7.0, .55), (-7.8, 7.4, .75), (8.8, 7.2, .7),
                    (-1.4, 9.4, .9), (3.2, 10.4, .8), (-12.6, 8.6, 1.4), (13.4, 7.6, 1.5), (-3.2, -7.9, .6), (4.8, -8.4, .8), (-13.6, -1.4, 1.1)):
        crater(k, x, y, r)
    for x, w, h, m in ((-9.5, 9, 1.7, 'regolith_dark'), (-2.5, 8, 1.1, 'regolith_dark'), (4.0, 9, 1.45, 'regolith_dark'), (11.5, 9, 2.0, 'regolith_dark'),
                       (-17, 9, 2.8, 'regolith_dark'), (18.4, 9, 2.6, 'regolith_dark')):
        ridge(k, x, 12.2 - abs(x) * .09, w, h, rng, m)

    k = kit('Sweep')
    surface(k)
    # a landing pad: a steel edge with hazard paint at the corners
    mid, deep = (SWEEP_BACK + SWEEP_FRONT) / 2, SWEEP_BACK - SWEEP_FRONT
    k.box((SWEEP_W + .6, .3, .14), (0, SWEEP_BACK + .15, -.05), 'graphite', .03, 1)
    k.box((SWEEP_W + .6, .3, .09), (0, SWEEP_FRONT - .15, -.055), 'graphite', .02, 1)
    for s in (-1, 1):
        k.box((.3, deep, .14), (s * (EDGE + .15), mid, -.05), 'graphite', .03, 1)
        for t in (-1, 1):
            for i in range(5):
                k.box((.2, .26, .012), (s * (EDGE - .1 - i * .42), SWEEP_BACK + .15, .022) if t > 0 else (s * (EDGE + .15), SWEEP_FRONT + .4 + i * .42, .022),
                      'yellow', 0, 1, (0, 0, 32))

    k = kit('Lights')
    # pad lights
    for s in (-1, 1):
        for y in (-3.0, 0, 3.0, 5.75):
            rod(k, .1, .06, (s * (EDGE + .15), y, .045), 'satin', n=12)
            blob(k, .075, (s * (EDGE + .15), y, .08), 'led_blue', .8, 10, 5)
    for x in (-4.4, 0, 4.4):
        rod(k, .1, .06, (x, SWEEP_BACK + .15, .045), 'satin', n=12)
        blob(k, .075, (x, SWEEP_BACK + .15, .08), 'led_blue', .8, 10, 5)
    for i in range(170):
        x = rng.uniform(-22, 22)
        z = rng.uniform(1.6, 11.5)
        r = rng.choice((.018, .024, .032, .05))
        at(k, (x, 13.75 - abs(x) ** 2 * .011 - .5, z), (0, 0, 0))
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, segments=4, radius1=r, radius2=0, depth=r, cap_ends=True)
        k._emit(bm, 'star', lib.AXES['-Y'])
    # home, hanging over the hills
    at(k, (5.9, 12.0, 2.95), (18, -20, 0))
    blob(k, .72, (0, 0, 0), 'earth_sea', 1, 28, 14)
    for a, b, r in ((-95, 20, .34), (-60, -14, .27), (-120, -28, .24), (-78, 52, .2), (-35, 26, .3), (-140, 22, .26), (-88, -2, .2)):
        ca, cb = math.radians(a), math.radians(b)
        p = Vector((math.cos(ca) * math.cos(cb), math.sin(ca) * math.cos(cb), math.sin(cb)))
        rot = p.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
        bmesh.ops.scale(bm, vec=Vector((1, .72, .2)), verts=bm.verts)
        k._emit(bm, 'earth_land', Matrix.Translation(p * .69) @ rot)
    for b, w in ((66, .3), (-64, .34)):
        cb = math.radians(b)
        k.lathe([(w * .1, .06), (w, 0)] if b > 0 else [(w, 0), (w * .1, -.06)], (0, 0, .735 * math.sin(cb)), 'cloud', 'Z', 18)

    k = kit('Props')
    lander(k, -5.2, 9.0, 1.05)
    flag(k, -1.2, 7.9)
    rover(k, 4.2, 7.9, -16, 1.05)
    solar(k, 10.4, 4.6, -30)
    solar(k, 11.5, 3.0, -30)
    left_behind(k, 9.9, 1.9, -20)
    crate(k, -10.0, 1.2, 16)
    crate(k, -10.35, .2, -8, 'gold')
    for x, y, r in ((-9.9, -1.5, .55), (-10.7, -.9, .32), (10.1, -1.7, .6), (10.9, -2.3, .38), (9.6, -2.6, .2), (-9.6, -2.5, .22), (-10.2, 4.9, .7),
                    (-9.5, 4.2, .26), (8.0, 9.4, .8), (1.9, 8.9, .34), (-8.9, 9.8, .9), (1.2, 10.3, .6), (12.8, -.9, .7), (-12.6, 1.0, .8)):
        rock(k, x, y, r, rng, 'regolith_light' if r < .5 else 'regolith')
    # boot prints from the ladder to the flag
    for i in range(9):
        t = i / 8
        at(k, (-4.7 + 3.1 * t, 7.1 + .35 * math.sin(t * 5) + (.13 if i % 2 else -.13), GROUND + .004), (0, 0, -84))
        k.extrude([(-.07, -.15), (.07, -.15), (.085, .05), (.05, .16), (-.05, .16), (-.085, .05)], .012, (0, 0, 0), 'regolith_dark', 'XY', 0)


# --------------------------------------------------------------- concert

def fan(k, x, y, rng, s=1.0, z=GROUND, arms=True):
    """Somebody in the crowd, seen from the stage: a shirt, a head and usually two hands in the air."""
    at(k, (x, y, z), (0, 0, rng.uniform(-22, 22)), s)
    shirt = rng.choice(('crowd_blue', 'crowd_red', 'crowd_teal', 'crowd_plum', 'graphite', 'crowd_ochre'))
    k.lathe([(0, 0), (.27, 0), (.25, .5), (.29, .82), (.13, 1.0), (0, 1.02)], (0, 0, 0), shirt, 'Z', 9)
    skin = rng.choice(('skin', 'skin_mid', 'skin_dark'))
    blob(k, .16, (0, 0, 1.16), skin, 1.08, 10, 6)
    k.lathe([(.172, -.02), (.165, .08), (.1, .16), (0, .185)], (0, .015, 1.18), rng.choice(('black', 'wood', 'hair_fair', 'crowd_red', 'graphite')), 'Z', 9)
    if not arms:
        return
    up = rng.uniform(14, 40)
    for side in (-1, 1):
        rod(k, .05, .56, (side * (.27 + .16 * math.sin(math.radians(up))), -.04, 1.13), skin, n=6, rot=(6, side * up, 0))
    kind = rng.random()
    hx, hz = .27 + .32 * math.sin(math.radians(up)), 1.44
    if kind < .28:
        rod(k, .026, .34, (hx, -.06, hz + .12), rng.choice(('gel_pink', 'signal_green', 'led_blue')), n=6, rot=(0, up * .5, 0))
    elif kind < .5:
        k.box((.13, .02, .22), (hx, -.08, hz + .06), 'screen', 0, 1, (0, up * .4, 0))


def speaker_stack(k, x, y, face, n=3, w=1.5):
    at(k, (x, y, GROUND), (0, 0, face))
    z = 0
    for i in range(n):
        h = 1.24 if i < n - 1 else .86
        k.box((w, .95, h - .03), (0, 0, z + h / 2), 'black', .03, 1)
        k.box((w - .12, .04, h - .14), (0, -.475, z + h / 2), 'graphite', .01, 1)
        if i < n - 1:
            for s in (-1, 1):
                rod(k, .31, .05, (s * w * .235, -.49, z + h / 2 - .08), 'black', '-Y', 20)
                k.lathe([(.1, -.04), (.27, .02), (.29, .02), (.29, 0)], (s * w * .235, -.5, z + h / 2 - .08), 'satin', '-Y', 20)
                blob(k, .1, (s * w * .235, -.5, z + h / 2 - .08), 'satin', 1, 12, 6)
        else:
            k.box((w - .4, .06, .4), (0, -.49, z + h / 2), 'black', .02, 1)
            for s in (-1, 0, 1):
                k.box((.03, .08, .4), (s * .26, -.5, z + h / 2), 'satin', 0)
        z += h


def drum_kit(k, x, y, face=0, s=1.0):
    at(k, (x, y, GROUND), (0, 0, face), s)
    k.cyl(1.35, .12, (0, 0, .06), 'crowd_plum', n=30, bevel=.02, seg=1)
    k.cyl(.52, .5, (0, -.35, .66), 'red', '-Y', .02, 26, seg=1)
    k.cyl(.48, .03, (0, -.61, .66), 'print_white', '-Y', .005, 26, seg=1)
    k.text('THE', .13, (0, -.63, .84), 'black', f='wide', depth=.003)
    k.text('F-STOPS', .17, (0, -.63, .64), 'black', f='wide', spacing=.82, depth=.003)
    for dx, dy, z, r, h in ((-.36, -.15, 1.28, .24, .26), (.36, -.15, 1.28, .26, .28), (.86, .1, .7, .33, .46), (-.8, .15, .86, .28, .2)):
        k.cyl(r, h, (dx, dy, z), 'red', n=20, bevel=.015, seg=1)
        k.cyl(r * .96, h + .02, (dx, dy, z), 'print_white', n=20, bevel=0)
    for dx, dy, z, r, tilt in ((-1.05, -.05, 1.62, .42, -14), (1.06, -.1, 1.72, .46, 14), (-1.0, .45, 1.06, .3, 0)):
        rod(k, .025, z, (dx, dy, z / 2), 'chrome', n=6)
        k.lathe([(0, .05), (.06, .03), (r, -.01), (r, -.03), (0, -.005)], (dx, dy, z), 'gold', 'Z', 22, (0, tilt, 0))
    k.cyl(.22, .1, (0, .62, .72), 'black', n=16, bevel=.03, seg=1)
    rod(k, .04, .6, (0, .62, .4), 'chrome', n=8)


def guitar(k, x, y, face=0, body='sunburst', s=1.0):
    at(k, (x, y, GROUND), (0, 0, face), s)
    for sx in (-1, 1):
        rod(k, .022, .75, (sx * .2, .16, .3), 'black', n=6, rot=(-24, sx * 12, 0))
    k.box((.5, .08, .05), (0, -.06, .2), 'black', .02, 1)
    k.xf = k.xf @ Matrix.Rotation(math.radians(-10), 4, 'X')
    n = 26
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        r = .3 * (1 + .2 * math.cos(2 * a + .3)) * (1.12 if math.sin(a) < 0 else .92)
        pts.append((r * math.cos(a), .52 + r * 1.1 * math.sin(a)))
    k.extrude(pts, .1, (0, 0, 0), body, 'XZ', .025, 2)
    k.extrude([(.02, .3), (.2, .34), (.16, .6), (.04, .72)], .02, (0, -.056, 0), 'print_white', 'XZ', 0)
    k.box((.08, .05, .95), (0, -.045, 1.14), 'wood', .01, 1)
    k.extrude([(-.06, 1.6), (.05, 1.6), (.12, 1.86), (-.03, 1.92)], .05, (0, -.04, 0), 'black', 'XZ', .008, 1)
    for z in (.42, .56):
        k.box((.17, .03, .05), (0, -.062, z), 'black', 0)
    k.box((.16, .04, .05), (0, -.064, .34), 'chrome', 0)


def mic_stand(k, x, y, face=0, boom=True):
    at(k, (x, y, GROUND), (0, 0, face))
    k.cyl(.24, .05, (0, 0, .03), 'black', n=18, bevel=.015, seg=1)
    rod(k, .022, 1.5, (0, 0, .78), 'chrome', n=8)
    if boom:
        rod(k, .018, .8, (0, -.22, 1.62), 'black', n=6, rot=(66, 0, 0))
        at(k, (x, y, GROUND), (0, 0, face))
        blob(k, .08, (0, -.62, 1.8), 'satin', 1, 12, 7)
        rod(k, .04, .2, (0, -.52, 1.75), 'black', n=10, r2=.055, rot=(66, 0, 0))
    else:
        blob(k, .085, (0, 0, 1.64), 'satin', 1, 12, 7)


def wedge(k, x, y, face=0):
    """A stage monitor, talking to the band."""
    at(k, (x, y, GROUND), (0, 0, face))
    k.extrude([(-.4, 0), (.34, 0), (.34, .2), (-.12, .56), (-.4, .5)], .95, (0, 0, 0), 'black', 'YZ', .02, 1)
    k.xf = k.xf @ Matrix.Translation((0, .115, .385)) @ lib.euler((-52, 0, 0))
    k.box((.84, .02, .5), (0, .0, 0), 'graphite', 0)


def flight_case(k, x, y, face=0, s=1.0, m='graphite', name='FRAGILE-ISH'):
    at(k, (x, y, GROUND), (0, 0, face), s)
    k.box((1.3, .8, .76), (0, 0, .54), m, .02, 1)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box((.06, .06, .8), (sx * .64, sy * .39, .54), 'chrome', .01, 1)
            rod(k, .08, .06, (sx * .5, sy * .28, .08), 'black', 'X', 10)
        for z in (.16, .92):
            k.box((.06, .84, .06), (sx * .64, 0, z), 'chrome', .01, 1)
    for z in (.16, .7, .92):
        k.box((1.34, .03, .05), (0, -.395, z), 'chrome', .005, 1)
    k.text(name, .15, (0, -.404, .44), 'ink', f='wide', spacing=.86, depth=.003)


def truss(k, x0, x1, y, z, r=.17):
    for dy, dz in ((-r, -r), (r, -r), (-r, r), (r, r)):
        rod(k, .032, x1 - x0, ((x0 + x1) / 2, y + dy, z + dz), 'satin', 'X', 6)
    n = int((x1 - x0) / .5)
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n
        tilt = 45 if i % 2 else -45
        for dy in (-r, r):
            rod(k, .018, .48, (x, y + dy, z), 'satin', n=5, rot=(0, tilt, 0))


def par_can(k, x, y, z, m, aim=30, side=0):
    """A lamp on the truss with a coloured gel in front, pointing at the stage."""
    at(k, (x, y, z), (aim, 0, side))
    k.lathe([(0, .3), (.13, .28), (.17, .1), (.18, -.22), (.15, -.22), (.14, -.05), (0, -.03)], (0, 0, 0), 'black', 'Z', 14)
    rod(k, .145, .02, (0, 0, -.17), m, n=16)
    for s in (-1, 1):
        k.box((.02, .05, .36), (s * .19, 0, .12), 'satin', 0)


@scene('concert')
def concert(kit):
    rng = random.Random(8)
    k = kit('Table')
    ground(k, 'stage_floor')
    sky(k, 'sky_gig')
    # boards of the stage, running left to right, up to the edge where the crowd begins
    for i in range(10):
        k.box((22.4, .98, .04), (0, -4.6 + i * 1.02, GROUND + .01), 'stage_board', 0)
    for i in range(9):
        k.box((4.4, .07, .02), (-9.4 + (i % 3) * 9.4, -8.2 + i * .4, GROUND + .012), 'gel_tape' if i % 2 else 'offwhite', 0, 1, (0, 0, 8 * (i % 3 - 1)))

    k = kit('Sweep')
    surface(k)
    mid, deep = (SWEEP_BACK + SWEEP_FRONT) / 2, SWEEP_BACK - SWEEP_FRONT
    k.box((SWEEP_W + .5, .25, .12), (0, SWEEP_BACK + .125, -.045), 'satin', .02, 1)
    k.box((SWEEP_W + .5, .25, .09), (0, SWEEP_FRONT - .125, -.05), 'satin', .02, 1)
    for s in (-1, 1):
        k.box((.25, deep, .12), (s * (EDGE + .125), mid, -.045), 'satin', .02, 1)
    # footlights, set into the edging
    for i in range(12):
        k.box((.5, .1, .03), (-7.7 + i * 1.4, SWEEP_BACK + .13, .02), ('gel_pink', 'gel_blue', 'gel_amber')[i % 3], 0)
    for s in (-1, 1):
        for i in range(6):
            k.box((.1, .5, .03), (s * (EDGE + .13), -3.6 + i * 1.6, .02), ('gel_blue', 'gel_pink')[i % 2], 0)

    k = kit('Lights')
    home(k)
    truss(k, -12, 12, 9.6, 5.2)
    for s in (-1, 1):
        for dy in (-.17, .17):
            for dx in (-.17, .17):
                rod(k, .035, 5.4, (s * 11.6 + dx, 9.6 + dy, 2.6), 'satin', n=6)
        for i in range(11):
            for dy in (-.17, .17):
                rod(k, .018, .48, (s * 11.6, 9.6 + dy, .3 + i * .48), 'satin', n=5, rot=(0, 45 if i % 2 else -45, 0))
    for i in range(12):
        par_can(k, -10 + i * 1.82, 9.45, 4.72, ('gel_pink', 'gel_blue', 'gel_amber', 'signal_green')[i % 4], -26 - 8 * (i % 2), 4 * (i - 5.5))
    # the name of the band in bulbs, over the crowd
    at(k, (0, 12.6, 3.3), s=.86)
    k.box((7.6, .2, 1.7), (0, .1, 0), 'black', .04, 1)
    k.text('THE F-STOPS', 1.02, (0, -.03, .02), 'gel_pink', f='wide', spacing=.86, depth=.03)
    for i in range(32):
        t = i / 32
        p = t * 2 * (7.4 + 1.5)
        x, z = (-3.7 + p, .75) if p < 7.4 else (3.7, .75 - (p - 7.4)) if p < 8.9 else (3.7 - (p - 8.9), -.75) if p < 16.3 else (-3.7, -.75 + (p - 16.3))
        blob(k, .062, (x, -.04, z), 'lamp_glow', 1, 8, 5)
    # lamps far away, one for every phone held up
    for i in range(120):
        x, z = rng.uniform(-20, 20), rng.uniform(1.5, 3.1)
        at(k, (x, 13.4 - abs(x) ** 2 * .011, z))
        k.box((.05, .02, .07), (0, 0, 0), 'star', 0)

    k = kit('Props')
    # a barrier, then row after row of people. The front row is left to those who jump (move_crowd).
    home(k)
    for i in range(12):
        x = -11.55 + i * 2.1
        k.box((2.04, .06, .06), (x, 7.0, .92), 'satin', .01, 1)
        k.box((2.04, .06, .06), (x, 7.0, .1), 'satin', .01, 1)
        for j in range(9):
            rod(k, .018, .84, (x - .9 + j * .225, 7.0, .5), 'satin', n=5)
        for s in (-1, 1):
            k.box((.05, .7, .06), (x + s * .85, 6.95, GROUND + .03), 'satin', 0)
    for row in range(3):
        n = 19 - row
        for i in range(n):
            x = (i - (n - 1) / 2) * 1.12 + rng.uniform(-.16, .16)
            fan(k, x, 9.0 + row * .95 + rng.uniform(-.14, .14), rng, 1.02 + row * .16, GROUND + row * .12, rng.random() < .7)
    speaker_stack(k, -10.7, 5.0, 12, 4)
    speaker_stack(k, 10.7, 5.0, -12, 4)
    speaker_stack(k, -12.5, 5.6, 16, 3)
    speaker_stack(k, 12.5, 5.6, -16, 3)
    drum_kit(k, -10.7, 1.4, 38, 1.05)
    guitar(k, 9.75, 1.9, -30)
    guitar(k, 10.6, 1.3, -38, 'shop_teal')
    mic_stand(k, 9.6, -.6, -30)
    mic_stand(k, -9.55, -1.4, 40, False)
    wedge(k, -9.6, 3.35, 60)
    wedge(k, 9.7, 3.35, -60)
    flight_case(k, 10.35, -2.4, -14)
    flight_case(k, -10.4, -3.6, 18, 1.0, 'crowd_plum', 'CABLES')
    # a cable that somebody will trip over
    home(k)
    pts = [Vector((-9.2 - .5 * math.sin(t * 5), -3 + t * 5.6, GROUND + .02)) for t in (i / 18 for i in range(19))]
    for a, b in zip(pts, pts[1:]):
        d = b - a
        k.box((.05, d.length * 1.15, .04), (a + b) / 2, 'black', 0, 1, (0, 0, -math.degrees(math.atan2(d.x, d.y))))


# --------------------------------------------------------------- safari

def acacia(k, x, y, h=3.4, s=1.0, turn=0):
    """Flat on top, as if somebody had ironed it."""
    at(k, (x, y, GROUND), (0, 0, turn), s)
    rod(k, .2, h * .55, (0, 0, h * .27), 'wood', n=10, r2=.13)
    for a, lean, ln in ((20, 34, .62), (150, 40, .66), (265, 28, .58)):
        c = math.radians(a)
        t = math.radians(lean)
        d = Vector((math.cos(c) * math.sin(t), math.sin(c) * math.sin(t), math.cos(t)))
        ln *= h
        p = Vector((0, 0, h * .52)) + d * ln / 2
        rod(k, .095, ln, p, 'wood', n=8, r2=.05, rot=(-math.degrees(math.asin(d.y)), math.degrees(math.atan2(d.x, d.z)), 0))
        q = Vector((0, 0, h * .52)) + d * ln
        for i, (ox, oy, r) in enumerate(((0, 0, .95), (.5, .2, .66), (-.45, .3, .7), (.05, -.5, .62))):
            blob(k, r, (q.x + ox, q.y + oy, q.z + .06 * i), 'acacia' if i % 2 else 'acacia_dark', .3, 12, 6)


def tuft(k, x, y, s=1.0, m='straw', n=7, rng=None):
    at(k, (x, y, GROUND), (0, 0, (x * 57 + y * 31) % 360), s)
    for i in range(n):
        a = 2 * math.pi * i / n
        k.extrude([(-.035, 0), (.035, 0), (0, .5 + .16 * (i % 3))], .012, (.06 * math.cos(a), .06 * math.sin(a), 0), m, 'XZ', 0, 1,
                  (0, 0, math.degrees(a) + 90) if i % 2 else (14, 0, math.degrees(a) + 90))


def giraffe(k, x, y, face=0, s=1.0):
    """Standing still, which is most of what they do."""
    at(k, (x, y, GROUND), (0, 0, face), s)
    blob(k, .44, (0, .1, 1.62), 'giraffe', .82, 16, 8)
    blob(k, .4, (0, .46, 1.5), 'giraffe', .84, 14, 8)
    for sx in (-1, 1):
        for y0 in (-.16, .66):
            rod(k, .075, 1.36, (sx * .2, y0, .7), 'giraffe', n=8, r2=.1)
            rod(k, .085, .12, (sx * .2, y0, .07), 'wood', n=8)
    # neck and head
    a, b = Vector((0, -.12, 1.78)), Vector((0, -.86, 3.5))
    rod(k, .21, (b - a).length, (a + b) / 2, 'giraffe', n=12, r2=.12, rot=(23.3, 0, 0))
    k.box((.05, .1, 1.7), (0, -.4, 2.76), 'wood', .01, 1, (23.3, 0, 0))
    k.box((.2, .5, .2), (0, -1.06, 3.56), 'giraffe', .07, 2, (16, 0, 0))
    k.box((.17, .16, .15), (0, -1.28, 3.5), 'offwhite', .05, 2, (16, 0, 0))
    for sx in (-1, 1):
        rod(k, .025, .2, (sx * .06, -.86, 3.74), 'giraffe', n=6)
        blob(k, .045, (sx * .06, -.86, 3.86), 'wood', 1, 8, 5)
        k.box((.2, .05, .1), (sx * .19, -.86, 3.62), 'giraffe', .02, 1, (0, sx * 16, 0))
        blob(k, .034, (sx * .1, -1.06, 3.63), 'black', 1, 8, 5)
    # patches
    rng = random.Random(3)
    for i in range(16):
        t = i / 15
        p = a.lerp(b, t)
        side = 1 if i % 2 else -1
        r = .21 - .09 * t
        k.box((.03, .16, .17), (side * r * .93, p.y + .02, p.z), 'giraffe_spot', .01, 1, (23 + rng.uniform(-14, 14), 0, 0))
    for sx in (-1, 1):
        for y0, z0 in ((-.12, 1.72), (.14, 1.52), (.16, 1.82), (.44, 1.66), (.46, 1.38), (.7, 1.56)):
            d = math.sqrt(max(.02, 1 - ((y0 - .18) / .62) ** 2 - ((z0 - 1.6) / .5) ** 2))
            k.box((.03, .18, .17), (sx * .43 * d, y0, z0), 'giraffe_spot', .01, 1, (rng.uniform(-24, 24), 0, 0))
    rod(k, .022, .7, (0, .86, 1.2), 'giraffe', n=6, rot=(10, 0, 0))
    blob(k, .06, (0, .92, .84), 'wood', 1.4, 8, 5)


def zebra(k, x, y, face=0, s=1.0, grazing=False):
    at(k, (x, y, GROUND), (0, 0, face), s)
    bands = [(-.46 + i * .115) for i in range(9)]
    for i, y0 in enumerate(bands):
        t = (y0 + .0) / .52
        r = .3 * math.sqrt(max(.12, 1 - t * t * .8))
        k.cyl(r, .118, (0, y0, .86), 'white' if i % 2 else 'black', '-Y', .01, 16, seg=1)
    for sx in (-1, 1):
        for y0 in (-.34, .34):
            for j in range(4):
                rod(k, .06, .16, (sx * .15, y0, .12 + j * .155), 'white' if j % 2 else 'black', n=8)
    a = Vector((0, -.42, 1.0))
    b = Vector((0, -.86, .5)) if grazing else Vector((0, -.8, 1.46))
    d = b - a
    tilt = math.degrees(math.atan2(-d.y, d.z))
    for j in range(5):
        p = a.lerp(b, (j + .5) / 5)
        rod(k, .15 - .012 * j, d.length / 5 * 1.06, p, 'black' if j % 2 else 'white', n=12, rot=(tilt, 0, 0))
    dip = -36 if grazing else 0
    k.box((.19, .36, .2), (b.x, b.y - .12, b.z + (.0 if grazing else .02)), 'white', .06, 2, (20 - dip * -1.2, 0, 0))
    k.box((.16, .1, .14), (b.x, b.y - (.18 if grazing else .3), b.z - (.17 if grazing else .05)), 'black', .04, 2, (20 - dip * -1.2, 0, 0))
    for sx in (-1, 1):
        k.box((.05, .04, .14), (sx * .08, b.y + .02, b.z + .16), 'white', .015, 1)
        blob(k, .026, (sx * .1, b.y - .12, b.z + .06), 'black', 1, 6, 4)
    p = a.lerp(b, .5)
    k.box((.04, .1, d.length), (0, p.y + .13, p.z + .08), 'black', .01, 1, (tilt, 0, 0))
    rod(k, .02, .5, (0, .54, .72), 'black', n=6)


def termite(k, x, y, s=1.0):
    at(k, (x, y, GROUND), (0, 0, 40 * x), s)
    for dx, dy, r, h in ((0, 0, .5, 1.7), (.42, .1, .36, 1.05), (-.36, .16, .34, 1.2), (.05, -.36, .34, .72)):
        k.lathe([(0, 0), (r, 0), (r * .8, h * .3), (r * .62, h * .55), (r * .3, h * .85), (0, h)], (dx, dy, 0), 'termite', 'Z', 9, (0, dx * 9, 0))


def jeep(k, loc, face=0, s=1.0):
    at(k, loc, (0, 0, face), s)
    k.extrude([(-1.2, .3), (1.2, .3), (1.24, .56), (1.16, .74), (.5, .8), (.42, .84), (-1.2, .84)], 1.1, (0, 0, 0), 'khaki', 'XZ', .05, 2)
    k.box((.1, 1.02, .5), (.42, 0, 1.06), 'khaki_dark', .02, 1, (0, -16, 0))
    k.box((.03, .9, .38), (.435, 0, 1.08), 'window', 0, 1, (0, -16, 0))
    for sx in (-1.1, -.3, .34):
        for sy in (-1, 1):
            rod(k, .03, .9, (sx, sy * .5, 1.2), 'khaki_dark', n=6)
    k.box((1.7, 1.18, .07), (-.36, 0, 1.68), 'khaki', .02, 1)
    # a rack with everything that did not fit inside
    k.box((.7, .5, .24), (-.72, .1, 1.84), 'wood', .03, 1)
    k.box((.5, .4, .2), (-.08, -.2, 1.82), 'red', .04, 1)
    k.cyl(.11, .9, (-.3, .42, 1.82), 'cloth_soft', 'X', .03, 12, seg=1)
    for x in (-.86, -.3):
        k.box((.44, .5, .12), (x, 0, .92), 'wood', .03, 1)
        k.box((.1, .5, .36), (x - .2, 0, 1.08), 'wood', .03, 1)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.cyl(.3, .2, (sx * .78, sy * .54, .24), 'rubber', '-Y', .03, 16, seg=1)
            rod(k, .14, .22, (sx * .78, sy * .545, .24), 'khaki_dark', '-Y', 12)
    k.cyl(.29, .16, (-1.32, 0, .72), 'rubber', 'X', .03, 16, seg=1)
    for sy in (-1, 1):
        rod(k, .11, .05, (1.23, sy * .36, .6), 'lamp_glow', 'X', 12)
    k.box((.05, .4, .2), (1.23, 0, .58), 'khaki_dark', 0)
    k.box((.1, 1.2, .1), (1.3, 0, .34), 'satin', .02, 1)
    k.box((.9, .02, .2), (-.42, -.566, .6), 'offwhite', 0)
    k.text('SNAP-ARI', .15, (-.42, -.58, .598), 'black', f='wide', spacing=.86, depth=.003)
    # zebra stripes, painted by hand
    for i in range(5):
        for sy in (-1, 1):
            k.box((.07, .02, .36 - .03 * (i % 2)), (.38 + i * .16, sy * .556, .56), 'offwhite', 0, 1, (0, 14, 0))


def safari_tent(k, x, y, face=0, s=1.0):
    at(k, (x, y, GROUND), (0, 0, face), s)
    w, h, d = 2.3, 1.75, 2.0
    for sx in (-1, 1):
        k.extrude([(0, h), (sx * w / 2, .1), (sx * w / 2 + sx * .06, .1), (0, h + .08)][::sx], d, (0, 0, 0), 'canvas', 'XZ', 0)
        k.extrude([(0, h - .08), (sx * .62, .12), (sx * .98, .12)][::sx], .03, (0, -d / 2 + .02, 0), 'canvas_dark', 'XZ', 0)
        for sy in (-1, 1):
            rod(k, .015, .9, (sx * (w / 2 + .24), sy * .8, .3), 'offwhite', n=5, rot=(0, sx * -52, 0))
    k.extrude([(-w / 2, .1), (w / 2, .1), (0, h)], .03, (0, d / 2 - .02, 0), 'canvas_dark', 'XZ', 0)
    rod(k, .04, h + .2, (0, -d / 2, h / 2), 'wood', n=8)
    k.box((1.2, 1.5, .1), (0, 0, .1), 'red', .03, 1)
    k.box((1.2, .4, .16), (0, .6, .16), 'offwhite', .06, 1)
    k.xf = k.xf @ Matrix.Translation((.26, -d / 2 - .1, 1.3))
    k.box((.13, .13, .2), (0, 0, 0), 'lamp_glow', .03, 1)
    k.box((.17, .17, .04), (0, 0, .12), 'graphite', .01, 1)


def campfire(k, x, y):
    at(k, (x, y, GROUND))
    for i in range(9):
        a = 2 * math.pi * i / 9
        blob(k, .1, (.36 * math.cos(a), .36 * math.sin(a), .05), 'regolith' if i % 2 else 'pavement', .8, 8, 5)
    for i in range(4):
        rod(k, .05, .56, (0, 0, .14), 'wood', n=7, rot=(68, 0, i * 45))
    for r, h, m in ((.2, .52, 'flame'), (.12, .36, 'flame_hot')):
        k.lathe([(0, 0), (r, .06), (r * .8, h * .4), (0, h)], (0, -.02 if m == 'flame' else -.07, .1), m, 'Z', 9)


def signpost(k, x, y, face=0):
    at(k, (x, y, GROUND), (0, 0, face))
    rod(k, .06, 1.7, (0, 0, .85), 'wood', n=8)
    for z, t, s, m in ((1.5, 'LIONS', 1, 'offwhite'), (1.14, 'ALSO LIONS', -1, 'offwhite'), (.78, 'GIFT SHOP', 1, 'yellow')):
        w = 1.24
        k.extrude([(-w / 2, -.14), (w / 2, -.14), (w / 2 + .18, 0), (w / 2, .14), (-w / 2, .14)] if s > 0 else [(w / 2, .14), (-w / 2, .14), (-w / 2 - .18, 0), (-w / 2, -.14), (w / 2, -.14)],
                  .05, (s * .2, -.08, z), m, 'XZ', .008, 1, (0, s * 3, 0))
        k.text(t, .16, (s * .2, -.112, z), 'black', f='wide', spacing=.84, depth=.003)


@scene('safari')
def safari(kit):
    rng = random.Random(21)
    k = kit('Table')
    ground(k, 'savanna')
    sky(k, 'sky_safari')
    for x, y, rx in ((-6, 7.4, 3.2), (5, 8.9, 3.8), (11.4, 1.2, 2.2), (-11.6, -1.4, 2.1), (0, 10.4, 5)):
        at(k, (x, y, GROUND))
        blob(k, rx, (0, 0, -.02), 'savanna_light', .012, 22, 6)
    # hills a long way off, then the waterhole
    for x, w, h, m in ((-15, 11, 2.0, 'hill_dry'), (-5.4, 12, 1.25, 'hill_dry'), (5.4, 11, 1.7, 'hill_dry'), (15.6, 12, 2.3, 'hill_dry')):
        home(k)
        n = 12
        top = [(x - w / 2 + w * i / n, h * math.sin(math.pi * i / n) ** .8 * (1 + .1 * math.sin(i * 2.4))) for i in range(n + 1)]
        k.extrude(top, 1.0, (0, 13.0 - abs(x) * .09, GROUND), m, 'XZ', 0)
    at(k, (2.6, 9.7, GROUND), s=1.0)
    n = 36
    edge = [((2.5 + .22 * math.sin(3 * a) + .12 * math.sin(5 * a + 1)) * math.cos(a), (1.02 + .1 * math.sin(4 * a)) * math.sin(a)) for a in (2 * math.pi * i / n for i in range(n))]
    k.extrude([(px * 1.1, py * 1.16) for px, py in edge], .05, (0, 0, .015), 'termite', 'XY', 0)
    k.extrude(edge, .05, (0, 0, .035), 'sea', 'XY', 0)
    k.extrude([(px * .6, py * .55) for px, py in edge], .05, (.2, .06, .04), 'sea_deep', 'XY', 0)

    k = kit('Sweep')
    surface(k)
    # a groundsheet with a canvas hem and rope through its eyelets
    mid, deep = (SWEEP_BACK + SWEEP_FRONT) / 2, SWEEP_BACK - SWEEP_FRONT
    k.box((SWEEP_W + .5, .25, .07), (0, SWEEP_BACK + .125, -.03), 'canvas_dark', .015, 1)
    k.box((SWEEP_W + .5, .25, .06), (0, SWEEP_FRONT - .125, -.04), 'canvas_dark', .015, 1)
    for i in range(18):
        rod(k, .06, .014, (-8.3 + i * .976, SWEEP_BACK + .125, .01), 'gold', n=10)
    for s in (-1, 1):
        k.box((.25, deep, .07), (s * (EDGE + .125), mid, -.03), 'canvas_dark', .015, 1)
        for i in range(10):
            rod(k, .06, .014, (s * (EDGE + .125), SWEEP_FRONT + .5 + i * 1.05, .01), 'gold', n=10)
        for y in (SWEEP_FRONT + .1, mid, SWEEP_BACK - .1):
            rod(k, .045, .34, (s * (EDGE + .62), y, -.0), 'wood_light', n=7, rot=(0, s * 24, 0))
            rod(k, .015, .5, (s * (EDGE + .38), y, .03), 'offwhite', 'X', 5)

    k = kit('Lights')
    at(k, (-5.4, 13.35, 2.7))
    rod(k, 1.05, .06, (0, 0, 0), 'sun_low', '-Y', 40)
    for x, z, w in ((-8.6, 4.0, 2.4), (-2.6, 3.3, 1.9), (2.4, 4.4, 2.8), (8.6, 3.5, 2.2), (-13, 5.2, 3), (13.6, 5.4, 3), (0, 6.4, 3.6)):
        at(k, (x, 13.05, z))
        k.box((w, .06, .09), (0, 0, 0), 'cloud_warm', .04, 2)
        k.box((w * .55, .06, .08), (w * .2, .03, .14), 'cloud_warm', .035, 2)
    # a herd so far away that it casts no shadow anybody could see
    for i in range(7):
        x = -3.6 + i * .82 + .2 * (i % 3)
        at(k, (x, 12.1, .42), (0, 0, 90), .34)
        k.box((.34, .9, .46), (0, 0, .5), 'graphite', .12, 2)
        for sx in (-1, 1):
            for sy in (-1, 1):
                k.box((.08, .08, .4), (sx * .1, sy * .32, .2), 'graphite', 0)
        k.box((.2, .3, .24), (0, -.55, .56), 'graphite', .06, 1)

    k = kit('Props')
    acacia(k, -9.4, 7.4, 3.7, 1.0, 12)
    acacia(k, 8.4, 11.4, 3.2, .9, 80)
    acacia(k, 12.6, 6.4, 3.6, 1.0, 140)
    acacia(k, -13.6, 3.4, 3.3, .95, 60)
    giraffe(k, -5.9, 8.4, 64, 1.0)
    giraffe(k, -7.4, 10.2, 40, .74)
    zebra(k, 5.7, 8.7, -64, .92, True)
    zebra(k, -.4, 9.1, 100, .92)
    jeep(k, (9.0, 7.6, GROUND), 196, 1.12)
    safari_tent(k, 11.0, 3.6, -44, 1.0)
    campfire(k, 9.75, 1.55)
    signpost(k, -9.7, 2.5, 14)
    termite(k, -10.3, .2)
    termite(k, 3.6, 11.4, .7)
    # what a photographer takes along
    at(k, (10.3, -1.4, GROUND), (0, 0, -24))
    k.box((1.1, .7, .5), (0, 0, .28), 'wood', .05, 2)
    for sx in (-.36, .36):
        k.box((.08, .74, .54), (sx, 0, .28), 'leather_plain', .02, 1)
    k.box((.5, .36, .28), (-.1, 0, .68), 'black', .05, 2)
    k.cyl(.17, .5, (-.1, -.4, .68), 'canvas', '-Y', .02, 18, seg=1)
    k.cyl(.19, .1, (-.1, -.66, .68), 'black', '-Y', .02, 18, seg=1)
    k.cyl(.15, .02, (-.1, -.715, .68), 'glass_blue', '-Y', .003, 18, seg=1)
    at(k, (9.75, -3.3, GROUND), (0, 0, 30))
    k.lathe([(0, .0), (.42, .02), (.44, .05), (.2, .1), (.19, .25), (.12, .29), (0, .28)], (0, 0, 0), 'canvas', 'Z', 20)
    k.torus(.2, .022, (0, 0, .11), 'leather_plain', 'Z', 20, 5)
    for x, y, r in ((-9.8, -2.6, .42), (-10.6, -2.0, .6), (-9.5, -3.7, .22), (10.9, -3.0, .5), (7.4, 9.7, .4), (-2.7, 10.7, .5)):
        rock(k, x, y, r, rng, 'termite')
    for i in range(70):
        s = rng.choice((-1, 1))
        if i < 34:
            x, y = s * rng.uniform(9.3, 12.8), rng.uniform(-4.8, 6.0)
        else:
            x, y = rng.uniform(-12, 12), rng.uniform(6.5, 11.6)
            if ((x - 2.6) / 3) ** 2 + ((y - 9.7) / 1.5) ** 2 < 1:
                continue
        tuft(k, x, y, rng.uniform(.5, 1.05), rng.choice(('straw', 'straw', 'acacia')))


@scene('studio')
def studio(kit):
    """Already built by build_arena.py: only its picture is taken here."""


# --------------------------------------------------------------- pictures

VIEWS = {
    # eye and target in Blender's axes, vertical field of view
    'shop': ((0, -16.6, 15.2), (0, -1.4, 0), 30),
    'title': ((0, -16.6, 4.6), (0, 0, .95), 22),
    'results': ((0, -19, 6.5), (0, 0, 1.2), 22),
    'thumb': ((0, -21, 11.5), (0, 1.6, .5), 30),
}


def photograph(glb, shots):
    lib.reset()
    sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=glb)
    hidden = [o for o in sc.objects if o.name.startswith('Bench')]
    for o in sc.objects:
        o.visible_shadow = o.name not in ('Table', 'Sweep', 'Lights')
    cam = lib.setup_studio(480)
    for o in list(sc.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    sc.render.film_transparent = False
    sc.render.image_settings.color_mode = 'RGB'
    try:
        sc.view_settings.view_transform = 'Khronos PBR Neutral'
        sc.view_settings.look = 'None'
    except TypeError:
        sc.view_settings.view_transform = 'Standard'
    sc.view_settings.exposure = 0
    for direction, power, colour in (((-8, -7, 15), 3.0, (1, .95, .88)), ((9, -6, 6), .9, (.86, .91, 1))):
        li = bpy.data.lights.new('sun', 'SUN')
        li.energy, li.color, li.angle = power, colour, .06
        ob = bpy.data.objects.new('sun', li)
        ob.rotation_euler = Vector(direction).to_track_quat('Z', 'Y').to_euler()
        sc.collection.objects.link(ob)
    extra = []
    if any(v != 'thumb' for v, _, _ in shots):
        extra = stand_ins(sc)
    for view, path, width in shots:
        eye, target, fov = VIEWS[view]
        for o in hidden:
            o.hide_render = view != 'shop'
        for o in extra:
            o.hide_render = view == 'thumb'
        cam.data.sensor_fit = 'VERTICAL'
        cam.data.angle_y = math.radians(fov)
        cam.data.clip_end = 200
        cam.location = eye
        cam.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.resolution_x, sc.render.resolution_y = width, width * 9 // 16
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)


def look_around(glb, path):
    """Everything seen from the middle of the table, as one picture: the middle of it is +x, the left edge -x."""
    lib.reset()
    sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=glb)
    for o in sc.objects:
        if o.name.startswith('Bench'):
            o.hide_render = True
        o.visible_shadow = o.name not in ('Table', 'Sweep', 'Lights')
    # The paper changes colour all the time, so it is left out of the reflection.
    for slot in (s for o in sc.objects for s in o.material_slots if s.material and s.material.name.startswith('paper')):
        slot.material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.55, .52, .48, 1)
    cam = lib.setup_studio(480)
    for o in list(sc.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    li = bpy.data.lights.new('sun', 'SUN')
    li.energy = 3.0
    ob = bpy.data.objects.new('sun', li)
    ob.rotation_euler = Vector((-8, -7, 15)).to_track_quat('Z', 'Y').to_euler()
    sc.collection.objects.link(ob)
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    sc.render.film_transparent = False
    sc.render.image_settings.color_mode = 'RGB'
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = 0
    cam.data.type = 'PANO'
    (cam.data if hasattr(cam.data, 'panorama_type') else cam.data.cycles).panorama_type = 'EQUIRECTANGULAR'
    cam.location = (0, 0, .9)
    cam.rotation_euler = (math.radians(90), 0, math.radians(-90))
    sc.render.resolution_x, sc.render.resolution_y = 512, 256
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def stand_ins(sc):
    """Cameras on the corners and middle of the board, to judge scale and what is covered."""
    out = []
    spots = {'aewon': (-6, 3.4), 'rolly': (6, 3.4), 'coolpicks': (-6, -3.4), 'zero12': (6, -3.4), 'eozarr5': (0, 0)}
    for id_, (x, y) in spots.items():
        before = set(sc.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'blender', 'models', id_ + '.glb'))
        for o in set(sc.objects) - before:
            if o.parent is None:
                o.location.x += x
                o.location.y += y
            out.append(o)
    return out


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    thumbs = os.path.join(ROOT, 'public', 'sets')
    preview = os.path.join(ROOT, 'blender', 'preview')
    os.makedirs(thumbs, exist_ok=True)
    for id_ in [a for a in args if not a.startswith('--')] or list(SCENES):
        path = os.path.join(ROOT, 'blender', 'models', 'arena.glb' if id_ == 'studio' else f'set_{id_}.glb')
        if id_ != 'studio':
            lib.reset()
            kits = {}

            def kit(name):
                kits[name] = Kit()
                return kits[name]
            SCENES[id_](kit)
            kits['Bench'] = Kit()
            bench(kits['Bench'])
            objs = []
            for name in ('Table', 'Sweep', 'Bench', 'Lights', 'Props'):
                home(kits[name])
                objs.append(kits[name].join(name, weighted=name not in ('Table', 'Sweep')))
            counts = ' '.join(f'{o.name}={extras.triangles([o])}' for o in objs)
            lib.export_glb(path, objs)
            print(f'BUILT set_{id_} tris={extras.triangles(objs)} {counts}')
        if id_ != 'studio' and ('--around' in args or '--no-render' not in args):
            look_around(path, os.path.join(thumbs, f'{id_}-around.webp'))
            print(f'BUILT the view around {id_}')
        shots = [('thumb', os.path.join(thumbs, f'{id_}.webp'), 480)]
        if '--shots' in args:
            os.makedirs(preview, exist_ok=True)
            shots += [(v, os.path.join(preview, f'set_{id_}_{v}.webp'), 960) for v in ('shop', 'title', 'results')]
        if '--no-render' not in args and '--around' not in args:
            photograph(path, shots)
            print(f'BUILT picture of {id_}')


if __name__ == '__main__':
    main()
