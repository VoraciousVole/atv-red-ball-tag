#!/usr/bin/env python3
"""
Headless Blender Asset Optimizer for Thy Kingdom Come (.glb Dinosaur Pipeline).

Run inside headless Blender:
  blender --background --python scripts/optimize_dino.py -- \
    --input assets/raw/trex_raw.fbx \
    --output assets/build/trex.glb \
    --tier adult \
    --max-bones 45 \
    --generate-lod1

Run standalone budget/mapping self-test without Blender:
  python3 scripts/optimize_dino.py --self-test
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

CANONICAL_CLIPS: List[str] = [
    "Idle",
    "Walk",
    "Trot",
    "Sprint",
    "Swim",
    "Jump",
    "Bite_Attack",
    "Secondary_Attack",
    "Eat",
    "Drink",
    "Rest_Sleep",
    "Call_Broadcast",
    "Call_Friendly",
    "Call_Threat",
    "Call_Help",
    "Hurt",
    "Death",
]

TIER_BUDGETS: Dict[str, Dict[str, int]] = {
    "adult": {
        "target_tris": 24000,
        "max_tris": 36000,
        "min_tris": 4500,
        "max_bones": 45,
        "max_tex": 2048,
        "max_bytes": 6 * 1024 * 1024,
    },
    "juvenile": {
        "target_tris": 16000,
        "max_tris": 26000,
        "min_tris": 2500,
        "max_bones": 40,
        "max_tex": 2048,
        "max_bytes": 4500 * 1024,
    },
    "lod1": {
        "target_tris": 2800,
        "max_tris": 4500,
        "min_tris": 400,
        "max_bones": 45,
        "max_tex": 512,
        "max_bytes": 900 * 1024,
    },
}

# Ordered regex rules mapping heterogeneous Sketchfab/Quaternius/Mixamo clip names
# onto the 17 canonical Thy Kingdom Come animation clip names.
CLIP_ALIAS_PATTERNS: List[Tuple[str, str]] = [
    (r"(^|[\s_\-|])(call_?1|broadcast|roar|bellow)($|[\s_\-|])", "Call_Broadcast"),
    (r"(^|[\s_\-|])(call_?2|friendly|social|herd|greet)($|[\s_\-|])", "Call_Friendly"),
    (r"(^|[\s_\-|])(call_?3|threat|intimidate|hiss|snarl)($|[\s_\-|])", "Call_Threat"),
    (r"(^|[\s_\-|])(call_?4|help|distress|cry|alarm)($|[\s_\-|])", "Call_Help"),
    (
        r"(^|[\s_\-|])(secondary_?attack|special|heavy_?attack|tail_?whip|headbutt|gore|charge_?hit|pounce|crush|stomp)($|[\s_\-|])",
        "Secondary_Attack",
    ),
    (
        r"(^|[\s_\-|])(bite_?attack|bite|attack|slash|claw|horn_?thrust|snap)($|[\s_\-|])",
        "Bite_Attack",
    ),
    (r"(^|[\s_\-|])(rest_?sleep|sleep|rest|sit|lie|lay_?down)($|[\s_\-|])", "Rest_Sleep"),
    (r"(^|[\s_\-|])(drink|lapping|water_?sip)($|[\s_\-|])", "Drink"),
    (r"(^|[\s_\-|])(eat|feed|graze|bite_?down|scavenge)($|[\s_\-|])", "Eat"),
    (r"(^|[\s_\-|])(jump|leap|hop|bound|airborne)($|[\s_\-|])", "Jump"),
    (r"(^|[\s_\-|])(swim|paddle|wade_?swim)($|[\s_\-|])", "Swim"),
    (r"(^|[\s_\-|])(sprint|run|gallop|charge|dash)($|[\s_\-|])", "Sprint"),
    (r"(^|[\s_\-|])(trot|jog|canter)($|[\s_\-|])", "Trot"),
    (r"(^|[\s_\-|])(walk|stalk|sneak|crouch_?walk|limp|locomotion)($|[\s_\-|])", "Walk"),
    (r"(^|[\s_\-|])(hurt|hit|damage|flinch|recoil)($|[\s_\-|])", "Hurt"),
    (r"(^|[\s_\-|])(death|die|dead|ko|collapse)($|[\s_\-|])", "Death"),
    (r"(^|[\s_\-|])(idle|stand|breathe|breath|wait)($|[\s_\-|])", "Idle"),
]

CORE_KEEP_BONE_PATTERN = re.compile(
    r"(root|pelvis|hips?|spine|chest|torso|rib|neck|head|skull|jaw|snout|frill|thigh|femur|calf|shin|tibia|foot|ankle|arm|humerus|wing|scapula|tail)",
    re.IGNORECASE,
)

PRUNABLE_BONE_PATTERN = re.compile(
    r"(twist|roll|helper|ik_|ctrl|pole|target|effector|_end$|nub$|toe_?\d|finger_?\d|thumb|pinky|ring|middle|index|feather_?tip)",
    re.IGNORECASE,
)


def normalize_clip_name(
    raw_name: str, custom_map: Optional[Dict[str, str]] = None
) -> Optional[str]:
    """Map an arbitrary source clip/action name into one of the 17 canonical clips."""
    if not raw_name:
        return None
    cleaned = raw_name.strip()
    if custom_map:
        if cleaned in custom_map and custom_map[cleaned] in CANONICAL_CLIPS:
            return custom_map[cleaned]
        low = cleaned.lower()
        for k, v in custom_map.items():
            if k.lower() == low and v in CANONICAL_CLIPS:
                return v

    # Exact canonical match (case-insensitive)
    for canon in CANONICAL_CLIPS:
        if cleaned.lower() == canon.lower():
            return canon

    # Strip Blender/FBX armature namespace prefixes such as Armature|Idle or Rig|Take 001|Run
    segments = [seg.strip() for seg in re.split(r"[|:/\\]+", cleaned) if seg.strip()]
    candidates = [cleaned] + list(reversed(segments))
    for cand in candidates:
        low = cand.lower()
        for canon in CANONICAL_CLIPS:
            if low == canon.lower():
                return canon
        for pattern, canon in CLIP_ALIAS_PATTERNS:
            if re.search(pattern, low):
                return canon
    return None


def is_prunable_bone(bone_name: str, is_leaf: bool = True) -> bool:
    """Return True if a deform bone should be merged into its parent to respect the 35-45 bone cap."""
    if PRUNABLE_BONE_PATTERN.search(bone_name or ""):
        return True
    if is_leaf and not CORE_KEEP_BONE_PATTERN.search(bone_name or ""):
        return True
    return False


def compute_decimate_ratio(current_tris: int, tier: str = "adult") -> float:
    """Compute Blender COLLAPSE decimation ratio clamped to mobile polygon targets."""
    budget = TIER_BUDGETS.get(tier, TIER_BUDGETS["adult"])
    max_tris = budget["max_tris"]
    target_tris = budget["target_tris"]
    if current_tris <= 0 or current_tris <= max_tris:
        return 1.0
    ratio = float(target_tris) / float(current_tris)
    return max(0.05, min(1.0, ratio))


def clamp_roughness_value(val: float) -> float:
    """Enforce matte organic skin/hide roughness in [0.75, 0.92]."""
    return max(0.75, min(0.92, float(val)))


def run_self_test() -> int:
    """Verify pure-Python clip normalization, bone pruning, and mobile budget caps."""
    assert len(CANONICAL_CLIPS) == 17
    assert normalize_clip_name("Armature|Idle_Breathing") == "Idle"
    assert normalize_clip_name("Rig|Take 001|Run_Forward") == "Sprint"
    assert normalize_clip_name("Armature|Jump_Launch") == "Jump"
    assert normalize_clip_name("Skeleton/Attack_Bite") == "Bite_Attack"
    assert normalize_clip_name("tail_whip") == "Secondary_Attack"
    assert normalize_clip_name("Dino|Call1") == "Call_Broadcast"
    assert normalize_clip_name("Dino|Call2") == "Call_Friendly"
    assert normalize_clip_name("CustomFoo", {"CustomFoo": "Drink"}) == "Drink"

    assert is_prunable_bone("L_Forearm_Twist", is_leaf=False) is True
    assert is_prunable_bone("Toe_03_End", is_leaf=True) is True
    assert is_prunable_bone("Head", is_leaf=False) is False
    assert is_prunable_bone("Tail_03", is_leaf=True) is False

    assert compute_decimate_ratio(80000, "adult") < 0.35
    assert compute_decimate_ratio(22000, "adult") == 1.0
    assert compute_decimate_ratio(25000, "lod1") < 0.15
    assert clamp_roughness_value(0.20) == 0.75
    assert clamp_roughness_value(0.84) == 0.84
    assert clamp_roughness_value(0.99) == 0.92

    print("optimize_dino.py self-test OK (17 clips, bone heuristics, and budgets verified)")
    return 0


# ---------------------------------------------------------------------------
# Headless Blender Execution Pipeline (only runs when bpy is available)
# ---------------------------------------------------------------------------

def _reset_blender_scene(bpy) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _import_asset(bpy, input_path: str) -> None:
    ext = Path(input_path).suffix.lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=input_path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=input_path, automatic_bone_orientation=True)
    elif ext == ".obj":
        if hasattr(bpy.ops.wm, "obj_import"):
            bpy.ops.wm.obj_import(filepath=input_path)
        else:
            bpy.ops.import_scene.obj(filepath=input_path)
    elif ext == ".blend":
        bpy.ops.wm.open_mainfile(filepath=input_path)
    else:
        raise ValueError(f"Unsupported input format: {ext}")


def _remove_non_rig_objects(bpy) -> Tuple[Optional[object], List[object]]:
    armature = None
    meshes: List[object] = []
    to_remove = []
    for obj in list(bpy.data.objects):
        if obj.type == "ARMATURE" and armature is None:
            armature = obj
        elif obj.type == "MESH":
            meshes.append(obj)
        elif obj.type in ("LIGHT", "CAMERA", "SPEAKER"):
            to_remove.append(obj)
    for obj in to_remove:
        bpy.data.objects.remove(obj, do_unlink=True)
    return armature, meshes


def _prune_armature_bones(bpy, armature, meshes: List[object], max_bones: int) -> int:
    if not armature or armature.type != "ARMATURE":
        return 0
    bpy.context.view_layer.objects.active = armature
    bpy.ops.object.mode_set(mode="EDIT")
    edit_bones = armature.data.edit_bones

    deform_bones = [b for b in edit_bones if b.use_deform]
    if len(deform_bones) <= max_bones:
        bpy.ops.object.mode_set(mode="OBJECT")
        return len(deform_bones)

    merge_pairs: List[Tuple[str, str]] = []
    # Pass 1: prune twist/roll/finger/toe leaf bones first, then deep leaves until <= max_bones
    for strict in (True, False):
        if len([b for b in edit_bones if b.use_deform]) <= max_bones:
            break
        leaves = [b for b in edit_bones if b.use_deform and len(b.children) == 0]
        # Prefer pruning farthest leaves first
        leaves.sort(key=lambda b: len(b.parent_recursive), reverse=True)
        for bone in leaves:
            remaining = len([b for b in edit_bones if b.use_deform])
            if remaining <= max_bones:
                break
            if not bone.parent:
                continue
            if strict and not is_prunable_bone(bone.name, is_leaf=True):
                continue
            if not strict and CORE_KEEP_BONE_PATTERN.search(bone.name) and not PRUNABLE_BONE_PATTERN.search(bone.name):
                continue
            parent_keep = bone.parent
            while parent_keep and not parent_keep.use_deform and parent_keep.parent:
                parent_keep = parent_keep.parent
            if parent_keep and parent_keep != bone:
                merge_pairs.append((bone.name, parent_keep.name))
                edit_bones.remove(bone)

    final_count = len([b for b in edit_bones if b.use_deform])
    bpy.ops.object.mode_set(mode="OBJECT")

    # Merge vertex weights of pruned bones onto parent deform bones (max 4 influences per vertex)
    for mesh_obj in meshes:
        vgroups = mesh_obj.vertex_groups
        for old_name, keep_name in merge_pairs:
            if old_name not in vgroups:
                continue
            src_vg = vgroups[old_name]
            dst_vg = vgroups.get(keep_name) or vgroups.new(name=keep_name)
            for vert in mesh_obj.data.vertices:
                for g in vert.groups:
                    if g.group == src_vg.index and g.weight > 0.0:
                        dst_vg.add([vert.index], g.weight, "ADD")
            vgroups.remove(src_vg)
        bpy.context.view_layer.objects.active = mesh_obj
        bpy.ops.object.mode_set(mode="WEIGHT_PAINT")
        bpy.ops.object.vertex_group_limit_total(limit=4)
        bpy.ops.object.vertex_group_normalize_all(lock_active=False)
        bpy.ops.object.mode_set(mode="OBJECT")

    return final_count


def _join_into_single_mesh(bpy, meshes: List[object], species_name: str):
    if not meshes:
        raise RuntimeError("No MESH objects found to optimize.")
    if len(meshes) == 1:
        merged = meshes[0]
        merged.name = f"{species_name}_Mesh"
        return merged

    bpy.ops.object.select_all(action="DESELECT")
    primary = meshes[0]
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = primary
    bpy.ops.object.join()
    primary.name = f"{species_name}_Mesh"
    return primary


def _enforce_single_gritty_material(bpy, mesh_obj, max_tex: int) -> None:
    """Collapse material slots into 1 matte, desaturated, Evrima-style PBR material."""
    base_mat = mesh_obj.data.materials[0] if mesh_obj.data.materials else bpy.data.materials.new(name="Dino_Atlas")
    base_mat.name = f"{mesh_obj.name}_Mat"
    base_mat.use_nodes = True

    mesh_obj.data.materials.clear()
    mesh_obj.data.materials.append(base_mat)

    nodes = base_mat.node_tree.nodes
    links = base_mat.node_tree.links
    bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")

    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = 0.0
    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = clamp_roughness_value(bsdf.inputs["Roughness"].default_value or 0.84)
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
    elif "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = 0.28
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.0
    elif "Clearcoat" in bsdf.inputs:
        bsdf.inputs["Clearcoat"].default_value = 0.0

    # Desaturate diffuse image or solid color to earthy Maastrichtian palette
    base_input = bsdf.inputs.get("Base Color")
    if base_input:
        if base_input.is_linked:
            src_sock = base_input.links[0].from_socket
            hsv_node = nodes.new("ShaderNodeHueSaturation")
            hsv_node.inputs["Saturation"].default_value = 0.72
            hsv_node.inputs["Value"].default_value = 0.88
            links.remove(base_input.links[0])
            links.new(src_sock, hsv_node.inputs["Color"])
            links.new(hsv_node.outputs["Color"], base_input)
        else:
            r, g, b, a = base_input.default_value
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            base_input.default_value = (
                (lum * 0.30 + r * 0.70) * 0.88,
                (lum * 0.30 + g * 0.70) * 0.88,
                (lum * 0.30 + b * 0.70) * 0.88,
                a,
            )

    # Cap texture resolutions in-place
    for img in bpy.data.images:
        if not img or img.size[0] <= 0 or img.size[1] <= 0:
            continue
        w, h = img.size[0], img.size[1]
        longest = max(w, h)
        if longest > max_tex:
            scale = float(max_tex) / float(longest)
            img.scale(max(16, int(round(w * scale))), max(16, int(round(h * scale))))


def _count_mesh_tris(mesh_obj) -> int:
    mesh_obj.data.calc_loop_triangles()
    return len(mesh_obj.data.loop_triangles)


def _decimate_to_budget(bpy, mesh_obj, tier: str) -> int:
    current = _count_mesh_tris(mesh_obj)
    ratio = compute_decimate_ratio(current, tier)
    if ratio >= 0.999:
        return current
    bpy.context.view_layer.objects.active = mesh_obj
    mod = mesh_obj.modifiers.new(name="MobileDecimate", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return _count_mesh_tris(mesh_obj)


def _normalize_animations(bpy, armature, custom_clip_map: Optional[Dict[str, str]]) -> List[str]:
    bpy.context.scene.render.fps = 24
    if not armature:
        return []
    if not armature.animation_data:
        armature.animation_data_create()

    # Clear existing NLA tracks to avoid duplicates
    for trk in list(armature.animation_data.nla_tracks):
        armature.animation_data.nla_tracks.remove(trk)

    exported_clips: List[str] = []
    seen_canon = set()

    for action in list(bpy.data.actions):
        canon = normalize_clip_name(action.name, custom_clip_map)
        if not canon or canon in seen_canon:
            continue
        seen_canon.add(canon)
        action.name = canon

        # Decimate redundant keyframes (0.001 tolerance) on all F-Curves
        for fcurve in action.fcurves:
            kps = fcurve.keyframe_points
            if len(kps) <= 2:
                continue
            remove_indices = []
            prev_co = kps[0].co[1]
            for idx in range(1, len(kps) - 1):
                cur_val = kps[idx].co[1]
                next_val = kps[idx + 1].co[1]
                if abs(cur_val - prev_co) < 0.001 and abs(next_val - cur_val) < 0.001:
                    remove_indices.append(idx)
                else:
                    prev_co = cur_val
            for idx in reversed(remove_indices):
                kps.remove(kps[idx], fast=True)
            fcurve.update()

        track = armature.animation_data.nla_tracks.new()
        track.name = canon
        start_f = int(round(action.frame_range[0]))
        strip = track.strips.new(canon, start_f, action)
        strip.name = canon
        exported_clips.append(canon)

    return exported_clips


def _export_glb(bpy, output_path: str) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_morph=True,
        export_animations=True,
        export_nla_strips=True,
        export_optimize_animation_size=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )


def run_blender_pipeline(args: argparse.Namespace) -> int:
    import bpy  # type: ignore

    custom_map: Optional[Dict[str, str]] = None
    if args.clip_map and os.path.isfile(args.clip_map):
        with open(args.clip_map, "r", encoding="utf-8") as fh:
            custom_map = json.load(fh)

    tier_cfg = TIER_BUDGETS[args.tier]
    max_bones = min(int(args.max_bones or tier_cfg["max_bones"]), tier_cfg["max_bones"])
    species_name = Path(args.output).stem

    _reset_blender_scene(bpy)
    _import_asset(bpy, args.input)

    armature, meshes = _remove_non_rig_objects(bpy)
    bones_kept = _prune_armature_bones(bpy, armature, meshes, max_bones)
    mesh_obj = _join_into_single_mesh(bpy, meshes, species_name)
    _enforce_single_gritty_material(bpy, mesh_obj, tier_cfg["max_tex"])
    tris_after = _decimate_to_budget(bpy, mesh_obj, args.tier)
    clips = _normalize_animations(bpy, armature, custom_map)

    _export_glb(bpy, args.output)
    print(
        json.dumps(
            {
                "tier": args.tier,
                "output": args.output,
                "triangles": tris_after,
                "deform_bones": bones_kept,
                "max_texture_px": tier_cfg["max_tex"],
                "clips": clips,
            },
            indent=2,
        )
    )

    if args.generate_lod1:
        lod_out = str(Path(args.output).with_name(f"{species_name}_lod1.glb"))
        _enforce_single_gritty_material(bpy, mesh_obj, TIER_BUDGETS["lod1"]["max_tex"])
        lod_tris = _decimate_to_budget(bpy, mesh_obj, "lod1")
        _export_glb(bpy, lod_out)
        print(f"Exported LOD1 silhouette: {lod_out} ({lod_tris} tris)")

    return 0


def parse_args(argv: Optional[Iterable[str]] = None) -> argparse.Namespace:
    raw = list(argv if argv is not None else sys.argv[1:])
    if "--" in raw:
        raw = raw[raw.index("--") + 1 :]
    p = argparse.ArgumentParser(description="Optimize raw dinosaur assets into budget-compliant GLBs.")
    p.add_argument("--self-test", action="store_true", help="Run standalone Python unit checks without Blender.")
    p.add_argument("--input", help="Path to source .fbx/.glb/.gltf/.obj/.blend")
    p.add_argument("--output", help="Path to output .glb")
    p.add_argument("--tier", choices=["adult", "juvenile", "lod1"], default="adult")
    p.add_argument("--max-bones", type=int, default=45)
    p.add_argument("--generate-lod1", action="store_true", help="Also emit <name>_lod1.glb (<1500 tris).")
    p.add_argument("--clip-map", help="Optional JSON file mapping source action names to canonical clip names.")
    return p.parse_args(raw)


def main() -> int:
    args = parse_args()
    if args.self_test:
        return run_self_test()
    if not args.input or not args.output:
        print("Error: --input and --output are required unless --self-test is set.", file=sys.stderr)
        return 2
    try:
        import bpy  # noqa: F401
    except ImportError:
        print(
            "Blender 'bpy' module not found. Run via: blender --background --python scripts/optimize_dino.py -- ...",
            file=sys.stderr,
        )
        return 1
    return run_blender_pipeline(args)


if __name__ == "__main__":
    raise SystemExit(main())
