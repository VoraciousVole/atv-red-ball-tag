# THY KINGDOM COME — Visual Direction & UI/UX Style Guide (`Evrima` Edition — v3.2)

**Target Aesthetic:** *The Isle (Evrima)* meets Late Cretaceous Hell Creek realism (`~66 Ma`)  
**Runtime Constraints:** Zero-dependency Three.js `r128` WebGL + Single-Page HTML/CSS/SVG, Mobile (`375×667+`) & Desktop (`60 FPS`)  
**Document Purpose:** Authoritative design system and 3D rendering specification pairing *Evrima*'s dark, sharp, diegetic UI with a sun-dappled, vegetation-dense, grounded prehistoric valley.

---

## Creative North Star: *Sun-Dappled Hell Creek Realism & Diegetic Minimalism*

Hell Creek was not a flat toy diorama framed by gray web cards—nor a uniform dark gray void. By day it was a **bright, sun-dappled, humid prehistoric river valley** of craggy sandstone ridges, sky-reflecting channels, waist-high broadleaf ambush thickets, grass-tufted sandbars, and dappled canopy shadows; by dusk, storm, and night it turns suffocating and tense. Every pixel must reinforce **naturalistic immersion and predator-prey tension**:

| Dimension | v2.1.0 Retired State | v3.2 Target State (*Evrima* Direction) |
| :--- | :--- | :--- |
| **UI Shape Language** | Bubbly `rounded-2xl` / `rounded-3xl` / `rounded-full` Tailwind pills | Sharp `0px–2px` corners, `45°` CSS chamfers, `1px` bone hairlines |
| **Surfaces** | Generic gray/stone cards (`bg-stone-900/80`) + soft shadows | Translucent canopy blacks (`#0B0E0C @ 75%`) + damp bark (`#1A1815`), flat lighting |
| **HUD Philosophy** | Text-heavy corners (`HEALTH 789 / 789`, `ONTOGENY`, `Crit 42`, key-hint footer) | Near-zero prose; SVG diamond dials, tapered blades, etched glyphs |
| **Lobby Layout** | Centered `max-w-3xl` SaaS configuration form covering the dino | Full-bleed sunlit-misty 3D Hell Creek diorama with a left-aligned `440px` dark vertical rail |
| **Mobile Controls** | Multi-colored opaque circles & pills (`lime-400`, `rose-900`, `sky-400`) | Low-opacity (`0.45`) bone-white SVG line art, `≥ 48px` ergonomic thumb arcs |
| **3D Visuals** | Bare tiled ground, stacked cone trees, flat overcast fog, dark muddy silhouettes | **Always-on `1024×1024`/`512×512` PBR + Sobel normals**, seamless **fBM 4-biome terrain splatting**, **3-layer instanced vegetation** (grass tufts + dense bushes + branching leaf-card canopies with dappled shadows), **sunlit misty sky dome**, **craggy cliff ridges**, and **high-contrast countershaded dinosaurs** |

---

## 0. Architectural Tool Audit & Custom WebGL Innovations

An engineering and visual audit established six production pillars that deliver lush *Evrima*-grade realism inside our zero-dependency Three.js `r128` architecture without sacrificing mobile performance:

| Audit Area | Retired Pattern | Audited Production Architecture (Active) | Measured Win / Rationale |
| :--- | :--- | :--- | :--- |
| **CSS & UI System** | Tailwind Play CDN (`~350 KB` runtime JS JIT) + utility classes | Pure `:root` CSS design tokens & semantic *Evrima* CSS classes (`~7 KB` inline `<style>`) | Enforces `border-radius <= 2px` structurally; eliminates runtime JIT overhead & speeds mobile first-paint |
| **Night Vision (`[N]`)** | Full-viewport CSS `backdrop-filter` on `#night-vignette` | Zero-pass Three.js `r128` `onBeforeCompile` GLSL Tapetum & Fresnel Rim-Contour shader (`uNightVision`, `uTime`, `uNightOrigin`, `uNightRange`) + thin dark peripheral `#night-vignette` edge | Avoids expensive per-frame mobile framebuffer copies; desaturates lit geometry inside `36m` (`54m` Nocturnal Ghost) with crisp grazing-angle Fresnel rim contours while keeping Sniff `[Q]` cues vivid |
| **GLB Pipeline & Compression** | Khronos `toktx`/KTX2 (`-tc` / BasisU) + Blender-only source assumption | WASM `gltfpack` (`-cc -kn -km -noq`) + embedded PNG/WebP atlas + paired `scripts/optimize_dino.py` (Blender) & `scripts/generate_paleo_glbs.js` (deterministic Node skinned `.glb` builder) | Decodes in `< 5 ms` via `~20 KB` `meshopt_decoder.js` and preserves bones, `extras.targetNames` morphs, and all 17 canonical `24 fps` clips |
| **Always-On High-Res PBR & Terrain Splatting** | Low-res `256×256` bump maps, periodic sine-wave soil loops, MatCap downgrade toggles | Always-on `1024×1024`/`512×512` procedural PBR albedo + Sobel RGB `normalMap` + `roughnessMap` (**zero quality toggle**), seamless tileable fBM value-noise ground + **4-biome GPU terrain splatting** (sand, damp humus, mossy turf, cliff rock) + dual-scale anti-tiling | Eliminates repeating ground swirls and plastic surfaces permanently while capping anisotropy at `4×` (`1×` roughness) and scoping `PMREMGenerator` reflections to water & dinosaurs |
| **3-Layer Instanced Vegetation & Dappled Shadows** | Stacked `ConeGeometry` pine trees + ~200 sparse ferns on a bare floor | **3-layer `InstancedMesh` ecology** (~8–10 draw calls total): `3,500–4,500` grass/sedge star tufts (upward normals + GPU wind + distance fade), `500–700` dense broadleaf understory bushes, and **branching forked trees with overlapping alpha-cutout leaf-card canopies** + alpha-tested shadow depth | Closes the single largest visual gap vs. *The Isle*; enables genuine bush ambush cover and casts realistic dappled leaf shadows across trails and riverbanks |
| **Sunlit Atmospheric Sky, Craggy Cliffs & Bioacoustics** | Dark flat `#3B443E` overcast fog, smooth perimeter bowl wall, basic oscillator calls | Procedural **sunlit atmospheric sky dome** (bright misty horizon -> pale sky blue), high-contrast warm sunlight (`1.75`) + cool foliage shadows, `ACESFilmicToneMapping` (`1.08`), Fresnel sky-reflecting river water, **craggy terraced cliff ridges**, and multi-layer Web Audio bioacoustic calls with brief Broadcast/Threat animation locks | Creates deep sunlit valley perspective by day while preserving tense twilight/rain/night dread and visceral creature audio |

### Summary of Audited Technical Upgrades

1. **Zero-Runtime-CSS *Evrima* Token Engine:** Pure `:root` CSS design tokens and semantic `.tkc-*` *Evrima* CSS classes (`~7 KB` inline `<style>`) with structural `border-radius <= 2px`.
2. **Zero-Pass GLSL Tapetum & Fresnel Rim-Contour Night Vision:** Custom Three.js `r128` `onBeforeCompile` shader driven by `uNightVision`, `uTime`, `uNightOrigin`, and `uNightRange` (`36m` / `54m`) + thin dark peripheral `#night-vignette` (zero CSS `backdrop-filter`).
3. **Deterministic WASM `gltfpack` + Procedural Skinned GLB Pipeline:** Single-draw-call continuous welded `SkinnedMesh` rigs (`trex.glb`, `dakotaraptor.glb`, `triceratops.glb`, plus `*_lod1.glb`) compressed via `gltfpack -cc -kn -km -noq` with `extras.targetNames` morphs and `17` canonical `24 fps` clips, hot-swapped live on load completion.
4. **Always-On High-Res PBR & Seamless 4-Biome Terrain Splatting (No Toggle):** `1024×1024`/`512×512` Sobel RGB `normalMap`s, `roughnessMap`s, `4×` trilinear anisotropy, scoped `PMREMGenerator` reflections on water & dinosaurs, tileable fBM value-noise ground (banning periodic sine-wave loops), `WATER_Y` wet-shoreline sheen, and slope-driven sandstone cliff rock.
5. **3-Layer Instanced Vegetation & Branching Leaf-Card Canopies:** Retire geometric `ConeGeometry` trees in favor of forked trunks + billowing alpha-cutout leaf-card clouds casting dappled shadows, dense waist-high broadleaf understory bushes for ambush cover, and thousands of GPU-swayed grass/sedge tufts with upward-blended normals.
6. **Sunlit Misty Valley Atmosphere & Craggy Cliff Ridges:** Bright misty daytime horizon (`#B8C8C4`) under a dynamic sky dome, crisp warm sunlight (`1.75`) vs. cool canopy shadow fill, Fresnel sky/tree reflections on the river, and craggy terraced cliff outcrops topped by ridge-line trees.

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
- **Atmospheric Diorama Framing:** Keep `updateMenuDiorama()` running behind the UI in a **bright, sun-dappled misty Hell Creek morning valley** (`FogExp2 #B8C8C4`, sunlit river & branching canopy behind), offsetting the camera slightly (`lookAt` shifted left relative to screen center) so the countershaded species silhouette stands prominently in the right **65% open viewport** against the dark left rail.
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

## 3. 3D Environment, Photogrammetry PBR & Maximum-Spec Post-Processing

*Goal:* Deliver a **bright, sun-dappled, vegetation-dense Hell Creek river valley** inspired by *The Isle (Evrima)*—with Three.js `0.180.0` HDR `GTAOPass` contact occlusion, volumetric crepuscular sunbeams, soft `UnrealBloomPass`, CC0 Poly Haven photogrammetry rocks/ferns/shrubs/bark/soils + HDRI sky reflections, `55,000` curved 3D parting grass blades, gnarled 3D redwood boughs, and high-sculpt `MeshPhysicalMaterial` dinosaurs—targeting desktop browsers and flagship phones at maximum visual fidelity (**no texture-quality downgrade toggle**).

### 3.1 Naturalistic Sun-Dappled Hell Creek Palette & HDR Grading

#### Renderer & Post-Processing Calibration (`initScene` + `postProcessing.js`)
- Configure Three.js `0.180.0` physically grounded color & shadow output:
  ```js
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  ```
- Route rendering through a half-float MSAA `EffectComposer` (`GTAOPass` grounded contact shadows -> volumetric sunbeam `GodRaysShaderPass` -> high-threshold `UnrealBloomPass` -> `EvrimaLensPass` vignette/grading -> `OutputPass`).
- Cap pixel ratio cleanly at `Math.min(window.devicePixelRatio || 1, 2)` on hardware GPUs and use `RGBELoader` + `PMREMGenerator` with Poly Haven `sky_valley_1k.hdr` for realistic sky/canopy environment reflections.
- Enforce maximum hardware anisotropy across all photogrammetry PBR maps and `2048×2048` physical dinosaur skins. **Never add a user-facing low-texture downgrade toggle**—always ship the highest fidelity.

#### Sun-Dappled Terrain, Water & Flora Hex Targets
Calibrate world colors so they read naturally under crisp `1.75` warm daylight and cast deep cool shadows beneath layered canopies:

| World Element | Retired Overcast v3.0 Hex | v3.2 Sun-Dappled Hex Target | Surface Roughness / Specular |
| :--- | :--- | :--- | :--- |
| **Deep Riverbed Mud** | `#1F1B16` | **`#26221B`** | `0.85` submerged silt |
| **Sunlit Bank Sand / Silt** | `#473E31` | **`#9E8D70`** (wet waterline `#4D4334`) | `0.90` dry sand -> `0.18` `WATER_Y` wet bank sheen |
| **Forest Trail & Humus** | `#22291E` | **`#4A3E2E`** / **`#343023`** | `0.94` matte leaf litter & damp loam |
| **Meadow & Prairie Turf** | `#363E29` | **`#4E5B37`** | `0.90` herbaceous meadow loam |
| **Craggy Cliff Rock** | `#594B3C` | **`#7A7467`** / **`#635D52`** | `0.88` fractured sedimentary cliff strata + mossy ledges |
| **Sky-Reflecting River** | `0x162421` | **`0x1E312E`** + Fresnel sky (`#B8C8C4`) & dark shoreline tint | `roughness: 0.12`, `metalness: 0.45`, 4-octave ripples, shallow bank fade |
| **Branching Tree Bark** | `0x2E241C` | **`#5A4B3B`** (grooved albedo + normal fissures) | `roughness: 0.94` fissured bark + mossy base |
| **Leaf-Card Canopy Clusters** | `#192718 -> #334224` cones | **`#2E4226 -> #4C6438`** (sunlit crowns vs. cool undersides) | `roughness: 0.84`, `alphaTest: 0.42`, dappled alpha shadows |
| **Understory Bushes & Grass** | Sparse `#293B22` ferns | **`#2A3F21 -> #576E3A`** (dense broadleaf shrubs + sedge tufts) | `roughness: 0.82`, upward-blended grass normals |

#### High-Contrast Countershaded `SKINS` Targets
Avoid dark monochrome silhouettes that hide `1024×1024` Voronoi scale plates in shadow. Every skin (except `melanistic_night`) must pair **luminous pale sandy/bone countershading** on the belly, throat, and lower flanks against **crisp dorsal mottling, warm brow/crest accents, and baked crevice AO** inside jaw lines, armpits, and scale grooves:
- `floodplain_camo`: `base: '#6C7354'`, `belly: '#CEC3A6'`, `stripe: '#293020'`, `crest: '#A67A3C'`, `primeGlow: '#C49246'`
- `cypress_tiger`: `base: '#9B6B46'`, `belly: '#D8C7AB'`, `stripe: '#2B1F16'`, `crest: '#B85A32'`, `primeGlow: '#D1703B'`
- `badlands_ochre`: `base: '#B8986E'`, `belly: '#DFD2B8'`, `stripe: '#4E3924'`, `crest: '#A84B36'`, `primeGlow: '#C98944'`
- `creekbed_slate`: `base: '#6E7778'`, `belly: '#C7C9BE'`, `stripe: '#262C2E'`, `crest: '#944348'`, `primeGlow: '#B04D54'`
- `melanistic_night`: `base: '#2B3033'`, `belly: '#4A5054'`, `stripe: '#101315'`, `crest: '#4B634B'`, `primeGlow: '#658567'`
- **Eye Sclera & Cornea Fix:** Sunken orbital brow shadows (`#151310`) framing radially striated **#C89238 -> #9E742A amber iris + vertical slit/round pupil** (`roughness: 0.06` glossy wet cornea catching `hellCreekEnvMap`).

---

### 3.2 Always-On High-Res PBR, Seamless Terrain Splatting & 3-Layer Vegetation

1. **Always-On High-Resolution Procedural PBR Maps (`1024×1024` & `512×512`, Sobel RGB Normals):**
   - Generate crisp diffuse albedo (`sRGBEncoding`), tangent-space **Sobel RGB `normalMap`** (`heightCanvasToNormalTexture`, `LinearEncoding`), and `roughnessMap` (`LinearEncoding`) across all world and creature surfaces:
     - **Dinosaurs (`1024×1024` GLB Atlas + Per-Species `normalMap`/`roughnessMap`):** Cached interlocking Voronoi scale plates & osteoderm bosses (`scaled`) or layered barbule vanes (`feathered`), longitudinal keratin grooves on horns/claws (`roughness: 0.26`), glossy cornea dome (`roughness: 0.06`), and close-up GLSL micro-grain (`< 24m`).
     - **World PBR Sets (`getWorldPbrSet`):** `1024×1024` tileable fBM soil/sand/humus/rock sets + `512×512` fissured bark, sedimentary rock strata, grass-blade clumps, and broadleaf sprig cards.
   - **Strict Anti-Tiling Rule:** **Never** use low-frequency periodic sine-wave products (`sin(x)*cos(y)`) for terrain height or soil cracks—they produce obvious repeating swirl/loop artifacts. Always generate terrain textures from **true tileable multi-octave value noise (fBM)** paired with **dual-scale rotated UV stochastic blending** in GLSL.
2. **4-Biome GPU Terrain Splatting & Craggy Cliff Ridges (`buildWorld` + `applyEvrimaWorldShader`):**
   - Blend **4 distinct ground surfaces** smoothly in the terrain shader by world-space fBM noise, elevation relative to `WATER_Y`, and surface slope:
     1. **Sunlit Riverbank Sand & Pebbles** (darkening & dropping roughness `0.90 -> 0.18` near `WATER_Y`)
     2. **Damp Forest Humus, Mud & Fallen Leaf Litter**
     3. **Olive Meadow Turf**
     4. **Exposed Fractured Cliff Rock** (automatic slope blend on steep bluffs & river embankments)
   - Replace smooth perimeter bowl walls with **terraced, craggy sandstone/limestone cliff outcrops** around the valley rim and river bends, topped with **ridge-line trees** to frame a believable horizon.
3. **3-Layer Instanced Vegetation System (Retire Stacked `ConeGeometry` Trees):**
   Keep total vegetation under ~8–10 `InstancedMesh` draw calls while dramatically increasing density and silhouette realism:
   - **Layer 1 — Grass & Sedge Field (`1 InstancedMesh`, `3,500–4,500` instances):**
     - Crossed 3-blade star tufts with a crisp `512×512` alpha-cutout grass-blade texture (`alphaTest: 0.45`, `DoubleSide`).
     - **Upward-Blended Normals (`(0, 1, 0)`):** Point grass normals upward so crossed blades shade seamlessly with the ground instead of showing dark intersecting X-planes.
     - **GPU Wind + Distance Shrink:** Sway blades in the vertex shader (`uTime`, `uWindStrength`) and shrink distant tufts (`> 65m–95m`) to `0` so distant grass incurs zero fragment overdraw.
   - **Layer 2 — Dense Understory Broadleaf Bushes & Shrubs (`1–2 InstancedMesh`es, `500–700` instances):**
     - Multi-plane crossed broadleaf sprig clusters (`1.5m–3.2m` wide, waist-to-chest height) packed thickly along riverbanks, forest floors, tree bases, and cliff ledges so predators and prey can crouch and genuinely vanish inside foliage.
   - **Layer 3 — Branching Leaf-Card Trees (`2–3 InstancedMesh`es: forked trunks/boughs + billowing leaf-card canopy clouds):**
     - **Retire `ConeGeometry` pine stacks.** Sculpt organic **forked/angled trunks and spreading limbs** topped by irregular overlapping **alpha-cutout broadleaf & cypress sprig cards** arranged around the boughs.
     - Attach an **`alphaTest` custom depth material** on canopy clusters so directional sunlight filters through leaf gaps and casts **true dappled leaf shadows** across trails, grass, and dinosaurs.
4. **Custom `onBeforeCompile` Water Shader:**
   - 4-octave scrolling ripple normals (`applyWaterShader`), **Fresnel grazing-angle sky reflection** (`#B8C8C4` daytime sky -> warm dusk -> moonlit slate), dark shoreline canopy reflection tint, and **soft shallow-water bank translucency** where water depth approaches `0`.

---

### 3.3 Sunlit Atmospheric Sky Dome, Dynamic Lighting & Night Vision Mode

#### Atmospheric Sky Dome + Aerial Perspective Fog (`THREE.FogExp2`)
By day, use a **procedural atmospheric sky dome** (luminous misty horizon haze blending smoothly into pale sunlit sky blue) paired with lighter aerial-perspective `FogExp2` so layered cliff ridges, branching tree silhouettes, and countershaded dinosaurs read with crisp depth. Dusk, mist, storm, and night tighten fog density to preserve ambush dread and hide mobile draw-distance culling (`260m` mobile / `380m` desktop).

| Weather / Time State | Sky Zenith -> Horizon (`FogExp2`) | `FogExp2.density` | Directional Sun Hex / Intensity | Hemisphere Fill (`sky / ground / int`) |
| :--- | :--- | :--- | :--- | :--- |
| **Day — Sun-Dappled Valley** | `#7FA7C6` -> **`#B8C8C4`** | **`0.0042`** | **`#FFF1D6` / `1.75`** | **`#8BAEC4` / `#232B1D` / `0.58`** |
| **Day — River Valley Mist** | `#90A5A4` -> **`#9EB0AC`** | **`0.0095`** | `#E6ECDF` / `1.05` | `#7E9390` / `#20281E` / `0.54` |
| **Storm — Heavy Rain** | `#394649` -> **`#445254`** | **`0.0112`** | `#9BB0B4` / `0.62` | `#536568` / `#141B17` / `0.42` |
| **Dusk / Dawn Ambush** | `#4E4758` -> **`#A66B48`** | `0.0068` | `#FF9A54` / `1.35` | `#7A6362` / `#181A15` / `0.38` |
| **True Night (Sense OFF)** | `#090F14` -> **`#0B1214`** | **`0.0145`** | `#5A728A` / `0.24` | `#1C2930` / `#080B09` / `0.24` |
| **Night Vision (Sense ON)** | `#050807` -> **`#050807`** | **`0.0235`** | `#5D6E6B` / `0.10` | `#232B28` / `#080B09` / `0.40` |

> **Daytime Contrast Mandate:** Brightening daytime does **not** mean flat lighting. Drive primary warm sunlight to **`1.75`** (`#FFF1D6`) against a cool sky/dark-earth hemisphere (`#8BAEC4` sky / `#232B1D` ground, `0.58`) with `2048×2048` (`1024×1024` mobile) soft dappled shadows so sunlit sandbars, leaf crowns, and dorsal scales pop vividly while dense bush thickets and tree undersides stay cool, shadowy ambush cover.

#### Night Vision (`Night Sense [N]`) Visual Specification
Avoid turning the night sky uniformly bright mint-green, and **do NOT use full-viewport CSS `backdrop-filter`** (which forces a costly mobile per-frame framebuffer copy and washes out Sniff `[Q]` cues). Instead, implement *Evrima*'s tense **zero-pass short-range tapetum vision**:
1. **Tight Distance Pool & Shader Uniforms:** Attach a camera/head-positioned low-radius `THREE.PointLight(0x889992, intensity: nightBoost ? 1.5 : 1.15, distance: isNocturnalTrait ? 54 : 36, decay: 1.8)` while keeping outer `FogExp2` dense (`#050807`, `density: 0.0235`) so everything beyond `36m` (`54m` with **Nocturnal Ghost**) swallows into pure black silhouette. Update shared GLSL uniforms **`uNightVision`** (`0.0 -> 1.0`), **`uTime`**, **`uNightOrigin`** (player/camera world position), and **`uNightRange`** (`36.0` base, `54.0` with **Nocturnal Ghost**) every frame.
2. **In-Shader Tapetum Desaturation, Fresnel Rim Contours & Thin `#night-vignette` Edge:**
   - **Zero-Pass `onBeforeCompile` Fragment Shader:** Inside lit world, foliage, terrain, and creature materials, compute distance falloff from `uNightOrigin` against `uNightRange` (`36m` / `54m`). Inside range when `uNightVision > 0`, desaturate lit albedo toward cold tapetum monochrome and blend crisp **grazing-angle Fresnel rim contours** (`pow(1.0 - max(dot(N, V), 0.0), 3.0)`) so moving predators, horns, and ridge lines catch eerie silver-sage edge highlights with zero extra render passes.
   - **Thin Peripheral `#night-vignette` Edge:** Keep `#night-vignette` strictly as a lightweight `pointer-events: none` peripheral radial blackout (`radial-gradient(circle, transparent 42%, rgba(5, 8, 7, 0.86) 94%)`) with **zero CSS `backdrop-filter`**, preserving `60 FPS` fill-rate on mobile.
3. **Vivid Bioluminescent & Scent Highlights:**
   - **Tapetum Eye Glint:** Dinosaur eye materials boost faint `emissive: 0x3b4d3b` / `0x6b4b18` (`emissiveIntensity: 0.45`) only while `nightSenseOn` is true so hidden predators occasionally catch a chilling pinprick reflection.
   - **Sniff `[Q]` Accents:** Because desaturation occurs selectively inside lit geometry shaders rather than a full-screen CSS filter, floating scent plumes—coagulated crimson (`#9E2A2B` arterial blood trails), amber (`#C87D28` carcasses), lichen moss (`#4E684A` edible flora), and slate blue (`#466366` riverbanks)—stay vivid and pierce cleanly through the monochrome night fog.

---

## 4. Implementation Checklist (Step-by-Step Refactoring Plan)

Execute this refactoring in sequential phases against `/home/antigravity/VoraciousVole/atv-red-ball-tag/public/index.html` and `scripts/generate_paleo_glbs.js`. Verify `test/smoke.test.js` contracts at every milestone.

### Phase 0 — Contract & Branch Safety Pre-Flight
- [x] Sync `main` (`git pull --rebase origin main`) and confirm `graphics-lab` / `origin/graphics-lab` are untouched.
- [x] Audit `test/smoke.test.js` static checks before deleting/renaming any DOM element.

### Phase 1 — Design Tokens, Zero-CDN CSS & Font Overhaul (`public/index.html`)
- [x] Retire `<script src="https://cdn.tailwindcss.com"></script>` (`~350 KB` runtime JIT) completely.
- [x] Load `Cinzel:wght@600;700`, `Oswald:wght@500;600`, and `Roboto+Condensed:wght@400;500;700` (retire `Chakra+Petch`).
- [x] Install the full `:root` CSS custom properties block from **Section 2.1** and semantic `.tkc-*` *Evrima* CSS classes (`border-radius <= 2px`, zero `box-shadow`, zero neon pills).

### Phase 2 — Left-Aligned Lobby Rail & Sharp Modals (`public/index.html`)
- [x] Convert `#setup-overlay` into a full-height left-aligned vertical rail (`width: min(440px, 100vw)`, `rgba(11, 14, 12, 0.75)`, `blur(6px)`, `1px` bone border) over the live 3D Hell Creek diorama.
- [x] Restyle `#trait-modal`, `#guide-modal`, `#death-overlay`, and `#dev-panel` to `--bg-canopy` / `--bg-earth-bark` with `1px` bone hairlines and `0–2px` sharp edges.

### Phase 3 — Diegetic SVG HUD & `0.45` Mobile Ergonomics (`public/index.html`)
- [x] Replace `#hud-layer` text cards with the bottom-left diegetic SVG vital cluster, top-center `1px` feathered `#sense-compass` hairline, top-right ghost SVG utility strip, and `>= 48px` `0.45`-opacity mobile thumb-arc controls.

### Phase 4 — v3.2 Sunlit Valley, 3-Layer Vegetation, Seamless Ground Splatting, Cliffs & Dino Polish
- [ ] **Pillar 1 (3-Layer Instanced Vegetation & Branching Canopies):**
  - Build `3,500–4,500` instanced crossed grass/sedge star tufts (`512×512` alpha-cutout blades, upward-blended normals, GPU wind sway, automatic distance fade-out).
  - Build `500–700` instanced dense waist-high broadleaf understory bushes packed along riverbanks, forest floors, and cliff bases for ambush cover.
  - Retire `ConeGeometry` tree stacks and replace with **forked/angled branching trunks** + **billowing overlapping alpha-cutout leaf-card canopy clouds** (`alphaTest` custom depth material for real dappled ground shadows).
- [ ] **Pillar 2 (Seamless Multi-Biome Ground Splatting):**
  - Replace the periodic sine-wave soil generator with **true tileable fBM value noise** (zero curly loop artifacts).
  - Splice 4 distinct ground surfaces (riverbank sand/pebbles, damp forest humus/leaf-litter, olive meadow turf, and steep slope cliff rock) with dual-scale anti-tiling in `applyEvrimaWorldShader`.
- [ ] **Pillar 3 (Sunlit Sky Dome, Crisp Daytime Lighting & Reflective Water):**
  - Add a procedural **sunlit atmospheric sky dome** synced to `worldTime` / weather, raise `toneMappingExposure` to `1.08`, and apply the **Section 3.3** sunlit daytime lighting table (`#B8C8C4` horizon mist, `FogExp2 0.0042`, `sunLight 1.75`, `hemiLight 0.58`).
  - Upgrade `applyWaterShader` with Fresnel sky reflection, dark shoreline canopy reflection tint, and shallow-water bank translucency.
- [ ] **Pillar 4 (Craggy Cliff Outcrops & Layered Horizon):**
  - Sculpt rough, terraced sandstone/limestone cliff faces and ledges along the valley perimeter and river bends, and place ridge-top trees above the bluffs.
- [ ] **Pillar 5 (Countershaded Dinosaur Skins, Crevice AO & Jaw Seam Polish):**
  - Upgrade `SKINS` and `getGlbAtlasTexture` with high-contrast pale belly/throat countershading, crisp dorsal mottling, and deeper baked crease AO so `1024×1024` Voronoi scale plates pop cleanly.
  - Fix the juvenile *T. rex* lower-jaw seam and subtly sharpen dorsal ridge / thigh contours in `scripts/generate_paleo_glbs.js` (strictly within the mobile triangle budget) and regenerate `.glb` assets.

### Phase 5 — Automated Verification & Multi-Viewport QA
- [ ] Verify zero banned Tailwind/CSS patterns and zero texture-quality downgrade toggles remain.
- [ ] Run `npm test` and confirm **all** checks pass cleanly.
- [ ] Run live browser & screenshot QA at desktop and `375×667` mobile: verify zero console/page errors, lush 3-layer vegetation, dappled leaf shadows, zero terrain tiling loops, sunlit misty valley horizon, reflective water, countershaded dinosaurs with fixed jaw seam, and clean *Evrima* HUD.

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
   - Grade diffuse albedo into naturalistic Maastrichtian earth tones with **high-contrast countershading**: pale sandy-bone bellies and throats (`#CEC3A6`–`#DFD2B8`) contrasting against olive drab (`#6C7354`), weathered slate (`#6E7778`), warm umber/ochre (`#9B6B46` / `#B8986E`), deep dorsal mottling, baked crevice AO, and dried-blood accents (`#9E2A2B`). Keep jaw-to-snout hinge seams flush and dorsal osteoderm ridges cleanly articulated within the triangle budget.
   - Embed **single PNG or WebP atlases (`1024×1024` max for adults; `512×512` max for juveniles/small species; `256×256` for LOD1)** directly inside each `.glb` so directional sun rays and swamp mist carve scale ridges without wasting polygon count or external HTTP requests.

---

### 5.2 Strict Desktop & Flagship Mobile Polygon, Bone & Draw-Call Budgets

Every `.glb` built for `assets/models/` must pass either the deterministic Node skinned `.glb` builder (`scripts/generate_paleo_glbs.js`) or the Blender budget reducer (`scripts/optimize_dino.py`), followed by WASM `gltfpack` compression and the binary `.glb` inspector (`scripts/compress_dino.js --inspect-only`):

| Tier / Target Role | Max Triangle Budget | Deform Bone Cap | Single Mesh & Draw Calls | Max Texture Atlas Size | Compressed `.glb` Budget |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Adult Apex / Megaherbivore** (*T. rex*, *Triceratops*) | **16,000 – 36,000 tris** (`36,000` hard cap) | **≤ 45 bones** (target `26–45`) | **1 Mesh / 1 Material** (`1 draw call`) | **2048 × 2048** (Physical PBR) | **≤ 6.0 MB** |
| **Juvenile / Small Theropod** (*Dakotaraptor*, Hatchling base) | **11,000 – 26,000 tris** (`26,000` hard cap) | **≤ 40 bones** (target `26–40`) | **1 Mesh / 1 Material** (`1 draw call`) | **2048 × 2048** (Physical PBR) | **≤ 4.5 MB** |
| **Distant Fog Silhouette (`LOD1`)** (Switched `>= 110m` in `FogExp2`) | **1,500 – 4,500 tris** (`4,500` hard cap) | Same shared `<45` skeleton | **1 Mesh / 1 Material** (`1 draw call`) | **512 × 512** (PNG/WebP) | **≤ 900 KB** |

#### Mandatory Pipeline Rules
1. **Single Continuous Welded `SkinnedMesh` + Single Unified Material (`1 Draw Call`):** Join eyes, teeth, keratin beaks, horns, osteoderms, feathers, and skin into one continuous welded `SkinnedMesh` sharing one UV atlas material, upgraded on client load with `THREE.MeshPhysicalMaterial` (`2048×2048` anatomical albedo/normal/roughness/AO + clearcoat/sheen).
2. **Why `EXT_meshopt_compression` + WASM `gltfpack -cc -kn -km -noq` Replaces Draco & KTX2:**
   - **Never use Draco (`KHR_draco_mesh_compression`)** on animated rigged dinosaurs: Draco ignores animation tracks and morph targets and causes `150–400ms` WASM decoding stalls per creature on mobile CPUs.
   - **Retire Khronos `toktx` / KTX2 (`-tc` / BasisU):** `toktx` is absent in standard CI and Render build environments. Instead, embed lightweight PNG/WebP atlases inside `.glb` or serve high-res JPEG/PNG PBR textures with long-lived `Cache-Control` headers.
   - **Standardize on WASM `gltfpack` with `-cc -kn -km -noq`:**
     - `-cc` applies **`EXT_meshopt_compression`** across vertex buffers, bone indices, morph deltas, and quantized `24 fps` animation channels, decoding in **`< 5 ms`** via Three.js `0.180` `meshopt_decoder.module.js`.
     - `-kn -km` preserves named deform bones (`Head`, `Jaw`, `Snout`, `Tail_01..04`) and the single unified material atlas.
     - `-noq` disables attribute quantization (`KHR_mesh_quantization`) so skinning weights, bone offsets, and morph target deltas stay exact.
   - **Preserve `extras.targetNames`:** Always verify or re-attach `mesh.extras.targetNames` (`Morph_MuscleBulk`, `Morph_SnoutDeep`, `Morph_CrestHorns`, `Morph_Osteoderms`, `Morph_PrimeScars`) after `gltfpack` passes so Three.js `GLTFLoader` binds `morphTargetDictionary` cleanly for real-time ontogenetic morphing.

---

### 5.3 Continuous Growth Architecture (`0.0` Hatchling → `1.0` Adult)

Do **not** author or download four separate `.glb` files per species. Each species loads **one base `.glb`** (paired only with a lightweight `*_lod1.glb` fog silhouette at `>= 110m–115m`), cloned per dinosaur instance with `THREE.SkeletonUtils.clone()`.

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

Both our deterministic Node builder (`scripts/generate_paleo_glbs.js`) and Blender source normalizer (`scripts/optimize_dino.py`) emit/remap tracks onto this exact **17-clip contract**, resampling keyframes at **`24 fps`** (tolerance `0.001`) so multiplayer state snapshots (`gait` and `action` from `server.js`) drive every species identically:

| Canonical Clip Name | Multiplayer Trigger (`gait` / `action`) | Loop Mode | Crossfade | Weight / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `Idle` | `gait: 'idle'` / resting crouch blend | `LoopRepeat` | `0.28s` | Slow breathing chest/tail sway |
| `Walk` | `gait: 'walk'` / `'crouch'` / `'limp'` | `LoopRepeat` | `0.22s` | Stalk uses lowered Spine/Head additive offset |
| `Trot` | `gait: 'trot'` | `LoopRepeat` | `0.18s` | Energy-efficient travel cadence |
| `Sprint` | `gait: 'sprint'` | `LoopRepeat` | `0.14s` | Maximum stride extension, triggers dust/ripples |
| `Swim` | `gait: 'swim'` | `LoopRepeat` | `0.25s` | Lateral tail undulation + paddling limbs |
| `Jump` | `gait: 'jump'` / `action: 'jump'` | `LoopOnce` (clamp) | `0.08s` | Pre-jump crouch coil, hindleg launch extension, tucked airborne suspension & landing settle |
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
   - Procedurally sculpts continuous welded-mesh, 1-draw-call rigged `.glb` assets (`trex.glb`, `dakotaraptor.glb`, `triceratops.glb`, plus `*_lod1.glb`) with an embedded PNG/WebP atlas, `extras.targetNames` morph targets, and all `17` canonical `24 fps` clips, then runs WASM `gltfpack -cc -kn -km -noq` while preserving `extras.targetNames`:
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
