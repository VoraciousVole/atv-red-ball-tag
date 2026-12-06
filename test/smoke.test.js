'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { inspectGlbBuffer, CANONICAL_CLIPS } = require('../scripts/compress_dino');
const speciesManifest = require('../src/config/speciesConfig');
const {
  createServer,
  createRoomStore,
  clampNum,
  applySelfPatch,
  sanitizeEventPayload
} = require('../server');

describe('Thy Kingdom Come smoke tests', () => {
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

  async function postJson(apiPath, body) {
    const res = await fetch(`${baseUrl}${apiPath}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  it('has valid JavaScript syntax in server.js and all inline scripts in public/index.html', () => {
    const rootDir = path.join(__dirname, '..');

    const serverSrc = fs.readFileSync(path.join(rootDir, 'server.js'), 'utf8');
    assert.doesNotThrow(() => {
      new vm.Script(serverSrc, { filename: 'server.js' });
    }, 'server.js contains a JavaScript syntax error');

    const html = fs.readFileSync(path.join(rootDir, 'public', 'index.html'), 'utf8');
    const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    let match;
    let inlineCount = 0;

    while ((match = scriptRegex.exec(html)) !== null) {
      const code = match[1];
      if (!code.trim()) continue;
      inlineCount += 1;
      const lineOffset = html.slice(0, match.index).split('\n').length - 1;
      assert.doesNotThrow(() => {
        new vm.Script(code, { filename: `public/index.html (inline script #${inlineCount})`, lineOffset });
      }, `public/index.html inline script #${inlineCount} contains a JavaScript syntax error`);
    }

    assert.ok(inlineCount >= 2, `expected at least 2 inline scripts in public/index.html, found ${inlineCount}`);
  });

  it('references only valid static DOM element IDs in public/index.html', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
    const declaredIds = new Set();
    const idAttrRegex = /\bid=["']([^"']+)["']/g;
    let m;
    while ((m = idAttrRegex.exec(html)) !== null) {
      declaredIds.add(m[1]);
    }

    const getByIdRegex = /getElementById\(\s*['"]([^'"]+)['"]\s*\)/g;
    const missing = [];
    while ((m = getByIdRegex.exec(html)) !== null) {
      if (!declaredIds.has(m[1])) {
        missing.push(m[1]);
      }
    }
    assert.deepEqual(missing, [], `Missing DOM element IDs referenced in script: ${missing.join(', ')}`);
  });

  it('serves healthy status at /healthz', async () => {
    const res = await fetch(`${baseUrl}/healthz`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.status, 'ok');
    assert.equal(data.game, 'Thy Kingdom Come');
    assert.equal(data.version, '4.0.0');
    assert.equal(typeof data.rooms, 'number');
  });

  it('serves the Thy Kingdom Come 3D game HTML at / with Hell Creek roster, Dev Mode, and Solo saves', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    const html = await res.text();
    assert.match(html, /<title>Thy Kingdom Come/);
    assert.match(html, /"restUrl":"\/api\/tkc\/v1"/);
    for (const token of [
      'trex',
      'dakotaraptor',
      'triceratops',
      'Hell Creek',
      'dev-growth-slider',
      'tkc_solo_saves_v1',
      'id="guide-modal"',
      'id="hud-pack-badge"',
      'createSculptedTorsoGeo',
      'mergeNonIndexedGeos',
      'hasPackAura',
      'syncTraitsForSpeciesChange'
    ]) {
      assert.ok(html.includes(token), `expected ${token} in HTML`);
    }
  });

  it('clamps NaN, Infinity, and out-of-bounds values cleanly in clampNum, applySelfPatch, and sanitizeEventPayload', () => {
    assert.equal(clampNum(NaN, -1000, 1000, 42), 42);
    assert.equal(clampNum(Infinity, -1000, 1000, 42), 42);
    assert.equal(clampNum(-Infinity, -1000, 1000, 42), 42);
    assert.equal(clampNum(null, -1000, 1000, 42), 42);
    assert.equal(clampNum('', -1000, 1000, 42), 42);
    assert.equal(clampNum(false, -1000, 1000, 42), 42);
    assert.equal(clampNum(-0, -1000, 1000, 42), 0);
    assert.equal(clampNum(999999, -1000, 1000, 0), 1000);
    assert.equal(clampNum(-999999, -1000, 1000, 0), -1000);

    const player = {
      species: 'trex',
      skin: 'floodplain_camo',
      growth: 0.45,
      x: 12,
      y: 2,
      z: -8,
      vx: 1,
      vy: 0,
      vz: -1,
      heading: 0.5,
      lookYaw: 0.6,
      speed: 5,
      gait: 'trot',
      action: 'none',
      hp: 150,
      maxHp: 200,
      bleed: 10,
      fractured: false,
      alive: true,
      latchedTo: null
    };

    applySelfPatch(player, {
      x: NaN,
      y: Infinity,
      z: -Infinity,
      vx: 99999,
      vy: -99999,
      vz: 'NaN',
      speed: 5000,
      heading: 500,
      lookYaw: -500,
      hp: NaN,
      maxHp: 500000,
      bleed: 999,
      growth: Infinity
    });

    assert.equal(player.x, 12);
    assert.equal(player.y, 2);
    assert.equal(player.z, -8);
    assert.equal(player.vx, 1000);
    assert.equal(player.vy, -1000);
    assert.equal(player.vz, -1);
    assert.equal(player.speed, 1000);
    assert.equal(player.heading, 100);
    assert.equal(player.lookYaw, -100);
    assert.equal(player.hp, 150);
    assert.equal(player.maxHp, 100000);
    assert.equal(player.bleed, 100);
    assert.equal(player.growth, 0.45);

    applySelfPatch(player, {
      y: 5.4,
      vy: 7.5,
      gait: 'jump',
      action: 'jump'
    });
    assert.equal(player.y, 5.4);
    assert.equal(player.vy, 7.5);
    assert.equal(player.gait, 'jump');
    assert.equal(player.action, 'jump');

    const ev = sanitizeEventPayload('p_1', {
      kind: 'hit',
      targetId: 'p_2',
      amount: Infinity,
      bleed: 500,
      growth: 99,
      x: 99999,
      y: NaN,
      z: -99999
    }, 123456);
    assert.equal(ev.kind, 'hit');
    assert.equal(ev.ts, 123456);
    assert.equal(ev.amount, undefined);
    assert.equal(ev.bleed, 100);
    assert.equal(ev.growth, 1.2);
    assert.equal(ev.x, 1000);
    assert.equal(ev.y, undefined);
    assert.equal(ev.z, -1000);
  });

  it('runs a complete multiplayer survival lifecycle including late-join, events, reconnect preservation, clamping, WebRTC relay, and host migration', async () => {
    const hostId = 'p_host01';
    const guest1Id = 'p_guest1';
    const guest2Id = 'p_guest2';

    // 1. Create room on primary /api/tkc/v1
    const created = await postJson('/api/tkc/v1/room/create', {
      playerId: hostId,
      name: 'ApexRex',
      species: 'trex',
      skin: 'cypress_tiger',
      mpGrowthMult: 2.5,
      respawnMode: 'family',
      botCount: 4,
      stageCinematics: true
    });
    assert.equal(created.status, 200);
    assert.equal(created.data.ok, true);
    assert.match(created.data.roomCode, /^[A-Z0-9]{4}$/);
    assert.equal(created.data.hostId, hostId);
    assert.equal(created.data.settings.mpGrowthMult, 2.5);
    assert.equal(created.data.settings.respawnMode, 'family');
    assert.equal(created.data.settings.botCount, 4);
    assert.equal(created.data.players.length, 1);
    assert.equal(created.data.players[0].species, 'trex');

    const { roomCode } = created.data;

    // 2. Invalid room code fails cleanly with 404
    const badJoin = await postJson('/api/tkc/v1/room/join', {
      roomCode: 'ZZZZ',
      playerId: guest1Id,
      name: 'RaptorPack'
    });
    assert.equal(badJoin.status, 404);
    assert.equal(badJoin.data.ok, false);

    // 3. Guest 1 joins room in lobby
    const joined1 = await postJson('/api/tkc/v1/room/join', {
      roomCode,
      playerId: guest1Id,
      name: 'RaptorPack',
      species: 'dakotaraptor',
      skin: 'badlands_ochre'
    });
    assert.equal(joined1.status, 200);
    assert.equal(joined1.data.ok, true);
    assert.equal(joined1.data.status, 'lobby');
    assert.equal(joined1.data.players.length, 2);
    assert.equal(joined1.data.players[1].species, 'dakotaraptor');

    // 4. WebRTC signaling relay (guest1 -> host and host -> guest1)
    const guestOffer = await postJson('/api/tkc/v1/room/sync', {
      roomCode,
      playerId: guest1Id,
      name: 'RaptorPack',
      rtcOut: [{ to: hostId, type: 'offer', data: { type: 'offer', sdp: 'v=0-mock' } }]
    });
    assert.equal(guestOffer.status, 200);
    assert.equal(guestOffer.data.ok, true);

    const hostPoll = await postJson('/api/tkc/v1/room/sync', {
      roomCode,
      playerId: hostId,
      name: 'ApexRex',
      rtcOut: [{ to: guest1Id, type: 'answer', data: { type: 'answer', sdp: 'v=0-ans' } }]
    });
    assert.equal(hostPoll.status, 200);
    assert.equal(hostPoll.data.rtcIn.length, 1);
    assert.equal(hostPoll.data.rtcIn[0].from, guest1Id);
    assert.equal(hostPoll.data.rtcIn[0].type, 'offer');

    const guestAnswerPoll = await postJson('/api/tkc/v1/room/sync', {
      roomCode,
      playerId: guest1Id,
      name: 'RaptorPack'
    });
    assert.equal(guestAnswerPoll.status, 200);
    assert.equal(guestAnswerPoll.data.rtcIn.length, 1);
    assert.equal(guestAnswerPoll.data.rtcIn[0].from, hostId);
    assert.equal(guestAnswerPoll.data.rtcIn[0].type, 'answer');

    // 5. Non-host cannot start ecosystem (403)
    const guestStart = await postJson('/api/tkc/v1/room/start', {
      roomCode,
      playerId: guest1Id
    });
    assert.equal(guestStart.status, 403);
    assert.equal(guestStart.data.ok, false);

    // 6. Host starts ecosystem
    const hostStart = await postJson('/api/tkc/v1/room/start', {
      roomCode,
      playerId: hostId,
      settings: { mpGrowthMult: 4, respawnMode: 'family', botCount: 5, stageCinematics: false, biomeSeed: 7742 }
    });
    assert.equal(hostStart.status, 200);
    assert.equal(hostStart.data.ok, true);
    assert.equal(hostStart.data.status, 'playing');
    assert.equal(hostStart.data.settings.mpGrowthMult, 4);
    assert.equal(hostStart.data.settings.biomeSeed, 7742);

    // 7. Late-Join test: Guest 2 joins via /api/atv-tag/v1 after status is already 'playing'
    const lateJoin = await postJson('/api/atv-tag/v1/room/join', {
      roomCode,
      playerId: guest2Id,
      name: 'TrikeBull',
      species: 'triceratops',
      skin: 'creekbed_slate'
    });
    assert.equal(lateJoin.status, 200);
    assert.equal(lateJoin.data.ok, true);
    assert.equal(lateJoin.data.status, 'playing');
    assert.equal(lateJoin.data.settings.biomeSeed, 7742);
    assert.equal(lateJoin.data.players.length, 3);

    // 8. Guest 1 sends dinosaur snapshot + combat/call/carcass eventsOut; Host receives claimsIn and publishes hostState
    const guestSync = await postJson('/api/tkc/v1/room/sync', {
      roomCode,
      playerId: guest1Id,
      name: 'RaptorPack',
      self: {
        species: 'dakotaraptor',
        skin: 'badlands_ochre',
        growth: 0.42,
        x: 18.5,
        y: 1.2,
        z: -12.0,
        heading: 1.1,
        lookYaw: 1.15,
        speed: 14.2,
        gait: 'sprint',
        action: 'special',
        hp: 112,
        maxHp: 130,
        bleed: 15,
        fractured: true,
        alive: true
      },
      eventsOut: [
        { kind: 'hit', targetId: guest2Id, amount: 24, bleed: 22, fracture: false },
        { kind: 'call', callType: 'call1', x: 18.5, z: -12.0 },
        { kind: 'feed_carcass', carcassId: 'carc_1', amount: 18 }
      ]
    });
    assert.equal(guestSync.status, 200);
    assert.equal(guestSync.data.status, 'playing');

    const hostSync = await postJson('/api/tkc/v1/room/sync', {
      roomCode,
      playerId: hostId,
      name: 'ApexRex',
      hostState: {
        worldTime: 14.25,
        weather: 'rain',
        botDinos: [{ id: 'bot_0', name: 'T. rex AI', species: 'trex', skin: 'floodplain_camo', growth: 0.55, x: 30, z: 12 }],
        players: {},
        carcasses: [{ id: 'carc_1', x: 12, z: -5, meat: 90, maxMeat: 120 }]
      }
    });
    assert.equal(hostSync.status, 200);
    assert.equal(hostSync.data.claimsIn.length, 3);
    assert.equal(hostSync.data.claimsIn[0].from, guest1Id);
    assert.equal(hostSync.data.claimsIn[0].kind, 'hit');
    assert.equal(hostSync.data.claimsIn[0].targetId, guest2Id);
    assert.equal(hostSync.data.claimsIn[1].kind, 'call');
    assert.equal(hostSync.data.claimsIn[2].kind, 'feed_carcass');
    assert.equal(hostSync.data.claimsIn[2].carcassId, 'carc_1');
    assert.equal(hostSync.data.claimsIn[2].amount, 18);

    // 9. Late-joiner receives live world state & guest1 snapshot (including via /wp-json/atv-tag/v1)
    const guest2State = await postJson('/wp-json/atv-tag/v1/room/sync', {
      roomCode,
      playerId: guest2Id,
      name: 'TrikeBull'
    });
    assert.equal(guest2State.status, 200);
    assert.equal(guest2State.data.status, 'playing');
    assert.equal(guest2State.data.state.weather, 'rain');
    assert.equal(guest2State.data.state.botDinos.length, 1);
    const g1InRoster = guest2State.data.players.find((p) => p.id === guest1Id);
    assert.equal(g1InRoster.growth, 0.42);
    assert.equal(g1InRoster.bleed, 15);
    assert.equal(g1InRoster.fractured, true);

    // 10. Player reconnect within TTL preserves growth, hp, bleed, fractured, alive, and position
    const reconnect = await postJson('/api/tkc/v1/room/join', {
      roomCode,
      playerId: guest1Id,
      name: 'RaptorPack',
      growth: null
    });
    assert.equal(reconnect.status, 200);
    assert.equal(reconnect.data.status, 'playing');
    const g1Reconnected = reconnect.data.players.find((p) => p.id === guest1Id);
    assert.equal(g1Reconnected.growth, 0.42);
    assert.equal(g1Reconnected.hp, 112);
    assert.equal(g1Reconnected.maxHp, 130);
    assert.equal(g1Reconnected.bleed, 15);
    assert.equal(g1Reconnected.fractured, true);
    assert.equal(g1Reconnected.alive, true);
    assert.equal(g1Reconnected.x, 18.5);
    assert.equal(g1Reconnected.y, 1.2);
    assert.equal(g1Reconnected.z, -12.0);

    // 11. Out-of-bounds and NaN-equivalent HTTP payloads are clamped safely without corrupting state
    const clampedSync = await postJson('/api/tkc/v1/room/sync', {
      roomCode,
      playerId: guest2Id,
      name: 'TrikeBull',
      self: {
        x: 999999,
        y: -999999,
        z: 50000,
        vx: -5000,
        vy: 5000,
        vz: 2500,
        speed: 9999,
        heading: 500,
        lookYaw: -500,
        hp: 500000,
        maxHp: 500000,
        bleed: 999,
        growth: 5.0
      },
      eventsOut: [
        { kind: 'hit', targetId: hostId, amount: 999999, bleed: 500, x: 99999, z: -99999 },
        { kind: 'hit', targetId: hostId, amount: -50, bleed: -10 },
        { kind: 'call', callType: 'call2', x: 'NaN', z: null }
      ]
    });
    assert.equal(clampedSync.status, 200);
    const g2Clamped = clampedSync.data.players.find((p) => p.id === guest2Id);
    assert.equal(g2Clamped.x, 1000);
    assert.equal(g2Clamped.y, -1000);
    assert.equal(g2Clamped.z, 1000);
    assert.equal(g2Clamped.vx, -1000);
    assert.equal(g2Clamped.vy, 1000);
    assert.equal(g2Clamped.vz, 1000);
    assert.equal(g2Clamped.speed, 1000);
    assert.equal(g2Clamped.heading, 100);
    assert.equal(g2Clamped.lookYaw, -100);
    assert.equal(g2Clamped.hp, 100000);
    assert.equal(g2Clamped.maxHp, 100000);
    assert.equal(g2Clamped.bleed, 100);
    assert.equal(g2Clamped.growth, 1.2);

    const nanSync = await postJson('/api/tkc/v1/room/sync', {
      roomCode,
      playerId: guest2Id,
      name: 'TrikeBull',
      self: {
        x: null,
        y: 'NaN',
        z: 'Infinity',
        vx: 'NaN',
        speed: null,
        heading: 'NaN',
        lookYaw: null,
        hp: null,
        maxHp: 'NaN',
        bleed: null,
        growth: 'NaN'
      }
    });
    assert.equal(nanSync.status, 200);
    const g2AfterNan = nanSync.data.players.find((p) => p.id === guest2Id);
    assert.equal(g2AfterNan.x, 1000);
    assert.equal(g2AfterNan.y, -1000);
    assert.equal(g2AfterNan.hp, 100000);
    assert.equal(g2AfterNan.maxHp, 100000);
    assert.equal(g2AfterNan.bleed, 100);
    assert.equal(g2AfterNan.growth, 1.2);

    const hostClampedClaims = await postJson('/api/tkc/v1/room/sync', {
      roomCode,
      playerId: hostId,
      name: 'ApexRex'
    });
    assert.equal(hostClampedClaims.status, 200);
    assert.equal(hostClampedClaims.data.claimsIn.length, 3);
    assert.equal(hostClampedClaims.data.claimsIn[0].amount, 10000);
    assert.equal(hostClampedClaims.data.claimsIn[0].bleed, 100);
    assert.equal(hostClampedClaims.data.claimsIn[0].x, 1000);
    assert.equal(hostClampedClaims.data.claimsIn[0].z, -1000);
    assert.equal(hostClampedClaims.data.claimsIn[1].amount, 0);
    assert.equal(hostClampedClaims.data.claimsIn[1].bleed, 0);
    assert.equal(hostClampedClaims.data.claimsIn[2].x, undefined);
    assert.equal(hostClampedClaims.data.claimsIn[2].z, undefined);

    // 12. Host leaves -> Host migrates to Guest 1 while ecosystem stays 'playing' and state persists
    const hostLeave = await postJson('/api/tkc/v1/room/leave', { roomCode, playerId: hostId });
    assert.equal(hostLeave.status, 200);

    const guest1AfterLeave = await postJson('/api/tkc/v1/room/sync', {
      roomCode,
      playerId: guest1Id,
      name: 'RaptorPack'
    });
    assert.equal(guest1AfterLeave.status, 200);
    assert.equal(guest1AfterLeave.data.hostId, guest1Id);
    assert.equal(guest1AfterLeave.data.status, 'playing');
    assert.equal(guest1AfterLeave.data.state.weather, 'rain');

    // 13. Remaining players leave -> room cleaned up (404 on subsequent join)
    await postJson('/api/tkc/v1/room/leave', { roomCode, playerId: guest1Id });
    await postJson('/api/tkc/v1/room/leave', { roomCode, playerId: guest2Id });
    const afterEmpty = await postJson('/api/tkc/v1/room/join', {
      roomCode,
      playerId: hostId,
      name: 'ApexRex'
    });
    assert.equal(afterEmpty.status, 404);
  });

  it('supports all three REST API prefixes, rejects non-object JSON payloads, and cleans up expired rooms', async () => {
    for (const prefix of ['/api/tkc/v1', '/api/atv-tag/v1', '/wp-json/atv-tag/v1']) {
      const created = await postJson(`${prefix}/room/create`, { playerId: 'p_pref1', name: 'PrefixHost' });
      assert.equal(created.status, 200);
      assert.equal(created.data.ok, true);
      const roomCode = created.data.roomCode;

      const joined = await postJson(`${prefix}/room/join`, { roomCode, playerId: 'p_pref2', name: 'PrefixGuest' });
      assert.equal(joined.status, 200);
      assert.equal(joined.data.players.length, 2);

      const left1 = await postJson(`${prefix}/room/leave`, { roomCode, playerId: 'p_pref1' });
      const left2 = await postJson(`${prefix}/room/leave`, { roomCode, playerId: 'p_pref2' });
      assert.equal(left1.status, 200);
      assert.equal(left2.status, 200);
    }

    // Non-object JSON body returns 400 cleanly
    const resNull = await fetch(`${baseUrl}/api/tkc/v1/room/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'null'
    });
    assert.equal(resNull.status, 400);

    // OPTIONS preflight and GET ?payload= fallback work identically
    const resOpt = await fetch(`${baseUrl}/api/tkc/v1/room/create`, { method: 'OPTIONS' });
    assert.equal(resOpt.status, 204);

    const getPayload = encodeURIComponent(JSON.stringify({ playerId: 'p_get1', name: 'GetHost', species: 'trex' }));
    const resGetCreate = await fetch(`${baseUrl}/api/tkc/v1/room/create?payload=${getPayload}`);
    assert.equal(resGetCreate.status, 200);
    const getCreateData = await resGetCreate.json();
    assert.equal(getCreateData.ok, true);
    assert.match(getCreateData.roomCode, /^[A-Z0-9]{4}$/);

    const resGetNull = await fetch(`${baseUrl}/api/tkc/v1/room/create?payload=null`);
    assert.equal(resGetNull.status, 400);

    // Rejoin within TTL supports explicit valid clamped overrides & store prunes expired rooms
    const store = createRoomStore({ playerTtlMs: 30, roomTtlMs: 100 });
    const c = store.createRoom({ playerId: 'h1', name: 'Host' });
    const rc = c.body.roomCode;
    store.joinRoom({ roomCode: rc, playerId: 'g1', name: 'Guest' });
    store.syncRoom({
      roomCode: rc,
      playerId: 'g1',
      self: { growth: 0.65, hp: 180, bleed: 20, x: 40, y: 1.5, z: -25 }
    });
    const rejoinedOverride = store.joinRoom({
      roomCode: rc,
      playerId: 'g1',
      name: 'Guest',
      x: 9999,
      hp: 500000
    });
    const g1 = rejoinedOverride.body.players.find((p) => p.id === 'g1');
    assert.equal(g1.growth, 0.65);
    assert.equal(g1.bleed, 20);
    assert.equal(g1.x, 1000);
    assert.equal(g1.hp, 100000);

    await new Promise((r) => setTimeout(r, 50));
    const afterTtl = store.joinRoom({ roomCode: rc, playerId: 'g2', name: 'Late' });
    assert.equal(afterTtl.statusCode, 404);
  });

  it('documents Section 5 GLB pipeline in STYLE_GUIDE.md and catalogs licenses in ATTRIBUTION.md', () => {
    const rootDir = path.join(__dirname, '..');
    const styleGuide = fs.readFileSync(path.join(rootDir, 'STYLE_GUIDE.md'), 'utf8');
    assert.match(styleGuide, /Section 5: Dinosaur Asset Pipeline, Rigging & Growth Architecture/);
    assert.match(styleGuide, /EXT_meshopt_compression/);
    assert.match(styleGuide, /scripts\/optimize_dino\.py/);

    const attribution = fs.readFileSync(path.join(rootDir, 'assets', 'models', 'ATTRIBUTION.md'), 'utf8');
    assert.match(attribution, /CC0 1\.0/);
    assert.match(attribution, /CC-BY 4\.0/);
    assert.match(attribution, /Quaternius/);
  });

  it('passes optimize_dino.py self-test and validates GLB budgets via compress_dino.js', () => {
    const rootDir = path.join(__dirname, '..');
    const out = execFileSync('python3', [path.join(rootDir, 'scripts', 'optimize_dino.py'), '--self-test'], {
      encoding: 'utf8'
    });
    assert.match(out, /self-test OK/);

    const makeSyntheticGlb = (gltfJson) => {
      const rawJson = Buffer.from(JSON.stringify(gltfJson), 'utf8');
      const pad = (4 - (rawJson.length % 4)) % 4;
      const jsonChunk = Buffer.concat([rawJson, Buffer.alloc(pad, 0x20)]);
      const totalLen = 12 + 8 + jsonChunk.length;
      const buf = Buffer.alloc(totalLen);
      buf.writeUInt32LE(0x46546c67, 0);
      buf.writeUInt32LE(2, 4);
      buf.writeUInt32LE(totalLen, 8);
      buf.writeUInt32LE(jsonChunk.length, 12);
      buf.writeUInt32LE(0x4e4f534a, 16);
      jsonChunk.copy(buf, 20);
      return buf;
    };

    const validGlb = makeSyntheticGlb({
      extensionsUsed: ['EXT_meshopt_compression'],
      meshes: [{ primitives: [{ indices: 0 }] }],
      materials: [{ name: 'Mat0' }],
      accessors: [{ count: 18000 }], // 6000 tris <= 6500 adult cap
      skins: [{ joints: Array.from({ length: 38 }, (_, i) => i) }],
      animations: [...CANONICAL_CLIPS].map((name) => ({ name }))
    });
    const validReport = inspectGlbBuffer(validGlb, { tier: 'adult' });
    assert.equal(validReport.ok, true);
    assert.equal(validReport.triangles, 6000);
    assert.equal(validReport.bones, 38);

    const invalidDraco = makeSyntheticGlb({
      extensionsUsed: ['KHR_draco_mesh_compression'],
      meshes: [{ prims: [] }, { prims: [] }],
      materials: [{}, {}],
      accessors: [],
      skins: [{ joints: Array.from({ length: 60 }, (_, i) => i) }],
      animations: [{ name: 'Armature|WeirdClip' }]
    });
    const invalidReport = inspectGlbBuffer(invalidDraco, { tier: 'adult' });
    assert.equal(invalidReport.ok, false);
    assert.ok(invalidReport.errors.some((e) => e.includes('KHR_draco_mesh_compression')));
    assert.ok(invalidReport.errors.some((e) => e.includes('unified mesh')));
    assert.ok(invalidReport.errors.some((e) => e.includes('unified material')));
    assert.ok(invalidReport.errors.some((e) => e.includes('Deform bone count')));
  });

  it('serves speciesConfig.js, safe GLB/env/texture asset endpoints, and wires /build/tkc-engine.js in index.html', async () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
    assert.match(html, /\/build\/tkc-engine\.js/);
    assert.match(html, /TKCEngine/);
    assert.match(html, /setMeshoptDecoder/);
    assert.match(html, /\/src\/config\/speciesConfig\.js/);
    assert.match(html, /TKC_SPECIES_MANIFEST/);

    assert.equal(Object.keys(speciesManifest.STANDARD_ANIMATION_CLIPS).length, 17);
    assert.ok(speciesManifest.STANDARD_ANIMATION_CLIPS.Jump, 'Jump clip metadata required in manifest');
    assert.ok(speciesManifest.SPECIES_CONFIG.trex.boneScales.Jaw, 'trex Jaw boneScale curve required');
    for (const spId of ['trex', 'dakotaraptor', 'triceratops']) {
      const cfg = speciesManifest.SPECIES_CONFIG[spId];
      assert.ok(cfg, `Missing species manifest for ${spId}`);
      assert.match(cfg.modelPath, /^\/assets\/models\/[a-z0-9_-]+\.glb$/);
      const juvTimeScale = speciesManifest.computeClipTimeScale(spId, 'Sprint', 0.0, 12);
      const adultTimeScale = speciesManifest.computeClipTimeScale(spId, 'Sprint', 1.0, 12);
      assert.ok(juvTimeScale > adultTimeScale, `${spId} hatchling timeScale should exceed adult weight cadence`);
      assert.equal(speciesManifest.evaluateMorphWeights(spId, 0.85, true).Morph_PrimeScars, 0);
      assert.ok(speciesManifest.evaluateMorphWeights(spId, 1.15, true).Morph_PrimeScars > 0.5);
    }

    const resBundle = await fetch(`${baseUrl}/build/tkc-engine.js`);
    assert.equal(resBundle.status, 200);
    assert.match(resBundle.headers.get('content-type') || '', /javascript/);

    const resManifest = await fetch(`${baseUrl}/src/config/speciesConfig.js`);
    assert.equal(resManifest.status, 200);
    assert.match(resManifest.headers.get('content-type') || '', /javascript/);

    const resAssets = await fetch(`${baseUrl}/api/tkc/v1/assets`);
    assert.equal(resAssets.status, 200);
    const assetsData = await resAssets.json();
    assert.equal(assetsData.ok, true);
    assert.ok(Array.isArray(assetsData.models));
    assert.ok(Array.isArray(assetsData.envModels));
    assert.ok(Array.isArray(assetsData.textures));
    assert.ok(assetsData.envModels.includes('rock_07.glb'));
    assert.ok(assetsData.envModels.includes('fern_02.glb'));
    assert.ok(assetsData.envModels.includes('shrub_03.glb'));
    assert.ok(assetsData.textures.includes('forest_diff.jpg'));
    assert.ok(assetsData.textures.includes('bark_nor.jpg'));

    const resEnvGlb = await fetch(`${baseUrl}/assets/env/rock_07.glb`);
    assert.equal(resEnvGlb.status, 200);
    assert.match(resEnvGlb.headers.get('content-type') || '', /model\/gltf-binary/);

    const resHdr = await fetch(`${baseUrl}/assets/env/sky_valley_1k.hdr`);
    assert.equal(resHdr.status, 200);

    const resTex = await fetch(`${baseUrl}/assets/textures/forest_diff.jpg`);
    assert.equal(resTex.status, 200);
    assert.match(resTex.headers.get('content-type') || '', /image\/jpeg/);

    const resTraversal = await fetch(`${baseUrl}/assets/models/..%2Fserver.js`);
    assert.equal(resTraversal.status, 404);
    const resEnvTraversal = await fetch(`${baseUrl}/assets/env/..%2Fserver.js`);
    assert.equal(resEnvTraversal.status, 404);
    const resTexTraversal = await fetch(`${baseUrl}/assets/textures/..%2Fserver.js`);
    assert.equal(resTexTraversal.status, 404);
  });

  it('enforces v4.0.0 Evrima STYLE_GUIDE rules and ships valid Meshopt-compressed .glb rigs', async () => {
    const rootDir = path.join(__dirname, '..');
    const html = fs.readFileSync(path.join(rootDir, 'public', 'index.html'), 'utf8');

    for (const bannedPattern of [
      /cdn\.tailwindcss\.com/,
      /Chakra Petch/,
      /\brounded-(md|lg|xl|2xl|3xl|full)\b/,
      /\bbg-stone-/,
      /\.gold-btn\b/,
      /\.amber-glow\b/,
      /#night-vignette\s*\{[^}]*backdrop-filter/,
      /#mp-hud-roster\s*\{[^}]*backdrop-filter/
    ]) {
      assert.doesNotMatch(html, bannedPattern, `STYLE_GUIDE anti-pattern found: ${bannedPattern}`);
    }

    for (const requiredToken of [
      '#0B0E0C',
      '#1A1815',
      '#E2DDD2',
      '#9E2A2B',
      '#C87D28',
      '#3B4D3B',
      'applyEvrimaWorldShader',
      'applyWaterShader',
      'getGlbAtlasTexture',
      'heightCanvasToNormalTexture',
      'getWorldPbrSet',
      'getGlbGritTextures',
      'PMREMGenerator',
      'reverbConvolver',
      'callLockTimer',
      'leaf_sprig',
      'grass_tuft',
      'grassFadeDist',
      'uSkyZenith',
      'customDepthMaterial',
      'sampleTileableValueNoise',
      'performJump',
      'touch-jump-btn',
      'maintainBotPopulation',
      'playJump',
      'createDinoPhysicalMaterial',
      'createPostProcessingPipeline',
      'createInteractiveGrassField',
      'DinoKinematicsController',
      'TerrainParticleSystem',
      'SurvivalCameraController'
    ]) {
      assert.ok(html.includes(requiredToken), `Missing Evrima v4.0.0 token/hook: ${requiredToken}`);
    }
    assert.ok(!html.includes('buildCrownTierGeo'), 'Legacy buildCrownTierGeo cone-stack helper must remain retired');
    assert.doesNotMatch(html, /id="[^"]*texture-quality/i, 'Unexpected texture quality toggle present');

    const expectedModels = [
      { file: 'trex.glb', tier: 'adult' },
      { file: 'trex_lod1.glb', tier: 'lod1' },
      { file: 'dakotaraptor.glb', tier: 'juvenile' },
      { file: 'dakotaraptor_lod1.glb', tier: 'lod1' },
      { file: 'triceratops.glb', tier: 'adult' },
      { file: 'triceratops_lod1.glb', tier: 'lod1' }
    ];

    const resAssets = await fetch(`${baseUrl}/api/tkc/v1/assets`);
    assert.equal(resAssets.status, 200);
    const assetsData = await resAssets.json();

    for (const { file, tier } of expectedModels) {
      const modelPath = path.join(rootDir, 'assets', 'models', file);
      assert.ok(fs.existsSync(modelPath), `Missing compiled model ${file}`);
      const report = inspectGlbBuffer(fs.readFileSync(modelPath), { tier });
      assert.equal(report.ok, true, `${file} failed GLB budget validation: ${report.errors.join('; ')}`);
      assert.equal(report.hasMeshopt, true, `${file} missing EXT_meshopt_compression`);
      assert.equal(report.meshes, 1, `${file} must have 1 unified mesh`);
      assert.equal(report.materials, 1, `${file} must have 1 unified material`);
      assert.equal(report.morphTargets.length, 5, `${file} must retain 5 morph targets`);
      for (const clipName of CANONICAL_CLIPS) {
        assert.ok(report.clips.includes(clipName), `${file} missing clip ${clipName}`);
      }
      assert.ok(assetsData.models.includes(file), `/api/tkc/v1/assets did not list ${file}`);
    }

    const resGlb = await fetch(`${baseUrl}/assets/models/trex.glb`);
    assert.equal(resGlb.status, 200);
    assert.match(resGlb.headers.get('content-type') || '', /model\/gltf-binary/);
  });
});
