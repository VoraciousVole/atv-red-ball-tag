# THY KINGDOM COME — Visual Direction & UI/UX Style Guide (`Evrima` Edition)

**Target Aesthetic:** *The Isle (Evrima)* meets Late Cretaceous Hell Creek realism (`~66 Ma`)  
**Runtime Constraints:** Zero-dependency Three.js `r128` WebGL + Single-Page HTML/CSS/SVG, Mobile (`375×667+`) & Desktop (`60 FPS`)  
**Document Purpose:** Authoritative design system and refactoring specification replacing v2.1.0 Tailwind/SaaS styling with grounded, visceral, diegetic presentation.

---

## Creative North Star: *Maastrichtian Dread & Diegetic Minimalism*

Hell Creek was not a bright toy diorama framed by gray web cards—it was a suffocating, humid delta of cypress knees, tannin-dark channels, fern brake ambush zones, and bone-crushing megafauna. Every pixel on screen must reinforce **predator-prey tension**:

| Dimension | v2.1.0 Current State (Retire) | v3.0 Target State (*Evrima* Direction) |
| :--- | :--- | :--- |
| **UI Shape Language** | Bubbly `rounded-2xl` / `rounded-3xl` / `rounded-full` Tailwind pills | Sharp `0px–2px` corners, `45°` CSS chamfers, `1px` bone hairlines |
| **Surfaces** | Generic gray/stone cards (`bg-stone-900/80`) + soft shadows | Translucent canopy blacks (`#0B0E0C @ 75%`) + damp bark (`#1A1815`), flat lighting |
| **HUD Philosophy** | Text-heavy corners (`HEALTH 789 / 789`, `ONTOGENY`, `Crit 42`, key-hint footer) | Near-zero prose; SVG diamond dials, tapered blades, etched glyphs |
| **Lobby Layout** | Centered `max-w-3xl` SaaS configuration form covering the dino | Full-bleed foggy 3D world with a left-aligned `440px` vertical rail |
| **Mobile Controls** | Multi-colored opaque circles & pills (`lime-400`, `rose-900`, `sky-400`) | Low-opacity (`0.45`) bone-white SVG line art, `≥ 48px` ergonomic thumb arcs |
| **3D Visuals** | High-saturation greens (`#556a36`), smooth matte spheres/cones, clear blue sky (`0x8fb8ca`) | Desaturated olive/peat, welded smooth normals, procedural mud/bark/scale grit, murky `FogExp2`, high-contrast sun + deep shadows |

---

## 0. Architectural Tool Audit & Custom WebGL Innovations

An engineering audit of the initial `v3.0` draft identified five high-impact upgrades that cut runtime payload, eliminate mobile GPU stalls, simplify CI/Render deployment, and deepen Hell Creek visual realism inside our zero-dependency Three.js `r128` architecture:

| Audit Area | Initial Draft Pattern (Retired) | Audited Production Architecture (Active) | Measured Win / Rationale |
| :--- | :--- | :--- | :--- |
| **CSS & UI System** | Tailwind Play CDN (`~350 KB` runtime JS JIT) + utility classes | Pure `:root` CSS design tokens & semantic *Evrima* CSS classes (`~7 KB` inline `<style>`) | Enforces `border-radius <= 2px` structurally; eliminates runtime JIT overhead & speeds mobile first-paint |
| **Night Vision (`[N]`)** | Full-viewport CSS `backdrop-filter` on `#night-vignette` | Zero-pass Three.js `r128` `onBeforeCompile` GLSL Tapetum & Fresnel Rim-Contour shader (`uNightVision`, `uTime`, `uNightOrigin`, `uNightRange`) + thin dark peripheral `#night-vignette` edge | Avoids expensive per-frame mobile framebuffer copies; desaturates lit geometry inside `36m` (`54m` Nocturnal Ghost) with crisp grazing-angle Fresnel rim contours while keeping Sniff `[Q]` blood/amber/water/eyeshine vivid at `60 FPS` |
| **GLB Pipeline & Compression** | Khronos `toktx`/KTX2 (`-tc` / BasisU) + Blender-only source assumption | WASM `gltfpack` (`-cc -kn -km -noq`) + embedded PNG/WebP atlas + paired `scripts/optimize_dino.py` (Blender) & `scripts/generate_paleo_glbs.js` (deterministic Node skinned `.glb` builder) | `toktx` is absent in CI/Render and needs a `~380 KB` BasisU transcoder; `gltfpack -cc -kn -km -noq` decodes in `< 5 ms` via `~20 KB` `meshopt_decoder.js` and preserves bones, `extras.targetNames` morphs, and 16 canonical `24 fps` clips |
| **Terrain, Foliage & Water Shaders** | Flat static materials, uniform bank roughness, static ferns & flat river plane | Custom `onBeforeCompile` micro-grit, `WATER_Y` shoreline mud wetness (`roughness: 0.92 -> 0.18` + albedo darkening), GPU vertex wind sway on instanced ferns/reeds/crowns, dual-wave perturbed river normals | Adds wet shoreline sheen, living wind motion, and shimmering tannin water flow with zero extra CPU draw calls or VRAM textures |
| **Atmosphere, Grading & Streaming** | Static fog, `0.90` exposure, blocking or static fallback rigs | Drifting ground-level swamp mist ribbons, `THREE.ACESFilmicToneMapping` (`exposure: 0.92`), and live GLB hot-swap on load completion | Instant zero-network spawn via `createDinoRig()` followed by seamless in-place upgrade once Meshopt `.glb` decoding finishes |

### Summary of Audited Technical Upgrades

1. **Zero-Runtime-CSS *Evrima* Token Engine:** Retire Tailwind Play CDN (`~350 KB` runtime JS JIT) in favor of pure `:root` CSS design tokens and semantic `.tkc-*` *Evrima* CSS classes (`~7 KB` inline `<style>`). Removing runtime utility generation makes `border-radius <= 2px` structural across every panel, slot, and modal while slashing mobile first-paint latency.
2. **Zero-Pass GLSL Tapetum & Fresnel Rim-Contour Night Vision:** Retire full-viewport CSS `backdrop-filter` Night Vision (whose per-frame framebuffer copy tanks mobile fill-rate and washes out scent cues). Inject a custom Three.js `r128` `onBeforeCompile` GLSL Tapetum & Fresnel Rim-Contour shader driven by `uNightVision`, `uTime`, `uNightOrigin`, and `uNightRange` (`36m` base, `54m` with **Nocturnal Ghost**) that desaturates lit geometry inside the tapetum cone and sharpens grazing-angle Fresnel rim contours while keeping Sniff `[Q]` crimson blood (`#9E2A2B`), amber (`#C87D28`), water (`#466366`), and tapetum eyeshine colors vivid at `60 FPS`.
3. **Deterministic WASM `gltfpack` + Procedural Skinned GLB Pipeline:** Standardize on WASM `gltfpack` with flags `-cc -kn -km -noq` (decoding in `< 5 ms` via the `~20 KB` `meshopt_decoder.js` decoder) instead of Khronos `toktx`/KTX2 (`toktx` is unavailable in CI/Render and forces a `~380 KB` BasisU transcoder). Pair our Blender source optimizer (`scripts/optimize_dino.py`) with a deterministic Node skinned `.glb` builder (`scripts/generate_paleo_glbs.js`) emitting continuous welded-mesh, 1-draw-call rigged `.glb` assets with preserved `extras.targetNames` morph targets, embedded PNG/WebP texture atlases, and all `16` canonical `24 fps` animation clips.
4. **Custom `onBeforeCompile` Micro-Grit, Wet Mud, GPU Wind & River Normals:** Augment `MeshStandardMaterial` via `onBeforeCompile` with procedural micro-grit, `WATER_Y` height-based shoreline riverbank mud wetness (dropping roughness `0.92 -> 0.18` with wet albedo darkening), GPU vertex wind sway on instanced ferns, reeds, and canopy crowns, and dual-wave perturbed normals on the tannin river plane.
5. **Swamp Mist Ribbons, Filmic `0.92` Exposure & Live GLB Hot-Swap:** Layer drifting ground-level swamp mist ribbons across Hell Creek lowlands, calibrate `renderer.toneMapping = THREE.ACESFilmicToneMapping` at `toneMappingExposure = 0.92`, and hot-swap live dinosaur rigs in-place as soon as async Meshopt `.glb` loading completes.

---

## 1. Anti-Patterns (Strict Removal Rules)

The following visual patterns are **strictly forbidden** across every overlay, menu, modal, HUD cluster, and JS-generated template (`renderSoloSlotsUI`, `GUIDE_SECTIONS`, `openTraitModal`, `renderMpRoster`) in `public/index.html`:

### 1.1 Zero Border-Radius Above `2px`
- **Hard Rule:** `border-radius` must NEVER exceed `2px` on any container, button, card, input, modal, badge, scrollbar, or progress bar.
- **Retire Tailwind Play CDN & Utility Classes:** Remove `<script src="https://cdn.tailwindcss.com"></script>` completely (`~350 KB` runtime JIT) and strip every occurrence of:
  - `rounded-md`, `rounded-lg`, `rounded-xl`, `rounded-2xl`, `rounded-3xl`, `rounded-full`
  - Replace all styling with pure `:root` design tokens and semantic `.tkc-*` *Evrima* CSS classes (`border-radius: 0px` or `2px`, or geometric `clip-path` chamfers) inside the `~7 KB` inline `<style>` block.
- **Mathematical Exception:** Circular SVG `<circle>`/`<path>` radial stroke tracks and mobile thumbstick boundary hairlines may describe arcs internally **only** when rendered as crisp `1px–1.5px` wireframe line art without filled pill backgrounds.

### 1.2 No Generic Gray Containers or SaaS Card Grids
- **Banned Surfaces:** No Tailwind gray/slate/stone tokens (`#1f2937`, `#374151`, `bg-gray-*`, `bg-slate-*`, `bg-stone-800`, `bg-stone-900`, `bg-stone-950`, `bg-black/35`). Replace exclusively with `--bg-canopy` (`#0B0E0C`), `--bg-earth-bark` (`#1A1815`), or `--bg-peat` (`#121411`).
- **Banned Layouts:**
  - No centered dashboard modals floating in a sea of backdrop blur (`#setup-overlay > .max-w-3xl`).
  - No SaaS 3-column feature-card grids with pill badges (`CARN`, `BLEED`, `HERB`) for species or traits; use stacked, left-aligned vertical list rows separated by `1px` bone hairlines.
  - No boxed stat mini-cards (`#nut-a-label` / `#nut-b-label` / `#nut-c-label` rounded pills) or progress-bar tracks wrapped in padded gray tiles.

### 1.3 No Soft Drop Shadows, Skeuomorphic Bevels, or Neon Glows
- **Banned Effects:**
  - Remove soft ambient shadows (`box-shadow: 0 12px 34px rgba(0, 0, 0, 0.55)` on `.glass-panel`, Tailwind `shadow-lg`, `drop-shadow`). Depth comes strictly from **opacity contrast** and **`1px` hairline borders**, never blurred drop shadows.
  - Remove `.gold-btn` (`background: linear-gradient(135deg, #d97706, #b45309, #78350f)` and 3D bottom lip `box-shadow: 0 4px 0 #451a03`).
  - Remove `.select-pill.active` neon lime gradient + outer glow (`box-shadow: 0 0 14px rgba(132, 204, 22, 0.35)`).
  - Remove `.amber-glow` and `box-shadow` animations inside `@keyframes pulseDanger` (`.danger-pulse`); low-health or bleed alerts pulse via **stroke opacity or SVG fill alpha**, never glowing halos.
  - Remove arcade/UI-kit hues (`sky-400`, `fuchsia-300`, `indigo-900`, `purple-600`, `lime-400`, `emerald-500`, and the rainbow `#hud-growth-bar`). Dev Mode (`#dev-panel`) must use the same dark earth/bone/amber palette rather than neon magenta.

### 1.4 No Cluttered Text Overlays During Active Gameplay
During active survival (`#hud-layer` visible), **the world is the interface**:
- **Remove `#hud-species-name`, `#hud-stage-label`, `#hud-growth-pct`, `ONTOGENY`, `LIFE GOAL`, and `0 DONE` prose cards** from the permanent HUD. Players view full milestone prose/trait descriptions in `[T]` Traits or `[G]` Field Guide, not parked in the corner during a hunt.
- **Remove numeric text telemetry** during normal play (`HEALTH 789 / 789`, `FOOD 87%`, `WATER 87%`, `STAM 100%`, `Crit 42`, `Balanced Diet`). Represent all vitals visually through SVG vessels and tapered blades.
- **Remove the bottom-center desktop keybind bar** (`WASD Move · Drag/RMB Look · ...`). Keybindings belong inside `[G]` Field Guide and a transient first-spawn hint only.
- **Remove bottom-right desktop clickable call/action buttons** (`1 Roar`, `2 Herd`, `Sniff [Q]`, `Rest [H]`, `Sleep`) on non-touch devices. Keep `#interact-prompt` as a single micro-bracketed glyph (`[E]`) rather than `"PRESS [E] TO GRAZE PALEO-FLORA"`.
- **No Emoji Icons in Gameplay Chrome:** Replace `✨`, `🩸`, `🦴`, `🪨`, `💤`, `🦖`, `🛡`, `🐾`, `📣`, `👁`, `🛠` with clean monochrome or state-tinted inline SVG paths (`stroke="#E2DDD2"`, `1.5px` stroke weight).

---

## 2. UI & Diegetic HUD Aesthetic (*The Isle* Inspiration)

### 2.1 Authoritative Design Tokens (`:root` CSS Variables)

Replace the current `<style>` block in `public/index.html` with these exact tokens:

```css
:root {
  /* Core Ground & Canopy Surfaces */
  --bg-canopy: #0B0E0C;              /* Deep jungle canopy black */
  --bg-earth-bark: #1A1815;          /* Damp earth / bark secondary panel */
  --bg-peat: #121411;                /* Recessed slot / input field */
  --surface-overlay: rgba(11, 14, 12, 0.75);  /* Left-rail menus & modals */
  --surface-overlay-dense: rgba(11, 14, 12, 0.88); /* Modal scrim & death screen */
  --surface-hud: rgba(11, 14, 12, 0.38);      /* Subtle backing behind SVG vessels */
  --surface-touch: rgba(11, 14, 12, 0.18);    /* Mobile rest backing */

  /* Typography & Bone Hairlines */
  --text-bone: #E2DDD2;              /* Bone / parchment off-white primary */
  --text-ash: #9A958B;               /* Secondary metadata & sub-labels */
  --text-muted: #5F5B52;             /* Inactive states & axis ticks */
  --border-bone-hairline: rgba(226, 221, 210, 0.18); /* 1px structural divider */
  --border-bone-active: rgba(226, 221, 210, 0.56);   /* Hover / focused focus edge */

  /* Semantic Survival States */
  --state-blood: #9E2A2B;            /* Health trauma, arterial bleed, threat */
  --state-blood-deep: #5C1516;       /* Low-health pool base */
  --state-amber: #C87D28;            /* Stamina burn, hunger, fracture, scent */
  --state-moss: #3B4D3B;             /* Active selection & pack/diet harmony */
  --state-moss-edge: #5D745B;        /* Crisp moss selection border */
  --state-water: #466366;            /* Desaturated river slate for thirst */

  /* Geometry & Motion */
  --radius-none: 0px;
  --radius-tight: 2px;
  --clip-chamfer-sm: polygon(0 0, calc(100% - 6px) 0, 100% 6px, 100% 100%, 6px 100%, 0 calc(100% - 6px));
  --clip-chamfer-md: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px));
  --blur-overlay: blur(6px);
  --ease-ui: 140ms cubic-bezier(0.22, 1, 0.36, 1);

  /* Fonts */
  --font-display: 'Cinzel', Georgia, serif;
  --font-condensed: 'Oswald', 'Roboto Condensed', sans-serif;
  --font-ui: 'Roboto Condensed', 'Inter', system-ui, sans-serif;
}
```

### 2.2 Typography System

1. **Retire `Chakra Petch`:** Remove it from Google Fonts and `.font-hud`; sci-fi squared geometry clashes with prehistoric dread.
2. **Font Pairing:**
   - **Headlines, Species Binomials, & Milestones (`--font-display`):** `Cinzel` (`600`, `700`) — uppercase or small-caps feel, `letter-spacing: 0.14em` to `0.20em`, line-height `1.12`. Never drop shadow.
   - **Tactical Headers & Slot Titles (`--font-condensed`):** `Oswald` (`500`, `600`) — uppercase, `letter-spacing: 0.10em`.
   - **Stats, Tabs, Keycaps, & Mobile Touch Labels (`--font-ui`):** `Roboto Condensed` (`400`, `500`, `700`) fallback to `Inter` — uppercase for labels/stats with **strict `letter-spacing: 0.08em`** and `font-variant-numeric: tabular-nums` so counters never jitter.
3. **Proportional Scale Rules:**
   - Game Title (`THY KINGDOM COME`): `clamp(1.65rem, 3.2vw, 2.5rem)`, `font-weight: 700`, `letter-spacing: 0.18em`, `--text-bone`.
   - Section / Rail Headers: `11px` (`0.6875rem`), `font-weight: 700`, uppercase, `letter-spacing: 0.14em`, `--text-ash`, bottom `1px solid var(--border-bone-hairline)`.
   - Body Copy (Field Guide & Trait Descriptions only): `13px`, `line-height: 1.55`, `letter-spacing: 0.01em`, `#CFC9BC`.
   - Mobile Touch Labels & Sub-Stats: `10px`, `font-weight: 700`, uppercase, `letter-spacing: 0.08em`.

### 2.3 Ultra-Minimalist Diegetic HUD Blueprint

All HUD components sit directly against the 3D scene with `pointer-events: none` (except interactive mobile buttons and modal triggers). **No heavy backing boxes.**

```
┌────────────────────────────────────────────────────────────────────────────┐
│                           •  ─ ─ ─ │ ─ ─ ─  ▲ (1px Acoustic Horizon)       │ [T] [G] [≡]
│                                                                            │  (Top-Right
│                                                                            │   Ghost Icons)
│                                                                            │
│                                [E]  (Only in interact range)               │
│                                                                            │
│   ╭───────────────────────╮                                 ╭────╮ ╭────╮  │
│   │ ⬦ HP Vessel           │                                 │    │ │    │  │
│   │ ═══════════════▸ Stam │                                 ╰────╯ ╰────╯  │
│   │  ◇Hunger [▪▪▪] ◇Thirst│      (Mobile Left)          ╭───────╮  (Right │
│   │ ───|───────|─────|─── │      (0.45 Bone SVG)        │ ATTACK│   Arc) │
│   ╰───────────────────────╯                             ╰───────╯          │
└────────────────────────────────────────────────────────────────────────────┘
```

#### Component 1: Bottom-Left Diegetic Vital Cluster (`max-width: 248px`)
1. **Health & Arterial Bleed Vessel (Sharp Diamond-Shield SVG, `40×40px`):**
   - Outer frame: `1.5px` stroke in `#E2DDD2` (no rounded corners—rotated square / chamfered crest).
   - Inner fill clips vertically from bottom to top (`clipPath` / `<rect y="...">`) showing remaining HP fraction in translucent `--text-bone` (`0.82`) at healthy HP, shifting smoothly to `--state-blood` (`#9E2A2B`) below `65%` HP.
   - **Bleed Overlay:** When `bleed > 1`, a secondary downward-draining `--state-blood` hairline pulses opacity (`0.45 <-> 1.0`) across the vessel rim—replacing the `#hud-bleed-badge` text banner.
2. **Stamina Tapered Blade (`140px × 4px` SVG / `clip-path` polygon):**
   - Shape tapers sharply from `4px` height on the left to a `0px` needle point on the right (`polygon(0 0, 100% 50%, 100% 50%, 0 100%)`).
   - Color: `--text-bone` (`#E2DDD2`) above `35%`, shifting to `--state-amber` (`#C87D28`) below `35%` or while `FRACTURE` impairs sprint.
   - **Idle Fade:** Automatically transitions to `opacity: 0.18` after 4 seconds at `100%` stamina while walking/resting.
3. **Hunger & Thirst Radial Diamond Gauges (`34×34px` each):**
   - Rotated `45°` (`transform: rotate(45deg)`) crisp SVG square path (`pathLength="100"`) with `stroke-dasharray: 100` and `stroke-dashoffset: calc(100 - val)`.
   - Track stroke: `rgba(226, 221, 210, 0.16)` (`1.5px`); active stroke: `--state-amber` (`#C87D28`) for Hunger, `--state-water` (`#466366`) for Thirst (`#9E2A2B` flash below `20%`).
   - Centered minimalist `14px` un-rotated bone SVG line icon (ribcage/stomach silhouette for Hunger; water drop for Thirst)—zero `%` numbers.
4. **3-Nutrient Diamond Pips (Replacing `#nut-a-bar`/`#nut-b-bar`/`#nut-c-bar` Cards):**
   - Three `10×10px` rotated diamond SVGs stacked tightly beside the Hunger diamond (Nutrients A, B, C).
   - Each pip fills bottom-to-top (`0–100%`) in subtle moss (`#3B4D3B` / `#5D745B` when `>= 50`) or muted amber (`#C87D28` when `< 50`).
   - When **all 3 reach `>= 50`** (`Thriving Diet`), all three pips lock together with a crisp `1px solid #E2DDD2` outer diamond bracket—replacing the `"✨ Thriving (+35% Growth)"` badge.
5. **Ontogeny Hairline (`168px × 2px`):**
   - Ultra-thin bottom hairline track with 3 vertical tick marks at `29%` (Adolescent `0.35 / 1.20`), `62.5%` (Adult `0.75 / 1.20`), and `83.3%` (Prime `1.00 / 1.20`).
   - Fill bar in `--text-ash` (`#9A958B`), tipping into `--state-amber` past `100%`. Only reveals brief species/percentage text when holding/tapping `[Q]` Sniff or opening `[T]` Evolution.

#### Reference HUD SVG/CSS Pattern (Copy-Paste Ready)
```html
<!-- Tapered Stamina Blade + Sharp Diamond Radial Vessel Example -->
<svg class="tkc-diamond-gauge" viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
  <polygon points="18,2 34,18 18,34 2,18" fill="rgba(11,14,12,0.38)"
           stroke="rgba(226,221,210,0.18)" stroke-width="1.5" />
  <polygon id="hud-hunger-arc" points="18,2 34,18 18,34 2,18" fill="none"
           stroke="#C87D28" stroke-width="2" pathLength="100"
           stroke-dasharray="100" stroke-dashoffset="15" />
</svg>

<style>
  .tkc-stam-blade {
    width: 148px;
    height: 4px;
    background: rgba(226, 221, 210, 0.14);
    clip-path: polygon(0 0, 100% 60%, 100% 100%, 0 100%);
    transition: opacity 0.4s ease;
  }
  .tkc-stam-blade-fill {
    height: 100%;
    background: var(--text-bone);
    transition: width 80ms linear, background-color 180ms ease;
  }
  .tkc-stam-blade-fill.low { background: var(--state-amber); }
</style>
```

#### Component 2: Top-Center Acoustic & Scent Horizon
- Remove the enclosed `#sense-compass` rounded box, `biome-name`, and `time-weather` text header from permanent display (surface Biome/Time strictly inside Sniff `[Q]` pulse fade or `[G]` Guide).
- Render only a centered `min(340px, 68vw)` **1px feathered bone hairline** (`background: linear-gradient(90deg, transparent, rgba(226,221,210,0.35), transparent)`) with a `5px` central tick.
- Bearing markers use crisp `12px` monochrome/semantic SVG glyphs sliding along the line:
  - Footstep tremor: `4px` rotated diamond (`#E2DDD2`)
  - Territorial call / roar: `8px` angular chevron (`#C87D28`)
  - Distant fight clash: crossed angular fangs (`#9E2A2B`)
  - Active Sniff `[Q]` bearings: blood drop (`#9E2A2B`), bone shard (`#E2DDD2`), flora frond (`#3B4D3B` / `#5D745B`), river droplet (`#466366`).

#### Component 3: Top-Right Ghost Utility Strip & Diegetic Status Glyphs
- **Top-Right Buttons (`#hud-trait-btn`, `#hud-guide-btn`, `#hud-night-btn`, `#hud-dev-btn`, `#hud-fs-btn`, `#mute-btn`, `#quit-btn`):**
  - Remove background boxes; render as `32×32px` (or `48×48px` on coarse touch pointers) transparent SVG outline glyphs (`opacity: 0.55`, `opacity: 1.0` hover, `#C87D28` tint when Trait Pending or Night Sense active). Zero text captions like `"Guide"` or `"Dev"`—keep tooltips in `title` / `[G]` Field Guide.
- **Status Condition Strip (`22×22px` Etched Bone Icons):**
  - Fracture = split femur SVG (`#C87D28`)
  - Frill Guard / Stalk = angular shield / lowered spine SVG (`#E2DDD2`)
  - Pounce-Latch = hooked sickle claw SVG (`#9E2A2B`)
  - Rest / Sleep = folded wing/spine SVG (`#3B4D3B`)
  - Pack / Herd Aura (`#hud-pack-badge`) = twin chevrons (`#5D745B`, zero `"PACK AURA (+15%)"` pill text).

---

### 2.4 Menus, Lobby & Modals (*Evrima* Left-Rail Architecture)

#### Main Lobby (`#setup-overlay`)
- **Atmospheric Diorama Framing:** Keep `updateMenuDiorama()` running behind the UI in dense Hell Creek morning fog (`FogExp2 #2B332F`), offsetting the camera slightly (`lookAt` shifted left relative to screen center) so the selected species silhouette stands prominently in the right **65% open viewport**.
- **Left-Aligned Overlay Rail:**
  - Anchor `#setup-overlay` flush-left on desktop/landscape (`justify-content: flex-start`, `padding: 0`) rather than centered `items-center`.
  - Rail container:
    ```css
    .tkc-lobby-rail {
      width: min(440px, 100vw);
      height: 100dvh;
      overflow-y: auto;
      background: var(--surface-overlay); /* rgba(11, 14, 12, 0.75) */
      backdrop-filter: var(--blur-overlay); /* blur(6px) — static rail/modals only */
      -webkit-backdrop-filter: var(--blur-overlay);
      border-right: 1px solid var(--border-bone-hairline);
      padding: 28px 24px 24px;
      border-radius: 0px;
    }
    ```
- **Internal Rail Hierarchy:**
  1. **Header Block:** Small `10px` kicker (`HELL CREEK FORMATION · 66 MA`), `Cinzel` `THY KINGDOM COME` title (`#E2DDD2`), `1px solid var(--border-bone-hairline)` bottom rule. Zero pill border around the subtitle.
  2. **Mode Switch (`#tab-solo`, `#tab-mp`):** Two flush edge-to-edge tabs separated by a vertical `1px` bone divider; active tab has `#3B4D3B` fill (`rgba(59, 77, 59, 0.45)`) + `2px solid #E2DDD2` bottom edge.
  3. **Species Roster (Stacked Rows, Not Cards):**
     - Vertical list of 3 compact rows (`border-top: 1px solid var(--border-bone-hairline)`).
     - Active species gets `background: rgba(59, 77, 59, 0.42)` and a `2px solid #E2DDD2` left accent rule (`#3B4D3B` fill).
     - Show binomial name in `Cinzel` + single muted diet tag (`CARNIVORE · 7200 KG` in `--text-ash`, `0.08em` tracking); omit multi-sentence card descriptions until hovered or inspected in Field Guide.
  4. **Skin Selector (`#skin-group`):** `24×24px` sharp `2px`-radius raw color chips framed by `1px` hairlines (`border-color: #E2DDD2` when active)—no circular swatch dots (`rounded-full`).
  5. **Save Slots (`#solo-slots-grid`) & Rules:** Single-column stacked `2px` hairline rows (`--bg-peat` fill, muted `#3B4D3B` Continue button, `#9E2A2B` Delete hairline button).
  6. **Primary CTA (`#start-match-btn`):** Chamfered `--clip-chamfer-md` slab (`background: var(--state-moss)`, `border: 1px solid var(--state-moss-edge)`, `--text-bone`, `Cinzel` `letter-spacing: 0.14em`), shifting to `#485E48` on hover.

#### Modals (`#trait-modal`, `#guide-modal`, `#death-overlay`, `#dev-panel`)
- **Overlay Backdrop:** Flat `rgba(11, 14, 12, 0.88)` with `blur(6px)` *(modal overlay only; never apply full-viewport CSS `backdrop-filter` during active `60 FPS` survival gameplay)*.
- **Modal Panel Shell:** `--bg-canopy` (`#0B0E0C`) or `--bg-earth-bark` (`#1A1815`), `1px solid var(--border-bone-hairline)`, `border-radius: 2px`, `clip-path: var(--clip-chamfer-md)`. Zero `box-shadow`.
- **#dev-panel:** Compact right-edge vertical drawer (`border-left: 1px solid var(--border-bone-hairline)`, `--bg-canopy @ 0.85`), bone sliders (`accent-color: #C87D28`), sharp `2px` buttons.
- **#death-overlay:** Stark full-screen vignette shifting to `#0B0E0C` scrim, crimson `#9E2A2B` hairline rule under `CLAIMED BY HELL CREEK`, minimalist respawn/menu buttons.

---

### 2.5 Mobile Ergonomics & Touch Controls

All touch controls inside `#mobile-controls` (`max-width: 639px` or `pointer: coarse`) must obey strict thumb-arc and stealth-opacity rules:

1. **Hitbox Floor (`>= 48px × 48px`):**
   - Virtual Left Thumbstick Zone (`#touch-stick-base`): **`112px × 112px`** outer touch target (`84px` visual ring, `36px` inner nub).
   - Primary Bite/Thrust (`#touch-attack-btn`): **`62px × 62px`** chamfered octagon/diamond button in the immediate right thumb rest.
   - Special/Pounce/Crush/Gore (`#touch-special-btn`): **`52px × 52px`** sitting diagonally upper-left of Primary Attack along the right thumb arc.
   - Secondary Actions (`#touch-eat-btn`, `#touch-guard-btn`, `#touch-sniff-btn`, `#touch-sleep-btn`, `#touch-call-toggle`): minimum **`48px × 48px`** hitbox (`min-width: 48px; min-height: 48px`) using `padding` expansion if the visual glyph is `36px`.
2. **Safe Area & Thumb Arc Placement:**
   - Anchor bottom controls `calc(18px + env(safe-area-inset-bottom))` above the bottom edge (above/beside the low-profile bottom-left vital diamond cluster, ensuring zero overlap at `375×667`).
   - Left thumbstick centered ~`72px` from left edge; right action cluster anchored ~`16px` from right edge along a `110°` ergonomic arc (`Attack` bottom-right, `Special` upper-left of Attack, `Crouch/Guard` and `Eat/Drink` above, `Calls/Sniff/Sleep` along the outer rim).
3. **`0.45` Opacity Bone Line-Art Standard:**
   - Idle state on **all** touch controls: `opacity: 0.45`, background `rgba(11, 14, 12, 0.18)`, `1px solid rgba(226, 221, 210, 0.35)`, stroke `1.5px solid #E2DDD2`.
   - Active press (`:active` / `.touch-hot`): `opacity: 0.88`, fill shifts briefly to `rgba(59, 77, 59, 0.55)` (or `rgba(158, 42, 43, 0.55)` for Attack, `rgba(200, 125, 40, 0.55)` for Special).
   - **No filled solid crimson/amber/indigo circles** obscuring foliage or stalking predators on a `375px` screen.
4. **Thumbstick Sprint Lock & Radial Calls:**
   - Pushing the stick beyond `85%` radius latches sprint automatically with an amber top tick notch on the stick ring (`#C87D28`).
   - `#touch-calls-drawer` expands cleanly upward above `#touch-call-toggle` as `48×48px` `2px`-sharp call buttons (`1 Roar`, `2 Herd`, `3 Threat`, `4 Help`) with `letter-spacing: 0.08em`.

---

## 3. 3D Environment, Models & Gritty Textures (Mobile-Optimized)

*Goal:* Shift 3D visuals from clean toy shapes to **humid, overcast, muddy Cretaceous realism** while staying under mobile fill-rate and memory limits (`r128`, `< 1.5 MB` procedural textures, `<= 120` draw calls).

### 3.1 Naturalistic Hell Creek Palette & Renderer Grading

#### Renderer Calibration (`initScene`)
- Enable physically grounded tone mapping immediately to curb neon highlights:
  ```js
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputEncoding = THREE.sRGBEncoding;
  ```
- Cap pixel ratio on mobile to conserve battery & fill-rate: `Math.min(window.devicePixelRatio || 1, isCoarseTouch ? 1.5 : 2)`.
- Layer drifting ground-level **swamp mist ribbons** along river channels and low hollows to give foreground conifers and stalking predators depth separation under `FogExp2`.

#### Desaturated Terrain, Water & Flora Hex Targets
Replace bright greens (`#556a36`, `#62933a`) and cyan river planes (`0x225a54`) with earthy, wet, humic values:

| World Element | v2.1.0 Color (Retire) | v3.0 Grounded Hex | Surface Roughness / Specular |
| :--- | :--- | :--- | :--- |
| **Deep Riverbed Mud** | `#4D4638` | **`#1F1B16`** | `0.85` submerged silt |
| **Wet Bank Silt / Shoal** | `#C6AD7F` | **`#473E31`** | `0.18–0.42` `WATER_Y` wet bank sheen |
| **Redwood Forest Duff** | `#354D29` | **`#22291E`** | `0.94` matte needle litter |
| **Fern Prairie Olive** | `#556A36` | **`#363E29`** | `0.90–0.92` weathered herbaceous loam |
| **Sandstone Perimeter Bluffs** | `#8C7355` | **`#594B3C`** | `0.92` striated sedimentary rock |
| **Tannin River Surface** | `0x225A54` | **`0x162421`** | `roughness: 0.14`, `metalness: 0.42`, dual-wave normals, `opacity: 0.88` |
| **Redwood / Cypress Bark** | `0x4C3726` | **`0x2E241C`** | `roughness: 0.94` fissured bark |
| **Canopy Tier 1 -> Tier 3** | `#24421E -> #5C7532` | **`#192718 -> #334224`** | `roughness: 0.88` dark conifer needles |
| **Understory Ferns & Cycads** | `#46742B -> #62933A` | **`#293B22 -> #3D4B2B`** | `roughness: 0.84` damp waxy fronds |

#### Desaturated Naturalistic `SKINS` Targets
Replace high-chroma stripes and stark white tail rings with authentic predator/herbivore countershading:
- `floodplain_camo`: `base: '#3D4830'`, `belly: '#8E8B74'`, `stripe: '#1A2015'`, `crest: '#8C6D32'`, `primeGlow: '#A37B35'`
- `cypress_tiger`: `base: '#6B3D27'`, `belly: '#9C8B75'`, `stripe: '#1A1410'`, `crest: '#9E4B28'`, `primeGlow: '#B35B30'`
- `badlands_ochre`: `base: '#876742'`, `belly: '#AD9B7D'`, `stripe: '#3E2B19'`, `crest: '#8F3C30'`, `primeGlow: '#B27636'`
- `creekbed_slate`: `base: '#3E484B'`, `belly: '#818886'`, `stripe: '#171C1E'`, `crest: '#7B3439'`, `primeGlow: '#963A40'`
- `melanistic_night`: `base: '#1B1E20'`, `belly: '#2D3134'`, `stripe: '#090B0C'`, `crest: '#3B4D3B'`, `primeGlow: '#526B54'`
- **Eye Sclera & Cornea Fix:** Replace bright yellow cartoon eye spheres (`step_22.png` *T. rex*) with sunken orbital brow shadows (`#151310`) framing realistic **#9E742A iris + vertical slit pupil** (`roughness: 0.12` glossy cornea, `metalness: 0.1`).

---

### 3.2 Gritty Procedural Textures, Smooth Normals & Custom `onBeforeCompile` Shaders

1. **Mandatory Smooth Organic Normals (Fix Tail/Body Seaming):**
   - Current non-indexed / lathe rings in `createSculptedTorsoGeo` / tail segments produce visible faceted seams when normals are computed per-triangle.
   - **Rule:** Compute continuous radial normals analytically across shared longitudinal rings (average ring vertex normals before cloning/deforming, or build indexed lathe rings and call `computeVertexNormals()` **before** `toNonIndexed()`) so hips, thighs, and tapering tails shade as cohesive musculature.
2. **Three Shared Procedural Detail Maps (`CanvasTexture`, `256×256`):**
   Keep mobile VRAM under `1.5 MB` by sharing **3 greyscale grit maps** globally across all instances rather than generating per-creature high-res bump textures:
   - **Map A — Osteoderm Scale & Scar Grit (`getGritBumpTexture('scales')`):** `256×256` tiled Voronoi pebble-scale clusters + fine directional scar noise.
     - Dinosaur body material: `MeshStandardMaterial({ map: skinTex, bumpMap: scaleBump, bumpScale: 0.038, roughnessMap: scaleRough, roughness: 0.78, metalness: 0.04 })`.
     - **Damp Snout/Claw Contrast:** Paint lower roughness (`0.28–0.35`) in UV regions or separate keratin jaw/claw materials (`roughness: 0.34`) so gums, teeth, nostrils, and wet mud splatter catch subtle damp highlights while flanks stay matte (`0.78`).
   - **Map B — Fibrous Feather / Calf Down Material:** On *Dakotaraptor* wing fans, crests, and juvenile *T. rex* protofeathers, omit bump/specular gloss (`roughness: 0.93`, `metalness: 0.0`) with fine vertical barbule streaks on alpha/color texture so plumage reads dry/matte against scaled legs.
   - **Map C — Fissured Bark & Riverbank Mud Grit:** Apply a shared `256×256` vertical bark `bumpMap` (`bumpScale: 0.065`, `roughness: 0.94`) to `treeTrunkGeo` / `kneeGeo`, paired with shader-driven shoreline wetness along `WATER_Y`.
3. **Custom `onBeforeCompile` GLSL Surface, Foliage & Water Hooks (Zero Extra Draw Calls):**
   - **Micro-Grit Injection:** Inject world/UV-frequency GLSL micro-grit directly into hide, bark, and terrain `MeshStandardMaterial` fragments to break up flat macro shading at close range.
   - **`WATER_Y` Shoreline Riverbank Mud Wetness:** Modulate terrain fragments relative to `WATER_Y`, dropping surface roughness smoothly from `0.92` on dry upland loam down to `0.18` on saturated mudbanks while darkening wet albedo along the waterline.
   - **GPU Vertex Wind Sway:** Animate instanced ferns, reeds, and conifer/cypress canopy crowns in the vertex shader via `uTime` and world-space instance phase—zero per-frame CPU `InstancedMesh` matrix uploads.
   - **Dual-Wave Perturbed River Normals:** Inject dual-scrolling wave normal perturbation in `onBeforeCompile` on the tannin river plane (`0x162421`) so overcast sun and moonlight shimmer organically across flowing water.
4. **Lightweight Mobile MatCap Option (`lowGfx` Auto-Profile):**
   - If measured FPS drops `< 38 FPS` on mobile, allow swapping distant bots and foliage from multi-light `MeshStandardMaterial` to baked directional `THREE.MeshMatcapMaterial` (using a procedural `128×128` offscreen canvas spherical shading gradient matching overhead sun + cool ground bounce + wet rim). Zero dynamic light calculation per fragment!
   - Mobile shadow map ceiling: `1024×1024` (`2048×2048` desktop), shadow frustum tightened around `playerDino` (`±95m` mobile / `±150m` desktop), `sunLight.shadow.bias = -0.0005`.

---

### 3.3 Exponential Fog, Contrast Lighting & Night Vision Mode

#### Murky Exponential Fog (`THREE.FogExp2`)
Fog serves two purposes simultaneously: **visceral ambush dread** (predators emerging out of coastal swamp haze) and **mobile performance culling** (smoothly hiding `camera.far` geometry clipping at `260m` mobile / `380m` desktop).

| Weather / Time State | Fog & Sky Hex (`scene.fog.color`) | `FogExp2.density` | Directional Sun Hex / Intensity | Cool Hemisphere Fill (`sky / ground / int`) |
| :--- | :--- | :--- | :--- | :--- |
| **Day — Clear Delta Haze** | `#3B443E` | `0.0072` | `#FFE4B8` / `1.15` | `#5F7072` / `#131814` / `0.36` |
| **Day — Cypress Swamp Mist** | `#343E3A` | **`0.0135`** | `#C8D0C8` / `0.62` | `#4E5B58` / `#141915` / `0.42` |
| **Storm — Heavy Rain** | `#1F2726` | **`0.0118`** | `#8FA0A2` / `0.45` | `#3A4648` / `#0E1311` / `0.34` |
| **Dusk / Dawn Ambush** | `#382B24` | `0.0088` | `#D4723C` / `0.95` | `#4D454B` / `#101210` / `0.28` |
| **True Night (Sense OFF)** | `#060908` | **`0.0155`** | `#4A5B6B` / `0.18` | `#162024` / `#060807` / `0.20` |
| **Night Vision (Sense ON)** | `#050807` | **`0.0235`** | `#5D6E6B` / `0.10` | `#232B28` / `#080B09` / `0.40` |

> **Lighting Contrast Mandate:** Keep `hemiLight.intensity` between `0.20` and `0.42` (down from `0.85` in `v2.1.0`) while driving primary sunlight `sunLight.intensity` to `1.15`. Lowering ambient fill creates dark, cool tree-canopy shadows (`#121713`) where dark *Triceratops* and crouched *Dakotaraptor* genuinely vanish until movement betrays them.

#### Night Vision (`Night Sense [N]`) Visual Specification
Avoid turning the night sky uniformly bright mint-green (`#16382b` in v2.1.0), and **do NOT use full-viewport CSS `backdrop-filter`** (which forces a costly mobile per-frame framebuffer copy and washes out Sniff `[Q]` cues). Instead, implement *Evrima*'s tense **zero-pass short-range tapetum vision**:
1. **Tight Distance Pool & Shader Uniforms:** Attach a camera/head-positioned low-radius `THREE.PointLight(0x889992, intensity: nightBoost ? 1.5 : 1.15, distance: isNocturnalTrait ? 54 : 36, decay: 1.8)` while keeping outer `FogExp2` dense (`#050807`, `density: 0.0235`) so everything beyond `36m` (`54m` with **Nocturnal Ghost**) swallows into pure black silhouette. Update shared GLSL uniforms **`uNightVision`** (`0.0 -> 1.0`), **`uTime`**, **`uNightOrigin`** (player/camera world position), and **`uNightRange`** (`36.0` base, `54.0` with **Nocturnal Ghost**) every frame.
2. **In-Shader Tapetum Desaturation, Fresnel Rim Contours & Thin `#night-vignette` Edge:**
   - **Zero-Pass `onBeforeCompile` Fragment Shader:** Inside lit world, foliage, terrain, and creature materials, compute distance falloff from `uNightOrigin` against `uNightRange` (`36m` / `54m`). Inside range when `uNightVision > 0`, desaturate lit albedo toward cold tapetum monochrome and blend crisp **grazing-angle Fresnel rim contours** (`pow(1.0 - max(dot(N, V), 0.0), 3.0)`) so moving predators, horns, and ridge lines catch eerie silver-sage edge highlights with zero extra render passes.
   - **Thin Peripheral `#night-vignette` Edge:** Keep `#night-vignette` strictly as a lightweight `pointer-events: none` peripheral radial blackout (`radial-gradient(circle, transparent 42%, rgba(5, 8, 7, 0.86) 94%)`) with **zero CSS `backdrop-filter`**, preserving `60 FPS` fill-rate on mobile.
3. **Vivid Bioluminescent & Scent Highlights:**
   - **Tapetum Eye Glint:** Dinosaur eye materials boost faint `emissive: 0x3b4d3b` / `0x6b4b18` (`emissiveIntensity: 0.45`) only while `nightSenseOn` is true so hidden predators occasionally catch a chilling pinprick reflection.
   - **Sniff `[Q]` Accents:** Because desaturation occurs selectively inside lit geometry shaders rather than a full-screen CSS filter, floating scent plumes—coagulated crimson (`#9E2A2B` arterial blood trails), amber (`#C87D28` carcasses), lichen moss (`#4E684A` edible flora), and slate blue (`#466366` riverbanks)—stay vivid and pierce cleanly through the monochrome night fog.

---

## 4. Implementation Checklist (Step-by-Step Refactoring Plan)

Execute this refactoring in sequential phases against `/home/antigravity/VoraciousVole/atv-red-ball-tag/public/index.html`. Verify `test/smoke.test.js` contracts at every milestone.

### Phase 0 — Contract & Branch Safety Pre-Flight
- [ ] Sync `main` (`git pull --rebase origin main`) and confirm `graphics-lab` / `origin/graphics-lab` are untouched.
- [ ] Audit `test/smoke.test.js` static checks before deleting/renaming any DOM element:
  - Note that `test/smoke.test.js` requires every literal `document.getElementById('...')` in `<script>` to have a matching `id="..."` in HTML, AND asserts presence of `id="guide-modal"`, `id="hud-pack-badge"`, `dev-growth-slider`, `tkc_solo_saves_v1`, `createSculptedTorsoGeo`, `mergeNonIndexedGeos`, `hasPackAura`, `syncTraitsForSpeciesChange`.
  - Keep existing DOM IDs intact where logical (e.g., repurpose `#hud-pack-badge`, `#sense-compass`, `#guide-modal`, `#trait-modal`, `#setup-overlay`) OR remove matching JS `getElementById` calls cleanly whenever an obsolete widget (like the desktop key-hint footer or numeric nutrition text) is retired.

### Phase 1 — Design Tokens, Zero-CDN CSS & Font Overhaul (`public/index.html` Lines 1–50)
- [ ] Retire `<script src="https://cdn.tailwindcss.com"></script>` (`~350 KB` runtime JIT) completely.
- [ ] Update Google Fonts `<link>` (`line 9`) to load `Cinzel:wght@600;700`, `Oswald:wght@500;600`, and `Roboto+Condensed:wght@400;500;700` (remove `Chakra+Petch`).
- [ ] Add the full `:root` CSS custom properties block from **Section 2.1** and semantic `.tkc-*` *Evrima* CSS classes (`~7 KB` inline `<style>`).
- [ ] Replace `.font-hud`, `.glass-panel`, `.select-pill`, `.select-pill.active`, `.gold-btn`, `.amber-glow`, `.danger-pulse`, and scrollbar styles with flat `rgba(11, 14, 12, 0.75)` / `#1A1815` rules, `1px` bone hairlines, `<= 2px` corners, CSS chamfers (`clip-path`), and opacity-only danger pulsing.
- [ ] Strip all `rounded-md`, `rounded-lg`, `rounded-xl`, `rounded-2xl`, `rounded-3xl`, `rounded-full`, `bg-stone-*`, `shadow-*`, and bright neon Tailwind classes (`sky-*`, `fuchsia-*`, `indigo-*`, `purple-*`, `lime-*`) across HTML templates and JS string literals (`renderSoloSlotsUI`, `GUIDE_SECTIONS`, `openTraitModal`, `renderMpRoster`, `mp-hud-roster`).

### Phase 2 — Left-Aligned Lobby Rail & Sharp Modals (`public/index.html` Lines 280–592 & `setupUI`)
- [ ] Convert `#setup-overlay` (`line 432`) into a full-height left-aligned vertical rail (`width: min(440px, 100vw)`, `rgba(11, 14, 12, 0.75)`, `blur(6px)`, `border-right: 1px solid var(--border-bone-hairline)`).
- [ ] Shift `updateMenuDiorama()` camera framing slightly so the live dinosaur stands in the clear right-hand ~65% of the screen behind ground-level fog.
- [ ] Refactor `#species-group`, `#skin-group`, `#bot-count-group`, `#mp-growth-group`, `#respawn-mode-group`, `#solo-slots-grid`, `#mp-panel`, and `#start-match-btn` (`renderSoloSlotsUI`, lines 4077–4143) to flat hairline rows, `#3B4D3B` active selections, `2px` square skin swatches, and chamfered CTA geometry.
- [ ] Restyle `#trait-modal`, `#guide-modal` (including `GUIDE_SECTIONS` HTML strings at lines 5471–5648), `#death-overlay`, and `#dev-panel` to `--bg-canopy` / `--bg-earth-bark` with `1px` bone hairlines and `0–2px` sharp edges. Relocate the retired desktop control reference strictly inside `GUIDE_SECTIONS.survival`.

### Phase 3 — Diegetic SVG HUD & `0.45` Mobile Ergonomics (`public/index.html` Lines 53–278 & `updateHUD`)
- [ ] Replace `#hud-layer` text cards (lines 58–247) with:
  - Bottom-left diegetic SVG vital cluster: diamond Health/Bleed crest, tapered Stamina blade (`3px->1px`), Hunger & Thirst `34px` `45°` SVG diamonds, 3 geometric Nutrient pips (`A/B/C`), and `2px` Ontogeny hairline with stage ticks.
  - Top-center frameless `1px` feathered `#sense-compass` horizon hairline + directional SVG markers.
  - Top-right `32px` (mobile `48px`) ghost SVG utility triggers + `22px` etched status glyphs (zero emojis, zero pill borders).
  - Compact `#interact-prompt` (`[E]` bone glyph).
- [ ] Refactor `#mobile-controls` (`lines 249–278`) so `#touch-stick-base` (`112px`), `#touch-attack-btn` (`62px`), `#touch-special-btn` (`52px`), and all secondary controls (`>= 48px × 48px`) sit in comfortable thumb arcs using `env(safe-area-inset-*)` and `opacity: 0.45` bone-white SVG line art.
- [ ] Update `updateHUD(dt)` (`line 4570+`) to animate SVG `stroke-dashoffset`, bleed clip-rect heights, stamina blade idle-fade (`opacity: 0.18`), 3-nutrient diamond pips + Thriving rim lock, and `#hud-pack-badge` SVG chevron visibility.

### Phase 4 — 3D Material Grit, `onBeforeCompile` Shaders, Atmosphere & Live GLB Hot-Swap (`public/index.html`)
- [ ] Add `renderer.toneMapping = THREE.ACESFilmicToneMapping`, `toneMappingExposure = 0.92`, `renderer.outputEncoding = THREE.sRGBEncoding`, and mobile pixel-ratio/shadow-map caps inside `initScene()`.
- [ ] Update `SKINS` (`lines 611–617`) and `getSkinTexture()` (`line 1160+`) to desaturated countershaded palettes, realistic shadowed slit-pupil eyes, and cached `256×256` scale/bark/mud `bumpMap` + `roughnessMap` detail textures.
- [ ] Smooth vertex normals across organic body/tail/neck rings in `createSculptedTorsoGeo` / `createDinoRig` so tail bases render without octagonal facet seams, and wire live GLB hot-swap on load completion over the instant `createDinoRig()` fallback.
- [ ] Update terrain vertex colors, river plane, redwood/cypress foliage palettes, and ferns inside `buildWorld()` (`lines 2976–3200`) to grounded Maastrichtian mud/olive/bark hex values, adding `onBeforeCompile` micro-grit, `WATER_Y` shoreline mud wetness (`0.92 -> 0.18` roughness + albedo darkening), GPU vertex wind sway on instanced ferns/reeds/crowns, dual-wave perturbed river normals, and drifting ground-level swamp mist ribbons.
- [ ] Update `updateWorldEnvironment(dt)` (`lines 4247–4297`) with the murky `FogExp2` schedule (`0.0072–0.0235`), low cool `HemisphereLight` (`0.20–0.42`) vs. high-contrast `DirectionalLight` (`1.15`), and the zero-pass GLSL Night Vision shader (`uNightVision`, `uTime`, `uNightOrigin`, `uNightRange` `36m`/`54m`) + thin dark peripheral `#night-vignette` (zero CSS `backdrop-filter`) + tapetum eye glint.

### Phase 5 — Automated Verification & Multi-Viewport QA
- [ ] Verify zero banned Tailwind/CSS patterns remain via regex audit:
  ```bash
  rg -n "rounded-(md|lg|xl|2xl|3xl|full)|bg-stone-|box-shadow:.*34px|Chakra Petch|amber-glow|cdn\.tailwindcss\.com" public/index.html
  ```
  *(Expect `0` matches except explicitly documented geometric comments if any.)*
- [ ] Run `npm test` and confirm **all** checks pass cleanly (valid JS syntax, all static DOM IDs matched, multiplayer & `/healthz` checks, `STYLE_GUIDE.md` & `ATTRIBUTION.md` checks, `optimize_dino.py --self-test`, and `speciesConfig.js` / GLB validation intact).
- [ ] Run live browser & screenshot QA at `1280×800` desktop and `375×667` mobile: verify zero console/page errors, `border-radius <= 2px` across computed styles, left-rail lobby framing over foggy *T. rex* diorama, diegetic HUD vessels, `>= 48px` `0.45`-opacity touch controls, smooth shaded/hot-swapped dinos, wet riverbanks, swamp mist, and Night Vision `[N]` Fresnel rim-contour atmosphere.

---

## Section 5: Dinosaur Asset Pipeline, Rigging & Growth Architecture

Because **Thy Kingdom Come** generates Hell Creek terrain, river channels, dawn redwoods, ferns, and weather entirely in procedural code (`buildWorld()`), RAM, network payload, and GPU skinning budgets belong almost exclusively to playable dinosaur models. Moving from pure procedural dinosaur primitives to **streamlined, Meshopt-compressed `.glb` rigs** must strictly honor mobile memory limits and *The Isle (Evrima)* artistic cohesion.

### 5.1 Asset Sourcing, Licensing & Gritty Material Standards (*The Isle* Realism)

1. **Production Format Rule:** Ship **Binary glTF 2.0 (`.glb`) ONLY** inside `assets/models/*.glb`. Never ship `.fbx`, unbundled `.gltf` + `.bin`, or raw `.blend` files to production browsers. Stage third-party source downloads inside gitignored `assets/raw/` and intermediate Blender/builder outputs inside gitignored `assets/build/`.
2. **Permissive Open-Source & First-Party Licensing Only:**
   - First-party deterministic builds emitted by `scripts/generate_paleo_glbs.js` are project-owned (MIT, zero external attribution debt).
   - Every third-party model must carry **`CC0 1.0`** (Public Domain) or **`CC-BY 4.0`** (Commercial Attribution) licensing, documented with source URL, author, and license status in [`assets/models/ATTRIBUTION.md`](assets/models/ATTRIBUTION.md).
   - **Strictly Forbidden:** `CC-BY-NC` (Non-Commercial), `CC-BY-ND` (No Derivatives—prevents decimation/rigging edits), Sketchfab Editorial/Standard non-commercial locks, or ripped assets from commercial titles (*The Isle*, *Jurassic World Evolution*, *Path of Titans*).
3. **Gritty Material & Texture Normalization:**
   - Strip glossy clearcoat, high specular intensities, and oversaturated "plastic toy" colors during Blender normalization (`scripts/optimize_dino.py`) and procedural atlas generation (`scripts/generate_paleo_glbs.js`).
   - Clamp PBR roughness into **`0.75–0.92`** (`0.84` default for osteoderms, dry hide, and fibrous plumage; localized `0.32` roughness mask permitted strictly on wet corneas/teeth/claws) with **`Metallic = 0.0`**.
   - Grade diffuse albedo into desaturated Maastrichtian earth tones: muddy umber (`#3E3227`), olive drab (`#363E29`), weathered slate (`#3E484B`), pale bone (`#8E8B74`), and dried-blood accents (`#9E2A2B`).
   - Embed **single PNG or WebP atlases (`1024×1024` max for adults; `512×512` max for juveniles/small species; `256×256` for LOD1)** directly inside each `.glb` so directional sun rays and swamp mist carve scale ridges without wasting polygon count or external HTTP requests.

---

### 5.2 Strict Mobile Memory, Polygon, Bone & Draw-Call Budgets

Every `.glb` built for `assets/models/` must pass either the deterministic Node skinned `.glb` builder (`scripts/generate_paleo_glbs.js`) or the Blender budget reducer (`scripts/optimize_dino.py`), followed by WASM `gltfpack` compression and the binary `.glb` inspector (`scripts/compress_dino.js --inspect-only`):

| Tier / Target Role | Max Triangle Budget | Deform Bone Cap | Single Mesh & Draw Calls | Max Texture Atlas Size | Compressed `.glb` Budget |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Adult Apex / Megaherbivore** (*T. rex*, *Triceratops*) | **4,500 – 6,500 tris** (`6,500` hard cap) | **≤ 45 bones** (target `35–45`) | **1 Mesh / 1 Material** (`1 draw call`) | **1024 × 1024** (PNG/WebP) | **≤ 1.8 MB** |
| **Juvenile / Small Theropod** (*Dakotaraptor*, Hatchling base) | **2,500 – 3,500 tris** (`3,500` hard cap) | **≤ 35 bones** (target `28–35`) | **1 Mesh / 1 Material** (`1 draw call`) | **512 × 512** (PNG/WebP) | **≤ 950 KB** |
| **Distant Fog Silhouette (`LOD1`)** (Switched `>= 85m` in `FogExp2`) | **< 1,500 tris** (`1,499` hard cap) | Same shared `<45` skeleton | **1 Mesh / 1 Material** (`1 draw call`) | **256 × 256** (PNG/WebP) | **≤ 300 KB** |

#### Mandatory Pipeline Rules
1. **Single Continuous Welded `SkinnedMesh` + Single Embedded Material Atlas (`1 Draw Call`):** Join eyes, teeth, keratin beaks, horns, osteoderms, feathers, and skin into one continuous welded `SkinnedMesh` sharing one UV atlas material (embedded PNG/WebP).
2. **Why `EXT_meshopt_compression` + WASM `gltfpack -cc -kn -km -noq` + Embedded PNG/WebP Replaces Draco & KTX2:**
   - **Never use Draco (`KHR_draco_mesh_compression`)** on animated rigged dinosaurs: Draco ignores animation tracks and morph targets and causes `150–400ms` WASM decoding stalls per creature on mobile CPUs.
   - **Retire Khronos `toktx` / KTX2 (`-tc` / BasisU):** `toktx` is absent in standard CI and Render build environments and would require shipping a `~380 KB` BasisU transcoder on every page load. Instead, embed lightweight **PNG or WebP** atlases directly inside the `.glb`.
   - **Standardize on WASM `gltfpack` with `-cc -kn -km -noq`:**
     - `-cc` applies **`EXT_meshopt_compression`** across vertex buffers, bone indices, morph deltas, and quantized `24 fps` animation channels, decoding in **`< 5 ms`** via the tiny **`~20 KB` `meshopt_decoder.js`**.
     - `-kn -km` preserves named deform bones (`Head`, `Jaw`, `Snout`, `Tail_01..03`) and the single unified material atlas.
     - `-noq` disables attribute quantization (`KHR_mesh_quantization`) so skinning weights, bone offsets, and morph target deltas stay exact in Three.js `r128`.
   - **Preserve `extras.targetNames`:** Always verify or re-attach `mesh.extras.targetNames` (`Morph_MuscleBulk`, `Morph_SnoutDeep`, `Morph_CrestHorns`, `Morph_Osteoderms`, `Morph_PrimeScars`) after `gltfpack` passes so Three.js `GLTFLoader` binds `morphTargetDictionary` cleanly for real-time ontogenetic morphing.

---

### 5.3 Continuous Growth Architecture (`0.0` Hatchling → `1.0` Adult)

Do **not** author or download four separate `.glb` files per species. Each species loads **one base `.glb`** (paired only with a lightweight `*_lod1.glb` fog silhouette at `>= 85m`), cloned per dinosaur instance with `THREE.SkeletonUtils.clone()`.

Continuous survival growth maps our engine range (`0.08`–`1.00` growth, extending to `1.20` Prime) to a normalized growth scalar **`g`** (`0.0` Hatchling → `0.25` Juvenile → `0.60` Sub-Adult → `1.0` Adult, plus optional `1.2` Prime bull bulk) configured declaratively in [`src/config/speciesConfig.js`](src/config/speciesConfig.js):

1. **Root Transform + Proportional Armature Bone-Scale Overrides:**
   - Juvenile dinosaurs carry neotenic ratios: **oversized `Head` and `Eye_L`/`Eye_R`**, shorter `Snout` and `Tail`, and proportionally longer `Shin_L`/`Shin_R` legs (`T. rex` cursorial stage).
   - Every frame or growth step (`>= 1%` change), lerp piece-wise bone-scale curves from `speciesConfig.js` onto the cloned `THREE.Bone` instances (compensating child bones when a parent bone scales non-uniformly so jaws don't warp).
2. **Morph Targets (Shape Keys) for Osteology & Bulk:**
   - Embed lightweight delta morph targets on the unified mesh (exposing `extras.targetNames`) and drive `mesh.morphTargetInfluences[idx]` across stage thresholds:
     - `0.25` (Juvenile): subtle limb feathering / calf horn buds (`Morph_CrestHorns` starts ramping).
     - `0.60` (Sub-Adult): skull deepens (`Morph_SnoutDeep`), torso widens (`Morph_MuscleBulk`), *Triceratops* brow horns sweep forward.
     - `1.00` (Adult) → `1.20` (Prime): full osteoderms/frill epoccipitals (`Morph_Osteoderms`) and Prime vascular/battle scarring (`Morph_PrimeScars`, strictly `0.0` until `primeUnlocked && growth > 1.0`).
3. **Inverse Weight `timeScale` Playback Scaling:**
   - Scale `THREE.AnimationAction.timeScale` inversely with growth scalar `g`: tiny hatchlings (`g = 0.0`) run quick, twitchy stride cycles (`1.38×–1.50×`), while massive full-grown adults (`g = 1.0–1.2`) plant heavy, deliberate steps (`0.68×–0.85×`) synced with footstep camera-shake thresholds (`maybeTriggerFootstepShake()`).

---

### 5.4 Standardized Animation Clips & Naming (`24 fps`, `0.001` Tolerance)

Both our deterministic Node builder (`scripts/generate_paleo_glbs.js`) and Blender source normalizer (`scripts/optimize_dino.py`) emit/remap tracks onto this exact **16-clip contract**, resampling keyframes at **`24 fps`** (tolerance `0.001`) so multiplayer state snapshots (`gait` and `action` from `server.js`) drive every species identically:

| Canonical Clip Name | Multiplayer Trigger (`gait` / `action`) | Loop Mode | Crossfade | Weight / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `Idle` | `gait: 'idle'` / resting crouch blend | `LoopRepeat` | `0.28s` | Slow breathing chest/tail sway |
| `Walk` | `gait: 'walk'` / `'crouch'` / `'limp'` | `LoopRepeat` | `0.22s` | Stalk uses lowered Spine/Head additive offset |
| `Trot` | `gait: 'trot'` | `LoopRepeat` | `0.18s` | Energy-efficient travel cadence |
| `Sprint` | `gait: 'sprint'` | `LoopRepeat` | `0.14s` | Maximum stride extension, triggers dust/ripples |
| `Swim` | `gait: 'swim'` | `LoopRepeat` | `0.25s` | Lateral tail undulation + paddling limbs |
| `Bite_Attack` | `action: 'bite'` | `LoopOnce` | `0.08s` | Snap/Slash/Horn-Thrust upper-body strike |
| `Secondary_Attack` | `action: 'special'` / `'pounce_latch'` | `LoopOnce` | `0.10s` | Crush bite, Raptor Pounce-Latch, or Trike Gore |
| `Eat` | `action: 'eat'` | `LoopRepeat` | `0.20s` | Tearing flesh / grazing ferns head-dip |
| `Drink` | `action: 'drink'` | `LoopRepeat` | `0.22s` | Low riverbank lap cycle |
| `Rest_Sleep` | `action: 'rest'` / `'sleep'` | `LoopRepeat` | `0.40s` | Tucked curl posture for clotting & health regen |
| `Call_Broadcast` | `action: 'call1'` | `LoopOnce` | `0.15s` | Full neck extension / `tx_bellow` stance |
| `Call_Friendly` | `action: 'call2'` | `LoopOnce` | `0.15s` | Soft herd/pack greeting bob |
| `Call_Threat` | `action: 'call3'` | `LoopOnce` | `0.12s` | Crest flare / frill display intimidation |
| `Call_Help` | `action: 'call4'` | `LoopOnce` | `0.15s` | Juvenile/distress alert cry |
| `Hurt` | Hit-react delta / flinch | `LoopOnce` | `0.06s` | Additive recoil when taking heavy trauma |
| `Death` | `!alive` | `LoopOnce` (clamp) | `0.20s` | Collapses into carcass rest orientation |

---

### 5.5 Deterministic Skinned GLB Generation, Compression & Loader Wiring

1. **First-Party Deterministic Node Skinned `.glb` Builder (`scripts/generate_paleo_glbs.js`):**
   - Procedurally sculpts continuous welded-mesh, 1-draw-call rigged `.glb` assets (`trex.glb`, `dakotaraptor.glb`, `triceratops.glb`, plus `*_lod1.glb`) with an embedded PNG/WebP atlas, `extras.targetNames` morph targets, and all `16` canonical `24 fps` clips, then runs WASM `gltfpack -cc -kn -km -noq` while preserving `extras.targetNames`:
   ```bash
   node scripts/generate_paleo_glbs.js
   ```
2. **Third-Party Blender Pass (`scripts/optimize_dino.py`):**
   - Used whenever decimation, bone pruning, and clip remapping are needed on downloaded CC0/CC-BY source rigs:
   ```bash
   blender --background --python scripts/optimize_dino.py -- \
     --input assets/raw/trex_raw.fbx \
     --output assets/build/trex_optimized.glb \
     --tier adult \
     --max-bones 45 \
     --generate-lod1
   ```
3. **WASM `gltfpack` Compression & Budget Gate (`scripts/compress_dino.js`):**
   - Compress intermediate `.glb` builds with WASM `gltfpack` (`-cc -kn -km -noq`, keeping embedded PNG/WebP atlas and `extras.targetNames` intact—never `-tc`/KTX2/`toktx`), or run `scripts/compress_dino.js`:
   ```bash
   gltfpack -i assets/build/trex_optimized.glb -o assets/models/trex.glb -cc -kn -km -noq
   npm run assets:inspect -- --input assets/models/trex.glb --tier adult
   ```
   *(Verifies triangle budget, single unified mesh/material draw call, `<= 45` / `<= 35` bones, canonical clips, byte cap, and `EXT_meshopt_compression`.)*
4. **Browser Runtime Wiring & Live GLB Hot-Swap (`public/index.html` + `src/config/speciesConfig.js`):**
   - Load `GLTFLoader`, `SkeletonUtils`, and the `~20 KB` `meshopt_decoder.js` runtime alongside Three.js `r128`, then bind `gltfLoader.setMeshoptDecoder(window.MeshoptDecoder)` once `MeshoptDecoder.ready` resolves (`< 5 ms` decode per rig).
   - Keep `createDinoRig()` active as an instant zero-network fallback on spawn, and perform **live GLB hot-swap on load completion** so active players, bots, and the lobby diorama upgrade seamlessly in-place as `.glb` assets finish streaming.
