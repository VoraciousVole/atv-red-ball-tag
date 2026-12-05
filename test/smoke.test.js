'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createServer } = require('../server');

describe('ATV Red Ball Tag smoke tests', () => {
  let server;
  let baseUrl;

  before(async () => {
    server = createServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  async function postJson(path, body) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  it('has valid JavaScript syntax in server.js, inline HTML scripts, and all public/js/*.js files', () => {
    const rootDir = path.join(__dirname, '..');

    // 1. Validate server.js syntax
    const serverSrc = fs.readFileSync(path.join(rootDir, 'server.js'), 'utf8');
    assert.doesNotThrow(() => {
      new vm.Script(serverSrc, { filename: 'server.js' });
    }, 'server.js contains a JavaScript syntax error');

    // 2. Validate every inline <script> block in public/index.html
    const html = fs.readFileSync(path.join(rootDir, 'public', 'index.html'), 'utf8');
    const inlineRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    let match;
    let inlineCount = 0;

    while ((match = inlineRegex.exec(html)) !== null) {
      const code = match[1];
      if (!code.trim()) continue;
      inlineCount += 1;
      const lineOffset = html.slice(0, match.index).split('\n').length - 1;
      assert.doesNotThrow(() => {
        new vm.Script(code, { filename: `public/index.html (inline script #${inlineCount})`, lineOffset });
      }, `public/index.html inline script #${inlineCount} contains a JavaScript syntax error`);
    }
    assert.ok(inlineCount >= 1, `expected at least 1 inline script in public/index.html, found ${inlineCount}`);

    // 3. Validate every local /js/*.js file individually and combined in load order
    const srcRegex = /<script[^>]*\bsrc="(\/js\/[^"]+)"[^>]*><\/script>/gi;
    const scriptPaths = [];
    while ((match = srcRegex.exec(html)) !== null) {
      scriptPaths.push(match[1]);
    }
    assert.ok(scriptPaths.length >= 7, `expected modular scripts in public/index.html, found ${scriptPaths.length}`);

    const combinedChunks = [];
    for (const relUrl of scriptPaths) {
      const filePath = path.join(rootDir, 'public', relUrl.replace(/^\/+/, ''));
      const src = fs.readFileSync(filePath, 'utf8');
      assert.doesNotThrow(() => {
        new vm.Script(src, { filename: `public${relUrl}` });
      }, `public${relUrl} contains a JavaScript syntax error`);
      combinedChunks.push(src);
    }

    assert.doesNotThrow(() => {
      new vm.Script(combinedChunks.join('\n;\n'), { filename: 'public/js/* (combined global scope)' });
    }, 'combined public/js/*.js files have a duplicate or conflicting top-level declaration');
  });

  it('serves healthy status at /healthz', async () => {
    const res = await fetch(`${baseUrl}/healthz`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.status, 'ok');
    assert.equal(typeof data.rooms, 'number');
  });

  it('serves the 3D game HTML, stylesheet, and modular JS assets safely', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    const html = await res.text();
    assert.match(html, /<title>Thunder Tanks 3D — WDL Arena<\/title>/);
    assert.match(html, /"restUrl":"\/api\/atv-tag\/v1"/);
    assert.doesNotMatch(html, /stafstromhome\.com/);
    for (const mapId of ['pine_valley', 'timber_creek', 'desert_dunes', 'frozen_basin', 'iron_rail', 'steel_mill', 'metro_city']) {
      assert.ok(html.includes(mapId), `expected map ${mapId} in HTML`);
    }
    for (const gMode of ['deathmatch', 'koth', 'ctf']) {
      assert.ok(html.includes(gMode), `expected game mode ${gMode} in HTML`);
    }

    const cssRes = await fetch(`${baseUrl}/styles.css`);
    assert.equal(cssRes.status, 200);
    assert.match(cssRes.headers.get('content-type') || '', /text\/css/);

    const srcRegex = /<script[^>]*\bsrc="(\/js\/[^"]+)"[^>]*><\/script>/gi;
    let match;
    while ((match = srcRegex.exec(html)) !== null) {
      const jsRes = await fetch(`${baseUrl}${match[1]}`);
      assert.equal(jsRes.status, 200, `expected 200 for ${match[1]}`);
      assert.match(jsRes.headers.get('content-type') || '', /javascript/);
    }

    for (const audioUrl of ['/audio/announcer/match_start.mp3', '/audio/announcer_willie/match_start.mp3']) {
      const aRes = await fetch(`${baseUrl}${audioUrl}`);
      assert.equal(aRes.status, 200, `expected 200 for ${audioUrl}`);
      assert.match(aRes.headers.get('content-type') || '', /audio\/mpeg/);
    }

    const traversalRes = await fetch(`${baseUrl}/%2e%2e/server.js`);
    assert.equal(traversalRes.status, 404);
  });

  it('runs a complete multiplayer room, WebRTC signaling, match sync, and host migration lifecycle', async () => {
    const hostId = 'p_host01';
    const guestId = 'p_guest1';

    // 1. Create room
    const created = await postJson('/api/atv-tag/v1/room/create', {
      playerId: hostId,
      name: 'HostRider',
      duration: 5,
      botCount: 2,
      difficulty: 'hard',
      map: 'desert_dunes'
    });
    assert.equal(created.status, 200);
    assert.equal(created.data.ok, true);
    assert.match(created.data.roomCode, /^[A-Z0-9]{4}$/);
    assert.equal(created.data.hostId, hostId);
    assert.equal(created.data.settings.map, 'desert_dunes');
    assert.equal(created.data.players.length, 1);

    const { roomCode } = created.data;

    // 2. Invalid room code fails cleanly
    const badJoin = await postJson('/api/atv-tag/v1/room/join', {
      roomCode: 'ZZZZ',
      playerId: guestId,
      name: 'GuestRider'
    });
    assert.equal(badJoin.status, 404);
    assert.equal(badJoin.data.ok, false);

    // 3. Guest joins room
    const joined = await postJson('/api/atv-tag/v1/room/join', {
      roomCode,
      playerId: guestId,
      name: 'GuestRider'
    });
    assert.equal(joined.status, 200);
    assert.equal(joined.data.ok, true);
    assert.equal(joined.data.players.length, 2);
    assert.notEqual(joined.data.players[0].color, joined.data.players[1].color);

    // 4. WebRTC signaling relay (guest -> host)
    const guestOffer = await postJson('/api/atv-tag/v1/room/sync', {
      roomCode,
      playerId: guestId,
      name: 'GuestRider',
      rtcOut: [{ to: hostId, type: 'offer', data: { type: 'offer', sdp: 'v=0-mock' } }]
    });
    assert.equal(guestOffer.status, 200);
    assert.equal(guestOffer.data.ok, true);

    const hostPoll = await postJson('/api/atv-tag/v1/room/sync', {
      roomCode,
      playerId: hostId,
      name: 'HostRider'
    });
    assert.equal(hostPoll.status, 200);
    assert.equal(hostPoll.data.rtcIn.length, 1);
    assert.equal(hostPoll.data.rtcIn[0].from, guestId);
    assert.equal(hostPoll.data.rtcIn[0].type, 'offer');

    // 5. Non-host cannot start match
    const guestStart = await postJson('/api/atv-tag/v1/room/start', {
      roomCode,
      playerId: guestId
    });
    assert.equal(guestStart.status, 403);
    assert.equal(guestStart.data.ok, false);

    // 6. Host starts match
    const hostStart = await postJson('/api/atv-tag/v1/room/start', {
      roomCode,
      playerId: hostId,
      settings: { duration: 1, botCount: 1, difficulty: 'medium', map: 'frozen_basin' }
    });
    assert.equal(hostStart.status, 200);
    assert.equal(hostStart.data.ok, true);
    assert.equal(hostStart.data.status, 'playing');
    assert.equal(hostStart.data.settings.map, 'frozen_basin');

    // 7. Guest sends position + pickup claim; host receives claim and publishes state
    const guestClaim = await postJson('/api/atv-tag/v1/room/sync', {
      roomCode,
      playerId: guestId,
      name: 'GuestRider',
      self: { x: 10, y: 2, z: -5, vx: 1, vy: 0, vz: 0, heading: 0.5, speed: 12, tipped: false },
      claim: { kind: 'pickup', ts: Date.now() }
    });
    assert.equal(guestClaim.status, 200);
    assert.equal(guestClaim.data.status, 'playing');

    const hostSync = await postJson('/api/atv-tag/v1/room/sync', {
      roomCode,
      playerId: hostId,
      name: 'HostRider',
      hostState: {
        ball: { x: 10, y: 4, z: -5, vx: 0, vy: 0, vz: 0 },
        carrierId: guestId,
        immunity: 1.5,
        timeRemaining: 55,
        bots: [],
        players: {},
        holdTimes: { [hostId]: 0, [guestId]: 5 }
      }
    });
    assert.equal(hostSync.status, 200);
    assert.equal(hostSync.data.claimsIn.length, 1);
    assert.equal(hostSync.data.claimsIn[0].from, guestId);
    assert.equal(hostSync.data.claimsIn[0].kind, 'pickup');

    // 8. Guest receives host state
    const guestStateSync = await postJson('/api/atv-tag/v1/room/sync', {
      roomCode,
      playerId: guestId,
      name: 'GuestRider'
    });
    assert.equal(guestStateSync.status, 200);
    assert.equal(guestStateSync.data.state.carrierId, guestId);
    assert.equal(guestStateSync.data.state.timeRemaining, 55);

    // 9. Host ends match -> room returns to lobby
    const endSync = await postJson('/api/atv-tag/v1/room/sync', {
      roomCode,
      playerId: hostId,
      hostState: { timeRemaining: 0, matchEnded: true, holdTimes: { [guestId]: 60 } }
    });
    assert.equal(endSync.status, 200);
    assert.equal(endSync.data.status, 'lobby');

    // 10. Host leaves -> host migrates to guest; guest leaves -> room deleted
    const hostLeave = await postJson('/api/atv-tag/v1/room/leave', { roomCode, playerId: hostId });
    assert.equal(hostLeave.status, 200);

    const guestAfterHostLeave = await postJson('/api/atv-tag/v1/room/sync', {
      roomCode,
      playerId: guestId,
      name: 'GuestRider'
    });
    assert.equal(guestAfterHostLeave.status, 200);
    assert.equal(guestAfterHostLeave.data.hostId, guestId);

    await postJson('/api/atv-tag/v1/room/leave', { roomCode, playerId: guestId });
    const afterEmpty = await postJson('/api/atv-tag/v1/room/join', {
      roomCode,
      playerId: hostId,
      name: 'HostRider'
    });
    assert.equal(afterEmpty.status, 404);
  });
});
