"""Renders the pictures on perk and assignment cards: public/cards/<id>.webp

blender -b -P blender/build_cards.py -- [ids...]

perk_<id> for the perks in src/data/choices.ts, job_<id> for the assignments, twist_<id> for the special
runs in src/data/twists.ts and page_<id> for pages with nothing on them yet.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import build_life  # noqa: E402,F401  (its colours)
import build_people  # noqa: E402,F401  (its colours)
import extras  # noqa: E402,F401
import lib  # noqa: E402
from build_cameras import bellows  # noqa: E402
from build_fx import disc, heart, picture, ring, scene as holiday  # noqa: E402
from build_sets import giraffe, lamppost, palm, speaker_stack, taxi, zebra  # noqa: E402
from extras import blob, low_glass, ribbon, rod, sectors  # noqa: E402
from lib import Kit, ROOT, euler  # noqa: E402

CARDS = {}


def card(id_, yaw=-24, pitch=16):
    def deco(fn):
        CARDS[id_] = (fn, yaw, pitch)
        return fn
    return deco


def at(k, loc, rot=(0, 0, 0), s=1.0):
    k.xf = Matrix.Translation(loc) @ euler(rot) @ Matrix.Scale(s, 4)


def home(k):
    k.xf = Matrix.Identity(4)


def little(k, m='black', trim='satin', glass='glass_blue', w=.7):
    """A camera in a few strokes, standing on z = 0."""
    k.box((w, w * .42, w * .56), (0, 0, w * .28), m, w * .05, 3)
    k.box((w * 1.01, w * .43, w * .13), (0, 0, w * .5), trim, w * .03, 2)
    k.extrude([(-w * .2, 0), (w * .2, 0), (w * .13, w * .16), (-w * .13, w * .16)], w * .3, (0, 0, w * .55), trim, 'XZ', w * .02, 2)
    k.cyl(w * .045, w * .06, (-w * .36, 0, w * .59), 'red', n=16, bevel=.004)
    y = k.lens(0, -w * .2, w * .27, [(w * .21, w * .08, 'graphite', 'knurl'), (w * .195, w * .06, 'black', '')], glass, w * .15, recess=.02)
    return y


def umbrella(k, loc, r=.8, mats=('red', 'offwhite'), h=1.2):
    x, y, z = loc
    top = [(0, r * .46), (r * .35, r * .42), (r * .7, r * .27), (r, 0), (r, -.03), (r * .7, r * .22), (r * .35, r * .37), (0, r * .41)]
    sectors(k, top, loc, mats, 24, 3)
    rod(k, r * .03, h, (x, y, z + r * .4 - h / 2), 'wood', n=10)
    k.torus(r * .1, r * .03, (x + r * .1, y, z + r * .4 - h), 'wood', '-Y', 14, 7, (0, 180, 0), 180)
    rod(k, r * .025, r * .16, (x, y, z + r * .52), 'gold', n=8)


# --------------------------------------------------------------- perks

@card('perk_crop')
def crop(k):
    picture(k, 1.5, 1.2, 'print_white', tail=0)
    for s in (-1, 1):
        k.extrude([(0, 0), (.9 * s, 0), (.9 * s, .15), (.15 * s, .15), (.15 * s, .75), (0, .75)][::s], .07, (-.6 * s, -.1 - .02 * s, -.44 * s if s > 0 else .44), 'red', 'XZ', .012, 1, (0, 0, 0) if s > 0 else (180, 0, 0))
    for s in (-1, 1):
        for i in range(5):
            k.box((.012, .02, .05), (-.42 * s + i * .15 * s, -.15, -.4 * s), 'ink', 0)


@card('perk_filmback', yaw=-30)
def filmback(k):
    k.box((1.0, .62, 1.0), (0, 0, .5), 'black', .06, 4)
    k.box((1.02, .1, 1.02), (0, -.3, .5), 'chrome', .03, 3)
    k.box((.72, .04, .72), (0, -.35, .5), 'black', .01, 1)
    k.box((.72, .05, .4), (0, -.36, .34), 'film', 0)
    for i in range(6):
        for s in (-1, 1):
            k.box((.05, .02, .035), (s * .3, -.39, .18 + i * .066), 'offwhite', .004, 1)
    # the dark slide, halfway out
    k.box((.7, .025, .8), (0, -.365, .95), 'satin', .006, 1)
    k.box((.76, .06, .09), (0, -.365, 1.36), 'red', .02, 2)
    k.knurl(.17, .1, (.55, .08, .6), 'chrome', 'X', 24, .014)
    k.text('120', .2, (0, 0, 1.003), 'ink', 'top', 'wide', spacing=.9)


@card('perk_pocket', yaw=-16, pitch=10)
def pocket(k):
    at(k, (0, .02, .8))
    little(k, 'champagne', 'satin', 'glass_green', .92)
    home(k)
    k.extrude([(-.72, 0), (-.6, -.12), (0, -.3), (.6, -.12), (.72, 0), (.74, .8), (-.74, .8)], .16, (0, -.36, .28), 'denim', 'XZ', .05, 3)
    k.box((1.5, .2, .13), (0, -.36, 1.04), 'denim', .03, 2)
    k.box((1.9, .1, 1.5), (0, .42, .66), 'denim', .04, 2)
    for x, z0, z1 in ((-.62, .22, .98), (.62, .22, .98)):
        for i in range(7):
            k.box((.02, .012, .07), (x, -.446, z0 + i * .11), 'orange', 0)
    for i in range(11):
        k.box((.07, .012, .02), (-.56 + i * .112, -.468, 1.06), 'orange', 0)
    for s in (-1, 1):
        k.cyl(.04, .03, (s * .64, -.47, 1.0), 'gold', '-Y', .008, 16)


@card('perk_party', yaw=-24)
def party(k):
    k.box((1.1, .5, .9), (0, 0, .45), 'offwhite', .1, 4)
    for i, c in enumerate(('blue', 'green', 'yellow', 'orange', 'red')):
        k.box((.05, .02, .9), (-.36 + i * .05, -.25, .45), c, .003, 1)
    k.lens(.14, -.24, .5, [(.27, .08, 'black', ''), (.25, .05, 'graphite', 'knurl')], 'glass_blue', .19, recess=.02)
    k.box((.7, .3, .02), (0, -.36, .1), 'print_white', .003, 1, (8, 0, 0))
    sectors(k, [(.4, 0), (0, 1.0)], (.05, 0, .88), ('pink', 'yellow', 'mint', 'white'), 24, 3, (0, 8, 0))
    blob(k, .11, (.19, 0, 1.88), 'red', 1, 12, 7)
    rng = random.Random(4)
    for i in range(26):
        a = rng.uniform(0, 6.3)
        r = rng.uniform(.75, 1.15)
        k.box((.09, .014, .06), (r * math.cos(a), rng.uniform(-.4, .3), 1.0 + r * .8 * math.sin(a)), rng.choice(('red', 'yellow', 'blue', 'mint', 'pink')), 0, 1, (rng.uniform(0, 90), rng.uniform(0, 180), 0))


@card('perk_wide', yaw=-14, pitch=12)
def wide(k):
    n = 18
    for i in range(n):
        a = math.radians(-62 + 124 * (i + .5) / n)
        at(k, (1.5 * math.sin(a), .9 - 1.0 * math.cos(a) * -1 - 1.2, .62), (0, 0, -math.degrees(a)))
        k.box((.2, .03, .92), (0, 0, 0), 'print_white', 0)
        k.box((.2, .02, .78), (0, -.014, 0), 'sky_print', 0)
        k.box((.2, .02, .24 + .07 * math.sin(i * .9)), (0, -.02, -.24), 'hill', 0)
        if i == 5:
            disc(k, .08, .02, (0, -.024, .22), 'print_sun', n=16)
    home(k)
    at(k, (0, -.42, .0))
    k.lens(0, 0, .4, [(.36, .12, 'black', ''), (.4, .12, 'rubber', 'knurl'), (.38, .06, 'graphite', ''), (.47, .1, 'black', '')], 'glass_purple', .42, recess=.0)


@card('perk_bulk', yaw=-28, pitch=24)
def bulk(k):
    k.box((1.3, .9, .62), (0, 0, .31), 'cardboard', .01, 1)
    k.box((1.31, .91, .1), (0, 0, .5), 'yellow', .004, 1)
    k.text('x 24', .26, (0, -.462, .24), 'black', f='wide', spacing=.9)
    for i in range(5):
        for j in range(3):
            x, y = -.5 + i * .25, -.28 + j * .28
            z = .68 + .05 * ((i * 2 + j) % 3)
            c = ('yellow', 'green', 'red', 'blue')[(i + j * 2) % 4]
            k.cyl(.105, .3, (x, y, z), c, n=20, bevel=.008)
            k.cyl(.11, .04, (x, y, z + .15), 'black', n=20, bevel=.008)
            k.cyl(.045, .06, (x, y, z + .19), 'black', n=12, bevel=.004)
    k.cyl(.12, .34, (.95, -.3, .12), 'green', 'X', n=22, bevel=.01, rot=(0, 0, 30))


@card('perk_savings', yaw=-34, pitch=12)
def savings(k):
    # a piggy bank that would rather have been a camera
    blob(k, .62, (0, 0, .72), 'pink', .86, 30, 16)
    k.cyl(.28, .16, (0, -.6, .72), 'pink', '-Y', .03, 28)
    low_glass(k, (0, -.68, .72), .2, 'glass_blue')
    for s in (-1, 1):
        k.extrude([(0, 0), (s * .22, .06), (s * .16, .28)][::s], .08, (s * .24, -.24, 1.12), 'pink', 'XZ', .02, 2)
        for y in (-.26, .3):
            k.cyl(.11, .26, (s * .28, y, .14), 'pink', n=18, bevel=.03)
    k.box((.4, .1, .05), (0, .05, 1.25), 'black', .01, 1)
    k.torus(.09, .03, (0, .64, .82), 'pink', 'X', 16, 7)
    k.cyl(.2, .04, (0, .05, 1.46), 'gold', 'X', .01, 28)
    k.text('1', .22, (-.022, .05, 1.46), 'wood', 'left', 'slab')
    for x, y, z in ((.7, -.4, .03), (.78, -.34, .07), (-.75, -.35, .03)):
        k.cyl(.17, .04, (x, y, z), 'gold', n=26, bevel=.01)


@card('perk_freeroll', yaw=-26)
def freeroll(k):
    k.cyl(.44, 1.1, (0, 0, .65), 'yellow', n=40, bevel=.01)
    for z in (.1, 1.2):
        k.cyl(.47, .09, (0, 0, z), 'black', n=40, bevel=.02)
    k.cyl(.17, .16, (0, 0, 1.32), 'black', n=26, bevel=.02)
    k.cyl(.455, .16, (0, 0, .66), 'red', n=40, bevel=.004)
    for s in (-1, 1):
        k.torus(.17, .05, (s * .17, -.5, .7), 'red', '-Y', 20, 8, (0, 0, s * 24))
        k.box((.13, .03, .42), (s * .11, -.5, .44), 'red', .01, 1, (0, s * 20, 0))
    blob(k, .085, (0, -.54, .68), 'red', 1, 12, 7)
    at(k, (.62, -.36, .92), (0, 18, 0))
    k.extrude([(-.28, -.17), (.28, -.17), (.42, 0), (.28, .17), (-.28, .17)], .03, (0, 0, 0), 'print_white', 'XZ', .008, 1)
    k.text('FREE', .19, (-.02, -.02, 0), 'red', f='wide', spacing=.86)


@card('perk_preroll', yaw=-20, pitch=8)
def preroll(k):
    # the film leader's countdown
    k.box((1.7, .1, 1.3), (0, 0, .66), 'black', .04, 2)
    k.box((1.5, .03, 1.1), (0, -.05, .66), 'offwhite', 0)
    for r in (.36, .46):
        ring(k, r, .012, (0, -.072, .66), 'black', '-Y', 40)
    k.extrude([(0, 0), (0, .5), (.36, .35), (.5, 0)], .01, (0, -.068, .66), 'grey', 'XZ', 0)
    k.box((1.5, .01, .014), (0, -.074, .66), 'black', 0)
    k.box((.014, .01, 1.1), (0, -.074, .66), 'black', 0)
    k.text('3', .62, (0, -.08, .655), 'black', f='slab')
    for s in (-1, 1):
        for i in range(7):
            k.box((.08, .03, .08), (s * .795, -.045, .16 + i * .167), 'offwhite', .01, 1)


@card('perk_vintage', yaw=-32)
def vintage(k):
    k.box((1.0, .14, .86), (0, .36, .56), 'leather_plain', .03, 2)
    k.box((1.04, .05, .9), (0, .3, .56), 'gold', .02, 2)
    k.box((.72, .84, .06), (0, -.12, .15), 'wood', .02, 2)
    bellows(k, .26, -.36, (.8, .7, .56), (.46, .44, .56), 'bellows', 'rubber', 6)
    k.box((.56, .05, .56), (0, -.39, .56), 'wood', .02, 2)
    k.lens(0, -.4, .56, [(.19, .06, 'gold', ''), (.17, .06, 'gold', 'knurl'), (.18, .04, 'gold', '')], 'glass_amber', .14, recess=.02)
    k.box((.03, .08, .2), (-.32, .33, 1.08), 'gold', .006, 1)
    k.box((.3, .03, .2), (-.32, .32, 1.12), 'shard', .006, 1)
    k.torus(.22, .035, (0, .36, 1.0), 'leather_plain', '-Y', 20, 7, (0, 0, 0), 180)


@card('perk_hero', yaw=-28, pitch=10)
def hero(k):
    k.cyl(.7, .2, (0, 0, .1), 'offwhite', n=44, bevel=.03)
    k.cyl(.56, .16, (0, 0, .28), 'gold', n=44, bevel=.03)
    at(k, (0, 0, .36))
    little(k, 'black', 'gold', 'glass_purple', .9)
    home(k)
    # a cape, in the wind
    for i in range(8):
        t = i / 8
        k.box((.9 + .12 * t, .05, .15), (.05 + .34 * t, .28 + .46 * t + .06 * math.sin(i), .92 - .1 * i + .02), 'red', .015, 1, (34, 0, -8))
    k.extrude([(math.cos(math.radians(90 + 36 * i)) * (.24 if i % 2 == 0 else .11), math.sin(math.radians(90 + 36 * i)) * (.24 if i % 2 == 0 else .11)) for i in range(10)],
              .07, (0, 0, 1.36), 'trophy', 'XZ', .015, 2)


@card('perk_insured', yaw=-26, pitch=10)
def insured(k):
    at(k, (-.05, 0, 0))
    little(k, 'black', 'satin', 'glass_blue', .82)
    home(k)
    umbrella(k, (.12, .05, 1.0), .86, ('blue', 'offwhite'), 1.5)
    for x, z in ((-.82, 1.5), (.98, 1.42), (-1.0, .82), (1.1, .74), (-.4, 1.86), (.62, 1.8)):
        k.lathe([(0, 0), (.05, .06), (.03, .13), (0, .2)], (x, 0, z), 'screen', 'Z', 12)


@card('perk_agency', yaw=-26, pitch=14)
def agency(k):
    k.box((1.4, .42, .95), (0, 0, .5), 'leather_plain', .06, 4)
    k.box((1.42, .44, .06), (0, 0, .62), 'gold', .01, 1)
    k.torus(.2, .045, (0, 0, .98), 'black', '-Y', 22, 8, (0, 0, 0), 180)
    for s in (-1, 1):
        k.box((.13, .04, .16), (s * .4, -.225, .62), 'gold', .02, 2)
    at(k, (-.36, -.222, .3), (0, -10, 0))
    k.box((.42, .012, .18), (0, 0, 0), 'yellow', .004, 1)
    k.text('PRESS', .12, (0, -.008, 0), 'black', f='wide', spacing=.86)
    at(k, (.36, -.222, .28), (0, 12, 0))
    disc(k, .14, .012, (0, 0, 0), 'red', n=26)
    heart(k, .075, (0, -.012, -.01), 'print_white', .012)
    at(k, (.42, .02, 1.02), (0, 14, 0))
    k.box((.5, .02, .5), (0, 0, .06), 'print_white', .004, 1)
    for i in range(3):
        k.box((.32, .006, .03), (0, -.012, .2 - i * .08), 'graphite', 0)


@card('perk_kitbag', yaw=-30, pitch=22)
def kitbag(k):
    k.box((1.3, .8, .74), (0, 0, .38), 'shop_teal', .1, 4)
    k.box((1.1, .62, .1), (0, 0, .74), 'foam_dark', .02, 1)
    k.box((.7, .08, .42), (0, -.42, .32), 'shop_teal', .04, 3)
    k.box((.72, .1, .1), (0, -.42, .5), 'leather_plain', .02, 2)
    k.box((.12, .12, .13), (0, -.44, .44), 'gold', .02, 2)
    k.box((1.3, .06, .76), (0, .52, .98), 'shop_teal', .03, 2, (-24, 0, 0))
    k.cyl(.17, .5, (-.36, 0, .92), 'black', n=26, bevel=.02)
    k.cyl(.175, .07, (-.36, 0, 1.0), 'red', n=26, bevel=.01)
    k.cyl(.13, .02, (-.36, 0, 1.175), 'glass_blue', n=24, bevel=.004)
    k.cyl(.13, .36, (0, .04, .9), 'offwhite', n=24, bevel=.02)
    k.cyl(.1, .02, (0, .04, 1.085), 'glass_purple', n=20, bevel=.004)
    k.box((.26, .2, .34), (.36, 0, .92), 'black_soft', .03, 2)
    k.box((.2, .02, .16), (.36, -.105, .96), 'flash', .008, 1)
    for s in (-1, 1):
        k.torus(.07, .02, (s * .66, 0, .62), 'gold', 'X', 14, 6)


@card('perk_darkroom', yaw=-24, pitch=22)
def darkroom(k):
    for i, (x, m) in enumerate(((-.62, 'red'), (.62, 'offwhite'))):
        k.box((1.0, .9, .05), (x, -.1, .04), m, .02, 2)
        for s in (-1, 1):
            k.box((1.0, .05, .2), (x, -.1 + s * .43, .12), m, .015, 1)
            k.box((.05, .9, .2), (x + s * .48, -.1, .12), m, .015, 1)
        k.box((.9, .8, .02), (x, -.1, .13), 'tea' if i else 'sea_deep', 0)
    k.box((.62, .5, .012), (-.62, -.1, .15), 'print_white', .003, 1, (0, 0, 12))
    k.box((.5, .38, .008), (-.62, -.1, .158), 'print_photo', 0, 1, (0, 0, 12))
    for s in (-1, 1):
        rod(k, .03, 1.5, (s * 1.1, .5, .75), 'satin', n=10)
    k.cyl(.008, 2.2, (0, .5, 1.42), 'offwhite', 'X', 0, 8)
    for x, c, t in ((-.6, 'print_photo', -5), (.05, 'print_sun', 4), (.66, 'mint', -3)):
        at(k, (x, .47, 1.12), (0, t, 0))
        k.box((.44, .012, .52), (0, 0, 0), 'print_white', .003, 1)
        k.box((.36, .01, .38), (0, -.008, .03), c, 0)
        k.box((.05, .05, .13), (0, 0, .27), 'wood_light', .008, 1)
    home(k)
    k.lathe([(.05, .16), (.2, 0), (.18, 0), (.03, .14)], (0, .1, 1.72), 'black', 'Z', 24)
    blob(k, .12, (0, .1, 1.71), 'led_red', 1, 16, 9)


@card('perk_contact', yaw=-20, pitch=30)
def contact(k):
    at(k, (0, 0, .5), (-24, 0, 0))
    k.box((1.5, .03, 1.3), (0, 0, 0), 'black', .006, 1)
    cols = ('print_photo', 'print_sun', 'mint', 'pink', 'sky_print', 'hill', 'orange', 'offwhite')
    for r in range(4):
        for c in range(5):
            x, z = -.56 + c * .28, .46 - r * .31
            k.box((.24, .01, .17), (x, -.018, z), cols[(r * 3 + c * 2) % 8], 0)
        for i in range(16):
            for dz in (-.115, .115):
                k.box((.035, .008, .025), (-.69 + i * .092, -.017, .46 - r * .31 + dz), 'offwhite', 0)
    ring(k, .15, .014, (0, -.03, .15), 'red', '-Y', 26, rot=(0, 0, 0))
    k.box((.36, .02, .014), (.28, -.03, -.27), 'red', 0, 1, (0, 32, 0))
    k.box((.36, .02, .014), (.28, -.03, -.27), 'red', 0, 1, (0, -32, 0))
    k.lathe([(.23, 0), (.25, .04), (.2, .26), (.24, .32), (.24, .38), (.18, .38), (.16, .3), (.19, .03)], (-.28, -.02, -.16), 'black', '-Y', 30)
    k.lathe([(0, .3), (.17, .3), (.12, .36), (0, .385)], (-.28, -.02, -.16), 'shard', '-Y', 26)


# --------------------------------------------------------------- assignments

@card('job_golden', yaw=-10, pitch=8)
def golden(k):
    disc(k, .72, .06, (0, .5, .86), 'print_sun', n=44)
    for i in range(14):
        a = 180 * (i + .5) / 14
        at(k, (0, .52, .86), (0, 90 - a, 0))
        k.extrude([(-.05, .8), (.05, .8), (0, .8 + (.24 if i % 2 else .14))], .03, (0, 0, 0), 'orange', 'XZ', 0)
    home(k)
    k.box((2.4, .9, .1), (0, .2, .3), 'sea', .03, 2)
    k.box((2.4, .6, .16), (0, -.5, .28), 'sand', .06, 3)
    for i in range(5):
        k.box((.5 - .07 * i, .05, .015), (0, .5 - i * .17, .355), 'flame_hot', 0)
    palm(k, .92, -.4, 1.9, -.45, .62)
    at(k, (-.55, -.5, .36))
    little(k, 'black', 'satin', 'glass_amber', .5)


@card('job_rain', yaw=-18, pitch=10)
def rain(k):
    for x, z, r in ((-.5, 1.62, .32), (0, 1.76, .42), (.46, 1.64, .34), (-.1, 1.55, .34), (.24, 1.52, .3)):
        blob(k, r, (x, .1, z), 'satin', .8, 18, 10)
    for i in range(11):
        k.lathe([(0, 0), (.034, .05), (.018, .13), (0, .24)], (-.85 + i * .17, .0, 1.02 + .13 * (i % 3) - (.0 if abs(i - 5) < 4 else .3)), 'screen', 'Z', 10, (0, 10, 0))
    umbrella(k, (0, -.02, .68), .7, ('yellow', 'orange'), 1.0)
    k.lathe([(0, .03), (.6, .025), (.75, 0)], (0, 0, -.0), 'puddle', 'Z', 30)
    at(k, (-.02, -.1, .03))
    little(k, 'red', 'black', 'glass_blue', .52)


@card('job_battery', yaw=-24, pitch=12)
def battery(k):
    k.cyl(.46, 1.5, (0, 0, .78), 'black', n=44, bevel=.03)
    k.cyl(.47, .34, (0, 0, .24), 'gold', n=44, bevel=.02)
    k.cyl(.17, .14, (0, 0, 1.58), 'satin', n=28, bevel=.02)
    k.box((.56, .1, .84), (0, -.42, .92), 'graphite', .06, 3)
    for i in range(4):
        k.box((.42, .05, .14), (0, -.47, .62 + i * .2), 'led_red' if i == 0 else 'black_soft', .02, 2)
    k.extrude([(-.02, .24), (.12, .24), (.05, .06), (.14, .06), (-.07, -.24), (-.01, -.03), (-.11, -.03)], .05, (.62, -.2, 1.5), 'yellow', 'XZ', .01, 1)
    k.box((.05, .06, .56), (.62, -.24, 1.5), 'red', .01, 1, (0, 42, 0))


@card('job_carpet', yaw=-20, pitch=22)
def carpet(k):
    for i in range(3):
        k.box((1.1, .36, .16 + i * .16), (0, .3 + i * .36, .08 + i * .08), 'offwhite', .02, 1)
        k.box((.72, .38, .02), (0, .3 + i * .36, .17 + i * .16), 'carpet', 0)
        k.box((.72, .02, .16), (0, .115 + i * .36, .09 + i * .16), 'carpet', 0)
    k.box((.72, 1.3, .03), (0, -.5, .02), 'carpet', 0)
    for s in (-1, 1):
        for y in (-.9, .0):
            k.cyl(.11, .04, (s * .56, y, .02), 'gold', n=22, bevel=.01)
            rod(k, .028, .62, (s * .56, y, .34), 'gold', n=10)
            blob(k, .055, (s * .56, y, .68), 'gold', 1, 12, 7)
        pts = [Vector((s * .56, -.9 + .9 * i / 10, .6 - .2 * math.sin(math.pi * i / 10))) for i in range(11)]
        for a, b in zip(pts, pts[1:]):
            d = b - a
            rod(k, .032, d.length * 1.1, (a + b) / 2, 'red', n=8, rot=(-math.degrees(math.atan2(d.y, d.z)), 0, 0))
    at(k, (0, 1.02, .5))
    little(k, 'black', 'gold', 'glass_purple', .62)
    home(k)
    k.extrude([(math.cos(math.radians(90 + 36 * i)) * (.24 if i % 2 == 0 else .1), math.sin(math.radians(90 + 36 * i)) * (.24 if i % 2 == 0 else .1)) for i in range(10)],
              .06, (0, 1.05, 1.26), 'trophy', 'XZ', .012, 2)


@card('job_streetday', yaw=-26, pitch=14)
def streetday(k):
    k.box((2.5, 1.5, .1), (0, 0, .05), 'asphalt', .03, 2)
    k.box((2.5, .5, .1), (0, .52, .1), 'pavement', .02, 1)
    for i in range(5):
        k.box((.16, .7, .012), (.42 + i * .2 - .3, -.36, .106), 'road_line', 0)
    taxi(k, (-.55, -.32, .1), 0, .5)
    home(k)
    rod(k, .035, 1.6, (.92, .5, .9), 'graphite', n=10)
    for z, t, c, a in ((1.5, 'F/8 ST', 'green', -10), (1.24, 'BE THERE', 'blue', 14)):
        at(k, (.92, .46, z), (0, 0, a))
        k.box((1.0, .05, .22), (0, 0, 0), c, .02, 2)
        k.text(t, .14, (0, -.03, -.005), 'ink', f='wide', spacing=.86)


@card('job_budget', yaw=-26, pitch=22)
def budget(k):
    k.box((1.3, .86, .07), (0, 0, .05), 'leather_plain', .03, 3)
    k.box((1.3, .84, .06), (0, .42, .42), 'leather_plain', .03, 3, (72, 0, 0))
    k.box((1.16, .7, .02), (0, -.02, .095), 'wood', .01, 1)
    k.box((.46, .3, .03), (-.3, -.16, .115), 'leather_plain', .01, 1)
    k.cyl(.17, .035, (.3, -.12, .125), 'gold', n=30, bevel=.01)
    k.text('1', .2, (.3, -.12, .145), 'wood', 'top', 'slab')
    # a moth, the only thing that lives here
    at(k, (.05, -.1, .82), (20, 0, 0))
    k.lathe([(0, -.13), (.035, -.06), (.04, .05), (0, .13)], (0, 0, 0), 'hair_grey', 'Z', 10)
    for s in (-1, 1):
        k.extrude([(0, .08), (s * .36, .24), (s * .38, .02), (s * .22, -.14), (0, -.06)][::s], .015, (0, 0, 0), 'fur_light', 'XZ', .004, 1, (0, 0, s * 24))
        disc(k, .05, .02, (s * .23, -.1, .09), 'wood', n=14)
        rod(k, .006, .16, (s * .035, 0, .19), 'hair_grey', n=5, rot=(0, s * 24, 0))


@card('job_wedding', yaw=-22, pitch=12)
def wedding(k):
    k.cyl(.82, .05, (0, 0, .03), 'chrome', n=48, bevel=.015)
    for r, z, h in ((.66, .24, .36), (.47, .58, .32), (.3, .87, .26)):
        k.cyl(r, h, (0, 0, z), 'print_white', n=48, bevel=.03)
        n = int(r * 24)
        for i in range(n):
            a = 2 * math.pi * i / n
            blob(k, .042, (r * math.cos(a), r * math.sin(a), z - h / 2 + .03), 'pink', 1, 8, 5)
    for i in range(7):
        a = math.radians(200 + i * 24)
        blob(k, .065, (.47 * math.cos(a) * 1.1, .47 * math.sin(a) * 1.1, .46), 'lipstick', .8, 10, 6)
    at(k, (-.15, -.02, 1.0), (0, 0, 14))
    little(k, 'black', 'satin', 'glass_blue', .3)
    at(k, (.17, -.02, 1.0), (0, 0, -14))
    little(k, 'print_white', 'pink', 'glass_purple', .28)
    home(k)
    k.torus(.36, .026, (0, .1, 1.08), 'palm_leaf', '-Y', 30, 7, (0, 0, 0), 180)
    for i in range(7):
        a = math.radians(15 + 25 * i)
        blob(k, .05, (.36 * math.cos(a), .08, 1.08 + .36 * math.sin(a)), ('pink', 'white', 'red')[i % 3], 1, 10, 6)


@card('job_sports', yaw=-24, pitch=14)
def sports(k):
    # a whistle, a ball and a medal
    r = .42
    at(k, (.5, .15, r))
    blob(k, r, (0, 0, 0), 'white', 1, 30, 16)
    for a, b in ((-90, 8), (-35, 40), (-140, 42), (-60, -42), (-122, -40), (0, -8), (180, -8)):
        ca, cb = math.radians(a), math.radians(b)
        p = Vector((math.cos(ca) * math.cos(cb), math.sin(ca) * math.cos(cb), math.sin(cb)))
        k.xf = Matrix.Translation(Vector((.5, .15, r)) + p * (r - .02)) @ p.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        k.cyl(.13, .05, (0, 0, 0), 'black', n=5, bevel=.006)
    home(k)
    at(k, (-.42, -.25, .26), (0, 0, 12))
    k.cyl(.26, .3, (0, 0, 0), 'yellow', '-Y', .03, 34)
    k.box((.5, .22, .17), (-.3, 0, .165), 'yellow', .025, 2)
    k.box((.16, .24, .06), (-.13, 0, .25), 'black', .01, 1)
    blob(k, .08, (.02, -.15, .02), 'wood', 1, 12, 7)
    k.torus(.07, .018, (.3, 0, .1), 'chrome', '-Y', 16, 6)
    home(k)
    for s in (-1, 1):
        k.box((.14, .02, .62), (-.32 + s * .12, .32, 1.16), 'blue' if s < 0 else 'red', 0, 1, (0, s * 20, 0))
    k.cyl(.23, .05, (-.32, .3, .82), 'trophy', '-Y', .015, 34)
    k.text('1', .28, (-.32, .27, .82), 'wood', f='slab')


@card('job_museum', yaw=-20, pitch=8)
def museum(k):
    for s in (-1, 1):
        k.box((1.5, .1, .14), (0, 0, .92 + s * .55), 'gold', .03, 2)
        k.box((.14, .1, 1.24), (s * .68, 0, .92), 'gold', .03, 2)
    holiday(k, 1.24, .98, (0, .0, .92))
    # a fence, and a sign that means it
    for x in (-.75, .75):
        k.cyl(.12, .04, (x, -.6, .02), 'gold', n=22, bevel=.01)
        rod(k, .026, .56, (x, -.6, .3), 'gold', n=10)
        blob(k, .05, (x, -.6, .6), 'gold', 1, 12, 7)
    pts = [Vector((-.75 + 1.5 * i / 12, -.6, .54 - .18 * math.sin(math.pi * i / 12))) for i in range(13)]
    for a, b in zip(pts, pts[1:]):
        d = b - a
        rod(k, .028, d.length * 1.1, (a + b) / 2, 'red', n=8, rot=(0, math.degrees(math.atan2(d.x, d.z)), 0))
    at(k, (.52, -.72, 1.0), (0, 0, 0))
    disc(k, .34, .03, (0, 0, 0), 'print_white', n=40)
    k.extrude([(-.02, .22), (.12, .22), (.04, .04), (.14, .04), (-.08, -.24), (-.01, -.02), (-.12, -.02)], .03, (0, -.02, 0), 'black', 'XZ', 0)
    k.torus(.32, .04, (0, -.02, 0), 'red', '-Y', 40, 8)
    k.box((.06, .04, .62), (0, -.03, 0), 'red', 0, 1, (0, -45, 0))


@card('job_exposure', yaw=-12, pitch=8)
def exposure(k):
    k.box((2.0, .08, 1.7), (0, .4, .95), 'sky_moon', .06, 3)
    for i, r in enumerate((.18, .3, .42, .54, .66, .78, .9)):
        for j in range(3):
            a0 = i * 47 + j * 120
            k.torus(r, .011, (.1, .345, 1.1), ('star', 'gel_blue', 'star', 'gel_amber')[(i + j) % 4], '-Y', 26, 5, (0, a0, 0), 62)
    blob(k, .035, (.1, .33, 1.1), 'star', 1, 10, 6)
    k.box((2.2, 1.0, .12), (0, 0, .06), 'regolith_dark', .05, 2)
    for a in (90, 210, 330):
        c = math.radians(a)
        rod(k, .024, .66, (-.3 + .13 * math.cos(c), -.15 + .13 * math.sin(c), .4), 'black', n=8, rot=(25 * math.sin(c), -25 * math.cos(c), 0))
    at(k, (-.3, -.15, .7), (18, 0, 0))
    little(k, 'graphite', 'satin', 'glass_blue', .46)


@card('job_lowgrav', yaw=-24, pitch=14)
def lowgrav(k):
    blob(k, 1.05, (0, .1, -.32), 'regolith_light', .72, 34, 16)
    for x, y, z, r in ((-.45, -.4, .27, .17), (.42, -.5, .2, .13), (.05, -.72, .06, .1), (.62, .1, .3, .12)):
        k.torus(r, .03, (x, y, z), 'regolith', 'Z', 20, 6, (16 if y < -.3 else 0, x * 18, 0))
    # a helmet with the whole table in its visor
    blob(k, .36, (-.12, .05, .82), 'white', 1, 28, 15)
    k.xf = Matrix.Translation((-.12, -.1, .84)) @ Matrix.Scale(.78, 4, (0, 0, 1))
    blob(k, .3, (0, 0, 0), 'glass_amber', 1, 26, 13)
    home(k)
    k.torus(.27, .05, (-.12, .05, .52), 'grey', 'Z', 28, 8)
    rod(k, .022, 1.2, (.55, .2, .98), 'satin', n=8)
    k.box((.6, .02, .38), (.86, .2, 1.38), 'red', .004, 1)
    k.text('MINE', .17, (.86, .185, 1.38), 'ink', f='wide', spacing=.86)
    for x, z, r in ((-.85, 1.5, .05), (-.55, 1.72, .035), (.15, 1.75, .045), (-.95, 1.0, .03)):
        blob(k, r, (x, .4, z), 'star', 1, 8, 5)


@card('job_schoolrun', yaw=-22, pitch=12)
def schoolrun(k):
    k.box((1.7, .08, 1.1), (0, .3, .92), 'wood', .03, 2)
    k.box((1.54, .04, .94), (0, .26, .92), 'hill', .01, 1)
    k.text('CLASS OF F/8', .17, (0, .23, 1.2), 'ink', f='script', depth=.002)
    for i in range(5):
        k.box((.14, .01, .2), (-.5 + i * .25, .234, .8), 'offwhite', .03, 2)
        disc(k, .06, .01, (-.5 + i * .25, .234, .96), 'offwhite', n=14)
    blob(k, .22, (-.52, -.3, .2), 'red', .92, 20, 11)
    rod(k, .018, .14, (-.52, -.3, .44), 'wood', n=6, rot=(0, 14, 0))
    k.extrude([(0, 0), (.16, .07), (.2, .0), (.06, -.05)], .015, (-.5, -.3, .47), 'palm_leaf', 'XZ', .003, 1)
    at(k, (.3, -.35, .07), (0, 0, 24))
    k.cyl(.065, .9, (0, 0, 0), 'yellow', 'X', .004, 6)
    k.cyl(.068, .1, (-.42, 0, 0), 'pink', 'X', .01, 14)
    k.cyl(.07, .06, (-.35, 0, 0), 'chrome', 'X', .004, 14)
    k.lathe([(.062, 0), (0, .16)], (.45, 0, 0), 'wood_light', 'X', 6)
    k.lathe([(.02, .11), (0, .165)], (.45, 0, 0), 'black', 'X', 6)


@card('job_encore', yaw=-20, pitch=12)
def encore(k):
    k.cyl(.86, .14, (0, 0, .07), 'stage_board', n=44, bevel=.03)
    k.torus(.86, .03, (0, 0, .13), 'gel_pink', 'Z', 44, 6)
    k.cyl(.24, .06, (0, .1, .17), 'black', n=24, bevel=.02)
    rod(k, .028, 1.1, (0, .1, .72), 'chrome', n=10)
    k.lathe([(0, 0), (.05, .0), (.085, .22), (0, .23)], (0, .1, 1.24), 'black', 'Z', 18)
    blob(k, .15, (0, .1, 1.52), 'satin', 1.08, 20, 11)
    k.torus(.15, .018, (0, .1, 1.5), 'gold', 'Z', 24, 6)
    for x, y, a, c in ((-.42, -.4, 24, 'red'), (.1, -.58, -14, 'lipstick'), (.5, -.3, -50, 'red')):
        at(k, (x, y, .19), (0, 0, a))
        rod(k, .018, .52, (.26, 0, 0), 'palm_leaf', 'X', 7)
        k.box((.13, .06, .012), (.3, .05, .01), 'palm_leaf', .004, 1, (0, 0, 32))
        for r, z in ((.1, 0), (.07, .035), (.04, .06)):
            k.lathe([(0, -.05), (r, -.02), (r * .9, .06), (0, .04)], (-z, 0, .02), c, 'X', 10, (0, 180, 0))


@card('job_soundcheck', yaw=-26, pitch=10)
def soundcheck(k):
    speaker_stack(k, 0, 0, 0, 2, 1.3)
    home(k)
    for i, r in enumerate((.36, .54, .72)):
        for s in (-1, 1):
            k.torus(r, .03, (s * .62, -.3, .62), ('gel_pink', 'gel_blue', 'gel_amber')[i], '-Y', 18, 7, (0, 45 if s > 0 else 225, 0), 90)


@card('job_bigfive', yaw=-14, pitch=8)
def bigfive(k):
    # a lion, delighted to be photographed
    n = 18
    for i in range(n):
        a = 2 * math.pi * i / n
        blob(k, .2, (.6 * math.cos(a), .1, .85 + .6 * math.sin(a)), 'giraffe_spot' if i % 2 else 'hair_red', .95, 12, 7)
    disc(k, .62, .3, (0, .1, .85), 'giraffe_spot', n=36)
    blob(k, .52, (0, -.05, .85), 'giraffe', .95, 28, 15)
    for s in (-1, 1):
        blob(k, .15, (s * .42, -.02, 1.28), 'giraffe', 1, 14, 8)
        blob(k, .08, (s * .42, -.12, 1.28), 'pink', 1, 10, 6)
        blob(k, .065, (s * .18, -.5, .98), 'black', 1.15, 12, 7)
        blob(k, .02, (s * .18 - .022, -.56, 1.01), 'glint', 1, 6, 4)
        blob(k, .16, (s * .1, -.5, .7), 'fur_light', .8, 16, 9)
        for j in range(3):
            k.box((.26, .01, .012), (s * .34, -.52, .76 - j * .06), 'black', 0, 1, (0, s * (-12 + j * 12), 0))
    k.extrude([(-.1, .05), (.1, .05), (0, -.08)], .08, (0, -.62, .82), 'black', 'XZ', .02, 2)
    k.box((.02, .02, .1), (0, -.64, .71), 'black', 0)
    blob(k, .09, (0, -.54, .55), 'lipstick', .5, 12, 6)


@card('job_waterhole', yaw=-26, pitch=16)
def waterhole(k):
    k.lathe([(0, .1), (1.3, .1), (1.42, .05), (1.44, -.05), (0, -.05)], (0, 0, 0), 'savanna', 'Z', 46)
    n = 30
    edge = [((.78 + .07 * math.sin(3 * a)) * math.cos(a), (.46 + .04 * math.sin(4 * a)) * math.sin(a)) for a in (2 * math.pi * i / n for i in range(n))]
    k.extrude([(x * 1.12, y * 1.18) for x, y in edge], .04, (.22, -.42, .1), 'termite', 'XY', 0)
    k.extrude(edge, .04, (.22, -.42, .115), 'sea', 'XY', 0)
    for r in (.16, .26):
        k.torus(r, .012, (.1, -.45, .137), 'surf', 'Z', 24, 5)
    giraffe(k, -.62, .5, 34, .52)
    zebra(k, .82, .42, -28, .62, True)


# --------------------------------------------------------------- pages of the album with nothing on them yet

@card('page_prints', yaw=-16, pitch=8)
def page_prints(k):
    """A drying line, with one blank print on it and pegs that are waiting for more."""
    n = 14
    pts = [(-1.5 + 3 * i / n, 0, 1.5 - .16 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for a, b in zip(pts, pts[1:]):
        k.xf = Matrix.Identity(4)
        d = Vector(b) - Vector(a)
        rod(k, .014, d.length + .01, [(p + q) / 2 for p, q in zip(a, b)], 'offwhite', 'X', 6, rot=(0, -math.degrees(math.atan2(d.z, d.x)), 0))
    for s in (-1, 1):
        k.box((.1, .1, 1.6), (s * 1.52, 0, .8), 'wood_light', .015, 1)
        k.box((.5, .5, .07), (s * 1.52, 0, .035), 'wood_light', .015, 1)
    for x, m, tilt in ((-1.02, 'red', 3), (-.42, 'yellow', -2), (.42, 'yellow', -2), (1.02, 'shop_teal', 4)):
        z = 1.5 - .16 * math.sin(math.pi * (x + 1.5) / 3)
        for s in (-1, 1):
            k.box((.07, .035, .24), (x, s * .03, z + .02), m, .01, 1, (s * 7, tilt, 0))
        k.torus(.03, .009, (x, 0, z + .03), 'satin', 'X', 12, 5)
    # the print, not showing anything yet
    k.box((1.06, .025, 1.2), (0, 0, .76), 'print_white', .008, 1, (0, -1.5, 0))
    k.box((.88, .012, .88), (0, -.016, .84), 'graphite', 0, 1, (0, -1.5, 0))
    for r, w in ((.3, .05), (.14, .05)):
        k.torus(r, w * .32, (0, -.024, .84), 'satin', '-Y', 26, 5)
    # a tray of developer underneath
    k.box((1.5, .8, .05), (0, -.45, .03), 'red', .02, 1)
    for s in (-1, 1):
        k.box((1.5, .05, .2), (0, -.45 + s * .4, .12), 'red', .015, 1)
        k.box((.05, .8, .2), (s * .74, -.45, .12), 'red', .015, 1)
    k.box((1.42, .74, .02), (0, -.45, .13), 'sea', 0)


@card('page_runs', yaw=-28, pitch=30)
def page_runs(k):
    """An open logbook that nobody has written in, with a pencil across it."""
    k.box((2.1, 1.44, .07), (0, 0, .035), 'pencil_red' if 'pencil_red' in lib.PALETTE else 'red', .03, 2)
    for s in (-1, 1):
        for j in range(4):
            k.box((1.0 - j * .015, 1.34, .03), (s * (.5 - j * .006), 0, .09 + j * .028), 'print_white' if j == 3 else 'offwhite', .008, 1, (0, s * 1.4, 0))
        for i in range(7):
            k.box((.78, .012, .004), (s * .52, .46 - i * .16, .2 + .012 * -s * 0), 'sea', 0, 1, (0, s * 1.4, 0))
    k.box((.035, 1.36, .02), (0, 0, .175), 'graphite', .006, 1)
    # the pencil
    k.xf = Matrix.Translation((.5, -.06, .28)) @ euler((0, 0, 34))
    k.cyl(.055, 1.05, (0, 0, 0), 'yellow', 'X', .004, 6)
    k.cyl(.057, .12, (.56, 0, 0), 'satin', 'X', .004, 14)
    k.cyl(.052, .12, (.67, 0, 0), 'pink', 'X', .015, 14)
    k.lathe([(0, .2), (.016, .15), (.055, 0), (0, 0)], (-.525, 0, 0), 'wood_light', 'X', 12, rot=(0, 180, 0))
    k.xf = Matrix.Identity(4)
    # a film can to stand it next to
    k.cyl(.24, .5, (-1.0, .92, .27), 'yellow', n=30, bevel=.01)
    for z in (.04, .52):
        k.cyl(.26, .06, (-1.0, .92, z), 'black', n=30, bevel=.014)
    k.cyl(.09, .1, (-1.0, .92, .6), 'black', n=18, bevel=.01)


@card('page_table', yaw=-26, pitch=26)
def page_table(k):
    """Four cameras round a folding table, all looking at the same roll of film."""
    k.box((1.5, 1.5, .07), (0, 0, .74), 'wood_light', .03, 3)
    k.box((1.4, 1.4, .05), (0, 0, .69), 'graphite', .02, 2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            rod(k, .03, .7, (sx * .6, sy * .6, .35), 'satin', n=10)
            k.cyl(.045, .04, (sx * .6, sy * .6, .02), 'black', n=12, bevel=.008)
    # what it is all about
    k.cyl(.13, .3, (0, 0, .93), 'yellow', n=26, bevel=.008)
    for z in (.785, 1.075):
        k.cyl(.145, .035, (0, 0, z), 'black', n=26, bevel=.008)
    k.cyl(.05, .06, (0, 0, 1.12), 'black', n=14, bevel=.006)
    trims = [('black', 'satin', 'glass_blue'), ('offwhite', 'red', 'glass_blue'), ('mint' if 'mint' in lib.PALETTE else 'sea', 'offwhite', 'glass_blue'), ('graphite', 'gold', 'glass_blue')]
    for i, (m, trim, glass) in enumerate(trims):
        turn = i * 90 + 8
        a = math.radians(turn)
        # Standing in front of the table is the back of the picture for this one.
        x, y = math.sin(a) * 1.28, -math.cos(a) * 1.28
        k.xf = Matrix.Translation((x, y, 0)) @ euler((0, 0, turn + 180))
        for j in range(3):
            b = math.radians(j * 120 + 30)
            rod(k, .022, .98, (math.cos(b) * .17, math.sin(b) * .17, .45), 'graphite', n=8, rot=(math.degrees(math.sin(b) * .34), -math.degrees(math.cos(b) * .34), 0))
        k.cyl(.07, .05, (0, 0, .92), 'black', n=16, bevel=.008)
        k.xf = Matrix.Translation((x, y, .945)) @ euler((0, 0, turn + 180))
        little(k, m, trim, glass, .62)
    k.xf = Matrix.Identity(4)


@card('page_board', yaw=-18, pitch=10)
def page_board(k):
    """The picture of the day, pinned up with a rosette on it."""
    k.box((1.9, .08, 1.5), (0, .1, .75), 'wood_light', .03, 2)
    k.box((1.76, .06, 1.36), (0, .045, .75), 'wood', .01, 1)
    k.xf = Matrix.Translation((-.16, -.02, .78)) @ euler((0, -4, 0))
    picture(k, 1.15, .92, 'print_white', tail=0)
    k.xf = Matrix.Identity(4)
    for x, z in ((-.68, 1.2), (.36, 1.27)):
        k.cyl(.045, .07, (x, -.1, z), 'red', '-Y', .02, 18)
    # the rosette
    c = (.52, -.17, .46)
    for s in (-1, 1):
        k.box((.13, .02, .46), (c[0] + s * .08, c[1] + .02, c[2] - .3), 'red', .004, 1, (0, s * -13, 0))
    for i in range(14):
        a = i * 360 / 14
        k.box((.1, .035, .13), (c[0] + math.sin(math.radians(a)) * .22, c[1], c[2] + math.cos(math.radians(a)) * .22), 'red' if i % 2 else 'offwhite', .012, 2, (0, a, 0))
    k.cyl(.19, .06, (c[0], c[1] - .02, c[2]), 'gold', '-Y', .012, 30)
    k.cyl(.15, .03, (c[0], c[1] - .055, c[2]), 'offwhite', '-Y', .006, 30)
    k.text('1', .26, (c[0], c[1] - .072, c[2]), 'black', 'front', 'wide')


# --------------------------------------------------------------- special runs

@card('twist_toybox', yaw=-26, pitch=22)
def toybox(k):
    """The bin by the till, everything must go."""
    k.box((1.5, 1.0, .74), (0, 0, .37), 'yellow', .05, 3)
    k.box((1.56, 1.06, .1), (0, 0, .72), 'red', .03, 2)
    k.box((1.38, .88, .04), (0, 0, .755), 'black', 0)
    for x, y, z, rot, m, trim, glass, w in (
            (-.44, .14, .62, (0, -18, 14), 'green', 'yellow', 'glass_green', .56),
            (.06, .2, .7, (0, 8, -12), 'black', 'satin', 'glass_blue', .6),
            (.5, .12, .6, (0, 22, -20), 'pink', 'offwhite', 'glass_purple', .54),
            (-.18, -.22, .56, (-12, -8, 8), 'offwhite', 'red', 'glass_amber', .54),
            (.34, -.24, .54, (-10, 12, -6), 'blue', 'offwhite', 'glass_red', .5)):
        at(k, (x, y, z), rot)
        little(k, m, trim, glass, w)
    home(k)
    rod(k, .025, 1.1, (-.66, .38, 1.2), 'wood_light', n=10)
    at(k, (-.66, .34, 1.78), (0, -6, 0))
    k.box((.92, .05, .46), (0, 0, 0), 'red', .03, 2)
    k.box((.84, .02, .38), (0, -.03, 0), 'offwhite', .02, 1)
    k.text('SALE', .27, (0, -.045, 0), 'red', f='wide', spacing=.86)
    home(k)
    k.text('ALL 1 OR 2', .19, (0, -.506, .34), 'black', f='wide', spacing=.86)


@card('twist_oldmoney', yaw=-24, pitch=12)
def oldmoney(k):
    """A camera that has never had to look at the price."""
    rng = random.Random(9)
    for x, y, n in ((0, .05, 7), (-.46, .1, 5), (.46, .12, 6), (-.24, -.3, 3), (.26, -.32, 4), (-.7, -.24, 2), (.72, -.2, 2)):
        for i in range(n):
            k.cyl(.23, .06, (x + rng.uniform(-.018, .018), y + rng.uniform(-.018, .018), .03 + i * .066), 'gold', n=30, bevel=.012)
    at(k, (0, .06, .47))
    little(k, 'black', 'gold', 'glass_purple', .86)
    # the hat, a little to one side
    at(k, (.02, .05, 1.08), (0, 7, 0))
    k.cyl(.36, .04, (0, 0, 0), 'black', n=36, bevel=.012)
    k.lathe([(.21, .02), (.2, .16), (.235, .46), (.22, .48), (0, .48)], (0, 0, 0), 'black', 'Z', 34)
    k.cyl(.212, .09, (0, 0, .075), 'red', n=34, bevel=.004)
    home(k)
    # and the monocle
    ring(k, .215, .022, (0, -.25, .702), 'gold', '-Y', 40)


@card('twist_twins', yaw=-16, pitch=12)
def twins(k):
    for s, tilt in ((-1, -5), (1, 5)):
        at(k, (s * .47, 0, 0), (0, tilt, s * -7))
        little(k, 'red', 'offwhite', 'glass_blue', .84)
    home(k)
    # one ribbon round the pair of them
    k.box((1.86, .44, .1), (0, 0, .22), 'yellow', .03, 2)
    at(k, (0, -.33, .26))
    for s in (-1, 1):
        k.torus(.12, .035, (s * .12, 0, .03), 'yellow', '-Y', 20, 8, (0, 0, s * 22))
        k.box((.1, .025, .3), (s * .08, 0, -.12), 'yellow', .008, 1, (0, s * 20, 0))
    blob(k, .06, (0, -.03, .02), 'yellow', 1, 12, 7)
    # the sticker that sold them
    at(k, (0, .2, .8), (0, 6, 0))
    k.extrude([(math.cos(math.radians(i * 11.25)) * (.4 if i % 2 else .35), math.sin(math.radians(i * 11.25)) * (.4 if i % 2 else .35)) for i in range(32)], .05, (0, 0, 0), 'yellow', 'XZ', .008, 1)
    k.text('2=1', .27, (0, -.03, .04), 'red', f='wide', spacing=.9)
    home(k)


@card('twist_barehands', yaw=-22, pitch=10)
def barehands(k):
    """The board where the kit should hang, with only the outlines left."""
    k.box((1.7, .08, 1.24), (0, .3, .65), 'wood_light', .03, 2)
    k.box((1.56, .03, 1.1), (0, .25, .65), 'offwhite', .01, 1)
    y = .228
    # a flash, a tripod, a lens and a strap that aren't there
    k.box((.26, .012, .17), (-.55, y, 1.0), 'grey', .02, 1)
    k.box((.13, .012, .24), (-.55, y, .81), 'grey', .015, 1)
    for a in (-17, 0, 17):
        k.box((.04, .012, .5), (-.06 - .075 * (a / 17), y, .77), 'grey', .008, 1, (0, a, 0))
    k.box((.16, .012, .1), (-.06, y, 1.05), 'grey', .015, 1)
    disc(k, .2, .012, (.48, y, .92), 'grey', n=34)
    disc(k, .12, .016, (.48, y - .002, .92), 'offwhite', n=30)
    ring(k, .15, .02, (.5, y, .46), 'grey', '-Y', 26)
    for x, z in ((-.55, 1.15), (-.06, 1.15), (.48, 1.17), (.5, .66)):
        k.cyl(.022, .11, (x, .2, z), 'satin', '-Y', .004, 12)
    # and the one who has to do without
    at(k, (-.3, -.36, 0), (0, 0, 8))
    little(k, 'champagne', 'satin', 'glass_green', .66)
    home(k)
    k.box((1.7, 1.1, .06), (0, -.12, -.03), 'wood', .02, 2)


@card('twist_crowd', yaw=-22, pitch=16)
def crowd(k):
    """Tall ones at the back, please."""
    for i, (y, z, w) in enumerate(((-.5, 0, 1.9), (-.02, .26, 1.9), (.46, .52, 1.9))):
        k.box((w, .5, z + .1), (0, y, (z + .1) / 2), 'wood_light' if i % 2 else 'wood', .015, 1)
    looks = (('red', 'offwhite', 'glass_blue'), ('black', 'satin', 'glass_purple'), ('mint', 'offwhite', 'glass_red'), ('champagne', 'satin', 'glass_green'),
             ('blue', 'offwhite', 'glass_amber'), ('yellow', 'black', 'glass_blue'), ('pink', 'offwhite', 'glass_purple'), ('green', 'yellow', 'glass_amber'),
             ('offwhite', 'red', 'glass_green'), ('black', 'gold', 'glass_red'), ('orange', 'black', 'glass_blue'))
    i = 0
    for y, z, xs in ((-.5, .1, (-.62, -.02, .58)), (-.02, .36, (-.69, -.23, .23, .69)), (.46, .62, (-.69, -.23, .23, .69))):
        for x in xs:
            at(k, (x, y, z), (0, 0, x * 14))
            little(k, *looks[i], .43 if len(xs) > 3 else .48)
            i += 1
    home(k)


@card('twist_fragile', yaw=-30, pitch=20)
def fragile(k):
    k.box((1.3, .96, .84), (0, 0, .42), 'cardboard', .015, 1)
    k.box((1.2, .86, .02), (0, 0, .845), 'black', 0)
    for s in (-1, 1):
        k.box((.4, .94, .025), (s * .8, 0, .93), 'cardboard', .006, 1, (0, s * -28, 0))
    k.box((1.28, .4, .025), (0, .6, .98), 'cardboard', .006, 1, (58, 0, 0))
    rng = random.Random(3)
    for _ in range(46):
        k.cyl(.05, .11, (rng.uniform(-.52, .52), rng.uniform(-.36, .36), .85 + rng.uniform(0, .07)), rng.choice(('offwhite', 'print_white', 'mint')), n=10, bevel=.018, rot=(rng.uniform(0, 180), rng.uniform(0, 180), 0))
    at(k, (.02, .04, .82), (0, -12, 12))
    little(k, 'black', 'satin', 'glass_purple', .74)
    home(k)
    # the broken glass that every carrier ignores
    at(k, (-.36, -.486, .5))
    k.extrude([(-.13, .24), (.13, .24), (.115, .02), (.05, -.05), (.022, -.06), (.022, -.2), (.1, -.225), (.1, -.25), (-.1, -.25), (-.1, -.225), (-.022, -.2), (-.022, -.06), (-.05, -.05), (-.115, .02)][::-1], .008, (0, 0, 0), 'red', 'XZ', 0)
    k.extrude([(.0, .25), (.05, .25), (.02, .15), (.07, .12), (.01, -.02), (.025, .09), (-.03, .13)][::-1], .012, (0, -.004, 0), 'cardboard', 'XZ', 0)
    home(k)
    k.text('FRAGILE', .2, (.2, -.484, .54), 'red', f='wide', spacing=.84)
    k.box((.66, .008, .025), (.2, -.484, .38), 'red', 0)
    k.text('REALLY', .12, (.2, -.484, .28), 'red', f='wide', spacing=.86)


@card('twist_perky', yaw=-26, pitch=16)
def perky(k):
    """A pass, a present and a mug: more than they ever pay in money."""
    k.box((.78, .7, .56), (.34, .2, .28), 'shop_teal', .02, 2)
    k.box((.84, .76, .14), (.34, .2, .6), 'shop_teal', .02, 2)
    k.box((.14, .78, .71), (.34, .2, .355), 'yellow', .008, 1)
    k.box((.86, .14, .71), (.34, .2, .355), 'yellow', .008, 1)
    for s in (-1, 1):
        k.torus(.14, .04, (.34 + s * .14, .2, .78), 'yellow', '-Y', 20, 8, (0, 0, s * 26))
    blob(k, .07, (.34, .18, .74), 'yellow', 1, 12, 7)
    # the mug that looks like a lens
    k.lathe([(0, 0), (.2, 0), (.21, .02), (.21, .2), (.24, .24), (.24, .56), (.21, .56), (.2, .3), (0, .3)], (-.44, -.24, 0), 'black', 'Z', 36)
    k.knurl(.247, .13, (-.44, -.24, .38), 'rubber', 'Z', 34, .014)
    k.cyl(.243, .03, (-.44, -.24, .2), 'red', n=36, bevel=.004)
    k.cyl(.2, .02, (-.44, -.24, .5), 'leather_plain', n=30, bevel=.002)
    k.torus(.13, .035, (-.7, -.24, .32), 'black', '-Y', 22, 8, (0, 0, 0))
    for i in range(2):
        for j in range(6):
            blob(k, .035 - j * .003, (-.5 + i * .13 + .035 * math.sin(j * 1.1 + i), -.24, .68 + j * .065), 'print_white', 1.2, 10, 6)
    # the pass, propped against the present
    at(k, (.36, -.3, .27), (-14, 8, 0))
    k.box((.36, .025, .5), (0, 0, 0), 'print_white', .02, 2)
    k.box((.36, .03, .14), (0, -.002, .18), 'red', .01, 1)
    k.text('CREW', .1, (0, -.02, .178), 'print_white', f='wide', spacing=.86)
    disc(k, .09, .012, (0, -.014, .02), 'mint', n=26)
    disc(k, .05, .012, (0, -.022, .02), 'black', n=22)
    for i in range(2):
        k.box((.24, .006, .025), (0, -.015, -.12 - i * .06), 'graphite', 0)
    home(k)


@card('twist_sponsors', yaw=-18, pitch=10)
def sponsors(k):
    """The wall that people stand in front of, and somebody standing in front of it."""
    k.box((1.9, .06, 1.42), (0, .34, .78), 'print_white', .01, 1)
    for s in (-1, 1):
        rod(k, .035, 1.56, (s * .97, .34, .78), 'satin', n=12)
        k.box((.08, .6, .05), (s * .97, .34, .02), 'satin', .01, 1)
    rod(k, .03, 1.94, (0, .34, 1.52), 'satin', 'X', n=12)
    marks = ('red', 'yellow', 'green', 'blue', 'orange', 'black', 'pink')
    for r in range(4):
        for c in range(5):
            m = marks[(r * 3 + c) % 7]
            x, z = -.7 + c * .35 + (.0 if r % 2 else .0), 1.3 - r * .33
            shape = (r * 2 + c) % 4
            if shape == 0:
                disc(k, .1, .012, (x, .304, z), m, n=26)
            elif shape == 1:
                k.box((.2, .012, .15), (x, .304, z), m, .03, 2)
            elif shape == 2:
                ring(k, .08, .024, (x, .304, z), m, '-Y', 24)
            else:
                k.extrude([(-.11, -.08), (.11, -.08), (0, .11)], .012, (x, .304, z), m, 'XZ', .003, 1)
    k.box((1.9, .8, .04), (0, -.06, .0), 'red', .01, 1)
    at(k, (0, -.12, .02))
    little(k, 'black', 'satin', 'glass_blue', .8)
    # stuck on wherever there was room
    k.cyl(.075, .012, (-.27, -.174, .14), 'yellow', '-Y', .003, 22)
    k.box((.15, .012, .09), (.28, -.174, .12), 'green', .01, 1, (0, -9, 0))
    k.box((.13, .012, .08), (.27, -.174, .26), 'orange', .01, 1, (0, 7, 0))
    home(k)


# --------------------------------------------------------------- output

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = os.path.join(ROOT, 'public', 'cards')
    os.makedirs(out, exist_ok=True)
    for id_ in [a for a in args if not a.startswith('--')] or list(CARDS):
        fn, yaw, pitch = CARDS[id_]
        lib.reset()
        k = Kit()
        fn(k)
        ob = k.join('Card')
        bpy.context.view_layer.update()
        lib.frame_and_render(lib.setup_studio(256), [ob], os.path.join(out, id_ + '.webp'), yaw=yaw, pitch=pitch)
        print(f'BUILT {id_}')
