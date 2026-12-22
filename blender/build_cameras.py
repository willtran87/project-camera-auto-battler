"""Builds every playable camera: blender/models/<id>.glb and public/portraits/<id>.webp

blender -b -P blender/build_cameras.py -- [--no-render] [ids...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import extras  # noqa: E402,F401  (its colours)
import lib  # noqa: E402
from lib import Kit, LEG_H, ROOT, euler  # noqa: E402

CAMERAS = {}


def cam(id_, boot='black', sock='rubber', stance=.27, yaw=-28):
    def deco(fn):
        CAMERAS[id_] = (fn, boot, sock, stance, yaw)
        return fn
    return deco


# --------------------------------------------------------------- outlines

def rounded(pts, r, n=5):
    """Round the corners of a polygon. r is one radius or one per corner."""
    out = []
    k = len(pts)
    for i in range(k):
        p = Vector(pts[i])
        a = Vector(pts[i - 1]) - p
        b = Vector(pts[(i + 1) % k]) - p
        rr = r[i] if isinstance(r, (list, tuple)) else r
        rr = min(rr, a.length * .49, b.length * .49)
        if rr <= 1e-4:
            out.append(tuple(p))
            continue
        p0 = p + a.normalized() * rr
        p1 = p + b.normalized() * rr
        for j in range(n + 1):
            t = j / n
            q = p0 * (1 - t) ** 2 + p * 2 * t * (1 - t) + p1 * t ** 2
            out.append(tuple(q))
    return out


def slab_outline(w, d, r):
    return rounded([(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)], r, 6)


def grip_outline(w, d, gw, gd, r=.07):
    """Top-down body outline with a hand grip on the photographer's right (-X)."""
    return rounded([
        (-w / 2, -d / 2 - gd), (-w / 2 + gw, -d / 2 - gd), (-w / 2 + gw + .09, -d / 2),
        (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2),
    ], [.09, .09, .06, r, r, r], 5)


# --------------------------------------------------------------- body kits

def classic_body(k, w, h, d, metal='satin', skin='leather', top=.17, base=.08, r=.06):
    """Leather-wrapped film body with metal top and bottom plates."""
    k.extrude(slab_outline(w, d, r), base, (0, 0, base / 2), metal, 'XY', .018)
    mid = h - top - base
    k.extrude(slab_outline(w - .014, d - .014, r), mid + .01, (0, 0, base + mid / 2), skin, 'XY', .004, 1)
    k.extrude(slab_outline(w, d, r), top, (0, 0, h - top / 2), metal, 'XY', .022)


def prism(k, x, z, m, w=.5, h=.23, depth=.36, y=-.02, tip=.24, shoulder=.55, bevel=.018):
    pts = [(-w / 2, -.03), (w / 2, -.03), (w / 2 - .015, h * .22), (tip / 2 + (w - tip) * .16, h * shoulder + h * .2),
           (tip / 2, h), (-tip / 2, h), (-tip / 2 - (w - tip) * .16, h * shoulder + h * .2), (-w / 2 + .015, h * .22)]
    k.extrude(pts, depth, (x, y, z), m, 'XZ', bevel, 3)
    return y - depth / 2


def grip_body(k, w, h, d, gw=.27, gd=.17, m='black', rubber='rubber', bevel=.045):
    k.extrude(grip_outline(w, d, gw, gd), h, (0, 0, h / 2), m, 'XY', bevel, 4)
    # rubber wrap around the grip
    o = .008
    wrap = rounded([(-w / 2 - o, -d / 2 - gd - o), (-w / 2 + gw + .01, -d / 2 - gd - o),
                    (-w / 2 + gw + .1, -d / 2 - o), (-w / 2 + gw + .1, -d / 2 + .1), (-w / 2 - o, d / 2 - .06)],
                   [.095, .095, .05, .01, .02], 5)
    k.extrude(wrap, h * .68, (0, 0, h * .42), rubber, 'XY', .02, 2)


def hump(k, z, m, w=.62, h=.26, depth=.4, y=-.03, tip=.3, bevel=.045):
    pts = rounded([(-w / 2, -.05), (w / 2, -.05), (w / 2 - .05, h * .45), (tip / 2 + .03, h), (-tip / 2 - .03, h),
                   (-w / 2 + .05, h * .45)], [0, 0, .06, .07, .07, .06], 5)
    k.extrude(pts, depth, (0, y, z), m, 'XZ', bevel, 4)
    return y - depth / 2


def film_top(k, w, h, d, m='satin', lever=True):
    """Shutter button, speed dial, wind lever and rewind crank."""
    k.dial(.085, .055, (-w * .27, .02, h), m, 'black')
    k.button(.032, (-w * .37, -.06, h), 'chrome', m)
    if lever:
        k.cyl(.07, .03, (-w * .41, .05, h + .015), m)
        k.box((.2, .05, .022), (-w * .36, .11, h + .035), m, .01, 2, (0, 0, 18))
        k.box((.06, .055, .03), (-w * .28, .137, h + .035), 'black', .01, 2, (0, 0, 18))
    k.dial(.08, .06, (w * .39, .02, h), m, m)
    k.box((.13, .026, .018), (w * .39, .02, h + .085), 'chrome', .008, 2, (0, 0, 24))


def window(k, x, y, z, w, h, frame='black', m='window'):
    k.box((w + .035, .02, h + .035), (x, y - .004, z), frame, .008, 2)
    k.box((w, .02, h), (x, y - .01, z), m, .006, 2)


# --------------------------------------------------------------- Cannon

@cam('aewon', boot='red')
def aewon(k):
    w, h, d = 1.28, .68, .34
    classic_body(k, w, h, d, 'satin', 'leather')
    f = prism(k, 0, h, 'satin', .5, .22, .36)
    k.box((.36, .02, .1), (0, f - .002, h + .075), 'black', .008, 2)
    k.text('Cannon', .105, (0, f - .016, h + .073), 'ink', f='slab')
    k.text('AE-Won', .085, (.42, -d / 2 - .002, h - .085), 'black', f='sans')
    film_top(k, w, h, d)
    k.hotshoe((0, .02, h + .22))
    k.box((.1, .05, .34), (-w / 2 + .13, -d / 2 - .012, .32), 'leather', .02, 2)
    k.box((.07, .03, .13), (.44, -d / 2 - .005, .36), 'satin', .01, 2)
    k.cyl(.33, .04, (0, -d / 2 - .01, .34), 'satin', '-Y')
    y = k.lens(0, -d / 2 - .03, .34, [
        (.3, .07, 'chrome', 'knurl'), (.29, .05, 'black', ''), (.31, .1, 'rubber', 'knurl'), (.28, .07, 'black', '')],
        'glass_amber', .2)
    k.text('FD 50mmm 1:1.4ish', .045, (0, -d / 2 - .145, .34 + .29), 'ink', 'top')
    k.lugs(w, h - .09)
    k.muzzle = (0, y, .34)


@cam('eoz5dee', boot='black', sock='red', stance=.3, yaw=24)
def eoz5dee(k):
    w, h, d = 1.36, .78, .36
    grip_body(k, w, h, d, .3, .2)
    f = hump(k, h, 'black', .7, .27, .44, -.05, .34)
    k.text('Cannon', .15, (0, f - .003, h + .1), 'ink', f='slab', depth=.01)
    k.text('EOZ', .085, (.47, -d / 2 - .003, h - .1), 'ink', f='slab')
    k.text('5Dee', .1, (.47, -d / 2 - .003, h - .2), 'satin', f='sans')
    k.dial(.1, .06, (.46, .03, h), 'black', 'satin')
    k.box((.26, .16, .012), (-.45, .06, h + .004), 'lcd', .004, 1)
    k.button(.04, (-.52, -.27, h - .01), 'black_soft', 'satin')
    k.dial(.055, .03, (-.5, -.14, h - .005), 'black_soft')
    k.hotshoe((0, .06, h + .265))
    k.cyl(.37, .05, (0, -d / 2 - .01, .38), 'black_soft', '-Y')
    k.cyl(.03, .02, (.29, -d / 2 - .02, .16), 'satin', '-Y')
    y = k.lens(0, -d / 2 - .03, .38, [
        (.34, .08, 'black', ''), (.36, .15, 'rubber', 'knurl'), (.345, .06, 'black', ''),
        (.394, .028, 'red', ''), (.38, .12, 'black', '')], 'glass_purple', .29)
    k.text('L', .12, (.25, -d / 2 - .29, .38 + .26), 'red', 'top', 'slab')
    k.muzzle = (0, y, .38)


@cam('eozarr5', boot='black', sock='red', stance=.28, yaw=48)
def eozarr5(k):
    w, h, d = 1.22, .72, .3
    grip_body(k, w, h, d, .26, .2)
    f = hump(k, h, 'black', .5, .2, .36, -.04, .26)
    k.text('Cannon', .1, (0, f - .003, h + .07), 'ink', f='slab')
    k.text('Arr5', .1, (.44, -d / 2 - .003, h - .1), 'ink', f='sans')
    k.dial(.075, .05, (-.4, .04, h), 'black', 'satin')
    k.button(.036, (-.47, -.24, h - .01), 'black_soft', 'satin')
    k.box((.13, .11, .012), (-.2, .05, h + .004), 'lcd', .003, 1)
    k.box((.08, .05, .035), (.47, .03, h + .01), 'black_soft', .012, 2)
    # the big white telephoto
    k.lens(0, -d / 2, .36, [(.31, .06, 'satin', ''), (.29, .1, 'white', 'cone:.33')], 'glass_blue', .2, glint=False)
    y = k.lens(0, -d / 2 - .14, .36, [
        (.33, .16, 'white', ''), (.345, .14, 'rubber', 'knurl'), (.335, .1, 'white', 'cone:.37'),
        (.404, .03, 'red', ''), (.39, .2, 'black', '')], 'glass_blue', .31, recess=.09)
    k.box((.12, .16, .07), (0, -d / 2 - .26, .03), 'white', .02, 3)
    k.box((.05, .1, .12), (0, -d / 2 - .26, .07), 'white', .012, 2)
    k.muzzle = (0, y, .36)


# --------------------------------------------------------------- Nikkon

@cam('coolpicks', boot='yellow', stance=.25, yaw=46)
def coolpicks(k):
    w, h, d = 1.08, .7, .32
    grip_body(k, w, h, d, .25, .2)
    f = hump(k, h, 'black', .46, .2, .4, -.05, .28)
    k.text('Nikkon', .1, (0, f - .003, h + .07), 'ink', f='wide', spacing=.95)
    k.text('Coolpicks', .075, (.33, -d / 2 - .003, h - .075), 'ink', f='sans')
    k.dial(.08, .05, (-.36, .05, h), 'black', 'satin')
    k.button(.036, (-.41, -.24, h - .01), 'black_soft', 'satin')
    k.box((.02, .02, .3), (-.2, -d / 2 - .004, .32), 'yellow', .004, 1)
    # absurdly long zoom, fully racked out
    y = k.lens(0, -d / 2 + .01, .36, [
        (.35, .16, 'black', ''), (.33, .12, 'rubber', 'knurl'), (.31, .16, 'black_soft', ''), (.29, .02, 'satin', ''),
        (.28, .2, 'black', ''), (.288, .024, 'yellow', ''), (.27, .16, 'black', '')], 'glass_green', .215)
    k.text('3000mmm', .075, (0, -d / 2 - .07, .36 + .351), 'ink', 'top')
    k.text('ZOOOM', .07, (0, -d / 2 - .36, .36 + .311), 'yellow', 'top')
    k.muzzle = (0, y, .36)


@cam('eff3', boot='black', sock='red', stance=.3, yaw=26)
def eff3(k):
    w, d = 1.26, .34
    # motor drive slung underneath
    k.extrude(grip_outline(w - .04, d, .24, .2), .27, (0, 0, .135), 'black_soft', 'XY', .03, 3)
    k.box((.2, .06, .15), (.3, -d / 2 - .01, .13), 'black', .015, 2)
    k.text('MD-4eva', .06, (.3, -d / 2 - .043, .13), 'ink')
    base = k.xf
    k.xf = base @ Matrix.Translation((0, 0, .27))
    h = .6
    classic_body(k, w, h, d, 'black', 'leather', .16, .06, .04)
    k.extrude(rounded([(-w / 2 + .02, -d / 2 - .1), (-w / 2 + .2, -d / 2 - .1), (-w / 2 + .24, -d / 2 + .02),
                       (-w / 2 + .02, -d / 2 + .02)], [.05, .05, 0, 0]), .42, (0, 0, .24), 'leather', 'XY', .015, 2)
    k.box((.022, .02, .42), (-w / 2 + .265, -d / 2 - .006, .24), 'red', .004, 1)
    f = prism(k, 0, h, 'black', .56, .24, .38, -.03, .3, .62)
    k.text('Nikkon', .115, (0, f - .003, h + .1), 'ink', f='wide', spacing=.92)
    k.text('Eff3', .11, (.45, -d / 2 - .002, h - .08), 'ink', f='sans')
    film_top(k, w, h, d, 'black')
    k.cyl(.33, .04, (0, -d / 2 - .01, .29), 'satin', '-Y')
    y = k.lens(0, -d / 2 - .03, .29, [
        (.29, .05, 'chrome', ''), (.3, .06, 'black', 'knurl'), (.285, .05, 'black', ''),
        (.32, .11, 'rubber', 'knurl'), (.295, .07, 'black', '')], 'glass_green', .21)
    k.text('1:1.4', .05, (0, -d / 2 - .165, .29 + .29), 'yellow', 'top')
    k.lugs(w, h - .08)
    k.xf = base
    k.muzzle = (0, y, .56)


@cam('zee9', boot='black', sock='yellow', stance=.32, yaw=24)
def zee9(k):
    w, h, d = 1.3, 1.0, .36
    grip_body(k, w, h, d, .28, .22, bevel=.05)
    f = hump(k, h, 'black', .56, .27, .44, -.05, .26, .03)
    k.text('Nikkon', .115, (0, f - .003, h + .1), 'ink', f='wide', spacing=.92)
    k.text('Zee', .17, (.47, -d / 2 - .003, h - .14), 'ink', f='sans')
    k.text('9', .17, (.47, -d / 2 - .003, h - .3), 'yellow', f='sans')
    k.box((.13, .02, .022), (-.45, -d / 2 - .235, h - .24), 'yellow', .004, 1)
    k.button(.04, (-.5, -.28, h - .01), 'red', 'satin')
    k.button(.034, (-.6, -.26, .1), 'black_soft')
    k.dial(.1, .055, (.45, .02, h), 'black', 'black_soft')
    k.dial(.07, .05, (.45, .02, h + .05), 'black', 'satin')
    k.box((.26, .14, .012), (-.42, .05, h + .004), 'lcd', .003, 1)
    k.hotshoe((0, .06, h + .265))
    k.cyl(.41, .05, (0, -d / 2 - .01, .52), 'satin', '-Y')
    y = k.lens(0, -d / 2 - .03, .52, [
        (.39, .1, 'black', ''), (.41, .14, 'rubber', 'knurl'), (.4, .05, 'black', ''), (.434, .026, 'yellow', ''),
        (.42, .16, 'black', '')], 'glass_green', .335, recess=.055)
    k.text('Z 50mmm 1:1.2', .065, (0, -d / 2 - .29, .52 + .401), 'ink', 'top')
    k.muzzle = (0, y, .52)


# --------------------------------------------------------------- Sonny

@cam('rxhundo', boot='blue', stance=.22, yaw=22)
def rxhundo(k):
    w, h, d = 1.04, .58, .24
    k.extrude(slab_outline(w, d, .1), h, (0, 0, h / 2), 'black', 'XY', .022, 3)
    k.text('SONNY', .1, (-.3, -d / 2 - .003, h - .085), 'ink', f='slab')
    k.text('RX-Hundo', .06, (.34, -d / 2 - .003, .07), 'satin', f='sans')
    k.box((.13, .014, .08), (.41, -d / 2 - .002, h - .1), 'blue', .006, 2)
    k.text('ZEIZZ', .046, (.41, -d / 2 - .011, h - .1), 'ink', f='sans')
    k.box((.24, .17, .14), (.3, .01, h + .08), 'black', .015, 2)
    window(k, .3, -.075, h + .085, .13, .07)
    k.box((.05, .05, .1), (.05, .02, h + .04), 'satin', .008, 1)
    k.box((.2, .09, .1), (.05, 0, h + .12), 'black', .015, 2)
    k.box((.15, .02, .06), (.05, -.043, h + .12), 'flash', .006, 2)
    k.dial(.075, .04, (-.36, .02, h), 'black', 'satin')
    k.button(.034, (-.22, 0, h), 'satin', 'black')
    y = k.lens(-.02, -d / 2 + .01, .28, [
        (.265, .06, 'black', 'knurl'), (.235, .09, 'black_soft', ''), (.205, .1, 'black', ''),
        (.215, .06, 'satin', '')], 'glass_blue', .165)
    k.muzzle = (-.02, y, .28)


@cam('alfa7', boot='orange', stance=.26, yaw=24)
def alfa7(k):
    w, h, d = 1.18, .68, .28
    grip_body(k, w, h, d, .23, .18, bevel=.026)
    f = prism(k, 0, h, 'black', .42, .2, .34, -.03, .28, .7, .02)
    k.text('SONNY', .1, (0, f - .003, h + .085), 'ink', f='slab')
    k.text('a', .16, (.46, -d / 2 - .003, h - .1), 'orange', f='script')
    k.text('7', .13, (.545, -d / 2 - .003, h - .1), 'ink', f='sans')
    k.dial(.075, .05, (-.3, .05, h), 'black', 'black_soft')
    k.dial(.06, .045, (-.5, .06, h), 'black', 'black_soft')
    k.button(.036, (-.47, -.21, h - .006), 'satin', 'black_soft')
    k.box((.045, .018, .2), (-w / 2 + .3, -d / 2 - .155, .35), 'black_soft', .006, 1, (0, 0, -40))
    k.cyl(.345, .036, (0, -d / 2 - .012, .345), 'orange', '-Y')
    k.cyl(.325, .036, (0, -d / 2 - .024, .345), 'satin', '-Y')
    y = k.lens(0, -d / 2 - .04, .345, [
        (.3, .06, 'black', ''), (.315, .12, 'rubber', 'knurl'), (.31, .06, 'black', ''),
        (.338, .026, 'orange', ''), (.325, .11, 'black', '')], 'glass_purple', .24)
    k.box((.07, .07, .012), (.13, -d / 2 - .25, .345 + .286), 'red', .008, 1, (0, 24, 0))
    k.text('G', .07, (.135, -d / 2 - .25, .345 + .297), 'ink', 'top')
    k.muzzle = (0, y, .345)


@cam('fxtree', boot='black', sock='grey', stance=.26, yaw=26)
def fxtree(k):
    w, h, d = 1.18, .68, .34
    grip_body(k, w, h, d, .24, .16, 'graphite', bevel=.024)
    k.text('SONNY', .1, (.4, -d / 2 - .003, h - .08), 'ink', f='slab')
    k.text('FX-Tree', .075, (.4, -d / 2 - .003, .08), 'ink', f='sans')
    # cooling vents and tally lamp
    for i in range(5):
        k.box((.008, .16, .03), (w / 2 + .002, .02, .2 + i * .06), 'black', .003, 1)
    k.box((.09, .03, .05), (-.23, -d / 2 - .005, h - .06), 'led_red', .01, 2)
    k.button(.04, (-.46, -.22, h - .006), 'red', 'black_soft')
    # XLR top handle with shotgun mic
    for x in (-.24, .26):
        k.box((.07, .1, .22), (x, .04, h + .1), 'black', .015, 2)
    k.box((.82, .12, .1), (.04, .04, h + .24), 'black', .035, 3)
    k.box((.5, .125, .05), (-.02, .04, h + .275), 'rubber', .02, 2)
    k.box((.2, .22, .2), (.5, .04, h + .22), 'graphite', .02, 3)
    for z in (.17, .27):
        k.cyl(.032, .02, (.605, .04, h + z), 'chrome', 'X')
    k.cyl(.05, .5, (.44, -.16, h + .39), 'rubber', '-Y', bevel=.03)
    k.cyl(.055, .05, (.44, -.1, h + .39), 'graphite', '-Y')
    k.box((.03, .05, .1), (.44, -.02, h + .33), 'graphite', .008, 1)
    k.cyl(.33, .036, (0, -d / 2 - .012, .345), 'orange', '-Y')
    y = k.lens(0, -d / 2 - .03, .345, [
        (.31, .07, 'black', ''), (.325, .07, 'black_soft', 'knurl'), (.31, .05, 'black', ''),
        (.325, .07, 'black_soft', 'knurl'), (.33, .1, 'black', '')], 'glass_blue', .25)
    k.muzzle = (0, y, .345)


# --------------------------------------------------------------- Fudgifilm

@cam('instacks', boot='white', sock='pink', stance=.24)
def instacks(k):
    pts = rounded([(-.46, 0), (.46, 0), (.5, .4), (.44, .9), (-.44, .9), (-.5, .4)], [.2, .2, .22, .24, .24, .22], 8)
    k.extrude(pts, .4, (0, .02, 0), 'pink', 'XZ', .11, 6)
    k.box((.66, .24, .04), (0, .04, .885), 'white', .015, 2)
    k.box((.58, .05, .03), (0, .04, .905), 'black', .006, 1)
    k.photo((0, .04, 1.0), .44, .34, (6, 0, 0))
    k.box((.3, .06, .16), (.21, -.19, .74), 'white', .035, 3)
    k.box((.24, .03, .1), (.21, -.215, .74), 'flash', .02, 2)
    window(k, -.2, -.185, .76, .1, .08, 'white')
    k.cyl(.075, .05, (-.36, -.17, .56), 'white', '-Y', .02)
    k.cyl(.05, .03, (-.36, -.2, .56), 'satin', '-Y', .01)
    k.text('instacks', .085, (.0, -.185, .085), 'white', f='script')
    k.cyl(.33, .06, (.03, -.17, .4), 'white', '-Y', .025)
    y = k.lens(.03, -.2, .4, [
        (.29, .07, 'white', ''), (.27, .08, 'satin', 'knurl'), (.25, .06, 'white', '')], 'glass_purple', .175)
    k.muzzle = (.03, y, .4)


@cam('x100vee', boot='black', sock='wood_light', stance=.26)
def x100vee(k):
    w, h, d = 1.2, .64, .3
    classic_body(k, w, h, d, 'satin', 'leather_brown', .17, .07, .07)
    k.box((.13, .05, .36), (-w / 2 + .13, -d / 2 - .012, .28), 'leather_brown', .022, 3)
    window(k, .4, -d / 2, h - .085, .2, .1, 'black')
    k.cyl(.022, .02, (.22, -d / 2 - .005, h - .06), 'glass_blue', '-Y')
    k.text('FUDGIFILM', .062, (-.3, -d / 2 - .002, h - .085), 'black', f='wide', spacing=.95)
    k.dial(.09, .06, (-.22, .02, h), 'satin', 'black')
    k.dial(.075, .05, (-.5, .04, h), 'satin', 'black')
    k.button(.032, (-.38, -.05, h), 'chrome', 'satin')
    k.hotshoe((.05, .02, h))
    k.text('X-100Vee', .055, (.42, .06, h + .001), 'black', 'top')
    y = k.lens(0, -d / 2 + .004, .28, [
        (.285, .05, 'satin', ''), (.265, .06, 'satin', 'knurl'), (.25, .05, 'black', ''), (.235, .07, 'satin', '')],
        'glass_amber', .165)
    k.lugs(w, h - .09)
    k.muzzle = (0, y, .28)


@cam('geefx', boot='black', sock='green', stance=.32, yaw=22)
def geefx(k):
    w, h, d = 1.42, .86, .44
    grip_body(k, w, h, d, .3, .2, 'black_soft', bevel=.04)
    f = prism(k, 0, h, 'black_soft', .66, .27, .5, -.03, .46, .72, .03)
    k.text('FUDGIFILM', .088, (0, f - .003, h + .13), 'ink', f='wide', spacing=.92)
    k.text('GeeFX', .1, (.51, -d / 2 - .003, h - .1), 'ink', f='wide', spacing=.9)
    k.text('100', .1, (.51, -d / 2 - .003, h - .22), 'green', f='wide')
    k.box((.36, .3, .1), (0, .14, h + .3), 'black', .025, 3, (-10, 0, 0))
    k.dial(.1, .08, (.52, .04, h), 'black', 'satin')
    k.box((.3, .2, .012), (-.5, .06, h + .004), 'lcd', .003, 1)
    k.button(.045, (-.55, -.3, h - .008), 'satin', 'black')
    k.cyl(.44, .05, (0, -d / 2 - .012, .43), 'satin', '-Y')
    y = k.lens(0, -d / 2 - .03, .43, [
        (.4, .1, 'black', 'cone:.44'), (.45, .16, 'rubber', 'knurl'), (.44, .05, 'black', ''),
        (.473, .026, 'green', ''), (.46, .13, 'black', '')], 'glass_green', .36, recess=.06)
    k.text('GF 100 MEGA', .07, (0, -d / 2 - .33, .43 + .441), 'ink', 'top')
    k.muzzle = (0, y, .43)


# --------------------------------------------------------------- Leeka

def red_dot(k, x, y, z, r=.075, s='Leeka'):
    k.cyl(r, .022, (x, y - .006, z), 'red', '-Y', .006, 32)
    k.text(s, r * .72, (x, y - .019, z - .002), 'ink', f='script', depth=.004)


@cam('queue2', boot='black', sock='red', stance=.25, yaw=26)
def queue2(k):
    w, h, d = 1.2, .62, .28
    classic_body(k, w, h, d, 'black', 'leather', .15, .06, .135)
    red_dot(k, .3, -d / 2, h - .075, .07)
    k.text('Queue2', .06, (-.33, -d / 2 - .002, h - .075), 'ink', f='sans')
    window(k, .0, -d / 2 + .003, h - .07, .09, .05)
    k.dial(.085, .055, (-.38, .02, h), 'black', 'black_soft')
    k.dial(.05, .04, (-.55, .05, h), 'black', 'black_soft')
    k.button(.03, (-.38, .02, h + .055), 'chrome')
    k.hotshoe((0, .02, h), 'black')
    y = k.lens(0, -d / 2 + .004, .28, [
        (.3, .06, 'black', ''), (.285, .09, 'black', 'knurl'), (.265, .05, 'black_soft', ''),
        (.28, .07, 'black', 'knurl'), (.265, .05, 'black', '')], 'glass_red', .19)
    k.text('MACRO', .05, (0, -d / 2 - .175, .28 + .266), 'yellow', 'top')
    # square bayonet hood
    k.box((.44, .1, .03), (0, y - .02, .28 + .235), 'black', .01, 2)
    k.box((.44, .1, .03), (0, y - .02, .28 - .235), 'black', .01, 2)
    for s in (-1, 1):
        k.box((.03, .1, .5), (s * .235, y - .02, .28), 'black', .01, 2)
    k.lugs(w - .03, h - .08)
    k.muzzle = (0, y - .05, .28)


@cam('emm6', boot='red', sock='black', stance=.27)
def emm6(k):
    w, h, d = 1.3, .68, .29
    classic_body(k, w, h, d, 'chrome', 'leather', .19, .08, .14)
    k.extrude(slab_outline(.86, .235, .04), .05, (.18, 0, h + .02), 'chrome', 'XY', .014)
    window(k, .47, -d / 2, h - .06, .15, .085, 'black')
    window(k, .2, -d / 2, h - .06, .13, .05, 'black', 'flash')
    window(k, .0, -d / 2, h - .06, .055, .055, 'black')
    red_dot(k, .3, -d / 2, h - .155, .055)
    k.text('Emm6', .085, (-.36, -d / 2 - .002, h - .1), 'black', f='sans')
    k.dial(.08, .05, (-.27, .02, h), 'chrome', 'chrome')
    k.cyl(.075, .035, (-.45, .02, h + .014), 'chrome')
    k.button(.03, (-.45, .02, h + .02), 'satin')
    k.box((.2, .045, .02), (-.44, .1, h + .035), 'chrome', .009, 2, (0, 0, 16))
    k.cyl(.075, .05, (.53, .0, h - .005), 'chrome', 'X', rot=(0, 28, 0))
    k.box((.03, .05, .16), (-.33, -d / 2 - .012, .3), 'chrome', .01, 2)
    k.box((.03, .05, .16), (.36, -d / 2 - .012, .3), 'chrome', .01, 2)
    k.cyl(.31, .035, (0, -d / 2 - .01, .3), 'chrome', '-Y')
    y = k.lens(0, -d / 2 - .02, .3, [
        (.27, .05, 'chrome', 'knurl'), (.23, .1, 'chrome', ''), (.25, .06, 'black', 'knurl'),
        (.225, .05, 'chrome', ''), (.24, .06, 'chrome', '')], 'glass_red', .175)
    k.cyl(.035, .08, (.2, -d / 2 - .06, .15), 'chrome', '-Y')
    k.lugs(w - .04, h - .1)
    k.muzzle = (0, y, .3)


# --------------------------------------------------------------- Hassleblad

@cam('x2dee', boot='orange', sock='graphite', stance=.28, yaw=24)
def x2dee(k):
    w, h, d = 1.28, .76, .34
    grip_body(k, w, h, d, .27, .24, 'graphite', 'black_soft', .055)
    f = hump(k, h, 'graphite', .56, .17, .42, -.03, .38, .04)
    k.text('HASSLEBLAD', .07, (0, f - .003, h + .055), 'ink', f='wide', spacing=.95)
    k.cyl(.07, .016, (.47, -d / 2 - .004, h - .16), 'satin', '-Y')
    k.text('H', .1, (.47, -d / 2 - .014, h - .16), 'black', f='slab')
    k.text('X2Dee', .07, (.45, -d / 2 - .003, .09), 'ink', f='sans')
    k.button(.05, (-.5, -.29, h - .008), 'orange', 'graphite')
    k.box((.2, .14, .012), (-.46, .06, h + .004), 'screen', .003, 1)
    k.cyl(.41, .045, (0, -d / 2 - .012, .39), 'satin', '-Y')
    y = k.lens(0, -d / 2 - .03, .39, [
        (.38, .1, 'graphite', ''), (.395, .17, 'black_soft', 'knurl'), (.385, .06, 'graphite', ''),
        (.413, .026, 'orange', ''), (.4, .11, 'graphite', '')], 'glass_amber', .31)
    k.text('100 MEGAPICKLES', .06, (0, -d / 2 - .09, .39 + .381), 'ink', 'top')
    k.muzzle = (0, y, .39)


@cam('seeem500', boot='white', sock='blue', stance=.27)
def seeem500(k):
    w, h = .86, .8
    k.box((w, .62, h), (0, .06, h / 2), 'chrome', .035, 3)
    for s in (-1, 1):
        k.box((.02, .5, h - .16), (s * w / 2, .06, h / 2 - .02), 'leather', .008, 2)
    k.box((w - .1, .02, h - .1), (0, -.25, h / 2 - .02), 'leather', .008, 2)
    # film magazine
    k.box((w - .04, .32, h - .08), (0, .52, h / 2), 'leather', .06, 4)
    k.box((w - .02, .03, h - .02), (0, .375, h / 2), 'chrome', .01, 2)
    k.box((.1, .05, .1), (.3, .42, h - .01), 'satin', .012, 2)
    # waist-level finder
    k.box((.62, .5, .04), (0, .06, h + .01), 'black', .008, 1)
    k.box((.56, .03, .34), (0, .28, h + .18), 'black', .008, 1, (-8, 0, 0))
    for s in (-1, 1):
        k.box((.03, .42, .24), (s * .285, .08, h + .13), 'black', .008, 1, (0, s * 6, 0))
    k.box((.56, .03, .2), (0, -.14, h + .11), 'black', .008, 1, (12, 0, 0))
    k.box((.5, .38, .012), (0, .07, h + .035), 'screen', .003, 1)
    # name plate and crank
    k.box((.6, .03, .075), (0, -.262, h - .045), 'chrome', .008, 2)
    k.text('HASSLEBLAD', .06, (0, -.28, h - .045), 'black', f='wide')
    k.cyl(.12, .05, (-w / 2 - .02, .06, .42), 'chrome', '-X')
    k.box((.03, .07, .24), (-w / 2 - .055, .06, .34), 'chrome', .012, 2)
    k.cyl(.04, .1, (-w / 2 - .11, .06, .24), 'black', '-X')
    k.cyl(.06, .02, (.33, -.265, .1), 'chrome', '-Y')
    y = k.lens(0, -.24, .38, [
        (.33, .06, 'chrome', ''), (.3, .07, 'black', ''), (.33, .06, 'chrome', 'knurl'), (.31, .05, 'blue', ''),
        (.33, .07, 'chrome', 'knurl'), (.31, .09, 'black', '')], 'glass_blue', .225)
    k.text('One small step 80mmm', .042, (0, -.35, .38 + .301), 'ink', 'top')
    # mission patch
    k.cyl(.09, .012, (w / 2 + .012, .06, .5), 'blue', 'X')
    k.cyl(.045, .016, (w / 2 + .016, .04, .52), 'offwhite', 'X')
    k.muzzle = (0, y, .38)


# --------------------------------------------------------------- Polaroyd

@cam('onestepp', boot='white', sock='red', stance=.26)
def onestepp(k):
    prof = rounded([(-.46, 0), (.36, 0), (.36, .66), (.26, .78), (-.12, .78), (-.2, .72), (-.24, .33), (-.46, .27)],
                   [.05, .05, .06, .06, .06, .04, .03, .04], 4)
    k.extrude(prof, 1.02, (0, 0, 0), 'white', 'YZ', .035, 3)
    k.box((1.03, .84, .05), (0, -.05, .025), 'black', .02, 2)
    # print slot
    k.box((.84, .03, .07), (0, -.458, .155), 'black', .01, 2)
    k.photo((0, -.58, .13), .52, .5, (62, 0, 0))
    # lens panel
    k.box((.92, .05, .36), (0, -.215, .56), 'black', .025, 3, (-6, 0, 0))
    window(k, -.33, -.235, .6, .12, .12)
    k.cyl(.04, .03, (-.33, -.225, .455), 'satin', '-Y')
    k.cyl(.06, .05, (.36, -.235, .5), 'red', '-Y', .015)
    k.box((.34, .16, .16), (.2, -.03, .85), 'black', .025, 3)
    k.box((.29, .03, .11), (.2, -.105, .85), 'flash', .012, 2)
    # rainbow running down the nose
    for i, c in enumerate(('blue', 'green', 'yellow', 'orange', 'red')):
        x = -.09 + i * .045
        k.box((.045, .012, .09), (x, -.349, .3), c, .001, 1, (-74, 0, 0))
        k.box((.045, .21, .012), (x, -.35, .303), c, .001, 1, (15, 0, 0))
        k.box((.045, .012, .09), (x, -.4625, .225), c, .001, 1)
    k.text('Polaroyd', .1, (-.28, -.465, .235), 'black', f='sans')
    k.text('OneStepp', .06, (.33, -.465, .235), 'black', f='sans')
    y = k.lens(0, -.225, .56, [(.17, .05, 'black_soft', 'knurl'), (.155, .06, 'black', '')], 'glass_amber', .115)
    k.muzzle = (0, y, .56)


@cam('sxseventea', boot='wood', sock='satin', stance=.26)
def sxseventea(k):
    w = .96
    k.box((w, 1.0, .17), (0, 0, .085), 'satin', .03, 3)
    k.box((w - .1, .5, .012), (0, .22, .176), 'leather_tan', .003, 1)
    k.box((w * .86, .02, .05), (0, -.5, .08), 'black', .006, 1)
    # bellows
    k.extrude([(-.3, .17), (.36, .17), (.12, .66), (-.24, .56)], .84, (0, 0, 0), 'black_soft', 'YZ', .006, 1)
    for i in range(3):
        k.extrude([(-.24 + i * .09, .17), (-.19 + i * .09, .17), (-.13 + i * .07, .6), (-.18 + i * .07, .58)],
                  .87, (0, 0, 0), 'rubber', 'YZ', .008, 1)
    # sloping leather lid and finder hump
    k.box((w - .04, .56, .045), (0, .27, .43), 'satin', .015, 2, (-52, 0, 0))
    k.box((w - .16, .46, .02), (0, .295, .448), 'leather_tan', .006, 2, (-52, 0, 0))
    k.box((w - .02, .4, .06), (0, -.07, .655), 'satin', .02, 3, (14, 0, 0))
    k.box((w - .14, .28, .02), (0, -.07, .69), 'leather_tan', .005, 2, (14, 0, 0))
    k.box((.3, .2, .16), (0, .08, .76), 'satin', .03, 3)
    k.box((.2, .02, .09), (0, .185, .77), 'black', .006, 1)
    window(k, 0, -.02, .765, .18, .07)
    # front standard
    k.box((w - .02, .07, .44), (0, -.32, .36), 'satin', .025, 3, (-7, 0, 0))
    k.box((w - .12, .02, .32), (0, -.358, .36), 'black', .012, 2, (-7, 0, 0))
    y = k.lens(0, -.36, .38, [(.165, .05, 'chrome', 'knurl'), (.15, .07, 'black', '')], 'glass_amber', .115)
    k.cyl(.055, .04, (-.32, -.365, .4), 'red', '-Y', .014)
    k.cyl(.07, .035, (.31, -.365, .4), 'black_soft', '-Y')
    k.box((.1, .02, .02), (.31, -.39, .4), 'ink', .004, 1)
    k.text('Polaroyd SX-Seventea', .058, (0, -.383, .235), 'ink', f='sans')
    k.photo((0, -.62, .07), .56, .5, (80, 0, 0))
    k.muzzle = (0, y, .38)


# --------------------------------------------------------------- GoBro

@cam('zero12', boot='blue', stance=.2)
def zero12(k):
    w, h, d = .94, .66, .36
    k.box((w, d, h), (0, 0, h / 2 + .04), 'black_soft', .06, 4)
    for i in range(4):
        k.box((w + .008, .012, .3), (0, .05 + i * .035, h / 2 + .02), 'graphite', .004, 1)
    k.box((.38, .02, .38), (-.21, -d / 2 - .002, .32), 'black', .02, 2)
    k.box((.31, .016, .3), (-.21, -d / 2 - .012, .32), 'screen', .012, 2)
    k.text('12', .17, (-.21, -d / 2 - .021, .34), 'ink', f='sans')
    k.text('GoBro', .1, (-.22, -d / 2 - .003, .6), 'ink', f='sans')
    for i, c in enumerate(('blue', 'blue', 'ink', 'grey')):
        k.box((.045, .01, .045), (-.34 + i * .055, -d / 2 - .003, .075), c, .003, 1)
    k.cyl(.02, .02, (.02, -d / 2 - .005, .62), 'led_red', '-Y')
    k.button(.06, (-.25, 0, h + .03), 'red', 'black')
    # lens block
    k.box((.42, .1, .42), (.22, -d / 2 - .03, .46), 'black', .05, 4)
    y = k.lens(.22, -d / 2 - .07, .46, [(.185, .03, 'graphite', ''), (.175, .04, 'black', '')], 'glass_blue', .145,
               recess=.02)
    # folding mount fingers
    for x in (-.07, 0, .07):
        k.box((.035, .14, .1), (x, 0, .01), 'black', .012, 2)
    k.muzzle = (.22, y, .46)


@cam('maxx', boot='blue', sock='grey', stance=.22)
def maxx(k):
    w, h, d = .92, .94, .34
    k.box((w, d, h), (0, 0, h / 2 + .02), 'black_soft', .08, 5)
    for i in range(3):
        for s in (-1, 1):
            k.box((.012, .2, .03), (s * w / 2, 0, .24 + i * .07), 'graphite', .004, 1)
    k.box((.72, .02, .3), (0, -d / 2 - .002, .24), 'black', .02, 2)
    k.box((.64, .016, .23), (0, -d / 2 - .012, .24), 'screen_sun', .012, 2)
    k.text('360', .17, (-.1, -d / 2 - .021, .25), 'black', f='sans')
    k.text('o', .08, (.035, -d / 2 - .021, .295), 'black', f='sans')
    k.text('GoBro', .1, (-.24, -d / 2 - .003, .5), 'ink', f='sans')
    k.text('MAXX', .085, (-.25, -d / 2 - .003, .86), 'led_blue', f='wide')
    k.button(.06, (-.2, 0, h + .01), 'red', 'black')
    k.cyl(.27, .05, (.14, -d / 2 - .01, .66), 'black', '-Y', .02)
    y = k.lens(.14, -d / 2 - .02, .66, [(.235, .05, 'graphite', 'knurl'), (.22, .045, 'black', '')], 'glass_green', .19,
               recess=.012)
    k.lens(.14, d / 2 + .0, .66, [(.235, .05, 'graphite', 'knurl'), (.22, .045, 'black', '')], 'glass_purple', .19,
           recess=.012, facing='+Y')
    # helmet-style chest harness
    k.box((w + .03, d + .03, .06), (0, 0, .09), 'blue', .02, 2)
    k.box((.16, .05, .09), (0, -d / 2 - .02, .09), 'black', .015, 2)
    k.muzzle = (.14, y, .66)


# --------------------------------------------------------------- REDD

@cam('komoodo', boot='red', sock='white', stance=.24, yaw=-34)
def komoodo(k):
    s = .8
    k.box((s, .74, s), (0, .06, s / 2), 'white', .035, 3)
    for sx in (-1, 1):
        for i in range(4):
            k.box((.03, .52, .045), (sx * s / 2, .08, .2 + i * .12), 'offwhite', .012, 2)
    k.box((s - .1, .02, s - .1), (0, -.31, s / 2), 'black', .03, 3)
    k.text('KOMOODO', .075, (0, -.322, .095), 'ink', f='wide')
    k.text('REDD', .1, (s / 2 + .02, .06, .69), 'red', 'right', 'wide')
    k.text('REDD', .1, (-s / 2 - .02, .06, .69), 'red', 'left', 'wide')
    k.box((.34, .3, .02), (-.12, .1, s + .004), 'black', .008, 1)
    k.box((.29, .24, .016), (-.12, .1, s + .014), 'screen', .006, 1)
    k.button(.05, (.24, -.08, s), 'red', 'black')
    k.button(.03, (.24, .08, s), 'black_soft')
    k.button(.03, (.24, .19, s), 'black_soft')
    # wifi stub, battery pack
    k.cyl(.03, .2, (.33, .36, s + .09), 'black', bevel=.014)
    k.box((.5, .2, .56), (0, .52, .38), 'black_soft', .03, 3)
    k.cyl(.34, .04, (0, -.325, .43), 'red', '-Y')
    y = k.lens(0, -.34, .43, [
        (.3, .06, 'black', ''), (.33, .08, 'black_soft', 'knurl'), (.31, .05, 'black', ''),
        (.33, .08, 'black_soft', 'knurl'), (.31, .03, 'red', ''), (.33, .08, 'black', '')], 'glass_red', .25)
    k.text('T1.5 to go', .05, (0, -.505, .43 + .311), 'ink', 'top')
    k.muzzle = (0, y, .43)


@cam('vrapture', boot='black', sock='red', stance=.3)
def vrapture(k):
    k.box((.86, .8, .86), (0, .1, .46), 'black', .04, 3)
    for sx in (-1, 1):
        for i in range(5):
            k.box((.03, .56, .04), (sx * .435, .12, .2 + i * .11), 'graphite', .01, 2)
        k.box((.03, .62, .04), (sx * .435, .1, .79), 'red', .008, 1)
    k.box((.76, .02, .76), (0, -.3, .47), 'graphite', .03, 3)
    k.text('REDD', .13, (0, -.313, .8), 'red', f='wide')
    # rods and matte box
    for sx in (-1, 1):
        k.cyl(.026, .95, (sx * .2, -.42, .07), 'satin', '-Y')
    k.cyl(.35, .04, (0, -.32, .42), 'red', '-Y')
    k.lens(0, -.33, .42, [
        (.31, .07, 'black', ''), (.335, .08, 'black_soft', 'knurl'), (.31, .06, 'black', ''),
        (.335, .08, 'black_soft', 'knurl'), (.32, .1, 'black', '')], 'glass_red', .255)
    y0 = -.76
    fw, fh, t = .98, .78, .045
    for z in (.42 + fh / 2, .42 - fh / 2):
        k.box((fw, .2, t), (0, y0, z), 'black_soft', .012, 2)
    for sx in (-1, 1):
        k.box((t, .2, fh), (sx * fw / 2, y0, .42), 'black_soft', .012, 2)
    k.box((fw + .06, .02, .32), (0, y0 - .24, .42 + fh / 2 + .13), 'black', .006, 1, (50, 0, 0))
    k.box((.8, .03, .14), (0, y0 - .1, .42 - fh / 2 + .01), 'black', .012, 2)
    k.text('V-RAPTURE', .088, (0, y0 - .118, .42 - fh / 2 + .01), 'red', f='wide', depth=.008)
    # top handle, monitor, antennae
    for yy in (-.14, .34):
        k.box((.1, .07, .16), (.1, yy, .96), 'graphite', .015, 2)
    k.box((.12, .72, .085), (.1, .08, 1.06), 'black', .035, 3)
    k.box((.44, .06, .3), (-.24, -.18, 1.1), 'black', .025, 3, (-8, 0, -12))
    k.box((.38, .016, .23), (-.235, -.148, 1.1), 'screen', .008, 1, (-8, 0, -12))
    k.box((.09, .016, .05), (-.25, -.218, 1.1), 'led_red', .008, 1, (-8, 0, -12))
    for sx in (.3, .37):
        k.cyl(.018, .32, (sx, .44, 1.02), 'black', bevel=.012)
    k.box((.6, .24, .66), (0, .6, .46), 'black_soft', .03, 3)
    k.box((.3, .012, .06), (0, .724, .66), 'led_blue', .008, 1)
    k.muzzle = (0, -.88, .42)


# --------------------------------------------------------------- Pentacks

@cam('kay1000', boot='green', stance=.28)
def kay1000(k):
    w, h, d = 1.3, .68, .34
    classic_body(k, w, h, d, 'chrome', 'leather_green', .2, .09, .05)
    f = prism(k, 0, h, 'chrome', .54, .25, .36, -.02, .2, .45, .014)
    k.text('PENTACKS', .072, (0, f - .003, h + .055), 'black', f='wide', spacing=.92)
    k.text('ASAHEE', .035, (0, f - .003, h + .13), 'black', f='wide')
    k.text('Kay1000', .09, (.43, -d / 2 - .002, h - .1), 'black', f='slab')
    film_top(k, w, h, d, 'chrome')
    k.cyl(.33, .04, (0, -d / 2 - .01, .32), 'chrome', '-Y')
    y = k.lens(0, -d / 2 - .03, .32, [
        (.29, .05, 'chrome', ''), (.3, .06, 'black', 'knurl'), (.28, .04, 'satin', ''),
        (.305, .09, 'black', 'knurl'), (.28, .05, 'black', '')], 'glass_purple', .19)
    k.text('1:2ish 50mmm', .045, (0, -d / 2 - .16, .32 + .281), 'black', 'top')
    # a student's stickers
    k.cyl(.075, .008, (.5, -d / 2 - .002, .22), 'yellow', '-Y', .002)
    k.text(':)', .1, (.503, -d / 2 - .009, .222), 'black', f='sans', rot=-90)
    k.box((.13, .008, .09), (-.5, -d / 2 - .002, .2), 'orange', .004, 1, (0, 14, 0))
    k.text('A+', .075, (-.5, -d / 2 - .009, .2), 'ink', f='slab', rot=-14)
    k.lugs(w, h - .1)
    k.muzzle = (0, y, .32)


@cam('six7', boot='wood', sock='black', stance=.33)
def six7(k):
    w, h, d = 1.44, .84, .44
    classic_body(k, w, h, d, 'black', 'leather', .16, .08, .05)
    f = prism(k, 0, h, 'black', .74, .33, .5, -.02, .36, .6, .025)
    k.text('PENTACKS', .098, (0, f - .003, h + .08), 'ink', f='wide', spacing=.92)
    k.text('Six7', .13, (0, f - .003, h + .215), 'ink', f='slab')
    k.dial(.11, .08, (.52, .02, h), 'black', 'satin')
    k.dial(.1, .05, (-.5, .02, h), 'black', 'black_soft')
    k.button(.04, (-.36, -.12, h), 'chrome', 'black')
    # the wooden handle
    k.box((.09, .2, .07), (w / 2 + .04, 0, h - .12), 'black', .015, 2)
    k.box((.09, .2, .07), (w / 2 + .04, 0, .1), 'black', .015, 2)
    grip = rounded([(-.1, 0), (.1, 0), (.12, .2), (.09, .36), (.12, .52), (.1, .76), (-.1, .76), (-.08, .52),
                    (-.1, .36), (-.08, .2)], .05, 4)
    k.extrude(grip, .15, (w / 2 + .14, -.03, .05), 'wood', 'YZ', .05, 4)
    k.box((.05, .1, .03), (w / 2 + .14, 0, h - .0), 'chrome', .01, 2)
    k.cyl(.42, .05, (0, -d / 2 - .012, .4), 'satin', '-Y')
    y = k.lens(0, -d / 2 - .03, .4, [
        (.38, .07, 'black', ''), (.41, .1, 'rubber', 'knurl'), (.38, .05, 'black', ''), (.42, .1, 'rubber', 'knurl'),
        (.4, .1, 'black', '')], 'glass_amber', .32, recess=.06)
    k.text('105mmm 1:2.4', .055, (0, -d / 2 - .225, .4 + .381), 'yellow', 'top')
    k.muzzle = (0, y, .4)


# --------------------------------------------------------------- Olympuss

@cam('tuff', boot='black', sock='red', stance=.24)
def tuff(k):
    w, h, d = 1.14, .7, .3
    k.extrude(rounded([(-w / 2, 0), (w / 2, 0), (w / 2, h - .06), (w / 2 - .1, h), (-w / 2 + .1, h), (-w / 2, h - .06)],
                      [.12, .12, .1, .1, .1, .1], 6), d, (0, 0, 0), 'red', 'XZ', .05, 4)
    k.extrude(rounded([(-.36, .04), (.5, .04), (.5, h - .05), (-.24, h - .05)], .08, 5), .03, (0, -d / 2 - .004, 0),
              'black', 'XZ', .01, 2)
    k.box((.13, .06, .46), (-.47, -d / 2 - .012, .34), 'rubber', .025, 3)
    for z in (.2, .28, .36, .44):
        k.box((.09, .02, .025), (-.47, -d / 2 - .045, z), 'red', .006, 1)
    for x, z in ((-.29, .1), (.45, .1), (.45, h - .11), (-.2, h - .11)):
        k.cyl(.026, .018, (x, -d / 2 - .02, z), 'chrome', '-Y', .005, 6)
    k.text('OLYMPUSS', .06, (.13, -d / 2 - .02, h - .1), 'ink', f='wide')
    k.text('Tuff', .1, (.38, -d / 2 - .02, .13), 'yellow', f='script')
    k.box((.13, .02, .07), (.36, -d / 2 - .018, h - .21), 'flash', .01, 2)
    k.dial(.085, .04, (.36, .02, h), 'black', 'satin')
    k.button(.045, (-.32, 0, h - .004), 'chrome', 'black')
    k.box((.2, .14, .02), (.0, .02, h + .004), 'rubber', .008, 1)
    k.cyl(.23, .02, (.08, -d / 2 - .02, .3), 'red', '-Y')
    y = k.lens(.08, -d / 2 - .02, .3, [(.215, .05, 'graphite', 'knurl'), (.2, .05, 'black', '')], 'glass_blue', .15,
               recess=.02)
    # splash guard bumpers
    for sx in (-1, 1):
        k.box((.05, d + .03, .3), (sx * w / 2, 0, .33), 'rubber', .02, 3)
    k.torus(.05, .014, (w / 2 + .04, .04, h - .1), 'yellow', 'X', 18, 8)
    k.muzzle = (.08, y, .3)


@cam('ohem1', boot='blue', sock='white', stance=.25, yaw=26)
def ohem1(k):
    w, h, d = 1.12, .6, .3
    classic_body(k, w, h, d, 'black', 'leather', .16, .07, .05)
    f = prism(k, 0, h, 'black', .48, .2, .32, -.02, .22, .5, .014)
    k.text('OLYMPUSS', .052, (0, f - .003, h + .1), 'ink', f='wide', spacing=.9)
    k.text('OhEm-1', .08, (.38, -d / 2 - .002, h - .08), 'ink', f='sans')
    k.dial(.08, .06, (-.22, .02, h), 'black', 'satin')
    k.button(.032, (-.34, -.04, h), 'chrome', 'black')
    k.cyl(.07, .03, (-.44, .04, h + .015), 'satin')
    k.box((.18, .045, .02), (-.39, .1, h + .035), 'satin', .009, 2, (0, 0, 18))
    k.dial(.07, .055, (.44, .02, h), 'satin', 'satin')
    k.cyl(.36, .06, (0, -d / 2 - .01, .3), 'satin', '-Y')
    k.knurl(.345, .05, (0, -d / 2 - .05, .3), 'satin', '-Y', 40, .012)
    y = k.lens(0, -d / 2 - .07, .3, [
        (.3, .06, 'black', ''), (.31, .1, 'rubber', 'knurl'), (.314, .03, 'blue', ''), (.3, .07, 'black', '')],
        'glass_blue', .225)
    k.text('ZOOKO 50mmm', .048, (0, -d / 2 - .1, .3 + .301), 'ink', 'top')
    # little lightning bolt
    bolt = [(-.02, .1), (.05, .1), (.02, .03), (.06, .03), (-.03, -.1), (-.005, -.01), (-.045, -.01)]
    k.extrude(bolt, .012, (-.43, -d / 2 - .006, .28), 'yellow', 'XZ', .002, 1)
    k.lugs(w, h - .08)
    k.muzzle = (0, y, .3)


# --------------------------------------------------------------- helpers for the newer models

def rod(k, a, b, r, m, r2=None, n=20):
    """Round bar between two points."""
    a, b = Vector(a), Vector(b)
    keep = k.xf
    k.xf = keep @ Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    k.cyl(r, (b - a).length, (0, 0, 0), m, bevel=.01, n=n, r2=r2)
    k.xf = keep


def strut(k, a, b, w, t, m, bevel=.02):
    """Flat bar between two points, w wide and t thick."""
    a, b = Vector(a), Vector(b)
    keep = k.xf
    k.xf = keep @ Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    k.box((w, t, (b - a).length), (0, 0, 0), m, bevel, 2)
    k.xf = keep


def arch(w, h, t, n=14):
    """Outline of a carrying handle: half an ellipse, t thick."""
    a = [math.pi * i / n for i in range(n + 1)]
    return ([(-w / 2 * math.cos(q), h * math.sin(q)) for q in a]
            + [((w / 2 - t) * math.cos(q), (h - t) * math.sin(q)) for q in a])


def bellows(k, y0, y1, a, b, m, dark='rubber', folds=7):
    """Pleats from y0 to y1. a and b are (width, height, centre z) at either end."""
    n = folds * 2
    for i in range(n + 1):
        t = i / n
        w, h, z = (a[j] + (b[j] - a[j]) * t for j in range(3))
        out = i % 2 == 0
        g = 0 if out else .07
        k.box((w - g, abs(y1 - y0) / n * (.62 if out else 1.3), h - g), (0, y0 + (y1 - y0) * t, z),
              m if out else dark, .014, 1)


def round_text(k, s, size, r, z, m, f='sans', turn=0, spacing=1.0):
    """Lettering that follows the front of an upright drum of radius r."""
    me = k.text(s, size, (0, -r - .003, z), m, f=f, spacing=spacing).data
    for v in me.vertices:
        a = v.co.x / r + math.radians(turn)
        d = -v.co.y
        v.co.x, v.co.y = d * math.sin(a), -d * math.cos(a)


def rotor(k, i, x, y, z, r, m='black', tip='orange', hub='graphite'):
    """Motor on the body, and a propeller of its own (node Prop1 to Prop4) turning on top of it."""
    k.cyl(.075, .11, (x, y, z - .055), hub, n=20, seg=1)
    k.cyl(.05, .03, (x, y, z + .01), 'chrome', bevel=.006, n=16, seg=1)
    p = Kit()
    p.cyl(.04, .035, (0, 0, .012), m, n=16, seg=1)
    p.cyl(.018, .02, (0, 0, .036), 'chrome', bevel=.005, n=10, seg=1)
    blade = rounded([(.02, -.018), (r * .34, -.058), (r * .8, -.046), (r * .8, .02), (r * .34, .03), (.02, .018)], .012, 2)
    end = rounded([(r * .8, -.046), (r, -.03), (r, .014), (r * .8, .02)], [0, .012, .012, 0], 3)
    for s in (0, 180):
        p.extrude(blade, .014, (0, 0, .018), m, 'XY', .004, 1, (9, 0, s))
        p.extrude(end, .014, (0, 0, .018), tip, 'XY', .004, 1, (9, 0, s))
    k.extra[f'Prop{i}'] = (p, (x, y, z + .03))


# --------------------------------------------------------------- Kodakk

@cam('brownee', boot='wood', sock='black', stance=.25)
def brownee(k):
    w, h, f = .88, .94, -.42
    k.box((w, .92, h), (0, .05, h / 2), 'leather', .035, 3)
    for y in (-.3, .46):
        k.box((w + .012, .035, h + .012), (0, y, h / 2), 'satin', .012, 2)
    k.box((w - .02, .06, h - .02), (0, f, h / 2), 'satin', .02, 2)
    k.box((w - .1, .03, h - .1), (0, f - .026, h / 2), 'black', .012, 2)
    # deco stripes either side of the lens
    for s in (-1, 1):
        for i in range(3):
            k.box((.014, .012, .52), (s * (.335 - i * .032), f - .042, .4), 'gold', .003, 1)
        window(k, s * .265, f - .038, .795, .13, .1, 'satin')
    k.text('KODAKK', .062, (0, f - .044, .835), 'gold', f='wide', spacing=.9)
    k.text('SIX-20ish', .038, (0, f - .044, .757), 'ink', f='wide')
    k.text('Brownee', .125, (0, f - .044, .108), 'gold', f='script')
    k.cyl(.27, .03, (0, f - .045, .42), 'satin', '-Y')
    y = k.lens(0, f - .055, .42, [(.245, .05, 'black', 'knurl'), (.23, .055, 'black_soft', ''), (.215, .035, 'satin', '')],
               'glass_amber', .172, recess=.03)
    # strap handle, winding key, shutter lever
    k.extrude(arch(.6, .17, .045), .16, (0, .05, h - .015), 'leather_brown', 'YZ', .012, 2)
    for yy in (-.23, .33):
        k.box((.2, .07, .03), (0, yy, h + .008), 'satin', .01, 2)
        k.cyl(.022, .03, (0, yy, h + .024), 'gold', n=16)
    k.cyl(.045, .06, (-w / 2 - .02, .3, .2), 'satin', '-X')
    k.box((.03, .17, .07), (-w / 2 - .06, .3, .2), 'satin', .012, 2, (28, 0, 0))
    k.box((.02, .16, .05), (-w / 2 - .006, -.16, .5), 'satin', .008, 2)
    k.cyl(.035, .06, (-w / 2 - .03, -.2, .5), 'chrome', '-X')
    k.cyl(.05, .02, (-w / 2 - .006, .1, .66), 'led_red', '-X', n=20)
    k.muzzle = (0, y, .42)


@cam('funsavior', boot='yellow', sock='red', stance=.27)
def funsavior(k):
    w, h, d = 1.2, .72, .36
    f = -d / 2
    k.box((w, d, h), (0, 0, h / 2), 'black', .05, 4)
    # the cardboard sleeve
    k.box((w + .022, d + .022, h - .2), (0, 0, .31), 'yellow', .03, 3)
    k.box((w + .03, d + .03, .15), (0, 0, .135), 'red', .024, 2)
    k.text('FunSavior', .105, (-.315, f - .019, .135), 'ink', f='slab')
    k.text('24+3', .1, (.46, f - .019, .135), 'yellow', f='slab')
    k.text('KODAKK', .078, (-.38, f - .014, .495), 'red', f='wide', spacing=.9)
    k.text('LAST SHOT!', .042, (-.4, f - .014, .4), 'black', f='wide', spacing=.95)
    # a cartoon starburst behind the flash
    star = []
    for i in range(24):
        a = 2 * math.pi * i / 24
        q = .2 if i % 2 else .145
        star.append((q * 1.12 * math.cos(a), q * math.sin(a)))
    k.extrude(star, .012, (.42, f - .014, .52), 'red', 'XZ', .003, 1)
    k.box((.27, .06, .17), (.42, f - .02, .54), 'black', .02, 2)
    k.box((.21, .03, .115), (.42, f - .045, .54), 'flash', .012, 2)
    k.cyl(.034, .03, (.42, f - .02, .34), 'orange', '-Y', n=20)
    window(k, 0, f - .008, .635, .15, .07)
    # winding wheel poking out of the back corner
    k.knurl(.15, .05, (-.44, .1, h - .02), 'black_soft', teeth=30)
    k.button(.05, (-.3, -.06, h), 'grey', 'black')
    k.box((.08, .06, .012), (.12, .02, h + .003), 'ink', .003, 1)
    k.text('27', .05, (.12, .02, h + .01), 'red', 'top')
    k.cyl(.225, .035, (0, f - .02, .35), 'black', '-Y')
    y = k.lens(0, f - .03, .35, [(.205, .045, 'black_soft', ''), (.19, .05, 'black', '')], 'glass_green', .152, recess=.03)
    k.muzzle = (0, y, .35)


@cam('superate', boot='yellow', sock='black', stance=.21, yaw=-42)
def superate(k):
    # The handle's battery cap is the hips; the camera sits up on it.
    k.box((.56, .44, .1), (0, .02, .05), 'black', .03, 3)
    grip = rounded([(-.15, .06), (.17, .06), (.21, .46), (-.13, .46)], .05, 4)
    k.extrude(grip, .24, (0, 0, 0), 'rubber', 'YZ', .05, 4)
    for i in range(4):
        k.box((.25, .022, .02), (0, -.135 + i * .006, .14 + i * .07), 'black_soft', .006, 1)
    k.box((.09, .06, .09), (0, -.15, .39), 'red', .02, 2)
    b = .42
    side = rounded([(-.4, b), (.5, b), (.5, b + .6), (.3, b + .66), (-.28, b + .66), (-.4, b + .56)], [.05, .08, .08, .1, .1, .06], 4)
    k.extrude(side, .42, (0, 0, 0), 'satin', 'YZ', .03, 3)
    k.extrude([(p[0] * .93 + .004, (p[1] - b - .33) * .86 + b + .33) for p in side], .435, (0, 0, 0), 'leather', 'YZ', .006, 1)
    # cartridge door with its window
    for s, ax, face in ((-1, '-X', 'left'), (1, 'X', 'right')):
        x = s * .22
        k.cyl(.245, .035, (x, .13, b + .33), 'satin', ax, .012, 40, seg=1)
        k.cyl(.205, .03, (x + s * .012, .13, b + .33), 'yellow', ax, .008, 40, seg=1)
        k.cyl(.05, .03, (x + s * .025, .13, b + .33), 'red', ax, .008, 20, seg=1)
        k.text('KODAKK', .072, (x + s * .029, .13, b + .435), 'red', face, 'wide', spacing=.88)
        k.text('Super-Ate', .066, (x + s * .029, .13, b + .215), 'black', face, 'slab')
    # reflex finder and folding handle
    k.box((.17, .62, .15), (0, .1, b + .735), 'black', .03, 3)
    window(k, 0, -.215, b + .74, .11, .085, 'satin')
    k.cyl(.085, .1, (0, .45, b + .735), 'rubber', '+Y', .02)
    k.button(.035, (.13, -.18, b + .65), 'red', 'satin')
    k.box((.3, .04, .08), (0, -.405, b + .58), 'black', .012, 2)
    k.text('SUPER 8ish', .036, (0, -.428, b + .58), 'ink', f='wide', spacing=.92)
    z = b + .27
    y = k.lens(0, -.39, z, [
        (.225, .05, 'satin', ''), (.235, .11, 'rubber', 'knurl'), (.215, .1, 'black', ''), (.232, .026, 'yellow', ''),
        (.225, .1, 'black_soft', 'knurl'), (.25, .1, 'black', '')], 'glass_amber', .195, recess=.05)
    k.text('ZOOOM', .05, (0, -.6, z + .216), 'ink', 'top')
    rod(k, (.2, -.6, z + .06), (.33, -.6, z + .1), .018, 'chrome', n=12)
    k.muzzle = (0, y, z)


# --------------------------------------------------------------- Loggitek

def clip(k, m='black_soft', w=.62):
    """Monitor clip, folded flat so the webcam can stand on it."""
    k.box((w, .46, .085), (0, .02, .0425), m, .03, 3)
    k.box((w - .1, .3, .02), (0, .0, .09), 'rubber', .008, 1)
    k.box((w * .56, .05, .34), (0, .27, .19), m, .02, 2, (16, 0, 0))
    k.cyl(.045, w * .6, (0, .22, .115), 'graphite', 'X', n=24)
    k.box((.2, .2, .16), (0, .04, .15), m, .03, 3)


@cam('see920', boot='blue', sock='grey', stance=.24)
def see920(k):
    clip(k)
    w, h, d, b = 1.56, .52, .34, .2
    pill = rounded([(-w / 2, b), (w / 2, b), (w / 2, b + h), (-w / 2, b + h)], h * .46, 8)
    k.extrude(pill, d, (0, 0, 0), 'black', 'XZ', .06, 4)
    face = rounded([(-w / 2 + .05, b + .05), (w / 2 - .05, b + .05), (w / 2 - .05, b + h - .05), (-w / 2 + .05, b + h - .05)],
                   (h - .1) * .46, 8)
    f = -d / 2
    k.extrude(face, .02, (0, f - .004, 0), 'gloss', 'XZ', .006, 2)
    k.extrude(face, .012, (0, f + .012, 0), 'satin', 'XZ', .003, 1)
    z = b + h / 2
    for s in (-1, 1):
        k.box((.03, .02, .24), (s * .315, f - .012, z), 'led_blue', .008, 2)
        for i in range(4):
            k.box((.012, .014, .13), (s * (.655 + i * .026), f - .014, z), 'graphite', .003, 1)
    k.text('Loggitek', .088, (-.485, f - .016, z + .005), 'ink', f='sans')
    k.text('1080ish', .078, (.5, f - .016, z), 'ink', f='sans')
    k.cyl(.27, .04, (0, f - .015, z), 'satin', '-Y')
    y = k.lens(0, f - .03, z, [(.25, .05, 'black', ''), (.235, .05, 'black_soft', 'knurl'), (.222, .05, 'black', '')],
               'glass_blue', .175, recess=.035)
    k.text('See-920', .06, (0, -.02, b + h + .001), 'ink', 'top')
    k.muzzle = (0, y, z)


@cam('bryo', boot='black', sock='blue', stance=.25, yaw=26)
def bryo(k):
    clip(k, 'graphite', .66)
    w, h, d, b = 1.62, .4, .26, .22
    f = -d / 2
    bar = rounded([(-w / 2, b), (w / 2, b), (w / 2, b + h), (-w / 2, b + h)], .11, 6)
    k.extrude(bar, d, (0, 0, 0), 'graphite', 'XZ', .035, 3)
    glass = rounded([(-w / 2 + .035, b + .035), (w / 2 - .035, b + .035), (w / 2 - .035, b + h - .035), (-w / 2 + .035, b + h - .035)], .085, 6)
    k.extrude(glass, .024, (0, f - .004, 0), 'gloss', 'XZ', .008, 2)
    z = b + h / 2
    k.text('Loggitek', .092, (-.53, f - .018, z + .035), 'ink', f='sans')
    k.text('BRYO', .062, (-.53, f - .018, z - .085), 'led_blue', f='wide', spacing=1.1)
    k.text('4Kay', .105, (.515, f - .018, z - .03), 'ink', f='wide', spacing=.92)
    k.box((.05, .012, .03), (.655, f - .016, z + .1), 'led_red', .006, 2)
    k.cyl(.285, .05, (0, f - .02, z), 'chrome', '-Y', .014)
    y = k.lens(0, f - .04, z, [(.265, .06, 'gloss', ''), (.25, .05, 'graphite', 'knurl'), (.262, .07, 'black', '')],
               'glass_purple', .205, recess=.04)
    # privacy shade, flipped up like the peak of a cap
    k.cyl(.03, .3, (0, f - .02, b + h + .1), 'chrome', 'X', n=16)
    k.extrude(rounded([(-.24, 0), (.24, 0), (.2, .26), (-.2, .26)], [.02, .02, .16, .16], 6), .03, (0, f - .06, b + h + .1), 'gloss', 'XZ',
              .01, 2, (38, 0, 0))
    for s in (-1, 1):
        k.box((.035, .06, .1), (s * .12, f + .0, b + h + .05), 'graphite', .01, 2)
    k.muzzle = (0, y, z)


# --------------------------------------------------------------- more Olympuss, Sonny, Leeka, Fudgifilm, Hassleblad

@cam('tripp35', boot='orange', sock='black', stance=.25)
def tripp35(k):
    w, h, d = 1.2, .68, .3
    f = -d / 2
    classic_body(k, w, h, d, 'satin', 'leather', .2, .08, .08)
    k.text('OLYMPUSS', .05, (-.4, f - .002, h - .055), 'black', f='wide', spacing=.9)
    k.text('TRIPP 35', .075, (-.39, f - .002, h - .14), 'black', f='sans')
    window(k, .3, f, h - .085, .16, .09, 'black')
    window(k, .5, f, h - .085, .07, .06, 'black', 'flash')
    k.hotshoe((.02, .02, h))
    k.button(.045, (-.36, -.02, h), 'chrome', 'satin')
    k.cyl(.075, .03, (.45, .02, h + .014), 'satin')
    k.box((.13, .026, .02), (.45, .02, h + .036), 'chrome', .008, 2, (0, 0, -24))
    k.cyl(.036, .03, (.505, 0, h + .05), 'black', n=16)
    k.knurl(.13, .035, (-.44, .11, h - .03), 'black', teeth=30)
    # the solar-cell collar: rings of tiny glass bumps
    z = .335
    k.cyl(.345, .06, (0, f - .02, z), 'chrome', '-Y')
    k.lathe([(.18, 0), (.33, 0), (.33, .012), (.235, .045), (.18, .045)], (0, f - .048, z), 'offwhite', '-Y', 48)
    for r, n, y in ((.305, 30, -.066), (.268, 26, -.079), (.232, 22, -.092)):
        for i in range(n):
            a = 2 * math.pi * (i + (.5 if r == .268 else 0)) / n
            k.lathe([(0, -.01), (.0235, -.01), (.017, .008), (0, .012)], (r * math.cos(a), f + y, z + r * math.sin(a)), 'flash', '-Y', 8)
    y = k.lens(0, f - .09, z, [(.205, .045, 'black', 'knurl'), (.195, .06, 'black_soft', ''), (.2, .035, 'satin', '')],
               'glass_blue', .16, recess=.03)
    k.text('Zooko 40mmm', .034, (0, f - .165, z + .196), 'ink', 'top')
    k.lugs(w - .02, h - .1)
    k.muzzle = (0, y, z)


@cam('eyetoi', boot='graphite', sock='blue', stance=.22)
def eyetoi(k):
    # weighted foot and neck
    k.extrude(slab_outline(.78, .56, .15), .15, (0, .02, .075), 'graphite', 'XY', .03, 3)
    k.extrude(slab_outline(.5, .34, .14), .03, (0, .02, .16), 'silver_blue', 'XY', .01, 2)
    k.cyl(.12, .1, (0, .03, .21), 'black', r2=.1)
    k.text('EyeToi', .13, (0, -.263, .078), 'ink', f='script')
    z, d = .61, .5
    f = -d / 2
    pod = [(.49 * math.cos(a) * (1 + .06 * abs(math.cos(a) * math.sin(a))), z + .38 * math.sin(a) * (1 + .1 * abs(math.cos(a) * math.sin(a))))
           for a in (2 * math.pi * i / 44 for i in range(44))]
    k.extrude(pod, d, (0, .02, 0), 'silver_blue', 'XZ', .15, 6)
    k.extrude([(x * .74, (q - z) * .76 + z) for x, q in pod], .04, (0, f + .0, 0), 'graphite', 'XZ', .012, 2)
    # hinge bosses at the sides
    for s in (-1, 1):
        k.cyl(.12, .06, (s * .475, .03, z), 'graphite', 'X' if s > 0 else '-X', .015, 32)
        k.cyl(.06, .03, (s * .51, .03, z), 'satin', 'X' if s > 0 else '-X', .008, 24)
    k.box((.06, .02, .04), (-.25, f - .02, z + .13), 'led_red', .01, 2)
    k.box((.06, .02, .04), (.25, f - .02, z + .13), 'led_blue', .01, 2)
    k.text('SONNY', .07, (0, f - .023, z + .225), 'ink', f='slab')
    y = k.lens(0, f - .01, z - .05, [
        (.205, .06, 'black', ''), (.225, .1, 'blue', 'knurl'), (.205, .06, 'black', '')], 'glass_blue', .162, recess=.035)
    k.text('FOCUSS', .04, (0, f - .12, z - .05 + .226), 'ink', 'top')
    rod(k, (.12, .2, .55), (.2, .42, .25), .024, 'rubber', n=12)
    k.muzzle = (0, y, z - .05)


@cam('soffort', boot='white', sock='red', stance=.26)
def soffort(k):
    w, h, d = 1.14, .86, .36
    f = -d / 2
    k.extrude(rounded([(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], .17, 8), d, (0, 0, 0), 'mint', 'XZ', .06, 4)
    k.extrude(rounded([(-w / 2 - .008, .14), (-w / 2 + .15, .14), (-w / 2 + .15, h - .22), (-w / 2 - .008, h - .22)], .03, 3), d + .016,
              (0, 0, 0), 'white', 'XZ', .02, 2)
    k.extrude(rounded([(w / 2 - .05, .14), (w / 2 + .008, .14), (w / 2 + .008, h - .22), (w / 2 - .05, h - .22)], .025, 3), d + .016,
              (0, 0, 0), 'white', 'XZ', .015, 2)
    red_dot(k, -.33, f, h - .12, .078)
    k.text('Soffort', .1, (-.24, f - .003, .083), 'black', f='script')
    k.box((.26, .04, .13), (.36, f - .004, h - .13), 'white', .025, 3)
    k.box((.2, .03, .085), (.36, f - .018, h - .13), 'flash', .015, 2)
    window(k, .06, f, h - .115, .1, .075, 'white')
    k.cyl(.06, .05, (-.4, f - .015, .43), 'white', '-Y', .015)
    k.cyl(.042, .03, (-.4, f - .042, .43), 'red', '-Y', .01)
    k.cyl(.05, .025, (.43, f - .006, .5), 'chrome', '-Y', .008)
    # the print on its way out
    k.box((.62, .2, .035), (0, .03, h), 'white', .014, 2)
    k.box((.54, .05, .03), (0, .03, h + .016), 'black', .006, 1)
    k.photo((0, .03, h + .12), .46, .36, (7, 0, 0))
    k.cyl(.3, .05, (.03, f - .015, .4), 'white', '-Y', .02)
    y = k.lens(.03, f - .035, .4, [(.262, .06, 'mint', ''), (.27, .08, 'white', 'knurl'), (.245, .06, 'black', '')],
               'glass_red', .19, recess=.04)
    k.muzzle = (.03, y, .4)


@cam('quiksnapp', boot='blue', sock='green', stance=.27, yaw=26)
def quiksnapp(k):
    w, h, d = 1.22, .7, .34
    f = -d / 2
    out = rounded([(-w / 2, 0), (w / 2, 0), (w / 2, h - .1), (w / 2 - .1, h), (-w / 2 + .3, h), (-w / 2, h - .07)],
                  [.1, .1, .08, .08, .12, .08], 6)
    k.extrude(out, d, (0, 0, 0), 'green', 'XZ', .045, 4)
    # a wave of blue and white around the bottom
    n = 24
    crest = [(-w / 2 - .008 + (w + .016) * i / n, .26 + .075 * math.sin(i / n * 2 * math.pi + 2.6)) for i in range(n + 1)]
    for up, m, grow in ((0, 'blue', .024), (.052, 'ink', .016)):
        pts = [(-w / 2 - .008, .09), (w / 2 + .008, .09)] + [(x, z + up) for x, z in reversed(crest)]
        k.extrude([(x * (.98 + grow), z) for x, z in pts], d + grow, (0, 0, 0), m, 'XZ', .004, 1, angle=60)
    k.text('Quik', .15, (-.42, f - .015, .505), 'ink', f='slab')
    k.text('Snapp', .15, (-.36, f - .015, .37), 'yellow', f='slab')
    k.text('FUDGIFILM', .054, (.375, f - .017, .155), 'ink', f='wide', spacing=.92)
    k.text('400', .11, (-.45, f - .017, .165), 'ink', f='wide')
    k.box((.27, .05, .16), (.41, f - .012, h - .125), 'black', .02, 2)
    k.box((.22, .03, .11), (.41, f - .034, h - .125), 'flash', .012, 2)
    window(k, .13, f, h - .09, .13, .075)
    # thumb rest ribs and winder
    for i in range(4):
        k.box((.018, .02, .13), (.36 + i * .036, f - .008, .385), 'black', .004, 1)
    k.knurl(.14, .045, (-.4, .09, h - .045), 'black', teeth=28)
    k.button(.055, (.0, -.02, h), 'yellow', 'black')
    k.cyl(.225, .035, (.07, f - .016, .33), 'black', '-Y')
    y = k.lens(.07, f - .025, .33, [(.21, .04, 'black_soft', 'knurl'), (.195, .055, 'black', '')], 'glass_purple', .155, recess=.03)
    k.muzzle = (.07, y, .33)


@cam('xpann', boot='graphite', sock='orange', stance=.31, yaw=-24)
def xpann(k):
    w, h, d = 1.68, .66, .3
    f = -d / 2
    classic_body(k, w, h, d, 'graphite', 'leather', .19, .08, .06)
    k.extrude(rounded([(-w / 2 + .01, f - .1), (-w / 2 + .17, f - .1), (-w / 2 + .23, f + .02), (-w / 2 + .01, f + .02)], [.05, .05, 0, 0]),
              .36, (0, 0, .27), 'rubber', 'XY', .015, 2)
    k.text('HASSLEBLAD', .064, (-.52, f - .002, h - .09), 'ink', f='wide', spacing=.96)
    window(k, .56, f, h - .09, .24, .1, 'black')
    window(k, .2, f, h - .085, .12, .05, 'black', 'flash')
    k.text('XPann', .12, (.6, f - .002, .28), 'orange', f='sans')
    k.text('65x24', .055, (.6, f - .002, .17), 'ink', f='wide')
    k.dial(.095, .06, (-.44, .02, h), 'graphite', 'satin')
    k.button(.036, (-.64, -.05, h - .004), 'chrome', 'graphite')
    k.box((.17, .12, .012), (-.2, .03, h + .004), 'lcd', .003, 1)
    k.hotshoe((.04, .02, h))
    k.dial(.075, .04, (.62, .03, h), 'graphite', 'graphite')
    z = .32
    k.cyl(.33, .04, (0, f - .01, z), 'satin', '-Y')
    y = k.lens(0, f - .03, z, [
        (.29, .05, 'graphite', ''), (.3, .08, 'black', 'knurl'), (.28, .05, 'graphite', ''), (.303, .022, 'orange', ''),
        (.29, .08, 'black', '')], 'glass_amber', .215)
    k.text('45mmm so wide', .045, (0, f - .185, z + .281), 'ink', 'top')
    k.lugs(w - .02, h - .1)
    k.muzzle = (0, y, z)


# --------------------------------------------------------------- drones

@cam('miny4', boot='grey', sock='orange', stance=.28)
def miny4(k):
    m = 'drone_light'
    hull = rounded([(-.42, .07), (.46, .07), (.48, .3), (.34, .4), (-.24, .42), (-.44, .3)], [.06, .08, .06, .1, .12, .1], 5)
    k.extrude(hull, .44, (0, 0, 0), m, 'YZ', .05, 4)
    k.box((.54, .5, .15), (0, .02, .075), 'grey', .04, 3)
    k.box((.26, .34, .02), (0, .22, .408), 'grey', .006, 2, (-6, 0, 0))
    k.text('Miny 4', .12, (0, -.07, .421), 'drone_dark', 'top', 'sans', depth=.01)
    for i, (x, y, z) in enumerate(((-.5, -.34, .59), (.5, -.34, .59), (-.5, .46, .45), (.5, .46, .45))):
        s = 1 if x > 0 else -1
        strut(k, (s * .16, y * .62, z - .17), (x, y, z - .09), .07, .09, m)
        k.cyl(.085, .06, (x, y, z - .12), m, n=24)
        k.box((.05, .05, .02), (x, y, z - .155), 'led_red' if y < 0 else 'green', .008, 1)
        rotor(k, i + 1, x, y, z, .29, 'drone_dark')
    # sensors for eyebrows, then the gimbal and its eye
    for s in (-1, 1):
        k.cyl(.04, .03, (s * .13, -.41, .365), 'gloss', '-Y', n=20, rot=(38, 0, 0))
    k.box((.13, .16, .1), (0, -.42, .3), 'grey', .03, 2)
    k.box((.56, .28, .52), (0, -.57, .29), m, .09, 5)
    k.box((.48, .02, .44), (0, -.707, .29), 'gloss', .06, 3)
    k.text('DJEye', .085, (0, -.719, .455), 'ink', f='wide', spacing=.92)
    y = k.lens(0, -.706, .25, [(.185, .045, 'drone_dark', ''), (.175, .045, 'black', '')], 'glass_blue', .148, recess=.025)
    k.muzzle = (0, y, .25)


@cam('mavick', boot='black', sock='orange', stance=.29)
def mavick(k):
    m = 'drone_dark'
    hull = rounded([(-.5, .08), (.56, .08), (.6, .32), (.42, .46), (-.26, .5), (-.52, .36)], [.06, .08, .08, .12, .14, .1], 5)
    k.extrude(hull, .5, (0, 0, 0), m, 'YZ', .055, 4)
    k.box((.6, .56, .16), (0, .04, .08), 'black_soft', .04, 3)
    for i in range(4):
        k.box((.3, .03, .02), (0, .19 + i * .06, .484 - i * .006), 'black', .006, 1, (-6, 0, 0))
    k.text('Mavick 3', .115, (0, -.02, .497), 'orange', 'top', 'sans', depth=.012)
    for i, (x, y, z) in enumerate(((-.56, -.4, .7), (.56, -.4, .7), (-.56, .52, .55), (.56, .52, .55))):
        s = 1 if x > 0 else -1
        strut(k, (s * .18, y * .6, z - .2), (x, y, z - .09), .08, .11, m)
        k.cyl(.095, .07, (x, y, z - .125), m, n=24)
        k.box((.055, .055, .02), (x, y, z - .165), 'led_red' if y < 0 else 'green', .008, 1)
        rotor(k, i + 1, x, y, z, .32, 'black', 'orange', 'black_soft')
    for s in (-1, 1):
        k.cyl(.045, .03, (s * .16, -.49, .43), 'gloss', '-Y', n=20, rot=(38, 0, 0))
    # three lenses on one gimbal: a big one and two that look like brows
    k.box((.15, .16, .12), (0, -.5, .32), 'black_soft', .03, 2)
    k.box((.56, .28, .64), (0, -.66, .33), 'black_soft', .08, 4)
    k.box((.48, .02, .56), (0, -.797, .33), 'gloss', .06, 3)
    k.text('DJEye', .07, (0, -.809, .565), 'ink', f='wide', spacing=.92)
    for s, c in ((-1, 'glass_amber'), (1, 'glass_purple')):
        k.lens(s * .115, -.797, .455, [(.082, .03, 'graphite', ''), (.075, .02, 'black', '')], c, .06, recess=.012)
    y = k.lens(0, -.797, .235, [(.172, .05, 'graphite', 'knurl'), (.162, .045, 'black', '')], 'glass_blue', .136, recess=.025)
    k.muzzle = (0, y, .235)


@cam('karmah', boot='white', sock='blue', stance=.28, yaw=26)
def karmah(k):
    k.box((.6, .66, .2), (0, .04, .1), 'black_soft', .05, 3)
    top = rounded([(-.2, -.48), (.2, -.48), (.37, -.1), (.33, .44), (.14, .56), (-.14, .56), (-.33, .44), (-.37, -.1)], .12, 5)
    k.extrude(top, .22, (0, 0, .3), 'white', 'XY', .06, 4)
    k.extrude([(x * .94, y * .94) for x, y in top], .04, (0, 0, .195), 'black', 'XY', .01, 1)
    k.box((.22, .24, .02), (0, .32, .412), 'black', .008, 2)
    k.text('KARMAH', .095, (0, .07, .412), 'black', 'top', 'wide', spacing=.95)
    for face, s in (('left', -1), ('right', 1)):
        k.text('GoBro', .11, (s * .302, .06, .1), 'ink', face, 'sans')
    for i, (x, y, z) in enumerate(((-.58, -.34, .5), (.58, -.34, .5), (-.56, .5, .5), (.56, .5, .5))):
        s = 1 if x > 0 else -1
        strut(k, (s * .22, y * .6, .3), (x, y, z - .1), .1, .075, 'white')
        k.cyl(.09, .06, (x, y, z - .125), 'black', n=24)
        k.box((.05, .05, .02), (x, y, z - .16), 'led_red' if y < 0 else 'led_blue', .008, 1)
        rotor(k, i + 1, x, y, z, .3, 'black', 'blue', 'black_soft')
    # the stabiliser grip holding an action camera out in front
    k.cyl(.06, .16, (0, -.48, .27), 'graphite', '-Y', n=24)
    k.box((.58, .05, .08), (0, -.55, .27), 'graphite', .02, 2)
    k.box((.03, .2, .12), (-.285, -.62, .27), 'graphite', .012, 2)
    k.box((.52, .3, .46), (0, -.7, .27), 'black_soft', .05, 4)
    f = -.85
    k.box((.36, .06, .36), (.06, f - .015, .295), 'black', .045, 4)
    k.text('GoBro', .066, (-.155, f - .004, .1), 'ink', f='sans')
    k.box((.075, .014, .12), (-.19, f - .002, .34), 'screen', .008, 2)
    k.cyl(.016, .02, (-.19, f - .004, .45), 'led_red', '-Y', n=14)
    k.button(.05, (-.12, -.7, .495), 'red', 'black')
    y = k.lens(.06, f - .04, .295, [(.172, .035, 'graphite', ''), (.162, .04, 'black', '')], 'glass_green', .137, recess=.022)
    k.muzzle = (.06, y, .295)


@cam('inspyre', boot='white', sock='graphite', stance=.27, yaw=-24)
def inspyre(k):
    hull = rounded([(-.46, .1), (.56, .04), (.62, .3), (.36, .46), (-.2, .48), (-.5, .34)], [.08, .08, .1, .14, .14, .1], 5)
    k.extrude(hull, .46, (0, 0, 0), 'white', 'YZ', .06, 4)
    k.box((.58, .56, .14), (0, .06, .07), 'graphite', .04, 3)
    k.box((.47, .3, .03), (0, .34, .24), 'black', .008, 1)
    for face, s in (('left', -1), ('right', 1)):
        k.text('DJEye', .115, (s * .232, -.02, .32), 'black', face, 'wide', spacing=.92)
    k.text('Inspyre 3', .092, (0, .1, .475), 'black', 'top', 'sans', depth=.01)
    # carbon arms, raised, with a tube along each side
    for s in (-1, 1):
        strut(k, (s * .17, .3, .34), (s * .56, .06, .82), .13, .05, 'black_soft')
        strut(k, (s * .2, .36, .22), (s * .54, .1, .74), .05, .04, 'graphite')
        rod(k, (s * .56, -.46, .84), (s * .56, .5, .84), .04, 'black_soft')
        k.box((.11, .16, .11), (s * .56, .05, .84), 'white', .025, 3)
        for y in (-.46, .5):
            k.cyl(.088, .1, (s * .56, y, .85), 'white', n=24)
            k.box((.05, .05, .02), (s * .56, y, .79), 'led_red' if y < 0 else 'green', .008, 1)
    for i, (x, y) in enumerate(((-.56, -.46), (.56, -.46), (-.56, .5), (.56, .5))):
        rotor(k, i + 1, x, y, .97, .33, 'black', 'orange')
    # a cinema camera on a big fork
    k.box((.2, .2, .1), (0, -.48, .37), 'graphite', .03, 2)
    k.box((.68, .08, .07), (0, -.58, .45), 'graphite', .02, 2)
    for s in (-1, 1):
        k.box((.05, .1, .32), (s * .32, -.58, .31), 'graphite', .02, 2)
    k.box((.56, .36, .52), (0, -.6, .25), 'black', .07, 4)
    k.text('X9-ish', .06, (0, -.6, .511), 'ink', 'top', 'wide')
    y = k.lens(0, -.775, .25, [
        (.25, .06, 'graphite', ''), (.262, .09, 'black_soft', 'knurl'), (.25, .03, 'orange', ''), (.26, .07, 'black', '')],
        'glass_red', .2, recess=.045)
    k.muzzle = (0, y, .25)


# --------------------------------------------------------------- giants

@cam('twentybye', boot='wood', sock='white', stance=.41, yaw=-30)
def twentybye(k):
    w, h = 1.06, 1.08
    k.box((w, .5, h), (0, .32, h / 2), 'wood', .035, 3)
    for s in (-1, 1):
        k.box((.02, .36, h - .24), (s * w / 2, .32, h / 2), 'black_soft', .008, 1)
        k.cyl(.075, .05, (s * (w / 2 + .02), .32, h - .3), 'gold', 'X' if s > 0 else '-X', n=28)
        k.cyl(.035, .12, (s * (w / 2 + .05), .32, h - .3), 'black', 'X' if s > 0 else '-X', n=20)
    k.box((w - .14, .03, h - .14), (0, .06, h / 2), 'black', .012, 2)
    # signboard on top, with the rainbow
    k.box((w - .1, .1, .22), (0, .1, h + .09), 'white', .025, 3)
    k.text('Polaroyd', .16, (0, .046, h + .115), 'black', f='sans')
    for i, c in enumerate(('blue', 'green', 'yellow', 'orange', 'red')):
        k.box((.15, .012, .032), (-.3 + i * .15, .046, h + .018), c, .001, 1)
    k.box((.3, .3, .06), (0, .36, h + .02), 'black_soft', .02, 2)
    z = .7
    bellows(k, .04, -.42, (.84, .76, .64), (.62, .62, z), 'black_soft', 'rubber', 5)
    # rail and front standard
    for s in (-1, 1):
        k.box((.07, .66, .06), (s * .36, -.2, .29), 'wood', .015, 2)
        k.box((.06, .08, .46), (s * .39, -.48, .5), 'gold', .012, 2)
    k.box((.74, .09, .74), (0, -.47, z), 'wood', .03, 3)
    k.box((.6, .03, .6), (0, -.52, z), 'black', .012, 2)
    k.text('Twenty-By', .1, (0, -.538, z + .232), 'gold', f='script')
    y = k.lens(0, -.53, z - .07, [
        (.25, .05, 'gold', ''), (.235, .08, 'black', 'knurl'), (.225, .06, 'gold', ''), (.24, .07, 'black', '')], 'glass_amber', .186)
    # a print the size of a door
    k.box((.84, .5, .27), (0, .08, .135), 'black', .03, 3)
    k.box((.7, .06, .06), (0, -.17, .21), 'gold', .015, 2)
    k.photo((0, -.42, .06), .6, .66, (-62, 0, 0))
    k.muzzle = (0, y, z - .07)


@cam('sinnar', boot='black', sock='red', stance=.3, yaw=-34)
def sinnar(k):
    # monorail with its clamp, low between the legs
    rod(k, (0, -.72, .16), (0, .72, .16), .05, 'chrome', n=28)
    for y in (-.72, .72):
        k.cyl(.06, .05, (0, y, .16), 'black', '-Y', n=28)
    k.box((.76, .34, .16), (0, 0, .1), 'black_soft', .035, 3)
    for s in (-1, 1):
        k.cyl(.07, .07, (s * .4, 0, .13), 'graphite', 'X' if s > 0 else '-X', n=28)
    z = .74
    for y, fw, m in ((-.5, .9, 'graphite'), (.52, 1.06, 'graphite')):
        k.box((.3, .16, .16), (0, y, .19), 'black', .025, 3)
        k.box((fw + .16, .1, .07), (0, y, .27), 'graphite', .02, 2)
        for s in (-1, 1):
            k.box((.06, .1, .62), (s * (fw / 2 + .055), y, .54), 'graphite', .015, 2)
            k.knurl(.07, .06, (s * (fw / 2 + .12), y, z), 'red', 'X', 20)
            k.cyl(.035, .1, (s * (fw / 2 + .12), y, z), 'chrome', 'X', n=20)
        for zz in (z - fw / 2, z + fw / 2):
            k.box((fw, .09, .08), (0, y, zz), m, .02, 2)
        for s in (-1, 1):
            k.box((.08, .09, fw), (s * (fw / 2 - .04), y, z), m, .02, 2)
    bellows(k, -.44, .48, (.72, .72, z), (.92, .92, z), 'bellows', 'rubber', 8)
    # ground glass and hood at the back
    k.box((.92, .05, .92), (0, .58, z), 'black', .015, 2)
    k.box((.8, .02, .8), (0, .608, z), 'screen', .008, 1)
    k.box((1.0, .34, .03), (0, .72, z + .53), 'foam_dark', .01, 1, (-10, 0, 0))
    # lens board, name plate and eye
    f = -.55
    k.box((.78, .04, .78), (0, f + .02, z), 'black', .02, 2)
    k.box((.56, .05, .13), (0, f, z + .455), 'red', .015, 2)
    k.text('SINNAR', .1, (0, f - .027, z + .453), 'ink', f='wide')
    k.text('8x10', .08, (-.29, f - .003, z - .335), 'ink', f='slab')
    k.text('NO MERCY', .05, (-.2, f - .003, z + .335), 'red', f='wide')
    y = k.lens(0, f, z, [
        (.32, .06, 'chrome', ''), (.3, .07, 'black', ''), (.325, .09, 'rubber', 'knurl'), (.3, .05, 'black', ''),
        (.322, .028, 'red', ''), (.31, .1, 'black', '')], 'glass_red', .245, recess=.06)
    # barn doors for a scowl
    for s in (-1, 1):
        k.box((.36, .24, .035), (s * .17, y + .02, z + .33), 'red', .01, 1, (-10, s * -18, 0))
    k.cyl(.05, .05, (.3, f - .01, z - .22), 'chrome', '-Y', n=24)
    k.muzzle = (0, y, z)


@cam('obscura', boot='wood', sock='gold', stance=.34, yaw=-32)
def obscura(k):
    """A camera from before film: a garden hut with a lens in the wall and the world upside down inside."""
    w, d, h = 1.14, .96, .86
    k.box((w + .1, d + .1, .09), (0, 0, .045), 'black_soft', .02, 2)
    k.box((w - .05, d - .05, h), (0, 0, .07 + h / 2), 'black', .01, 1)
    # weatherboards, each leaning out over the one below
    n = 7
    for i in range(n):
        z = .13 + (i + .5) * (h - .06) / n
        m = 'wood' if i % 2 else 'wood_light'
        for s in (-1, 1):
            k.box((w - .02, .035, .128), (0, s * (d / 2 - .012), z), m, .008, 1, (s * 7, 0, 0))
            k.box((.035, d - .02, .128), (s * (w / 2 - .012), 0, z), m, .008, 1, (0, s * -7, 0))
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box((.1, .1, h + .02), (sx * w / 2, sy * d / 2, .07 + h / 2), 'wood', .018, 2)
    top = .07 + h
    # gables and a slate roof with a brass ridge
    rise = .4
    for s in (-1, 1):
        k.extrude([(-w / 2, 0), (w / 2, 0), (0, rise - .02)], .06, (0, s * (d / 2 - .03), top), 'wood', 'XZ', .008, 1)
    slope = math.atan2(rise, w / 2 + .02)
    run = math.hypot(rise, w / 2 + .1) + .07
    for s in (-1, 1):
        for i in range(5):
            t = (i + .5) / 5
            x = s * run * t * math.cos(slope)
            z = top + rise + .035 - run * t * math.sin(slope)
            k.box((run / 5 + .05, d + .22, .035), (x, 0, z + .012), 'graphite' if i % 2 else 'black_soft', .008, 1,
                  (0, math.degrees(slope) * s + s * -4, 0))
    k.cyl(.034, d + .24, (0, 0, top + rise + .03), 'gold', '-Y', n=20)
    # the turret that looks around by itself, with its slanted mirror
    ty, tz = .16, top + rise
    k.cyl(.17, .16, (0, ty, tz + .06), 'black_soft', n=32)
    k.knurl(.185, .05, (0, ty, tz + .13), 'gold', 'Z', 26)
    k.cyl(.13, .2, (0, ty, tz + .24), 'gold', n=32)
    k.box((.27, .27, .2), (0, ty, tz + .41), 'wood', .025, 3)
    k.box((.31, .33, .03), (0, ty + .01, tz + .53), 'gold', .01, 2, (-14, 0, 0))
    k.lens(0, ty - .12, tz + .41, [(.1, .05, 'gold', ''), (.09, .06, 'black', '')], 'glass_blue', .068, recess=.025)
    # name board under the gable
    f = -d / 2
    k.box((.74, .04, .15), (0, f - .05, top + .05), 'black', .015, 2)
    k.text('OBSCURA', .115, (0, f - .073, top + .05), 'gold', f='wide')
    k.text('est. 1021', .058, (0, f - .068, top + .17), 'ink', f='slab')
    # the eye: a brass porthole with a lens far too good for a shed
    z = .56
    k.box((.76, .05, .72), (0, f - .02, z - .02), 'wood', .03, 2)
    for i in range(8):
        a = math.radians(22.5 + i * 45)
        k.cyl(.022, .03, (.325 * math.cos(a), f - .055, z + .325 * math.sin(a)), 'chrome', '-Y', n=12)
    y = k.lens(0, f - .035, z, [
        (.36, .035, 'gold', ''), (.29, .1, 'gold', ''), (.305, .07, 'black', 'knurl'), (.27, .09, 'gold', ''),
        (.29, .07, 'gold', '')], 'glass_amber', .228, recess=.05)
    # shutters thrown open beside it, tilted like brows
    for s in (-1, 1):
        k.box((.3, .035, .1), (s * .18, y + .05, z + .3), 'black_soft', .012, 2, (0, s * 20, 0))
        k.box((.1, .05, .5), (s * .47, f - .06, z - .02), 'wood', .012, 1, (0, 0, s * 28))
        for i in range(4):
            k.box((.085, .02, .03), (s * .475, f - .092, z - .17 + i * .1), 'wood_light', .004, 1, (24, 0, s * 28))
    # what it sees, the wrong way up, on the screen at the back
    b = d / 2 + .03
    k.box((.86, .05, .66), (0, b, .53), 'gold', .02, 2)
    k.box((.78, .03, .58), (0, b + .02, .53), 'print_photo', .006, 1)
    k.box((.78, .03, .2), (0, b + .024, .72), 'green', .004, 1)
    k.cyl(.075, .03, (-.22, b + .03, .36), 'print_sun', '+Y', n=24)
    k.box((.05, .03, .2), (.16, b + .028, .56), 'wood', .004, 1)
    k.cyl(.13, .03, (.16, b + .03, .43), 'mint', '+Y', n=20)
    # a black curtain on rings, hitched up at one side
    k.cyl(.018, 1.02, (0, b + .09, .93), 'gold', 'X', n=12)
    for i in range(7):
        k.cyl(.05, .74 if i < 3 else .4, (-.47 + i * .062, b + .09, .56 if i < 3 else .72), 'foam_dark', n=12, r2=.036)
    # a door in the side, with a lamp that says someone is in
    for s in (-1, 1):
        x = s * (w / 2 + .02)
        k.box((.04, .4, .66), (x, .12, .42), 'wood' if s > 0 else 'black_soft', .015, 2)
        k.cyl(.028, .05, (x + s * .035, -.02, .42), 'gold', 'X' if s > 0 else '-X', n=16)
        k.box((.05, .1, .07), (x + s * .02, .12, .84), 'led_red', .015, 2)
    k.muzzle = (0, y, z)


@cam('rolly', boot='red', sock='yellow', stance=.15, yaw=-20)
def rolly(k):
    r, b, h = .34, .02, .72
    k.cyl(r + .012, .07, (0, 0, b + .035), 'black', bevel=.018, n=48)
    k.cyl(r - .006, h, (0, 0, b + h / 2), 'yellow', bevel=.004, n=56)
    k.cyl(r, .13, (0, 0, b + .13), 'red', bevel=.004, n=56)
    k.cyl(r, .1, (0, 0, b + h - .1), 'black', bevel=.004, n=56)
    k.cyl(r + .012, .07, (0, 0, b + h - .005), 'black', bevel=.018, n=48)
    # spool knob
    k.cyl(.13, .1, (0, 0, b + h + .06), 'black_soft', n=32)
    k.cyl(.075, .06, (0, 0, b + h + .12), 'black', n=24)
    k.box((.03, .16, .05), (0, 0, b + h + .135), 'black_soft', .008, 1)
    round_text(k, 'KODAKK', .075, r, b + h - .1, 'yellow', 'wide', spacing=.9)
    round_text(k, 'ASA 400ish', .07, r, b + .13, 'ink', 'sans')
    # felt lip and a tongue of film curling away behind
    k.box((.09, .07, h - .1), (r + .01, .06, b + h / 2), 'black', .02, 2, (0, 0, -12))
    path = []
    for i in range(17):
        t = i / 16
        a = math.radians(-70 + 250 * t)
        q = .3 - .1 * t
        path.append(Vector((r + .06 + .26 + q * math.cos(a) - .1, .32 + q * math.sin(a), 0)))
    path.insert(0, Vector((r + .02, .03, 0)))
    side = [((path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()) for i in range(len(path))]
    out = [p + Vector((-t.y, t.x, 0)) * .006 for p, t in zip(path, side)]
    ins = [p - Vector((-t.y, t.x, 0)) * .006 for p, t in zip(path, side)]
    fz = b + h / 2
    k.extrude([(p.x, p.y) for p in out] + [(p.x, p.y) for p in reversed(ins)], .5, (0, 0, fz), 'film', 'XY', 0, angle=180)
    for i in range(1, len(path) - 1):
        for u in (.25, .75):
            p = path[i].lerp(path[i + 1], u)
            t = (path[i + 1] - path[i]).normalized()
            for z in (fz - .205, fz + .205):
                k.box((.026, .018, .036), (p.x, p.y, z), 'offwhite', .004, 1, (0, 0, math.degrees(math.atan2(t.y, t.x))))
    z = b + .385
    k.cyl(.2, .1, (0, -r + .02, z), 'black', '-Y')
    y = k.lens(0, -r - .02, z, [(.187, .05, 'black_soft', 'knurl'), (.18, .05, 'black', '')], 'glass_green', .148, recess=.03)
    k.muzzle = (0, y, z)


# --------------------------------------------------------------- the third round: two more for the shelf of every kind

@cam('six45', boot='graphite', sock='green', stance=.28, yaw=-26)
def six45(k):
    w, h, d = 1.2, .92, .56
    grip_body(k, w, h, d, .29, .17)
    # deep mirror box standing proud of the body, and a prism as wide as a house
    k.box((.82, .16, .78), (.1, -d / 2 - .05, .43), 'black', .05, 3)
    f = hump(k, h, 'black_soft', .78, .33, .6, -.04, .44)
    k.text('PENTACKS', .1, (0, f - .003, h + .085), 'ink', f='wide', spacing=.9)
    k.text('645', .13, (-.07, f - .003, h + .215), 'ink', f='slab')
    k.text('Zee', .11, (.13, f - .003, h + .215), 'green', f='script')
    k.dial(.12, .075, (.44, .04, h), 'black', 'satin')
    k.button(.045, (-.45, -.3, h - .01), 'green', 'satin')
    k.box((.26, .2, .014), (-.43, .1, h + .004), 'lcd', .005, 1)
    k.hotshoe((0, .06, h + .33))
    z = .41
    k.cyl(.41, .05, (.1, -d / 2 - .13, z), 'satin', '-Y')
    y = k.lens(.1, -d / 2 - .15, z, [
        (.375, .07, 'black', ''), (.4, .13, 'rubber', 'knurl'), (.38, .035, 'black', ''), (.386, .026, 'green', ''),
        (.41, .12, 'black', '')], 'glass_green', .315, recess=.06)
    k.text('55mmm 1:2.8ish', .05, (.1, -d / 2 - .19, z + .376), 'ink', 'top')
    # mirror lock-up lever, thrown down
    k.cyl(.055, .05, (.535, -d / 2 - .07, .2), 'chrome', 'X', n=22)
    k.box((.04, .05, .19), (.57, -d / 2 - .07, .28), 'green', .014, 2, (18, 0, 0))
    k.lugs(w, h - .1)
    k.muzzle = (.1, y, z)


@cam('meetupp', boot='graphite', sock='mint', stance=.27, yaw=22)
def meetupp(k):
    w, h, d, b = 1.86, .46, .4, .14
    f = -d / 2
    # a weighted foot, then a bar with cloth over its loudspeakers
    k.extrude(slab_outline(1.0, .46, .12), .07, (0, .02, .035), 'black', 'XY', .02)
    k.box((.5, .24, .12), (0, .04, .1), 'graphite', .03, 3)
    pill = rounded([(-w / 2, b), (w / 2, b), (w / 2, b + h), (-w / 2, b + h)], h * .42, 8)
    k.extrude(pill, d, (0, 0, 0), 'black_soft', 'XZ', .07, 4)
    z = b + h / 2
    for s in (-1, 1):
        q = rounded([(s * .33, b + .055), (s * (w / 2 - .06), b + .055), (s * (w / 2 - .06), b + h - .055), (s * .33, b + h - .055)][::s], .12, 6)
        k.extrude(q, .03, (0, f - .008, 0), 'graphite', 'XZ', .012, 2)
        for i in range(7):
            for j in range(4):
                k.cyl(.0125, .012, (s * (.43 + i * .056), f - .026, b + .115 + j * .077), 'black', '-Y', 0, 8)
    k.text('Loggitek', .07, (-.6, f - .026, b + .032), 'ink', f='sans')
    k.box((.3, .02, .024), (0, f - .034, b + h + .005), 'signal_green', .008, 2)
    # the turret in the middle leans over to whoever is talking
    k.cyl(.335, .13, (0, f - .035, z), 'gloss', '-Y', .03, 44)
    k.cyl(.345, .03, (0, f + .02, z), 'mint', '-Y', .008, 44)
    y = k.lens(0, f - .095, z, [(.285, .05, 'black', ''), (.262, .07, 'graphite', 'knurl'), (.275, .06, 'black', '')], 'glass_green', .21, recess=.04)
    # a mute button nobody ever finds
    k.cyl(.105, .05, (.6, .02, b + h + .012), 'red', n=28)
    k.cyl(.125, .03, (.6, .02, b + h), 'black', n=28)
    k.text('MUTE', .06, (.6, .02, b + h + .039), 'ink', 'top', 'wide', spacing=.85)
    for x in (-.72, -.6, -.48):
        k.cyl(.022, .02, (x, .02, b + h + .002), 'satin', n=12)
    k.muzzle = (0, y, z)


@cam('nikkonoss', boot='yellow', sock='black', stance=.27, yaw=-30)
def nikkonoss(k):
    w, h, d = 1.3, .74, .36
    f = -d / 2
    shell = rounded([(-w / 2, .0), (w / 2, 0), (w / 2, h - .1), (w / 2 - .16, h), (-w / 2 + .16, h), (-w / 2, h - .1)], [.14, .14, .12, .1, .1, .12], 6)
    k.extrude(shell, d, (0, 0, 0), 'orange', 'XZ', .055, 4)
    # black armour with ribs, top plate and a frame finder
    k.extrude(rounded([(-w / 2 + .05, .06), (w / 2 - .05, .06), (w / 2 - .05, h - .2), (-w / 2 + .05, h - .2)], .1, 6), .035, (0, f - .006, 0), 'rubber', 'XZ', .012, 2)
    for s in (-1, 1):
        for i in range(4):
            k.box((.03, .03, .34), (s * (.45 + i * .046), f - .026, .3), 'black', .01, 1)
        k.box((.05, d + .02, .26), (s * (w / 2 + .005), 0, .33), 'rubber', .02, 3)
        k.torus(.055, .015, (s * (w / 2 + .045), .02, h - .16), 'chrome', 'X', 18, 8)
    k.text('Nikkonoss', .066, (-.4, f - .004, h - .105), 'black', f='script')
    k.box((.44, .3, .17), (.05, -.01, h + .07), 'black', .035, 3)
    k.box((.35, .03, .1), (.05, -.165, h + .08), 'glass_blue', .012, 2)
    k.text('Nikkon', .07, (.42, f - .004, h - .1), 'black', f='slab')
    k.cyl(.1, .09, (-.42, .0, h + .035), 'black', n=26)
    k.knurl(.095, .05, (.46, .02, h + .02), 'black', teeth=18)
    k.box((.26, .07, .035), (-.36, -.02, h + .095), 'yellow', .014, 2, (0, 0, -14))
    # lens with its two wing knobs: distance on one side, aperture on the other
    z = .33
    k.cyl(.37, .06, (0, f - .035, z), 'black', '-Y', .015)
    y = k.lens(0, f - .06, z, [(.34, .07, 'graphite', 'knurl'), (.325, .06, 'black', ''), (.345, .05, 'yellow', ''), (.325, .06, 'black', '')], 'glass_blue', .24, recess=.03)
    for s, m in ((-1, 'black'), (1, 'chrome')):
        k.cyl(.035, .14, (s * .39, f - .13, z), 'satin', 'X', n=18)
        k.knurl(.085, .06, (s * .465, f - .13, z), m, 'X', 14, .012)
    # a strap of kelp picked up on the way
    for i in range(5):
        k.box((.09, .02, .06), (-.5 + i * .035, f - .055, .05 + i * .032), 'green', .02, 2, (0, -40 + i * 20, 0))
    k.muzzle = (0, y, z)


@cam('wundx', boot='white', sock='red', stance=.31, yaw=26)
def wundx(k):
    # as tall as it is wide, with a second grip for shooting upright
    w, h, d = 1.34, 1.1, .38
    grip_body(k, w, h, d, .3, .21, bevel=.055)
    k.box((w + .01, d + .03, .035), (0, 0, .3), 'black_soft', .012, 2)
    k.box((.32, .28, .2), (-.5, -.24, .13), 'rubber', .07, 4)
    k.button(.038, (-.6, -.4, .19), 'red', 'satin')
    f = hump(k, h, 'black', .76, .27, .46, -.05, .4)
    k.text('Cannon', .155, (0, f - .003, h + .095), 'ink', f='slab', depth=.01)
    k.text('EOZ', .085, (.48, -d / 2 - .003, h - .1), 'ink', f='slab')
    k.text('1 DeeEx', .105, (.45, -d / 2 - .003, h - .215), 'red', f='sans')
    k.box((.3, .19, .014), (.45, .04, h + .003), 'lcd', .005, 1)
    k.button(.042, (-.5, -.3, h - .01), 'black_soft', 'satin')
    k.dial(.06, .035, (-.48, -.15, h - .005), 'black_soft')
    k.hotshoe((0, .06, h + .265))
    # the press photographer's white lens
    z = .56
    k.cyl(.43, .05, (.04, -d / 2 - .01, z), 'black_soft', '-Y')
    y = k.lens(.04, -d / 2 - .03, z, [
        (.38, .09, 'white', ''), (.4, .12, 'rubber', 'knurl'), (.385, .12, 'white', ''), (.42, .03, 'red', ''),
        (.45, .13, 'white', ''), (.47, .06, 'black', '')], 'glass_purple', .36, recess=.07)
    k.text('L ULTRASONICISH', .06, (.04, -d / 2 - .29, z + .388), 'black', 'top', 'sans')
    k.box((.1, .24, .1), (.04, -d / 2 - .24, z - .41), 'white', .02, 2)
    # accreditation on a string
    k.box((.012, .012, .3), (.7, -.12, .86), 'red', 0, 1, (0, 4, 0))
    k.box((.02, .22, .3), (.7, -.12, .58), 'white', .008, 2)
    k.box((.024, .2, .08), (.702, -.12, .67), 'red', .004, 1)
    k.box((.024, .09, .1), (.702, -.165, .54), 'wood_light', .004, 1)
    k.lugs(w, h - .12)
    k.muzzle = (.04, y, z)


@cam('karousel', boot='yellow', sock='red', stance=.28, yaw=-26)
def karousel(k):
    w, h, d = 1.22, .42, 1.0
    f = -d / 2
    k.extrude(slab_outline(w, d, .12), h, (0, 0, h / 2), 'satin', 'XY', .04)
    k.extrude(slab_outline(w + .02, d + .02, .12), .07, (0, 0, .05), 'black', 'XY', .02)
    k.box((w - .16, .03, .2), (0, f - .004, .26), 'black', .015, 2)
    k.text('KODAKK', .085, (-.4, f - .021, .305), 'yellow', f='wide', spacing=.88)
    k.text('Karousel', .1, (-.4, f - .021, .2), 'ink', f='script')
    for i in range(5):
        k.box((.012, .03, .15), (.42 + i * .035, f - .012, .26), 'graphite', .003, 1)
    for s in (-1, 1):
        for i in range(6):
            k.box((.014, .035, .16), (s * (w / 2 + .002), .02 + i * .07, .24), 'graphite', .004, 1)
    k.button(.04, (-.5, f + .1, h), 'red', 'black')
    k.button(.04, (-.38, f + .1, h), 'signal_green', 'black')
    z = .245
    k.cyl(.225, .1, (.12, f - .04, z), 'black', '-Y', .02, 36)
    y = k.lens(.12, f - .08, z, [(.2, .12, 'chrome', ''), (.205, .07, 'black', 'knurl'), (.195, .05, 'chrome', '')], 'glass_amber', .155, recess=.03)
    # the tray, a node of its own: it goes round one slide at a time
    t = Kit()
    r = .54
    t.lathe([(.17, 0), (r, 0), (r, .035), (.19, .035), (.19, .2), (.17, .2)], (0, 0, 0), 'black_soft', 'Z', 56)
    t.torus(r - .012, .018, (0, 0, .22), 'black', 'Z', 56, 8)
    n = 26
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        m = 'print_white' if i % 5 else ('yellow', 'red', 'blue', 'green', 'orange', 'yellow')[i // 5]
        t.box((.27, .016, .23), (.365 * c, .365 * s, .13), m, .004, 1, (0, 0, math.degrees(a)))
        t.box((.012, .012, .19), ((r - .012) * c, (r - .012) * s, .12), 'black', 0, 1, (0, 0, math.degrees(a)))
    t.cyl(.15, .1, (0, 0, .19), 'chrome', n=36, bevel=.02)
    t.box((.2, .045, .05), (0, 0, .255), 'black', .015, 2)
    k.extra['Tray'] = (t, (0, .06, h + .01))
    k.muzzle = (.12, y, z)


@cam('mewtwo', boot='black', sock='satin', stance=.25, yaw=-22)
def mewtwo(k):
    # a pebble with a sliding shell, open far enough to look out
    w, h, d = 1.2, .66, .32
    f = -d / 2
    body = rounded([(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], [.2, .28, .28, .2], 9)
    k.extrude(body, d, (0, 0, 0), 'champagne', 'XZ', .1, 6)
    face = rounded([(-.36, .05), (w / 2 - .06, .05), (w / 2 - .06, h - .05), (-.36, h - .05)], [.06, .24, .24, .06], 8)
    k.extrude(face, .03, (0, f - .002, 0), 'black', 'XZ', .012, 2)
    cover = rounded([(-w / 2 - .02, .0), (-.23, .02), (-.17, h / 2), (-.23, h - .02), (-w / 2 - .02, h)], [.2, .1, .3, .1, .2], 8)
    k.extrude(cover, .11, (0, f - .035, 0), 'champagne', 'XZ', .045, 5)
    for i in range(4):
        k.box((.016, .02, .2), (-.33 + i * .034, f - .09, h / 2), 'satin', .006, 2)
    k.text('OLYMPUSS', .044, (.2, f - .02, h - .075), 'ink', f='wide', spacing=.88)
    k.text('Mew-II', .085, (-.42, f - .09, .13), 'black', f='script')
    k.box((.17, .02, .08), (.43, f - .02, .47), 'flash', .015, 2)
    window(k, .16, f - .012, .49, .1, .06, 'graphite')
    k.cyl(.02, .02, (.27, f - .02, .49), 'led_red', '-Y', .004, 14)
    k.cyl(.045, .03, (-.3, .0, h - .004), 'black', n=24)
    k.box((.22, .12, .012), (.1, .02, h - .002), 'lcd', .005, 1)
    z = .28
    k.cyl(.225, .03, (.14, f - .022, z), 'graphite', '-Y', .01)
    y = k.lens(.14, f - .035, z, [(.205, .055, 'black', ''), (.19, .055, 'satin', ''), (.195, .035, 'black', '')], 'glass_blue', .145, recess=.025)
    k.text('35mmm F2.8ish', .03, (.14, f - .125, z + .192), 'ink', 'top')
    # a wrist strap with a bead on it
    k.torus(.05, .012, (w / 2 + .02, .04, .42), 'chrome', 'X', 16, 6)
    k.cyl(.05, .05, (w / 2 + .05, .05, .3), 'red', n=18, bevel=.015)
    k.box((.02, .03, .16), (w / 2 + .05, .05, .2), 'black', .006, 1)
    k.muzzle = (.14, y, z)


@cam('durzt', boot='black', sock='red', stance=.36, yaw=-30)
def durzt(k):
    # baseboard with a sheet of paper under its masks
    k.box((1.34, 1.12, .12), (0, .02, .06), 'wood', .03, 3)
    k.box((.86, .62, .04), (0, -.16, .14), 'black', .012, 2)
    k.box((.7, .48, .02), (0, -.17, .166), 'print_white', .003, 1)
    for x, y, sx, sy in ((-.38, -.17, .07, .6), (.38, -.17, .07, .6), (0, .1, .82, .06), (0, -.43, .82, .06)):
        k.box((sx, sy, .02), (x, y, .178), 'satin', .005, 1)
    # girder column with its rack
    for s in (-1, 1):
        k.box((.09, .13, 1.5), (s * .24, .42, .86), 'graphite', .02, 2)
        for i in range(5):
            strut(k, (-.22, .42, .28 + i * .27), (.22, .42, .28 + (i + 1) * .27) if s > 0 else (.22, .42, .28 + i * .27), .05, .04, 'graphite', .01)
    k.box((.62, .22, .1), (0, .42, 1.62), 'black', .03, 3)
    k.box((.62, .24, .14), (0, .42, .18), 'black', .03, 3)
    for i in range(14):
        k.box((.06, .03, .03), (0, .335, .32 + i * .085), 'chrome', .005, 1)
    # carriage, crank and counterweight
    z = .98
    k.box((.74, .3, .42), (0, .36, z), 'graphite', .05, 3)
    for s in (-1, 1):
        k.knurl(.15, .07, (s * .45, .36, z - .04), 'black', 'X', 20, .014)
        k.cyl(.05, .13, (s * .45, .36, z - .04), 'chrome', 'X', n=20)
    k.cyl(.035, .16, (.56, .3, z + .06), 'red', 'X', n=16)
    # lamp house on its side, throwing its light at whoever is in front
    k.lathe([(0, .62), (.3, .6), (.42, .5), (.46, .34), (.46, .0), (.4, -.06), (0, -.06)][::-1], (0, .16, z + .06), 'graphite', '+Y', 44)
    for i in range(6):
        k.torus(.462, .014, (0, .2 + i * .055, z + .06), 'black', '-Y', 44, 6)
    k.box((.94, .08, .94), (0, .06, z + .06), 'black', .03, 3)
    for s in (-1, 1):
        for t in (-1, 1):
            k.cyl(.035, .1, (s * .4, .0, z + .06 + t * .4), 'chrome', '-Y', n=16)
    bellows(k, .02, -.34, (.76, .76, z + .06), (.5, .5, z + .06), 'bellows', 'rubber', 6)
    k.box((.62, .05, .8), (0, -.37, z + .13), 'black', .02, 2)
    k.text('DURZT', .125, (0, -.398, z + .43), 'ink', f='wide')
    k.text('138', .085, (-.22, -.398, z - .2), 'red', f='slab')
    y = k.lens(0, -.39, z + .06, [(.235, .06, 'chrome', ''), (.22, .07, 'black', 'knurl'), (.235, .025, 'red', ''), (.225, .06, 'black', '')], 'glass_red', .175, recess=.035)
    # the red filter, swung aside like an eyepatch
    k.cyl(.03, .16, (.27, -.44, z + .32), 'chrome', '-Y', n=14)
    k.torus(.15, .02, (.42, -.5, z + .42), 'black', '-Y', 30, 8)
    k.cyl(.145, .014, (.42, -.5, z + .42), 'led_red', '-Y', .003, 30)
    strut(k, (.27, -.5, z + .32), (.32, -.5, z + .36), .05, .02, 'chrome', .006)
    # timer
    k.cyl(.14, .07, (-.5, -.42, .3), 'offwhite', '-Y', .015, 30)
    k.box((.22, .12, .3), (-.5, -.36, .26), 'black', .03, 2)
    k.box((.02, .02, .12), (-.48, -.46, .33), 'red', .004, 1, (0, 32, 0))
    k.muzzle = (0, y, z + .06)


@cam('panopticam', boot='graphite', sock='yellow', stance=.32, yaw=24)
def panopticam(k):
    # base with warning stripes, and a neck that can turn all the way round
    k.cyl(.52, .14, (0, .02, .07), 'graphite', n=44, bevel=.025)
    for i in range(12):
        a = 2 * math.pi * i / 12
        k.box((.13, .02, .085), (.522 * math.cos(a), .02 + .522 * math.sin(a), .07), 'yellow' if i % 2 else 'black', .004, 1, (0, 0, math.degrees(a) + 90))
    k.cyl(.36, .1, (0, .02, .19), 'black', n=40, bevel=.02)
    k.cyl(.2, .3, (0, .06, .36), 'offwhite', n=32, bevel=.02, r2=.17)
    k.cyl(.17, .5, (0, .06, .5), 'graphite', 'X', n=32, bevel=.03)
    # housing with a sun roof
    z = .86
    k.box((.86, 1.16, .62), (0, .06, z), 'offwhite', .08, 5)
    k.box((.98, 1.36, .05), (0, -.03, z + .37), 'white', .02, 3, (-3, 0, 0))
    for s in (-1, 1):
        k.box((.04, 1.3, .16), (s * .485, -.02, z + .31), 'white', .015, 2, (-3, 0, 0))
        k.box((.02, .5, .1), (s * .437, .22, z - .1), 'satin', .006, 1)
    f = -.52
    k.box((.76, .04, .54), (0, f - .004, z - .01), 'black', .05, 4)
    for i in range(16):
        a = 2 * math.pi * i / 16
        k.cyl(.026, .03, (.292 * math.cos(a), f - .03, z - .01 + .232 * math.sin(a) * 1.02), 'led_red', '-Y', .006, 12)
    y = k.lens(0, f - .02, z - .01, [(.205, .07, 'graphite', 'knurl'), (.19, .06, 'black', ''), (.2, .04, 'black', '')], 'glass_red', .155, recess=.03)
    k.box((.84, .03, .13), (0, -.72, z + .375), 'black', .012, 2)
    k.text('PANOPTICAM', .085, (0, -.737, z + .374), 'yellow', f='wide', spacing=.86)
    k.cyl(.02, .02, (.33, f - .026, z + .2), 'led_red', '-Y', .004, 12)
    # two little ones on stalks, minding the sides
    for s in (-1, 1):
        rod(k, (s * .4, .3, z + .2), (s * .72, .3, z + .42), .03, 'graphite')
        k.cyl(.13, .34, (s * .76, .22, z + .5), 'offwhite', '-Y', .03, 30)
        k.cyl(.105, .03, (s * .76, .045, z + .5), 'black', '-Y', .006, 28)
        k.glass(s * .76, .03, z + .5, .075, 'glass_blue')
        k.box((.3, .42, .03), (s * .76, .18, z + .65), 'white', .012, 2)
    # a dome on the roof, and an aerial
    k.cyl(.24, .06, (0, .34, z + .42), 'graphite', n=34, bevel=.015)
    k.lathe([(.21, 0), (.2, .09), (.15, .17), (.08, .205), (0, .215)], (0, .34, z + .45), 'gloss', 'Z', 34)
    k.cyl(.012, .5, (.34, .55, z + .6), 'black', n=10)
    k.cyl(.028, .05, (.34, .55, z + .86), 'led_red', n=12)
    # a notice
    k.box((.46, .03, .22), (0, -.5, .33), 'yellow', .012, 2)
    k.text('SMILE', .1, (0, -.518, .355), 'black', f='wide', spacing=.9)
    k.text('it is mandatory', .048, (0, -.518, .275), 'black', f='sans')
    k.muzzle = (0, y, z - .01)


# --------------------------------------------------------------- driver

def build(id_, render=True):
    fn, boot, sock, stance, yaw = CAMERAS[id_]
    lib.reset()
    k = Kit()
    k.muzzle = (0, -.5, .4)
    fn(k)
    body = k.join('Body')
    lift = LEG_H
    body.location = (0, 0, lift)
    legs = [lib.make_leg('LegL', stance, boot, sock), lib.make_leg('LegR', -stance, boot, sock)]
    mz = bpy.data.objects.new('Muzzle', None)
    bpy.context.scene.collection.objects.link(mz)
    mz.location = Vector(k.muzzle) + Vector((0, 0, lift))
    extra = []
    for name, (kit, at) in k.extra.items():
        ob = kit.join(name)
        ob.location = Vector(at) + Vector((0, 0, lift))
        extra.append(ob)
    bpy.context.view_layer.update()

    os.makedirs(os.path.join(ROOT, 'blender', 'models'), exist_ok=True)
    path = os.path.join(ROOT, 'blender', 'models', id_ + '.glb')
    lib.export_glb(path, [body, *legs, mz, *extra])
    tris = sum(len(p.vertices) - 2 for o in (body, *legs, *extra) for p in o.data.polygons)
    if render:
        os.makedirs(os.path.join(ROOT, 'public', 'portraits'), exist_ok=True)
        c = lib.setup_studio()
        lib.frame_and_render(c, [body, *legs, *extra], os.path.join(ROOT, 'public', 'portraits', id_ + '.webp'), yaw=yaw)
    print(f'BUILT {id_:12s} tris={tris:6d} size={os.path.getsize(path) // 1024}KB')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    render = '--no-render' not in args
    ids = [a for a in args if not a.startswith('--')] or list(CAMERAS)
    unknown = [i for i in ids if i not in CAMERAS]
    if unknown:
        sys.exit(f'Unknown camera ids: {unknown}. Known: {list(CAMERAS)}')
    for i in ids:
        build(i, render)
