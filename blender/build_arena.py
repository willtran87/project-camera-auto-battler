"""Builds the tabletop photo set the battles happen on: blender/models/arena.glb

Everything is placed in game coordinates (x right, -y towards the viewer) around the board centre.
The material called "paper" is recoloured by the game as the run progresses.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Matrix  # noqa: E402

import lib  # noqa: E402
from lib import Kit, ROOT, euler  # noqa: E402

lib.PALETTE.update({
    'table': ('#3f4954', 0.0, 0.7, {}),
    'foam_bench': ('#59616a', 0.0, 0.95, {}),
    'foam_cut': ('#474e56', 0.0, 0.95, {}),
    'film_yellow': ('#f4b912', 0.0, 0.35, {}),
    'film_green': ('#1f9a5b', 0.0, 0.35, {}),
    'softbox_shell': ('#1a1b1e', 0.0, 0.8, {}),
})

BENCH_SLOTS, BENCH_PITCH, BENCH_Y = 9, 1.4, -5.75
SWEEP_W, SWEEP_FRONT, SWEEP_BACK = 17.4, -4.75, 5.6


def at(k, loc, rot=(0, 0, 0), s=1.0):
    k.xf = Matrix.Translation(loc) @ euler(rot) @ Matrix.Scale(s, 4)


def sweep(k):
    r = 3.2
    pts = [(SWEEP_FRONT, 0), (SWEEP_BACK, 0)]
    for i in range(1, 13):
        a = math.radians(90 * i / 12)
        pts.append((SWEEP_BACK + r * math.sin(a), r - r * math.cos(a)))
    pts.append((SWEEP_BACK + r, 11))
    under = [(y + .03, z) if z > r else (y, z - .035) for y, z in reversed(pts)]
    k.extrude(pts + under, SWEEP_W, (0, 0, 0), 'paper', 'YZ', 0)


def bench(k):
    w = BENCH_SLOTS * BENCH_PITCH + .3
    k.box((w + .5, 1.95, .34), (0, BENCH_Y, -.12), 'black', .1, 4)
    k.box((w + .1, 1.6, .05), (0, BENCH_Y, .035), 'foam_cut', .01, 1)
    for i in range(BENCH_SLOTS + 1):
        x = (i - BENCH_SLOTS / 2) * BENCH_PITCH
        k.box((.16, 1.6, .15), (x, BENCH_Y, .1), 'foam_bench', .035, 2)
    for s in (-1, 1):
        k.box((w + .1, .16, .15), (0, BENCH_Y + s * .74, .1), 'foam_bench', .035, 2)
    for x in (-4.4, 0, 4.4):
        k.box((.8, .1, .2), (x, BENCH_Y - 1.0, -.1), 'satin', .03, 2)
    for s in (-1, 1):
        k.box((.1, .7, .14), (s * (w / 2 + .3), BENCH_Y, -.08), 'satin', .03, 2)


def film_can(k, loc, m, label, rot=(0, 0, 0), s=1.0, ink='black'):
    at(k, loc, rot, s)
    k.cyl(.3, .82, (0, 0, .45), m, bevel=.01)
    k.cyl(.315, .05, (0, 0, .045), 'black')
    k.cyl(.315, .05, (0, 0, .855), 'black')
    k.cyl(.12, .16, (0, 0, .94), 'black')
    k.box((.1, .26, .78), (.3, -.04, .45), 'black', .02, 2, (0, 0, -8))
    k.box((.012, .55, .5), (.33, -.38, .45), 'graphite', .002, 1, (0, 0, -8))
    k.text(label, .15, (0, -.302, .5), ink, f='wide', rot=90, spacing=.9)
    k.text('400', .16, (-.16, -.262, .25), 'red', f='sans')


def clamp(k, loc, rot):
    at(k, loc, rot, 1.0)
    for s in (-1, 1):
        k.box((.16, .75, .06), (0, .1, .08 * s + .06), 'black', .02, 2, (s * 9, 0, 0))
        k.box((.17, .16, .08), (0, -.3, .03 * s + .06), 'orange', .03, 2)
    k.cyl(.07, .2, (0, .02, .06), 'satin', 'X')


def softbox(k, x, y, face, tilt=22, height=5.6):
    at(k, (x, y, 0))
    k.cyl(.09, height, (0, 0, height / 2), 'black')
    k.cyl(.13, .2, (0, 0, 1.2), 'graphite')
    k.cyl(.13, .2, (0, 0, 3.4), 'graphite')
    for i in range(3):
        a = 40 + i * 120
        k.box((1.5, .1, .06), (.72 * math.cos(math.radians(a)), .72 * math.sin(math.radians(a)), .1), 'black', .02, 2,
              (0, 0, a))
    k.xf = Matrix.Translation((x, y, height)) @ euler((0, 0, face)) @ euler((-tilt, 0, 0)) @ euler((0, 0, 0))
    k.box((.5, .8, .5), (0, .55, 0), 'graphite', .06, 3)
    # pyramid shell
    import bmesh
    bm = bmesh.new()
    a = [bm.verts.new((sx * .3, .2, sz * .3)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    b = [bm.verts.new((sx * 1.7, -.9, sz * 1.25)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(a)
    bm.faces.new(b)
    k._emit(bm, 'softbox_shell', Matrix.Identity(4))
    k.box((3.3, .05, 2.4), (0, -.91, 0), 'softbox', .02, 1)
    for s in (-1, 1):
        k.box((3.46, .2, .06), (0, -.95, s * 1.24), 'softbox_shell', .01, 1)
        k.box((.06, .2, 2.5), (s * 1.7, -.95, 0), 'softbox_shell', .01, 1)


def checker(k, loc, rot):
    at(k, loc, rot)
    k.box((1.9, .05, 1.3), (0, 0, .65), 'black', .02, 2)
    cols = ['#735244', '#c29682', '#627a9d', '#576c43', '#8580b1', '#67bdaa', '#d67e2c', '#505ba6', '#c15a63', '#5e3c6c',
            '#9dbc40', '#e0a32e', '#383d96', '#469449', '#af363c', '#e7c71f', '#bb5695', '#0885a1', '#f3f3f2', '#c8c8c8',
            '#a0a0a0', '#7a7a79', '#555555', '#343434']
    for i, c in enumerate(cols):
        name = f'chip{i}'
        lib.PALETTE[name] = (c, 0.0, .8, {})
        k.box((.26, .02, .26), (-.75 + (i % 6) * .3, -.026, 1.1 - (i // 6) * .3), name, .005, 1)


def loupe(k, loc):
    at(k, loc)
    k.cyl(.4, .5, (0, 0, .25), 'black', r2=.34)
    k.knurl(.36, .22, (0, 0, .6), 'rubber', teeth=36)
    k.lathe([(.35, 0), (.35, .06), (.29, .06), (.27, .02)], (0, 0, .7), 'chrome', 'Z')
    k.lathe([(.27, 0), (.18, .05), (0, .07)], (0, 0, .7), 'glass_blue', 'Z')


def tape(k, loc, m='tape', rot=(0, 0, 0)):
    at(k, loc, rot)
    k.lathe([(.62, 0), (.62, .42), (.36, .42), (.36, 0), (.62, 0)], (0, 0, 0), m, 'Z')
    k.lathe([(.37, -.005), (.37, .425), (.32, .425), (.32, -.005), (.37, -.005)], (0, 0, 0), 'wood_light', 'Z')


def cap(k, loc, brand, rot=(0, 0, 0)):
    at(k, loc, rot)
    k.knurl(.5, .1, (0, 0, .06), 'black', teeth=60)
    k.cyl(.43, .03, (0, 0, .115), 'black_soft')
    k.text(brand, .17, (0, 0, .134), 'ink', 'top', 'wide', spacing=.9)


def sd(k, loc, rot, m='blue'):
    at(k, loc, rot, .62)
    k.extrude([(-.38, -.5), (.38, -.5), (.38, .5), (-.2, .5), (-.38, .32)], .09, (0, 0, .05), 'black', 'XY', .02, 2)
    k.box((.62, .5, .02), (0, -.1, .095), m, .01, 1)
    k.text('128', .22, (0, -.12, .108), 'ink', 'top', 'sans')


def main():
    lib.reset()
    objs = []
    k = Kit()
    k.box((60, 34, .6), (0, 4, -.36), 'table', .05, 2)
    objs.append(k.join('Table', weighted=False))
    sweep(k)
    objs.append(k.join('Sweep', weighted=False))
    bench(k)
    objs.append(k.join('Bench'))

    softbox(k, -11.2, 5.2, -48)
    softbox(k, 11.2, 5.2, 48)
    k.xf = Matrix.Identity(4)
    objs.append(k.join('Lights'))
    film_can(k, (-9.6, 1.6, 0), 'film_yellow', 'KODAKK', (0, 0, 24), 1.15)
    film_can(k, (-10.5, .2, 0), 'film_green', 'FUDGI', (0, 0, -10), 1.15, 'ink')
    film_can(k, (-9.7, -1.4, .36), 'film_yellow', 'KODAKK', (0, 90, 38), 1.15)
    checker(k, (10.0, 1.4, 0), (-14, 0, -24))
    loupe(k, (9.75, -1.5, 0))
    tape(k, (10.9, -.4, 0))
    tape(k, (10.95, -.45, .43), 'orange')
    cap(k, (-9.6, -3.5, 0), 'Cannon', (0, 0, 18))
    cap(k, (9.7, -3.5, 0), 'Nikkon', (0, 0, -14))
    sd(k, (-10.6, -2.6, 0), (0, 0, -22))
    sd(k, (10.7, -2.7, 0), (0, 0, 30), 'red')
    for s in (-1, 1):
        clamp(k, (s * (SWEEP_W / 2 - .5), SWEEP_FRONT - .1, 0), (0, 0, 0))
        clamp(k, (s * (SWEEP_W / 2 + .05), 3.4, 0), (0, 0, s * 90))
    k.xf = Matrix.Identity(4)
    objs.append(k.join('Props'))

    path = os.path.join(ROOT, 'blender', 'models', 'arena.glb')
    lib.export_glb(path, objs)
    tris = sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
    print(f'BUILT arena tris={tris} size={os.path.getsize(path) // 1024}KB')


if __name__ == '__main__':
    main()
