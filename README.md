# ATV Red Ball Tag 3D

Standalone 3D multiplayer ATV Red Ball Tag web game (adapted from `https://stafstromhome.com/atv/`) with a zero-dependency Node.js multiplayer room & WebRTC signaling backend, Render Blueprint (`render.yaml`), and automated smoke tests.

## Features

- **Solo vs AI Bots & Online Multiplayer Rooms**: 4-character room codes, WebRTC DataChannel P2P sync with automatic HTTP fallback, host migration, and up to 8 players per room.
- **4 3D Arena Maps**: Pine Valley, Timber Creek, Desert Dunes, and Frozen Basin.
- **Zero Runtime Dependencies**: Runs directly on Node.js 20+ using built-in `node:http` and `node:test`.
- **Render Blueprint Ready**: Includes [`render.yaml`](render.yaml) with `/healthz` health checks.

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
- `GET /healthz` health check response
- `GET /` serves the ATV Red Ball Tag 3D client configured for `/api/atv-tag/v1` with all 4 maps
- Full multiplayer room lifecycle (`create`, `join`, WebRTC `rtcOut`/`rtcIn` signaling, `start`, `sync` state & ball claims, match end, and host migration on `leave`)

## Deploy to Render

### Option 1: One-Click Blueprint Deploy

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/VoraciousVole/atv-red-ball-tag)

### Option 2: Render Dashboard (Blueprint)

1. Push this repository to GitHub (`VoraciousVole/atv-red-ball-tag`).
2. In the [Render Dashboard](https://dashboard.render.com/), click **New +** → **Blueprint**.
3. Connect your GitHub account and select **`atv-red-ball-tag`**.
4. Render will automatically detect `render.yaml` and configure the `atv-red-ball-tag` Node web service (`npm install`, `npm start`, `/healthz`).
5. Click **Apply** to deploy. Once live, verify `<your-render-url>/healthz` returns `{"ok":true,"status":"ok",...}` and open `<your-render-url>/` to play.
