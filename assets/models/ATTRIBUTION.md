# 3D Dinosaur Model Attribution & Licensing Registry

Every 3D model placed inside `assets/models/` for **Thy Kingdom Come** must be **CC0 1.0 Public Domain** or **CC-BY 4.0 Commercial Attribution** (no `NC`, `ND`, editorial-only, or unverified ripped commercial game assets). Raw downloads live in gitignored `assets/raw/` before running `scripts/optimize_dino.py` and `scripts/compress_dino.js`.

---

## Verified Free & Commercially Permissible Candidate Sources

| Species / Slot | Asset Title & Creator | License | Source Format | Adaptation Notes for Hell Creek (`v3.0` Pipeline) | Source URL |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Starter Pack (All Roster Prototypes)** | *Animated Dinosaur Pack* (`T-Rex`, `Velociraptor`, `Triceratops`, `Parasaurolophus`, `Stegosaurus`, `Apatosaurus`) by **Quaternius** | **CC0 1.0** (Public Domain, no attribution required) | `.fbx`, `.blend`, `.obj` + Poly Pizza `.gltf` | Already low-poly with `Idle`, `Walk`, `Run`, `Attack`, `Jump`, `Death` clips. Re-texture in Blender with `256×256`–`512×512` gritty scale normals & remap clips via `optimize_dino.py`. | [Quaternius Pack](https://quaternius.com/packs/animateddinosaurs.html) · [Poly Pizza Bundle](https://poly.pizza/bundle/Animated-Dinosaur-Bundle-SmoLdBLO2K) · [itch.io](https://quaternius.itch.io/animated-lowpoly-dinosaurs) |
| **Tyrannosaurus rex** (Primary Adult Base) | *Animated 3D Tyrannosaurus Rex Dinosaur Loop* by **LasquetiSpice** | **CC-BY 4.0** (Commercial OK with credit) | `.glb` / `.gltf` | Decimate to `≤ 6,500` tris (`adult`), desaturate PBR albedo to muddy olive/umber, clamp roughness `0.75–0.92`, prune bones `≤ 45`, normalize clips. | [Sketchfab Model](https://sketchfab.com/3d-models/animated-3d-tyrannosaurus-rex-dinosaur-loop-5339a88494084a98bd2bb1104a7f48f0) |
| **Tyrannosaurus rex** (Alt Cursorial / Adult Rig) | *Tyranosaurus Rex (Animated)* by **Chistodrako._** (`@oscar.lopez.riviello`) | **CC-BY 4.0** (Commercial OK with credit) | Sketchfab downloadable `.gltf` / source | Verify skeleton bone count `≤ 45`, merge parts into 1 mesh/1 atlas, add `Morph_SnoutDeep` & `Morph_MuscleBulk` shape keys for growth. | [Sketchfab Model](https://sketchfab.com/3d-models/tyranosaurus-rex-animated-d7020745cf8a4ee6a653f0a058334844) |
| **Dakotaraptor steini** (Primary Base — `2,500–3,500` tris) | *Velociraptor mongoliensis - Rigged* by **Iofry** (`@Iofry`) | Sketchfab Free Download *(verify license tag in Sketchfab page before production commit; prefer CC-BY/CC0)* | Textured, retopologized rigged mesh | Retopologized quadruped/theropod topology suitable for *Dakotaraptor* proportions (`rootScale` up to `5.5 m`), matte feathers (`roughness: 0.92`), prune wing finger twist bones `≤ 35`. | [Sketchfab Model](https://sketchfab.com/3d-models/velociraptor-mongoliensis-rigged-75eef9cff6244c1a91ce4a5bb098e7ea) |
| **Triceratops horridus** (Primary Animated Base) | *Triceratop* by **kenchoo** (`@kenchoo`), adapted from *triceratops-jwe* by **JW Roberta** | **CC-BY 4.0** (Commercial OK with credit) | Animated `.glb` / `.gltf` | Verify source derivative provenance; decimate `≤ 6,500` tris, enforce `1024×1024` atlas, add `Morph_CrestHorns` shape key for calf-to-adult brow-horn sweep. | [Sketchfab Model](https://sketchfab.com/3d-models/triceratop-4425e68c2d8648e79159dc00ddeddf77) |
| **Triceratops horridus** (High-Detail Sculpt for Baking Normal Maps) | *Triceratops Horridus* by **DanielWalsh** | **CC-BY 4.0** (Commercial OK with credit) | `.gltf` / mesh | Use as high-res normal/AO baking donor onto `≤ 6,500` tri low-poly rigged Triceratops mesh, or rig directly after decimation & weight transfer. | [Sketchfab Model](https://sketchfab.com/3d-models/triceratops-horridus-cb7bad2c70dc4748a9c58ef9db5fce5e) |

---

## Mandatory Attribution Checklist Before Promoting Any `.glb` to Production

1. **Confirm License String on Download Day:** Open the source page, confirm the active license badge reads `CC0` or `CC Attribution (CC-BY 4.0)` (no `-NC` / `-ND`), and record the download date + SHA-256 hash below once staged in `assets/models/`.
2. **Surface Credit in Game & Field Guide:** For every `CC-BY 4.0` model loaded in `assets/models/*.glb`, display its credit line inside the **Credits / Attribution** footer of the Paleo Field Guide (`#guide-modal`) and keep this file synced.
3. **Budget Gate:** Never commit a `.glb` to `assets/models/` without running:
   ```bash
   npm run assets:inspect -- --input assets/models/<species>.glb --tier <adult|juvenile|lod1>
   ```

---

## Staged Production Asset Log

*(Update this table as `.glb` files are baked, compressed, and committed into `assets/models/`.)*

| Production `.glb` | Species ID | Tier | Triangles | Deform Bones | Texture Format & Res | Compressed Size | Upstream Credit & License |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| *Pending Blender bake* | `trex` | `adult` | Target `≤ 6,500` | Target `≤ 45` | WebP `≤ 1024` | Target `≤ 1.8 MB` | Procedural fallback active until staged |
| *Pending Blender bake* | `dakotaraptor` | `juvenile` | Target `≤ 3,500` | Target `≤ 35` | WebP `≤ 512` | Target `≤ 950 KB` | Procedural fallback active until staged |
| *Pending Blender bake* | `triceratops` | `adult` | Target `≤ 6,500` | Target `≤ 45` | WebP `≤ 1024` | Target `≤ 1.8 MB` | Procedural fallback active until staged |
