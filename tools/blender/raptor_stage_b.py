"""Stage B: assemble the final optimized Yamaha Raptor GLB (`public/models/raptor-atv.glb`):
- Imports meshopt-simplified Raptor body
- Builds 4 clean, centered knobby MX wheels (Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR)
- Adds custom MX race upgrades:
    1. Aluminum nerf bars with heel guards & black webbing straps
    2. Tubular aluminum front race bumper with stadium bars
    3. Helical colored coil-over shock springs (twin front + rear mono-shock) & reservoirs
    4. Dual chrome exhaust canisters with angled slash-cut tips
    5. Glowing twin Raptor-eye LED headlight lenses
- Verifies normalization (2.75m length, +Z forward in glTF, centered X/Z, tires flush at y=0)
- Exports GLB.

Usage: blender -b --factory-startup -P tools/blender/raptor_stage_b.py -- <body_opt.glb> <wheels.json> <out.glb>
"""
import bpy, bmesh, sys, math, json
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
BODY_GLB, WHEELS_JSON, OUT_GLB = argv[0], argv[1], argv[2]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=BODY_GLB)
scene = bpy.context.scene

# Bake transforms on imported body and drop empty parents
body_objs = [o for o in scene.objects if o.type == 'MESH']
for o in body_objs:
    o.data = o.data.copy()
    o.data.transform(o.matrix_world)
    o.parent = None
    o.matrix_world = Matrix.Identity(4)
for o in list(scene.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)

if len(body_objs) > 1:
    bpy.ops.object.select_all(action='DESELECT')
    for o in body_objs: o.select_set(True)
    bpy.context.view_layer.objects.active = body_objs[0]
    bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
body.name = 'Raptor_Body'; body.data.name = 'Raptor_Body'
for p in body.data.polygons: p.use_smooth = True
body.data.use_auto_smooth = False

WHEEL = json.load(open(WHEELS_JSON))

# ---- Materials ----
def get_or_make_mat(name, rgba, metallic=0.0, roughness=0.45, emission=None, emission_strength=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    if b:
        b.inputs['Base Color'].default_value = rgba
        b.inputs['Metallic'].default_value = metallic
        b.inputs['Roughness'].default_value = roughness
        if emission is not None and 'Emission Color' in b.inputs:
            b.inputs['Emission Color'].default_value = emission
            b.inputs['Emission Strength'].default_value = emission_strength
    return m

m_tire = get_or_make_mat('Tire_Rubber', (0.025, 0.026, 0.028, 1.0), metallic=0.0, roughness=0.90)
m_rim = get_or_make_mat('Rim_Alloy', (0.72, 0.75, 0.78, 1.0), metallic=0.88, roughness=0.25)
m_rim_ring = get_or_make_mat('Beadlock_Ring', (0.06, 0.065, 0.075, 1.0), metallic=0.55, roughness=0.35)
m_alu = get_or_make_mat('Race_Aluminum', (0.76, 0.79, 0.83, 1.0), metallic=0.88, roughness=0.24)
m_chrome = get_or_make_mat('Chrome_Exhaust', (0.90, 0.92, 0.95, 1.0), metallic=0.96, roughness=0.12)
m_spring = get_or_make_mat('Shock_Spring', (0.95, 0.62, 0.02, 1.0), metallic=0.35, roughness=0.28)
m_led = get_or_make_mat('Headlight_LED', (0.92, 0.98, 1.0, 1.0), metallic=0.0, roughness=0.08,
                        emission=(0.82, 0.96, 1.0, 1.0), emission_strength=4.5)
m_dark = get_or_make_mat('Trim_Dark', (0.04, 0.045, 0.05, 1.0), metallic=0.1, roughness=0.55)
m_web = get_or_make_mat('Webbing_Black', (0.02, 0.022, 0.025, 1.0), metallic=0.0, roughness=0.88)

# ---- Mesh builders (bmesh helpers) ----
def add_tube(bm, pts, radius, segs=8, cap=True, mat_idx=0):
    """Sweep a circular cross-section along polyline `pts`."""
    rings = []
    for i, p in enumerate(pts):
        p = Vector(p)
        if i == 0:
            t = (Vector(pts[1]) - p).normalized()
        elif i == len(pts) - 1:
            t = (p - Vector(pts[i - 1])).normalized()
        else:
            t = ((Vector(pts[i + 1]) - p).normalized() + (p - Vector(pts[i - 1])).normalized()).normalized()
            if t.length < 1e-4:
                t = (Vector(pts[i + 1]) - p).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.92 else Vector((1, 0, 0))
        u = t.cross(up).normalized()
        v = t.cross(u).normalized()
        ring = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            co = p + (u * math.cos(a) + v * math.sin(a)) * radius
            ring.append(bm.verts.new(co))
        rings.append(ring)
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            s2 = (s + 1) % segs
            f = bm.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
            f.material_index = mat_idx; f.smooth = True
    if cap:
        f0 = bm.faces.new(list(reversed(rings[0]))); f0.material_index = mat_idx
        f1 = bm.faces.new(rings[-1]); f1.material_index = mat_idx

def add_helix(bm, p0, p1, coil_r, wire_r, turns=8, pts_per_turn=9, segs=6, mat_idx=0):
    p0, p1 = Vector(p0), Vector(p1)
    axis = p1 - p0; length = axis.length; d = axis / max(1e-6, length)
    up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
    u = d.cross(up).normalized(); v = d.cross(u).normalized()
    n = turns * pts_per_turn
    pts = []
    for i in range(n + 1):
        t = i / n
        ang = t * turns * 2 * math.pi
        pts.append(p0 + d * (t * length) + (u * math.cos(ang) + v * math.sin(ang)) * coil_r)
    add_tube(bm, pts, wire_r, segs=segs, cap=True, mat_idx=mat_idx)

def add_box(bm, center, size, rot_euler=(0, 0, 0), mat_idx=0):
    M = Matrix.Translation(Vector(center)) @ Matrix.Rotation(rot_euler[2], 4, 'Z') @ Matrix.Rotation(rot_euler[1], 4, 'Y') @ Matrix.Rotation(rot_euler[0], 4, 'X')
    M = M @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=M)
    for v in res['verts']:
        for f in v.link_faces:
            f.material_index = mat_idx

# ---- 1. Build 4 clean MX knobby wheels (Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR) ----
def build_wheel(name, center, radius, width, side_sign):
    """Build a centered MX wheel (origin at axle, X = axle axis)."""
    bm = bmesh.new()
    segs = 22
    half_w = width * 0.48
    rim_r = radius * 0.50
    # Tire cross-section profile (x, r) around axle X (mat 0 = Tire_Rubber)
    profile = [
        (-half_w * 0.80, rim_r * 0.98),
        (-half_w * 1.00, rim_r + (radius - rim_r) * 0.42),
        (-half_w * 0.96, radius * 0.93),
        (-half_w * 0.68, radius * 0.985),
        (0.0,            radius * 0.995),
        (half_w * 0.68,  radius * 0.985),
        (half_w * 0.96,  radius * 0.93),
        (half_w * 1.00,  rim_r + (radius - rim_r) * 0.42),
        (half_w * 0.80,  rim_r * 0.98),
    ]
    rings = []
    for px, pr in profile:
        ring = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            ring.append(bm.verts.new(Vector((px, math.cos(a) * pr, math.sin(a) * pr))))
        rings.append(ring)
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            s2 = (s + 1) % segs
            f = bm.faces.new((r0[s], r1[s], r1[s2], r0[s2]))
            f.material_index = 0; f.smooth = True

    # Knobby MX chevron lugs around tread (14 pairs, low-poly crisp blocks)
    lug_count = 14
    lug_h = radius * 0.055
    for i in range(lug_count):
        ang = 2 * math.pi * i / lug_count
        # Center + alternating shoulder lugs
        for row_x, phase, lw, ll in [
            (-half_w * 0.52, 0.0,   width * 0.24, radius * 0.14),
            (0.0,            0.18,  width * 0.28, radius * 0.12),
            (half_w * 0.52,  0.0,   width * 0.24, radius * 0.14),
        ]:
            a = ang + phase
            r_lug = radius * 0.98
            cy, cz = math.cos(a) * r_lug, math.sin(a) * r_lug
            M = Matrix.Translation(Vector((row_x, cy, cz))) @ Matrix.Rotation(a, 4, 'X')
            M = M @ Matrix.Diagonal((lw, lug_h * 1.4, ll, 1.0))
            res = bmesh.ops.create_cube(bm, size=1.0, matrix=M)
            for v in res['verts']:
                for f in v.link_faces:
                    f.material_index = 0

    # Deep-dish alloy rim barrel + outer beadlock ring + 4-spoke center hub (mat 1 = Rim_Alloy, mat 2 = Beadlock_Ring)
    rim_prof = [
        (-half_w * 0.78, rim_r * 1.01),
        (-half_w * 0.78, rim_r * 0.84),
        (-half_w * 0.18, rim_r * 0.76),
        (half_w * 0.18,  rim_r * 0.76),
        (half_w * 0.78,  rim_r * 0.84),
        (half_w * 0.78,  rim_r * 1.01),
    ]
    rrings = []
    for px, pr in rim_prof:
        ring = []
        for s in range(16):
            a = 2 * math.pi * s / 16
            ring.append(bm.verts.new(Vector((px, math.cos(a) * pr, math.sin(a) * pr))))
        rrings.append(ring)
    for i in range(len(rrings) - 1):
        r0, r1 = rrings[i], rrings[i + 1]
        mat_i = 2 if (i == 0 and side_sign < 0) or (i == len(rrings) - 2 and side_sign > 0) else 1
        for s in range(16):
            s2 = (s + 1) % 16
            f = bm.faces.new((r0[s], r1[s], r1[s2], r0[s2]))
            f.material_index = mat_i; f.smooth = True

    # Center hub disc + 4 thick alloy spokes
    hub_x = side_sign * half_w * 0.12
    res = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=12,
        radius1=rim_r * 0.36, radius2=rim_r * 0.30, depth=width * 0.34,
        matrix=Matrix.Translation(Vector((hub_x, 0, 0))) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    )
    for v in res['verts']:
        for f in v.link_faces: f.material_index = 2; f.smooth = True
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        M = Matrix.Translation(Vector((side_sign * half_w * 0.24, math.cos(a) * rim_r * 0.48, math.sin(a) * rim_r * 0.48)))
        M = M @ Matrix.Rotation(a, 4, 'X') @ Matrix.Diagonal((width * 0.10, rim_r * 0.65, rim_r * 0.16, 1.0))
        res = bmesh.ops.create_cube(bm, size=1.0, matrix=M)
        for v in res['verts']:
            for f in v.link_faces: f.material_index = 1

    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    me.materials.append(m_tire)
    me.materials.append(m_rim)
    me.materials.append(m_rim_ring)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.location = Vector(center)
    return ob

wheel_objs = []
for k in ('FL', 'FR', 'RL', 'RR'):
    w = WHEEL[k]
    side = 1 if 'L' in k else -1
    wheel_objs.append(build_wheel(f'Wheel_{k}', w['c'], w['r'], w['width'], side))

# ---- 2. Custom MX Race Upgrades ----
upg_bm = bmesh.new()
# Material indices on upgrades object:
# 0: Race_Aluminum, 1: Chrome_Exhaust, 2: Shock_Spring, 3: Headlight_LED, 4: Trim_Dark, 5: Webbing_Black

# 2a. Aluminum Nerf Bars + Heel Guards + Webbing Straps (both sides)
for sx in (-1, 1):
    # Outer U-frame rail
    add_tube(upg_bm, [
        (sx * 0.26, -0.34, 0.46),
        (sx * 0.56, -0.28, 0.46),
        (sx * 0.60, -0.05, 0.46),
        (sx * 0.60,  0.34, 0.46),
        (sx * 0.46,  0.46, 0.54),
        (sx * 0.28,  0.44, 0.56),
    ], radius=0.022, segs=8, mat_idx=0)
    # Footpeg crossbar
    add_tube(upg_bm, [(sx * 0.24, 0.08, 0.50), (sx * 0.59, 0.08, 0.48)], radius=0.020, segs=8, mat_idx=0)
    # Heel guard upper hoop
    add_tube(upg_bm, [
        (sx * 0.58, 0.24, 0.48),
        (sx * 0.54, 0.42, 0.72),
        (sx * 0.36, 0.44, 0.74),
        (sx * 0.30, 0.38, 0.56),
    ], radius=0.016, segs=7, mat_idx=0)
    # Black webbing net straps spanning the nerf bar footwell
    for y_web in (-0.18, -0.06, 0.06, 0.20):
        add_box(upg_bm, (sx * 0.43, y_web, 0.46), (0.30, 0.032, 0.008), mat_idx=5)
    for x_web in (0.36, 0.48):
        add_box(upg_bm, (sx * x_web, 0.02, 0.46), (0.032, 0.48, 0.008), mat_idx=5)

# 2b. Front Race Bumper (Baja / MX Stadium Bullbar)
# Lower swept bar + upper angled hoop + side wings + 3 vertical mud-screen bars
add_tube(upg_bm, [
    (-0.24, -1.04, 0.48),
    (-0.32, -1.26, 0.52),
    (-0.18, -1.35, 0.54),
    ( 0.18, -1.35, 0.54),
    ( 0.32, -1.26, 0.52),
    ( 0.24, -1.04, 0.48),
], radius=0.022, segs=8, mat_idx=0)
add_tube(upg_bm, [
    (-0.20, -1.06, 0.78),
    (-0.26, -1.27, 0.80),
    (-0.15, -1.33, 0.84),
    ( 0.15, -1.33, 0.84),
    ( 0.26, -1.27, 0.80),
    ( 0.20, -1.06, 0.78),
], radius=0.020, segs=8, mat_idx=0)
# Vertical stadium bars + corner posts
for bx, by in [(-0.26, -1.27), (-0.10, -1.34), (0.0, -1.345), (0.10, -1.34), (0.26, -1.27)]:
    add_tube(upg_bm, [(bx, by, 0.52), (bx, by + 0.01, 0.82)], radius=0.014, segs=6, mat_idx=0)
# Skid bash plate between lower bumper and frame
add_box(upg_bm, (0.0, -1.19, 0.48), (0.34, 0.26, 0.016), rot_euler=(0.24, 0, 0), mat_idx=0)

# 2c. Colored Coil-Over Shock Springs (twin front + rear mono-shock) + piggyback reservoirs
for sx in (-1, 1):
    p_top = Vector((sx * 0.25, -0.84, 0.94))
    p_bot = Vector((sx * 0.44, -0.92, 0.48))
    # Chrome damper shaft
    add_tube(upg_bm, [p_top, p_bot], radius=0.016, segs=8, mat_idx=1)
    # Helical colored coil spring
    add_helix(upg_bm, p_top.lerp(p_bot, 0.14), p_top.lerp(p_bot, 0.82),
              coil_r=0.044, wire_r=0.011, turns=7, pts_per_turn=8, segs=6, mat_idx=2)
    # Piggyback reservoir canister at top
    add_tube(upg_bm, [p_top + Vector((sx * 0.05, -0.03, -0.02)), p_top + Vector((sx * 0.07, -0.03, -0.18))],
             radius=0.022, segs=8, mat_idx=2)

# Rear mono-shock
r_top = Vector((0.0, 0.26, 0.90))
r_bot = Vector((0.0, 0.56, 0.48))
add_tube(upg_bm, [r_top, r_bot], radius=0.018, segs=8, mat_idx=1)
add_helix(upg_bm, r_top.lerp(r_bot, 0.15), r_top.lerp(r_bot, 0.85),
          coil_r=0.052, wire_r=0.013, turns=7, pts_per_turn=8, segs=6, mat_idx=2)

# 2d. Dual Chrome Exhaust Tips (twin canisters under rear fender)
for sx in (-1, 1):
    # Header mid-pipe entering canister
    add_tube(upg_bm, [
        (sx * 0.15, 0.28, 0.78),
        (sx * 0.22, 0.52, 0.86),
        (sx * 0.24, 0.68, 0.92),
    ], radius=0.024, segs=8, mat_idx=1)
    # Race muffler canister body
    add_tube(upg_bm, [
        (sx * 0.24, 0.68, 0.92),
        (sx * 0.25, 1.04, 1.00),
    ], radius=0.052, segs=12, mat_idx=1)
    # Dark billet end-cap ring + protruding chrome slash-cut tip
    add_tube(upg_bm, [
        (sx * 0.25, 1.03, 0.998),
        (sx * 0.25, 1.07, 1.006),
    ], radius=0.048, segs=12, mat_idx=4)
    add_tube(upg_bm, [
        (sx * 0.25, 1.06, 1.004),
        (sx * 0.25, 1.15, 1.022),
    ], radius=0.030, segs=10, mat_idx=1)
    # Dark inner bore
    add_tube(upg_bm, [
        (sx * 0.25, 1.12, 1.016),
        (sx * 0.25, 1.152, 1.023),
    ], radius=0.021, segs=8, mat_idx=5)

# 2e. Glowing Twin Raptor-Eye LED Headlight Lenses
for sx in (-1, 1):
    # Dark housing bezel tucked into front fender eye sockets
    add_box(upg_bm, (sx * 0.28, -0.96, 1.06), (0.16, 0.07, 0.08),
            rot_euler=(0.14, sx * -0.16, sx * -0.30), mat_idx=4)
    # Emissive LED lens flush with bezel front
    add_box(upg_bm, (sx * 0.285, -0.992, 1.062), (0.14, 0.025, 0.06),
            rot_euler=(0.14, sx * -0.16, sx * -0.30), mat_idx=3)

bmesh.ops.triangulate(upg_bm, faces=upg_bm.faces)
bmesh.ops.recalc_face_normals(upg_bm, faces=upg_bm.faces)
upg_me = bpy.data.meshes.new('Raptor_Upgrades')
upg_bm.to_mesh(upg_me); upg_bm.free()
for mat in (m_alu, m_chrome, m_spring, m_led, m_dark, m_web):
    upg_me.materials.append(mat)
upg_ob = bpy.data.objects.new('Raptor_Upgrades', upg_me)
scene.collection.objects.link(upg_ob)

# ---- 3. Final normalization check (tire bottoms flush at z=0, centered X/Y, length ~2.75m) ----
all_objs = [body, upg_ob] + wheel_objs
bpy.context.view_layer.update()
mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
for o in all_objs:
    for v in o.data.vertices:
        w = o.matrix_world @ v.co
        mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
print('PRE_NORM size', tuple(round(c, 3) for c in (mx - mn)), 'min', tuple(round(c, 3) for c in mn), 'max', tuple(round(c, 3) for c in mx))

# Scale uniformly to 2.75m length first, then shift X/Y centered and Z bottom flush at 0.0
cur_len = mx.y - mn.y
sc = 2.75 / cur_len
if abs(sc - 1.0) > 1e-4:
    for o in all_objs:
        if o.name.startswith('Wheel_'):
            o.location *= sc
            o.data.transform(Matrix.Scale(sc, 4))
        else:
            o.data.transform(Matrix.Scale(sc, 4))
    bpy.context.view_layer.update()
    mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
    for o in all_objs:
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))

shift = Vector((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z))
for o in all_objs:
    if o.name.startswith('Wheel_'):
        o.location += shift
    else:
        o.data.transform(Matrix.Translation(shift))
bpy.context.view_layer.update()

# Report final stats + rider landmark coords (Blender X, Y, Z where -Y = forward)
total_tris = 0
mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
for o in all_objs:
    t = len(o.data.polygons)
    total_tris += t
    print('NODE', o.name, 'tris', t, 'loc', tuple(round(c, 3) for c in o.location))
    for v in o.data.vertices:
        w = o.matrix_world @ v.co
        mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
print('FINAL_TRIS', total_tris, 'size(X,Y,Z)', tuple(round(c, 3) for c in (mx - mn)),
      'min', tuple(round(c, 3) for c in mn), 'max', tuple(round(c, 3) for c in mx))

# Measure exact normalized handlebar grip, saddle, and footpeg positions for the MX rider
bvs = [body.matrix_world @ v.co for v in body.data.vertices]
grips = [v for v in bvs if abs(v.x) > 0.34 and v.z > mx.z - 0.16]
if grips:
    print('NORM_GRIP (+/-x, y, z):',
          round(sum(abs(v.x) for v in grips) / len(grips), 3),
          round(sum(v.y for v in grips) / len(grips), 3),
          round(sum(v.z for v in grips) / len(grips), 3))
for y0 in (-0.2, 0.0, 0.2, 0.4, 0.6, 0.8):
    band = [v.z for v in bvs if abs(v.x) < 0.12 and abs(v.y - y0) < 0.08]
    if band:
        print(f'NORM_SADDLE y={y0:+.1f} z_top={max(band):.3f}')
print('NORM_PEG (+/-x, y, z):', round(0.45 * sc, 3), round(0.08 * sc + shift.y, 3), round(0.50 * sc + shift.z, 3))

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB')
print('EXPORTED', OUT_GLB)
