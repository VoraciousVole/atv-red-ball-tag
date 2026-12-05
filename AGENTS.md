# Antigravity Autopilot Rules — Thy Kingdom Come

This repository (`main` branch) powers **Thy Kingdom Come**, the live 3D Hell Creek Dinosaur Survival multiplayer web game at **https://atv-red-ball-tag.onrender.com** (auto-deployed by Render whenever changes are pushed to `main`).

Multiple family members edit this game with Antigravity. Follow these rules on **every** task so edits stay safe, tested, and automatically published.

## Branch Safety Rule (`origin/graphics-lab`)

- **`origin/graphics-lab` holds the tanks game and must never be modified, checked out over, or overwritten.**
- Keep all **Thy Kingdom Come** work strictly on `main` (or feature branches targeting `main`). Never push to, force-push, merge over, reset, delete, or overwrite `origin/graphics-lab`.

## Required Workflow (Every Change)

1. **Sync before editing**:
   Run `git pull --rebase origin main` before making changes so you are working on the latest live version.
2. **Keep it simple & zero-dependency**:
   - Do **not** add `npm` packages unless explicitly requested. The server uses Node.js 20+ built-ins only.
   - All 3D game logic, Hell Creek biomes, dinosaur allometric growth, HUD, audio, and WebRTC/HTTP multiplayer client code live in `public/index.html`.
   - Room management, WebRTC signaling, HTTP fallback sync, and `/healthz` live in `server.js`.
3. **Always test before pushing**:
   Run `npm test` after making changes. It verifies:
   - JavaScript syntax of `server.js` and every inline `<script>` block in `public/index.html`
   - Static DOM element IDs referenced by `public/index.html`
   - `/healthz` health check and `/` HTML delivery
   - Full multiplayer room, WebRTC signaling, late-join, survival sync, and host migration lifecycle
   **Never commit or push if `npm test` fails.** Fix the issue first.
4. **Sync again & publish to live**:
   - Run `git pull --rebase origin main` again right before pushing so you never overwrite someone else's recent changes.
   - Commit with a clear, short message describing what changed.
   - Push to `main` (`git push origin main`). Render will automatically rebuild and deploy to **https://atv-red-ball-tag.onrender.com** in ~1–2 minutes.
5. **If the user asks to undo a change**:
   - Use `git revert HEAD --no-edit` (prefer revert over force-pushing `main`), run `npm test`, and push to `main`.

## Repo Map

- `public/index.html` — Entire Three.js 3D Hell Creek dinosaur survival client (*Tyrannosaurus rex*, *Dakotaraptor steini*, *Triceratops horridus*; 8%–120% Prime growth & 5 paleo skins; Traits & Life Goals; toggleable stage cinematics; Sniff scent & directional sound compass; Bleed, Fracture & Rest/Sleep healing; 3 Solo Save slots; Dev Mode sandbox; Web Audio; WebRTC P2P + HTTP multiplayer).
- `server.js` — Zero-dependency Node HTTP server serving `public/index.html`, `/healthz`, primary `/api/tkc/v1/room/*`, and legacy `/api/atv-tag/v1/room/*` room/WebRTC endpoints.
- `test/smoke.test.js` — Automated syntax checks, static DOM checks, and multiplayer API smoke tests (`npm test`).
- `render.yaml` — Render Blueprint (`autoDeploy: true` on `main`).
- `.github/workflows/ci.yml` — GitHub Actions CI running `npm test` on pushes and PRs.

## Communication Style

- Keep explanations plain, friendly, and jargon-free unless the user asks for technical details.
- After pushing, confirm that `npm test` passed and remind the user to refresh **https://atv-red-ball-tag.onrender.com** in ~1–2 minutes to try the updated game.
