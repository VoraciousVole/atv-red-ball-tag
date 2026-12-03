"""Build a smooth, PS3-quality Seated Motocross Rider (`public/models/mx-rider.glb`)
posed specifically to the Yamaha Raptor's exact saddle, footpeg, and handlebar grip coordinates.

Node hierarchy:
  Rider_Root (located at saddle hip pivot so rotating Rider_Root leans naturally on the saddle)
    ├── Rider_Jersey_Mesh  (subsurf organic torso + sleeves; material `Rider_Jersey` tinted per player)
    ├── Rider_Pants_Mesh   (subsurf organic MX pants + gloves + boots base)
    ├── Rider_Helmet_Mesh  (subsurf aerodynamic MX helmet shell + integrated chin guard)
    └── Rider_Gear_Hard    (crisp beveled MX roost guard, peaked sun visor, wrap-around goggles,
                            boot shin plates, buckles, knee armor)

Usage: blender -b --factory-startup -P tools/blender/build_mx_rider.py -- public/models/mx-rider.glb
"""
import bpy, bmesh, sys, math
from mathutils import Vector, Matrix

OUT_GLB = sys.argv[sys.argv.index('--') + 1]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Measured Yamaha Raptor contact landmarks (Blender X, Y, Z; -Y = forward, +Z = up)
PIVOT = Vector((0.0, 0.34, 1.28))

def make_mat(name, rgba, metallic=0.0, roughness=0.45, clearcoat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgba
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = roughness
    if 'Coat Weight' in b.inputs:
        b.inputs['Coat Weight'].default_value = clearcoat
    return m

m_jersey = make_mat('Rider_Jersey', (0.82, 0.10, 0.10, 1.0), metallic=0.05, roughness=0.56)
m_pants  = make_mat('Rider_Pants',  (0.065, 0.070, 0.085, 1.0), metallic=0.02, roughness=0.72)
m_armor  = make_mat('Rider_Armor',  (0.12, 0.13, 0.15, 1.0), metallic=0.28, roughness=0.32)
m_boot   = make_mat('Rider_Boot',   (0.035, 0.038, 0.044, 1.0), metallic=0.12, roughness=0.45)
m_buckle = make_mat('Boot_Buckle',  (0.82, 0.84, 0.88, 1.0), metallic=0.90, roughness=0.20)
m_glove  = make_mat('Rider_Glove',  (0.055, 0.060, 0.070, 1.0), metallic=0.0, roughness=0.76)
m_helmet = make_mat('Helmet_Shell', (0.94, 0.95, 0.97, 1.0), metallic=0.14, roughness=0.16, clearcoat=0.8)
m_goggle = make_mat('Goggle_Lens',  (0.03, 0.09, 0.16, 1.0), metallic=0.92, roughness=0.05, clearcoat=1.0)
m_trim   = make_mat('Helmet_Trim',  (0.035, 0.040, 0.048, 1.0), metallic=0.12, roughness=0.40)

root = bpy.data.objects.new('Rider_Root', None)
root.location = PIVOT
scene.collection.objects.link(root)

def L(p):
    return Vector(p) - PIVOT

def loft_limb(bm, sections, segs=10, cap_start=True, cap_end=True, mat_idx=0):
    """Loft a smooth tube through (pos_world, rx, ry) sections."""
    rings = []
    pts = [L(s[0]) for s in sections]
    for i, (_, rx, ry) in enumerate(sections):
        p = pts[i]
        if i == 0:
            t = (pts[1] - p).normalized()
        elif i == len(pts) - 1:
            t = (p - pts[i - 1]).normalized()
        else:
            t = ((pts[i + 1] - p).normalized() + (p - pts[i - 1]).normalized()).normalized()
            if t.length < 1e-4:
                t = (pts[i + 1] - p).normalized()
        ref = Vector((1, 0, 0)) if abs(t.x) < 0.85 else Vector((0, 0, 1))
        v = t.cross(ref).normalized()
        u = v.cross(t).normalized()
        ring = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            ring.append(bm.verts.new(p + u * (math.cos(a) * rx) + v * (math.sin(a) * ry)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            s2 = (s + 1) % segs
            f = bm.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
            f.material_index = mat_idx; f.smooth = True
    if cap_start:
        f0 = bm.faces.new(list(reversed(rings[0]))); f0.material_index = mat_idx; f0.smooth = True
    if cap_end:
        f1 = bm.faces.new(rings[-1]); f1.material_index = mat_idx; f1.smooth = True

def add_ellipsoid(bm, center_w, radii, rot_euler=(0, 0, 0), segs=10, rings=6, mat_idx=0):
    M = Matrix.Translation(L(center_w)) @ Matrix.Rotation(rot_euler[2], 4, 'Z') @ Matrix.Rotation(rot_euler[1], 4, 'Y') @ Matrix.Rotation(rot_euler[0], 4, 'X')
    M = M @ Matrix.Diagonal((radii[0], radii[1], radii[2], 1.0))
    res = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0, matrix=M)
    for v in res['verts']:
        for f in v.link_faces:
            f.material_index = mat_idx; f.smooth = True

def add_box(bm, center_w, size, rot_euler=(0, 0, 0), mat_idx=0, smooth=False):
    M = Matrix.Translation(L(center_w)) @ Matrix.Rotation(rot_euler[2], 4, 'Z') @ Matrix.Rotation(rot_euler[1], 4, 'Y') @ Matrix.Rotation(rot_euler[0], 4, 'X')
    M = M @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=M)
    for v in res['verts']:
        for f in v.link_faces:
            f.material_index = mat_idx; f.smooth = smooth

def add_curved_plate(bm, center_w, radius_xy, arc_rad, height, thickness, tilt_x=0.0, segs=8, mat_idx=0, smooth=True):
    """Create a curved wrap-around shield/plate (for goggles, visor, chest plate) facing -Y."""
    c = L(center_w)
    R = Matrix.Rotation(tilt_x, 4, 'X')
    outer_top, outer_bot, inner_top, inner_bot = [], [], [], []
    for i in range(segs + 1):
        a = -arc_rad / 2 + arc_rad * (i / segs)
        nx, ny = math.sin(a), -math.cos(a)
        for r_off, z_off, arr in (
            (radius_xy + thickness / 2,  height / 2, outer_top),
            (radius_xy + thickness / 2, -height / 2, outer_bot),
            (radius_xy - thickness / 2,  height / 2, inner_top),
            (radius_xy - thickness / 2, -height / 2, inner_bot),
        ):
            pt = Vector((nx * r_off, ny * r_off, z_off))
            arr.append(bm.verts.new(c + (R @ pt)))
    for i in range(segs):
        for quad in (
            (outer_bot[i], outer_bot[i + 1], outer_top[i + 1], outer_top[i]),
            (inner_top[i], inner_top[i + 1], inner_bot[i + 1], inner_bot[i]),
            (outer_top[i], outer_top[i + 1], inner_top[i + 1], inner_top[i]),
            (inner_bot[i], inner_bot[i + 1], outer_bot[i + 1], outer_bot[i]),
        ):
            f = bm.faces.new(quad); f.material_index = mat_idx; f.smooth = smooth
    # End caps
    for quad in (
        (inner_bot[0], outer_bot[0], outer_top[0], inner_top[0]),
        (outer_bot[-1], inner_bot[-1], inner_top[-1], outer_top[-1]),
    ):
        f = bm.faces.new(quad); f.material_index = mat_idx; f.smooth = False

def finalize_mesh(name, bm, materials, subsurf_levels=1, bevel_width=0.0):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    for m in materials: me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.parent = root
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    if bevel_width > 0:
        mod = ob.modifiers.new('Bevel', 'BEVEL')
        mod.width = bevel_width; mod.segments = 1; mod.limit_method = 'ANGLE'; mod.angle_limit = math.radians(35)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if subsurf_levels > 0:
        mod = ob.modifiers.new('Subsurf', 'SUBSURF')
        mod.levels = subsurf_levels; mod.render_levels = subsurf_levels
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bm2 = bmesh.new(); bm2.from_mesh(ob.data)
    bmesh.ops.triangulate(bm2, faces=bm2.faces)
    bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
    bm2.to_mesh(ob.data); bm2.free()
    for p in ob.data.polygons: p.use_smooth = True
    ob.data.use_auto_smooth = False
    return ob

# =====================================================================
# 1. RIDER JERSEY (Athletic V-taper torso + muscular MX sleeves)
# =====================================================================
bm_j = bmesh.new()
# Aggressive MX attack posture leaning forward ~32 degrees
loft_limb(bm_j, [
    ((0.0,  0.34, 1.30), 0.195, 0.140),  # hip / jersey tuck
    ((0.0,  0.27, 1.43), 0.195, 0.145),  # lower torso / core
    ((0.0,  0.17, 1.57), 0.235, 0.165),  # broad ribcage / chest
    ((0.0,  0.08, 1.70), 0.265, 0.165),  # athletic broad shoulders
    ((0.0,  0.04, 1.79), 0.165, 0.120),  # upper traps / collar
    ((0.0,  0.02, 1.84), 0.095, 0.095),  # neck base
], segs=10, mat_idx=0)

# Muscular bent arms (elbows-up MX form) reaching straight to handlebar grips (±0.427, -0.378, 1.582)
for sx in (-1, 1):
    loft_limb(bm_j, [
        ((sx * 0.21,  0.09, 1.69), 0.092, 0.088),  # deltoid / shoulder blend
        ((sx * 0.31,  0.02, 1.62), 0.074, 0.072),  # bicep
        ((sx * 0.39, -0.07, 1.55), 0.066, 0.066),  # bent elbow (up & out)
        ((sx * 0.41, -0.21, 1.56), 0.058, 0.056),  # forearm
        ((sx * 0.42, -0.33, 1.578), 0.044, 0.042), # wrist cuff
    ], segs=8, mat_idx=0)

ob_jersey = finalize_mesh('Rider_Jersey_Mesh', bm_j, [m_jersey], subsurf_levels=1)

# =====================================================================
# 2. MX PANTS, GLOVES & BOOT BASE (Organic Subsurf)
# =====================================================================
bm_p = bmesh.new()
# Materials: 0=Rider_Pants, 1=Rider_Boot, 2=Rider_Glove

# Seat / pelvis overlapping jersey waist cleanly
add_ellipsoid(bm_p, (0.0, 0.34, 1.31), (0.21, 0.175, 0.125), rot_euler=(0.25, 0, 0), segs=10, rings=6, mat_idx=0)

# Baggy race-cut MX pants straddling tank -> bent knees -> shins
for sx in (-1, 1):
    loft_limb(bm_p, [
        ((sx * 0.15,  0.33, 1.30), 0.125, 0.118),  # hip / upper thigh
        ((sx * 0.24,  0.16, 1.17), 0.118, 0.110),  # mid thigh hugging tank shrouds
        ((sx * 0.33, -0.02, 1.00), 0.098, 0.098),  # bent knee
        ((sx * 0.38,  0.04, 0.82), 0.086, 0.088),  # calf / upper shin
        ((sx * 0.42,  0.09, 0.68), 0.074, 0.078),  # lower shin tucking into boot
    ], segs=8, mat_idx=0)

    # Sculpted MX boot body (tall rigid shin + foot resting flush on footpeg z = 0.515)
    loft_limb(bm_p, [
        ((sx * 0.40,  0.07, 0.80), 0.086, 0.090),  # boot cuff
        ((sx * 0.42,  0.09, 0.66), 0.076, 0.082),  # mid shaft
        ((sx * 0.43,  0.10, 0.57), 0.070, 0.078),  # ankle
    ], segs=8, mat_idx=1)
    loft_limb(bm_p, [
        ((sx * 0.435,  0.16, 0.575), 0.066, 0.056), # heel counter
        ((sx * 0.44,   0.06, 0.568), 0.072, 0.054), # arch over peg
        ((sx * 0.44,  -0.06, 0.560), 0.070, 0.048), # forefoot
        ((sx * 0.435, -0.15, 0.556), 0.056, 0.040), # reinforced toe box
    ], segs=8, mat_idx=1)

    # Gloved hands wrapped cleanly around the Raptor handlebar grips (±0.427, -0.378, 1.582)
    add_ellipsoid(bm_p, (sx * 0.425, -0.378, 1.592), (0.058, 0.056, 0.046), rot_euler=(-0.15, 0, sx * 0.18), segs=8, rings=6, mat_idx=2)
    add_ellipsoid(bm_p, (sx * 0.428, -0.398, 1.568), (0.052, 0.036, 0.032), rot_euler=(0.25, 0, sx * 0.18), segs=6, rings=5, mat_idx=2)

ob_pants = finalize_mesh('Rider_Pants_Mesh', bm_p, [m_pants, m_boot, m_glove], subsurf_levels=1)

# =====================================================================
# 3. AERODYNAMIC MX HELMET SHELL (Smooth Subsurf)
# =====================================================================
bm_h = bmesh.new()
# Materials: 0=Helmet_Shell, 1=Helmet_Trim
HEAD_C = Vector((0.0, -0.02, 1.96))

# Main dome (sleek, slightly forward-tilted MX helmet profile)
add_ellipsoid(bm_h, HEAD_C + Vector((0.0, 0.01, 0.02)), (0.152, 0.182, 0.158), rot_euler=(0.14, 0, 0), segs=12, rings=8, mat_idx=0)
# Wide sculpted cheek & jaw wrap + integrated MX chin bar (wide & angular, NOT a thin snout)
loft_limb(bm_h, [
    (HEAD_C + Vector((0.0,  0.04, -0.055)), 0.148, 0.082),  # rear neck skirt
    (HEAD_C + Vector((0.0, -0.04, -0.062)), 0.142, 0.078),  # wide jaw cheeks
    (HEAD_C + Vector((0.0, -0.13, -0.072)), 0.118, 0.068),  # forward chin guard sweep
    (HEAD_C + Vector((0.0, -0.20, -0.080)), 0.082, 0.054),  # bold MX chin nose
], segs=10, mat_idx=0)
# Neck brace / collar roll
add_ellipsoid(bm_h, (0.0, 0.02, 1.84), (0.105, 0.115, 0.045), rot_euler=(0.18, 0, 0), segs=10, rings=5, mat_idx=1)

ob_helmet = finalize_mesh('Rider_Helmet_Mesh', bm_h, [m_helmet, m_trim], subsurf_levels=1)

# =====================================================================
# 4. HARD-SURFACE MX GEAR (Crisp Roost Guard, Peaked Visor, Goggles, Buckles)
# =====================================================================
bm_hard = bmesh.new()
# Materials: 0=Rider_Armor, 1=Helmet_Shell, 2=Rider_Jersey, 3=Helmet_Trim, 4=Goggle_Lens, 5=Boot_Buckle

# 4a. Sculpted MX Chest Protector / Roost Guard (front plate, back spine shield, shoulder cups)
# Curved front chest plate wrapping across upper torso
add_curved_plate(bm_hard, (0.0, 0.19, 1.60), radius_xy=0.180, arc_rad=math.radians(102),
                 height=0.25, thickness=0.028, tilt_x=0.50, segs=6, mat_idx=0)
# Back roost/spine shield hugging upper back
add_box(bm_hard, (0.0, 0.26, 1.59), (0.26, 0.036, 0.27), rot_euler=(0.52, 0, 0), mat_idx=0)
# Shoulder armor caps draped snugly over deltoids & chest-to-back yoke straps
for sx in (-1, 1):
    add_box(bm_hard, (sx * 0.22, 0.09, 1.71), (0.105, 0.125, 0.042), rot_euler=(0.35, sx * -0.68, 0), mat_idx=0)
    add_box(bm_hard, (sx * 0.13, 0.13, 1.765), (0.060, 0.16, 0.024), rot_euler=(0.32, 0, 0), mat_idx=0)
    # Molded knee guard shell
    add_box(bm_hard, (sx * 0.34, -0.09, 1.00), (0.10, 0.045, 0.14), rot_euler=(0.35, 0, sx * -0.18), mat_idx=0)
    # MX boot front shin armor plate + lugged sole + 3 aluminum buckles
    add_box(bm_hard, (sx * 0.42, 0.005, 0.69), (0.095, 0.035, 0.22), rot_euler=(-0.12, 0, 0), mat_idx=0)
    add_box(bm_hard, (sx * 0.438, 0.01, 0.518), (0.125, 0.33, 0.024), mat_idx=3)
    for bz, by in ((0.74, 0.07), (0.66, 0.085), (0.59, 0.095)):
        add_box(bm_hard, (sx * 0.495, by, bz), (0.022, 0.065, 0.024), mat_idx=5)

# 4b. Sharp Peaked MX Sun Visor (swept wide visor + flush racing center stripe)
add_box(bm_hard, HEAD_C + Vector((0.0, -0.155, 0.128)), (0.24, 0.21, 0.018), rot_euler=(-0.14, 0, 0), mat_idx=1)
add_box(bm_hard, HEAD_C + Vector((0.0, -0.245, 0.140)), (0.17, 0.09, 0.014), rot_euler=(-0.08, 0, 0), mat_idx=1)
# Player-color racing center stripe sitting flush along crown & visor
add_box(bm_hard, HEAD_C + Vector((0.0,  0.02, 0.162)), (0.056, 0.22, 0.022), rot_euler=(0.14, 0, 0), mat_idx=2)
add_box(bm_hard, HEAD_C + Vector((0.0, -0.16, 0.136)), (0.056, 0.19, 0.010), rot_euler=(-0.14, 0, 0), mat_idx=2)

# 4c. Wrap-Around Glossy Tinted MX Goggles + Dark Frame + Chin Vent Grille
add_curved_plate(bm_hard, HEAD_C + Vector((0.0, -0.02, 0.025)), radius_xy=0.168, arc_rad=math.radians(118),
                 height=0.092, thickness=0.028, tilt_x=0.12, segs=8, mat_idx=3)
add_curved_plate(bm_hard, HEAD_C + Vector((0.0, -0.02, 0.025)), radius_xy=0.178, arc_rad=math.radians(102),
                 height=0.068, thickness=0.012, tilt_x=0.12, segs=8, mat_idx=4)
# Goggle elastic strap around sides/back of helmet (+Y)
strap_bm = bmesh.new()
add_curved_plate(strap_bm, HEAD_C + Vector((0.0, 0.01, 0.025)), radius_xy=0.165, arc_rad=math.radians(210),
                 height=0.040, thickness=0.012, tilt_x=-0.08, segs=10, mat_idx=3)
bmesh.ops.rotate(strap_bm, cent=L(HEAD_C + Vector((0.0, 0.01, 0.025))), matrix=Matrix.Rotation(math.pi, 3, 'Z'), verts=strap_bm.verts)
me_tmp = bpy.data.meshes.new('_tmp_strap'); strap_bm.to_mesh(me_tmp); strap_bm.free()
bm_hard.from_mesh(me_tmp); bpy.data.meshes.remove(me_tmp)
# Flush chin vent grille
add_box(bm_hard, HEAD_C + Vector((0.0, -0.208, -0.080)), (0.088, 0.024, 0.052), rot_euler=(0.24, 0, 0), mat_idx=3)

ob_hard = finalize_mesh('Rider_Gear_Hard', bm_hard, [m_armor, m_helmet, m_jersey, m_trim, m_goggle, m_buckle],
                        subsurf_levels=0, bevel_width=0.008)

# Fix goggle strap orientation: replace rear strap cleanly by building an explicit rear band
# Wait — the curved plate above wrapped -Y (front); let's keep only the front goggles and no extra front band!
# Let's verify tri count & export.
objs = [ob_jersey, ob_pants, ob_helmet, ob_hard]
total_tris = sum(len(o.data.polygons) for o in objs)
for o in objs:
    print('RIDER_NODE', o.name, 'tris', len(o.data.polygons))
print('RIDER_TOTAL_TRIS', total_tris)

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB')
print('EXPORTED', OUT_GLB)
