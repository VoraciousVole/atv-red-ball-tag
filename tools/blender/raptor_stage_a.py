"""Stage A: import Sketchfab Yamaha Raptor, normalize (2.75 m long, +Z forward in glTF,
centered X/Z, tire bottoms at y=0), strip all faces inside the 4 wheel cylinders,
assign clean material slots (Paint_Body on fenders/hood/tank, Seat_Black on seat,
Frame_Dark on frame/engine/bars), cull hidden interior faces, and export clean body GLB
for meshoptimizer simplification.

Usage: blender -b --factory-startup -P tools/blender/raptor_stage_a.py -- <scene.gltf> <out_body.glb>
"""
import bpy, bmesh, sys, math, json
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT_GLB = argv[0], argv[1]
TARGET_LEN = 2.75

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene

# 1. Bake world transforms, drop empties
meshes = [o for o in scene.objects if o.type == 'MESH']
for o in meshes:
    o.data = o.data.copy()
    o.data.transform(o.matrix_world)
    o.parent = None
    o.matrix_world = Matrix.Identity(4)
for o in list(scene.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)

# 2. Normalize: forward = Blender -Y (glTF +Z), length = 2.75m, centered X/Y, floor Z=0
mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
for o in meshes:
    for v in o.data.vertices:
        mn = Vector(map(min, mn, v.co)); mx = Vector(map(max, mx, v.co))
s = TARGET_LEN / (mx.y - mn.y)
T = Matrix.Scale(s, 4) @ Matrix.Translation(Vector((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)))
for o in meshes:
    o.data.transform(T)

def islands_of(bm):
    bm.faces.ensure_lookup_table()
    seen = set(); out = []
    for f in bm.faces:
        if f.index in seen: continue
        stack = [f]; seen.add(f.index); comp = []
        while stack:
            a = stack.pop(); comp.append(a)
            for e in a.edges:
                for b in e.link_faces:
                    if b.index not in seen:
                        seen.add(b.index); stack.append(b)
        out.append(comp)
    return out

def bbox(faces):
    vs = {v for f in faces for v in f.verts}
    lo = Vector((min(v.co.x for v in vs), min(v.co.y for v in vs), min(v.co.z for v in vs)))
    hi = Vector((max(v.co.x for v in vs), max(v.co.y for v in vs), max(v.co.z for v in vs)))
    return lo, hi, vs

# 3. Measure 4 wheels from tire mesh (color_2829873)
tire_obj = next(o for o in meshes if o.data.materials[0].name == 'color_2829873')
bm = bmesh.new(); bm.from_mesh(tire_obj.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
wheels = {}
for comp in sorted(islands_of(bm), key=len, reverse=True)[:12]:
    lo, hi, _ = bbox(comp)
    c = (lo + hi) / 2
    key = ('F' if c.y < 0 else 'R') + ('L' if c.x > 0 else 'R')
    if key not in wheels: wheels[key] = [lo.copy(), hi.copy()]
    else:
        w = wheels[key]; w[0] = Vector(map(min, w[0], lo)); w[1] = Vector(map(max, w[1], hi))
bm.free()

WHEEL = {}
for k, (lo, hi) in wheels.items():
    c = (lo + hi) / 2
    WHEEL[k] = dict(c=c, r=max(hi.y - lo.y, hi.z - lo.z) / 2, xlo=lo.x, xhi=hi.x)
for axle in ('F', 'R'):
    L, R = WHEEL[axle + 'L'], WHEEL[axle + 'R']
    r = (L['r'] + R['r']) / 2
    cx = (abs(L['c'].x) + abs(R['c'].x)) / 2
    cy = (L['c'].y + R['c'].y) / 2
    width = ((L['xhi'] - L['xlo']) + (R['xhi'] - R['xlo'])) / 2
    for side, w in ((1, L), (-1, R)):
        w['c'] = Vector((side * cx, cy, r)); w['r'] = r; w['width'] = width
        w['xlo'], w['xhi'] = side * cx - width / 2, side * cx + width / 2

# 4. Create clean PBR materials
def make_mat(name, rgba, metallic=0.0, roughness=0.45):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgba
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = roughness
    return m

m_paint = make_mat('Paint_Body', (0.78, 0.08, 0.08, 1.0), metallic=0.08, roughness=0.28)
m_accent = make_mat('Trim_Dark', (0.045, 0.048, 0.055, 1.0), metallic=0.05, roughness=0.52)
m_frame = make_mat('Frame_Dark', (0.11, 0.12, 0.14, 1.0), metallic=0.68, roughness=0.38)
m_seat = make_mat('Seat_Grip', (0.03, 0.03, 0.035, 1.0), metallic=0.0, roughness=0.82)

# 5. Strip ALL faces inside any wheel cylinder (per-face so hubs/rims connected to axles are cleanly removed)
#    Also drop tiny bolts/rivets < 2.2cm.
#    Reassign materials:
#      color_6710886 (fenders & side fairings) -> Paint_Body (so player color tints the whole ATV!)
#      color_12193564 (nose grille, tank spine, seat, bars) -> Seat_Grip on rear seat (y > 0.08),
#        Trim_Dark on handlebars (z > 1.42), Trim_Dark on nose/tank accent
#      color_10988977 (frame, engine, A-arms, swingarm) -> Frame_Dark
#      color_2829873 (tires) -> deleted (rebuilt cleanly as Wheel_FL/FR/RL/RR in stage B)
for o in list(meshes):
    orig_mat = o.data.materials[0].name
    if orig_mat == 'color_2829873':
        bpy.data.objects.remove(o, do_unlink=True)
        continue
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    kill = set()
    for f in bm.faces:
        fc = f.calc_center_median()
        for k, w in WHEEL.items():
            c = w['c']
            # Only cut faces within the tire's X span (slightly inboard to catch rim/hub)
            inboard = 0.05
            x_min = min(w['xlo'], w['xhi']) - (inboard if c.x > 0 else 0.03)
            x_max = max(w['xlo'], w['xhi']) + (inboard if c.x < 0 else 0.03)
            if x_min <= fc.x <= x_max and math.hypot(fc.y - c.y, fc.z - c.z) <= w['r'] * 1.04:
                kill.add(f); break
    for comp in islands_of(bm):
        lo, hi, _ = bbox(comp)
        if (hi - lo).length < 0.025:
            kill.update(comp)
    bmesh.ops.delete(bm, geom=list(kill), context='FACES')
    # Also delete any stray faces outside the reasonable body X bounds (|x| > 0.78)
    stray = [f for f in bm.faces if abs(f.calc_center_median().x) > 0.78]
    if stray:
        bmesh.ops.delete(bm, geom=stray, context='FACES')

    o.data.materials.clear()
    if orig_mat == 'color_6710886':
        o.data.materials.append(m_paint)
        for f in bm.faces: f.material_index = 0
    elif orig_mat == 'color_12193564':
        o.data.materials.append(m_accent)  # 0
        o.data.materials.append(m_seat)    # 1
        o.data.materials.append(m_paint)   # 2
        for f in bm.faces:
            fc = f.calc_center_median()
            if fc.y > 0.06 and fc.z > 1.08:
                f.material_index = 1  # dark gripper seat
            elif fc.z > 1.40:
                f.material_index = 0  # dark handlebars & clamp
            else:
                f.material_index = 0  # dark nose hood scoop / tank spine contrast
    else:
        o.data.materials.append(m_frame)
        for f in bm.faces: f.material_index = 0

    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()

# 6. Cull hidden interior faces via ray visibility
kept = [o for o in scene.objects if o.type == 'MESH' and len(o.data.polygons) > 0]
def fib_dirs(n):
    out = []; g = math.pi * (3 - math.sqrt(5))
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n; r = math.sqrt(1 - z * z)
        out.append(Vector((math.cos(g * i) * r, math.sin(g * i) * r, z)))
    return out
DIRS = fib_dirs(72)
allverts, allpolys = [], []
for o in kept:
    off = len(allverts)
    allverts.extend(v.co.copy() for v in o.data.vertices)
    allpolys.extend([off + i for i in p.vertices] for p in o.data.polygons)
tree = BVHTree.FromPolygons(allverts, allpolys, epsilon=0.0)
culled = 0
for o in kept:
    bm = bmesh.new(); bm.from_mesh(o.data)
    hidden = []
    for f in bm.faces:
        c = f.calc_center_median(); n = f.normal
        vis = False
        for d in DIRS:
            org = c + d * 0.0015 + n * (0.0006 if d.dot(n) >= 0 else -0.0006)
            if tree.ray_cast(org, d, 6.0)[0] is None:
                vis = True; break
        if not vis: hidden.append(f)
    culled += len(hidden)
    bmesh.ops.delete(bm, geom=hidden, context='FACES')
    bm.to_mesh(o.data); bm.free()
print('CULLED_HIDDEN', culled)

# Join into Raptor_Body
bpy.ops.object.select_all(action='DESELECT')
for ob in kept: ob.select_set(True)
bpy.context.view_layer.objects.active = kept[0]
if len(kept) > 1: bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
body.name = 'Raptor_Body'; body.data.name = 'Raptor_Body'
for p in body.data.polygons: p.use_smooth = True
body.data.use_auto_smooth = False

print('BODY_TRIS_RAW', len(body.data.polygons))
json.dump({k: dict(c=list(w['c']), r=w['r'], width=w['width']) for k, w in WHEEL.items()},
          open(OUT_GLB + '.wheels.json', 'w'), indent=1)
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB')
print('EXPORTED', OUT_GLB)
