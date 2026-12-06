# 3D Dinosaur Model Attribution & Licensing Registry

Every 3D model placed inside `assets/models/` for **Thy Kingdom Come** must be **first-party MIT/project-owned** (`scripts/generate_paleo_glbs.js`), **CC0 1.0 Public Domain**, or **CC-BY 4.0 Commercial Attribution** (no `NC`, `ND`, editorial-only, or unverified ripped commercial game assets). Third-party raw downloads live in gitignored `assets/raw/` before running `scripts/optimize_dino.py` and `scripts/compress_dino.js`; first-party production rigs are generated deterministically via `scripts/generate_paleo_glbs.js` and compressed with WASM `gltfpack -cc -kn -km -noq`.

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

1. **Confirm Provenance & License on Staging Day:**
   - For **first-party procedural builds** emitted by `scripts/generate_paleo_glbs.js`, confirm clean generation from in-repo code (MIT / project-owned, zero third-party attribution debt).
   - For **third-party models** processed via `scripts/optimize_dino.py`, open the source page, confirm the active license badge reads `CC0 1.0` or `CC-BY 4.0` (no `-NC` / `-ND`), and record the download date + source URL below once staged in `assets/models/`.
2. **Surface Credit in Game & Field Guide:** For every third-party `CC-BY 4.0` model promoted into `assets/models/*.glb`, display its credit line inside the **Credits / Attribution** footer of the Paleo Field Guide (`#guide-modal`) and keep this file synced. First-party procedural `.glb` rigs require no external credit string.
3. **Budget & Meshopt Gate:** Never commit a `.glb` to `assets/models/` without confirming `EXT_meshopt_compression` (`gltfpack -cc -kn -km -noq`), preserved `extras.targetNames`, 1 unified `SkinnedMesh` / 1 material atlas, 17 canonical `24 fps` clips, and passing:
   ```bash
   npm run assets:inspect -- --input assets/models/<species>.glb --tier <adult|juvenile|lod1>
   ```

---

## Staged Production Asset Log

Staged production dinosaur assets in `assets/models/` are generated deterministically by `scripts/generate_paleo_glbs.js` as continuous high-sculpt welded-mesh, 1-draw-call skinned `.glb` rigs with embedded PNG/WebP atlases, `extras.targetNames` morph targets, 17 canonical `24 fps` clips, and `EXT_meshopt_compression`, with `createDinoRig()` active as an instant zero-network fallback during async load.

| Production `.glb` | Species ID | Tier | Mesh & Rig Spec (1 Draw Call) | Morphs & Clips | Texture Atlas & Compression | Size Budget | Provenance, Pipeline & License |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [`assets/models/trex.glb`](trex.glb) | `trex` | `adult` | Continuous sculpted `SkinnedMesh` (`≤ 36,000` tris), `≤ 45` deform bones, `1` material | `extras.targetNames` (`Morph_MuscleBulk`, `Morph_SnoutDeep`, `Morph_Osteoderms`, `Morph_PrimeScars`) · `17` canonical `24 fps` clips | `2048×2048` physical PBR + `EXT_meshopt_compression` (`gltfpack -cc -kn -km -noq`) | `≤ 6.0 MB` (inspect-verified) | **First-Party High-Sculpt Rig** (`scripts/generate_paleo_glbs.js`) — Project-owned / MIT (no third-party attribution required) |
| [`assets/models/trex_lod1.glb`](trex_lod1.glb) | `trex` | `lod1` | Welded fog-silhouette `SkinnedMesh` (`≤ 4,500` tris), shared `≤ 45` deform bones, `1` material (`>= 115m` switch) | Morph targets preserved · `17` canonical `24 fps` clips | Embedded atlas + `EXT_meshopt_compression` (`gltfpack -cc -kn -km -noq`) | `≤ 900 KB` (inspect-verified) | **First-Party Procedural LOD1 Rig** (`scripts/generate_paleo_glbs.js`) — Project-owned / MIT (no third-party attribution required) |
| [`assets/models/dakotaraptor.glb`](dakotaraptor.glb) | `dakotaraptor` | `juvenile` | Continuous sculpted `SkinnedMesh` (`≤ 26,000` tris), `≤ 40` deform bones, `1` material | `extras.targetNames` (`Morph_MuscleBulk`, `Morph_CrestHorns`, `Morph_PrimeScars`) · `17` canonical `24 fps` clips | `2048×2048` physical PBR + `EXT_meshopt_compression` (`gltfpack -cc -kn -km -noq`) | `≤ 4.5 MB` (inspect-verified) | **First-Party High-Sculpt Rig** (`scripts/generate_paleo_glbs.js`) — Project-owned / MIT (no third-party attribution required) |
| [`assets/models/dakotaraptor_lod1.glb`](dakotaraptor_lod1.glb) | `dakotaraptor` | `lod1` | Welded fog-silhouette `SkinnedMesh` (`≤ 4,500` tris), shared `≤ 40` deform bones, `1` material (`>= 110m` switch) | Morph targets preserved · `17` canonical `24 fps` clips | Embedded atlas + `EXT_meshopt_compression` (`gltfpack -cc -kn -km -noq`) | `≤ 900 KB` (inspect-verified) | **First-Party Procedural LOD1 Rig** (`scripts/generate_paleo_glbs.js`) — Project-owned / MIT (no third-party attribution required) |
| [`assets/models/triceratops.glb`](triceratops.glb) | `triceratops` | `adult` | Continuous sculpted `SkinnedMesh` (`≤ 36,000` tris), `≤ 45` deform bones, `1` material | `extras.targetNames` (`Morph_MuscleBulk`, `Morph_CrestHorns`, `Morph_Osteoderms`, `Morph_PrimeScars`) · `17` canonical `24 fps` clips | `2048×2048` physical PBR + `EXT_meshopt_compression` (`gltfpack -cc -kn -km -noq`) | `≤ 6.0 MB` (inspect-verified) | **First-Party High-Sculpt Rig** (`scripts/generate_paleo_glbs.js`) — Project-owned / MIT (no third-party attribution required) |
| [`assets/models/triceratops_lod1.glb`](triceratops_lod1.glb) | `triceratops` | `lod1` | Welded fog-silhouette `SkinnedMesh` (`≤ 4,500` tris), shared `≤ 45` deform bones, `1` material (`>= 115m` switch) | Morph targets preserved · `17` canonical `24 fps` clips | Embedded atlas + `EXT_meshopt_compression` (`gltfpack -cc -kn -km -noq`) | `≤ 900 KB` (inspect-verified) | **First-Party Procedural LOD1 Rig** (`scripts/generate_paleo_glbs.js`) — Project-owned / MIT (no third-party attribution required) |

---

## Poly Haven CC0 Photogrammetry Environment Assets (`assets/env/` & `assets/textures/`)

All natural environment scans, PBR soil/bark/rock texture scans, and equirectangular HDR sky probes are fetched reproducibly via `scripts/fetch_polyhaven_assets.py` from **Poly Haven** under **CC0 1.0 Public Domain** (commercial use permitted without attribution required; documented here for clarity):

- **HDR Sky (`assets/env/sky_valley_1k.hdr`):** `drakensberg_solitary_mountain_puresky` (`CC0 1.0`) — [Poly Haven](https://polyhaven.com/a/drakensberg_solitary_mountain_puresky)
- **PBR Terrain & Bark Scans (`assets/textures/*.jpg`):** `forrest_ground_01`, `brown_mud_leaves_01`, `coast_sand_01`, `aerial_grass_rock`, `chinese_cedar_bark` (`CC0 1.0`) — [Poly Haven Textures](https://polyhaven.com/textures)
- **3D Nature & Botanical Scans (`assets/env/*.glb`, Meshopt compressed):** `rock_face_01`, `rock_07`, `tree_stump_01`, `dead_tree_trunk`, `fern_02`, `shrub_03` (`CC0 1.0`) — [Poly Haven Models](https://polyhaven.com/models)
