#!/usr/bin/env python3
"""
Fetch and optimize CC0 1.0 Poly Haven photogrammetry models, HDR sky probe,
and 1K PBR nature texture sets for Thy Kingdom Come v4.0.0.

Outputs:
  assets/env/sky_valley_1k.hdr
  assets/env/{rock_face_01,rock_07,tree_stump_01,dead_tree_trunk,fern_02,shrub_03}.glb
  assets/textures/{forest,mud,sand,rock,bark}_{diff,nor,rough}.jpg
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from PIL import Image

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_DIR = ROOT_DIR / "assets" / "env"
TEX_DIR = ROOT_DIR / "assets" / "textures"

API_BASE = "https://api.polyhaven.com/files"
USER_AGENT = "ThyKingdomCome/4.0.0 (PolyHaven-CC0-Fetcher)"

HDR_SPEC = {
    "output": "sky_valley_1k.hdr",
    "candidates": [
        "kloofendal_48d_partly_cloudy_puresky",
        "lilienstein",
        "meadow_2",
    ],
}

MODEL_SPECS = [
    {
        "name": "rock_face_01",
        "candidates": ["rock_face_01"],
        "si": 0.055,
        "alpha_fix": False,
        "keep_nodes": False,
    },
    {
        "name": "rock_07",
        "candidates": ["rock_07"],
        "si": 0.028,
        "alpha_fix": False,
        "keep_nodes": False,
    },
    {
        "name": "tree_stump_01",
        "candidates": ["tree_stump_01"],
        "si": 0.022,
        "alpha_fix": False,
        "keep_nodes": False,
    },
    {
        "name": "dead_tree_trunk",
        "candidates": ["dead_tree_trunk"],
        "si": 0.015,
        "alpha_fix": False,
        "keep_nodes": False,
    },
    {
        "name": "fern_02",
        "candidates": ["fern_02"],
        "si": 0.16,
        "alpha_fix": True,
        "alpha_cutoff": 0.45,
        "keep_nodes": True,
    },
    {
        "name": "shrub_03",
        "candidates": ["shrub_03"],
        "si": 0.065,
        "alpha_fix": True,
        "alpha_cutoff": 0.42,
        "keep_nodes": True,
    },
]

TEXTURE_SPECS = [
    {
        "set": "forest",
        "candidates": ["forrest_ground_01", "brown_mud_leaves_01"],
    },
    {
        "set": "mud",
        "candidates": ["brown_mud_02", "mud_cracked_dry_03"],
    },
    {
        "set": "sand",
        "candidates": ["sand_01", "gravel_sand", "river_small_rocks"],
    },
    {
        "set": "rock",
        "candidates": ["rock_06", "rock_wall_04"],
    },
    {
        "set": "bark",
        "candidates": ["bark_brown_02", "tree_bark_04"],
    },
]


def http_get_bytes(url: str, timeout: int = 45) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def http_get_json(url: str, timeout: int = 30) -> dict[str, Any]:
    raw = http_get_bytes(url, timeout=timeout)
    return json.loads(raw.decode("utf-8"))


def download_file(url: str, dest: Path, timeout: int = 60) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp, open(dest, "wb") as fh:
        shutil.copyfileobj(resp, fh)


def fetch_first_available_meta(candidates: list[str]) -> tuple[str, dict[str, Any]]:
    last_err: Exception | None = None
    for asset_id in candidates:
        url = f"{API_BASE}/{asset_id}"
        try:
            meta = http_get_json(url)
            if isinstance(meta, dict) and meta:
                return asset_id, meta
        except (urllib.error.URLError, urllib.error.HTTPError, json.JSONDecodeError) as err:
            last_err = err
            print(f"  [warn] Candidate '{asset_id}' failed ({err}); trying next...", flush=True)
    raise RuntimeError(f"All Poly Haven candidates failed {candidates}: {last_err}")


def is_valid_hdr(path: Path) -> bool:
    if not path.is_file() or path.stat().st_size < 4096:
        return False
    with open(path, "rb") as fh:
        head = fh.read(16)
    return head.startswith(b"#?RADIANCE") or head.startswith(b"#?RGBE")


def is_valid_glb(path: Path) -> bool:
    if not path.is_file() or path.stat().st_size < 4096:
        return False
    with open(path, "rb") as fh:
        head = fh.read(4)
    return head == b"glTF"


def is_valid_jpg(path: Path) -> bool:
    if not path.is_file() or path.stat().st_size < 2048:
        return False
    with open(path, "rb") as fh:
        head = fh.read(3)
    return head == b"\xff\xd8\xff"


def extract_8bit_alpha_mask(alpha_path: Path) -> Image.Image:
    """Load grayscale/16-bit/RGBA alpha mask into an 8-bit L-mode image cleanly."""
    with Image.open(alpha_path) as raw_im:
        if raw_im.mode in ("I;16", "I;16L", "I;16B", "I;16N"):
            # Pillow's direct .convert('L') clamps >255 instead of scaling 16-bit values!
            return raw_im.point(lambda p: p / 257.0).convert("L")
        if raw_im.mode == "I":
            lo, hi = raw_im.getextrema()
            scale = 255.0 / max(1, hi)
            return raw_im.point(lambda p: p * scale).convert("L")
        if raw_im.mode in ("RGBA", "LA", "PA"):
            alpha_band = raw_im.getchannel("A")
            lo, hi = alpha_band.getextrema()
            if lo < 250:
                return alpha_band
        return raw_im.convert("L")


def fetch_hdr(force: bool = False) -> Path:
    out_path = ENV_DIR / HDR_SPEC["output"]
    if not force and is_valid_hdr(out_path):
        print(f"[skip] {out_path.relative_to(ROOT_DIR)} (already valid)", flush=True)
        return out_path

    asset_id, meta = fetch_first_available_meta(HDR_SPEC["candidates"])
    hdr_entry = (
        meta.get("hdri", {})
        .get("1k", {})
        .get("hdr")
    )
    if not hdr_entry or "url" not in hdr_entry:
        raise RuntimeError(f"HDR 1k entry missing for {asset_id}")

    print(f"[fetch] HDR '{asset_id}' -> {out_path.relative_to(ROOT_DIR)}", flush=True)
    tmp_path = out_path.with_suffix(".hdr.tmp")
    download_file(hdr_entry["url"], tmp_path)
    if not is_valid_hdr(tmp_path):
        tmp_path.unlink(missing_ok=True)
        raise RuntimeError(f"Downloaded HDR failed #?RADIANCE validation: {asset_id}")
    tmp_path.replace(out_path)
    return out_path


def apply_botanical_alpha_fix(
    gltf_path: Path,
    model_dir: Path,
    meta: dict[str, Any],
    alpha_cutoff: float,
) -> None:
    """
    Poly Haven glTF 1k exports store baseColor as JPEG (no alpha channel), while
    keeping alpha_1k.png inside .blend.'1k'.blend.include. Composite RGB + alpha
    into RGBA PNG and update the glTF material/image metadata prior to gltfpack.
    """
    blend_inc = (
        meta.get("blend", {})
        .get("1k", {})
        .get("blend", {})
        .get("include", {})
    )
    alpha_url = None
    alpha_rel = None
    for inc_key, inc_val in blend_inc.items():
        if "alpha" in inc_key.lower() and inc_key.lower().endswith(".png"):
            alpha_url = inc_val.get("url")
            alpha_rel = inc_key
            break
    if not alpha_url:
        alpha_entry = meta.get("Alpha", {}).get("1k", {}).get("png")
        if alpha_entry and "url" in alpha_entry:
            alpha_url = alpha_entry["url"]
            alpha_rel = "textures/alpha_1k.png"
    if not alpha_url:
        raise RuntimeError(f"Could not locate alpha PNG in blend include for {gltf_path.name}")

    alpha_file = model_dir / alpha_rel
    download_file(alpha_url, alpha_file)

    gltf = json.loads(gltf_path.read_text(encoding="utf-8"))
    images = gltf.get("images", [])
    textures = gltf.get("textures", [])
    materials = gltf.get("materials", [])
    if not materials:
        raise RuntimeError(f"No materials found in {gltf_path.name}")

    patched_image_indices: set[int] = set()
    for mat in materials:
        pbr = mat.get("pbrMetallicRoughness", {})
        base_tex = pbr.get("baseColorTexture")
        if base_tex is not None and "index" in base_tex:
            tex_idx = base_tex["index"]
            if 0 <= tex_idx < len(textures):
                src_idx = textures[tex_idx].get("source")
                if src_idx is not None and 0 <= src_idx < len(images):
                    patched_image_indices.add(src_idx)

        mat["alphaMode"] = "MASK"
        mat["alphaCutoff"] = float(alpha_cutoff)
        mat["doubleSided"] = True

    if not patched_image_indices:
        for idx, img in enumerate(images):
            if "diff" in (img.get("uri", "") + img.get("name", "")).lower():
                patched_image_indices.add(idx)

    alpha_mask = extract_8bit_alpha_mask(alpha_file)
    for img_idx in patched_image_indices:
        img_obj = images[img_idx]
        diff_rel = img_obj.get("uri")
        if not diff_rel:
            continue
        diff_path = model_dir / diff_rel
        if not diff_path.is_file():
            raise RuntimeError(f"Missing diffuse image referenced by glTF: {diff_path}")

        with Image.open(diff_path) as diff_im:
            rgb_im = diff_im.convert("RGB")
            if alpha_mask.size != rgb_im.size:
                resized_alpha = alpha_mask.resize(rgb_im.size, Image.Resampling.BILINEAR)
            else:
                resized_alpha = alpha_mask
            rgba_im = rgb_im.copy()
            rgba_im.putalpha(resized_alpha)

            out_rel = str(Path(diff_rel).with_name(Path(diff_rel).stem + "_rgba.png")).replace("\\", "/")
            out_png_path = model_dir / out_rel
            rgba_im.save(out_png_path, format="PNG", optimize=True)

        img_obj["uri"] = out_rel
        img_obj["mimeType"] = "image/png"

    gltf_path.write_text(json.dumps(gltf), encoding="utf-8")


def optimize_model_textures(gltf_path: Path, model_dir: Path) -> None:
    """Re-encode bloated Poly Haven 1K model JPEGs cleanly for compact GLB delivery."""
    gltf = json.loads(gltf_path.read_text(encoding="utf-8"))
    for img_obj in gltf.get("images", []):
        uri = img_obj.get("uri")
        if not uri:
            continue
        img_path = model_dir / uri
        if not img_path.is_file():
            continue
        lower = uri.lower()
        if not (lower.endswith(".jpg") or lower.endswith(".jpeg")):
            continue
        is_arm = "arm" in lower or "rough" in lower
        is_nor = "nor" in lower
        with Image.open(img_path) as im:
            rgb = im.convert("RGB")
            if is_arm and max(rgb.size) > 512:
                rgb = rgb.resize((512, 512), Image.Resampling.BILINEAR)
            rgb.save(
                img_path,
                format="JPEG",
                quality=76 if is_arm else 80,
                optimize=True,
                subsampling=0 if is_nor else 2,
            )


def fetch_model(spec: dict[str, Any], tmp_root: Path, force: bool = False) -> Path:
    name = spec["name"]
    out_glb = ENV_DIR / f"{name}.glb"
    if not force and is_valid_glb(out_glb):
        print(f"[skip] {out_glb.relative_to(ROOT_DIR)} (already valid)", flush=True)
        return out_glb

    asset_id, meta = fetch_first_available_meta(spec["candidates"])
    gltf_entry = meta.get("gltf", {}).get("1k", {}).get("gltf")
    if not gltf_entry or "url" not in gltf_entry:
        raise RuntimeError(f"glTF 1k entry missing for {asset_id}")

    model_dir = tmp_root / name
    model_dir.mkdir(parents=True, exist_ok=True)
    gltf_path = model_dir / f"{name}_1k.gltf"

    print(f"[fetch] Model '{asset_id}' (si={spec['si']}) -> {out_glb.relative_to(ROOT_DIR)}", flush=True)
    download_file(gltf_entry["url"], gltf_path)
    for rel_path, inc_info in gltf_entry.get("include", {}).items():
        inc_url = inc_info.get("url")
        if inc_url:
            download_file(inc_url, model_dir / rel_path)

    if spec.get("alpha_fix"):
        apply_botanical_alpha_fix(
            gltf_path=gltf_path,
            model_dir=model_dir,
            meta=meta,
            alpha_cutoff=float(spec.get("alpha_cutoff", 0.45)),
        )

    optimize_model_textures(gltf_path, model_dir)

    ENV_DIR.mkdir(parents=True, exist_ok=True)
    tmp_glb = model_dir / f"{name}.glb"
    npx_bin = shutil.which("npx") or "npx"
    cmd = [
        npx_bin,
        "--yes",
        "gltfpack",
        "-i",
        str(gltf_path),
        "-o",
        str(tmp_glb),
        "-si",
        str(spec["si"]),
        "-cc",
    ]
    if spec.get("keep_nodes"):
        cmd.append("-kn")
    if not spec.get("alpha_fix"):
        cmd.append("-sa")

    proc = subprocess.run(
        cmd,
        cwd=str(ROOT_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0 or not is_valid_glb(tmp_glb):
        tmp_glb.unlink(missing_ok=True)
        raise RuntimeError(
            f"gltfpack failed for {name} (rc={proc.returncode}):\n{proc.stdout}\n{proc.stderr}"
        )
    shutil.move(str(tmp_glb), str(out_glb))
    return out_glb


def fetch_texture_set(spec: dict[str, Any], force: bool = False) -> list[Path]:
    set_name = spec["set"]
    targets = {
        "diff": ("Diffuse", TEX_DIR / f"{set_name}_diff.jpg"),
        "nor": ("nor_gl", TEX_DIR / f"{set_name}_nor.jpg"),
        "rough": ("Rough", TEX_DIR / f"{set_name}_rough.jpg"),
    }

    if not force and all(is_valid_jpg(p) for _, p in targets.values()):
        print(f"[skip] assets/textures/{set_name}_{{diff,nor,rough}}.jpg (already valid)", flush=True)
        return [p for _, p in targets.values()]

    asset_id, meta = fetch_first_available_meta(spec["candidates"])
    TEX_DIR.mkdir(parents=True, exist_ok=True)
    out_paths: list[Path] = []

    print(f"[fetch] Textures '{asset_id}' -> assets/textures/{set_name}_{{diff,nor,rough}}.jpg", flush=True)
    for map_key, (api_key, dest_path) in targets.items():
        if not force and is_valid_jpg(dest_path):
            out_paths.append(dest_path)
            continue

        map_meta = meta.get(api_key, {}).get("1k", {})
        jpg_entry = map_meta.get("jpg")
        raw_tmp = dest_path.with_suffix(".raw.tmp")
        if jpg_entry and "url" in jpg_entry:
            download_file(jpg_entry["url"], raw_tmp)
        else:
            # Fallback to PNG conversion if a Poly Haven texture omits 1k jpg
            png_entry = map_meta.get("png")
            if not png_entry or "url" not in png_entry:
                raise RuntimeError(f"Missing 1k jpg/png for {asset_id} key={api_key}")
            download_file(png_entry["url"], raw_tmp)

        opt_tmp = dest_path.with_suffix(".opt.tmp")
        with Image.open(raw_tmp) as im:
            im.convert("RGB").save(
                opt_tmp,
                format="JPEG",
                quality=84 if map_key != "rough" else 82,
                optimize=True,
                subsampling=0 if map_key == "nor" else 2,
            )
        raw_tmp.unlink(missing_ok=True)
        if not is_valid_jpg(opt_tmp):
            opt_tmp.unlink(missing_ok=True)
            raise RuntimeError(f"Invalid optimized JPEG for {asset_id} ({map_key})")
        opt_tmp.replace(dest_path)

        out_paths.append(dest_path)

    return out_paths


def verify_all_outputs() -> None:
    expected_files: list[tuple[Path, str]] = [
        (ENV_DIR / HDR_SPEC["output"], "hdr"),
    ]
    for m in MODEL_SPECS:
        expected_files.append((ENV_DIR / f"{m['name']}.glb", "glb"))
    for t in TEXTURE_SPECS:
        for suffix in ("diff", "nor", "rough"):
            expected_files.append((TEX_DIR / f"{t['set']}_{suffix}.jpg", "jpg"))

    total_bytes = 0
    print("\n=== Verification Summary ===", flush=True)
    for path, kind in expected_files:
        ok = (
            is_valid_hdr(path)
            if kind == "hdr"
            else is_valid_glb(path)
            if kind == "glb"
            else is_valid_jpg(path)
        )
        if not ok:
            raise RuntimeError(f"Verification failed for {path}")
        sz = path.stat().st_size
        total_bytes += sz
        print(f"  OK  {path.relative_to(ROOT_DIR)!s:42s} {sz / 1024:8.1f} KB", flush=True)

    total_mb = total_bytes / (1024 * 1024)
    print(f"Total verified asset footprint ({len(expected_files)} files): {total_mb:.2f} MB", flush=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch & optimize Poly Haven assets for Thy Kingdom Come")
    parser.add_argument("--force", action="store_true", help="Re-download and re-optimize even if valid outputs exist")
    parser.add_argument("--verify-only", action="store_true", help="Only verify existing output files")
    args = parser.parse_args()

    ENV_DIR.mkdir(parents=True, exist_ok=True)
    TEX_DIR.mkdir(parents=True, exist_ok=True)

    if args.verify_only:
        verify_all_outputs()
        return 0

    with tempfile.TemporaryDirectory(prefix="tkc_polyhaven_") as tmp_str:
        tmp_root = Path(tmp_str)
        fetch_hdr(force=args.force)
        for model_spec in MODEL_SPECS:
            fetch_model(model_spec, tmp_root=tmp_root, force=args.force)
        for tex_spec in TEXTURE_SPECS:
            fetch_texture_set(tex_spec, force=args.force)

    verify_all_outputs()
    return 0


if __name__ == "__main__":
    sys.exit(main())
