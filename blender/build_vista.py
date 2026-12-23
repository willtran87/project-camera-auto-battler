"""
What the opening takes from the real world, rendered by Cycles into public/film:
  dawn.webp, eclipse.webp   everything there is to see all round, from a little below the horizon to high up
  ground.webp, relief.webp  dry earth, cracked and full of stones, to be laid next to itself without a seam
  wear.webp                 what use leaves on a surface: red for smudges, green for scratches, blue for the grain of wood
  puff.webp                 four clouds of dust, lit from above

blender --background --factory-startup --python blender/build_vista.py -- [id ...] [--draft]
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'film')
DRAFT = '--draft' in sys.argv
SCENES = {}


def scene(id_):
    def add(f):
        SCENES[id_] = f
        return f
    return add


# --------------------------------------------------------------- pictures

def save(name, rgb, quality=88):
    """Numbers from 0 to 1, bottom row first, written down exactly as they are."""
    h, w, n = rgb.shape
    image = bpy.data.images.new(name, w, h, alpha=n == 4, float_buffer=False)
    px = np.ones((h, w, 4), np.float32)
    px[..., :n] = np.clip(rgb, 0, 1)
    image.alpha_mode = 'CHANNEL_PACKED'
    image.pixels.foreach_set(px.ravel())
    sc = bpy.context.scene
    sc.view_settings.view_transform = 'Raw'
    sc.render.image_settings.file_format = 'WEBP'
    sc.render.image_settings.color_mode = 'RGBA' if n == 4 else 'RGB'
    sc.render.image_settings.quality = quality
    path = os.path.join(ROOT, 'blender', 'preview', f'{name}-draft.webp') if DRAFT else os.path.join(OUT, f'{name}.webp')
    image.file_format = 'WEBP'
    image.save(filepath=path, quality=quality)
    print(f'BUILT {name} {w}x{h} {os.path.getsize(path) // 1024} KB')


def cycles(w, h, samples, clear=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    bpy.ops.preferences.addon_enable(module='cycles')
    prefs = bpy.context.preferences.addons['cycles'].preferences
    sc.cycles.device = 'CPU'
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
        except TypeError:
            continue
        found = [d for d in prefs.devices if d.type == kind]
        if found:
            for d in prefs.devices:
                d.use = d.type == kind
            sc.cycles.device = 'GPU'
            break
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.seed = 7
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.film_transparent = clear
    return sc


def shot(sc, name):
    """Render, and hand back the light itself: no colours adjusted, nothing cut off."""
    path = os.path.join(bpy.app.tempdir, f'{name}.exr')
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.color_depth = '32'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(path)
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    return px.reshape(h, w, 4)


# --------------------------------------------------------------- the land and the sky

LOW, HIGH = -8, 72


def nodes(tree):
    def new(kind, at=None, **values):
        n = tree.nodes.new(kind)
        for k, v in values.items():
            setattr(n, k, v)
        for i, v in (at or {}).items():
            if isinstance(v, bpy.types.NodeSocket):
                tree.links.new(v, n.inputs[i])
            else:
                n.inputs[i].default_value = v
        return n
    return new


def land(tall, haze_from, clear=5200, glow=1):
    """Ridge after ridge, each paler than the last. `haze_from` makes the colour of the air, and `clear` is how far one can see through it."""
    rings, steps = (90, 360) if DRAFT else (260, 1500)
    verts, faces = [], []
    for j in range(rings):
        r = 30 * (14000 / 30) ** (j / (rings - 1))
        for i in range(steps):
            a = 2 * math.pi * i / steps
            x, y = r * math.sin(a), r * math.cos(a)
            far = max(0.0, min(1.0, (r - 700) / 6500))
            p = Vector((x / 2600, y / 2600, .37))
            ridge = noise.ridged_multi_fractal(p, .92, 2.1, 9, 1.0, 2.0)
            soft = noise.fractal(Vector((x / 420, y / 420, 5.1)), .8, 2.0, 6)
            # Lower where the light comes from, so that it has somewhere to be.
            gap = 1 - .72 * math.exp(-(math.atan2(x, y) / .34) ** 2)
            z = tall * gap * far ** 1.3 * max(0, ridge - .35) + 9 * min(1, r / 900) * soft
            verts.append((x, y, z - 2))
    for j in range(rings - 1):
        for i in range(steps):
            q = (i + 1) % steps
            faces.append((j * steps + i, j * steps + q, (j + 1) * steps + q, (j + 1) * steps + i))
    me = bpy.data.meshes.new('land')
    me.from_pydata(verts, [], faces)
    me.shade_smooth()
    ob = bpy.data.objects.new('land', me)
    bpy.context.scene.collection.objects.link(ob)
    m = bpy.data.materials.new('land')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    new = nodes(t)
    place = new('ShaderNodeNewGeometry')
    grit = new('ShaderNodeTexNoise', {'Vector': place.outputs['Position'], 'Scale': .02, 'Detail': 12, 'Roughness': .68})
    tone = new('ShaderNodeValToRGB', {0: grit.outputs[0]})
    tone.color_ramp.elements[0].position, tone.color_ramp.elements[1].position = .36, .66
    tone.color_ramp.elements[0].color, tone.color_ramp.elements[1].color = (.055, .042, .036, 1), (.24, .185, .145, 1)
    bump = new('ShaderNodeBump', {'Height': grit.outputs[0], 'Strength': 1, 'Distance': 14})
    body = new('ShaderNodeBsdfDiffuse', {'Color': tone.outputs[0], 'Normal': bump.outputs[0]})
    # Air between here and there, in the colour of the sky just above that place.
    seen = new('ShaderNodeCameraData')
    thick = new('ShaderNodeMath', {0: seen.outputs['View Distance'], 1: -1 / clear}, operation='MULTIPLY')
    gone = new('ShaderNodeMath', {0: thick.outputs[0]}, operation='EXPONENT')
    veil = new('ShaderNodeMath', {0: 1.0, 1: gone.outputs[0]}, operation='SUBTRACT')
    away = new('ShaderNodeVectorMath', {0: place.outputs['Incoming'], 1: (-1, -1, 0)}, operation='MULTIPLY')
    up = new('ShaderNodeVectorMath', {0: away.outputs[0], 1: (0, 0, .045)}, operation='ADD')
    air = new('ShaderNodeEmission', {'Color': haze_from(new, up.outputs[0]), 'Strength': glow})
    both = new('ShaderNodeMixShader', {0: veil.outputs[0], 1: body.outputs[0], 2: air.outputs[0]})
    out = new('ShaderNodeOutputMaterial', {0: both.outputs[0]})
    out.target = 'ALL'
    me.materials.append(m)


def clouds(low, high, cover, thick, size, squash=1.0, white=.985):
    """A layer of real clouds, with light that goes into them and comes out somewhere else. None in front of the sun."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, (low + high) / 2))
    ob = bpy.context.object
    ob.scale = (52000, 52000, high - low)
    m = bpy.data.materials.new('clouds')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    new = nodes(t)
    place = new('ShaderNodeNewGeometry').outputs['Position']
    flat = new('ShaderNodeVectorMath', {0: place, 1: (1, squash, 1.5)}, operation='MULTIPLY')
    shape = new('ShaderNodeTexNoise', {'Vector': flat.outputs[0], 'Scale': 1 / size, 'Detail': 9, 'Roughness': .56, 'Distortion': .25})
    whole = new('ShaderNodeTexNoise', {'Vector': flat.outputs[0], 'Scale': .22 / size, 'Detail': 2, 'Roughness': .5})
    mixed = new('ShaderNodeMath', {0: shape.outputs[0], 1: whole.outputs[0]}, operation='ADD')
    # Flat below, heaped above.
    z = new('ShaderNodeSeparateXYZ', {0: place}).outputs[2]
    tall = new('ShaderNodeMapRange', {0: z, 1: low, 2: high, 3: 0, 4: 1}).outputs[0]
    lid = new('ShaderNodeMath', {0: tall, 1: .28}, operation='MULTIPLY')
    edge = new('ShaderNodeMath', {0: mixed.outputs[0], 1: lid.outputs[0]}, operation='SUBTRACT')
    side = new('ShaderNodeSeparateXYZ', {0: place})
    turn = new('ShaderNodeMath', {0: side.outputs[0], 1: side.outputs[1]}, operation='ARCTAN2')
    aside = new('ShaderNodeMath', {0: turn.outputs[0]}, operation='ABSOLUTE')
    open_ = new('ShaderNodeMapRange', {0: aside.outputs[0], 1: .1, 2: 1.5, 3: .42, 4: 0}, interpolation_type='SMOOTHERSTEP').outputs[0]
    edge = new('ShaderNodeMath', {0: edge.outputs[0], 1: open_}, operation='SUBTRACT')
    dense = new('ShaderNodeMapRange', {0: edge.outputs[0], 1: 1.32 - cover, 2: 1.5 - cover, 3: 0, 4: thick})
    base = new('ShaderNodeMapRange', {0: tall, 1: 0, 2: .12, 3: 0, 4: 1})
    d = new('ShaderNodeMath', {0: dense.outputs[0], 1: base.outputs[0]}, operation='MULTIPLY')
    v = new('ShaderNodeVolumeScatter', {'Color': (white, white, white, 1), 'Density': d.outputs[0], 'Anisotropy': .55})
    new('ShaderNodeOutputMaterial', {1: v.outputs[0]})
    ob.data.materials.append(m)


def look(sc, samples):
    cam = bpy.data.cameras.new('eye')
    cam.type = 'PANO'
    cam.panorama_type = 'EQUIRECTANGULAR'
    cam.latitude_min, cam.latitude_max = math.radians(LOW), math.radians(HIGH)
    cam.clip_end = 1e6
    ob = bpy.data.objects.new('eye', cam)
    ob.location = (0, 0, 6)
    ob.rotation_euler = (math.radians(90), 0, 0)
    sc.collection.objects.link(ob)
    sc.camera = ob
    sc.cycles.samples = samples
    sc.cycles.volume_bounces = 5
    sc.cycles.max_bounces = 8
    sc.cycles.sample_clamp_indirect = 8


def lamp(sc, up, color, power, size=.6):
    li = bpy.data.lights.new('sun', 'SUN')
    li.energy, li.color, li.angle = power, color, math.radians(size)
    ob = bpy.data.objects.new('sun', li)
    a = math.radians(up)
    ob.rotation_euler = Vector((0, math.cos(a), math.sin(a))).to_track_quat('Z', 'Y').to_euler()
    sc.collection.objects.link(ob)


def keep(name, px, light, quality=86):
    """Bright parts keep their brightness: what is written down is c / (1 + c), so that it can be worked out again."""
    c = np.maximum(px[..., :3], 0) * light
    print(f'{name}: middle {np.median(c):.3f}, brightest {np.percentile(c, 99.5):.2f}')
    save(name, (c / (1 + c)) ** (1 / 2.2), quality)


SIZE = (1536, 341) if DRAFT else (5120, 1138)


@scene('dawn')
def dawn():
    sc = cycles(*SIZE, 24 if DRAFT else 56)
    w = bpy.data.worlds.new('sky')
    sc.world = w
    w.use_nodes = True
    new = nodes(w.node_tree)

    def sky(make, vector=None):
        s = make('ShaderNodeTexSky', {0: vector} if vector else {})
        s.sky_type = 'MULTIPLE_SCATTERING'
        s.sun_disc = False
        s.sun_elevation = math.radians(3.4)
        s.sun_rotation = 0
        s.altitude = 300
        s.air_density, s.aerosol_density, s.ozone_density = 1.3, 4.2, 1.2
        return s.outputs[0]
    back = w.node_tree.nodes.get('Background') or new('ShaderNodeBackground')
    w.node_tree.links.new(sky(new), back.inputs[0])
    out = w.node_tree.nodes.get('World Output') or new('ShaderNodeOutputWorld')
    w.node_tree.links.new(back.outputs[0], out.inputs[0])
    land(1150, sky)
    lamp(sc, 5, (1, .5, .2), 17)
    clouds(1900, 2700, .44, .01, 2300, .5)
    look(sc, sc.cycles.samples)
    keep('dawn', shot(sc, 'dawn'), .3)


@scene('eclipse')
def eclipse():
    """The sun is covered: night overhead, and a sunset all the way round."""
    sc = cycles(*SIZE, 24 if DRAFT else 56)
    w = bpy.data.worlds.new('sky')
    sc.world = w
    w.use_nodes = True

    def sky(make, vector=None):
        v = vector or make('ShaderNodeTexCoord').outputs['Generated']
        unit = make('ShaderNodeVectorMath', {0: v}, operation='NORMALIZE').outputs[0]
        z = make('ShaderNodeSeparateXYZ', {0: unit}).outputs[2]
        r = make('ShaderNodeValToRGB', {0: z})
        e = r.color_ramp.elements
        stops = ((0, (2.3, .74, .15)), (.06, (1.9, .54, .11)), (.12, (.95, .26, .09)), (.19, (.3, .12, .1)), (.3, (.075, .068, .1)), (.52, (.017, .029, .062)), (1, (.006, .011, .028)))
        while len(e) < len(stops):
            e.new(.5)
        for el, (at, c) in zip(e, stops):
            el.position, el.color = at, (*c, 1)
        r.color_ramp.interpolation = 'B_SPLINE'
        # Not equally bright everywhere.
        drift = make('ShaderNodeTexNoise', {'Vector': unit, 'Scale': 1.3, 'Detail': 3})
        vary = make('ShaderNodeMapRange', {0: drift.outputs[0], 1: .3, 2: .7, 3: .6, 4: 1.35})
        return make('ShaderNodeVectorMath', {0: r.outputs[0], 'Scale': vary.outputs[0]}, operation='SCALE').outputs[0]
    new = nodes(w.node_tree)
    color = sky(new)
    # The brightest stars come out.
    v = new('ShaderNodeTexCoord').outputs['Generated']
    cells = new('ShaderNodeTexVoronoi', {'Vector': v, 'Scale': 62})
    dot = new('ShaderNodeMapRange', {0: cells.outputs['Distance'], 1: .035, 2: .012, 3: 0, 4: 1})
    some = new('ShaderNodeSeparateXYZ', {0: cells.outputs['Color']}).outputs[0]
    few = new('ShaderNodeMapRange', {0: some, 1: .62, 2: 1, 3: 0, 4: 1.6})
    star = new('ShaderNodeMath', {0: dot.outputs[0], 1: few.outputs[0]}, operation='MULTIPLY')
    height = new('ShaderNodeMapRange', {0: new('ShaderNodeSeparateXYZ', {0: v}).outputs[2], 1: .2, 2: .5, 3: 0, 4: 1})
    shown = new('ShaderNodeMath', {0: star.outputs[0], 1: height.outputs[0]}, operation='MULTIPLY')
    whole = new('ShaderNodeVectorMath', {0: color, 1: shown.outputs[0]}, operation='ADD')
    back = w.node_tree.nodes.get('Background') or new('ShaderNodeBackground')
    w.node_tree.links.new(whole.outputs[0], back.inputs[0])
    out = w.node_tree.nodes.get('World Output') or new('ShaderNodeOutputWorld')
    w.node_tree.links.new(back.outputs[0], out.inputs[0])

    def dusk(make, vector):
        # Warmer towards the glow, and never as bright as it.
        z = make('ShaderNodeVectorMath', {0: vector}, operation='NORMALIZE').outputs[0]
        ahead = make('ShaderNodeMapRange', {0: make('ShaderNodeSeparateXYZ', {0: z}).outputs[1], 1: -.2, 2: 1, 3: 0, 4: 1}).outputs[0]
        ramp = make('ShaderNodeValToRGB', {0: ahead})
        ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (.05, .036, .05, 1), (.3, .1, .06, 1)
        return ramp.outputs[0]
    land(1500, dusk, 9000)
    lamp(sc, 24, (.75, .85, 1), .16, 3)
    clouds(1700, 2700, .42, .012, 2600, .45, .55)
    look(sc, sc.cycles.samples)
    keep('eclipse', shot(sc, 'eclipse'), 1.0)


# --------------------------------------------------------------- the ground

def tiles(n, power, seed, low=1, high=None, stretch=(1, 1)):
    """Noise that goes on at the other side when it runs off the edge, from 0 to 1."""
    rng = np.random.default_rng(seed)
    fy, fx = np.meshgrid(np.fft.fftfreq(n, 1 / n), np.fft.rfftfreq(n, 1 / n), indexing='ij')
    f = np.hypot(fx * stretch[0], fy * stretch[1])
    amp = np.where(f >= low, np.maximum(f, 1e-6) ** -power, 0)
    if high:
        amp *= np.exp(-(f / high) ** 2)
    v = np.fft.irfft2(amp * np.exp(2j * np.pi * rng.random(f.shape)), s=(n, n))
    a, b = np.percentile(v, (.5, 99.5))
    return np.clip((v - a) / (b - a), 0, 1)


def cells(n, count, seed, push=None):
    """Distance to the nearest and the next nearest of a scatter of points, and which one it was."""
    rng = np.random.default_rng(seed)
    pts = rng.random((count, count, 2))
    y, x = np.meshgrid(np.arange(n) / n * count, np.arange(n) / n * count, indexing='ij')
    if push is not None:
        x, y = x + push[0], y + push[1]
    cx, cy = np.floor(x).astype(int), np.floor(y).astype(int)
    d1, d2, who = np.full((n, n), 9.0), np.full((n, n), 9.0), np.zeros((n, n), int)
    for j in range(-2, 3):
        for i in range(-2, 3):
            gx, gy = cx + i, cy + j
            p = pts[gy % count, gx % count]
            d = np.hypot(gx + p[..., 0] - x, gy + p[..., 1] - y)
            near = d < d1
            d2 = np.where(near, d1, np.minimum(d2, d))
            who = np.where(near, (gy % count) * count + gx % count, who)
            d1 = np.where(near, d, d1)
    return d1, d2, who


def slope(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    l = np.sqrt(dx * dx + dy * dy + 1)
    return np.stack((-dx / l, -dy / l, 1 / l), -1) * .5 + .5


@scene('ground')
def ground():
    n = 512 if DRAFT else 1024
    warp = [(tiles(n, 2.1, s, 2, 34) - .5) * 1.1 for s in (1, 2)]
    d1, d2, who = cells(n, 6, 3, warp)
    rng = np.random.default_rng(4)
    # Plates of dried mud that have shrunk away from each other and curl up a little at the edges.
    gap = d2 - d1
    crack = 1 - np.clip(gap / (.03 + .075 * tiles(n, 1.6, 5, 2, 30)), 0, 1) ** .7
    plate = rng.random(6 * 6)[who]
    curl = np.exp(-gap * 9) * (1 - crack)
    fine1, fine2, _ = cells(n, 21, 6, [w * 3 for w in warp])
    hair = (1 - np.clip((fine2 - fine1) / .05, 0, 1)) * (tiles(n, 1.5, 7, 2) > .52)
    grit = tiles(n, .75, 8, 6)
    sand = tiles(n, .25, 9, 60)
    lie = tiles(n, 1.9, 10, 1)
    high = .5 * lie + .09 * plate + .16 * curl - .42 * crack - .05 * hair + .07 * grit + .012 * sand
    color = np.array((.33, .272, .222))[None, None] * (.72 + .3 * plate + .34 * (grit - .5) + .3 * (lie - .5))[..., None]
    color *= (1 + (sand - .5) * .42)[..., None]
    color *= (1 - .78 * crack - .22 * hair)[..., None]
    # Dust, blown into the hollows.
    dust = np.clip((.52 - lie) * 3 + .3 * grit, 0, 1) * (1 - crack)
    color = color * (1 - .45 * dust[..., None]) + np.array((.46, .395, .33)) * (.45 * dust * (.85 + .3 * sand))[..., None]
    # Loose stones of three sizes, each with a side in the light and a shadow where it lies.
    for count, share, tall, seed, bent in ((13, .3, .5, 11, .5), (31, .4, .24, 12, .7), (74, .36, .1, 13, 1)):
        r = np.random.default_rng(seed)
        push = [(tiles(n, 1.7, seed * 3 + k, 6, count * 2.2) - .5) * bent for k in (0, 1)]
        a, b, w = cells(n, count, seed, push)
        size = (.16 + .3 * r.random(count * count))[w]
        there = (r.random(count * count) < share)[w]
        k = np.clip(1 - a / size, 0, 1) * there
        body = np.clip(k * 3.2, 0, 1)
        shade = np.exp(-np.clip(a / size - 1, 0, 9) * 5) * there * (1 - body)
        tone = (.13 + .3 * r.random(count * count) ** 1.5)[w]
        warm = (.8 + .12 * r.random(count * count))[w]
        hue = np.stack((tone, tone * (.5 + .5 * warm), tone * warm), -1) * (.8 + .5 * tiles(n, 1.0, seed * 7, 8))[..., None]
        color = color * (1 - .5 * shade[..., None])
        color = np.where(body[..., None] > 0, color * (1 - body[..., None]) + hue * body[..., None], color)
        high = high * (1 - .8 * body) + body * (high.mean() + tall * np.sqrt(np.clip(k, 0, 1)) + .05 * grit * tall)
    save('ground', np.clip(color, 0, 1) ** (1 / 2.2), 82)
    save('relief', slope(high, n / 34), 62)


@scene('wear')
def wear():
    n = 512 if DRAFT else 1024
    smudge = .62 * tiles(n, 1.35, 21, 2) + .38 * tiles(n, .5, 22, 30)
    rng = np.random.default_rng(23)
    scratch = np.zeros((n, n), np.float32)
    for _ in range(420 if not DRAFT else 200):
        x, y = rng.random(2) * n
        a = rng.normal(.5, .5) if rng.random() < .6 else rng.random() * math.pi
        long = int(n * rng.uniform(.02, .22))
        bend = rng.normal(0, 1.4 / n)
        s = np.arange(long)
        px = (x + np.cumsum(np.cos(a + bend * s))) % n
        py = (y + np.cumsum(np.sin(a + bend * s))) % n
        deep = rng.uniform(.25, 1) * np.sin(np.pi * (s + .5) / long) ** .5
        np.maximum.at(scratch, (py.astype(int) % n, px.astype(int) % n), deep)
    scratch = np.maximum(scratch, .55 * np.roll(scratch, 1, 0))
    # Long lines that part round a knot here and there.
    y = np.arange(n)[:, None] / n
    bow = (tiles(n, 1.8, 24, 1, 8, (5, 1)) - .5) * .5
    rings = .5 + .5 * np.sin(2 * np.pi * (y * 13 + bow * 9))
    pores = tiles(n, .35, 25, 24, None, (14, 1))
    grain = np.clip(.5 * rings ** 1.6 + .5 * pores, 0, 1)
    save('wear', np.stack((smudge, np.clip(scratch, 0, 1), grain), -1), 58)


@scene('puff')
def puff():
    n = 256 if DRAFT else 512
    sheet = np.zeros((n, n, 4), np.float32)
    for i in range(4):
        sc = cycles(n // 2, n // 2, 48 if DRAFT else 256, clear=True)
        w = bpy.data.worlds.new('w')
        sc.world = w
        w.use_nodes = True
        nodes(w.node_tree)
        back = w.node_tree.nodes.get('Background')
        if back is None:
            new = nodes(w.node_tree)
            back = new('ShaderNodeBackground')
            new('ShaderNodeOutputWorld', {0: back.outputs[0]})
        back.inputs[0].default_value = (1, 1, 1, 1)
        back.inputs[1].default_value = .55
        lamp(sc, 62, (1, 1, 1), 3.2, 20)
        bpy.ops.mesh.primitive_cube_add(size=2)
        m = bpy.data.materials.new('dust')
        m.use_nodes = True
        t = m.node_tree
        t.nodes.clear()
        new = nodes(t)
        at = new('ShaderNodeTexCoord').outputs['Object']
        off = new('ShaderNodeVectorMath', {0: at, 1: (i * 7.3, i * 3.1, 0)}, operation='ADD').outputs[0]
        curl = new('ShaderNodeTexNoise', {'Vector': off, 'Scale': 1.5, 'Detail': 9, 'Roughness': .66, 'Distortion': 1.1})
        far = new('ShaderNodeVectorMath', {0: at}, operation='LENGTH')
        ball = new('ShaderNodeMapRange', {0: far.outputs['Value'], 1: 0, 2: .95, 3: .5, 4: -.42})
        both = new('ShaderNodeMath', {0: curl.outputs[0], 1: ball.outputs[0]}, operation='ADD')
        d = new('ShaderNodeMapRange', {0: both.outputs[0], 1: .5, 2: 1.1, 3: 0, 4: 4.2})
        v = new('ShaderNodeVolumeScatter', {'Color': (.93, .93, .93, 1), 'Density': d.outputs[0], 'Anisotropy': .2})
        new('ShaderNodeOutputMaterial', {1: v.outputs[0]})
        bpy.context.object.data.materials.append(m)
        cam = bpy.data.cameras.new('c')
        cam.type, cam.ortho_scale = 'ORTHO', 2.0
        ob = bpy.data.objects.new('c', cam)
        ob.location, ob.rotation_euler = (0, -5, 0), (math.radians(90), 0, 0)
        sc.collection.objects.link(ob)
        sc.camera = ob
        sc.cycles.volume_bounces = 6
        px = shot(sc, f'puff{i}')
        y, x = divmod(i, 2)
        h = n // 2
        a = np.clip(px[..., 3:4], 0, 1)
        lit = np.clip(px[..., :3] / np.maximum(a, .02), 0, 1) ** (1 / 2.2)
        sheet[y * h:y * h + h, x * h:x * h + h] = np.concatenate((lit, a), -1)
    save('puff', sheet, 88)


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    os.makedirs(OUT, exist_ok=True)
    for id_ in [a for a in args if not a.startswith('--')] or list(SCENES):
        SCENES[id_]()


main()
