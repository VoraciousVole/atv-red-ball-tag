'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const VERSION = '4.0.0';
const GAME_TITLE = 'Thy Kingdom Come';
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PLAYER_COLORS = [
  '#5D745B',
  '#C87D28',
  '#9E2A2B',
  '#466366',
  '#8C6D32',
  '#876742',
  '#6B3D27',
  '#9A958B'
];

const VALID_SPECIES = new Set(['trex', 'dakotaraptor', 'triceratops']);
const VALID_SKINS = new Set([
  'floodplain_camo',
  'cypress_tiger',
  'badlands_ochre',
  'creekbed_slate',
  'melanistic_night'
]);
const VALID_GAITS = new Set(['idle', 'crouch', 'walk', 'trot', 'sprint', 'swim', 'limp', 'jump']);
const VALID_ACTIONS = new Set([
  'none',
  'bite',
  'special',
  'jump',
  'eat',
  'drink',
  'rest',
  'sleep',
  'call1',
  'call2',
  'call3',
  'call4',
  'pounce_latch',
  'guard'
]);
const VALID_GROWTH_MULTS = [1, 1.5, 2.5, 4, 6];
const VALID_RESPAWN_MODES = new Set(['permadeath', 'family']);

const MAX_PLAYERS = 8;
const MAX_BODY_BYTES = 512 * 1024;
const PLAYER_TTL_MS = 25_000;
const ROOM_TTL_MS = 2 * 60 * 60 * 1000;

function sanitizeName(name, fallback = 'Survivor') {
  if (typeof name !== 'string' && typeof name !== 'number') return fallback;
  const cleaned = String(name).trim().slice(0, 16);
  return cleaned || fallback;
}

function sanitizeId(id) {
  if (typeof id !== 'string' && typeof id !== 'number') return '';
  return String(id).trim().slice(0, 48);
}

function clampNum(val, min, max, fallback = Math.max(min, Math.min(max, 0))) {
  if (typeof val !== 'number' && typeof val !== 'string') return fallback;
  if (typeof val === 'string' && val.trim() === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(min, Math.min(max, n));
  return clamped === 0 ? 0 : clamped;
}

function sanitizeSpecies(species, fallback = 'trex') {
  if (typeof species !== 'string') return fallback;
  const s = species.trim().toLowerCase();
  return VALID_SPECIES.has(s) ? s : fallback;
}

function sanitizeSkin(skin, fallback = 'floodplain_camo') {
  if (typeof skin !== 'string') return fallback;
  const s = skin.trim().toLowerCase();
  return VALID_SKINS.has(s) ? s : fallback;
}

function sanitizeGrowth(growth, fallback = 0.08) {
  return clampNum(growth, 0.08, 1.2, fallback);
}

function sanitizeGait(gait, fallback = 'idle') {
  if (typeof gait !== 'string') return fallback;
  const g = gait.trim().toLowerCase();
  return VALID_GAITS.has(g) ? g : fallback;
}

function sanitizeAction(action, fallback = 'none') {
  if (typeof action !== 'string') return fallback;
  const a = action.trim().toLowerCase();
  return VALID_ACTIONS.has(a) ? a : fallback;
}

function sanitizeGrowthMult(val, fallback = 2.5) {
  if (typeof val !== 'number' && typeof val !== 'string') return fallback;
  if (typeof val === 'string' && val.trim() === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  if (VALID_GROWTH_MULTS.includes(n)) return n;
  let closest = fallback;
  let bestDist = Infinity;
  for (const m of VALID_GROWTH_MULTS) {
    const d = Math.abs(m - n);
    if (d < bestDist) {
      bestDist = d;
      closest = m;
    }
  }
  return closest;
}

function sanitizeSettings(input = {}, base = {}) {
  const safeInput = input && typeof input === 'object' ? input : {};
  const safeBase = base && typeof base === 'object' ? base : {};

  const fallbackMult = sanitizeGrowthMult(safeBase.mpGrowthMult, 2.5);
  const mpGrowthMult = sanitizeGrowthMult(
    safeInput.mpGrowthMult ?? safeBase.mpGrowthMult ?? 2.5,
    fallbackMult
  );
  const rawRespawn = String(safeInput.respawnMode ?? safeBase.respawnMode ?? 'permadeath').trim().toLowerCase();
  const respawnMode = VALID_RESPAWN_MODES.has(rawRespawn) ? rawRespawn : 'permadeath';

  const fallbackBots = Math.round(clampNum(safeBase.botCount, 0, 8, 5));
  const botCount = Math.round(
    clampNum(safeInput.botCount ?? safeBase.botCount ?? 5, 0, 8, fallbackBots)
  );

  const stageCinematics =
    typeof safeInput.stageCinematics === 'boolean'
      ? safeInput.stageCinematics
      : typeof safeBase.stageCinematics === 'boolean'
        ? safeBase.stageCinematics
        : true;

  const fallbackSeed = Math.round(clampNum(safeBase.biomeSeed, 1, 99999, 6600));
  const biomeSeed = Math.round(
    clampNum(safeInput.biomeSeed ?? safeBase.biomeSeed ?? 6600, 1, 99999, fallbackSeed)
  );

  return {
    mpGrowthMult,
    respawnMode,
    botCount,
    stageCinematics,
    biomeSeed
  };
}

function generateRoomCode(existingRooms) {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
    }
    if (!existingRooms.has(code)) return code;
  }
  throw new Error('Unable to allocate unique room code');
}

function pickColor(playersMap) {
  const used = new Set(Array.from(playersMap.values(), (p) => p.color));
  for (const c of PLAYER_COLORS) {
    if (!used.has(c)) return c;
  }
  return PLAYER_COLORS[playersMap.size % PLAYER_COLORS.length];
}

function createPlayerRecord({
  id,
  name,
  color,
  species = 'trex',
  skin = 'floodplain_camo',
  growth = 0.08,
  now = Date.now()
}) {
  return {
    id,
    name,
    color,
    species: sanitizeSpecies(species),
    skin: sanitizeSkin(skin),
    growth: sanitizeGrowth(growth),
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    heading: 0,
    lookYaw: 0,
    speed: 0,
    gait: 'idle',
    action: 'none',
    hp: 100,
    maxHp: 100,
    bleed: 0,
    fractured: false,
    alive: true,
    latchedTo: null,
    lastSeen: now
  };
}

function applySelfPatch(player, self) {
  if (!player || !self || typeof self !== 'object') return;
  if (typeof self.species === 'string') player.species = sanitizeSpecies(self.species, player.species);
  if (typeof self.skin === 'string') player.skin = sanitizeSkin(self.skin, player.skin);
  if (self.growth !== undefined) player.growth = sanitizeGrowth(self.growth, player.growth);
  if (self.x !== undefined) player.x = clampNum(self.x, -1000, 1000, player.x);
  if (self.y !== undefined) player.y = clampNum(self.y, -1000, 1000, player.y);
  if (self.z !== undefined) player.z = clampNum(self.z, -1000, 1000, player.z);
  if (self.vx !== undefined) player.vx = clampNum(self.vx, -1000, 1000, player.vx);
  if (self.vy !== undefined) player.vy = clampNum(self.vy, -1000, 1000, player.vy);
  if (self.vz !== undefined) player.vz = clampNum(self.vz, -1000, 1000, player.vz);
  if (self.heading !== undefined) player.heading = clampNum(self.heading, -100, 100, player.heading);
  if (self.lookYaw !== undefined) player.lookYaw = clampNum(self.lookYaw, -100, 100, player.lookYaw);
  if (self.speed !== undefined) player.speed = clampNum(self.speed, -1000, 1000, player.speed);
  if (typeof self.gait === 'string') player.gait = sanitizeGait(self.gait, player.gait);
  if (typeof self.action === 'string') player.action = sanitizeAction(self.action, player.action);
  if (self.hp !== undefined) player.hp = clampNum(self.hp, 0, 100000, player.hp);
  if (self.maxHp !== undefined) player.maxHp = clampNum(self.maxHp, 1, 100000, player.maxHp);
  if (self.bleed !== undefined) player.bleed = clampNum(self.bleed, 0, 100, player.bleed);
  if (typeof self.fractured === 'boolean') player.fractured = self.fractured;
  if (typeof self.alive === 'boolean') player.alive = self.alive;
  if (self.latchedTo === null || typeof self.latchedTo === 'string') {
    const latched = self.latchedTo ? sanitizeId(self.latchedTo) : '';
    player.latchedTo = latched || null;
  }
}

function serializePlayers(room) {
  return Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    species: p.species,
    skin: p.skin,
    growth: p.growth,
    x: p.x,
    y: p.y,
    z: p.z,
    vx: p.vx,
    vy: p.vy,
    vz: p.vz,
    heading: p.heading,
    lookYaw: p.lookYaw,
    speed: p.speed,
    gait: p.gait,
    action: p.action,
    hp: p.hp,
    maxHp: p.maxHp,
    bleed: p.bleed,
    fractured: p.fractured,
    alive: p.alive,
    latchedTo: p.latchedTo,
    lastSeen: p.lastSeen
  }));
}

function sanitizeEventPayload(fromId, raw, now) {
  if (!raw || typeof raw !== 'object' || typeof raw.kind !== 'string') return null;
  const kind = raw.kind.trim().slice(0, 32);
  if (!kind) return null;
  const ev = {
    from: fromId,
    kind,
    ts: clampNum(raw.ts, 0, 9e15, now)
  };
  if (typeof raw.targetId === 'string') ev.targetId = sanitizeId(raw.targetId);
  if (typeof raw.carcassId === 'string') ev.carcassId = sanitizeId(raw.carcassId);
  if (typeof raw.critterId === 'string') ev.critterId = sanitizeId(raw.critterId);
  if (typeof raw.species === 'string') ev.species = sanitizeSpecies(raw.species);
  if (typeof raw.callType === 'string') ev.callType = raw.callType.trim().slice(0, 24);
  if (typeof raw.action === 'string') ev.action = sanitizeAction(raw.action);
  if (raw.amount !== undefined) {
    const amount = clampNum(raw.amount, 0, 10000, null);
    if (amount !== null) ev.amount = amount;
  }
  if (raw.bleed !== undefined) {
    const bleed = clampNum(raw.bleed, 0, 100, null);
    if (bleed !== null) ev.bleed = bleed;
  }
  if (typeof raw.fracture === 'boolean') ev.fracture = raw.fracture;
  if (raw.growth !== undefined) {
    const growth = clampNum(raw.growth, 0.08, 1.2, null);
    if (growth !== null) ev.growth = growth;
  }
  if (raw.x !== undefined) {
    const x = clampNum(raw.x, -1000, 1000, null);
    if (x !== null) ev.x = x;
  }
  if (raw.y !== undefined) {
    const y = clampNum(raw.y, -1000, 1000, null);
    if (y !== null) ev.y = y;
  }
  if (raw.z !== undefined) {
    const z = clampNum(raw.z, -1000, 1000, null);
    if (z !== null) ev.z = z;
  }
  return ev;
}

function createRoomStore({ playerTtlMs = PLAYER_TTL_MS, roomTtlMs = ROOM_TTL_MS } = {}) {
  const rooms = new Map();

  function pruneRoom(code, now = Date.now()) {
    const room = rooms.get(code);
    if (!room) return null;

    for (const [pid, player] of room.players.entries()) {
      if (now - player.lastSeen > playerTtlMs) {
        room.players.delete(pid);
        room.rtcQueues.delete(pid);
      }
    }

    if (room.players.size === 0 || now - room.updatedAt > roomTtlMs) {
      rooms.delete(code);
      return null;
    }

    if (!room.players.has(room.hostId)) {
      const nextHost = room.players.keys().next().value;
      room.hostId = nextHost;
    }

    return room;
  }

  function pruneAll(now = Date.now()) {
    for (const code of Array.from(rooms.keys())) {
      pruneRoom(code, now);
    }
  }

  function createRoom(params = {}) {
    const {
      playerId,
      name,
      species,
      skin,
      growth,
      mpGrowthMult,
      respawnMode,
      botCount,
      stageCinematics,
      biomeSeed
    } = params && typeof params === 'object' ? params : {};

    const pid = sanitizeId(playerId);
    if (!pid) return { statusCode: 400, body: { ok: false, error: 'Missing playerId.' } };

    const now = Date.now();
    const roomCode = generateRoomCode(rooms);
    const defaultSeed = Math.floor(Math.random() * 99999) + 1;
    const settings = sanitizeSettings({
      mpGrowthMult,
      respawnMode,
      botCount,
      stageCinematics,
      biomeSeed: biomeSeed ?? defaultSeed
    });

    const players = new Map();
    players.set(
      pid,
      createPlayerRecord({
        id: pid,
        name: sanitizeName(name, 'Alpha'),
        color: PLAYER_COLORS[0],
        species,
        skin,
        growth,
        now
      })
    );

    const room = {
      roomCode,
      hostId: pid,
      status: 'lobby',
      settings,
      players,
      state: null,
      rtcQueues: new Map(),
      claimsQueue: [],
      updatedAt: now
    };
    rooms.set(roomCode, room);

    return {
      statusCode: 200,
      body: {
        ok: true,
        roomCode,
        hostId: room.hostId,
        status: room.status,
        settings: room.settings,
        players: serializePlayers(room),
        state: room.state
      }
    };
  }

  function joinRoom(params = {}) {
    const {
      roomCode,
      playerId,
      name,
      species,
      skin,
      growth,
      hp,
      maxHp,
      bleed,
      fractured,
      alive,
      x,
      y,
      z
    } = params && typeof params === 'object' ? params : {};

    const code = typeof roomCode === 'string' ? roomCode.trim().toUpperCase() : '';
    const pid = sanitizeId(playerId);
    if (code.length !== 4 || !pid) {
      return { statusCode: 400, body: { ok: false, error: 'Invalid room code or playerId.' } };
    }

    const now = Date.now();
    const room = pruneRoom(code, now);
    if (!room) {
      return { statusCode: 404, body: { ok: false, error: 'Room not found.' } };
    }

    const existing = room.players.get(pid);
    if (existing) {
      existing.name = sanitizeName(name, existing.name);
      applySelfPatch(existing, {
        species,
        skin,
        growth,
        x,
        y,
        z,
        hp,
        maxHp,
        bleed,
        fractured,
        alive
      });
      existing.lastSeen = now;
    } else {
      if (room.players.size >= MAX_PLAYERS) {
        return { statusCode: 409, body: { ok: false, error: 'Room is full.' } };
      }
      const player = createPlayerRecord({
        id: pid,
        name: sanitizeName(name, 'Survivor'),
        color: pickColor(room.players),
        species,
        skin,
        growth,
        now
      });
      applySelfPatch(player, {
        x,
        y,
        z,
        hp,
        maxHp,
        bleed,
        fractured,
        alive
      });
      room.players.set(pid, player);
    }
    room.updatedAt = now;

    return {
      statusCode: 200,
      body: {
        ok: true,
        roomCode: room.roomCode,
        hostId: room.hostId,
        status: room.status,
        settings: room.settings,
        players: serializePlayers(room),
        state: room.state
      }
    };
  }

  function leaveRoom(params = {}) {
    const { roomCode, playerId } = params && typeof params === 'object' ? params : {};
    const code = typeof roomCode === 'string' ? roomCode.trim().toUpperCase() : '';
    const pid = sanitizeId(playerId);
    const room = rooms.get(code);
    if (room && pid) {
      room.players.delete(pid);
      room.rtcQueues.delete(pid);
      room.updatedAt = Date.now();
      if (room.players.size === 0) {
        rooms.delete(code);
      } else if (room.hostId === pid) {
        room.hostId = room.players.keys().next().value;
      }
    }
    return { statusCode: 200, body: { ok: true } };
  }

  function startRoom(params = {}) {
    const { roomCode, playerId, settings } = params && typeof params === 'object' ? params : {};
    const code = typeof roomCode === 'string' ? roomCode.trim().toUpperCase() : '';
    const pid = sanitizeId(playerId);
    const now = Date.now();
    const room = pruneRoom(code, now);
    if (!room) {
      return { statusCode: 404, body: { ok: false, error: 'Room not found.' } };
    }
    if (room.hostId !== pid) {
      return { statusCode: 403, body: { ok: false, error: 'Only the host can start the ecosystem.' } };
    }

    if (settings && typeof settings === 'object') {
      room.settings = sanitizeSettings(settings, room.settings);
    }
    room.status = 'playing';
    room.state = null;
    room.claimsQueue = [];
    room.updatedAt = now;

    const host = room.players.get(pid);
    if (host) host.lastSeen = now;

    return {
      statusCode: 200,
      body: {
        ok: true,
        roomCode: room.roomCode,
        hostId: room.hostId,
        status: room.status,
        settings: room.settings,
        players: serializePlayers(room),
        state: room.state
      }
    };
  }

  function syncRoom(params = {}) {
    const {
      roomCode,
      playerId,
      name,
      rtcOut,
      settings,
      self,
      hostState,
      claim,
      eventsOut
    } = params && typeof params === 'object' ? params : {};

    const code = typeof roomCode === 'string' ? roomCode.trim().toUpperCase() : '';
    const pid = sanitizeId(playerId);
    if (code.length !== 4 || !pid) {
      return { statusCode: 400, body: { ok: false, error: 'Invalid room code or playerId.' } };
    }

    const now = Date.now();
    const room = pruneRoom(code, now);
    if (!room) {
      return { statusCode: 404, body: { ok: false, error: 'Room not found.' } };
    }

    let player = room.players.get(pid);
    if (!player) {
      if (room.players.size >= MAX_PLAYERS) {
        return { statusCode: 409, body: { ok: false, error: 'Room is full.' } };
      }
      player = createPlayerRecord({
        id: pid,
        name: sanitizeName(name, 'Survivor'),
        color: pickColor(room.players),
        now
      });
      room.players.set(pid, player);
    } else {
      if (name) player.name = sanitizeName(name, player.name);
      player.lastSeen = now;
    }

    applySelfPatch(player, self);

    if (Array.isArray(rtcOut)) {
      for (const sig of rtcOut.slice(0, 20)) {
        if (!sig || typeof sig !== 'object' || !sig.to || typeof sig.type !== 'string') continue;
        const sigType = sig.type.trim().slice(0, 24);
        if (!sigType) continue;
        const targetId = sanitizeId(sig.to);
        if (!targetId || !room.players.has(targetId)) continue;
        let q = room.rtcQueues.get(targetId);
        if (!q) {
          q = [];
          room.rtcQueues.set(targetId, q);
        }
        if (q.length < 60) {
          q.push({ from: pid, type: sigType, data: sig.data });
        }
      }
    }

    const isHost = room.hostId === pid;
    if (isHost) {
      if (settings && typeof settings === 'object' && room.status === 'lobby') {
        room.settings = sanitizeSettings(settings, room.settings);
      }
      if (hostState && typeof hostState === 'object' && !Array.isArray(hostState)) {
        room.state = hostState;
        if (hostState.returnToLobby === true) {
          room.status = 'lobby';
        }
      }
    } else {
      if (claim && typeof claim === 'object') {
        const sanitized = sanitizeEventPayload(pid, claim, now);
        if (sanitized && room.claimsQueue.length < 80) {
          room.claimsQueue.push(sanitized);
        }
      }
      if (Array.isArray(eventsOut)) {
        for (const rawEv of eventsOut.slice(0, 20)) {
          if (room.claimsQueue.length >= 80) break;
          const sanitized = sanitizeEventPayload(pid, rawEv, now);
          if (sanitized) room.claimsQueue.push(sanitized);
        }
      }
    }

    const rtcIn = room.rtcQueues.get(pid) || [];
    room.rtcQueues.set(pid, []);

    let claimsIn = [];
    if (isHost && room.claimsQueue.length > 0) {
      claimsIn = room.claimsQueue.splice(0, room.claimsQueue.length);
    }

    room.updatedAt = now;

    return {
      statusCode: 200,
      body: {
        ok: true,
        roomCode: room.roomCode,
        hostId: room.hostId,
        status: room.status,
        settings: room.settings,
        players: serializePlayers(room),
        state: room.state,
        rtcIn,
        claimsIn
      }
    };
  }

  return {
    get size() {
      return rooms.size;
    },
    pruneAll,
    createRoom,
    joinRoom,
    leaveRoom,
    startRoom,
    syncRoom
  };
}

function parseJsonObject(rawStr) {
  if (typeof rawStr !== 'string') {
    throw Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 });
  }
  if (Buffer.byteLength(rawStr, 'utf8') > MAX_BODY_BYTES) {
    throw Object.assign(new Error('Payload too large'), { statusCode: 413 });
  }
  if (rawStr.length === 0) return {};
  try {
    const parsed = JSON.parse(rawStr);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw Object.assign(new Error('JSON payload must be an object'), { statusCode: 400 });
    }
    return parsed;
  } catch (err) {
    if (err && err.statusCode) throw err;
    throw Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 });
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(parseJsonObject(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(payload);
}

function listMatchingFiles(dirPath, pattern) {
  try {
    if (!fs.existsSync(dirPath)) return [];
    return fs
      .readdirSync(dirPath)
      .filter((name) => pattern.test(name))
      .sort();
  } catch {
    return [];
  }
}

function listAvailableGlbModels(modelsDir) {
  return listMatchingFiles(modelsDir, /^[a-z0-9_-]+\.glb$/i);
}

function createServer(options = {}) {
  const store = options.store || createRoomStore();
  const indexPath = options.indexPath || path.join(__dirname, 'public', 'index.html');
  const indexHtml = fs.readFileSync(indexPath, 'utf8');
  const engineBundlePath = options.engineBundlePath || path.join(__dirname, 'public', 'build', 'tkc-engine.js');
  const speciesConfigPath = options.speciesConfigPath || path.join(__dirname, 'src', 'config', 'speciesConfig.js');
  const speciesConfigJs = fs.existsSync(speciesConfigPath) ? fs.readFileSync(speciesConfigPath, 'utf8') : '';
  const modelsDir = path.resolve(options.modelsDir || path.join(__dirname, 'assets', 'models'));
  const envDir = path.resolve(options.envDir || path.join(__dirname, 'assets', 'env'));
  const texturesDir = path.resolve(options.texturesDir || path.join(__dirname, 'assets', 'textures'));

  const cleanupTimer = setInterval(() => store.pruneAll(), 15_000);
  cleanupTimer.unref();

  const server = http.createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Invalid request URL.' });
    }
    const pathname = url.pathname;

    if (req.method === 'GET' && pathname === '/healthz') {
      return sendJson(res, 200, {
        ok: true,
        status: 'ok',
        game: GAME_TITLE,
        version: VERSION,
        rooms: store.size
      });
    }

    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache'
      });
      res.end(indexHtml);
      return;
    }

    if (req.method === 'GET' && pathname === '/build/tkc-engine.js') {
      if (fs.existsSync(engineBundlePath)) {
        const bundleBuf = fs.readFileSync(engineBundlePath);
        res.writeHead(200, {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Content-Length': String(bundleBuf.length),
          'Cache-Control': 'public, max-age=3600'
        });
        res.end(bundleBuf);
        return;
      }
      return sendJson(res, 404, { ok: false, error: 'Client engine bundle not built.' });
    }

    if (req.method === 'GET' && pathname === '/src/config/speciesConfig.js' && speciesConfigJs) {
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-cache'
      });
      res.end(speciesConfigJs);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/tkc/v1/assets') {
      return sendJson(res, 200, {
        ok: true,
        models: listAvailableGlbModels(modelsDir),
        envModels: listAvailableGlbModels(envDir),
        textures: listMatchingFiles(texturesDir, /^[a-z0-9_-]+\.(jpg|jpeg|png|webp)$/i)
      });
    }

    if (req.method === 'GET' && pathname.startsWith('/assets/models/')) {
      const requested = pathname.slice('/assets/models/'.length);
      if (/^[a-z0-9_-]+\.glb$/i.test(requested)) {
        const resolved = path.resolve(modelsDir, requested);
        if (resolved.startsWith(modelsDir + path.sep) && fs.existsSync(resolved)) {
          const glbBuf = fs.readFileSync(resolved);
          res.writeHead(200, {
            'Content-Type': 'model/gltf-binary',
            'Content-Length': String(glbBuf.length),
            'Cache-Control': 'public, max-age=604800'
          });
          res.end(glbBuf);
          return;
        }
      }
      return sendJson(res, 404, { ok: false, error: 'Model asset not found.' });
    }

    if (req.method === 'GET' && pathname.startsWith('/assets/env/')) {
      const requested = pathname.slice('/assets/env/'.length);
      if (/^[a-z0-9_-]+\.(glb|hdr)$/i.test(requested)) {
        const resolved = path.resolve(envDir, requested);
        if (resolved.startsWith(envDir + path.sep) && fs.existsSync(resolved)) {
          const envBuf = fs.readFileSync(resolved);
          const contentType = requested.toLowerCase().endsWith('.glb')
            ? 'model/gltf-binary'
            : 'application/octet-stream';
          res.writeHead(200, {
            'Content-Type': contentType,
            'Content-Length': String(envBuf.length),
            'Cache-Control': 'public, max-age=604800'
          });
          res.end(envBuf);
          return;
        }
      }
      return sendJson(res, 404, { ok: false, error: 'Environment asset not found.' });
    }

    if (req.method === 'GET' && pathname.startsWith('/assets/textures/')) {
      const requested = pathname.slice('/assets/textures/'.length);
      if (/^[a-z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(requested)) {
        const resolved = path.resolve(texturesDir, requested);
        if (resolved.startsWith(texturesDir + path.sep) && fs.existsSync(resolved)) {
          const texBuf = fs.readFileSync(resolved);
          const lower = requested.toLowerCase();
          const contentType = lower.endsWith('.png')
            ? 'image/png'
            : lower.endsWith('.webp')
              ? 'image/webp'
              : 'image/jpeg';
          res.writeHead(200, {
            'Content-Type': contentType,
            'Content-Length': String(texBuf.length),
            'Cache-Control': 'public, max-age=604800'
          });
          res.end(texBuf);
          return;
        }
      }
      return sendJson(res, 404, { ok: false, error: 'Texture asset not found.' });
    }

    const apiPrefix = pathname.startsWith('/api/tkc/v1/')
      ? '/api/tkc/v1'
      : pathname.startsWith('/api/atv-tag/v1/')
        ? '/api/atv-tag/v1'
        : pathname.startsWith('/wp-json/atv-tag/v1/')
          ? '/wp-json/atv-tag/v1'
          : null;

    if (apiPrefix && req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      });
      res.end();
      return;
    }

    if (apiPrefix && (req.method === 'POST' || (req.method === 'GET' && url.searchParams.has('payload')))) {
      const subPath = pathname.slice(apiPrefix.length);
      let body;
      try {
        body = req.method === 'GET'
          ? parseJsonObject(url.searchParams.get('payload') || '')
          : await readJsonBody(req);
      } catch (err) {
        return sendJson(res, err.statusCode || 400, { ok: false, error: err.message });
      }

      if (subPath === '/room/create') {
        const result = store.createRoom(body);
        return sendJson(res, result.statusCode, result.body);
      }
      if (subPath === '/room/join') {
        const result = store.joinRoom(body);
        return sendJson(res, result.statusCode, result.body);
      }
      if (subPath === '/room/leave') {
        const result = store.leaveRoom(body);
        return sendJson(res, result.statusCode, result.body);
      }
      if (subPath === '/room/start') {
        const result = store.startRoom(body);
        return sendJson(res, result.statusCode, result.body);
      }
      if (subPath === '/room/sync') {
        const result = store.syncRoom(body);
        return sendJson(res, result.statusCode, result.body);
      }
    }

    sendJson(res, 404, { ok: false, error: 'Not found.' });
  });

  server.on('close', () => clearInterval(cleanupTimer));
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  const server = createServer();
  server.listen(port, host, () => {
    console.log(`${GAME_TITLE} server v${VERSION} listening on http://${host}:${port}`);
  });
}

module.exports = {
  createServer,
  createRoomStore,
  sanitizeSettings,
  clampNum,
  applySelfPatch,
  sanitizeEventPayload
};
