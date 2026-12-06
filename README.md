# Thy Kingdom Come (v4.0.0 — Modern Three.js 0.180 HDR Engine & Hell Creek Photogrammetry Overhaul)

Standalone 3D Hell Creek Dinosaur Survival multiplayer web game powered by Three.js `0.180.0` (with esbuild client bundling & CC0 photogrammetry assets) and a zero-dependency Node.js room & WebRTC signaling server, with a Render Blueprint (`render.yaml`) and automated smoke tests.

> **Branch Note:** The `main` branch hosts **Thy Kingdom Come** (live at **https://atv-red-ball-tag.onrender.com**). The `graphics-lab` branch preserves the tank game and must remain untouched.

## What's New in v4.0.0 (AAA Three.js 0.180 Engine, Photogrammetry & Dynamic Survival Feel)

- **Three.js `0.180.0` HDR Post-Processing & Texel-Snapped Shadows (`src/engine/postProcessing.js`)**: Upgraded from Three.js `r128` to bundled `0.180.0` (`public/build/tkc-engine.js`) with a half-float MSAA `EffectComposer` running `GTAOPass` contact occlusion, volumetric crepuscular sunbeams (`GodRaysShader`), selective HDR `UnrealBloomPass`, filmic split grading (`EvrimaLensShader`), `OutputPass`, and `2048×2048` texel-snapped directional shadows with zero shimmer.
- **CC0 Poly Haven Photogrammetry, HDR Sky IBL & Multi-Layer PBR Terrain (`src/engine/environmentPbr.js`)**: Integrated CC0 1.0 Poly Haven photogrammetry rocks, cliffs, stumps, fallen trunks, alpha-composited ferns & shrubs (`assets/env/*.glb`), HDR sky irradiance (`sky_valley_1k.hdr`), 5 1K PBR nature texture sets (`forest`, `mud`, `sand`, `rock`, `bark` in `assets/textures/`), height/slope/wetness-blended 4-layer terrain, and gnarled 3D multi-limbed Dawn Redwood trunks.
- **`18,000+`-Tri High-Sculpt Dinosaurs & `2048×2048` Physical Skins (`scripts/generate_paleo_glbs.js`, `src/engine/dinoPhysicalSkin.js`)**: Rebuilt all 3 dinosaurs (*T. rex*, *Dakotaraptor*, *Triceratops*) with ~18k-triangle skeletal anatomy (costal contours, sunken eye sockets, layered raptor feathers, raised >45° sickle claws, helically grooved *Triceratops* horns, 17-scallop frill) shaded via `THREE.MeshPhysicalMaterial` (`clearcoat`, `sheen`, crevice AO, `2048×2048` Sobel normals, shoreline wetness, and Tapetum Night Sense).
- **55,000 Curved 3D Grass Blades w/ Interactive Dinosaur Parting (`src/engine/interactiveGrass.js`)**: Replaced flat grass cross-cards with 55,000 GPU toroidal curved 3D grass blades anchored to exact Hell Creek terrain height that sway in multi-wave wind, glow with backlit translucency, and physically bend/part around up to 12 nearby dinosaurs.
- **Weighty Slope/Spine/Tail Kinematics, Surface Particles & Survival Camera (`src/engine/locomotionFeel.js`)**: Added 4-point terrain slope alignment, turn-rate spine/neck banking with spring-damped tail whip inertia, 1-draw-call instanced footsteps/landing/combat hit particles, and an over-the-shoulder Evrima camera with dynamic sprint FOV rush and spring-arm terrain/rock collision.

## Highlights from v3.3.0 (Dinosaur Jump & Living AI Roster)

- **Allometric Jump & Canonical `Jump` Skeletal Animation (`[Space]` / Mobile `JUMP`)**: Added responsive jumping across *Tyrannosaurus rex*, *Dakotaraptor steini*, and *Triceratops horridus* (light nimble hops in hatchlings/raptors, weighty thuds on heavy sub-adults/adults; `[Space]` also performs a dismount leap from a pounce-latch, and bone fractures block jumping until mended). Baked the `17`th canonical `Jump` skeletal clip into all `.glb` rigs alongside procedural rig fallback animation, spatialized takeoff/landing audio, and multiplayer `'jump'` gait/action sync.
- **Automatic AI Dinosaur Replacement on Death**: Whenever an AI dinosaur is slain, starves, or bleeds out, its carcass remains in Hell Creek for scavenging while a fresh replacement AI dinosaur automatically enters at a safe distant clearings coordinate—preserving the room's configured AI population in both Solo Survival and Multiplayer Host/Guest ecosystems.

## Highlights from v3.2.0 (Sun-Dappled Daylight, 3-Layer Foliage & Countershaded Dinosaurs)

- **3-Layer Instanced Vegetation Architecture**: Retired stacked `ConeGeometry` trees in favor of `220` forked/buttressed branching leaf-card trees (including perimeter ridge-line canopies) with `alphaTest` `customDepthMaterial` dappled shadows, **`500` dense broadleaf understory bushes** for crouch ambush cover, and **`3,500` instanced grass/sedge clumps** using upward `(0, 1, 0)` normals and smooth GPU distance shrink culling (`58m`).
- **Seamless 5-Octave fBM Terrain, Game Trail & Sandstone Cliffs**: Replaced periodic soil waves with `sampleTileableValueNoise`, upgraded the terrain mesh (`128×128`) with smooth multi-biome splatting, cut-bank west hillside bluffs, a winding dirt game trail, multi-ridged canyon rim peaks, and `56` stratified sandstone cliff outcrops.
- **Atmospheric Sky Dome, Sunlit Contrast & Fresnel River Reflections**: Added a dynamic time-of-day atmospheric `skyDomeMesh` synchronized with brighter `ACESFilmicToneMapping` (`1.08`) sunlit lighting and Schlick Fresnel sky reflections + solar wave glint on Hell Creek water.
- **High-Contrast Countershaded Skins & Juvenile *T. rex* Jaw Fix**: Tucked the juvenile *T. rex* lower jaw seam (`Jaw` bone scaling + smoothed gular throat transition), sharpened dorsal osteoderm ridges, and upgraded all 5 `1024×1024` skins with luminous pale underbellies, dorsal freckles, warm brow flushes, and crevice AO.

## Highlights from v3.1.0 (Bioacoustics & High-Res PBR)

- **Multi-Layer Web Audio Bioacoustic Call Synth**: Replaced basic calls with a procedural sub-glottal + nonlinear formant vocal tract synthesizer (`SoundEngine.playCall`) using pink `noiseBuffer`, asymmetric `WaveShaperNode` brass saturation, growth-scaled pitch (`8%–120%` Prime), distance lowpass filtering, and a `1.45s` stereo Hell Creek forest slapback `ConvolverNode` across all 12 species×call combinations (*T. rex*, *Dakotaraptor*, *Triceratops*), plus tactile footstep/impact/sniff layers.
- **Brief Call Animation Locks**: Broadcast (`[1]`) and Threat (`[3]`) calls briefly lock locomotion & combat while executing full-body chest-heaving `Call_Broadcast` / `Call_Threat` animations (cancelled immediately if struck, swimming, or killed), while Friendly (`[2]`) and Distress (`[4]`) calls remain usable on the move with additive head/jaw articulation.
- **Always-On High-Res PBR Textures & Reflection Probe**: Upgraded terrain (`128×128`), bark, sedimentary rock, conifer needle rims (`alphaTest`), foliage, scales/feathers (`1024×1024` atlas + per-species Voronoi normal/roughness maps), and `4`-octave water with Sobel RGB `normalMap`s, `roughnessMap`s, `PMREMGenerator` overcast canopy reflections, close-up GLSL micro-grain, and maximum hardware `anisotropy` (always on, zero downgrade toggles).

## Highlights from v3.0.0 (*Evrima* Edition)

- **Zero-Runtime-CSS *Evrima* Design System (`STYLE_GUIDE.md`)**: Retired Tailwind Play CDN (`~350 KB` JIT) in favor of pure `:root` CSS tokens (`#0B0E0C`, `#1A1815`, `#E2DDD2`, `#9E2A2B`, `#C87D28`, `#3B4D3B`), sharp `0px–2px` chamfered corners, a left-aligned `440px` lobby rail over the foggy 3D Hell Creek diorama, diegetic diamond/blade SVG vitals, and `>=48px` `0.45`-opacity bone line-art mobile thumb controls.
- **Meshopt-Compressed Single-Draw-Call Rigged `.glb` Dinosaurs**: Shipped `trex.glb`, `dakotaraptor.glb`, and `triceratops.glb` (plus `*_lod1.glb`) via WASM `gltfpack -cc -kn -km -noq` and `src/config/speciesConfig.js`, featuring 26 deform bones, 5 ontogenetic morph targets (`Morph_MuscleBulk`, `Morph_SnoutDeep`, `Morph_CrestHorns`, `Morph_Osteoderms`, `Morph_PrimeScars`), all 17 canonical `24 fps` clips, and seamless live GLB hot-swap on spawn.
- **Custom `onBeforeCompile` GLSL World, Water & Tapetum Shaders**: Added `WATER_Y` shoreline riverbank mud wetness (`0.92 -> 0.24` roughness + darkened damp silt), GPU vertex wind sway on instanced redwoods and ferns, dual-wave perturbed tannin river normals, drifting low-lying swamp mist planes, `ACESFilmicToneMapping` (`1.08`), and zero-pass Tapetum + Fresnel Rim-Contour Night Vision (`[N]`) that keeps Sniff (`[Q]`) scent highlights vivid.

## Highlights from v2.1.0

- **Sculpted Organic Dinosaur Anatomy & 256×256 Procedural Paleo Skins**: Rebuilt 3D dinosaur bodies with sculpted organic torsos, necks, tails, and skulls (`createSculptedTorsoGeo` / `mergeNonIndexedGeos`) wrapped in crisp **256×256 procedural paleo skin textures**.
- **Multi-Tiered Dawn Redwood & Bald Cypress Forest**: Explore towering multi-tiered **Dawn Redwood** and **Bald Cypress** canopies, **7-frond ferns** for ambush and foraging cover, and **flapping sky pterosaurs** circling overhead.
- **Pack / Herd Proximity Aura & 3-Nutrient Bars**: Grouping up near same-species allies activates the **Pack / Herd Proximity Aura** badge on your HUD, alongside clear **3-Nutrient Diet bars** to track your **Thriving Diet (+35% growth speed)** bonus.
- **Smarter Dinosaur AI Behaviors**: Enhanced AI hunting, fleeing, scavenging, and pack/herd coordination across Hell Creek bots, plus seamless trait syncing when switching species.
- **In-Game Hell Creek Paleo Field Guide (`[G]`)**: Press **`G`** (or click **Guide**) anytime to open the built-in **Hell Creek Paleo Field Guide** covering species stats, growth stages, status effects, nutrients, and survival controls.

## Setting: Hell Creek Formation (~66 Ma)

Explore a seamless Late Cretaceous floodplain ecosystem featuring:
- **4 Interconnected Biomes**: **Hell Creek River** (with a central oxbow sandbar island), **Sandbar Beach**, **Multi-Tiered Dawn Redwood & Bald Cypress Forest** (with 7-frond ambush fern cover), and **Fern Prairie Floodplain**, ringed by sandstone bluffs.
- **Living Ecosystem**: Day/night sky and starfield cycle, dynamic weather (**Clear**, **River Mist**, **Rain** that dampens sound and scent ranges), fleeing land critters, swimming river fish & turtles, dragonflies/fireflies, and **flapping sky pterosaurs** that circle overhead above carcasses.

## Playable Dinosaurs, Growth & Paleo Skins

Grow smoothly from an **8% Hatchling/Juvenile** through **35% Adolescent** and **75% Adult** up to **100%–120% Prime** (unlocked by maintaining a **65%+ 3-Nutrient Diet average** or completing **1+ Life Goal**), with sculpted organic anatomy, real-time allometric bone morphing, Prime scars/accents, and shifting stats:

- ***Tyrannosaurus rex*** (Carnivore): Starts as a leggy, protofeathered cursorial juvenile (*"Nanotyrannus"* morph) and shifts into a massive bone-crushing apex adult with high fracture chance and **Crush** special bite.
- ***Dakotaraptor steini*** (Carnivore / Bleed): Feathered sprinter with sickle claws, tail/wing display fans, **Flank Pounce-Latch** onto larger dinosaurs (`[Space]` to hop off), and heavy arterial bleeding.
- ***Triceratops horridus*** (Herbivore): Fast herd calf whose upturned stubby brow horns grow into long forward-swept adult lances and vascular Prime frill display, equipped with **Frontal Frill Guard** (`[C]`) and **Gore Charge** knockback.

Choose from **5 High-Detail 256×256 Procedural Paleo Skins** for any species:
- **Floodplain Camo**, **Cypress Tiger**, **Badlands Ochre**, **Creekbed Slate**, and **Melanistic Shadow**.

## Survival Mechanics & Features

- **In-Game Hell Creek Paleo Field Guide (`[G]`)**: Interactive reference modal explaining the Hell Creek species roster, ontogenetic stages, Pack/Herd Aura, nutrients, bleed/fracture recovery, and controls.
- **Pack / Herd Proximity Aura & Smarter Dinosaur AI**: Staying near friendly packmates or herd members activates the **Pack / Herd Aura** HUD badge, while upgraded Hell Creek AI dinosaurs dynamically hunt, herd, scavenge, and react to threats—and slain AI dinosaurs automatically respawn at a safe distant clearing so the valley stays populated.
- **Traits, Life Goals & Toggleable Stage Cinematics**: Pick permanent adaptations at Spawn, Adolescent (35%), Adult (75%), and Prime (100%) via `[T]` or the milestone prompt (automatically synced when switching species). Each trait modifies abilities and sets a species-specific Life Goal. Ontogenetic Stage Cinematics can be toggled **ON/OFF** from the main menu.
- **3-Nutrient Diet Bars**: Track **Critters / Meat / Organs** (carnivores) or **Ferns / Cycads / Tubers** (herbivores) with live nutrient bars to maintain **Thriving Diet (+35% growth speed)**.
- **Species-Specific Sniff (`[Q]`) & Directional Sound Compass**:
  - **Sniff** emits a scent pulse and renders world markers + compass icons: carnivores track **carcasses, blood trails, critters, and nearby live prey**; herbivores locate **ferns, cycads, tubers, river water, and nearby predator musk**.
  - **Directional Sound Compass & Stereo Web Audio** surface directional ripples and distance-attenuated audio for footsteps, jumps, combat impacts, and **1–4 vocal calls** (Broadcast Roar, Friendly/Herd Call, Threat Call, Distress Cry).
  - Toggle **Night Sense (`[N]`)** for improved twilight and night visibility.
- **Bleed, Bone Fracture & Rest/Sleep Regeneration**:
  - Movement-sensitive **Bleed** worsens and drops blood decals when sprinting, while walking, resting, or sleeping clots wounds.
  - **Bone Fracture** causes a movement limp and prevents jumping until mended.
  - **Rest (`[H]` tap)** accelerates clotting and fracture mending; **Sleep (hold `[H]` or Sleep button)** boosts clotting, healing, and growth regeneration while conserving food/water.
- **3 Solo Save Slots**: Persistent `localStorage` slots (`tkc_solo_saves_v1`) save your dinosaur's species, skin, growth, vitals, nutrients, traits, goals, and world coordinates whenever you Sleep or return to the Menu.
- **Dev Mode Sandbox (`` ` `` or `🛠 Dev`)**: Live growth slider (`8%–120%`) and stage jump presets (`Juv`, `Adol`, `Adult`, `Prime`), live species/skin switcher, Refill Vitals, Full Heal, Bleed/Fracture toggles, God Mode, Carcass & Test Bot/Dummy spawners, Time-of-Day slider & Clear/Mist/Rain weather controls, Trait Picker, Cinematic tester, and an **Overhead Dev Radar**.
- **Multiplayer Ecosystem (WebRTC P2P + HTTP Fallback & Late-Join)**:
  - 4-character room codes, up to **8 players** per room alongside host-synced AI dinosaurs (`0–8`).
  - WebRTC DataChannel P2P sync via `/api/tkc/v1/room/*` (plus `/api/atv-tag/v1/room/*` compatibility) with automatic HTTP fallback.
  - **Seamless Late-Join** drops joining players directly into live `'playing'` rooms with synced biome seed, time, weather, carcasses, bots, and player snapshots, plus automatic **Host Migration** if the host leaves.
  - Host controls **Multiplayer Growth Pace (`1x`–`6x`)** and **Death Rules** (**Permadeath** or **Family `-20%` stage respawn**).

## Controls

- **Move / Sprint**: `W A S D` / Arrow keys (`Shift` to sprint; virtual thumbstick on mobile)
- **Jump**: `Space` (or `JUMP` button on mobile; also leaps off a Raptor pounce-latch)
- **Camera**: Drag or move mouse to orbit, scroll wheel to zoom
- **Bite / Horn / Slash**: `Left Click` or `F`
- **Special (Crush / Pounce-Latch / Gore Charge)**: `Right Click` or `V` (`Space` to dismount latch)
- **Crouch / Stalk / Frill Guard**: `C`
- **Eat / Graze / Drink**: `E`
- **Sniff**: `Q` · **Night Sense**: `N` · **Rest / Sleep**: tap / hold `H`
- **Traits**: `T` · **Paleo Field Guide**: `G` · **Calls**: `1–4` · **Dev Mode**: `` ` `` (Backquote)

## Local Development

```bash
npm start
```

Open `http://localhost:3000` in your browser.

## Smoke Tests

```bash
npm test
```

The smoke suite (`test/smoke.test.js`) starts the server on an ephemeral port and verifies:
- Valid JavaScript syntax in `server.js` and every inline `<script>` block in `public/index.html`, plus built `public/build/tkc-engine.js` bundle delivery
- Valid static DOM element IDs referenced in `public/index.html`
- `GET /healthz` health check response (`game: "Thy Kingdom Come"`, `version: "4.0.0"`)
- `GET /` serves the **Thy Kingdom Come** client configured for `/api/tkc/v1` and wired to `TKCEngine` (`0.180.0` HDR post-processing, photogrammetry environment & props, `2048px` physical skins, interactive 3D grass, locomotion physics & survival camera), `/assets/env/*`, and `/assets/textures/*`
- Full multiplayer lifecycle (`create`, `join`, WebRTC `rtcOut`/`rtcIn` signaling, `start`, **Late-Join** into an active room, `sync` state & `eventsOut`/`claimsIn` combat/call relay, and **host migration** on `leave`)

## Deploy to Render

### Option 1: One-Click Blueprint Deploy

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/VoraciousVole/atv-red-ball-tag)

### Option 2: Render Dashboard (Blueprint)

1. Push changes to `main` on GitHub (`VoraciousVole/atv-red-ball-tag`).
2. In the [Render Dashboard](https://dashboard.render.com/), click **New +** → **Blueprint**.
3. Connect your GitHub account and select **`atv-red-ball-tag`**.
4. Render detects `render.yaml` and configures the `atv-red-ball-tag` Node web service (`npm install`, `npm start`, `/healthz`).
5. Click **Apply** to deploy. Verify `<your-render-url>/healthz` returns `{"ok":true,"status":"ok","game":"Thy Kingdom Come",...}` and open `<your-render-url>/` to play.
