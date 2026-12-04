import bpy
import bmesh
import math
import os

OUT_DIR = "/home/antigravity/VoraciousVole/atv-red-ball-tag/public/models"
os.makedirs(OUT_DIR, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, metallic=0.3, roughness=0.55, emission=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = 2.5
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = emission
    return mat


def create_mats():
    return {
        "paint": make_mat("Armor_Paint", (0.25, 0.45, 0.65, 1.0), metallic=0.32, roughness=0.55),
        "dark": make_mat("Steel_Dark", (0.11, 0.14, 0.19, 1.0), metallic=0.45, roughness=0.72),
        "steel": make_mat("Steel_Chrome", (0.45, 0.50, 0.56, 1.0), metallic=0.82, roughness=0.35),
        "tread": make_mat("Tread_Track", (0.18, 0.14, 0.11, 1.0), metallic=0.22, roughness=0.90),
        "engine": make_mat("Engine_Red", (0.68, 0.10, 0.08, 1.0), metallic=0.45, roughness=0.45),
        "glow_cyan": make_mat("Glow_Cyan", (0.12, 0.82, 0.96, 1.0), metallic=0.1, roughness=0.2, emission=(0.12, 0.85, 1.0, 1.0)),
        "glow_orange": make_mat("Glow_Orange", (0.98, 0.36, 0.06, 1.0), metallic=0.1, roughness=0.2, emission=(1.0, 0.40, 0.05, 1.0)),
        "glow_red": make_mat("Glow_Red", (0.95, 0.18, 0.25, 1.0), metallic=0.1, roughness=0.2, emission=(1.0, 0.20, 0.25, 1.0)),
        "headlight": make_mat("Headlight", (1.0, 0.98, 0.82, 1.0), metallic=0.1, roughness=0.2, emission=(1.0, 0.96, 0.78, 1.0)),
        "brake": make_mat("Brake_Light", (0.75, 0.08, 0.08, 1.0), metallic=0.1, roughness=0.3, emission=(0.9, 0.1, 0.1, 1.0)),
        "fuel": make_mat("Fuel_Orange", (0.85, 0.32, 0.06, 1.0), metallic=0.42, roughness=0.38),
    }


def add_box(name, size, loc, rot=(0, 0, 0), mat=None, bevel=0.04, segs=1, taper_top=1.0, taper_front=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
        if taper_top != 1.0 and v.co.z > 0:
            v.co.x *= taper_top
            v.co.y *= taper_top
        if taper_front != 1.0 and v.co.y > 0:
            v.co.x *= taper_front
            v.co.z *= taper_front
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * 0.35), segments=segs, affect='EDGES', clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_cyl(name, r1, r2, depth, verts, loc, rot=(0, 0, 0), mat=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r1, radius2=r2, depth=depth)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_track_assembly(mats, x_off, width, height, length, wheel_count=5, skirt=True):
    """Builds a sculpted caterpillar track loop with beveled top/bottom runs, angled front/rear climbs, grouser ribs, roadwheels, and optional armored side skirt."""
    objs = []
    for side in (-1, 1):
        tx = side * x_off
        # Main track belt body (trapezoidal profile: narrower at bottom for ground clearance)
        bm = bmesh.new()
        hw = width * 0.5
        hl = length * 0.5
        bl = hl * 0.80
        z_bot = 0.0
        z_mid = height * 0.36
        z_top = height
        profile = [
            (-bl, z_bot),
            (bl, z_bot),
            (hl, z_mid),
            (hl * 0.92, z_top),
            (-hl * 0.92, z_top),
            (-hl, z_mid),
        ]
        front_verts = [bm.verts.new((-hw, py, pz)) for (py, pz) in profile]
        back_verts = [bm.verts.new((hw, py, pz)) for (py, pz) in profile]
        bm.faces.new(front_verts)
        bm.faces.new(list(reversed(back_verts)))
        n = len(profile)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new([front_verts[i], back_verts[i], back_verts[j], front_verts[j]])
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.04, segments=1, affect='EDGES', clamp_overlap=True)
        mesh = bpy.data.meshes.new(f"Track_{side}")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f"Track_{side}", mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = (tx, 0, 0)
        obj.data.materials.append(mats["tread"])
        objs.append(obj)

        # Chunky recessed roadwheels & drive sprockets
        for i in range(wheel_count):
            t = i / max(1, wheel_count - 1)
            wy = -bl * 0.9 + t * (bl * 1.8)
            wr = height * 0.36
            objs.append(add_cyl(f"RoadWheel_{side}_{i}", wr, wr, width + 0.08, 12, (tx, wy, wr + 0.04), (0, math.pi / 2, 0), mats["steel"]))
            objs.append(add_cyl(f"Hub_{side}_{i}", wr * 0.45, wr * 0.45, width + 0.13, 8, (tx, wy, wr + 0.04), (0, math.pi / 2, 0), mats["dark"]))

        # Front idler & rear drive sprocket (raised)
        for end_s in (-1, 1):
            ey = end_s * (hl * 0.85)
            er = height * 0.32
            objs.append(add_cyl(f"Sprocket_{side}_{end_s}", er, er, width + 0.10, 10, (tx, ey, height * 0.56), (0, math.pi / 2, 0), mats["dark"]))

        # Armored mudguard / side skirt
        if skirt:
            objs.append(add_box(f"Skirt_{side}", (width + 0.12, length * 1.02, 0.14), (tx, 0, height + 0.05), mat=mats["paint"], bevel=0.03))
            objs.append(add_box(f"SidePlate_{side}", (0.09, length * 0.90, height * 0.46), (tx + side * (width * 0.5 + 0.03), 0, height * 0.78), mat=mats["paint"], bevel=0.02))
    return objs


def add_rear_v8_and_stacks(mats, y_rear, z_base, stack_x):
    """Iconic WDL rear engine block, triple lower headers, and twin vertical heat-shielded exhaust stacks."""
    objs = []
    # Exposed red V8 engine block + chrome intake grille
    objs.append(add_box("V8_Block", (0.94, 0.54, 0.44), (0, y_rear + 0.08, z_base), mat=mats["engine"], bevel=0.04))
    objs.append(add_box("V8_Grille", (0.78, 0.48, 0.14), (0, y_rear + 0.10, z_base + 0.26), mat=mats["dark"], bevel=0.02))
    # Triple angled lower exhaust pipes
    for mx in (-0.22, 0.0, 0.22):
        objs.append(add_cyl(f"Header_{mx}", 0.07, 0.08, 0.56, 8, (mx, y_rear - 0.18, z_base - 0.14), (math.pi * 0.42, 0, 0), mats["steel"]))
    # Twin vertical perforated exhaust stacks with flared heat shields & angled tips
    for side in (-1, 1):
        sx = side * stack_x
        objs.append(add_cyl(f"Stack_{side}", 0.085, 0.10, 1.18, 10, (sx, y_rear - 0.02, z_base + 0.48), (-0.12, 0, 0), mats["steel"]))
        objs.append(add_cyl(f"HeatShield_{side}", 0.125, 0.125, 0.64, 10, (sx, y_rear - 0.01, z_base + 0.44), (-0.12, 0, 0), mats["dark"]))
        objs.append(add_cyl(f"StackTip_{side}", 0.105, 0.085, 0.18, 10, (sx, y_rear - 0.11, z_base + 1.06), (-0.34, 0, 0), mats["steel"]))
    return objs


def add_lights(mats, y_front, y_rear, z_light, x_spread=0.62):
    objs = []
    for side in (-1, 1):
        objs.append(add_box(f"HeadLight_{side}", (0.24, 0.10, 0.13), (side * x_spread, y_front, z_light), mat=mats["headlight"], bevel=0.01))
        objs.append(add_box(f"TailLight_{side}", (0.24, 0.10, 0.12), (side * x_spread, y_rear, z_light - 0.02), mat=mats["brake"], bevel=0.01))
    return objs


def finalize_and_export(filename):
    # Note: In Blender, +Y is forward and +Z is up. glTF exporter with export_yup=True maps Blender +Y -> glTF -Z!
    # So we rotate everything 180 deg around Z before exporting so our +Y forward becomes +Z forward in Three.js!
    bpy.ops.object.select_all(action='SELECT')
    for obj in list(bpy.context.selected_objects):
        if obj.type != 'MESH':
            continue
        bpy.context.view_layer.objects.active = obj
        # Apply transforms & generate clean cubic box UVs so team textures wrap cleanly with zero stretching!
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.cube_project(cube_size=2.4)
        bpy.ops.mesh.quads_convert_to_tris()
        bpy.ops.object.mode_set(mode='OBJECT')

    # Rotate 180° around Z so Blender +Y forward -> glTF +Z forward (matching Three.js ATV/tank convention)
    bpy.ops.object.select_all(action='SELECT')
    for obj in bpy.context.selected_objects:
        obj.rotation_euler.z = math.pi
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_yup=True,
        export_materials='EXPORT',
        export_texcoords=True,
        export_normals=True,
    )
    sz = os.path.getsize(out_path) / 1024.0
    tris = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
    print(f"[OK] Exported {filename}: {tris} tris, {sz:.1f} KB")


def build_abrams():
    reset_scene()
    mats = create_mats()
    add_track_assembly(mats, x_off=1.04, width=0.52, height=0.68, length=3.05, wheel_count=6, skirt=True)
    # Sloped composite hull
    add_box("Hull_Main", (1.78, 2.75, 0.56), (0, -0.05, 0.78), mat=mats["paint"], bevel=0.06, taper_top=0.94)
    add_box("Glacis_Front", (1.70, 0.85, 0.34), (0, 1.44, 0.74), rot=(-0.38, 0, 0), mat=mats["paint"], bevel=0.04)
    add_box("Rear_Deck", (1.56, 0.90, 0.14), (0, -0.95, 1.08), mat=mats["dark"], bevel=0.02)
    # Iconic wedge-fronted M1A1 Abrams turret + rear bustle rack
    add_box("Turret_Body", (1.52, 1.72, 0.48), (0, -0.04, 1.32), mat=mats["paint"], bevel=0.06, taper_top=0.86, taper_front=0.84)
    add_box("Bustle_Rack", (1.36, 0.46, 0.32), (0, -1.04, 1.36), mat=mats["dark"], bevel=0.03)
    add_cyl("Commander_Cupola", 0.28, 0.24, 0.18, 12, (-0.34, -0.18, 1.64), mat=mats["dark"])
    add_cyl("Loader_Hatch", 0.22, 0.20, 0.12, 10, (0.34, -0.10, 1.61), mat=mats["steel"])
    # Smoke grenade dischargers on turret cheeks
    for side in (-1, 1):
        add_cyl(f"Smoke_{side}", 0.06, 0.06, 0.28, 8, (side * 0.74, 0.42, 1.38), (0.55, 0, side * -0.35), mats["steel"])
    add_cyl("Antenna", 0.018, 0.012, 1.25, 6, (-0.54, -0.82, 2.08), mat=mats["steel"])
    add_rear_v8_and_stacks(mats, y_rear=-1.40, z_base=0.86, stack_x=0.54)
    add_lights(mats, y_front=1.52, y_rear=-1.45, z_light=0.94, x_spread=0.62)
    finalize_and_export("tank-abrams.glb")


def build_goliath():
    reset_scene()
    mats = create_mats()
    add_track_assembly(mats, x_off=1.24, width=0.68, height=0.82, length=3.45, wheel_count=7, skirt=True)
    # Colossal super-heavy hull & armored sponsons
    add_box("Hull_Main", (2.18, 3.18, 0.74), (0, 0.0, 0.88), mat=mats["paint"], bevel=0.07, taper_top=0.93)
    add_box("Glacis_Armor", (2.06, 0.92, 0.46), (0, 1.56, 0.86), rot=(-0.42, 0, 0), mat=mats["dark"], bevel=0.05)
    add_box("Front_Ram", (2.42, 0.36, 0.36), (0, 1.82, 0.62), mat=mats["steel"], bevel=0.04)
    # Massive chamfered siege turret + upper armored command tier
    add_box("Turret_Base", (1.76, 1.88, 0.62), (0, -0.06, 1.54), mat=mats["paint"], bevel=0.08, taper_top=0.85)
    add_box("Turret_Cap", (1.28, 1.25, 0.24), (0, -0.18, 1.94), mat=mats["dark"], bevel=0.04, taper_top=0.88)
    add_box("Mantlet", (0.76, 0.56, 0.46), (0, 0.94, 1.54), mat=mats["steel"], bevel=0.05)
    add_cyl("Cupola", 0.32, 0.28, 0.24, 12, (0.36, -0.28, 2.14), mat=mats["steel"])
    add_rear_v8_and_stacks(mats, y_rear=-1.58, z_base=0.98, stack_x=0.66)
    add_lights(mats, y_front=1.74, y_rear=-1.60, z_light=1.08, x_spread=0.74)
    finalize_and_export("tank-goliath.glb")


def build_rhino():
    reset_scene()
    mats = create_mats()
    add_track_assembly(mats, x_off=1.08, width=0.54, height=0.70, length=3.05, wheel_count=6, skirt=True)
    # Sloped Jagdpanther-style casemate tank-hunter hull
    add_box("Hull_Main", (1.86, 2.78, 0.72), (0, -0.08, 0.84), mat=mats["paint"], bevel=0.06, taper_top=0.90)
    add_box("Casemate", (1.58, 1.72, 0.58), (0, 0.14, 1.42), mat=mats["paint"], bevel=0.07, taper_top=0.78, taper_front=0.86)
    # Massive curved/angled bulldozer ram plow + hydraulic push arms
    add_box("Dozer_Blade", (2.48, 0.34, 0.96), (0, 1.68, 0.72), rot=(0.32, 0, 0), mat=mats["steel"], bevel=0.05)
    for side in (-1, 1):
        add_box(f"Dozer_Arm_{side}", (0.18, 0.72, 0.20), (side * 0.82, 1.38, 0.56), mat=mats["dark"], bevel=0.02)
        add_box(f"Dozer_Tooth_{side}", (0.24, 0.34, 0.22), (side * 1.02, 1.88, 0.36), mat=mats["steel"], bevel=0.02)
    # Glowing orange rear engine weak-spot core!
    add_box("Rear_WeakSpot", (1.16, 0.24, 0.44), (0, -1.52, 0.86), mat=mats["glow_orange"], bevel=0.03)
    add_rear_v8_and_stacks(mats, y_rear=-1.38, z_base=0.88, stack_x=0.60)
    add_lights(mats, y_front=1.42, y_rear=-1.50, z_light=1.18, x_spread=0.62)
    finalize_and_export("tank-rhino.glb")


def build_hovertank():
    reset_scene()
    mats = create_mats()
    # Sleek faceted anti-grav hull with forward swept sponsons
    add_box("Hull_Core", (1.76, 2.86, 0.46), (0, 0.0, 0.92), mat=mats["paint"], bevel=0.08, taper_top=0.86)
    add_box("Nose_Wedge", (1.36, 1.12, 0.36), (0, 1.56, 0.88), rot=(-0.22, 0, 0), mat=mats["paint"], bevel=0.06, taper_front=0.72)
    add_box("Cockpit_Canopy", (1.12, 1.42, 0.42), (0, -0.05, 1.30), mat=mats["dark"], bevel=0.08, taper_top=0.74)
    # Swept aerodynamic tail fins
    for side in (-1, 1):
        add_box(f"Fin_{side}", (0.12, 0.95, 0.56), (side * 0.92, -1.12, 1.24), rot=(-0.35, side * 0.25, 0), mat=mats["paint"], bevel=0.02)
        add_box(f"Sponson_{side}", (0.46, 2.25, 0.32), (side * 1.06, 0.05, 0.84), mat=mats["steel"], bevel=0.05)
    # 4 glowing cyan hover-turbine pods
    for px, py in ((-1.16, 0.96), (1.16, 0.96), (-1.20, -0.96), (1.20, -0.96)):
        add_cyl(f"Pod_{px}_{py}", 0.36, 0.30, 0.38, 14, (px, py, 0.64), mat=mats["steel"])
        add_cyl(f"Thruster_{px}_{py}", 0.28, 0.34, 0.14, 14, (px, py, 0.42), mat=mats["glow_cyan"])
    # Rear plasma thruster exhaust
    add_box("Rear_Vent", (1.12, 0.24, 0.28), (0, -1.46, 0.92), mat=mats["glow_cyan"], bevel=0.03)
    add_lights(mats, y_front=1.95, y_rear=-1.45, z_light=0.92, x_spread=0.52)
    finalize_and_export("tank-hovertank.glb")


def build_inferno():
    reset_scene()
    mats = create_mats()
    add_track_assembly(mats, x_off=1.00, width=0.48, height=0.66, length=2.82, wheel_count=5, skirt=True)
    # Aggressive close-quarters brawler hull
    add_box("Hull_Main", (1.68, 2.58, 0.62), (0, 0.0, 0.78), mat=mats["paint"], bevel=0.06, taper_top=0.92)
    add_box("Front_Plow", (1.76, 0.52, 0.42), (0, 1.44, 0.68), rot=(-0.45, 0, 0), mat=mats["dark"], bevel=0.04)
    # Octagonal armored flamethrower turret
    add_cyl("Turret_Oct", 0.82, 0.68, 0.50, 8, (0, 0.12, 1.32), mat=mats["paint"])
    add_cyl("Turret_Hatch", 0.30, 0.28, 0.14, 8, (0, 0.06, 1.62), mat=mats["dark"])
    # Twin pressurized napalm fuel drums strapped to rear deck
    for side in (-1, 1):
        add_cyl(f"NapalmDrum_{side}", 0.25, 0.25, 1.12, 14, (side * 0.46, -0.94, 1.26), (math.pi / 2, 0, 0), mats["fuel"])
        for by in (-0.64, -1.24):
            add_cyl(f"Strap_{side}_{by}", 0.27, 0.27, 0.08, 14, (side * 0.46, by, 1.26), (math.pi / 2, 0, 0), mats["dark"])
    add_cyl("Pilot_Igniter", 0.14, 0.10, 0.22, 10, (0, 1.95, 1.22), (math.pi / 2, 0, 0), mats["glow_orange"])
    add_rear_v8_and_stacks(mats, y_rear=-1.28, z_base=0.84, stack_x=0.58)
    add_lights(mats, y_front=1.40, y_rear=-1.32, z_light=0.94, x_spread=0.56)
    finalize_and_export("tank-inferno.glb")


def build_hornet():
    reset_scene()
    mats = create_mats()
    # Sleek armored desert missile buggy
    add_box("Chassis_Low", (1.44, 2.66, 0.34), (0, 0.0, 0.62), mat=mats["dark"], bevel=0.04)
    add_box("Hull_Body", (1.56, 2.52, 0.46), (0, 0.04, 0.88), mat=mats["paint"], bevel=0.06, taper_front=0.84)
    add_box("Armored_Cab", (1.22, 1.12, 0.46), (0, 0.28, 1.28), mat=mats["dark"], bevel=0.06, taper_top=0.82)
    # 4 chunky knobby off-road wheels + suspension A-arms
    for wx, wy in ((-0.98, 0.98), (0.98, 0.98), (-1.02, -0.98), (1.02, -0.98)):
        add_cyl(f"Tire_{wx}_{wy}", 0.52, 0.52, 0.46, 16, (wx, wy, 0.52), (0, math.pi / 2, 0), mats["tread"])
        add_cyl(f"Rim_{wx}_{wy}", 0.26, 0.26, 0.49, 10, (wx, wy, 0.52), (0, math.pi / 2, 0), mats["steel"])
        add_box(f"Arm_{wx}_{wy}", (0.58, 0.16, 0.12), (wx * 0.55, wy, 0.54), mat=mats["steel"], bevel=0.01)
    # Elevated 6-tube homing missile pod on rear bed
    add_box("Rocket_Pod", (1.28, 0.96, 0.56), (0, -0.52, 1.56), rot=(0.18, 0, 0), mat=mats["steel"], bevel=0.05)
    for rx in (-0.38, 0.0, 0.38):
        for rz in (1.44, 1.68):
            add_cyl(f"Tube_{rx}_{rz}", 0.11, 0.11, 0.18, 8, (rx, -0.02, rz), (math.pi / 2 + 0.18, 0, 0), mats["glow_red"])
    add_lights(mats, y_front=1.34, y_rear=-1.26, z_light=0.96, x_spread=0.52)
    finalize_and_export("tank-hornet.glb")


if __name__ == "__main__":
    build_abrams()
    build_goliath()
    build_rhino()
    build_hovertank()
    build_inferno()
    build_hornet()
    print("All 6 WDL Thunder Tanks GLB models exported successfully!")
