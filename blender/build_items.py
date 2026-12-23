"""Renders the kit (item) icons: public/items/<id>.webp

blender -b -P blender/build_items.py -- [ids...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Matrix  # noqa: E402

import lib  # noqa: E402
from lib import Kit, ROOT, euler  # noqa: E402

ITEMS = {}


def item(id_, yaw=-28, pitch=18):
    def deco(fn):
        ITEMS[id_] = (fn, yaw, pitch)
        return fn
    return deco


@item('speedlight')
def speedlight(k):
    k.box((.3, .22, .6), (0, 0, .42), 'black_soft', .03, 3)
    k.box((.46, .34, .3), (0, -.05, .88), 'black', .05, 4)
    k.box((.38, .03, .21), (0, -.225, .88), 'flash', .02, 2)
    k.box((.22, .02, .12), (0, -.112, .5), 'red', .01, 2)
    k.box((.2, .16, .07), (0, 0, .1), 'satin', .012, 2)
    k.text('ZAP', .09, (0, -.126, .5), 'ink', f='wide')


@item('grip')
def grip(k):
    k.box((1.1, .36, .26), (0, 0, .16), 'black', .06, 4)
    k.box((.26, .3, .3), (-.4, -.1, .17), 'rubber', .07, 4)
    k.button(.05, (-.42, -.12, .31), 'red', 'satin')
    k.box((.2, .22, .36), (.36, .02, .46), 'black_soft', .03, 3)
    for x in (.31, .41):
        k.box((.05, .12, .02), (x, .02, .65), 'gold', .006, 1)
    k.box((.36, .02, .13), (.12, -.182, .16), 'yellow', .01, 2)
    k.text('2x BATT', .08, (.12, -.194, .16), 'black')


@item('tripod', pitch=10)
def tripod(k):
    for i in range(3):
        a = 90 + i * 120
        c = math.radians(a)
        k.cyl(.04, .95, (.24 * math.cos(c), .24 * math.sin(c), .46), 'black',
              rot=(-26 * math.sin(c) * -1, -26 * math.cos(c) * 1, 0))
        k.cyl(.052, .08, (.32 * math.cos(c), .32 * math.sin(c), .3), 'red',
              rot=(-26 * math.sin(c) * -1, -26 * math.cos(c) * 1, 0))
        k.cyl(.06, .06, (.45 * math.cos(c), .45 * math.sin(c), .03), 'rubber')
    k.cyl(.11, .14, (0, 0, .92), 'satin')
    k.cyl(.04, .24, (0, 0, 1.08), 'satin')
    k.cyl(.1, .14, (0, 0, 1.2), 'black', 'X')
    k.box((.34, .28, .05), (0, 0, 1.3), 'black', .02, 2)
    k.cyl(.022, .4, (.12, .22, 1.12), 'satin', '+Y', rot=(-20, 0, 0))
    k.cyl(.036, .16, (.12, .42, 1.05), 'rubber', '+Y', rot=(-20, 0, 0))


@item('tele', yaw=40, pitch=14)
def tele(k):
    k.lens(0, .5, .4, [(.24, .06, 'satin', ''), (.27, .22, 'white', ''), (.29, .2, 'rubber', 'knurl'),
                       (.28, .2, 'white', 'cone:.34'), (.355, .03, 'red', ''), (.35, .34, 'black', '')], 'glass_blue', .28,
           recess=.09)
    k.box((.1, .2, .12), (0, .1, .08), 'white', .02, 2)
    k.box((.2, .3, .05), (0, .1, .02), 'white', .015, 2)


@item('uvfilter', yaw=-34)
def uvfilter(k):
    k.knurl(.5, .1, (0, 0, .5), 'black', '-Y', 60, .012)
    k.lathe([(.47, -.06), (.48, -.075), (.44, -.075), (.42, -.05)], (0, 0, .5), 'gold', '-Y', 56)
    k.glass(0, -.05, .5, .42, 'glass_purple', .1)


@item('raincover')
def raincover(k):
    prof = [(-.52, 0), (.52, 0), (.5, .42), (.3, .66), (.22, .86), (-.22, .86), (-.3, .66), (-.5, .42)]
    k.extrude(prof, .56, (0, 0, 0), 'yellow', 'XZ', .1, 5)
    k.cyl(.3, .3, (0, -.34, .4), 'yellow', '-Y', r2=.34, bevel=.03)
    k.torus(.335, .03, (0, -.5, .4), 'black', '-Y', 36, 8)
    k.glass(0, -.48, .4, .3, 'glass_blue', .25)
    k.torus(.03, .012, (.49, -.2, .1), 'satin', 'X', 14, 6)
    for x, z in ((-.36, .52), (.38, .5), (-.4, .2)):
        k.cyl(.035, .03, (x, -.285, z), 'screen', '-Y', .014, 14)


@item('sdcard', yaw=-24)
def sdcard(k):
    k.extrude([(-.38, 0), (.38, 0), (.38, 1.0), (-.2, 1.0), (-.38, .82)], .09, (0, 0, 0), 'black', 'XZ', .02, 3)
    k.box((.62, .02, .52), (0, -.045, .42), 'red', .01, 2)
    k.text('SPAN DISK', .1, (0, -.058, .56), 'ink', f='wide', spacing=.9)
    k.text('128', .2, (0, -.058, .33), 'ink', f='sans')
    for i in range(6):
        k.box((.05, .014, .14), (-.14 + i * .085, -.046, .87), 'gold', .004, 1)


@item('nifty', yaw=-34)
def nifty(k):
    k.lens(0, .25, .42, [(.3, .06, 'satin', ''), (.36, .1, 'black', ''), (.4, .16, 'rubber', 'knurl'),
                         (.385, .04, 'gold', ''), (.39, .12, 'black', '')], 'glass_purple', .28)
    k.engrave('50mmm', .1, m='yellow', turn=-26)
    k.engrave('1:1.8ish', .07, turn=18)


@item('strap', yaw=-20)
def strap(k):
    n = 34
    for i in range(n):
        a = math.radians(-60 + 300 * i / (n - 1))
        m = ('red', 'offwhite', 'blue')[(i // 2) % 3]
        k.box((.08, .2, .035), (.42 * math.cos(a), 0, .52 + .46 * math.sin(a)), m, .006, 1,
              (0, -math.degrees(a) - 90, 0))
    for s in (-1, 1):
        k.box((.09, .16, .1), (s * .22, 0, .1), 'leather_tan', .02, 2, (0, s * 24, 0))
        k.torus(.05, .014, (s * .2, 0, .02), 'chrome', '-Y', 18, 7)


@item('cloth', yaw=-18, pitch=34)
def cloth(k):
    k.box((.95, .95, .03), (0, 0, .02), 'cloth', .012, 2)
    k.box((.92, .62, .03), (.03, -.12, .055), 'mint', .012, 2, (0, 0, 9))
    k.cyl(.17, .4, (0.02, 0, .3), 'white', bevel=.04)
    k.cyl(.1, .1, (0.02, 0, .54), 'blue')
    k.box((.1, .2, .07), (.02, -.05, .62), 'blue', .02, 2)
    k.xf = Matrix.Translation((.02, 0, 0))
    k.around('SPRITZ', .055, .17, .3, 'blue', 'wide', -18, .9)
    k.xf = Matrix.Identity(4)


# ------------------------------------------------- combined kit
# Two pieces of kit join into one of these. All of them wear gold so they read as an upgrade.

@item('ringflash', yaw=-30, pitch=12)
def ringflash(k):
    z = .56
    k.lathe([(.3, .1), (.54, .1), (.56, .08), (.56, -.06), (.54, -.09), (.31, -.09), (.29, -.06), (.29, .08), (.3, .1)],
            (0, 0, z), 'black', '-Y', 48)
    k.lathe([(.33, .1), (.34, .13), (.51, .13), (.52, .1)], (0, 0, z), 'flash', '-Y', 48)
    k.torus(.55, .022, (0, -.09, z), 'gold', '-Y', 48, 8)
    k.torus(.3, .018, (0, -.1, z), 'gold', '-Y', 40, 8)
    k.box((.26, .2, .3), (0, .06, .06), 'black_soft', .03, 3)
    k.box((.18, .02, .16), (0, -.045, .07), 'red', .01, 2)
    k.text('128', .1, (0, -.058, .07), 'ink')
    for x in (-.07, 0, .07):
        k.box((.04, .1, .02), (x, .06, -.095), 'gold', .005, 1)
    k.box((.16, .12, .08), (0, .05, 1.13), 'gold', .02, 2)


@item('beautydish', yaw=-38, pitch=12)
def beautydish(k):
    z = .6
    k.lathe([(.1, -.12), (.2, -.1), (.4, 0), (.54, .16), (.56, .22), (.52, .2), (.37, .06), (.18, -.04), (0, -.06)],
            (0, 0, z), 'white', '-Y', 48)
    k.torus(.55, .026, (0, -.21, z), 'gold', '-Y', 48, 8)
    k.cyl(.15, .03, (0, -.14, z), 'gold', '-Y', bevel=.01)
    for i in range(3):
        a = math.radians(90 + 120 * i)
        k.cyl(.012, .16, (.11 * math.cos(a), -.05, z + .11 * math.sin(a)), 'satin', '-Y', n=10, bevel=0)
    k.cyl(.17, .5, (0, .34, z), 'black', '-Y', n=36, bevel=.03)
    k.knurl(.18, .1, (0, .2, z), 'rubber', '-Y', 26, .01)
    k.torus(.172, .014, (0, .42, z), 'gold', '-Y', 30, 6)
    k.box((.13, .15, .46), (0, .36, z - .36), 'black_soft', .04, 3)
    k.box((.03, .05, .1), (0, .27, z - .26), 'red', .01, 2)


@item('motorwinder', yaw=-26, pitch=20)
def motorwinder(k):
    k.box((1.1, .4, .3), (0, 0, .17), 'black', .06, 4)
    k.box((.26, .36, .62), (-.44, -.05, .33), 'rubber', .08, 4)
    k.button(.055, (-.44, -.1, .63), 'red', 'gold')
    k.knurl(.2, .16, (.24, 0, .42), 'gold', 'Z', 14, .035)
    k.cyl(.13, .22, (.24, 0, .45), 'black_soft', bevel=.02)
    k.box((.17, .035, .035), (.24, 0, .575), 'gold', .01, 1)
    k.knurl(.1, .13, (-.1, 0, .4), 'satin', 'Z', 10, .02)
    k.box((.56, .02, .15), (.16, -.202, .17), 'gold', .01, 2)
    k.text('5 FPS', .1, (.16, -.215, .17), 'black', f='wide')
    for z in (.3, .4):
        k.box((.012, .2, .03), (-.572, -.05, z), 'black_soft', .004, 1)


@item('dualslot', yaw=-26, pitch=20)
def dualslot(k):
    k.box((1.0, .5, .5), (0, 0, .25), 'black', .07, 4)
    k.box((.94, .44, .05), (0, 0, .505), 'gold', .012, 2)
    for x, m, z in ((-.23, 'red', .02), (.23, 'blue', .16)):
        k.extrude([(-.19, 0), (.19, 0), (.19, .52), (-.1, .52), (-.19, .43)], .07, (x, 0, .34 + z), 'black_soft', 'XZ', .012, 2)
        k.box((.31, .02, .2), (x, -.035, .62 + z), m, .008, 1)
        k.text('128' if m == 'red' else '256', .11, (x, -.047, .62 + z), 'ink')
        k.box((.4, .1, .03), (x, 0, .53), 'rubber', .01, 1)
    k.box((.62, .02, .17), (0, -.252, .24), 'gold', .01, 2)
    k.text('1 + 2', .12, (0, -.265, .24), 'black', f='wide')
    k.cyl(.03, .02, (.4, -.25, .24), 'led_blue', '-Y', .004, 14)


@item('carbontripod', pitch=10)
def carbontripod(k):
    for i in range(3):
        c = math.radians(90 + i * 120)
        tilt = (26 * math.sin(c), -26 * math.cos(c), 0)
        k.cyl(.052, .9, (.25 * math.cos(c), .25 * math.sin(c), .44), 'graphite', rot=tilt, n=24)
        for r, z in ((.33, .27), (.2, .54)):
            k.cyl(.068, .07, (r * math.cos(c), r * math.sin(c), z), 'gold', rot=tilt, n=24)
        k.cyl(.075, .08, (.44 * math.cos(c), .44 * math.sin(c), .04), 'rubber', n=24)
    k.cyl(.14, .13, (0, 0, .87), 'gold')
    # the rain hood, pulled over the head
    k.lathe([(0, 1.32), (.14, 1.3), (.25, 1.22), (.31, 1.08), (.36, .97), (.38, .94), (.34, .95), (.26, 1.02), (0, 1.02)],
            (0, 0, 0), 'yellow', 'Z', 40)
    k.torus(.365, .018, (0, 0, .95), 'gold', 'Z', 40, 6)
    k.cyl(.035, .05, (0, 0, 1.335), 'gold', bevel=.012, n=20)
    for a, z in ((-60, 1.12), (-100, 1.18), (-125, 1.06)):
        r = .31 if z < 1.15 else .275
        k.cyl(.028, .02, (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), z), 'screen', 'Z', .006, 12)


@item('sandbag', yaw=-24, pitch=20)
def sandbag(k):
    for s in (-1, 1):
        k.box((.5, .48, .62), (s * .31, 0, .33), 'orange', .17, 5, (0, s * -7, 0))
        k.box((.05, .5, .58), (s * .31, 0, .33), 'black_soft', .02, 2, (0, s * -7, 0))
        k.box((.34, .02, .16), (s * .32, -.245, .34), 'offwhite', .01, 1, (0, s * -7, 0))
    k.text('HEAVY', .085, (-.32, -.26, .34), 'black', f='wide', rot=7, spacing=.9)
    k.text('10 KG', .1, (.32, -.26, .34), 'black', f='wide', rot=-7, spacing=.9)
    k.box((.5, .34, .07), (0, 0, .62), 'black', .03, 3)
    k.torus(.19, .034, (0, 0, .64), 'black_soft', '-Y', 30, 8, arc=360)
    for s in (-1, 1):
        k.torus(.07, .02, (s * .2, -.18, .66), 'gold', '-Y', 22, 8)


@item('housing', yaw=-28, pitch=14)
def housing(k):
    k.box((.98, .42, .74), (0, .04, .42), 'yellow', .1, 5)
    k.box((1.02, .06, .78), (0, .08, .42), 'black', .03, 2)
    k.cyl(.34, .16, (0, -.24, .42), 'black', '-Y', bevel=.02)
    k.torus(.34, .03, (0, -.31, .42), 'gold', '-Y', 40, 8)
    k.glass(0, -.3, .42, .31, 'glass_blue', .62)
    for s in (-1, 1):
        k.cyl(.055, .5, (s * .64, -.06, .42), 'rubber', n=24, bevel=.02)
        for z in (.2, .64):
            k.box((.2, .09, .07), (s * .55, -.04, z), 'graphite', .02, 2)
        k.box((.1, .06, .2), (s * .4, -.2, .72), 'gold', .02, 2)
    k.button(.05, (-.3, 0, .78), 'red', 'gold')
    k.dial(.09, .06, (.3, 0, .79), 'gold')
    k.box((.24, .1, .06), (0, 0, .81), 'graphite', .02, 2)


@item('polariser', yaw=-32, pitch=14)
def polariser(k):
    z = .52
    k.knurl(.52, .11, (0, .03, z), 'gold', '-Y', 56, .016)
    k.knurl(.48, .08, (0, -.07, z), 'black', '-Y', 48, .01)
    k.lathe([(.46, 0), (.47, .02), (.43, .02), (.41, -.01)], (0, -.105, z), 'gold', '-Y', 56)
    k.glass(0, -.09, z, .41, 'glass_green', .1)
    # blinds of polarised light across the lower half
    for i in range(4):
        h = -.1 - i * .075
        w = 2 * math.sqrt(max(.01, .36 ** 2 - h * h))
        k.box((w, .012, .026), (0, -.137 + i * .006, z + h), 'screen_sun', .004, 1)
    k.cyl(.035, .1, (.4, -.09, z + .36), 'gold', '-Y', n=18)
    k.box((.03, .02, .07), (0, -.115, z + .445), 'red', .004, 1)


@item('cineprime', yaw=-36, pitch=14)
def cineprime(k):
    z = .44
    k.lens(0, .42, z, [(.27, .07, 'satin', ''), (.33, .12, 'black', ''), (.37, .1, 'rubber', 'smooth'), (.36, .05, 'gold', ''),
                       (.385, .14, 'black', ''), (.39, .05, 'gold', ''), (.43, .2, 'black', '')], 'glass_amber', .32, recess=.07)
    k.knurl(.415, .09, (0, .18, z), 'rubber', '-Y', 26, .035)
    k.knurl(.43, .08, (0, -.02, z), 'rubber', '-Y', 26, .035)
    k.torus(.425, .022, (0, -.31, z), 'gold', '-Y', 48, 8)
    k.engrave('T1.5', .12, m='yellow', turn=-28)
    k.engrave('50', .11, turn=10)


@item('luckystrap', yaw=-20)
def luckystrap(k):
    n = 34
    for i in range(n):
        a = math.radians(-60 + 300 * i / (n - 1))
        m = ('green', 'gold')[(i // 2) % 2]
        k.box((.08, .2, .035), (.44 * math.cos(a), 0, .54 + .46 * math.sin(a)), m, .006, 1, (0, -math.degrees(a) - 90, 0))
    for s in (-1, 1):
        k.box((.09, .16, .1), (s * .23, 0, .11), 'leather_brown', .02, 2, (0, s * 24, 0))
        k.torus(.05, .016, (s * .21, 0, .03), 'gold', '-Y', 18, 7)
    # four-leaf clover charm
    k.cyl(.012, .26, (0, -.06, .84), 'gold', n=10, bevel=0)
    for i in range(4):
        a = math.radians(45 + 90 * i)
        cx, cz = .125 * math.cos(a), .52 + .125 * math.sin(a)
        k.cyl(.115, .07, (cx, -.06, cz), 'green', '-Y', .025, 26)
        k.torus(.115, .014, (cx, -.095, cz), 'gold', '-Y', 26, 6)
    k.cyl(.05, .09, (0, -.07, .52), 'gold', '-Y', .015, 18)
    k.box((.035, .05, .22), (.05, -.06, .3), 'green', .015, 2, (0, -18, 0))


@item('monopod', yaw=-10, pitch=8)
def monopod(k):
    k.xf = euler((0, 34, 0))
    k.cyl(.04, .5, (0, 0, .2), 'graphite', n=24)
    k.cyl(.055, .5, (0, 0, .6), 'graphite', n=24)
    k.cyl(.07, .36, (0, 0, .98), 'rubber', n=26, bevel=.02)
    for z, r in ((.4, .068), (.82, .08), (1.18, .09)):
        k.cyl(r, .07, (0, 0, z), 'gold', n=26)
    k.cyl(.065, .07, (0, 0, -.05), 'rubber', n=22)
    k.cyl(.1, .13, (0, 0, 1.28), 'black', 'X', n=28)
    k.box((.32, .26, .05), (0, 0, 1.38), 'black', .02, 2)
    k.box((.22, .18, .02), (0, 0, 1.412), 'gold', .006, 1)
    n = 18
    for i in range(n):
        a = math.radians(-160 + 320 * i / (n - 1))
        k.box((.075, .12, .024), (.3 - .22 * math.cos(a) * -1 - .02, 0, .86 + .24 * math.sin(a)), ('red', 'offwhite')[(i // 2) % 2],
              .005, 1, (0, -math.degrees(a) - 90, 0))
    k.xf = euler((0, 0, 0))


@item('backupdrive', yaw=-24, pitch=26)
def backupdrive(k):
    k.box((.9, .78, .03), (.02, .02, .015), 'cloth', .012, 2, (0, 0, 12))
    k.box((.78, .6, .2), (0, 0, .15), 'satin', .05, 4)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box((.2, .2, .26), (sx * .31, sy * .22, .16), 'orange', .06, 4)
    k.box((.46, .36, .02), (0, 0, .255), 'gold', .008, 1)
    k.text('BACK', .12, (0, .07, .268), 'black', 'top', 'wide', spacing=.9)
    k.text('UPP', .12, (0, -.07, .268), 'black', 'top', 'wide', spacing=.9)
    k.cyl(.022, .02, (.1, -.302, .16), 'led_blue', '-Y', .004, 14)
    k.box((.14, .03, .06), (-.06, -.302, .15), 'black', .008, 1)
    k.box((.1, .014, .025), (-.06, -.318, .15), 'gold', .003, 1)


# --------------------------------------------------------------- pieces that make a camera count as something else

@item('mirrorbox', yaw=-32, pitch=14)
def mirrorbox(k):
    w = .74
    for s in (-1, 1):
        k.box((.09, .7, .74), (s * w / 2, 0, .4), 'black', .03, 3)
    k.box((w, .7, .09), (0, 0, .07), 'black', .03, 3)
    k.box((w + .06, .09, .82), (0, .36, .42), 'black_soft', .03, 3)
    k.box((w - .1, .02, .6), (0, .31, .42), 'graphite', .01, 1)
    # the mirror, halfway up
    k.box((w - .1, .66, .03), (0, -.03, .42), 'chrome', .008, 2, (42, 0, 0))
    k.box((w - .16, .58, .012), (0, -.045, .437), 'glass_blue', .004, 1, (42, 0, 0))
    # prism on top
    k.extrude([(-.42, 0), (.42, 0), (.38, .12), (.14, .34), (-.14, .34), (-.38, .12)], .56, (0, .04, .8), 'satin', 'XZ', .03, 3)
    k.box((.5, .02, .12), (0, -.25, .9), 'black', .01, 2)
    k.text('SLR-ish', .13, (0, -.264, .9), 'ink', f='slab')
    k.torus(.36, .035, (0, -.36, .42), 'satin', '-Y', 44, 8)


@item('digiback', yaw=-26, pitch=14)
def digiback(k):
    k.box((.92, .26, .84), (0, 0, .46), 'black', .05, 4)
    k.box((.98, .06, .9), (0, -.14, .46), 'satin', .03, 3)
    k.box((.8, .03, .64), (0, -.172, .5), 'black', .012, 2)
    k.box((.7, .02, .54), (0, -.188, .5), 'screen_sun', .006, 1)
    k.extrude([(-.35, -.27), (.35, -.27), (.35, -.02), (.12, .1), (-.08, -.04), (-.22, .06), (-.35, -.04)], .012, (0, -.2, .5), 'green', 'XZ', .002, 1)
    k.cyl(.07, .012, (.2, -.2, .66), 'print_white', '-Y', .002, 22)
    for i in range(4):
        k.box((.1, .03, .05), (-.27 + i * .18, -.178, .105), ('red', 'satin', 'satin', 'green')[i], .01, 2)
    k.box((.26, .2, .1), (.2, .02, .92), 'orange', .025, 3)
    k.text('100 MP', .08, (-.21, .01, .883), 'ink', 'top', 'wide', spacing=.9)
    for s in (-1, 1):
        k.box((.06, .12, .2), (s * .49, .02, .5), 'chrome', .015, 2)


@item('helmet', yaw=-34, pitch=16)
def helmet(k):
    dome = [(.56, 0), (.57, .1), (.53, .26), (.44, .42), (.3, .53), (.14, .59), (0, .6)]
    k.lathe(dome, (0, 0, .2), 'yellow', 'Z', 48)
    k.torus(.555, .045, (0, 0, .21), 'black', 'Z', 48, 10)
    for x in (-.2, 0, .2):
        k.torus(math.sqrt(.595 ** 2 - x * x), .024, (x, 0, .2), 'black', 'X', 40, 8, (90, 0, 0), 180)
    # mount, arm and a stand-in for the camera
    k.box((.26, .26, .05), (0, -.18, .8), 'graphite', .015, 2, (18, 0, 0))
    for x in (-.05, .05):
        k.box((.035, .1, .16), (x, -.2, .88), 'black', .02, 2)
    k.cyl(.03, .2, (0, -.2, .93), 'red', 'X', n=18)
    k.box((.3, .16, .24), (0, -.21, 1.06), 'black_soft', .04, 3)
    k.cyl(.075, .05, (.05, -.3, 1.08), 'graphite', '-Y', n=24)
    k.glass(.05, -.325, 1.08, .055, 'glass_blue')
    # chin strap
    for s in (-1, 1):
        k.box((.5, .06, .025), (s * .26, -.12, .02), 'black', .008, 1, (0, -s * 40, 0))
    k.box((.2, .08, .07), (0, -.12, -.14), 'red', .02, 2)


@item('propellers', yaw=-24, pitch=34)
def propellers(k):
    k.box((.34, .42, .1), (0, 0, .2), 'orange', .04, 4)
    k.box((.22, .28, .05), (0, 0, .27), 'black', .02, 2)
    k.text('CLIP', .075, (0, -.03, .297), 'ink', 'top', 'wide', spacing=.9)
    for i, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        x, y = sx * .52, sy * .42
        a = math.degrees(math.atan2(y - sy * .1, x - sx * .1))
        k.box((.5, .07, .05), (x * .62, y * .62, .21), 'black', .02, 2, (0, 0, a))
        k.cyl(.075, .13, (x, y, .24), 'graphite', n=24)
        k.cyl(.035, .06, (x, y, .33), 'chrome', n=16)
        for t in (0, 180):
            k.extrude([(.02, -.02), (.12, -.065), (.33, -.05), (.36, .0), (.33, .025), (.12, .035), (.02, .02)], .016, (x, y, .345), 'black_soft' if i % 2 else 'red', 'XY', .004, 1, (8, 0, t + 24 + i * 40))
    # the clip underneath, wide open
    for s in (-1, 1):
        k.box((.05, .3, .26), (s * .13, 0, .06), 'satin', .015, 2, (0, s * 16, 0))
        k.box((.06, .3, .05), (s * .16, 0, -.07), 'rubber', .02, 2)


@item('cinecage', yaw=-28, pitch=14)
def cinecage(k):
    w, h = .92, .74
    for y in (-.2, .2):
        for s in (-1, 1):
            k.cyl(.045, h, (s * w / 2, y, .16 + h / 2), 'graphite', n=20)
        for z in (.16, .16 + h):
            k.cyl(.045, w + .06, (0, y, z), 'graphite', 'X', n=20)
    for s in (-1, 1):
        for z in (.16, .16 + h):
            k.cyl(.045, .46, (s * w / 2, 0, z), 'graphite', '-Y', n=20)
            for y in (-.2, .2):
                k.cyl(.065, .07, (s * w / 2, y, z), 'red', 'X', n=20)
    # top handle, rails, follow focus
    for y in (-.13, .13):
        k.cyl(.035, .2, (0, y, 1.0), 'satin', n=16)
    k.cyl(.06, .52, (0, 0, 1.11), 'wood', '-Y', .025, 24)
    for x in (-.17, .17):
        k.cyl(.035, 1.0, (x, -.14, .06), 'chrome', '-Y', n=18)
    k.box((.46, .14, .09), (0, -.3, .06), 'black', .025, 2)
    k.knurl(.16, .08, (.5, -.34, .34), 'black', 'X', 26, .014)
    k.cyl(.07, .1, (.52, -.34, .34), 'red', 'X', n=22)
    k.box((.1, .1, .28), (.36, -.34, .2), 'graphite', .02, 2)
    k.box((.3, .035, .19), (-.24, -.24, .82), 'black', .02, 2)
    k.text('CAGE', .1, (-.24, -.261, .82), 'red', f='wide', spacing=.9)


@item('instantback', yaw=-26, pitch=16)
def instantback(k):
    k.box((.96, .3, .86), (0, 0, .5), 'offwhite', .06, 4)
    k.box((.84, .03, .52), (0, -.152, .62), 'black', .015, 2)
    for i, c in enumerate(('blue', 'green', 'yellow', 'orange', 'red')):
        k.box((.05, .02, .52), (-.1 + i * .05, -.166, .62), c, .003, 1)
    k.box((.78, .1, .05), (0, -.15, .24), 'black', .012, 2)
    # a picture on its way out
    k.box((.7, .42, .016), (0, -.34, .215), 'print_white', .003, 1, (6, 0, 0))
    k.box((.58, .25, .008), (0, -.31, .23), 'print_photo', .002, 1, (6, 0, 0))
    k.box((.58, .08, .01), (0, -.235, .24), 'print_sun', .002, 1, (6, 0, 0))
    k.box((.04, .34, .3), (.5, 0, .5), 'red', .015, 2)
    for x in (-.34, .34):
        k.cyl(.05, .05, (x, 0, .945), 'chrome', n=20)
    k.text('peel here', .068, (.0, -.153, .312), 'black', f='script')


@item('reddot', yaw=-18, pitch=10)
def reddot(k):
    # a sheet of stickers with one peeling off
    k.box((.86, .03, 1.04), (0, .05, .55), 'print_white', .012, 2, (-6, 0, 0))
    k.box((.86, .034, .14), (0, .002, 1.0), 'black', .006, 1, (-6, 0, 0))
    k.text('GENUINE-ISH', .085, (0, -.018, 1.0), 'ink', f='wide', spacing=.86)
    for i in range(2):
        for j in range(2):
            if (i, j) == (1, 0):
                continue
            k.cyl(.14, .012, (-.2 + i * .4, .025 - j * .034, .36 + j * .36 - .06), 'red', '-Y', .003, 34, rot=(-6, 0, 0))
    k.torus(.14, .006, (.2, .06, .3), 'grey', '-Y', 34, 5)
    k.cyl(.27, .05, (.2, -.24, .34), 'red', '-Y', .02, 52, rot=(-10, 0, -8))
    k.xf = Matrix.Translation((.2, -.24, .34)) @ euler((-10, 0, -8))
    k.text('Leeka', .19, (0, -.028, .005), 'ink', f='script')
    k.xf = Matrix.Identity(4)


@item('leakytape', yaw=-30, pitch=20)
def leakytape(k):
    k.lathe([(.26, -.13), (.5, -.13), (.5, .13), (.26, .13), (.26, -.13)], (0, 0, .5), 'orange', '-Y', 52)
    k.lathe([(.235, -.14), (.265, -.14), (.265, .14), (.235, .14), (.235, -.14)], (0, 0, .5), 'wood_light', '-Y', 44)
    k.torus(.38, .006, (0, -.135, .5), 'red', '-Y', 52, 5)
    k.torus(.44, .006, (0, -.135, .5), 'red', '-Y', 52, 5)
    # the loose end, torn, with light coming through
    k.box((.42, .26, .014), (.33, 0, .02), 'orange', .003, 1, (0, 4, 0))
    for i in range(4):
        k.extrude([(0, -.032), (.07, 0), (0, .032)], .014, (.53, -.098 + i * .065, .006), 'orange', 'XY', .001, 1)
    for i, a in enumerate((-34, -12, 10, 32)):
        b = math.radians(90 + a)
        k.xf = euler((0, 0, 0))
        k.extrude([(-.02, .56), (.02, .56), (.05, .76 + .06 * (i % 2)), (-.05, .76 + .06 * (i % 2))], .02, (0, 0, .5), ('yellow', 'red')[i % 2], 'XZ', .004, 1, (0, a, 0))
    k.xf = Matrix.Translation((.33, 0, .02)) @ euler((0, 4, 0))
    k.text('LEAKY', .062, (.075, -.01, .009), 'black', 'top', 'wide', spacing=.86)
    k.xf = Matrix.Identity(4)


if __name__ == '__main__':
    args = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else []
    ids = [a for a in args if not a.startswith('--')] or list(ITEMS)
    out = os.path.join(ROOT, 'public', 'items')
    os.makedirs(out, exist_ok=True)
    for id_ in ids:
        fn, yaw, pitch = ITEMS[id_]
        lib.reset()
        k = Kit()
        fn(k)
        wrong = lib.check_words(k) if k.words else []
        if wrong:
            sys.exit(f'{id_}: lettering that does not lie on it: ' + ', '.join(wrong))
        ob = k.join('Item')
        bpy.context.view_layer.update()
        lib.frame_and_render(lib.setup_studio(192), [ob], os.path.join(out, id_ + '.webp'), yaw=yaw, pitch=pitch)
        print(f'BUILT {id_}')
