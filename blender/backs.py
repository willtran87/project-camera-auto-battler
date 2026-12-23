"""The backs of the cameras: what the photographer sees, and in a battle the player too.

build_cameras.py makes a camera from the front and then calls dress(). Every back follows the real camera it
is a parody of: where the eyepiece sits, what kind of screen it has, which wheel, which door.

Everything is placed as seen from behind: u to the right, z up, and o out towards whoever looks.
"""
import math

import bmesh
from mathutils import Matrix, Vector

import lib

# What screens show. They give a little light of their own, so they can be read in any place.
lib.PALETTE.update({
    'lcd_sky': ('#79bdea', 0.0, 0.3, {'emit': ('#79bdea', 0.4)}),
    'lcd_sea': ('#2b7fc0', 0.0, 0.3, {'emit': ('#2b7fc0', 0.4)}),
    'lcd_leaf': ('#4fa35a', 0.0, 0.3, {'emit': ('#4fa35a', 0.4)}),
    'lcd_dark': ('#18222c', 0.0, 0.3, {'emit': ('#18222c', 0.4)}),
    'lcd_sun': ('#ffc64a', 0.0, 0.3, {'emit': ('#ffc64a', 0.5)}),
    'lcd_white': ('#f4f7f8', 0.0, 0.3, {'emit': ('#f4f7f8', 0.45)}),
    'lcd_rose': ('#e8596f', 0.0, 0.3, {'emit': ('#e8596f', 0.4)}),
    'lcd_skin': ('#eeb48c', 0.0, 0.3, {'emit': ('#eeb48c', 0.4)}),
    'lcd_grey': ('#73808c', 0.0, 0.3, {'emit': ('#73808c', 0.35)}),
})

BACKS = {}


def back(id_):
    def deco(fn):
        BACKS[id_] = fn
        return fn
    return deco


def dress(id_, k):
    if id_ in BACKS:
        keep = k.xf
        BACKS[id_](k)
        k.xf = keep


# --------------------------------------------------------------- outlines

def oval(w, h, n=20):
    return [(w / 2 * math.cos(2 * math.pi * i / n), h / 2 * math.sin(2 * math.pi * i / n)) for i in range(n)]


def box_of(w, h, r, n=4):
    """A rounded rectangle around the middle, anticlockwise."""
    r = min(r, w * .499, h * .499)
    if r <= .001:
        return [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    out = []
    for cx, cy, a0 in ((w / 2 - r, -h / 2 + r, -90), (w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return out


def smooth_path(pts, per=5):
    """A round curve through a few points."""
    p = [Vector(q) for q in pts]
    p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for j in range(per):
            t = j / per
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [p[-2]]


def cord(k, pts, r, m='rubber', n=8, per=5):
    """A cable through points given as x, y, z of the camera itself."""
    path = smooth_path(pts, per)
    bm = bmesh.new()
    rings = []
    up = Vector((0, 0, 1))
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        s = t.cross(up)
        s = s.normalized() if s.length > .05 else (rings and side) or Vector((1, 0, 0))
        side = s
        q = s.cross(t).normalized()
        rings.append([bm.verts.new(p + (s * math.cos(a) + q * math.sin(a)) * r) for a in (2 * math.pi * j / n for j in range(n))])
    for a, b in zip(rings, rings[1:]):
        for j in range(n):
            bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    k._emit(bm, m, Matrix.Identity(4))


def plug(k, x, y, z, turn, kind='usb'):
    """What is at the end of a cable."""
    keep = k.xf
    k.xf = keep @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z')
    if kind == 'mains':
        k.cyl(.052, .06, (.02, 0, 0), 'black_soft', 'X', .014, 16, .04, 1)
        for s in (-1, 1):
            k.box((.07, .008, .024), (.08, s * .022, 0), 'chrome', .002, 1)
    else:
        k.box((.1, .054, .036), (.03, 0, 0), 'black_soft', .01, 2)
        k.box((.07, .042, .02), (.1, 0, 0), 'chrome', .003, 1)
    k.xf = keep


# --------------------------------------------------------------- parts

class Rear:
    """A flat face of a camera to put things on. y is how far back it lies; tilt leans its top forwards. Whatever has a
    turn goes counter-clockwise, as seen by somebody behind the camera: a label and what is printed on it need the same."""

    def __init__(self, k, y, z=0, tilt=0, turn=0, x=0):
        self.k = k
        self.keep = k.xf
        self.xf = k.xf @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(tilt), 4, 'X')

    def _do(self, f, *a, **o):
        self.k.xf = self.xf
        r = f(*a, **o)
        self.k.xf = self.keep
        return r

    # -- plain shapes
    def flat(self, u, z, pts, m, o=.001, turn=0):
        """Something printed: a flat shape o above the surface."""
        c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((-(u + p * c - q * s), o, z + p * s + q * c)) for p, q in pts])
        f.normal_update()
        up = f.normal.y > 0
        ob = self._do(self.k._emit, bm, m, Matrix.Identity(4))
        me = ob.data
        want = self.xf.to_3x3() @ Vector((0, 1, 0))
        if me.polygons[0].normal.dot(want) < 0:
            me.flip_normals()
        return up

    def rect(self, u, z, w, h, m, o=.001, r=0, turn=0):
        self.flat(u, z, box_of(w, h, r, 3), m, o, turn)

    def disc(self, u, z, r, m, o=.001, n=16):
        self.flat(u, z, oval(r * 2, r * 2, n), m, o)

    def panel(self, u, z, w, h, m, t=.012, r=.02, turn=0, o=0, soft=.004, n=4):
        """A plate with round corners, t proud of the surface."""
        pts = [(-p, q) for p, q in box_of(w, h, r, n)]
        self._do(self.k.extrude, pts, t + .02, (-u, o + t / 2 - .01, z), m, 'XZ', min(soft, t * .45), 1, (0, turn, 0))

    def block(self, u, z, w, h, t, m, bevel=.01, o=0, turn=0, seg=2):
        self._do(self.k.box, (w, t + .02, h), (-u, o + t / 2 - .01, z), m, bevel, seg, (0, turn, 0))

    def drum(self, u, z, r, t, m, o=0, n=18, bevel=.006, r2=None):
        self._do(self.k.cyl, r, t + .01, (-u, o + t / 2 - .005, z), m, '+Y', bevel, n, r2, 1)

    def text(self, u, z, s, size, m='ink', f='sans', o=0, align='CENTER', turn=0, spacing=1.0):
        # Printed, not carved: solid letters would cost more than everything else on a back.
        self._do(self.k.text, s, size, (-u, o + .0015, z), m, 'back', f, 0, align, turn, spacing)

    def tub(self, outline, u, z, t, rim, deep, m, floor, o=0, soft=.008):
        """A frame with something at the bottom of it. deep is how far down from the rim that lies."""
        bm = bmesh.new()

        def loop(shrink, y):
            w = max(abs(p) for p, _ in outline)
            h = max(abs(q) for _, q in outline)
            return [bm.verts.new((-(u + p * (w - shrink) / w), o + y, z + q * (h - shrink) / h)) for p, q in outline]
        rings = [loop(0, -.01), loop(0, t - soft), loop(soft, t), loop(rim, t), loop(rim + .002, t - deep)]
        n = len(outline)
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((a[i], a[j], b[j], b[i]))
        last = bm.faces.new(rings[-1])
        last.material_index = 1
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        # An open shell can come out inside out: its lip has to look at us.
        lip = next(f for f in bm.faces if all(abs(v.co.y - (o + t)) < 1e-6 for v in f.verts))
        if lip.normal.y < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)

        def raw(bm, mats, matrix):
            import bpy
            me = bpy.data.meshes.new('part')
            bm.to_mesh(me)
            bm.free()
            for q in mats:
                me.materials.append(lib.mat(q))
            me.transform(self.k.xf @ matrix)
            ob = bpy.data.objects.new('part', me)
            bpy.context.scene.collection.objects.link(ob)
            self.k.parts.append(ob)
        self._do(raw, bm, [m, floor], Matrix.Identity(4))
        return o + t - deep

    # -- what cameras have
    def eyepiece(self, u, z, w, h, t=.07, r=.045, m='rubber', rim=.035, glass='window'):
        """A viewfinder with its rubber cup, and a bright line where it catches the light."""
        d = self.tub(box_of(w, h, r), u, z, t, rim, t * .55, m, glass, soft=.012)
        self.rect(u - w * .13, z + h * .06, w * .07, h * .3, 'lcd_sky', d + .001, 0, -24)

    def porthole(self, u, z, r, t=.03, m='chrome', rim=.014, glass='window', n=22):
        d = self.tub(oval(r * 2, r * 2, n), u, z, t, rim, t * .6, m, glass, soft=.006)
        self.rect(u - r * .24, z + r * .16, r * .16, r * .5, 'lcd_sky', d + .001, 0, -24)

    def window(self, u, z, w, h, floor='gloss', m='black', t=.012, rim=.012, r=.014, o=0):
        return self.tub(box_of(w, h, r, 3), u, z, t, rim, t * .7, m, floor, o, .004)

    def button(self, u, z, r=.024, m='graphite', t=.014, mark=None, ink='ink'):
        self.drum(u, z, r, t, m, n=14, bevel=.005)
        if mark:
            self.mark(u, z, r * .95, mark, ink, t + .001)

    def mark(self, u, z, s, kind, m='ink', o=.001):
        """The little signs beside or on buttons."""
        if kind == 'play':
            self.flat(u, z, [(-.4 * s, -.5 * s), (.55 * s, 0), (-.4 * s, .5 * s)], m, o)
        elif kind == 'bin':
            self.rect(u, z - .1 * s, .62 * s, .7 * s, m, o)
            self.rect(u, z + .4 * s, .86 * s, .16 * s, m, o)
        elif kind == 'lines':
            for i in (-1, 0, 1):
                self.rect(u, z + i * .32 * s, .9 * s, .15 * s, m, o)
        elif kind == 'star':
            self.flat(u, z, [((.62 if i % 2 == 0 else .25) * s * math.cos(math.pi / 2 + i * math.pi / 5), (.62 if i % 2 == 0 else .25) * s * math.sin(math.pi / 2 + i * math.pi / 5)) for i in range(10)], m, o)
        elif kind == 'grid':
            for i in (-1, 1):
                for j in (-1, 1):
                    self.rect(u + i * .27 * s, z + j * .27 * s, .4 * s, .4 * s, m, o)
        elif kind == 'plus':
            self.rect(u, z, .95 * s, .24 * s, m, o)
            self.rect(u, z, .24 * s, .95 * s, m, o + .0004)
        elif kind == 'minus':
            self.rect(u, z, .95 * s, .24 * s, m, o)
        elif kind == 'dot':
            self.disc(u, z, .42 * s, m, o, 10)
        elif kind == 'i':
            self.rect(u, z - .14 * s, .24 * s, .62 * s, m, o)
            self.rect(u, z + .42 * s, .24 * s, .22 * s, m, o)
        elif kind == 'bolt':
            self.flat(u, z, [(.12 * s, .62 * s), (-.34 * s, -.1 * s), (-.02 * s, -.1 * s), (-.14 * s, -.62 * s), (.34 * s, .12 * s), (.02 * s, .12 * s)], m, o)
        elif kind == 'clock':
            self.disc(u, z, .5 * s, m, o, 14)
            self.rect(u, z + .14 * s, .1 * s, .32 * s, 'black', o + .0006)
            self.rect(u + .1 * s, z, .26 * s, .1 * s, 'black', o + .0006)

    def wheel(self, u, z, r, m='graphite', hub='black_soft', word='SET', t=.022):
        """The big dial that sets Cannon apart from everybody else."""
        q = r * .46
        self._do(self.k.lathe, [(r, -.01), (r, t - .006), (r - .006, t), (q + .012, t), (q + .004, t - .01), (q, t - .01), (q - .004, t + .004), (0, t + .004)],
                 (-u, 0, z), [m, hub], '+Y', 28, mat_ids=[0, 0, 0, 0, 0, 1, 1])
        for i in range(12):
            a = 2 * math.pi * i / 12
            self.rect(u + r * .84 * math.cos(a), z + r * .84 * math.sin(a), r * .2, .006, 'black', t + .001, 0, math.degrees(a))
        if word:
            self.text(u, z, word, r * .3, 'ink', o=t + .005)

    def pad(self, u, z, r, m='graphite', hub='black_soft', word='OK'):
        """Four ways and a button in the middle."""
        self.drum(u, z, r, .018, m, n=26, bevel=.006)
        self.drum(u, z, r * .42, .028, hub, n=16, bevel=.004)
        for i in range(4):
            a = math.pi / 2 * i
            c, s = math.cos(a), math.sin(a)
            v, w = r * .84, r * .66
            self.flat(u, z, [(v * c, v * s), (w * c - r * .12 * s, w * s + r * .12 * c), (w * c + r * .12 * s, w * s - r * .12 * c)], 'ink', .019)
        if word:
            self.text(u, z, word, r * .34, 'ink', o=.0285)

    def stick(self, u, z, r=.024, m='graphite'):
        self.drum(u, z, r * 1.5, .008, 'black', n=16, bevel=.003)
        self.drum(u, z, r, .032, m, n=14, bevel=.008)
        self.disc(u, z, r * .4, 'black', .033, 8)

    def thumb(self, u, z, w, h, m='rubber', ribs=0, turn=0):
        """Where the thumb goes."""
        self.panel(u, z, w, h, m, .022, min(w, h) * .4, turn, soft=.01)
        for i in range(ribs):
            self.rect(u, z + (i - (ribs - 1) / 2) * h * .6 / ribs, w * .5, .009, 'graphite', .0232)

    def top_wheel(self, u, z, r=.06, w=.13, m='graphite'):
        """The rear command dial, its edge peeping out at the top."""
        self._do(self.k.knurl, r, w, (-u, -r * .45, z), m, 'X', 18, .008)

    def screen(self, u, z, w, h, pic='peak', t=.022, flip=False, m='black_soft', **more):
        """An LCD in its frame. flip gives it a hinge at the left and a gap all round, as for one that folds out."""
        if flip:
            self.rect(u, z, w + .085, h + .085, 'rubber', .0012, .03)
            t += .016
            self._do(self.k.cyl, .02, h * .62, (u * -1 + w / 2 + .034, .012, z), m, 'Z', .004, 12, None, 1)
            self.rect(u + w / 2 + .02, z - h * .34, .02, .06, 'graphite', t + .001)
        d = self.tub(box_of(w + .05, h + .05, .028, 3), u, z, t, .02, .006, m, 'gloss', soft=.006)
        picture(self, u, z, w - .012, h - .012, pic, d + .0012, **more)
        return d

    def door(self, u0, u1, z0, z1, m='leather', trim='black', hinge=1, pin='satin', t=.012, r=.018):
        """The door over the film: a seam all round it, a hinge on one side and a catch on the other."""
        u, z, w, h = (u0 + u1) / 2, (z0 + z1) / 2, u1 - u0, z1 - z0
        self.rect(u, z, w + .016, h + .016, trim, .001, r)
        self.panel(u, z, w, h, m, t, r, soft=.005, n=4)
        if hinge:
            e = u1 + .012 if hinge > 0 else u0 - .012
            for i in (-1, 0, 1):
                self._do(self.k.cyl, .014, h * .29, (-e, .004, z + i * h * .32), pin, 'Z', .003, 10, None, 1)

    def memo(self, u, z, w, h, card='yellow', big='400', small='KODAKK', ink='black', accent='red', o=.012, m='satin'):
        """The end of a film box in a metal frame, to remember what is inside."""
        d = self.tub(box_of(w, h, .012, 2), u, z, .014, .016, .009, m, card, o, .004)
        # Open on one side, so the card can be slid out.
        self.rect(u, z - h * .24, w - .04, h * .26, accent, d + .001)
        self.text(u, z + h * .1, big, h * .42, ink, 'wide', d + .001)
        self.text(u, z - h * .24, small, h * .19, 'ink' if accent != 'ink' else 'black', 'wide', d + .002, spacing=.95)

    def screw(self, u, z, r=.015, m='chrome', o=0, turn=35):
        self.drum(u, z, r, .005, m, o, 10, .002)
        self.rect(u, z, r * 1.5, r * .32, 'black', o + .0056, 0, turn)

    def screws(self, u, z, w, h, r=.013, m='chrome', o=0):
        for i, (a, b) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
            self.screw(u + a * w / 2, z + b * h / 2, r, m, o, 20 + i * 47)

    def slots(self, u, z, w, h, n, m='black', o=.001, upright=False):
        """Air for whatever gets hot inside."""
        for i in range(n):
            if upright:
                self.rect(u + (i - (n - 1) / 2) * w / n, z, w / n * .5, h, m, o, .006)
            else:
                self.rect(u, z + (i - (n - 1) / 2) * h / n, w, h / n * .5, m, o, .006)

    def jack(self, u, z, r=.03, m='chrome', pins=0, core='black', t=.03, o=0):
        d = self.tub(oval(r * 2, r * 2, 18), u, z, t, r * .3, t * .7, m, core, o, .004)
        for i in range(pins):
            a = 2 * math.pi * i / pins + .5
            self.disc(u + r * .36 * math.cos(a), z + r * .36 * math.sin(a), r * .11, 'gold', d + .001, 6)

    def socket(self, u, z, w=.09, h=.034, m='satin', tongue='graphite', o=0):
        d = self.tub(box_of(w, h, h * .4, 3), u, z, .01, .006, .008, m, 'black', o, .002)
        self.rect(u, z, w * .6, h * .22, tongue, d + .002)

    def leds(self, u, z, n, on, step=.04, m='signal_green', w=.024, h=.012, o=.001):
        for i in range(n):
            self.rect(u + (i - (n - 1) / 2) * step, z, w, h, m if i < on else 'graphite', o, .004)

    def bars(self, u, z, w, h, o, m='black', seed=5):
        """A bar code."""
        x = -w / 2
        i = seed
        while x < w / 2 - .012:
            i = (i * 7 + 3) % 11
            b = .005 + (i % 3) * .004
            self.rect(u + x + b / 2, z, b, h, m, o)
            x += b + .006 + (i % 2) * .005


def picture(b, u, z, w, h, pic, o, flip=False, info=True):
    """What the camera sees at this moment. Coordinates run from 0 to 1 over the screen."""
    n = [0]

    def at(p, q):
        if flip:
            p, q = 1 - p, 1 - q
        return ((p - .5) * w, (q - .5) * h)

    def shape(m, pts):
        n[0] += 1
        b.flat(u, z, [at(p, q) for p, q in pts], m, o + n[0] * .0006)

    def rect(m, x0, z0, x1, z1):
        shape(m, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)])

    def round_(m, x, y, r, seg=16, squash=1.0):
        shape(m, [(x + r * math.cos(2 * math.pi * i / seg), y + r * squash * w / h * math.sin(2 * math.pi * i / seg)) for i in range(seg)])

    def frame(m, x0, z0, x1, z1, t=.012):
        """Corners of a focus frame."""
        s = t * w / h
        for x, i in ((x0, 1), (x1, -1)):
            for y, j in ((z0, 1), (z1, -1)):
                xs, ys = sorted((x, x + i * .06)), sorted((y, y + j * s))
                rect(m, xs[0], ys[0], xs[1], ys[1])
                xs, ys = sorted((x, x + i * t)), sorted((y, y + j * .06 * w / h))
                rect(m, xs[0], ys[0], xs[1], ys[1])

    if pic == 'peak':
        rect('lcd_sky', 0, 0, 1, 1)
        round_('lcd_sun', .77, .74, .075)
        shape('lcd_grey', [(0, .3), (.2, .62), (.34, .44), (.54, .84), (.8, .4), (1, .56), (1, .2), (0, .2)])
        shape('lcd_white', [(.455, .665), (.54, .84), (.64, .67), (.585, .7), (.54, .62), (.5, .7)])
        shape('lcd_leaf', [(0, 0), (1, 0), (1, .3), (.7, .22), (.36, .34), (0, .24)])
        frame('lcd_white', .4, .5, .68, .9)
    elif pic == 'moon':
        rect('lcd_dark', 0, 0, 1, 1)
        round_('lcd_white', .5, .54, .24, 24)
        for x, y, r in ((.42, .66, .05), (.56, .5, .07), (.44, .38, .035), (.6, .72, .03)):
            round_('lcd_grey', x, y, r, 12)
        frame('lcd_sun', .2, .1, .8, .96)
    elif pic == 'portrait':
        rect('lcd_leaf', 0, 0, 1, 1)
        round_('lcd_sun', .14, .74, .09)
        round_('lcd_dark', .5, .56, .215, 18, 1.08)
        shape('lcd_rose', [(.18, 0), (.82, 0), (.72, .2), (.58, .27), (.42, .27), (.28, .2)])
        rect('lcd_skin', .44, .16, .56, .34)
        round_('lcd_skin', .5, .5, .155, 18, 1.12)
        shape('lcd_dark', [(.34, .56), (.38, .76), (.6, .8), (.66, .56), (.54, .7)])
        for x in (.44, .56):
            round_('lcd_dark', x, .52, .017, 8)
        shape('lcd_rose', [(.45, .36), (.55, .36), (.52, .32), (.48, .32)])
        frame('signal_green', .39, .43, .49, .61, .01)
    elif pic == 'flower':
        rect('lcd_leaf', 0, 0, 1, 1)
        shape('lcd_dark', [(0, 0), (.4, 0), (.18, .5), (0, .6)])
        rect('lcd_white', .515, 0, .545, .4)
        for i in range(7):
            a = 2 * math.pi * i / 7 + .3
            round_('lcd_rose', .53 + .15 * math.cos(a), .56 + .15 * w / h * math.sin(a), .085, 12)
        round_('lcd_sun', .53, .56, .085)
        frame('lcd_white', .4, .36, .66, .76)
    elif pic == 'street':
        rect('lcd_sky', 0, 0, 1, 1)
        shape('lcd_grey', [(0, .2), (.3, .32), (.3, .72), (0, .96)])
        shape('lcd_rose', [(1, .2), (.72, .32), (.72, .8), (1, 1)])
        shape('lcd_dark', [(0, 0), (1, 0), (1, .2), (.72, .34), (.3, .34), (0, .2)])
        shape('lcd_white', [(.44, 0), (.54, 0), (.515, .3), (.495, .3)])
        for x in (.06, .17):
            rect('lcd_sun', x, .5, x + .05, .64)
        rect('lcd_dark', .6, .16, .65, .42)
        round_('lcd_skin', .625, .46, .028, 10)
        frame('lcd_white', .55, .14, .7, .56)
    elif pic == 'sunset':
        rect('lcd_rose', 0, .4, 1, 1)
        rect('lcd_sun', 0, .4, 1, .58)
        round_('lcd_white', .6, .5, .11, 20)
        rect('lcd_sea', 0, 0, 1, .4)
        for i, (x, y) in enumerate(((.5, .32), (.54, .23), (.48, .14))):
            rect('lcd_sun', x, y, x + .22 - i * .04, y + .03)
        shape('lcd_dark', [(.14, .3), (.36, .3), (.32, .24), (.18, .24)])
        shape('lcd_dark', [(.24, .32), (.24, .7), (.36, .34)])
    elif pic == 'wave':
        rect('lcd_sky', 0, 0, 1, 1)
        shape('lcd_sea', [(0, 0), (1, 0), (1, .34), (.72, .3), (.5, .42), (.36, .66), (.2, .8), (0, .8)])
        shape('lcd_white', [(0, .8), (.2, .8), (.36, .66), (.4, .56), (.3, .62), (.24, .56), (.16, .66), (0, .66)])
        shape('lcd_sun', [(.46, .4), (.72, .5), (.74, .46), (.5, .34)])
        shape('lcd_dark', [(.56, .46), (.64, .48), (.68, .62), (.62, .7), (.57, .6)])
        round_('lcd_skin', .655, .75, .035, 10)
    elif pic == 'fish':
        rect('lcd_sea', 0, 0, 1, 1)
        shape('lcd_sun', [(0, 0), (1, 0), (1, .12), (.6, .2), (0, .1)])
        round_('lcd_rose', .16, .16, .06, 10)
        shape('lcd_sun', [(.24, .54), (.44, .74), (.66, .66), (.76, .54), (.66, .42), (.44, .34)])
        shape('lcd_sun', [(.26, .54), (.12, .74), (.14, .34)])
        shape('lcd_white', [(.46, .72), (.53, .71), (.53, .37), (.46, .36)])
        round_('lcd_dark', .66, .57, .022, 8)
        for x, y, r in ((.82, .7, .022), (.87, .82, .03)):
            round_('lcd_sky', x, y, r, 10)
        frame('lcd_white', .2, .26, .8, .82)
    elif pic == 'bird':
        rect('lcd_sky', 0, 0, 1, 1)
        shape('lcd_leaf', [(0, 0), (1, 0), (1, .1), (.4, .2), (0, .16)])
        shape('lcd_dark', [(.3, .44), (.46, .54), (.66, .52), (.78, .6), (.7, .44), (.5, .36)])
        shape('lcd_dark', [(.44, .48), (.4, .86), (.6, .56)])
        shape('lcd_white', [(.74, .6), (.8, .64), (.84, .58), (.77, .54)])
        shape('lcd_sun', [(.83, .6), (.9, .57), (.83, .565)])
        frame('lcd_rose', .68, .46, .9, .74, .014)
    elif pic == 'runner':
        rect('lcd_leaf', 0, .5, 1, 1)
        rect('lcd_rose', 0, 0, 1, .5)
        for i in range(3):
            shape('lcd_white', [(0, .1 + i * .14), (1, .16 + i * .12), (1, .18 + i * .12), (0, .125 + i * .14)])
        round_('lcd_skin', .55, .79, .045, 12)
        shape('lcd_dark', [(.42, .46), (.5, .74), (.6, .7), (.54, .44)])
        shape('lcd_skin', [(.5, .46), (.66, .5), (.7, .28), (.65, .28), (.62, .42), (.52, .38)])
        shape('lcd_skin', [(.42, .46), (.48, .42), (.38, .22), (.24, .24), (.25, .29), (.35, .29)])
        frame('lcd_white', .22, .14, .76, .92, .014)
    elif pic == 'cat':
        rect('lcd_sun', 0, 0, 1, 1)
        rect('lcd_rose', 0, 0, 1, .24)
        shape('lcd_grey', [(.24, 0), (.8, 0), (.72, .36), (.34, .36)])
        shape('lcd_grey', [(.3, .52), (.31, .94), (.46, .76)])
        shape('lcd_grey', [(.7, .52), (.69, .94), (.54, .76)])
        round_('lcd_grey', .5, .54, .215, 20, .95)
        round_('lcd_white', .5, .4, .1, 14, .7)
        for x in (.41, .59):
            round_('signal_green', x, .58, .042, 12)
            rect('lcd_dark', x - .009, .53, x + .009, .63)
        shape('lcd_rose', [(.465, .47), (.535, .47), (.5, .42)])
        frame('lcd_white', .33, .46, .49, .7, .011)
    elif pic == 'race':
        rect('lcd_leaf', 0, 0, 1, 1)
        shape('lcd_grey', [(0, 0), (1, 0), (1, .5), (0, .62)])
        for i in range(5):
            shape('lcd_rose' if i % 2 else 'lcd_white', [(i * .2, .62 - i * .024), (i * .2 + .2, .596 - i * .024), (i * .2 + .2, .66 - i * .024), (i * .2, .684 - i * .024)])
        shape('led_red', [(.2, .28), (.84, .24), (.86, .32), (.62, .38), (.52, .5), (.4, .5), (.34, .4), (.2, .42)])
        rect('lcd_dark', .16, .4, .26, .52)
        shape('lcd_sky', [(.42, .4), (.55, .39), (.5, .47), (.43, .475)])
        for x in (.32, .72):
            round_('lcd_dark', x, .27, .066, 16)
            round_('lcd_white', x, .27, .026, 10)
        frame('lcd_sun', .1, .16, .92, .6, .014)
    elif pic == 'city':
        rect('lcd_dark', 0, 0, 1, 1)
        round_('lcd_white', .84, .82, .05, 14)
        for i, (x, y, x1) in enumerate(((0, .62, .16), (.18, .8, .34), (.36, .5, .54), (.56, .72, .7), (.72, .56, .96))):
            rect('lcd_grey' if i % 2 else 'lcd_sea', x, .1, x1, y)
            for a in range(2 if x1 - x < .2 else 3):
                for c in range(int((y - .18) / .12)):
                    if (a * 3 + c * 5 + i) % 4:
                        rect('lcd_sun', x + .03 + a * .07, .2 + c * .12, x + .065 + a * .07, .26 + c * .12)
        frame('lcd_white', .3, .36, .6, .88)
    elif pic == 'tree':
        rect('lcd_sun', 0, 0, 1, 1)
        round_('lcd_white', .28, .5, .1, 18)
        shape('lcd_rose', [(0, 0), (1, 0), (1, .36), (.6, .44), (0, .34)])
        shape('lcd_dark', [(0, 0), (1, 0), (1, .24), (.5, .32), (0, .22)])
        rect('lcd_dark', .635, .26, .665, .56)
        for x, y, r in ((.57, .6, .085), (.73, .6, .085), (.65, .7, .1)):
            round_('lcd_dark', x, y, r, 14)
        frame('lcd_white', .5, .4, .8, .88)
    elif pic == 'film':
        rect('lcd_dark', 0, 0, 1, 1)
        rect('lcd_grey', .03, .2, .97, .84)
        round_('lcd_sun', .5, .52, .19, 22)
        shape('lcd_dark', [(.03, .2), (.97, .2), (.97, .3), (.62, .36), (.03, .28)])
        shape('lcd_dark', [(.46, .3), (.56, .3), (.55, .56), (.47, .56)])
        round_('lcd_dark', .51, .62, .035, 10)
        round_('led_red', .08, .92, .022, 12)
        rect('lcd_white', .13, .9, .3, .94)
        for i, q in enumerate((.05, .09, .13, .08, .11, .06, .03, .07)):
            rect('signal_green', .56 + i * .05, .03, .59 + i * .05, .03 + q)
        frame('lcd_white', .1, .26, .9, .8)
        info = False
    elif pic == 'menu':
        rect('lcd_dark', 0, 0, 1, 1)
        rect('orange', 0, .84, 1, 1)
        for i in range(4):
            rect('lcd_white' if i == 1 else 'lcd_grey', .08, .66 - i * .18, .5 - (i % 2) * .1, .72 - i * .18)
            round_('orange' if i == 1 else 'lcd_grey', .86, .69 - i * .18, .03, 10)
        info = False
    if info:
        rect('lcd_dark', 0, 0, 1, .1)
        for x0, x1, m in ((.05, .14, 'lcd_white'), (.2, .33, 'lcd_white'), (.39, .5, 'lcd_sun'), (.56, .68, 'lcd_white')):
            rect(m, x0, .035, x1, .07)
        rect('signal_green', .84, .03, .93, .075)
        rect('signal_green', .935, .042, .95, .063)


def ports(k, x, z, h, d=.13, words=('USB', 'HDMI')):
    """Rubber flaps over the sockets, on the side the photographer's left hand holds."""
    b = Rear(k, x, turn=-90)
    n = len(words)
    for i, w in enumerate(words):
        zz = z + (i - (n - 1) / 2) * h / n
        b.panel(-.02, zz, d, h / n - .02, 'black_soft', .008, .02, soft=.003)
        b.text(-.02, zz, w, .034, 'grey', o=.0085)


# --------------------------------------------------------------- film cameras

@back('aewon')
def _(k):
    w, h, d = 1.28, .68, .34
    b = Rear(k, d / 2)
    b.door(-.565, .575, .1, .495)
    b.memo(-.02, .3, .36, .25, big='200', small='KODAKK')
    Rear(k, .16).eyepiece(0, h + .045, .22, .145, .055, .025, rim=.03)
    b.text(-.4, .59, 'CANNON', .042, 'black', 'wide')
    b.text(.42, .59, 'No. 1976', .036, 'black')
    b.screw(-.56, .59)
    b.screw(.58, .59)
    b.rect(0, .04, .3, .012, 'graphite')


@back('kay1000')
def _(k):
    w, h, d = 1.3, .68, .34
    b = Rear(k, d / 2)
    b.door(-.575, .585, .105, .465, 'leather_green', pin='chrome')
    Rear(k, .16).eyepiece(0, h + .05, .21, .14, .05, .025, rim=.03)
    b.text(0, .555, 'ASAHEE OPT. CO.', .036, 'black', 'wide')
    b.screw(-.57, .56)
    b.screw(.57, .56)
    # It belongs to the school, and the school has a label printer.
    b.panel(.04, .34, .74, .085, 'red', .005, .008, -3, .012, .002)
    b.text(.04, .34, 'ART ROOM 2 - HANDS OFF', .046, 'ink', 'wide', .0175, turn=-3, spacing=.95)
    b.panel(-.34, .19, .22, .1, 'print_white', .004, .008, 5, .012, .002)
    b.text(-.34, .19, 'gr. 9b', .062, 'blue', 'script', .0165, turn=5)


@back('ohem1')
def _(k):
    w, h, d = 1.12, .6, .3
    b = Rear(k, d / 2)
    b.door(-.49, .5, .085, .425)
    Rear(k, .14).eyepiece(0, h + .035, .2, .13, .05, .02, rim=.028)
    b.text(-.33, .52, 'OLUMPUS OPTICAL', .03, 'ink', 'wide', spacing=.92)
    b.text(.37, .52, 'M-SYSTEMM', .032, 'ink', 'wide', spacing=.92)
    # No frame for the film's name, so everybody uses tape.
    b.panel(-.02, .28, .5, .12, 'tape', .004, .004, 2, .012, .001)
    b.text(-.02, .28, 'Tri-Ex 400!', .082, 'black', 'script', .0165, turn=2)
    b.thumb(.4, .33, .1, .15, 'black', 3)


@back('eff3')
def _(k):
    d = .34
    # the motor: battery hatch, its lock and two lamps
    m = Rear(k, d / 2)
    m.panel(-.17, .135, .74, .17, 'black', .01, .03)
    m.jack(-.44, .135, .055, 'satin', core='graphite', t=.016, o=.01)
    m.rect(-.44, .135, .07, .012, 'black', .0158)
    m.text(-.11, .135, 'MD-4eva', .06, 'ink', 'wide', .0105)
    m.disc(.3, .165, .016, 'led_red', .002, 12)
    m.disc(.36, .165, .016, 'led_red', .002, 12)
    m.text(.33, .115, 'BATT', .03)
    m.screw(.52, .22)
    m.screw(.52, .05)
    k.xf = k.xf @ Matrix.Translation((0, 0, .27))
    b = Rear(k, d / 2)
    b.door(-.56, .565, .075, .425)
    b.memo(0, .25, .34, .23, 'green', '100', 'FUDGI', 'ink', 'blue')
    e = Rear(k, .16)
    e.panel(0, .69, .32, .2, 'black_soft', .012, .03)
    e.porthole(0, .69, .078, .05, 'rubber', .02)
    e.disc(.125, .74, .014, 'red', .013, 10)
    b.text(-.42, .52, 'F3 1980', .04, 'ink')
    b.text(.43, .52, 'NIPPONISH', .032, 'ink', 'wide')


@back('six7')
def _(k):
    w, h, d = 1.44, .84, .44
    b = Rear(k, d / 2)
    b.door(-.63, .64, .11, .655, trim='satin', pin='chrome')
    b.panel(-.0, .39, .5, .34, 'black', .006, .03, o=.012)
    b.text(0, .43, '6x7ish', .1, 'ink', 'wide', .0185)
    b.text(0, .32, '120 / 220', .06, 'yellow', 'wide', .0185)
    e = Rear(k, .23)
    e.panel(0, h + .1, .36, .22, 'black_soft', .012, .04)
    e.porthole(0, h + .1, .095, .06, 'rubber', .024)
    b.text(-.47, .755, 'ASAHEE PENTACKS', .034, 'ink', 'wide', spacing=.92)
    # the slider that opens it
    b.block(-.665, .4, .045, .15, .03, 'chrome', .01)
    b.thumb(.5, .5, .14, .2, 'black', 4)


@back('emm6')
def _(k):
    w, h, d = 1.3, .68, .29
    b = Rear(k, d / 2)
    # The flap in the back, with the film speed on it.
    b.rect(.02, .29, .72, .37, 'chrome', .001, .02)
    b.panel(.02, .285, .695, .35, 'leather', .012, .018, soft=.005)
    for s in (-1, 1):
        b._do(k.cyl, .016, .1, (-.02 - s * .2, .006, .468), 'chrome', 'X', .003, 10, None, 1)
    b.drum(.02, .285, .125, .02, 'chrome', .008, 32, .006)
    b.drum(.02, .285, .1, .024, 'black', .008, 28, .003)
    b.text(.02, .305, '400', .062, 'ink', 'sans', .0325)
    b.text(.02, .247, 'ISO', .032, 'red', 'wide', .0325)
    for i in range(9):
        a = math.radians(-40 + i * 32.5)
        b.rect(.02 + .083 * math.cos(a), .285 + .083 * math.sin(a), .018, .005, 'ink', .0328, 0, math.degrees(a))
    b.porthole(-.5, .6, .055, .03, 'chrome', .014)
    # two sockets, one for flash and one for bulbs
    for u, s, m in ((-.33, 'bolt', 'red'), (-.24, 'dot', 'black')):
        b.jack(u, .605, .02, 'chrome', t=.012)
        b.mark(u, .562, .03, s, m)
    b.text(.1, .6, 'LEEKA CAMERA', .042, 'black', 'wide')
    b.text(.1, .55, 'made in germanish', .032, 'black')


@back('tripp35')
def _(k):
    w, h, d = 1.2, .68, .3
    b = Rear(k, d / 2)
    b.door(-.52, .53, .1, .46)
    b.window(-.3, .595, .17, .1, 'window', 'black', .02, .02)
    b.text(.02, .6, 'OLUMPUS', .04, 'black', 'wide')
    b.text(.02, .55, 'made in japanish', .03, 'black')
    # It has been places.
    b.panel(-.27, .3, .34, .2, 'orange', .004, .1, 9, .012, .001)
    b.text(-.27, .3, 'RIO', .11, 'ink', 'wide', .0165, turn=9)
    b.panel(.13, .33, .28, .16, 'mint', .004, .012, -7, .012, .001)
    b.text(.13, .33, 'PARISH', .062, 'black', 'slab', .0165, turn=-7)
    b.flat(.35, .22, oval(.17, .17, 18), 'yellow', .014)
    b.text(.35, .22, 'OSLO', .05, 'red', 'wide', .0145, turn=12)
    b.panel(-.03, .185, .2, .1, 'blue', .004, .012, 4, .012, .001)
    b.text(-.03, .185, 'ULM', .066, 'ink', 'wide', .0165, turn=4)


@back('xpann')
def _(k):
    w, h, d = 1.68, .66, .3
    b = Rear(k, d / 2)
    b.door(-.74, .75, .1, .45)
    # which film, and at what speed
    b.window(-.6, .27, .08, .2, 'yellow', 'graphite', .014, .012, o=.012)
    b.rect(-.6, .27, .02, .1, 'black', .0172)
    b.window(-.56, .565, .2, .11, 'window', 'black', .024, .022)
    d2 = b.window(.22, .565, .24, .09, 'lcd', 'black', .012, .012)
    b.text(.22, .565, '1/125', .06, 'black', 'wide', d2 + .001)
    for u, s in ((.41, 'clock'), (.49, 'i'), (.57, 'bolt')):
        b.button(u, .565, .022, 'black', mark=s)
    b.text(-.15, .565, 'HASSLEBLAD', .04, 'ink', 'wide')
    b.thumb(.61, .3, .15, .22, 'rubber', 4)
    b.text(.05, .27, '24x36 | 24x65', .05, 'orange', 'wide', .0125)
    b.block(-.78, .3, .03, .13, .024, 'satin', .008)


@back('nikkonoss')
def _(k):
    w, h, d = 1.3, .74, .36
    b = Rear(k, d / 2)
    b.rect(.02, .31, 1.1, .5, 'black', .001, .09)
    b.panel(.02, .31, 1.07, .47, 'rubber', .02, .08, soft=.01)
    for i in range(5):
        b.block(-.41 + i * .046, .31, .024, .3, .014, 'black', .006, .02)
        b.block(.27 + i * .046, .31, .024, .3, .014, 'black', .006, .02)
    b.text(-.015, .36, 'Nikkonoss V', .078, 'ink', 'script', .0205)
    b.text(-.015, .26, '50 m deep', .05, 'orange', 'wide', .0205)
    # hinge at one side and a proper catch at the other
    b._do(k.cyl, .026, .3, (-.6, .01, .31), 'chrome', 'Z', .006, 14, None, 1)
    b.block(-.585, .31, .07, .2, .045, 'chrome', .015)
    b.block(-.585, .31, .04, .08, .056, 'black', .01)
    Rear(k, .14, x=.05).eyepiece(0, h + .07, .36, .15, .045, .05, rim=.035)
    b.screws(0, .31, .96, .37, .012, 'chrome', .02)


@back('mewtwo')
def _(k):
    w, h, d = 1.2, .66, .32
    b = Rear(k, d / 2)
    b.rect(-.05, .27, .86, .41, 'graphite', .001, .08)
    b.panel(-.05, .27, .845, .395, 'champagne', .014, .075, soft=.006)
    # which film it holds, and the date in the corner of every picture
    b.window(-.36, .27, .07, .19, 'yellow', 'black', .014, .011, .02, o=.014)
    b.rect(-.36, .27, .014, .1, 'black', .0192)
    b.text(.21, .13, "'97 7 14", .056, 'red', 'wide', .0145)
    b.window(-.16, .555, .14, .085, 'window', 'black', .02, .018)
    d2 = b.window(.18, .55, .2, .09, 'lcd', 'black', .012, .012)
    b.text(.16, .55, '36', .06, 'black', 'wide', d2 + .001)
    b.mark(.235, .55, .045, 'bolt', 'black', d2 + .001)
    for u, s in ((.46, 'bolt'), (.46, 'clock')):
        z = .36 if s == 'bolt' else .27
        b.button(u, z, .026, 'black', mark=s)
    b.disc(-.03, .555, .012, 'led_red', .002, 10)
    b.text(-.05, .37, 'ALL-WEATHERISH', .036, 'graphite', 'wide', .0145)


@back('seeem500')
def _(k):
    # the magazine: a leather door in a steel frame, with the end of a film box to say what is inside
    b = Rear(k, .68)
    b.rect(0, .39, .7, .58, 'chrome', .001, .05)
    b.panel(0, .39, .665, .545, 'leather', .012, .04, soft=.006)
    b.memo(0, .43, .3, .2, 'offwhite', '160', 'PORTRAISH', 'black', 'orange')
    b.text(0, .25, 'A12ish', .06, 'ink', 'wide', .0125)
    b.block(0, .69, .16, .04, .03, 'chrome', .01)
    b.jack(-.27, .19, .026, 'chrome', core='led_red', t=.012, o=.012)
    # its right side: how many are left, a flag that says ready, and the winding crank
    r = Rear(k, .41, turn=90)
    o = r.window(-.6, .58, .11, .08, 'black', 'chrome', .014, .012)
    r.text(-.6, .58, '12', .062, 'ink', 'wide', o + .001)
    r.window(-.45, .62, .045, .045, 'led_red', 'chrome', .01, .008)
    r.drum(-.53, .34, .1, .03, 'chrome', n=26)
    r.block(-.53, .34, .17, .03, .02, 'satin', .008, .03, 30)
    # and the left: the key that holds the film
    q = Rear(k, .41, turn=-90)
    q.drum(.53, .36, .14, .016, 'chrome', n=30)
    q.block(.53, .36, .2, .035, .03, 'satin', .01, .014, 0)
    # the hood's own catch
    Rear(k, .297, .98, 8).block(0, 0, .12, .05, .012, 'chrome', .006)


@back('brownee')
def _(k):
    w, h = .88, .94
    b = Rear(k, .51)
    b.rect(0, h / 2, w - .06, h - .06, 'satin', .001, .03)
    b.panel(0, h / 2, w - .1, h - .1, 'leather', .012, .025, soft=.006)
    # the red window that shows the number on the paper
    b.drum(0, .25, .105, .012, 'satin', .008, 28)
    o = b.tub(oval(.15, .15, 22), 0, .25, .03, .018, .014, 'black', 'glass_red', .012, .004)
    b.text(0, .25, '7', .075, 'ink', 'slab', o + .001)
    b.panel(0, .62, .5, .2, 'black', .006, .02, o=.012)
    b.text(0, .66, 'USE SIX-20ish', .052, 'gold', 'wide', .0185)
    b.text(0, .575, 'keep the sun behind you', .036, 'ink', 'sans', .0185)
    b.block(0, .905, .16, .06, .035, 'satin', .012)
    b.drum(0, .905, .02, .045, 'gold', n=14)
    for s in (-1, 1):
        b._do(k.cyl, .018, .12, (s * .26, .012, .03), 'satin', 'X', .004, 10, None, 1)


@back('superate')
def _(k):
    b = Rear(k, .5)
    b.panel(0, .74, .32, .52, 'leather', .012, .03, soft=.006)
    o = b.window(0, .9, .22, .11, 'offwhite', 'satin', .014, .014, o=.012)
    b.text(0, .9, '50 ft', .055, 'red', 'wide', o + .001)
    b.drum(-.065, .74, .042, .022, 'satin', .01, 18)
    b.rect(-.065, .74, .06, .012, 'black', .033)
    b.disc(.08, .765, .017, 'led_red', .014, 12)
    b.text(.08, .715, 'BATT', .03, 'ink', o=.0125)
    b.text(0, .585, 'KODAKK', .055, 'yellow', 'wide', .0125, spacing=.9)
    b.screws(0, .74, .34, .58, .012)
    Rear(k, .5).porthole(0, 1.155, .066, .02, 'rubber', .018)
    # the strap for the wrist
    k.torus(.026, .008, (.15, .5, .47), 'chrome', 'Z', 14, 6)
    cord(k, [(.15, .52, .47), (.19, .57, .38), (.2, .57, .24), (.17, .56, .16), (.13, .55, .24), (.13, .54, .38), (.15, .52, .47)], .013, 'red', 6, 4)


# --------------------------------------------------------------- instant cameras and toys

@back('instacks')
def _(k):
    b = Rear(k, .22)
    b.rect(0, .42, .74, .56, 'white', .001, .1)
    b.panel(0, .42, .71, .53, 'pink', .022, .09, soft=.01)
    # how to see whether there is film, and how much
    b.window(-.2, .46, .08, .19, 'yellow', 'white', .014, .012, .03, o=.022)
    b.rect(-.2, .46, .02, .1, 'black', .0272)
    o = b.window(.19, .25, .14, .09, 'black', 'white', .014, .014, .03, o=.022)
    b.text(.19, .25, '10', .06, 'ink', 'wide', o + .001)
    b.text(.06, .5, 'smile!', .13, 'white', 'script', .0225, turn=-6)
    b.panel(-.33, .43, .05, .2, 'white', .036, .02)
    b.eyepiece(.2, .765, .17, .11, .035, .05, 'white', .024)


@back('soffort')
def _(k):
    w, h, d = 1.14, .86, .36
    b = Rear(k, d / 2)
    b.rect(-.03, .5, .74, .4, 'black', .001, .06)
    b.panel(-.03, .5, .72, .38, 'mint', .016, .055, soft=.007)
    b.window(-.27, .49, .075, .18, 'yellow', 'white', .014, .011, .024, o=.016)
    b.rect(-.27, .49, .018, .1, 'black', .0212)
    b.text(.07, .5, 'Leeka', .13, 'white', 'script', .0165)
    b.eyepiece(-.06, .775, .17, .1, .03, .045, 'black_soft', .022)
    b.block(.38, .5, .035, .16, .03, 'white', .012)
    # its display, with two buttons on either side
    o = b.window(0, .2, .3, .13, 'lcd', 'black', .012, .014)
    b.text(-.05, .2, '10', .085, 'black', 'wide', o + .001)
    b.mark(.075, .2, .07, 'bolt', 'black', o + .001)
    for u, s in ((-.33, 'dot'), (-.24, 'lines'), (.24, 'clock'), (.33, 'bolt')):
        b.button(u, .2, .032, 'white', mark=s, ink='red' if s == 'dot' else 'black')
    b.disc(-.17, .775, .014, 'signal_green', .002, 10)


@back('onestepp')
def _(k):
    b = Rear(k, .36)
    # eyepiece on the right, behind its window, and the pictures left on the left
    b.eyepiece(.33, .575, .2, .15, .05, .035, 'black', .03)
    b.panel(-.3, .575, .24, .13, 'black', .01, .02)
    o = b.window(-.3, .575, .14, .09, 'offwhite', 'black_soft', .012, .012, o=.01)
    b.text(-.3, .575, '10', .066, 'black', 'wide', o + .001)
    b.rect(0, .43, .94, .008, 'grey')
    b.panel(0, .265, .82, .22, 'offwhite', .01, .03)
    b.text(0, .3, 'Polaroyd Land Camerish', .058, 'black', o=.0105)
    b.text(0, .225, 'hold still, then shake it anyway', .036, 'grey', o=.0105)
    for s in (-1, 1):
        b.panel(s * .47, .36, .03, .34, 'offwhite', .012, .012)
        k.torus(.036, .01, (s * .525, .22, .58), 'chrome', 'X', 16, 6)
    b.slots(0, .1, .5, .04, 2, 'grey')


@back('sxseventea')
def _(k):
    # the counter at the end of the base, and brass for the strap
    b = Rear(k, .5)
    b.panel(0, .09, .8, .1, 'black', .008, .02)
    o = b.window(.27, .09, .13, .076, 'offwhite', 'chrome', .012, .011, o=.008)
    b.text(.27, .09, '10', .054, 'black', 'wide', o + .001)
    b.text(-.12, .09, 'POLAROYD LAND CAMERISH', .034, 'ink', 'wide', .0085, spacing=.92)
    b.screws(0, .09, .88, .09, .011)
    Rear(k, .19).eyepiece(0, .77, .19, .1, .03, .02, 'rubber', .024)
    s = Rear(k, .27, .43, 38)
    s.rect(0, .03, .012, .4, 'satin', .034)
    b2 = Rear(k, .36, .2)
    b2.block(0, .0, .26, .035, .05, 'chrome', .012)
    for t in (-1, 1):
        k.torus(.034, .009, (t * .5, .4, .1), 'chrome', 'X', 16, 6)


@back('twentybye')
def _(k):
    # The film goes through a mill at the back: two great rolls behind doors, and rollers that squeeze the picture out below.
    b = Rear(k, .57)
    b.panel(0, .76, .9, .54, 'black_soft', .05, .04, soft=.012)
    for s in (-1, 1):
        b.panel(s * .215, .735, .4, .41, 'black', .014, .025, o=.05)
        for z in (.62, .9):
            b._do(k.cyl, .016, .09, (-s * .425, .07, z), 'gold', 'Z', .003, 10, None, 1)
        b.block(s * .045, .76, .024, .15, .035, 'gold', .008, .062)
    b.text(-.215, .87, 'NEGATIVE', .046, 'gold', 'wide', .0645, spacing=.92)
    b.text(.215, .87, 'POSITIVE', .046, 'gold', 'wide', .0645, spacing=.92)
    for s, m in ((-1, 'film'), (1, 'print_white')):
        b.tub(oval(.17, .17, 24), s * .23, .7, .022, .014, .012, 'gold', m, .062, .004)
    b.block(0, .3, .94, .26, .1, 'graphite', .03)
    for z, m in ((.36, 'chrome'), (.255, 'satin')):
        b._do(k.cyl, .05, .74, (0, .105, z), m, 'X', .008, 22, None, 1)
    for s in (-1, 1):
        b.block(s * .4, .305, .06, .2, .16, 'black', .015)
        b.drum(s * .4, .36, .024, .012, 'gold', .16, 14)
    # what comes out: a print as wide as a table
    pts = [(.09, .2), (.14, .12), (.2, .05), (.3, .02)]
    for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
        a = Vector((0, y1 - y0, z1 - z0))
        keep = k.xf
        k.xf = keep @ Matrix.Translation((0, .57 + (y0 + y1) / 2, (z0 + z1) / 2)) @ Matrix.Rotation(math.atan2(z1 - z0, y1 - y0), 4, 'X')
        k.box((.62, a.length + .004, .01), (0, 0, 0), 'print_white', 0, 1)
        k.box((.54, a.length + .004, .004), (0, 0, .006), 'print_photo' if y0 < .15 else 'print_sun', 0, 1)
        k.xf = keep
    # above the doors, on the panel they are hung in
    top = Rear(k, .62)
    top.button(-.36, .983, .024, 'red')
    top.button(-.29, .983, .024, 'green')
    top.text(.12, .985, 'Polaroyd', .065, 'ink')
    b.screws(0, .52, .98, .98, .018, 'gold')


@back('funsavior')
def _(k):
    f = .191
    b = Rear(k, f)
    Rear(k, .18).window(0, .645, .17, .085, 'window', 'black_soft', .02, .02)
    # how it works, for people who don't read
    b.panel(-.27, .37, .56, .26, 'offwhite', .004, .02, soft=.001)
    for i, (n, w) in enumerate((('1', 'WIND'), ('2', 'AIM'), ('3', 'CLICK'))):
        u = -.45 + i * .18
        b.disc(u, .425, .044, 'red', .005, 18)
        b.text(u, .425, n, .062, 'ink', 'slab', .0056)
        b.text(u, .335, w, .042, 'black', 'wide', .0045, spacing=.88)
    b.text(-.27, .272, 'then wait two weeks', .042, 'red', 'script', .0045)
    b.panel(.27, .34, .26, .16, 'print_white', .004, .008, soft=.001)
    b.bars(.27, .355, .21, .1, .005)
    b.text(.27, .283, '0 27 24 3', .024, 'black', o=.0045)
    b.text(.26, .485, 'KODAKK', .075, 'red', 'wide', .0005, spacing=.9)
    Rear(k, .195).text(0, .135, '27 EXPOSURES 400ish', .068, 'yellow', 'slab', .0005)


@back('quiksnapp')
def _(k):
    w, h, d = 1.22, .7, .34
    b = Rear(k, d / 2)
    b.window(-.13, .61, .15, .085, 'window', 'black', .02, .02)
    b.panel(-.23, .47, .48, .15, 'print_white', .004, .02, soft=.001)
    for i, s in enumerate(('1', '2', '3')):
        u = -.39 + i * .16
        b.disc(u, .47, .05, ('blue', 'green', 'red')[i], .005, 18)
        b.text(u, .47, s, .07, 'ink', 'slab', .0056)
        if i < 2:
            b.mark(u + .08, .47, .032, 'play', 'black', .005)
    b.text(.28, .47, 'Snapp!', .13, 'yellow', 'slab', .0005, turn=6)
    lo = Rear(k, .183)
    lo.panel(.38, .185, .25, .13, 'print_white', .004, .008, soft=.001)
    lo.bars(.38, .185, .2, .09, .005, seed=2)
    lo.text(-.28, .19, 'FUDGIFILM 400', .07, 'ink', 'wide', .0005, spacing=.92)


@back('karousel')
def _(k):
    # the end with the plugs: switch, lamp, remote control and a long flex
    b = Rear(k, .5)
    b.panel(0, .25, .96, .24, 'black', .01, .025)
    b.drum(-.32, .27, .07, .03, 'chrome', .008, 26)
    b.block(-.32, .27, .024, .12, .022, 'black_soft', .008, .036, 40)
    for a, s in ((130, 'OFF'), (90, 'FAN'), (50, 'LO'), (15, 'HI')):
        r = .12
        b.text(-.32 + r * 1.12 * math.cos(math.radians(a)), .27 + r * .7 * math.sin(math.radians(a)), s, .026, 'ink', o=.0105)
    b.jack(-.06, .26, .05, 'chrome', 5, t=.022, o=.01)
    b.text(-.06, .175, 'REMOTE', .03, 'ink', 'wide', .0105)
    b.jack(.11, .26, .03, 'satin', core='red', t=.02, o=.01)
    b.text(.11, .175, 'FUSE', .03, 'ink', 'wide', .0105)
    b.slots(.33, .26, .22, .15, 6, 'satin', .0108, True)
    b.text(.1, .105, 'KODAKK  120 V  500 W  HOT!', .036, 'black', 'wide', .001, spacing=.95)
    b.drum(-.43, .105, .03, .03, 'black', n=14)
    cord(k, [(.43, .52, .105), (.43, .62, .08), (.36, .7, .035), (.14, .72, .03), (-.1, .66, .03)], .02, 'rubber')
    plug(k, -.11, .656, .03, 195, 'mains')
    b.screws(0, .25, .9, .19, .012, o=.01)


# --------------------------------------------------------------- digital cameras with a mirror

@back('eoz5dee')
def _(k):
    w, h, d = 1.36, .78, .36
    b = Rear(k, d / 2)
    Rear(k, .17).eyepiece(0, h + .07, .36, .2, .085, .05, rim=.045)
    b.screen(-.17, .375, .62, .42, 'cat')
    for i, s in enumerate(('lines', 'grid', 'i', 'play', 'bin')):
        b.button(-.59, .58 - i * .105, .026, mark=s, ink='lcd_sky' if s in ('play', 'bin') else 'ink')
    b.wheel(.42, .27, .15)
    b.stick(.3, .53, .026)
    for u, s in ((.4, 'AF'), (.5, None), (.6, None)):
        b.button(u, .685, .028)
        if s:
            b.text(u, .685, s, .032, 'ink', o=.0145)
    b.mark(.5, .685, .036, 'star', 'ink', .0155)
    b.mark(.6, .685, .03, 'grid', 'ink', .0155)
    b.button(.265, .685, .026, 'graphite', mark='dot', ink='led_red')
    b.thumb(.53, .53, .16, .17)
    b.block(.42, .07, .15, .035, .022, 'graphite', .01)
    b.text(.33, .07, 'ON', .026, 'ink')
    b.text(-.17, .685, 'EOZ 5Dee', .052, 'ink', 'slab')
    ports(k, w / 2, .38, .4)


@back('wundx')
def _(k):
    w, h, d = 1.34, 1.1, .38
    b = Rear(k, d / 2)
    Rear(k, .18).eyepiece(0, h + .07, .38, .21, .095, .05, rim=.045)
    b.screen(-.17, .68, .66, .44, 'runner')
    # the second display, for what the files are called
    o = b.window(-.17, .19, .52, .11, 'lcd', 'black', .014, .014)
    b.text(-.17, .19, 'RAW+L  25600ish', .05, 'black', 'wide', o + .001, spacing=.9)
    for i, s in enumerate(('play', 'plus', 'bin', 'dot')):
        b.button(-.38 + i * .14, .36, .028, mark=s, ink='led_red' if s == 'dot' else 'lcd_sky')
    for u, s in ((-.48, 'lines'), (-.36, 'i')):
        b.button(u, .99, .027, mark=s)
    b.wheel(.42, .56, .145)
    # one of everything for each way up
    for z0, z1 in ((.8, .985), (.3, .12)):
        b.stick(.3, z0, .025, 'red' if z0 < .5 else 'graphite')
        for i, (u, s) in enumerate(((.35, None), (.46, 'star'), (.57, 'grid'))):
            b.button(u, z1, .028, mark=s)
        b.text(.35, z1, 'AF', .032, 'ink', o=.0145)
    b.thumb(.54, .81, .15, .19, ribs=3)
    b.thumb(.55, .255, .13, .11)
    b.rect(0, .43, 1.2, .007, 'black')
    ports(k, w / 2 + .006, .68, .46, words=('LAN', 'USB', 'HDMI'))


@back('six45')
def _(k):
    w, h, d = 1.2, .92, .56
    b = Rear(k, d / 2)
    Rear(k, .26).eyepiece(0, h + .11, .32, .2, .085, .05, rim=.042)
    b.screen(-.14, .43, .62, .42, 'peak', t=.04)
    for u, s in ((-.46, 'play'), (-.35, 'bin')):
        b.button(u, .8, .028, mark=s, ink='lcd_sky')
    b.pad(.4, .43, .088)
    b.top_wheel(.46, .86)
    b.button(.32, .77, .03)
    b.text(.32, .77, 'AF', .034, 'ink', o=.0145)
    b.button(.3, .6, .026, 'green')
    b.button(.33, .22, .028, mark='lines')
    b.button(.46, .22, .028, mark='i')
    b.thumb(.5, .66, .13, .17)
    b.text(-.14, .11, 'PENTACKS 645 Zee', .046, 'ink', 'wide', spacing=.92)
    ports(k, w / 2, .5, .36)


# --------------------------------------------------------------- digital cameras without one

@back('eozarr5')
def _(k):
    w, h, d = 1.22, .72, .3
    b = Rear(k, d / 2)
    Rear(k, .14).eyepiece(0, h + .045, .3, .165, .08, .045, rim=.038)
    b.screen(-.17, .33, .58, .39, 'bird', flip=True)
    b.button(-.48, .63, .024, mark='lines')
    b.button(-.37, .63, .024, mark='star')
    for u, s in ((.31, None), (.42, 'star'), (.52, 'grid')):
        b.button(u, .635, .026, mark=s)
    b.text(.31, .635, 'AF', .03, 'ink', o=.0145)
    b.stick(.29, .5, .024)
    b.wheel(.42, .29, .11)
    b.button(.29, .39, .02, mark='i')
    b.button(.33, .11, .024, mark='play', ink='lcd_sky')
    b.button(.48, .11, .024, mark='bin', ink='lcd_sky')
    b.thumb(.49, .49, .13, .15)
    ports(k, w / 2, .36, .36, .12)


@back('zee9')
def _(k):
    w, h, d = 1.3, 1.0, .36
    b = Rear(k, d / 2)
    Rear(k, .17).eyepiece(0, h + .065, .34, .2, .1, .04, rim=.045)
    b.screen(-.15, .59, .64, .43, 'race', t=.044)
    for u, s in ((-.5, 'bin'), (-.39, 'star')):
        b.button(u, .9, .027, mark=s)
    for i, s in enumerate(('dot', 'lines', 'plus', 'grid')):
        b.button(-.39 + i * .16, .285, .028, mark=s)
    b.button(.27, .86, .024)
    b.stick(.33, .75, .027)
    b.button(.45, .86, .034)
    b.text(.45, .86, 'AF-ON', .02, 'ink', o=.0145)
    b.button(.29, .64, .024, mark='i')
    b.pad(.42, .565, .092)
    b.button(.35, .425, .025, mark='plus')
    b.button(.49, .425, .025, mark='minus')
    b.button(.35, .335, .025, mark='lines')
    b.button(.49, .335, .025, mark='play')
    # and again for shooting upright
    b.stick(.3, .17, .024)
    b.button(.41, .17, .03, 'yellow')
    b.thumb(.55, .73, .12, .2, ribs=3)
    b.thumb(.54, .16, .12, .12)
    b.top_wheel(.5, .955, .055)
    b.text(-.15, .16, 'Nikkon', .075, 'ink', 'wide', spacing=.92)
    ports(k, w / 2, .62, .5, words=('LAN', 'USB', 'HDMI'))


@back('coolpicks')
def _(k):
    w, h, d = 1.08, .7, .32
    b = Rear(k, d / 2)
    Rear(k, .15).eyepiece(0, h + .045, .27, .15, .065, .04, rim=.035)
    b.screen(-.15, .32, .52, .37, 'moon', flip=True)
    b.button(-.42, .61, .022, mark='grid')
    b.button(.23, .615, .024, mark='dot', ink='led_red')
    b.drum(.36, .53, .058, .016, 'graphite', n=22)
    b.drum(.36, .53, .026, .026, 'black', n=14)
    b.block(.4, .56, .05, .02, .022, 'satin', .006, 0, -38)
    b.pad(.36, .3, .08)
    b.button(.25, .42, .022, mark='play', ink='yellow')
    b.button(.28, .12, .022, mark='lines')
    b.button(.43, .12, .022, mark='bin')
    b.thumb(.46, .44, .1, .14)
    ports(k, w / 2, .36, .32, .12)


@back('rxhundo')
def _(k):
    w, h, d = 1.04, .58, .24
    b = Rear(k, d / 2)
    Rear(k, .095, x=.3).eyepiece(0, h + .085, .17, .105, .035, .02, 'black', .02)
    b.screen(-.12, .29, .64, .44, 'sunset')
    b.button(.43, .5, .02, 'graphite', mark='dot', ink='led_red')
    b.button(.33, .43, .022)
    b.text(.33, .43, 'Fn', .026, 'ink', o=.0145)
    b.button(.44, .4, .02, mark='lines')
    b.pad(.385, .27, .075, word='')
    b.button(.325, .12, .022, mark='play')
    b.button(.445, .12, .022, mark='bin')


@back('alfa7')
def _(k):
    w, h, d = 1.18, .68, .28
    b = Rear(k, d / 2)
    Rear(k, .14).eyepiece(0, h + .05, .28, .165, .085, .035, rim=.038)
    b.screen(-.16, .325, .58, .39, 'portrait', t=.036)
    b.button(-.47, .605, .024, mark='lines')
    b.button(-.36, .605, .024, mark='star')
    b.button(.22, .605, .022, 'graphite', mark='dot', ink='led_red')
    b.button(.33, .6, .027)
    b.text(.33, .6, 'AF', .031, 'ink', o=.0145)
    b.button(.43, .575, .022)
    b.stick(.29, .485, .024, 'orange')
    b.button(.27, .385, .023)
    b.text(.27, .385, 'Fn', .021, 'ink', o=.0145)
    b.pad(.4, .3, .082, word='')
    b.button(.31, .125, .023, mark='play')
    b.button(.47, .125, .023, mark='bin')
    b.top_wheel(.48, .645, .05, .11)
    b.thumb(.5, .46, .1, .15)
    ports(k, w / 2, .36, .36, .11)


@back('fxtree')
def _(k):
    w, h, d = 1.18, .68, .34
    b = Rear(k, d / 2)
    b.screen(-.15, .32, .6, .4, 'film', flip=True)
    b.panel(-.33, .61, .36, .07, 'black', .008, .02)
    b.text(-.33, .61, 'CINEMA LYNE', .04, 'ink', 'wide', .0085, spacing=.92)
    # the lamp that tells everybody behind that it is running
    b.block(-.03, .61, .1, .045, .022, 'led_red', .01)
    for u, s in ((.29, 'lines'), (.4, 'dot'), (.51, 'grid')):
        b.button(u, .6, .026, 'black', mark=s, ink='led_red' if s == 'dot' else 'ink')
    b.stick(.29, .48, .024, 'black')
    b.pad(.41, .31, .085, 'black', 'black_soft', '')
    b.button(.31, .12, .024, 'black', mark='play')
    b.button(.48, .12, .024, 'black', mark='bin')
    b.thumb(.5, .47, .11, .13, 'black')
    # sound: two levels and the switches for them, on the handle
    x = Rear(k, .15, x=.5)
    x.panel(0, h + .22, .17, .17, 'black', .01, .02)
    for i, u in enumerate((-.04, .04)):
        x.drum(u, h + .25, .027, .026, 'satin', .008, 14)
        x.rect(u, h + .262, .007, .022, 'black', .035)
        x.text(u, h + .185, str(i + 1), .034, 'ink', o=.0105)
    # air
    r = Rear(k, w / 2, turn=90)
    r.slots(-.02, .34, .16, .3, 6, 'black', .002)


@back('x100vee')
def _(k):
    w, h, d = 1.2, .64, .3
    b = Rear(k, d / 2)
    b.screen(-.12, .27, .54, .34, 'street', t=.014)
    b.eyepiece(-.42, .555, .2, .115, .03, .03, 'black', .026)
    b.button(-.25, .55, .02, 'satin')
    b.button(-.18, .55, .02, 'satin')
    b.text(.12, .575, 'FUDGIFILM', .034, 'black', 'wide', spacing=.95)
    b.text(.12, .53, 'made in japanish', .026, 'black')
    b.button(.36, .55, .024, 'satin')
    b.top_wheel(.48, .53, .05, .12, 'satin')
    b.stick(.28, .4, .023, 'black')
    for i, s in enumerate(('lines', 'play', 'grid')):
        b.button(.28, .31 - i * .085, .025, 'black', mark=s)
    b.thumb(.46, .3, .13, .24, 'leather_brown')
    b.button(.46, .395, .02, 'black', .028)


@back('geefx')
def _(k):
    w, h, d = 1.42, .86, .44
    b = Rear(k, d / 2)
    e = Rear(k, .28, h + .3, -10)
    e.eyepiece(0, -.012, .3, .145, .07, .04, rim=.034)
    b.screen(-.15, .57, .66, .42, 'city', t=.04)
    # the strip below it that never sleeps
    o = b.window(-.15, .215, .66, .13, 'black', 'black', .012, .014)
    b.text(-.31, .215, '1/250', .058, 'lcd_white', 'wide', o + .001, spacing=.9)
    b.text(-.07, .215, 'F5.6', .058, 'lcd_white', 'wide', o + .001, spacing=.9)
    b.text(.095, .215, '100', .058, 'green', 'wide', o + .001, spacing=.9)
    for z, s in ((.72, 'play'), (.62, 'bin')):
        b.button(-.6, z, .027, mark=s, ink='lcd_sky')
    b.button(.33, .77, .03)
    b.text(.33, .77, 'AF', .034, 'ink', o=.0145)
    b.button(.45, .77, .026, 'graphite', mark='star')
    b.stick(.33, .63, .027)
    for i, s in enumerate(('lines', 'grid', 'i')):
        b.button(.33, .5 - i * .1, .028, 'graphite', mark=s)
    b.stick(.33, .17, .025)
    b.button(.45, .14, .028)
    b.thumb(.55, .6, .15, .24, ribs=4)
    b.thumb(.57, .24, .13, .14)
    b.top_wheel(.55, .815, .055, .13)
    ports(k, w / 2, .5, .42, words=('LAN', 'USB', 'HDMI'))


@back('queue2')
def _(k):
    w, h, d = 1.2, .62, .28
    b = Rear(k, d / 2)
    b.screen(-.1, .265, .54, .35, 'flower', t=.014)
    b.eyepiece(-.38, .545, .19, .095, .025, .03, 'black_soft', .022)
    b.text(.02, .55, 'LEEKA CAMERA', .036, 'ink', 'wide')
    b.button(-.24, .545, .018, 'graphite')
    # three buttons and a ring, and nothing to explain
    for i, s in enumerate(('PLAY', 'FN', 'MENU')):
        b.button(.26, .38 - i * .11, .026)
        b.text(.26, .335 - i * .11, s, .02, 'ink', o=-.007)
    b.pad(.41, .27, .07, word='')
    b.thumb(.44, .43, .13, .07, 'black')
    b.top_wheel(.42, .565, .045, .1, 'black_soft')


@back('x2dee')
def _(k):
    w, h, d = 1.28, .76, .34
    b = Rear(k, d / 2)
    Rear(k, .18).eyepiece(0, h + .055, .36, .17, .07, .05, rim=.04)
    b.screen(-.14, .375, .74, .5, 'tree', t=.036)
    # as few buttons as they could get away with, in one neat row
    for i, s in enumerate(('lines', 'play', 'star', 'grid')):
        b.button(.34, .55 - i * .115, .03, 'black', mark=s)
    b.top_wheel(.5, .72, .05, .13, 'black')
    b.thumb(.5, .46, .13, .26, 'black_soft')
    b.button(.49, .22, .026, 'orange')
    b.text(-.14, .06, 'HANDMADE IN SWEDENISH', .034, 'ink', 'wide', spacing=.95)
    ports(k, w / 2, .38, .3, words=('USB',))


@back('tuff')
def _(k):
    w, h, d = 1.14, .7, .3
    b = Rear(k, d / 2)
    b.panel(-.0, .33, 1.0, .53, 'black', .016, .07, soft=.007)
    p = Rear(k, d / 2 + .016)
    p.screen(-.15, .335, .56, .4, 'fish')
    p.button(.27, .52, .024, 'graphite', mark='dot', ink='led_red')
    p.pad(.36, .3, .078)
    p.button(.29, .43, .02, mark='play')
    p.button(.29, .15, .024, mark='lines')
    p.button(.42, .15, .024, mark='i')
    # something to hold on to with a wet glove
    for i in range(3):
        for j in range(3):
            p.drum(.37 + i * .036, .44 + j * .034, .011, .012, 'red', n=8, bevel=.004)
    b.text(-.16, .635, 'TUFF ENOUGH', .04, 'ink', 'wide')
    b.screws(0, .33, .93, .46, .012, 'chrome', .016)
    # the lock on the hatch
    s = Rear(k, w / 2 + .022, turn=90)
    s.block(0, .33, .1, .2, .014, 'black_soft', .01)
    s.block(0, .28, .04, .05, .026, 'yellow', .008)


# --------------------------------------------------------------- action and film sets

@back('zero12')
def _(k):
    w, h, d, z = .94, .66, .36, .37
    b = Rear(k, d / 2)
    b.rect(0, z, .82, .55, 'black', .001, .05)
    d2 = b.screen(0, z, .72, .45, 'wave', t=.016, m='black')
    b.rect(-.24, z + .165, .16, .05, 'lcd_dark', d2 + .02, .01)
    b.disc(-.295, z + .165, .014, 'led_red', d2 + .021, 10)
    b.text(-.225, z + .165, '0:47', .038, 'lcd_white', o=d2 + .021)
    b.text(.22, z + .165, '5.3Kay', .045, 'lcd_dark', 'wide', d2 + .001, spacing=.92)
    b.disc(.3, .665, .013, 'led_red', .002, 10)
    for i in range(4):
        b.disc(-.32 + i * .025, .665, .006, 'grey', .002, 6)
    # the hatch with the battery behind it
    s = Rear(k, w / 2, turn=-90)
    s.panel(0, z, .24, .46, 'black', .01, .04)
    s.block(0, z - .16, .12, .03, .02, 'graphite', .008)
    s.text(0, z + .02, 'GoBro', .06, 'grey', o=.0105)


@back('maxx')
def _(k):
    w, h, d = .92, .94, .34
    b = Rear(k, d / 2)
    b.drum(-.14, .66, .27, .015, 'black', n=40)
    b.panel(0, .25, .74, .28, 'black', .012, .04)
    for i in range(9):
        b.block(-.28 + i * .07, .25, .034, .2, .012, 'graphite', .006, .012)
    b.text(.26, .5, 'MAXX', .075, 'ink', 'wide')
    b.text(.27, .43, '360 both ways', .032, 'led_blue')
    b.disc(.36, .83, .014, 'led_red', .002, 10)
    for i in range(3):
        for j in range(3):
            b.disc(.22 + i * .028, .8 + j * .028, .007, 'grey', .002, 6)


def cell(k, b, u, z, w, h, t, name, on=4, m='black_soft'):
    """A battery with its label, lamps and catch."""
    b.block(u, z, w, h, t, m, .022, seg=2)
    b.panel(u, z + h * .12, w * .78, h * .36, 'graphite', .004, .012, o=t, soft=.001)
    b.text(u, z + h * .17, name, w * .24, 'ink', 'wide', t + .0045, spacing=.9)
    b.text(u, z + h * .03, '14.4 V  98 Wh', w * .1, 'ink', o=t + .0045)
    b.leds(u, z - h * .16, 5, on, w * .14, w=w * .09, h=.016, o=t + .001)
    b.block(u, z - h * .36, w * .4, h * .1, .016, 'red', .008, t)


@back('komoodo')
def _(k):
    # two batteries side by side, and every socket the maker could think of
    b = Rear(k, .43)
    b.panel(0, .4, .74, .74, 'black', .012, .03)
    b.block(0, .455, .66, .55, .03, 'black_soft', .012)
    for s in (-1, 1):
        cell(k, Rear(k, .45), s * .163, .455, .3, .5, .15, 'BP-ish', 4 if s < 0 else 2)
    for u, s in ((-.27, 'SDI'), (-.13, 'DC IN'), (.02, 'EXT')):
        b.jack(u, .11, .036, 'chrome' if s == 'SDI' else 'satin', 0 if s == 'SDI' else 4, t=.034, o=.012)
        b.text(u, .058, s, .024, 'ink', o=.0125)
    b.socket(.17, .11, o=.012)
    b.disc(.27, .11, .014, 'signal_green', .0135, 10)
    b.text(.27, .072, 'PWR', .022, 'ink', o=.0125)
    b.screws(0, .4, .68, .7, .014, o=.012)


@back('vrapture')
def _(k):
    # the wedge plate and the brick on it
    b = Rear(k, .72)
    b.panel(0, .57, .5, .3, 'graphite', .006, .02)
    b.text(0, .64, 'REDD', .12, 'red', 'wide', .0065)
    b.text(0, .53, 'BRICK 155 Wh', .044, 'ink', 'wide', .0065, spacing=.92)
    b.leds(0, .46, 6, 5, .064, w=.044, h=.022, o=.0075)
    b.flat(0, .29, [(-.13, .07), (.13, .07), (.05, -.07), (-.05, -.07)], 'satin', .001)
    b.text(0, .305, 'V', .08, 'black', 'wide', .0015)
    b.block(.22, .24, .07, .1, .02, 'red', .01)
    b.socket(-.2, .22, .08, .05)
    b.screws(0, .46, .52, .58, .014)
    # the strips of the body that still show
    p = Rear(k, .5)
    for i, s in enumerate(('SDI', 'SDI', 'GEN')):
        p.jack(-.365, .72 - i * .15, .036, 'chrome', t=.06)
        p.text(-.365, .665 - i * .15, s, .022, 'ink')
    for i, (s, c) in enumerate((('DC', 4), ('AUX', 5), ('XLR', 3))):
        p.jack(.365, .72 - i * .15, .036, 'satin', c, t=.03)
        p.text(.365, .665 - i * .15, s, .022, 'ink')
    p.button(-.365, .24, .03, 'red')
    p.slots(.365, .2, .07, .16, 4, 'graphite')
    cord(k, [(.365, .55, .72), (.42, .64, .78), (.42, .56, .98), (.3, .34, 1.12), (.16, .16, 1.13)], .013, 'rubber', 6, 4)


# --------------------------------------------------------------- webcams

@back('see920')
def _(k):
    b, z = Rear(k, .17), .46
    for s in (-1, 1):
        b.slots(s * .47, z, .3, .2, 5, 'graphite')
    b.panel(0, z + .055, .42, .16, 'graphite', .008, .07)
    b.text(0, z + .075, 'Loggitek', .07, 'ink', o=.0085)
    b.text(0, z + .015, 'V-U0028ish', .03, 'grey', o=.0085)
    # where the lead comes out
    b.drum(.2, z - .16, .034, .05, 'rubber', n=14)
    cord(k, [(-.2, .21, .3), (-.22, .34, .25), (-.3, .44, .09), (-.46, .46, .025), (-.6, .4, .022)], .02, 'rubber')
    plug(k, -.61, .395, .022, 212)


@back('bryo')
def _(k):
    b, z = Rear(k, .13), .42
    for s in (-1, 1):
        b.slots(s * .5, z, .42, .16, 4, 'black')
        b.screw(s * .72, z + .1, .014, 'satin')
    b.panel(0, z + .02, .36, .2, 'black', .008, .04)
    b.text(0, z + .07, 'BRYO', .062, 'ink', 'wide', .0085)
    b.socket(0, z - .025, .13, .046, o=.008)
    # plugged in, with a plug as long as they come
    b.block(0, z - .025, .1, .034, .09, 'graphite', .012)
    cord(k, [(0, .21, z - .025), (-.02, .32, z - .05), (-.12, .42, .2), (-.32, .47, .03), (-.56, .42, .024)], .019, 'rubber')
    plug(k, -.57, .417, .024, 192)
    b.disc(.72, z - .1, .012, 'led_blue', .002, 10)


@back('eyetoi')
def _(k):
    z = .61
    b = Rear(k, .27)
    b.flat(0, z, oval(.62, .46, 30), 'graphite', .002)
    b.panel(0, z + .04, .4, .17, 'silver_blue', .01, .06)
    b.text(0, z + .062, 'EyeToi', .085, 'black', 'script', .0105)
    b.text(0, z - .005, 'USB camerish', .032, 'black', o=.0105)
    b.slots(0, z - .125, .26, .07, 3, 'black', .003)
    b.disc(0, z + .165, .02, 'led_red', .0035, 12)
    b.drum(.0, z - .19, .036, .07, 'rubber', n=14)
    cord(k, [(0, .33, z - .19), (0, .42, z - .25), (-.06, .48, .2), (-.14, .55, .05), (-.26, .56, .024), (-.36, .5, .022)], .021, 'rubber')
    plug(k, -.37, .495, .022, 208)
    f = Rear(k, .3)
    f.panel(-.13, .075, .33, .07, 'black', .006, .02)
    f.text(-.13, .075, 'dance here', .038, 'ink', 'wide', .0065, spacing=.92)


@back('meetupp')
def _(k):
    b, z = Rear(k, .2), .37
    b.tub(box_of(.84, .27, .035), 0, z, .03, .016, .026, 'graphite', 'black', soft=.006)
    p = Rear(k, .204)
    p.socket(-.28, z - .03, .1, .04)
    p.socket(-.1, z - .03, .15, .05)
    p.jack(.08, z - .03, .03, 'satin', 1, t=.012)
    p.jack(.22, z - .03, .024, 'gold', t=.012)
    for u, s in ((-.28, 'USB'), (-.1, 'HDMI'), (.08, 'DC'), (.22, 'MIC')):
        p.text(u, z + .05, s, .034, 'ink', 'wide', .001, spacing=.9)
    p.disc(.33, z - .03, .012, 'signal_green', .002, 10)
    for s in (-1, 1):
        b.slots(s * .62, z, .28, .22, 6, 'graphite')
        b.jack(s * .44, z + .16, .02, 'satin', t=.006)
    for u, wide in ((-.28, .08), (-.1, .12)):
        p.block(u, z - .03, wide, .034, .06, 'graphite', .01)
    cord(k, [(.28, .25, z - .03), (.27, .36, z - .05), (.18, .44, .1), (-.04, .47, .028), (-.3, .43, .026)], .02, 'rubber')
    cord(k, [(.1, .25, z - .03), (.08, .34, z - .04), (-.04, .38, .1), (-.3, .37, .028), (-.56, .33, .026)], .023, 'rubber')
    plug(k, -.31, .428, .026, 188)
    plug(k, -.57, .328, .026, 188)


# --------------------------------------------------------------- drones

@back('miny4')
def _(k):
    b = Rear(k, .47, .185, 5)
    b.panel(0, .0, .3, .2, 'grey', .016, .03, soft=.006)
    b.text(0, .035, 'DJEye', .06, 'ink', 'wide', .0165, spacing=.92)
    b.leds(0, -.045, 4, 3, .046, w=.028, h=.014, o=.0175)
    for s in (-1, 1):
        b.block(s * .165, 0, .024, .1, .024, 'drone_dark', .008)
    b.socket(0, -.085, .07, .024, o=.016)


@back('mavick')
def _(k):
    b = Rear(k, .58, .2, 8)
    b.panel(0, .01, .4, .25, 'black_soft', .02, .035, soft=.008)
    # the button with its ring of lamps
    b.drum(0, .02, .062, .014, 'graphite', .018, 24)
    b.disc(0, .02, .03, 'satin', .0328, 16)
    for i in range(4):
        a = math.radians(225 - i * 90)
        b.rect(.047 * math.cos(a), .02 + .047 * math.sin(a), .022, .01, 'signal_green' if i < 3 else 'grey', .0332, 0, math.degrees(a) + 90)
    b.text(-.125, .02, '5000', .04, 'ink', 'wide', .0205, spacing=.9)
    b.text(.125, .02, 'mAhish', .034, 'ink', o=.0205)
    for s in (-1, 1):
        b.block(s * .215, .01, .024, .12, .026, 'orange', .008)
    b.slots(0, -.08, .26, .04, 2, 'black', .021)


@back('karmah')
def _(k):
    b = Rear(k, .37)
    b.panel(0, .1, .48, .13, 'black', .012, .03)
    b.text(-.08, .1, 'KARMAH', .06, 'ink', 'wide', .0125, spacing=.92)
    b.leds(.15, .1, 4, 3, .032, 'led_blue', .02, .034, .0135)
    # the battery slides in at the end, under a blue tab
    t = Rear(k, .56, .3)
    t.panel(0, 0, .2, .13, 'black', .014, .03)
    t.block(0, .0, .09, .035, .03, 'blue', .01)


@back('inspyre')
def _(k):
    b = Rear(k, .592, .175, 13)
    for s in (-1, 1):
        u = s * .103
        b.block(u, 0, .19, .25, .05, 'black_soft', .02)
        b.text(u, .07, 'TB51', .046, 'ink', 'wide', .0505, spacing=.92)
        b.drum(u, .0, .036, .008, 'graphite', .05, 18)
        b.disc(u, .0, .014, 'led_red', .0585, 10)
        b.leds(u, -.07, 4, 4 if s < 0 else 3, .036, w=.024, h=.014, o=.0515)
    b.block(0, .15, .3, .03, .03, 'orange', .01)


# --------------------------------------------------------------- giants and the ones without a maker

@back('sinnar')
def _(k):
    z = .74
    b = Rear(k, .618)
    # The world on the ground glass, upside down as always.
    picture(b, 0, z, .78, .78, 'peak', .002, flip=True, info=False)
    for i in range(1, 6):
        t = -.39 + .13 * i
        b.rect(t, z, .004, .78, 'black', .014)
        b.rect(0, z + t, .78, .004, 'black', .0146)
    f = Rear(k, .605)
    for s in (-1, 1):
        for t in (-1, 1):
            f.block(s * .43, z + t * .3, .05, .1, .024, 'chrome', .01)
            f.screw(s * .43, z + t * .3, .014, 'black', .024)
    # a level, and a sheet of film waiting in its holder
    f.block(-.2, z - .433, .2, .05, .02, 'satin', .01)
    f.rect(-.2, z - .433, .13, .024, 'signal_green', .021, .01)
    f.disc(-.19, z - .433, .009, 'ink', .022, 8)
    f.text(.18, z - .433, '8x10', .05, 'red', 'wide', .001)
    k.box((.1, .035, .84), (.5, .565, z), 'black', .01, 2)
    k.box((.06, .03, .3), (.56, .565, z), 'print_white', .008, 1)


@back('rolly')
def _(k):
    # the squares a camera reads the film speed from
    r, b0 = .34, .02

    def patch(a0, a1, z0, z1, m, o):
        n = max(2, round((a1 - a0) / 9))
        bm = bmesh.new()
        rows = [[bm.verts.new(((r + o) * -math.sin(math.radians(a0 + (a1 - a0) * i / n)), (r + o) * math.cos(math.radians(a0 + (a1 - a0) * i / n)), z)) for i in range(n + 1)] for z in (z0, z1)]
        for i in range(n):
            f = bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
            f.normal_update()
            if f.normal.dot(f.calc_center_median() * Vector((1, 1, 0))) < 0:
                f.normal_flip()
        import bpy
        me = bpy.data.meshes.new('part')
        bm.to_mesh(me)
        bm.free()
        me.materials.append(lib.mat(m))
        me.transform(k.xf)
        ob = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(ob)
        k.parts.append(ob)
    patch(-14, 62, .24, .6, 'black', .003)
    on = ('110101', '101100')
    for i in range(2):
        for j in range(6):
            if on[i][j] == '1':
                patch(-9 + i * 34, 23 + i * 34, .256 + j * .056, .306 + j * .056, 'chrome', .005)
    for i, q in enumerate((2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 2)):
        patch(74 + i * 3.6, 74 + i * 3.6 + q, .3, .56, 'black', .003)
    k.around('36', .15, r, b0 + .13, 'ink', 'wide', 152)


@back('durzt')
def _(k):
    z = .98
    # the lamp's end of the house: cap, centring screws and a flex to the mains
    b = Rear(k, .78, z + .06)
    b.drum(0, 0, .2, .03, 'black', n=36)
    b.drum(0, 0, .12, .03, 'graphite', .028, 28)
    b.text(0, .0, 'HOT', .08, 'red', 'wide', .0585)
    for i in range(3):
        a = math.radians(90 + i * 120)
        b.drum(.16 * math.cos(a), .16 * math.sin(a), .026, .03, 'chrome', .028, 14)
    b2 = Rear(k, .76, z + .06)
    for i in range(10):
        a = math.radians(36 * i)
        b2.rect(.265 * math.cos(a), .265 * math.sin(a), .07, .016, 'black', .008, .006, math.degrees(a))
    cord(k, [(0, .8, .9), (0, .9, .84), (.06, .9, .6), (.1, .72, .34), (.12, .62, .2)], .022, 'rubber')
    # a scale up the column, and the transformer at its foot
    c = Rear(k, .485)
    c.rect(-.24, .82, .05, 1.2, 'offwhite', .001)
    for i in range(16):
        c.rect(-.225 if i % 5 else -.235, .25 + i * .075, .02 if i % 5 else .04, .007, 'black', .002)
    c.rect(-.24, 1.02, .05, .014, 'red', .003)
    k.box((.52, .14, .2), (0, .55, .2), 'black', .025, 2)
    t = Rear(k, .62)
    t.block(-.14, .2, .08, .1, .012, 'red', .01)
    t.jack(.0, .2, .03, 'satin', core='graphite')
    t.text(.15, .225, 'DURZT', .05, 'ink', 'wide')
    t.text(.15, .165, '220 V~', .038, 'ink', o=0)
    b3 = Rear(k, .53)
    b3.text(0, 1.62, 'L 138ish', .06, 'ink', 'wide')


@back('panopticam')
def _(k):
    z = .86
    b = Rear(k, .64)
    # a hatch that is never open when you look
    b.rect(0, z - .01, .68, .46, 'graphite', .001, .04)
    b.panel(0, z - .01, .66, .44, 'white', .014, .035, soft=.006)
    for t in (-1, 1):
        b._do(k.cyl, .018, .09, (-.345, .01, z + t * .14), 'satin', 'Z', .004, 10, None, 1)
    b.drum(-.26, z - .01, .035, .022, 'satin', .012, 18)
    b.rect(-.26, z - .01, .01, .04, 'black', .035)
    b.flat(.08, z + .06, [(-.13, -.1), (.13, -.1), (0, .125)], 'yellow', .015)
    b.flat(.08, z + .02, oval(.12, .062, 16), 'black', .0156)
    b.disc(.08, z + .02, .02, 'led_red', .0162, 10)
    b.text(.06, z - .12, 'WE KNOW', .062, 'black', 'wide', .0145, spacing=.92)
    b.text(.06, z - .18, 'nothing to see behind', .034, 'grey', o=.0145)
    for i, m in enumerate(('led_red', 'signal_green', 'signal_green')):
        b.disc(-.26, z + .08 + i * .045, .012, m, .0155, 10)
    # the leads that carry it all away
    for i, u in enumerate((-.12, 0, .12)):
        b.drum(u, z - .265, .032, .04, 'graphite', n=14)
        cord(k, [(-u, .68, z - .265), (-u, .76, z - .32), (-u * .8, .7, .4), (-u * .7, .56, .2), (-u * .7, .53, .1)], .02, ('black', 'red', 'black')[i], 10, 9)
