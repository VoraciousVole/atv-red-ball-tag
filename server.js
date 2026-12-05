'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const VERSION = '1.4.8';
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PLAYER_COLORS = [
  '#38bdf8',
  '#f97316',
  '#22c55e',
  '#a855f7',
  '#eab308',
  '#ec4899',
  '#06b6d4',
  '#f43f5e'
];
const VALID_MAPS = new Set(['steel_mill', 'metro_city', 'pine_valley', 'timber_creek', 'desert_dunes', 'frozen_basin', 'iron_rail']);
const VALID_GAME_MODES = new Set(['deathmatch', 'koth', 'ctf']);
const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);
const VALID_DURATIONS = new Set([1, 3, 5, 10, 15]);
const VALID_TANKS = new Set(['abrams', 'goliath', 'rhino', 'mototank', 'hovertank', 'inferno', 'hornet']);
const VALID_GUN_MODS = new Set(['stock', 'hydra', 'mortar', 'siege', 'rail']);
const VALID_ENG_MODS = new Set(['stock', 'gyro', 'turbo', 'hover']);
const VALID_UTIL_MODS = new Set(['none', 'overdrive', 'mines', 'armor', 'cloak']);
const MAX_PLAYERS = 8;
const MAX_BODY_BYTES = 256 * 1024;
const PLAYER_TTL_MS = 20_000;
const ROOM_TTL_MS = 60 * 60 * 1000;

function sanitizeName(name, fallback = 'Rider') {
  const cleaned = String(name || '').trim().slice(0, 14);
  return cleaned || fallback;
}

function sanitizeId(id) {
  return String(id || '').trim().slice(0, 40);
}

function sanitizeTankClass(tc, fallback = 'abrams') {
  const s = String(tc || '').trim().toLowerCase();
  return VALID_TANKS.has(s) ? s : fallback;
}

function sanitizeMods(input, fallback = { gun: 'stock', engine: 'stock', utility: 'none' }) {
  const m = (input && typeof input === 'object') ? input : fallback;
  const g = String(m.gun || 'stock');
  const e = String(m.engine || 'stock');
  const u = String(m.utility || 'none');
  return {
    gun: VALID_GUN_MODS.has(g) ? g : 'stock',
    engine: VALID_ENG_MODS.has(e) ? e : 'stock',
    utility: VALID_UTIL_MODS.has(u) ? u : 'none'
  };
}

function sanitizeSettings(input = {}, base = {}) {
  const durationNum = Number(input.duration ?? base.duration ?? 5);
  const livesNum = Number(input.lives ?? base.lives ?? 3);
  const modBudgetNum = Number(input.modBudget ?? base.modBudget ?? 3);
  const botCountNum = Number(input.botCount ?? base.botCount ?? 3);
  const difficulty = String(input.difficulty ?? base.difficulty ?? 'medium');
  const map = String(input.map ?? base.map ?? 'steel_mill');
  const gameMode = String(input.gameMode ?? base.gameMode ?? 'deathmatch');

  return {
    duration: VALID_DURATIONS.has(durationNum) ? durationNum : 5,
    lives: Number.isFinite(livesNum) ? Math.max(1, Math.min(9, Math.round(livesNum))) : 3,
    modBudget: Number.isFinite(modBudgetNum) ? Math.max(0, Math.min(5, Math.round(modBudgetNum))) : 3,
    botCount: Number.isFinite(botCountNum) ? Math.max(0, Math.min(6, Math.round(botCountNum))) : 3,
    difficulty: VALID_DIFFICULTIES.has(difficulty) ? difficulty : 'medium',
    map: VALID_MAPS.has(map) ? map : 'steel_mill',
    gameMode: VALID_GAME_MODES.has(gameMode) ? gameMode : 'deathmatch'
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

function serializePlayers(room) {
  return Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    tankClass: p.tankClass || 'abrams',
    mods: p.mods || { gun: 'stock', engine: 'stock', utility: 'none' },
    x: p.x,
    y: p.y,
    z: p.z,
    vx: p.vx,
    vy: p.vy,
    vz: p.vz,
    heading: p.heading,
    speed: p.speed,
    tipped: p.tipped,
    holdTime: p.holdTime
  }));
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

  function createRoom({ playerId, name, duration, lives, modBudget, botCount, difficulty, map, tankClass, mods }) {
    const pid = sanitizeId(playerId);
    if (!pid) return { statusCode: 400, body: { ok: false, error: 'Missing playerId.' } };

    const now = Date.now();
    const roomCode = generateRoomCode(rooms);
    const settings = sanitizeSettings({ duration, lives, modBudget, botCount, difficulty, map });
    const players = new Map();
    players.set(pid, {
      id: pid,
      name: sanitizeName(name, 'Host'),
      color: PLAYER_COLORS[0],
      tankClass: sanitizeTankClass(tankClass),
      mods: sanitizeMods(mods),
      x: 0,
      y: 0,
      z: 72,
      vx: 0,
      vy: 0,
      vz: 0,
      heading: 0,
      speed: 0,
      tipped: false,
      holdTime: 0,
      lastSeen: now
    });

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
        players: serializePlayers(room)
      }
    };
  }

  function joinRoom({ roomCode, playerId, name, tankClass, mods }) {
    const code = String(roomCode || '').trim().toUpperCase();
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
      if (tankClass) existing.tankClass = sanitizeTankClass(tankClass, existing.tankClass);
      if (mods) existing.mods = sanitizeMods(mods, existing.mods);
      existing.lastSeen = now;
    } else {
      if (room.players.size >= MAX_PLAYERS) {
        return { statusCode: 409, body: { ok: false, error: 'Room is full.' } };
      }
      room.players.set(pid, {
        id: pid,
        name: sanitizeName(name, 'Rider'),
        color: pickColor(room.players),
        tankClass: sanitizeTankClass(tankClass),
        mods: sanitizeMods(mods),
        x: 0,
        y: 0,
        z: 72,
        vx: 0,
        vy: 0,
        vz: 0,
        heading: 0,
        speed: 0,
        tipped: false,
        holdTime: 0,
        lastSeen: now
      });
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
        players: serializePlayers(room)
      }
    };
  }

  function leaveRoom({ roomCode, playerId }) {
    const code = String(roomCode || '').trim().toUpperCase();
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

  function startRoom({ roomCode, playerId, settings }) {
    const code = String(roomCode || '').trim().toUpperCase();
    const pid = sanitizeId(playerId);
    const now = Date.now();
    const room = pruneRoom(code, now);
    if (!room) {
      return { statusCode: 404, body: { ok: false, error: 'Room not found.' } };
    }
    if (room.hostId !== pid) {
      return { statusCode: 403, body: { ok: false, error: 'Only the host can start the match.' } };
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
        players: serializePlayers(room)
      }
    };
  }

  function syncRoom({ roomCode, playerId, name, tankClass, mods, rtcOut, settings, self, hostState, claim }) {
    const code = String(roomCode || '').trim().toUpperCase();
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
      player = {
        id: pid,
        name: sanitizeName(name, 'Rider'),
        color: pickColor(room.players),
        tankClass: sanitizeTankClass(tankClass),
        mods: sanitizeMods(mods),
        x: 0,
        y: 0,
        z: 72,
        vx: 0,
        vy: 0,
        vz: 0,
        heading: 0,
        speed: 0,
        tipped: false,
        holdTime: 0,
        lastSeen: now
      };
      room.players.set(pid, player);
    } else {
      if (name) player.name = sanitizeName(name, player.name);
      if (tankClass) player.tankClass = sanitizeTankClass(tankClass, player.tankClass);
      if (mods) player.mods = sanitizeMods(mods, player.mods);
      player.lastSeen = now;
    }

    if (self && typeof self === 'object') {
      if (typeof self.x === 'number') player.x = self.x;
      if (typeof self.y === 'number') player.y = self.y;
      if (typeof self.z === 'number') player.z = self.z;
      if (typeof self.vx === 'number') player.vx = self.vx;
      if (typeof self.vy === 'number') player.vy = self.vy;
      if (typeof self.vz === 'number') player.vz = self.vz;
      if (typeof self.heading === 'number') player.heading = self.heading;
      if (typeof self.speed === 'number') player.speed = self.speed;
      if (typeof self.tipped === 'boolean') player.tipped = self.tipped;
    }

    if (Array.isArray(rtcOut)) {
      for (const sig of rtcOut.slice(0, 20)) {
        if (!sig || !sig.to || !sig.type) continue;
        const targetId = sanitizeId(sig.to);
        if (!room.players.has(targetId)) continue;
        let q = room.rtcQueues.get(targetId);
        if (!q) {
          q = [];
          room.rtcQueues.set(targetId, q);
        }
        if (q.length < 60) {
          q.push({ from: pid, type: sig.type, data: sig.data });
        }
      }
    }

    const isHost = room.hostId === pid;
    if (isHost) {
      if (settings && typeof settings === 'object' && room.status === 'lobby') {
        room.settings = sanitizeSettings(settings, room.settings);
      }
      if (hostState && typeof hostState === 'object') {
        room.state = hostState;
        if (hostState.holdTimes && typeof hostState.holdTimes === 'object') {
          for (const [id, ht] of Object.entries(hostState.holdTimes)) {
            const target = room.players.get(id);
            if (target && typeof ht === 'number') target.holdTime = ht;
          }
        }
        if (hostState.matchEnded || (typeof hostState.timeRemaining === 'number' && hostState.timeRemaining <= 0)) {
          room.status = 'lobby';
        }
      }
    } else if (claim && typeof claim === 'object' && typeof claim.kind === 'string') {
      if (room.claimsQueue.length < 40) {
        room.claimsQueue.push({
          from: pid,
          kind: claim.kind,
          ts: typeof claim.ts === 'number' ? claim.ts : now
        });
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
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(payload);
}

const STATIC_MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.hdr': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav'
};

function createServer(options = {}) {
  const store = options.store || createRoomStore();
  const indexPath = options.indexPath || path.join(__dirname, 'public', 'index.html');
  const publicDir = path.resolve(options.publicDir || path.dirname(indexPath));
  const indexHtml = fs.readFileSync(indexPath, 'utf8');

  const cleanupTimer = setInterval(() => store.pruneAll(), 15_000);
  cleanupTimer.unref();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    if (req.method === 'GET' && pathname === '/healthz') {
      return sendJson(res, 200, {
        ok: true,
        status: 'ok',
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

    if (req.method === 'GET' && !pathname.startsWith('/api/') && !pathname.startsWith('/wp-json/')) {
      let decodedPath;
      try {
        decodedPath = decodeURIComponent(pathname);
      } catch {
        return sendJson(res, 400, { ok: false, error: 'Bad request path.' });
      }
      const relPath = decodedPath.replace(/^\/+/, '');
      const fullPath = path.resolve(publicDir, relPath);
      if (fullPath.startsWith(publicDir + path.sep) && fs.existsSync(fullPath)) {
        const stat = fs.statSync(fullPath);
        if (stat.isFile()) {
          const ext = path.extname(fullPath).toLowerCase();
          const contentType = STATIC_MIME_TYPES[ext] || 'application/octet-stream';
          res.writeHead(200, {
            'Content-Type': contentType,
            'Cache-Control': 'no-cache'
          });
          fs.createReadStream(fullPath).pipe(res);
          return;
        }
      }
    }

    const apiPrefix = pathname.startsWith('/api/atv-tag/v1/')
      ? '/api/atv-tag/v1'
      : pathname.startsWith('/wp-json/atv-tag/v1/')
        ? '/wp-json/atv-tag/v1'
        : null;

    if (apiPrefix && req.method === 'POST') {
      const subPath = pathname.slice(apiPrefix.length);
      let body;
      try {
        body = await readJsonBody(req);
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
    console.log(`ATV Red Ball Tag server listening on http://${host}:${port}`);
  });
}

module.exports = { createServer, createRoomStore };
