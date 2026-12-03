# Antigravity Autopilot Rules — ATV Red Ball Tag 3D

This repository powers the live multiplayer game at **https://atv-red-ball-tag.onrender.com** (auto-deployed by Render whenever changes are pushed to `main`).

Multiple family members edit this game with Antigravity. Follow these rules on **every** task so edits stay safe, tested, and automatically published.

## Required Workflow (Every Change)

1. **Sync before editing**:
   Run `git pull --rebase origin main` before making changes so you are working on the latest live version.
2. **Keep it simple & zero-dependency**:
   - Do **not** add `npm` packages unless explicitly requested. The server uses Node.js 20+ built-ins only.
   - All 3D game logic, maps, physics, HUD, audio, and WebRTC/HTTP multiplayer client code live in `public/index.html`.
   - Room management, WebRTC signaling, HTTP fallback sync, and `/healthz` live in `server.js`.
3. **Always test before pushing**:
   Run `npm test` after making changes. It verifies:
   - JavaScript syntax of `server.js` and every inline `<script>` block in `public/index.html`
   - `/healthz` health check and `/` HTML delivery
   - Full multiplayer room, WebRTC signaling, match sync, and host migration lifecycle
   **Never commit or push if `npm test` fails.** Fix the issue first.
4. **Sync again & publish to live**:
   - Run `git pull --rebase origin main` again right before pushing so you never overwrite someone else's recent changes.
   - Commit with a clear, short message describing what changed.
   - Push to `main` (`git push origin main`). Render will automatically rebuild and deploy to **https://atv-red-ball-tag.onrender.com** in ~1–2 minutes.
5. **If the user asks to undo a change**:
   - Use `git revert HEAD --no-edit` (prefer revert over force-pushing `main`), run `npm test`, and push to `main`.

## Repo Map

- `public/index.html` — Slim HTML shell (HUD, Lobby, Game Over overlay) loading `styles.css` and `public/js/*.js`.
- `public/styles.css` — UI styling and animations.
- `public/js/core.js` — Config, `LOW`/`MED`/`HIGH` graphics presets, audio engine, shared state, terrain height math, and graphics-lab builders (PBR bump map, water shader, instanced foliage, weather, tire tracks).
- `public/js/map-pine-valley.js` — Pine Valley arena (textures, sky, forest, 4-way ramps).
- `public/js/map-timber-creek.js` — Timber Creek arena (creek, bridges, log cabin, woodland).
- `public/js/map-desert-dunes.js` — Desert Dunes arena (mega-dunes, oasis, mesas, palms, cacti).
- `public/js/map-frozen-basin.js` — Frozen Basin arena (snow, ice lake, igloos, Santa's Workshop).
- `public/js/map-iron-rail.js` — Iron Rail Canyon showcase arena (sunset canyon, railroad loop, deterministic moving freight train, steel stunt ramps, optional GLB loader hook).
- `public/js/gameplay.js` — World loader, red ball, particle pool, `ATV` physics/AI, ball tag collisions, minimap, and HUD.
- `public/js/multiplayer-and-main.js` — WebRTC + HTTP room sync, match lifecycle, Three.js scene init, animation loop, and lobby UI wiring.
- `server.js` — Zero-dependency Node HTTP server serving `public/*`, `/healthz`, and `/api/atv-tag/v1/room/*`.
- `test/smoke.test.js` — Automated syntax checks (server + all client modules) and multiplayer API smoke tests (`npm test`).
- `render.yaml` — Render Blueprint (`autoDeploy: true` on `main`).
- `.github/workflows/ci.yml` — GitHub Actions CI running `npm test` on pushes and PRs.

## Communication Style

- Keep explanations plain, friendly, and jargon-free unless the user asks for technical details.
- After pushing, confirm that `npm test` passed and remind the user to refresh **https://atv-red-ball-tag.onrender.com** in ~1–2 minutes to try the updated game.
