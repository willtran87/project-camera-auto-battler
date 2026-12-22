"""Renders the app's icon and the picture that goes with a shared link.

blender -b -P blender/build_icon.py -- [icon] [link]

icon  -> public/icons/icon-<size>.png, one camera on the paper, with room round it for any mask
link  -> public/preview.jpg, 1200 by 630
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

import lib  # noqa: E402
from lib import Kit, ROOT  # noqa: E402

PAPER = '#f7b34a'
PUBLIC = os.path.join(ROOT, 'public')


def camera_model(id_, at=(0, 0, 0), turn=0, size=1.0):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'blender', 'models', id_ + '.glb'))
    top = bpy.data.objects.new(id_, None)
    bpy.context.scene.collection.objects.link(top)
    for o in set(bpy.context.scene.objects) - before - {top}:
        if o.parent is None:
            o.parent = top
    top.location, top.scale = at, (size,) * 3
    top.rotation_euler = (0, 0, math.radians(turn))


def paper():
    """A sweep of paper: flat in front, curving up behind."""
    pts = [(-30, 0), (4, 0)] + [(4 + 5 * math.sin(a), 5 - 5 * math.cos(a)) for a in (math.radians(d) for d in range(6, 91, 6))] + [(9, 40)]
    me = bpy.data.meshes.new('paper')
    me.from_pydata([(x, y, z) for y, z in pts for x in (-60, 60)], [], [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(pts) - 1)])
    for p in me.polygons:
        p.use_smooth = True
    m = bpy.data.materials.new('sweep')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = [int(PAPER[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    b.inputs['Base Color'].default_value = (*[(v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4) for v in c], 1)
    b.inputs['Roughness'].default_value = .9
    me.materials.append(m)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('paper', me))


def light(eye, target, fov):
    sc = bpy.context.scene
    cam = lib.setup_studio(480)
    for o in list(sc.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    for direction, power, colour, soft in (((-7, -8, 13), 3.2, (1, .95, .88), .12), ((9, -7, 6), 1.0, (.86, .91, 1), .5)):
        li = bpy.data.lights.new('sun', 'SUN')
        li.energy, li.color, li.angle = power, colour, soft
        ob = bpy.data.objects.new('sun', li)
        ob.rotation_euler = Vector(direction).to_track_quat('Z', 'Y').to_euler()
        sc.collection.objects.link(ob)
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 64
    sc.cycles.use_denoising = True
    sc.render.film_transparent = False
    sc.render.image_settings.color_mode = 'RGB'
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = 0
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle_y = math.radians(fov)
    cam.data.clip_end = 200
    cam.location = eye
    cam.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    return sc


def render(sc, w, h, path, kind):
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.image_settings.file_format = kind
    sc.render.image_settings.quality = 88
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f'BUILT {os.path.basename(path):14s} {os.path.getsize(path) // 1024}KB')


def icon():
    lib.reset()
    paper()
    camera_model('aewon', turn=-14)
    os.makedirs(os.path.join(PUBLIC, 'icons'), exist_ok=True)
    sc = light((0, -8.2, 2.1), (0, 0, .69), 15.5)
    for size in (512, 192, 180, 48):
        render(sc, size, size, os.path.join(PUBLIC, 'icons', f'icon-{size}.png'), 'PNG')


def link():
    lib.reset()
    paper()
    back = [('eozarr5', -2.75), ('sxseventea', -.95), ('vrapture', .95), ('x2dee', 2.8)]
    front = [('aewon', -3.7), ('instacks', -1.85), ('x100vee', 0), ('zero12', 1.85), ('queue2', 3.7)]
    for i, (id_, x) in enumerate(back):
        camera_model(id_, (x, 1.0, 0), -x * 4 + (6 if i % 2 else -6), 1.22)
    for i, (id_, x) in enumerate(front):
        camera_model(id_, (x, -1.1, 0), -x * 4 + (-9 if i % 2 else 9))
    k = Kit()
    k.text('Autofocus', 3.0, (0, 3.0, 2.72), 'black', 'front', 'sans', depth=.35)
    k.join('Title')
    sc = light((0, -17, 4.0), (0, .4, 1.62), 17.5)
    render(sc, 1200, 630, os.path.join(PUBLIC, 'preview.jpg'), 'JPEG')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for name in args or ['icon', 'link']:
        {'icon': icon, 'link': link}[name]()
