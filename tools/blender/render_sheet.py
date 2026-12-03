"""Render a 2x2 contact sheet (rear chase, 3/4 front, side, top) of one or more GLB/GLTF files.

Usage:
  blender -b --factory-startup -P tools/blender/render_sheet.py -- out.png [--engine CYCLES|WORKBENCH] [--zoom part] file1.glb [file2.glb ...]

Coordinates are in glTF space after import (Blender Z-up, vehicle forward = Blender -Y).
"""
import bpy, sys, math, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
out = argv.pop(0)
engine = 'CYCLES'
focus = None
size = 560
if '--engine' in argv:
    i = argv.index('--engine'); engine = argv[i + 1]; del argv[i:i + 2]
if '--focus' in argv:  # cx,cy,cz,radius in glTF coords (x, y-up, z-forward)
    i = argv.index('--focus'); focus = [float(v) for v in argv[i + 1].split(',')]; del argv[i:i + 2]
if '--size' in argv:
    i = argv.index('--size'); size = int(argv[i + 1]); del argv[i:i + 2]
files = argv

bpy.ops.wm.read_factory_settings(use_empty=True)
for f in files:
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(f))

scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == 'MESH']
mn = Vector((1e9, 1e9, 1e9)); mx = Vector((-1e9, -1e9, -1e9))
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
center = (mn + mx) / 2
radius = (mx - mn).length / 2
if focus:
    # glTF (x, y, z) -> Blender (x, -z, y)
    center = Vector((focus[0], -focus[2], focus[1])); radius = focus[3]

# Ground plane
bpy.ops.mesh.primitive_plane_add(size=40, location=(center.x, center.y, 0))
ground = bpy.context.object
gm = bpy.data.materials.new('Ground'); gm.use_nodes = True
gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.42, 0.36, 0.30, 1)
gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.95
ground.data.materials.append(gm)

# World + lights
world = bpy.data.worlds.new('W'); scene.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.65, 0.8, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = 3.2; sun.angle = 0.2
so = bpy.data.objects.new('Sun', sun); scene.collection.objects.link(so)
so.rotation_euler = (math.radians(50), math.radians(10), math.radians(35))

scene.render.engine = 'CYCLES' if engine == 'CYCLES' else 'BLENDER_WORKBENCH'
if engine == 'CYCLES':
    scene.cycles.device = 'CPU'; scene.cycles.samples = 28
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
else:
    scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_shadows = True; scene.display.shading.show_cavity = True
scene.render.resolution_x = size; scene.render.resolution_y = int(size * 0.75)
scene.render.film_transparent = False
scene.view_settings.view_transform = 'Standard'

cam_data = bpy.data.cameras.new('Cam'); cam_data.lens = 50
cam = bpy.data.objects.new('Cam', cam_data); scene.collection.objects.link(cam); scene.camera = cam

def look(loc, target):
    cam.location = loc
    d = (target - loc)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

dist = radius * 2.9
views = [
    ('rear_chase', Vector((0, 1.0, 0.42)).normalized()),     # behind (+Y is rear) and above
    ('front_34', Vector((0.75, -0.8, 0.38)).normalized()),
    ('side', Vector((-1, 0, 0.05)).normalized()),
    ('top', Vector((0.0001, 0.0001, 1)).normalized()),
]
tmp = []
for name, d in views:
    look(center + d * dist, center)
    if name == 'top':
        cam.rotation_euler = (0, 0, 0)
        cam.location = center + Vector((0, 0, dist))
    p = os.path.abspath(out) + f'.{name}.png'
    scene.render.filepath = p
    bpy.ops.render.render(write_still=True)
    tmp.append(p)

try:
    from PIL import Image, ImageDraw
    ims = [Image.open(p) for p in tmp]
    w, h = ims[0].size
    sheet = Image.new('RGB', (w * 2, h * 2))
    labels = ['Rear chase-cam', '3/4 front', 'Side profile', 'Top-down']
    for i, im in enumerate(ims):
        x, y = (i % 2) * w, (i // 2) * h
        sheet.paste(im.convert('RGB'), (x, y))
        ImageDraw.Draw(sheet).text((x + 8, y + 6), labels[i], fill=(255, 255, 255))
    sheet.save(out)
    for p in tmp:
        os.remove(p)
except ImportError:
    print('PIL missing; individual renders left at', tmp)
print('SHEET', out)
