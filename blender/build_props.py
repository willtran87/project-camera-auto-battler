"""Builds the small things that come and go: kit worn by cameras, badges, debris, the apple box.

blender -b -P blender/build_props.py -- [--preview] [ids...]

Each becomes blender/models/<id>.glb with one node, Kit, whose origin is where it is attached:
  on top       kit_speedlight, kit_raincover, kit_cloth (origin at the base), straps (origin at the top centre)
  on a side    kit_tele, kit_nifty, kit_grip, kit_sdcard (origin touches the camera, the thing extends along +x)
  front corner kit_uvfilter (origin at the camera's top front corner)
  on the back  kit_tripod (origin touches the back, the thing extends away from the lens)
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402

import extras  # noqa: E402
import lib  # noqa: E402
from extras import blob, low_glass, ribbon, rod, sheet  # noqa: E402
from lib import Kit, ROOT, euler  # noqa: E402

PROPS = {}


def prop(id_, yaw=-28, pitch=18):
    def deco(fn):
        PROPS[id_] = (fn, yaw, pitch)
        return fn
    return deco


# --------------------------------------------------------------- kit

@prop('kit_speedlight')
def kit_speedlight(k):
    k.box((.15, .13, .04), (0, 0, .02), 'satin', .008, 1)
    k.box((.17, .13, .24), (0, 0, .16), 'black_soft', .02, 2)
    k.box((.3, .22, .19), (0, -.03, .36), 'black', .035, 2)
    k.box((.25, .02, .135), (0, -.142, .36), 'flash', .01, 1)
    k.box((.11, .014, .08), (0, -.068, .16), 'red', .005, 1)


@prop('kit_grip')
def kit_grip(k):
    k.box((.05, .16, .4), (.025, 0, 0), 'satin', .01, 1)
    k.box((.19, .24, .5), (.13, 0, 0), 'black', .045, 2)
    k.box((.06, .2, .3), (.215, 0, -.04), 'rubber', .025, 2)
    k.cyl(.045, .05, (.13, 0, .265), 'red', bevel=.01, n=16)
    k.box((.1, .014, .1), (.12, -.122, .1), 'yellow', .004, 1)
    for x in (.09, .15):
        k.box((.035, .014, .05), (x, -.122, -.12), 'gold', .003, 1)


@prop('kit_tripod', yaw=150)
def kit_tripod(k):
    k.xf = euler((0, 38, 0))
    for i in range(3):
        a = math.radians(90 + i * 120)
        x, y = .055 * math.cos(a), .11 + .055 * math.sin(a)
        k.cyl(.036, .78, (x, y, -.12), 'black', n=12, bevel=.008, seg=1)
        k.cyl(.044, .06, (x, y, -.08), 'red', n=12, bevel=.006, seg=1)
        k.cyl(.044, .06, (x, y, -.52), 'rubber', n=12, bevel=.01, seg=1)
    k.cyl(.105, .12, (0, .11, .3), 'satin', n=18, bevel=.015, seg=1)
    k.cyl(.075, .1, (0, .11, .42), 'black', 'X', n=16, bevel=.01, seg=1)
    k.box((.24, .18, .04), (0, .11, .5), 'black', .01, 1)
    k.box((.26, .1, .05), (0, .05, .05), 'orange', .012, 1)
    k.xf = euler((0, 0, 0))


@prop('kit_tele', yaw=24)
def kit_tele(k):
    k.box((.06, .12, .1), (.03, .02, 0), 'satin', .012, 1)
    x = .19
    k.cyl(.12, .14, (x, .13, 0), 'white', '-Y', n=22, bevel=.012, seg=1)
    k.knurl(.135, .1, (x, .02, 0), 'rubber', '-Y', 14, .012)
    k.cyl(.13, .1, (x, -.08, 0), 'white', '-Y', n=22, r2=.155, bevel=.008, seg=1)
    k.cyl(.16, .02, (x, -.135, 0), 'red', '-Y', n=22, bevel=.004, seg=1)
    k.lathe([(.155, 0), (.158, .15), (.145, .16), (.128, .13)], (x, -.14, 0), 'black', '-Y', 22)
    low_glass(k, (x, -.265, 0), .13, 'glass_blue')


@prop('kit_nifty', yaw=24)
def kit_nifty(k):
    k.box((.06, .1, .1), (.03, 0, 0), 'satin', .012, 1)
    x = .2
    k.cyl(.13, .05, (x, .06, 0), 'satin', '-Y', n=22, bevel=.008, seg=1)
    k.knurl(.155, .09, (x, -.01, 0), 'rubber', '-Y', 16, .013)
    k.cyl(.15, .025, (x, -.065, 0), 'gold', '-Y', n=22, bevel=.004, seg=1)
    k.lathe([(.15, 0), (.152, .06), (.14, .07), (.122, .045)], (x, -.075, 0), 'black', '-Y', 22)
    low_glass(k, (x, -.115, 0), .125, 'glass_purple')


@prop('kit_uvfilter')
def kit_uvfilter(k):
    # An arm from the corner, with the filter hinged off its end so it never covers the lens.
    k.box((.07, .07, .05), (0, 0, .02), 'satin', .01, 1)
    rod(k, .018, .22, (0, -.07, .09), 'satin', rot=(48, 0, 0))
    c = (0, -.17, .3)
    k.knurl(.185, .05, c, 'black', '-Y', 20, .01)
    k.lathe([(.18, 0), (.175, .012), (.155, .012), (.15, 0)], (0, -.195, .3), 'gold', '-Y', 26)
    low_glass(k, (0, -.19, .3), .155, 'glass_purple', .1)
    rod(k, .15, .012, (0, -.142, .3), 'glass_core', '-Y', 22)


@prop('kit_sdcard')
def kit_sdcard(k):
    k.box((.05, .1, .34), (.02, 0, 0), 'black_soft', .012, 1)
    pts = [(.03, -.15), (.36, -.15), (.36, .08), (.29, .15), (.03, .15)]
    k.extrude(pts, .055, (0, 0, 0), 'black', 'XZ', .008, 1)
    k.box((.2, .012, .21), (.215, -.028, -.02), 'red', .004, 1)
    k.text('128', .085, (.215, -.036, -.02), 'ink', depth=.002)
    for i in range(4):
        k.box((.05, .01, .035), (.075, -.029, .1 - i * .066), 'gold', .002, 1)


def drape(half, drop, y0, y1, n):
    """From one shoulder of the camera to the other, dipping below the lens."""
    pts, across = [], []
    for i in range(n + 1):
        t = math.pi * i / n
        s = math.sin(t)
        pts.append((half * math.cos(t), -y0 - (y1 - y0) * min(1, s * 1.35), -drop * s ** .8))
        across.append((.18 * math.cos(t), -1, .12))
    return pts, across


@prop('kit_strap', yaw=-20)
def kit_strap(k):
    pts, across = drape(.53, .74, .02, .3, 24)
    ribbon(k, pts, [(math.cos(math.pi * i / 24) * .9, -.25, -math.sin(math.pi * i / 24)) for i in range(25)], .085, .024,
           ('red', 'offwhite', 'blue'), 2)
    for s in (-1, 1):
        k.torus(.045, .013, (s * .53, 0, 0), 'chrome', 'X', 12, 6)


@prop('lookstrap', yaw=-20)
def lookstrap(k):
    n = 24
    pts, _ = drape(.5, .66, .04, .27, n)
    out = [(math.cos(math.pi * i / n) * .9, -.25, -math.sin(math.pi * i / n)) for i in range(n + 1)]
    ribbon(k, pts, out, .1, .022, ('strap_white',))
    front = [(x, y - .008, z) for x, y, z in pts]
    ribbon(k, front, out, .034, .022, ('strap_weave', 'strap_white'))
    for s in (-1, 1):
        k.torus(.045, .013, (s * .5, 0, 0), 'strap_white', 'X', 12, 6)


@prop('kit_raincover')
def kit_raincover(k):
    # A fisherman's rain hat: fits any camera, whatever is on its top plate.
    k.lathe([(0, .3), (.12, .29), (.215, .23), (.25, .1), (.25, .055), (.36, .012), (.41, -.03), (.4, -.05), (.34, -.012),
             (.24, .03), (0, .03)], (0, 0, .03), 'yellow', 'Z', 26)
    k.torus(.253, .016, (0, 0, .1), 'black', 'Z', 26, 6)
    k.cyl(.03, .03, (0, 0, .335), 'yellow', n=12, bevel=.008, seg=1)
    for a, r, z in ((-70, .235, .2), (-110, .245, .16), (-35, .24, .18), (-95, .34, .055)):
        c = math.radians(a)
        blob(k, .026, (r * math.cos(c), r * math.sin(c), z), 'screen', 1.2, 8, 5)


@prop('kit_cloth', pitch=26)
def kit_cloth(k):
    def fall(u, v):
        x, y = (u - .5) * .66, (v - .5) * .56
        over = max(0, abs(x) - .2) * 1.5 + max(0, abs(y) - .17) * 1.6
        ripple = .012 * math.sin(x * 26) * min(1, over * 6)
        squeeze = 1 - .25 * min(1, over)
        return (x * squeeze + .02, y * squeeze, .035 - over + ripple)
    sheet(k, 10, 8, fall, .02, 'cloth_soft')
    k.cyl(.075, .16, (.06, 0, .12), 'white', n=18, bevel=.02)
    k.cyl(.045, .05, (.06, 0, .225), 'blue', n=14, bevel=.008, seg=1)
    k.box((.045, .1, .035), (.06, -.025, .262), 'blue', .008, 1)


# --------------------------------------------------------------- table and looks

@prop('applebox', pitch=30)
def applebox(k):
    w, d, h = 1.15, .9, .24
    k.box((w, d, .04), (0, 0, h - .02), 'wood_light', .012, 2)
    k.box((w, d, .04), (0, 0, .02), 'wood_light', .012, 2)
    for s in (-1, 1):
        k.box((w - .02, .05, h - .05), (0, s * (d / 2 - .035), h / 2), 'wood_light', .008, 1)
        k.box((.05, d - .02, h - .05), (s * (w / 2 - .035), 0, h / 2), 'wood_light', .008, 1)
        k.box((.012, .34, .085), (s * (w / 2 - .008), 0, h / 2 + .01), 'black_soft', .005, 2)
        for t in (-1, 1):
            rod(k, .016, .006, (s * .52, t * .4, h - .003), 'wood', n=8)
    k.text('BOXX', .1, (0, -d / 2 + .008, h / 2), 'wood', f='wide', spacing=.95, depth=.003)
    for s in (-1, 1):
        k.box((.14, .008, .12), (s * .47, -d / 2 + .008, h / 2), 'red', .003, 1)


def badge(k, outline, m, depth=.03):
    """An enamel pin: colour set in a gold edge."""
    cx = sum(p[0] for p in outline) / len(outline)
    cz = sum(p[1] for p in outline) / len(outline)
    small = [(cx + (x - cx) * .8, cz + (z - cz) * .8) for x, z in outline]
    k.extrude(outline, depth, (0, -depth / 2, 0), 'gold', 'XZ', .006, 1)
    k.extrude(small, .012, (0, -depth - .004, 0), m, 'XZ', .004, 1)


@prop('sticker_star', yaw=-20, pitch=6)
def sticker_star(k):
    pts = []
    for i in range(10):
        a = math.radians(90 + 36 * i)
        r = .125 if i % 2 == 0 else .062
        pts.append((r * math.cos(a), r * math.sin(a)))
    badge(k, pts, 'yellow')


@prop('sticker_heart', yaw=-20, pitch=6)
def sticker_heart(k):
    pts = []
    for i in range(28):
        t = 2 * math.pi * i / 28
        pts.append((.0069 * 16 * math.sin(t) ** 3,
                    .0069 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) + .015))
    badge(k, pts, 'red')


@prop('sticker_bolt', yaw=-20, pitch=6)
def sticker_bolt(k):
    pts = [(.03, .13), (-.09, -.02), (-.012, -.02), (-.04, -.13), (.09, .035), (.012, .035)]
    k.cyl(.12, .024, (0, -.012, 0), 'gold', '-Y', n=26, bevel=.006, seg=1)
    k.cyl(.103, .014, (0, -.026, 0), 'blue', '-Y', n=26, bevel=.003, seg=1)
    k.extrude([(x * .74, z * .74) for x, z in pts], .014, (0, -.037, 0), 'yellow', 'XZ', .003, 1)


@prop('sticker_smile', yaw=-20, pitch=6)
def sticker_smile(k):
    k.cyl(.12, .024, (0, -.012, 0), 'gold', '-Y', n=26, bevel=.006, seg=1)
    k.cyl(.103, .014, (0, -.026, 0), 'yellow', '-Y', n=26, bevel=.003, seg=1)
    for s in (-1, 1):
        k.box((.02, .01, .042), (s * .036, -.036, .03), 'black', .004, 1)
    arc = []
    for r, order in ((.066, range(9)), (.049, range(8, -1, -1))):
        arc += [(r * math.cos(math.radians(200 + 140 * i / 8)), r * math.sin(math.radians(200 + 140 * i / 8)) + .004) for i in order]
    k.extrude(arc, .01, (0, -.036, 0), 'black', 'XZ', 0)


# --------------------------------------------------------------- what a knocked-out camera drops

@prop('bit_cap', pitch=40)
def bit_cap(k):
    k.knurl(.12, .035, (0, 0, 0), 'black', 'Z', 9, .01)
    rod(k, .09, .012, (0, 0, .02), 'black_soft', n=18)
    k.box((.085, .02, .012), (0, 0, .028), 'offwhite', 0)


@prop('bit_battery', pitch=30)
def bit_battery(k):
    k.cyl(.05, .13, (0, 0, -.02), 'black', n=14, bevel=.006, seg=1)
    k.cyl(.0505, .05, (0, 0, .055), 'gold', n=14, bevel=.006, seg=1)
    rod(k, .02, .016, (0, 0, .086), 'chrome')


@prop('bit_roll', pitch=26)
def bit_roll(k):
    rod(k, .07, .15, (0, 0, 0), 'yellow', n=16)
    for s in (-1, 1):
        rod(k, .076, .018, (0, 0, s * .078), 'black', n=16)
    rod(k, .03, .035, (0, 0, .1), 'black')
    k.box((.09, .012, .11), (.105, -.045, 0), 'graphite', 0)
    k.box((.012, .146, .05), (-.03, 0, .01), 'red', 0)


@prop('bit_screw', pitch=26)
def bit_screw(k):
    k.cyl(.055, .03, (0, 0, .06), 'chrome', n=14, bevel=.008, seg=1)
    k.box((.085, .016, .012), (0, 0, .074), 'black', 0)
    rod(k, .024, .11, (0, 0, -.005), 'satin', n=9)
    for z in (-.045, -.015, .015):
        k.lathe([(.02, -.012), (.036, 0), (.02, .012)], (0, 0, z), 'chrome', 'Z', 9)


@prop('bit_glass', pitch=30)
def bit_glass(k):
    k.extrude([(-.09, -.06), (.06, -.085), (.1, .01), (.0, .1), (-.05, .04)], .022, (0, 0, 0), 'shard', 'XZ', .006, 1)


# What changes a camera's kind sits where you would look for it: a prism or propellers on top, a red
# dot on the front, a back on the back. kit_reddot has its origin on the camera's front.

@prop('kit_mirrorbox')
def kit_mirrorbox(k):
    k.extrude([(-.24, 0), (.24, 0), (.22, .08), (.08, .21), (-.08, .21), (-.22, .08)], .32, (0, 0, 0), 'satin', 'XZ', .014, 2)
    k.box((.26, .014, .08), (0, -.166, .06), 'black', .004, 1)
    k.text('SLR', .075, (0, -.174, .06), 'ink', f='slab')
    k.box((.16, .02, .09), (0, .162, .07), 'glass_blue', .004, 1)


@prop('kit_digiback', yaw=150)
def kit_digiback(k):
    k.box((.62, .16, .5), (0, .08, 0), 'black', .035, 2)
    k.box((.52, .02, .36), (0, .165, .02), 'screen_sun', .006, 1)
    k.box((.52, .024, .11), (0, .167, -.1), 'green', .002, 1)
    k.box((.2, .12, .06), (.14, .08, .26), 'orange', .014, 2)


@prop('kit_helmet', pitch=22)
def kit_helmet(k):
    k.lathe([(0, 0), (.4, 0), (.41, .05), (.37, .18), (.26, .28), (.12, .325), (0, .33)], (0, 0, 0), 'yellow', 'Z', 26)
    k.torus(.4, .028, (0, 0, .015), 'black', 'Z', 26, 6)
    for x in (-.13, .13):
        k.torus(.375, .018, (x, 0, .0), 'black', 'X', 18, 5, (90, 0, 0), 180)
    k.box((.14, .1, .07), (0, -.2, .3), 'graphite', .02, 1, (24, 0, 0))


@prop('kit_propellers', pitch=30)
def kit_propellers(k):
    k.box((.2, .22, .07), (0, 0, .035), 'orange', .02, 2)
    for s in (-1, 1):
        k.box((.44, .06, .035), (s * .26, 0, .06), 'black', .012, 1, (0, -s * 8, 0))
        k.cyl(.05, .1, (s * .46, 0, .1), 'graphite', n=16, seg=1)
        for t in (0, 180):
            k.extrude([(.02, -.014), (.08, -.05), (.25, -.036), (.27, 0), (.25, .018), (.08, .026), (.02, .014)], .012, (s * .46, 0, .165), 'red' if s > 0 else 'black_soft', 'XY', .003, 1, (8, 0, t + 30 * s))
        k.cyl(.022, .04, (s * .46, 0, .175), 'chrome', n=10, seg=1)


@prop('kit_cinecage', yaw=24)
def kit_cinecage(k):
    k.box((.04, .34, .06), (.02, 0, .17), 'graphite', .012, 1)
    k.box((.04, .34, .06), (.02, 0, -.17), 'graphite', .012, 1)
    for y in (-.13, .13):
        k.cyl(.028, .44, (.06, y, 0), 'graphite', n=12, seg=1)
    k.cyl(.05, .34, (.13, 0, .0), 'wood', bevel=.02, n=16)
    for z in (-.18, .18):
        k.box((.12, .09, .045), (.08, 0, z), 'red', .014, 1)


@prop('kit_instantback', yaw=150)
def kit_instantback(k):
    k.box((.62, .18, .52), (0, .09, 0), 'offwhite', .04, 2)
    for i, c in enumerate(('blue', 'green', 'yellow', 'orange', 'red')):
        k.box((.036, .014, .36), (-.072 + i * .036, .184, .05), c, .002, 1)
    k.box((.44, .05, .03), (0, .18, -.17), 'black', .006, 1)
    k.box((.38, .18, .01), (0, .27, -.185), 'print_white', 0, 1, (-8, 0, 0))
    k.box((.3, .1, .008), (0, .25, -.178), 'print_photo', 0, 1, (-8, 0, 0))


@prop('kit_reddot', yaw=-16, pitch=8)
def kit_reddot(k):
    k.cyl(.12, .022, (0, -.011, 0), 'red', '-Y', .008, 30, seg=1)
    k.text('Leeka', .085, (0, -.026, .002), 'ink', f='script')


@prop('kit_leakytape', yaw=24)
def kit_leakytape(k):
    # a strip across the corner and round the side, coming loose at the end
    k.box((.016, .3, .11), (.006, -.02, .06), 'orange', .003, 1, (14, 0, 0))
    k.box((.016, .26, .11), (.012, -.03, -.07), 'orange', .003, 1, (-12, 0, 0))
    k.box((.13, .1, .012), (.07, .13, .08), 'orange', .002, 1, (0, -32, 14))
    k.text('LEAK', .06, (.018, -.02, .06), 'black', 'right', 'wide', spacing=.85)


# --------------------------------------------------------------- output

def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    preview = '--preview' in args
    for id_ in [a for a in args if not a.startswith('--')] or list(PROPS):
        fn, yaw, pitch = PROPS[id_]
        lib.reset()
        k = Kit()
        fn(k)
        ob = k.join('Kit')
        bpy.context.view_layer.update()
        path = os.path.join(ROOT, 'blender', 'models', id_ + '.glb')
        lib.export_glb(path, [ob])
        if preview:
            out = os.path.join(ROOT, 'blender', 'preview')
            os.makedirs(out, exist_ok=True)
            lib.frame_and_render(lib.setup_studio(192), [ob], os.path.join(out, f'prop_{id_}.webp'), yaw=yaw, pitch=pitch)
        lo = [min(v.co[i] for v in ob.data.vertices) for i in range(3)]
        hi = [max(v.co[i] for v in ob.data.vertices) for i in range(3)]
        print(f'BUILT {id_:14s} tris={extras.triangles([ob]):5d} '
              f'x {lo[0]:.2f}..{hi[0]:.2f} y {lo[1]:.2f}..{hi[1]:.2f} z {lo[2]:.2f}..{hi[2]:.2f}')


if __name__ == '__main__':
    main()
