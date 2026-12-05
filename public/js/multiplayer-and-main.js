'use strict';

// WebRTC + HTTP room sync, match lifecycle, scene init, animation loop, and lobby UI

async function apiPost(path, body) {
  const res = await fetch(WP_CFG.restUrl + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': WP_CFG.nonce || '' },
    body: JSON.stringify(body)
  });
  return res.json();
}

function closeAllPeers() {
  Object.values(mp.peers).forEach((p) => { try { p.pc.close(); } catch (e) {} });
  mp.peers = {}; mp.usingP2P = false;
}

function ensurePeer(peerId, initiator) {
  if (mp.peers[peerId]) return mp.peers[peerId];
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  const entry = { pc, dc: null, open: false };
  mp.peers[peerId] = entry;

  const wireDC = (dc) => {
    entry.dc = dc;
    dc.onopen = () => { entry.open = true; mp.usingP2P = true; };
    dc.onclose = () => { entry.open = false; mp.usingP2P = Object.values(mp.peers).some((p) => p.open); };
    dc.onmessage = (ev) => {
      try { handleP2PMessage(peerId, JSON.parse(ev.data)); } catch (e) {}
    };
  };

  pc.onicecandidate = (ev) => {
    if (ev.candidate) mp.rtcOutQueue.push({ to: peerId, type: 'ice', data: ev.candidate });
  };
  pc.ondatachannel = (ev) => wireDC(ev.channel);

  if (initiator) {
    wireDC(pc.createDataChannel('atv', { ordered: false, maxRetransmits: 0 }));
    pc.createOffer().then((offer) => pc.setLocalDescription(offer)).then(() => {
      mp.rtcOutQueue.push({ to: peerId, type: 'offer', data: pc.localDescription });
    }).catch(() => {});
  }
  return entry;
}

async function handleRtcSignals(list) {
  for (const sig of list) {
    if (!sig || !sig.from) continue;
    const entry = ensurePeer(sig.from, false);
    try {
      if (sig.type === 'offer') {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(sig.data));
        const ans = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(ans);
        mp.rtcOutQueue.push({ to: sig.from, type: 'answer', data: entry.pc.localDescription });
      } else if (sig.type === 'answer') {
        if (entry.pc.signalingState === 'have-local-offer') {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(sig.data));
        }
      } else if (sig.type === 'ice' && sig.data) {
        await entry.pc.addIceCandidate(new RTCIceCandidate(sig.data));
      }
    } catch (e) {}
  }
}

function sendFireEvent(weaponType, aimYaw) {
  if (!mp.active || !matchActive) return;
  const yawVal = (typeof aimYaw === 'number') ? +aimYaw.toFixed(3) : undefined;
  const payload = JSON.stringify({ t: 'fire', from: mp.playerId, w: weaponType || 'standard', yaw: yawVal });
  if (mp.isHost) {
    Object.values(mp.peers).forEach((p) => { if (p.open && p.dc) try { p.dc.send(payload); } catch (e) {} });
  } else {
    const hostPeer = mp.peers[mp.hostId];
    if (hostPeer && hostPeer.open && hostPeer.dc) {
      try { hostPeer.dc.send(payload); } catch (e) {}
    } else {
      mp.pendingClaim = {
        kind: 'fire:' + (weaponType || 'standard') + (yawVal !== undefined ? ':' + yawVal : ''),
        ts: Date.now()
      };
      syncRoomOnce();
    }
  }
}

function sendUtilityEvent(uType) {
  if (!mp.active || !matchActive) return;
  const payload = JSON.stringify({ t: 'util', from: mp.playerId, u: uType || 'stock' });
  if (mp.isHost) {
    Object.values(mp.peers).forEach((p) => { if (p.open && p.dc) try { p.dc.send(payload); } catch (e) {} });
  } else {
    const hostPeer = mp.peers[mp.hostId];
    if (hostPeer && hostPeer.open && hostPeer.dc) {
      try { hostPeer.dc.send(payload); } catch (e) {}
    } else {
      mp.pendingClaim = { kind: 'util:' + (uType || 'stock'), ts: Date.now() };
      syncRoomOnce();
    }
  }
}

function processGuestClaim(fromId, kind) {
  if (!mp.isHost || !matchActive) return;
  const guest = atvs.find((x) => x.id === fromId);
  if (!guest) return;
  if (typeof kind === 'string' && kind.startsWith('fire:')) {
    const parts = kind.split(':');
    const wType = parts[1] || 'standard';
    const parsedYaw = parts[2] !== undefined ? parseFloat(parts[2]) : NaN;
    const aimYaw = Number.isFinite(parsedYaw) ? parsedYaw : undefined;
    if (typeof fireVehicleWeapon === 'function') fireVehicleWeapon(guest, true, wType, aimYaw);
    const payload = JSON.stringify({ t: 'fire', from: fromId, w: wType, yaw: aimYaw });
    Object.entries(mp.peers).forEach(([pid, p]) => {
      if (pid !== fromId && p.open && p.dc) try { p.dc.send(payload); } catch (e) {}
    });
    return;
  }
  if (typeof kind === 'string' && kind.startsWith('util:')) {
    if (typeof activateVehicleUtility === 'function') activateVehicleUtility(guest, true);
    const payload = JSON.stringify({ t: 'util', from: fromId, u: kind.slice(5) || 'stock' });
    Object.entries(mp.peers).forEach(([pid, p]) => {
      if (pid !== fromId && p.open && p.dc) try { p.dc.send(payload); } catch (e) {}
    });
    return;
  }
  if (kind === 'drop') {
    if (ballCarrier && ballCarrier.id === fromId) {
      dropBallFromCarrier(ballCarrier, true);
      sendP2PTick();
    }
    return;
  }
}

function sendCaptureClaim(kind) {
  if (!mp.active || mp.isHost || !matchActive) return;
  const now = performance.now();
  if (kind !== 'drop' && now - mp.lastClaimAt < 180) return;
  mp.lastClaimAt = now;
  mp.pendingClaim = { kind, ts: Date.now() };
  const hostPeer = mp.peers[mp.hostId];
  if (hostPeer && hostPeer.open && hostPeer.dc) {
    try { hostPeer.dc.send(JSON.stringify({ t: 'claim', kind })); } catch (e) {}
  } else {
    syncRoomOnce();
  }
}

function handleP2PMessage(fromId, msg) {
  if (!matchActive) return;
  if (mp.isHost && msg.t === 'self') {
    const a = atvs.find((x) => x.id === fromId);
    if (a && a.isRemote) a.applyNetSnapshot(msg.d);
  } else if (mp.isHost && msg.t === 'claim') {
    processGuestClaim(fromId, msg.kind);
  } else if (msg.t === 'fire') {
    const shooterId = msg.from || fromId;
    const shooter = atvs.find((x) => x.id === shooterId);
    const aimYaw = (typeof msg.yaw === 'number') ? msg.yaw : undefined;
    if (shooter && shooter !== playerATV && typeof fireVehicleWeapon === 'function') {
      fireVehicleWeapon(shooter, true, msg.w || 'standard', aimYaw);
    }
    if (mp.isHost) {
      const fwd = JSON.stringify({ t: 'fire', from: shooterId, w: msg.w || 'standard', yaw: aimYaw });
      Object.entries(mp.peers).forEach(([pid, p]) => {
        if (pid !== fromId && p.open && p.dc) try { p.dc.send(fwd); } catch (e) {}
      });
    }
  } else if (msg.t === 'util') {
    const actorId = msg.from || fromId;
    const actor = atvs.find((x) => x.id === actorId);
    if (actor && actor !== playerATV && typeof activateVehicleUtility === 'function') {
      activateVehicleUtility(actor, true);
    }
    if (mp.isHost) {
      const fwd = JSON.stringify({ t: 'util', from: actorId, u: msg.u || 'stock' });
      Object.entries(mp.peers).forEach(([pid, p]) => {
        if (pid !== fromId && p.open && p.dc) try { p.dc.send(fwd); } catch (e) {}
      });
    }
  } else if (!mp.isHost && msg.t === 'world') {
    applyHostSnapshot(msg.d);
  }
}

function buildHostSnapshot() {
  const holdTimes = {};
  const bots = [];
  const players = {};
  atvs.forEach((a) => {
    holdTimes[a.id] = Number(a.kills || 0);
    const snap = {
      id: a.id, name: a.name, color: a.color,
      tankClass: a.tankClass || 'abrams',
      mods: a.mods || { gun: 'stock', engine: 'stock', utility: 'stock' },
      x: +a.pos.x.toFixed(2), y: +a.pos.y.toFixed(2), z: +a.pos.z.toFixed(2),
      vx: +a.vel.x.toFixed(2), vy: +a.vel.y.toFixed(2), vz: +a.vel.z.toFixed(2),
      heading: +a.heading.toFixed(3), turretYaw: +(a.turretYaw || 0).toFixed(3), speed: +a.speed.toFixed(2), tipped: a.tipped,
      hp: Math.round(a.hp), lives: a.lives, kills: a.kills, alive: a.alive,
      team: a.team || '', modeScore: +(a.modeScore || 0).toFixed(1),
      respawnTimer: +a.respawnTimer.toFixed(2),
      spawnShieldTimer: +a.spawnShieldTimer.toFixed(2),
      shieldBoostTimer: +a.shieldBoostTimer.toFixed(2),
      cloakTimer: +(a.cloakTimer || 0).toFixed(2),
      overdriveTimer: +(a.overdriveTimer || 0).toFixed(2),
      weaponType: a.weaponType || 'standard',
      weaponAmmo: a.weaponAmmo || 0
    };
    if (a.id.startsWith('bot_')) bots.push(snap);
    else players[a.id] = snap;
  });
  const modeSnap = { type: modeState.type };
  if (modeState.type === 'koth') {
    modeSnap.koth = { x: +modeState.koth.x.toFixed(1), z: +modeState.koth.z.toFixed(1), y: +modeState.koth.y.toFixed(1), h: modeState.koth.holderId, c: modeState.koth.contested };
  } else if (modeState.type === 'ctf') {
    modeSnap.ctf = {
      sb: modeState.ctf.scores.blue, sr: modeState.ctf.scores.red,
      fb: { x: +modeState.ctf.flags.blue.x.toFixed(1), z: +modeState.ctf.flags.blue.z.toFixed(1), c: modeState.ctf.flags.blue.carrierId, b: modeState.ctf.flags.blue.atBase },
      fr: { x: +modeState.ctf.flags.red.x.toFixed(1), z: +modeState.ctf.flags.red.z.toFixed(1), c: modeState.ctf.flags.red.carrierId, b: modeState.ctf.flags.red.atBase }
    };
  }
  return {
    timeRemaining: +timeRemaining.toFixed(2),
    bots,
    players,
    holdTimes,
    mode: modeSnap,
    brokenIds: destructibles.filter((d) => !d.intact).map((d) => d.id),
    bays: repairBays.map((b) => ({ id: b.id, c: Math.round(b.charge), cd: +b.cooldown.toFixed(1) }))
  };
}

function applyHostSnapshot(s) {
  if (!s) return;
  if (typeof s.timeRemaining === 'number') timeRemaining = s.timeRemaining;
  if (s.mode) {
    if (s.mode.koth && modeState.type === 'koth') {
      modeState.koth.x = s.mode.koth.x; modeState.koth.z = s.mode.koth.z; modeState.koth.y = s.mode.koth.y;
      modeState.koth.holderId = s.mode.koth.h || ''; modeState.koth.contested = !!s.mode.koth.c;
    } else if (s.mode.ctf && modeState.type === 'ctf') {
      modeState.ctf.scores.blue = s.mode.ctf.sb || 0;
      modeState.ctf.scores.red = s.mode.ctf.sr || 0;
      if (s.mode.ctf.fb) {
        const fb = modeState.ctf.flags.blue;
        fb.x = s.mode.ctf.fb.x; fb.z = s.mode.ctf.fb.z; fb.y = getTerrainHeight(fb.x, fb.z);
        fb.carrierId = s.mode.ctf.fb.c || ''; fb.atBase = !!s.mode.ctf.fb.b;
      }
      if (s.mode.ctf.fr) {
        const fr = modeState.ctf.flags.red;
        fr.x = s.mode.ctf.fr.x; fr.z = s.mode.ctf.fr.z; fr.y = getTerrainHeight(fr.x, fr.z);
        fr.carrierId = s.mode.ctf.fr.c || ''; fr.atBase = !!s.mode.ctf.fr.b;
      }
    }
  }
  if (Array.isArray(s.brokenIds)) {
    for (let i = 0; i < destructibles.length; i++) {
      const d = destructibles[i];
      if (d.intact && s.brokenIds.indexOf(d.id) !== -1) {
        if (typeof damageDestructible === 'function') damageDestructible(d, 9999, null);
        else { d.intact = false; if (d.mesh) d.mesh.visible = false; }
      }
    }
  }
  if (Array.isArray(s.bays)) {
    for (let i = 0; i < s.bays.length; i++) {
      const bi = s.bays[i];
      const bay = repairBays.find((x) => x.id === bi.id);
      if (bay) {
        if (typeof bi.c === 'number') bay.charge = bi.c;
        if (typeof bi.cd === 'number') bay.cooldown = bi.cd;
      }
    }
  }
  if (Array.isArray(s.bots)) {
    s.bots.forEach((b) => {
      let a = atvs.find((x) => x.id === b.id);
      if (!a) {
        a = new ATV({ id: b.id, name: b.name, color: b.color, hexColor: parseInt(b.color.replace('#', ''), 16), isPlayer: false, isRemote: true, startX: b.x, startZ: b.z, tankClass: b.tankClass, mods: b.mods, team: b.team });
        atvs.push(a);
      }
      a.applyNetSnapshot(b);
      if (typeof b.cloakTimer === 'number') a.cloakTimer = b.cloakTimer;
      if (typeof b.overdriveTimer === 'number') a.overdriveTimer = b.overdriveTimer;
    });
  }
  if (s.players) {
    Object.values(s.players).forEach((p) => {
      const a = atvs.find((x) => x.id === p.id);
      if (a) {
        if (a.isRemote) {
          a.applyNetSnapshot(p);
          if (typeof p.cloakTimer === 'number') a.cloakTimer = p.cloakTimer;
          if (typeof p.overdriveTimer === 'number') a.overdriveTimer = p.overdriveTimer;
        } else {
          if (typeof p.hp === 'number') a.hp = p.hp;
          if (typeof p.lives === 'number') a.lives = p.lives;
          if (typeof p.kills === 'number') a.kills = p.kills;
          if (typeof p.modeScore === 'number') a.modeScore = p.modeScore;
          if (typeof p.team === 'string') a.team = p.team;
          if (typeof p.alive === 'boolean') a.alive = p.alive;
          if (typeof p.respawnTimer === 'number') a.respawnTimer = p.respawnTimer;
          if (typeof p.spawnShieldTimer === 'number') a.spawnShieldTimer = p.spawnShieldTimer;
          if (typeof p.shieldBoostTimer === 'number') a.shieldBoostTimer = p.shieldBoostTimer;
          if (typeof p.weaponType === 'string') a.weaponType = p.weaponType;
          if (typeof p.weaponAmmo === 'number') a.weaponAmmo = p.weaponAmmo;
          a.group.visible = a.alive && a.respawnTimer <= 0;
          if (typeof updateHealthBarSprite === 'function') updateHealthBarSprite(a);
        }
      }
    });
  }
  if ((s.matchEnded || (typeof s.timeRemaining === 'number' && s.timeRemaining <= 0)) && matchActive) {
    timeRemaining = 0;
    updateHUD();
    endMatch();
  }
}

function sendP2PTick() {
  if (!mp.active || !matchActive) return;
  if (mp.isHost) {
    const payload = JSON.stringify({ t: 'world', d: buildHostSnapshot() });
    Object.values(mp.peers).forEach((p) => { if (p.open && p.dc) try { p.dc.send(payload); } catch (e) {} });
  } else if (playerATV) {
    const hostPeer = mp.peers[mp.hostId];
    if (hostPeer && hostPeer.open && hostPeer.dc) {
      const d = { x: +playerATV.pos.x.toFixed(2), y: +playerATV.pos.y.toFixed(2), z: +playerATV.pos.z.toFixed(2), vx: +playerATV.vel.x.toFixed(2), vy: +playerATV.vel.y.toFixed(2), vz: +playerATV.vel.z.toFixed(2), heading: +playerATV.heading.toFixed(3), turretYaw: +(playerATV.turretYaw || 0).toFixed(3), speed: +playerATV.speed.toFixed(2), tipped: playerATV.tipped };
      try { hostPeer.dc.send(JSON.stringify({ t: 'self', d })); } catch (e) {}
    }
  }
}

async function syncRoomOnce() {
  if (!mp.active || !mp.roomCode) return;
  const body = { roomCode: mp.roomCode, playerId: mp.playerId, name: config.playerName, tankClass: config.tankClass, mods: config.mods };
  if (mp.rtcOutQueue.length) { body.rtcOut = mp.rtcOutQueue.splice(0, 20); }
  if (mp.isHost && !matchActive) {
    body.settings = { duration: config.durationMinutes, lives: config.lives, modBudget: config.modBudget, botCount: config.botCount, difficulty: config.difficulty, map: config.map, gameMode: config.gameMode };
  }
  if (matchActive && playerATV) {
    body.self = { x: playerATV.pos.x, y: playerATV.pos.y, z: playerATV.pos.z, vx: playerATV.vel.x, vy: playerATV.vel.y, vz: playerATV.vel.z, heading: playerATV.heading, turretYaw: +(playerATV.turretYaw || 0).toFixed(3), speed: playerATV.speed, tipped: playerATV.tipped };
    if (mp.isHost) body.hostState = buildHostSnapshot();
    else if (mp.pendingClaim) { body.claim = mp.pendingClaim; mp.pendingClaim = null; }
  }
  try {
    const data = await apiPost('/room/sync', body);
    if (!data || !data.ok) return;
    mp.hostId = data.hostId;
    mp.isHost = (data.hostId === mp.playerId);
    mp.players = data.players || [];
    if (data.rtcIn && data.rtcIn.length) handleRtcSignals(data.rtcIn);
    if (mp.isHost && Array.isArray(data.claimsIn) && data.claimsIn.length) {
      data.claimsIn.forEach((c) => processGuestClaim(c.from, c.kind));
    }

    if (!mp.isHost && mp.hostId && !mp.peers[mp.hostId]) {
      ensurePeer(mp.hostId, true);
    }

    if (data.settings && !mp.isHost) {
      config.durationMinutes = data.settings.duration || 5;
      config.lives = data.settings.lives || 3;
      if (typeof data.settings.modBudget === 'number' && data.settings.modBudget !== config.modBudget) {
        config.modBudget = data.settings.modBudget;
        if (typeof syncBudgetUI === 'function') syncBudgetUI();
      }
      config.botCount = data.settings.botCount ?? 2;
      config.difficulty = data.settings.difficulty || 'medium';
      if (data.settings.map && data.settings.map !== currentMapId) {
        loadMap(data.settings.map);
        syncMapPills(data.settings.map);
      }
      if (data.settings.gameMode) {
        config.gameMode = data.settings.gameMode;
        document.querySelectorAll('#game-mode-group .select-pill').forEach((b) => b.classList.toggle('active', b.dataset.gmode === config.gameMode));
      }
    }

    renderMpRoster();

    if (data.status === 'playing' && !matchActive) {
      launchMultiplayerArena(data.settings || {});
    } else if (matchActive && data.status === 'playing') {
      mp.players.forEach((p) => {
        if (p.id === mp.playerId) return;
        const peerOpen = mp.peers[p.id] && mp.peers[p.id].open;
        if (peerOpen) return;
        let a = atvs.find((x) => x.id === p.id);
        if (!a) {
          a = new ATV({
            id: p.id, name: p.name, color: p.color, hexColor: parseInt(p.color.replace('#', ''), 16),
            isPlayer: false, isRemote: true, startX: p.x || 0, startZ: p.z || 72,
            tankClass: p.tankClass || 'abrams', mods: p.mods || null
          });
          atvs.push(a);
        }
        a.applyNetSnapshot(p);
        if (!mp.isHost && typeof p.holdTime === 'number') a.holdTime = p.holdTime;
      });
      const hostPeerOpen = mp.peers[mp.hostId] && mp.peers[mp.hostId].open;
      if (!mp.isHost && !hostPeerOpen && data.state) applyHostSnapshot(data.state);
    } else if (matchActive && data.status !== 'playing' && !mp.isHost) {
      mp.players.forEach((p) => {
        const a = atvs.find((x) => x.id === p.id);
        if (a && typeof p.holdTime === 'number') a.holdTime = p.holdTime;
      });
      if (data.state) applyHostSnapshot(data.state);
      if (matchActive) {
        timeRemaining = 0;
        updateHUD();
        endMatch();
      }
    }
  } catch (e) {}
}

function startSyncLoops() {
  stopSyncLoops();
  mp.syncTimer = setInterval(syncRoomOnce, mp.usingP2P ? 450 : 120);
  mp.p2pTimer = setInterval(sendP2PTick, 33);
}

function stopSyncLoops() {
  if (mp.syncTimer) { clearInterval(mp.syncTimer); mp.syncTimer = null; }
  if (mp.p2pTimer) { clearInterval(mp.p2pTimer); mp.p2pTimer = null; }
}

function renderMpRoster() {
  const rEl = document.getElementById('mp-roster');
  rEl.innerHTML = mp.players.map((p) => `
    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950/85 border border-white/15">
      <span class="w-2 h-2 rounded-full" style="background:${p.color}"></span>
      <span class="font-semibold text-white">${p.name}</span>
      <span class="text-[9px] font-wdl text-amber-300 uppercase">[${p.tankClass || 'abrams'}]</span>
      ${p.id === mp.hostId ? '<span class="text-[9px] font-wdl text-sky-300">HOST</span>' : ''}
    </span>`).join('');
  document.getElementById('mp-role-badge').textContent = mp.isHost ? 'HOST' : 'GUEST';
  document.getElementById('mp-wait-note').classList.toggle('hidden', mp.isHost);
  const sb = document.getElementById('start-match-btn');
  if (config.mode === 'mp' && mp.active) {
    sb.disabled = !mp.isHost;
    sb.style.opacity = mp.isHost ? '1' : '0.45';
    sb.textContent = mp.isHost ? 'START MULTIPLAYER MATCH' : 'WAITING FOR HOST...';
  }
}

function clearATVs() {
  atvs.forEach((a) => {
    if (typeof a.dispose === 'function') a.dispose();
    scene.remove(a.group);
  });
  atvs.length = 0; playerATV = null; ballCarrier = null;
}

const BOT_TANK_ROSTER = ['goliath', 'rhino', 'hovertank', 'inferno', 'hornet', 'mototank'];
const BOT_UTILITY_ROSTER = ['overdrive', 'mines', 'armor', 'cloak'];

function pickBotMods(index, budget) {
  const b = Math.max(0, budget || 0);
  if (b <= 0) return { gun: 'stock', engine: 'stock', utility: 'none' };
  const utilChoices = BOT_UTILITY_ROSTER.filter((u) => ((TANK_MODS.utility[u] && TANK_MODS.utility[u].cost) || 0) <= b);
  const utility = utilChoices.length ? utilChoices[index % utilChoices.length] : 'none';
  return { gun: 'stock', engine: 'stock', utility };
}

function startSoloMatch() {
  sound.init(); clearATVs();
  if (typeof clearCombatEntities === 'function') clearCombatEntities();
  config.playerName = document.getElementById('player-name-input').value.trim() || 'Player 1';
  if (currentMapId !== config.map) loadMap(config.map);
  timeRemaining = config.durationMinutes * 60; stealImmunityTimer = 0;
  const gMode = config.gameMode || 'deathmatch';
  document.getElementById('hud-diff-tag').textContent = DIFFICULTY_CONFIG[config.difficulty].label;
  if (typeof spawnModeObjectives === 'function') spawnModeObjectives(gMode);
  const total = 1 + config.botCount;
  for (let i = 0; i < total; i++) {
    const isCtf = gMode === 'ctf';
    const team = isCtf ? (i % 2 === 0 ? 'blue' : 'red') : '';
    let sx, sz;
    if (isCtf) {
      const base = modeState.ctf.bases[team];
      const off = (Math.floor(i / 2) - 0.5) * 14;
      sx = base.x + off;
      sz = base.z + (team === 'blue' ? 12 : -12);
    } else {
      const ang = (i / total) * Math.PI * 2;
      sx = Math.sin(ang) * 72; sz = Math.cos(ang) * 72;
      if (currentMapId === 'metro_city' && typeof findClearArenaSpot === 'function') {
        const clr = findClearArenaSpot(sx, sz); sx = clr.x; sz = clr.z;
      }
    }
    const teamCol = team === 'blue' ? '#38bdf8' : '#ef4444';
    const teamHex = team === 'blue' ? 0x0284c7 : 0xdc2626;
    if (i === 0) {
      playerATV = new ATV({ id: 'solo_player', name: config.playerName, color: isCtf ? teamCol : '#38bdf8', hexColor: isCtf ? teamHex : 0x0284c7, isPlayer: true, isRemote: false, startX: sx, startZ: sz, tankClass: config.tankClass, mods: config.mods, team });
      atvs.push(playerATV);
    } else {
      const prof = BOT_PROFILES[(i - 1) % BOT_PROFILES.length];
      const botClass = BOT_TANK_ROSTER[(i - 1) % BOT_TANK_ROSTER.length];
      const botMods = pickBotMods(i - 1, config.modBudget);
      atvs.push(new ATV({ id: 'bot_' + i, name: prof.name, color: isCtf ? teamCol : prof.color, hexColor: isCtf ? teamHex : prof.hex, isPlayer: false, isRemote: false, startX: sx, startZ: sz, tankClass: botClass, mods: botMods, team }));
    }
  }
  if (redBall) { redBall.group.visible = false; redBall.shadow.visible = false; }
  if (typeof spawnArenaPickups === 'function') spawnArenaPickups();
  if (typeof spawnArenaBarrels === 'function') spawnArenaBarrels();
  if (typeof spawnArenaSmashables === 'function') spawnArenaSmashables();
  if (typeof spawnArenaChokepoints === 'function') spawnArenaChokepoints();
  introCamTimer = 1.45; finalSlowMoTimer = 0; hitStopTimer = 0; hitStopCooldown = 0; cameraFovKick = 0;
  if (typeof sound !== 'undefined' && sound.preloadVoiceLines) {
    sound.preloadVoiceLines(['match_start', 'first_blood', 'double_wreck', 'rampage', 'heavy_crush', 'rear_shred', 'knockout', 'times_up', 'slag_surge', 'overcharge_drop', 'overcharge_claimed', 'thirty_seconds', 'pit_stop', 'train_watch', 'crater']);
  }
  if (typeof sound !== 'undefined' && sound.startMusic) sound.startMusic();
  if (typeof triggerAnnouncer === 'function') {
    const modeSub = gMode === 'koth' ? 'HOLD THE HILL TO 60 PTS!' : (gMode === 'ctf' ? 'CAPTURE THE ENEMY FLAG — FIRST TO 3!' : 'CRUSH OR BE CRUSHED!');
    const mapLabel = (document.querySelector('#map-group .select-pill.active')?.dataset.label || currentMapId.replace(/_/g, ' ')).toUpperCase();
    triggerAnnouncer('LIVE WDL BROADCAST', `${mapLabel} — ${modeSub}`, '#facc15', true, 'match_start');
  }
  matchActive = true;
  document.getElementById('setup-overlay').classList.add('hidden');
  const go1 = document.getElementById('garage-overlay'); if (go1) go1.classList.add('hidden');
  document.getElementById('gameover-overlay').classList.add('hidden');
  document.getElementById('hud-layer').classList.remove('hidden');
  window.focus();
}

function launchMultiplayerArena(settings) {
  sound.init(); clearATVs();
  if (typeof clearCombatEntities === 'function') clearCombatEntities();
  const mapToUse = settings.map || config.map || 'steel_mill';
  if (currentMapId !== mapToUse) loadMap(mapToUse);
  const gMode = settings.gameMode || config.gameMode || 'deathmatch';
  config.gameMode = gMode;
  timeRemaining = (settings.duration || config.durationMinutes) * 60;
  config.lives = settings.lives || config.lives || 3;
  if (typeof settings.modBudget === 'number') {
    config.modBudget = settings.modBudget;
    if (typeof syncBudgetUI === 'function') syncBudgetUI();
  }
  stealImmunityTimer = 0;
  document.getElementById('hud-diff-tag').textContent = DIFFICULTY_CONFIG[settings.difficulty || config.difficulty].label;
  if (typeof spawnModeObjectives === 'function') spawnModeObjectives(gMode);

  const roster = [...mp.players];
  if (!roster.some((p) => p.id === mp.playerId)) {
    roster.push({ id: mp.playerId, name: config.playerName, color: '#38bdf8' });
  }
  const botCount = mp.isHost ? (settings.botCount ?? config.botCount) : 0;
  const total = roster.length + botCount;
  const isCtf = gMode === 'ctf';
  roster.forEach((p, idx) => {
    const team = isCtf ? (idx % 2 === 0 ? 'blue' : 'red') : '';
    let sx, sz;
    if (isCtf) {
      const base = modeState.ctf.bases[team];
      sx = base.x + (Math.floor(idx / 2) - 0.5) * 14;
      sz = base.z + (team === 'blue' ? 12 : -12);
    } else {
      const ang = (idx / Math.max(1, total)) * Math.PI * 2;
      sx = Math.sin(ang) * 72; sz = Math.cos(ang) * 72;
      if (currentMapId === 'metro_city' && typeof findClearArenaSpot === 'function') {
        const clr = findClearArenaSpot(sx, sz); sx = clr.x; sz = clr.z;
      }
    }
    const isMe = (p.id === mp.playerId);
    const col = isCtf ? (team === 'blue' ? '#38bdf8' : '#ef4444') : (p.color || '#38bdf8');
    const atv = new ATV({
      id: p.id, name: p.name, color: col,
      hexColor: parseInt(col.replace('#', ''), 16),
      isPlayer: isMe, isRemote: !isMe, startX: sx, startZ: sz,
      tankClass: isMe ? config.tankClass : (p.tankClass || 'abrams'),
      mods: isMe ? config.mods : (p.mods || null),
      team
    });
    atvs.push(atv);
    if (isMe) playerATV = atv;
  });
  for (let b = 0; b < botCount; b++) {
    const idx = roster.length + b, prof = BOT_PROFILES[b % BOT_PROFILES.length];
    const team = isCtf ? (idx % 2 === 0 ? 'blue' : 'red') : '';
    let sx, sz;
    if (isCtf) {
      const base = modeState.ctf.bases[team];
      sx = base.x + (Math.floor(idx / 2) - 0.5) * 14;
      sz = base.z + (team === 'blue' ? 12 : -12);
    } else {
      const ang = (idx / total) * Math.PI * 2;
      sx = Math.sin(ang) * 72; sz = Math.cos(ang) * 72;
      if (currentMapId === 'metro_city' && typeof findClearArenaSpot === 'function') {
        const clr = findClearArenaSpot(sx, sz); sx = clr.x; sz = clr.z;
      }
    }
    const botClass = BOT_TANK_ROSTER[b % BOT_TANK_ROSTER.length];
    const botMods = pickBotMods(b, config.modBudget);
    const col = isCtf ? (team === 'blue' ? '#38bdf8' : '#ef4444') : prof.color;
    const hex = isCtf ? (team === 'blue' ? 0x0284c7 : 0xdc2626) : prof.hex;
    atvs.push(new ATV({ id: 'bot_' + b, name: prof.name, color: col, hexColor: hex, isPlayer: false, isRemote: false, startX: sx, startZ: sz, tankClass: botClass, mods: botMods, team }));
  }
  if (redBall) { redBall.group.visible = false; redBall.shadow.visible = false; }
  if (typeof spawnArenaPickups === 'function') spawnArenaPickups();
  if (typeof spawnArenaBarrels === 'function') spawnArenaBarrels();
  if (typeof spawnArenaSmashables === 'function') spawnArenaSmashables();
  if (typeof spawnArenaChokepoints === 'function') spawnArenaChokepoints();
  introCamTimer = 1.45; finalSlowMoTimer = 0; hitStopTimer = 0; hitStopCooldown = 0; cameraFovKick = 0;
  if (typeof sound !== 'undefined' && sound.preloadVoiceLines) {
    sound.preloadVoiceLines(['match_start', 'first_blood', 'double_wreck', 'rampage', 'heavy_crush', 'rear_shred', 'knockout', 'times_up', 'slag_surge', 'overcharge_drop', 'overcharge_claimed', 'thirty_seconds', 'pit_stop', 'train_watch', 'crater']);
  }
  if (typeof sound !== 'undefined' && sound.startMusic) sound.startMusic();
  if (typeof triggerAnnouncer === 'function') {
    const modeSub = gMode === 'koth' ? 'HOLD THE HILL TO 60 PTS!' : (gMode === 'ctf' ? 'CAPTURE THE ENEMY FLAG — FIRST TO 3!' : 'CRUSH OR BE CRUSHED!');
    const mapLabel = (document.querySelector('#map-group .select-pill.active')?.dataset.label || currentMapId.replace(/_/g, ' ')).toUpperCase();
    triggerAnnouncer('LIVE WDL BROADCAST', `${mapLabel} — ${modeSub}`, '#facc15', true, 'match_start');
  }
  matchActive = true;
  document.getElementById('setup-overlay').classList.add('hidden');
  const go2 = document.getElementById('garage-overlay'); if (go2) go2.classList.add('hidden');
  document.getElementById('gameover-overlay').classList.add('hidden');
  document.getElementById('hud-layer').classList.remove('hidden');
  window.focus();
}

function endMatch() {
  if (!matchActive) return;
  matchActive = false;
  sound.updateEngine(0, false);
  if (sound.stopMusic) sound.stopMusic();
  sound.playFanfare();
  if (timeRemaining <= 0 && sound.playVoiceLine) sound.playVoiceLine('times_up', true);
  if (mp.active && mp.isHost) {
    const hs = buildHostSnapshot(); hs.timeRemaining = 0; hs.matchEnded = true;
    const endPayload = JSON.stringify({ t: 'world', d: hs });
    Object.values(mp.peers).forEach((p) => { if (p.open && p.dc) try { p.dc.send(endPayload); } catch (e) {} });
    apiPost('/room/sync', { roomCode: mp.roomCode, playerId: mp.playerId, hostState: hs }).catch(() => {});
  }
  const sorted = [...atvs].sort((a, b) => {
    if (modeState.type === 'koth' || modeState.type === 'ctf') return ((b.modeScore || 0) - (a.modeScore || 0)) || (b.kills - a.kills);
    return (b.alive - a.alive) || (b.lives - a.lives) || (b.kills - a.kills) || (b.hp - a.hp);
  });
  const w = sorted[0] || { name: 'Nobody', kills: 0, lives: 0, modeScore: 0 };
  const reasonEl = document.getElementById('gameover-reason');
  if (modeState.type === 'ctf') {
    const bSc = modeState.ctf.scores.blue, rSc = modeState.ctf.scores.red;
    if (reasonEl) reasonEl.textContent = 'Capture the Flag';
    document.getElementById('winner-headline').textContent = bSc === rSc ? 'DRAW MATCH!' : (bSc > rSc ? 'BLUE TEAM WINS!' : 'RED TEAM WINS!');
    document.getElementById('winner-subtext').textContent = `Blue ${bSc} — ${rSc} Red • Top MVP: ${w.name}`;
  } else if (modeState.type === 'koth') {
    if (reasonEl) reasonEl.textContent = 'King of the Hill';
    document.getElementById('winner-headline').textContent = `${w.name.toUpperCase()} WINS!`;
    document.getElementById('winner-subtext').textContent = `${Math.floor(w.modeScore || 0)} Zone Pts • ${w.kills} Kills`;
  } else {
    if (reasonEl) reasonEl.textContent = timeRemaining <= 0 ? 'Time Expired' : 'Last Tank Standing';
    document.getElementById('winner-headline').textContent = `${w.name.toUpperCase()} WINS!`;
    document.getElementById('winner-subtext').textContent = `${w.kills} Kills • ${w.lives > 0 ? w.lives + ' Lives Left' : 'Final Survivor'}`;
  }
  document.getElementById('final-standings-list').innerHTML = sorted.map((a, i) => `
    <div class="flex items-center justify-between px-3 py-2 rounded-xl ${i === 0 ? 'bg-amber-500/20 border border-amber-400/50' : 'bg-slate-900/75 border border-white/10'}">
      <div class="flex items-center gap-2"><span class="font-arcade font-bold w-6">${i === 0 ? '🏆' : '#' + (i + 1)}</span><span class="w-3 h-3 rounded-full" style="background:${a.color}"></span><span class="font-bold text-sm ${a.isPlayer ? 'text-sky-300' : 'text-white'}">${a.name}</span><span class="text-[10px] font-arcade text-slate-400 uppercase">[${a.tankClass || 'abrams'}]</span></div>
      <span class="font-arcade font-bold text-xs">${modeState.type === 'koth'
        ? `<span class="text-amber-300 mr-2">${Math.floor(a.modeScore || 0)} PTS</span><span class="text-slate-300">${a.kills}K</span>`
        : (modeState.type === 'ctf'
          ? `<span class="${a.team === 'blue' ? 'text-sky-300' : 'text-red-400'} mr-2">${(a.team || '').toUpperCase()}</span><span class="text-amber-300">${a.kills}K</span>`
          : `<span class="text-amber-300 mr-2">${a.kills} KILLS</span><span class="${a.alive ? 'text-rose-400' : 'text-slate-500'}">${a.alive ? '♥' + a.lives : 'OUT'}</span>`)}</span>
    </div>`).join('');
  document.getElementById('gameover-overlay').classList.remove('hidden');
}

function initScene() {
  const canvas = document.getElementById('game-canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 1350);
  camera.position.set(0, 42, 85);
  hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3f6212, 0.78);
  scene.add(hemiLight);
  sunLight = new THREE.DirectionalLight(0xfffbeb, 0.95);
  sunLight.position.set(110, 165, 85); sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048; sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 650;
  const d = 260; sunLight.shadow.camera.left = -d; sunLight.shadow.camera.right = d; sunLight.shadow.camera.top = d; sunLight.shadow.camera.bottom = -d;
  scene.add(sunLight);

  applyGraphicsQuality(graphicsQuality, false);
  initParticlePool();
  redBall = createRedBall();
  if (redBall) { redBall.group.visible = false; redBall.shadow.visible = false; }
  loadMap('steel_mill');
  clock = new THREE.Clock();

  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);
  document.addEventListener('fullscreenchange', () => { setTimeout(onResize, 60); updateFsLabels(); });
  document.addEventListener('webkitfullscreenchange', () => { setTimeout(onResize, 60); updateFsLabels(); });
}

const _camLookTarget = new THREE.Vector3();
const _camDesiredPos = new THREE.Vector3();
const _camDesiredLook = new THREE.Vector3();
let _camLookInit = false;

function updateCamera(dt) {
  cameraFovKick *= Math.pow(0.04, dt);
  const activeTarget = (playerATV && playerATV.alive && playerATV.respawnTimer <= 0)
    ? playerATV
    : (matchActive ? atvs.find((a) => a.alive && a.respawnTimer <= 0) : null);

  let targetFov = 62;
  if (matchActive && activeTarget && cameraMode !== 'topdown') {
    const camLo = activeTarget.loadout || { maxSpeed: 30 };
    const spdRatio = Math.min(1.2, Math.abs(activeTarget.speed || 0) / Math.max(18, camLo.maxSpeed || 30));
    const odBoost = (activeTarget.overdriveTimer || 0) > 0 ? 4.5 : 0;
    targetFov = 62 + spdRatio * 5.5 + odBoost + cameraFovKick;
  }
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
    camera.updateProjectionMatrix();
  }

  if (!matchActive || !activeTarget) {
    _camLookInit = false;
    menuOrbitAngle += dt * 0.16;
    camera.position.set(Math.cos(menuOrbitAngle) * 115, 46, Math.sin(menuOrbitAngle) * 115);
    camera.lookAt(0, 6, 0);
    return;
  }
  const isTopDown = (cameraMode === 'topdown');
  const lo = activeTarget.loadout || { camBack: 11.4, camHeight: 4.7, scale: 1.25 };
  const back = isTopDown ? 18.0 : (lo.camBack || 11.4);
  const hOff = isTopDown ? 50.0 : (lo.camHeight || 4.7);
  const lookAhead = isTopDown ? 14.0 : 10.5;
  const lookY = isTopDown ? 1.5 : (1.75 * (lo.scale || 1.25));

  let camBack = back, camHeight = hOff, camYaw = activeTarget.heading;
  if (introCamTimer > 0 && !isTopDown) {
    introCamTimer = Math.max(0, introCamTimer - dt);
    const t = introCamTimer / 1.45;
    const ease = t * t;
    camYaw = activeTarget.heading + ease * Math.PI * 0.85;
    camBack = back + ease * 8.5;
    camHeight = hOff + ease * 3.8;
  }

  const sinC = Math.sin(camYaw), cosC = Math.cos(camYaw);
  const sinH = Math.sin(activeTarget.heading), cosH = Math.cos(activeTarget.heading);
  const dx = activeTarget.pos.x - sinC * camBack, dz = activeTarget.pos.z - cosC * camBack;
  const dy = Math.max(getTerrainHeight(dx, dz) + (isTopDown ? 14 : 2.5), activeTarget.pos.y + camHeight);
  const desiredPos = _camDesiredPos.set(dx, dy, dz);
  const desiredLook = _camDesiredLook.set(activeTarget.pos.x + sinH * lookAhead, activeTarget.pos.y + lookY, activeTarget.pos.z + cosH * lookAhead);

  camera.position.lerp(desiredPos, Math.min(1, dt * (isTopDown ? 6.5 : 8.5)));
  if (cameraShake > 0.005) {
    const s = cameraShake * (isTopDown ? 0.65 : 0.42);
    camera.position.x += (Math.random() - 0.5) * s;
    camera.position.y += (Math.random() - 0.5) * s * 0.85;
    camera.position.z += (Math.random() - 0.5) * s;
    cameraShake = Math.max(0, cameraShake - dt * 2.8);
  } else {
    cameraShake = 0;
  }
  if (!_camLookInit) {
    _camLookTarget.copy(desiredLook);
    _camLookInit = true;
  } else {
    _camLookTarget.lerp(desiredLook, Math.min(1, dt * 10));
  }
  camera.lookAt(_camLookTarget);
}

function animate() {
  requestAnimationFrame(animate);
  const realDt = Math.min(0.05, clock.getDelta());
  if (hitStopCooldown > 0) hitStopCooldown = Math.max(0, hitStopCooldown - realDt);
  let timeScale = 1.0;
  if (hitStopTimer > 0) {
    hitStopTimer = Math.max(0, hitStopTimer - realDt);
    timeScale = 0.05;
  } else if (finalSlowMoTimer > 0) {
    finalSlowMoTimer = Math.max(0, finalSlowMoTimer - realDt);
    timeScale = 0.30;
  }
  const dt = realDt * timeScale;
  gfxElapsedTime += dt;
  if (matchActive) {
    if (!mp.active || mp.isHost) timeRemaining -= dt;
    if (timeRemaining <= 0) { timeRemaining = 0; updateHUD(); endMatch(); }
    else {
      for (let i = 0; i < atvs.length; i++) atvs[i].update(dt);
      if (typeof updateCombatSystem === 'function') updateCombatSystem(dt);
      updateParticles(dt);
      updateHUD();
      renderMinimap();
      if (playerATV && playerATV.alive && playerATV.respawnTimer <= 0) {
        const pLo = playerATV.loadout || { classId: 'abrams', maxSpeed: 30, enginePitch: 0.78, hover: false };
        sound.updateEngine(playerATV.speed / Math.max(18, pLo.maxSpeed), true, {
          classId: pLo.classId || playerATV.tankClass || 'abrams',
          mods: playerATV.mods || pLo.mods || {},
          hover: !!pLo.hover,
          throttle: playerATV.throttleInput || 0,
          steer: playerATV.steerInput || 0,
          strafe: playerATV.strafeInput || 0,
          grounded: playerATV.grounded !== false,
          inWater: !pLo.hover && isInWater(playerATV.pos.x, playerATV.pos.z, playerATV.pos.y),
          onIce: !pLo.hover && isOnIce(playerATV.pos.x, playerATV.pos.z, playerATV.pos.y),
          drifting: !!playerATV.driftingNow,
          overdrive: (playerATV.overdriveTimer || 0) > 0,
          hpRatio: playerATV.hp / Math.max(1, playerATV.maxHp || MAX_HP)
        });
      } else {
        sound.updateEngine(0, false);
      }
    }
  }
  if (currentMapId === 'steel_mill' && typeof updateSteelMillHazards === 'function') {
    updateSteelMillHazards(dt);
  }
  if (waterShaderMats.length > 0) {
    for (let i = 0; i < waterShaderMats.length; i++) waterShaderMats[i].uniforms.uTime.value = gfxElapsedTime;
  }
  if (weatherSystem) {
    const pos = weatherSystem.positions, spd = weatherSystem.speeds, span = weatherSystem.span;
    const count = spd.length;
    const squall = (typeof arenaEventState !== 'undefined' && arenaEventState.type === 'overcharge_drop') ? 2.5 : 1.0;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      if (weatherSystem.isSnow) {
        pos[idx] += Math.sin(gfxElapsedTime * 0.8 + i) * dt * 1.4 * squall;
        pos[idx + 1] -= dt * 4.2 * spd[i] * squall;
        pos[idx + 2] += Math.cos(gfxElapsedTime * 0.6 + i) * dt * 1.0 * squall;
        if (pos[idx + 1] < 1) pos[idx + 1] = 56;
      } else if (weatherSystem.isDust) {
        pos[idx] += dt * 7.5 * spd[i] * squall;
        pos[idx + 1] += Math.sin(gfxElapsedTime * 1.1 + i) * dt * 0.6 * squall;
        if (pos[idx] > span) pos[idx] = -span;
        if (pos[idx + 1] < 1) pos[idx + 1] = 35;
      } else {
        pos[idx] += Math.sin(gfxElapsedTime * 0.5 + i) * dt * 0.8 * squall;
        pos[idx + 1] += Math.cos(gfxElapsedTime * 0.7 + i * 0.5) * dt * 0.45 * squall;
        if (pos[idx + 1] < 2) pos[idx + 1] = 32;
      }
    }
    weatherSystem.points.geometry.attributes.position.needsUpdate = true;
  }
  if (currentMapId === 'desert_dunes' && cachedCreekWaterTex) {
    cachedCreekWaterTex.offset.x = (cachedCreekWaterTex.offset.x + dt * 0.025) % 1;
    cachedCreekWaterTex.offset.y = (cachedCreekWaterTex.offset.y + dt * 0.015) % 1;
  }
  if (currentMapId === 'timber_creek' && cachedCreekWaterTex) {
    cachedCreekWaterTex.offset.x = (cachedCreekWaterTex.offset.x + dt * 0.09) % 1;
    cachedCreekWaterTex.offset.y = (cachedCreekWaterTex.offset.y + dt * 0.025) % 1;
  }
  if (currentMapId === 'iron_rail') {
    updateIronRailTrain(dt);
  }
  if (currentMapId === 'timber_creek' || currentMapId === 'frozen_basin') {
    for (let i = 0; i < cabinSmokePuffs.length; i++) {
      const sp = cabinSmokePuffs[i];
      sp.phase = (sp.phase + dt * 0.22) % 1;
      const t = sp.phase;
      sp.mesh.position.set(sp.bx + t * 2.8 + Math.sin(t * 6.28) * 0.4, sp.by + t * 7.5, sp.bz - t * 1.4);
      sp.mesh.scale.setScalar(0.65 + t * 1.85);
      sp.mat.opacity = Math.sin(t * Math.PI) * 0.38;
    }
  }
  if (typeof updateArenaSearchlights === 'function') updateArenaSearchlights(realDt);
  updateCamera(realDt);
  renderer.render(scene, camera);
  if (typeof renderGarageTurntable === 'function') renderGarageTurntable(realDt);
}

function toggleFullscreen() {
  const el = document.documentElement;
  const isFs = document.fullscreenElement || document.webkitFullscreenElement;
  if (!isFs) {
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
  } else {
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
  }
}
function updateFsLabels() {
  const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
  const lbl = isFs ? '✕ Exit Full' : '⛶ Fullscreen';
  document.getElementById('lobby-fs-btn').textContent = lbl;
  document.getElementById('hud-fs-btn').textContent = lbl;
}
function syncMapPills(mapId) {
  let activeBtn = null;
  document.querySelectorAll('#map-group .select-pill').forEach((b) => {
    const isMatch = b.dataset.map === mapId;
    b.classList.toggle('active', isMatch);
    if (isMatch) activeBtn = b;
  });
  if (activeBtn) {
    const nameEl = document.getElementById('map-name-readout');
    const subEl = document.getElementById('map-sub-readout');
    if (nameEl && activeBtn.dataset.label) nameEl.textContent = activeBtn.dataset.label;
    if (subEl && activeBtn.dataset.sub) subEl.textContent = activeBtn.dataset.sub;
  }
}

function setupUI() {
  document.getElementById('lobby-fs-btn').addEventListener('click', toggleFullscreen);
  document.getElementById('hud-fs-btn').addEventListener('click', toggleFullscreen);

  syncGraphicsPills(graphicsQuality);
  document.querySelectorAll('#graphics-group .select-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyGraphicsQuality(btn.dataset.gfx, true);
    });
  });

  document.getElementById('tab-solo').addEventListener('click', () => {
    config.mode = 'solo';
    document.getElementById('tab-solo').classList.add('active');
    document.getElementById('tab-mp').classList.remove('active');
    document.getElementById('mp-panel').classList.add('hidden');
    const sb = document.getElementById('start-match-btn'); sb.disabled = false; sb.style.opacity = '1'; sb.textContent = '▶ START BATTLE';
  });
  document.getElementById('tab-mp').addEventListener('click', () => {
    config.mode = 'mp';
    document.getElementById('tab-mp').classList.add('active');
    document.getElementById('tab-solo').classList.remove('active');
    document.getElementById('mp-panel').classList.remove('hidden');
    const sb = document.getElementById('start-match-btn');
    if (!mp.active) { sb.disabled = true; sb.style.opacity = '0.45'; sb.textContent = 'CREATE OR JOIN A ROOM FIRST'; }
    else renderMpRoster();
  });

  const mapButtons = Array.from(document.querySelectorAll('#map-group .select-pill'));
  const cycleMap = (delta) => {
    if (mp.active && !mp.isHost) return;
    if (!mapButtons.length) return;
    const curIdx = Math.max(0, mapButtons.findIndex((b) => b.dataset.map === config.map));
    const nextIdx = (curIdx + delta + mapButtons.length) % mapButtons.length;
    const nextMap = mapButtons[nextIdx].dataset.map;
    syncMapPills(nextMap);
    loadMap(nextMap);
  };
  mapButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (mp.active && !mp.isHost) return;
      syncMapPills(btn.dataset.map);
      loadMap(btn.dataset.map);
    });
  });
  const mapPrevBtn = document.getElementById('map-prev-btn');
  const mapNextBtn = document.getElementById('map-next-btn');
  if (mapPrevBtn) mapPrevBtn.addEventListener('click', () => cycleMap(-1));
  if (mapNextBtn) mapNextBtn.addEventListener('click', () => cycleMap(1));
  syncMapPills(config.map || 'steel_mill');

  document.querySelectorAll('#game-mode-group .select-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (mp.active && !mp.isHost) return;
      document.querySelectorAll('#game-mode-group .select-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active'); config.gameMode = btn.dataset.gmode || 'deathmatch';
    });
  });

  document.querySelectorAll('#duration-group .select-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (mp.active && !mp.isHost) return;
      document.querySelectorAll('#duration-group .select-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active'); config.durationMinutes = parseInt(btn.dataset.mins, 10);
    });
  });
  document.querySelectorAll('#lives-group .select-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (mp.active && !mp.isHost) return;
      document.querySelectorAll('#lives-group .select-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active'); config.lives = parseInt(btn.dataset.lives, 10);
    });
  });
  document.querySelectorAll('#budget-group .select-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (mp.active && !mp.isHost) return;
      config.modBudget = parseInt(btn.dataset.budget, 10);
      if (typeof syncBudgetUI === 'function') syncBudgetUI();
    });
  });
  document.querySelectorAll('#difficulty-group .select-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (mp.active && !mp.isHost) return;
      document.querySelectorAll('#difficulty-group .select-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active'); config.difficulty = btn.dataset.diff;
    });
  });
  const setBotCount = (n) => {
    if (mp.active && !mp.isHost) return;
    config.botCount = Math.max(0, Math.min(6, n));
    document.querySelectorAll('#bot-count-group .select-pill').forEach((b) => b.classList.toggle('active', parseInt(b.dataset.bots, 10) === config.botCount));
    const el = document.getElementById('bot-count-readout');
    if (el) el.textContent = config.botCount === 0 ? 'NO BOTS' : `${config.botCount} ${config.botCount === 1 ? 'BOT' : 'BOTS'}`;
  };
  document.querySelectorAll('#bot-count-group .select-pill').forEach((btn) => {
    btn.addEventListener('click', () => setBotCount(parseInt(btn.dataset.bots, 10)));
  });
  const botsPrev = document.getElementById('bots-prev-btn');
  const botsNext = document.getElementById('bots-next-btn');
  if (botsPrev) botsPrev.addEventListener('click', () => setBotCount((config.botCount ?? 3) - 1));
  if (botsNext) botsNext.addEventListener('click', () => setBotCount((config.botCount ?? 3) + 1));

  const showMpErr = (msg) => { const e = document.getElementById('mp-error'); e.textContent = msg; e.classList.toggle('hidden', !msg); };

  document.getElementById('mp-create-btn').addEventListener('click', async () => {
    showMpErr(''); config.playerName = document.getElementById('player-name-input').value.trim() || 'Host';
    try {
      const d = await apiPost('/room/create', { playerId: mp.playerId, name: config.playerName, tankClass: config.tankClass, mods: config.mods, duration: config.durationMinutes, lives: config.lives, modBudget: config.modBudget, botCount: config.botCount, difficulty: config.difficulty, map: config.map });
      if (!d.ok) { showMpErr(d.error || 'Could not create room.'); return; }
      mp.active = true; mp.roomCode = d.roomCode; mp.hostId = d.hostId; mp.isHost = true; mp.players = d.players;
      document.getElementById('mp-room-code-display').textContent = d.roomCode;
      document.getElementById('mp-join-create').classList.add('hidden');
      document.getElementById('mp-room-active').classList.remove('hidden');
      renderMpRoster(); startSyncLoops();
    } catch (err) { showMpErr('Network error creating room.'); }
  });

  document.getElementById('mp-join-btn').addEventListener('click', async () => {
    showMpErr(''); config.playerName = document.getElementById('player-name-input').value.trim() || 'Rider';
    const code = document.getElementById('mp-code-input').value.trim().toUpperCase();
    if (code.length !== 4) { showMpErr('Enter a 4-character room code.'); return; }
    try {
      const d = await apiPost('/room/join', { roomCode: code, playerId: mp.playerId, name: config.playerName, tankClass: config.tankClass, mods: config.mods });
      if (!d.ok) { showMpErr(d.error || 'Room not found.'); return; }
      mp.active = true; mp.roomCode = d.roomCode; mp.hostId = d.hostId; mp.isHost = (d.hostId === mp.playerId); mp.players = d.players;
      document.getElementById('mp-room-code-display').textContent = d.roomCode;
      document.getElementById('mp-join-create').classList.add('hidden');
      document.getElementById('mp-room-active').classList.remove('hidden');
      if (d.settings && d.settings.map) { loadMap(d.settings.map); syncMapPills(d.settings.map); }
      if (d.settings && typeof d.settings.modBudget === 'number') {
        config.modBudget = d.settings.modBudget;
        if (typeof syncBudgetUI === 'function') syncBudgetUI();
      }
      renderMpRoster(); startSyncLoops();
    } catch (err) { showMpErr('Network error joining room.'); }
  });

  document.getElementById('mp-leave-btn').addEventListener('click', async () => {
    if (mp.roomCode) apiPost('/room/leave', { roomCode: mp.roomCode, playerId: mp.playerId }).catch(() => {});
    mp.active = false; mp.roomCode = ''; mp.isHost = false; stopSyncLoops(); closeAllPeers();
    document.getElementById('mp-room-active').classList.add('hidden');
    document.getElementById('mp-join-create').classList.remove('hidden');
    const sb = document.getElementById('start-match-btn'); sb.disabled = true; sb.style.opacity = '0.45'; sb.textContent = 'CREATE OR JOIN A ROOM FIRST';
  });

  let garageLaunchMode = false;
  const openGarage = (forLaunch) => {
    garageLaunchMode = !!forLaunch;
    const depBtn = document.getElementById('garage-deploy-btn');
    if (depBtn) {
      const lbl = depBtn.querySelector('span:last-child');
      if (lbl) lbl.textContent = garageLaunchMode ? 'DEPLOY INTO ARENA' : 'SAVE LOADOUT';
      else depBtn.textContent = garageLaunchMode ? 'DEPLOY INTO ARENA' : 'SAVE LOADOUT';
    }
    document.getElementById('setup-overlay').classList.add('hidden');
    const go = document.getElementById('garage-overlay');
    if (go) go.classList.remove('hidden');
    if (typeof syncBudgetUI === 'function') syncBudgetUI();
  };
  const closeGarage = () => {
    const go = document.getElementById('garage-overlay');
    if (go) go.classList.add('hidden');
    document.getElementById('setup-overlay').classList.remove('hidden');
  };

  const openGarageBtn = document.getElementById('open-garage-btn');
  if (openGarageBtn) openGarageBtn.addEventListener('click', () => openGarage(false));
  const garageBackBtn = document.getElementById('garage-back-btn');
  if (garageBackBtn) garageBackBtn.addEventListener('click', closeGarage);
  const garageDeployBtn = document.getElementById('garage-deploy-btn');
  if (garageDeployBtn) {
    garageDeployBtn.addEventListener('click', () => {
      if (garageLaunchMode) {
        startSoloMatch();
      } else {
        closeGarage();
      }
    });
  }

  document.getElementById('start-match-btn').addEventListener('click', async () => {
    if (config.mode === 'solo') { openGarage(true); return; }
    if (!mp.active || !mp.isHost) return;
    const settings = { duration: config.durationMinutes, lives: config.lives, modBudget: config.modBudget, botCount: config.botCount, difficulty: config.difficulty, map: config.map, gameMode: config.gameMode };
    try {
      const d = await apiPost('/room/start', { roomCode: mp.roomCode, playerId: mp.playerId, settings });
      if (d.ok) { mp.players = d.players || mp.players; launchMultiplayerArena(d.settings || settings); }
    } catch (e) {}
  });

  document.getElementById('play-again-btn').addEventListener('click', () => {
    document.getElementById('gameover-overlay').classList.add('hidden');
    document.getElementById('hud-layer').classList.add('hidden');
    document.getElementById('setup-overlay').classList.remove('hidden');
  });
  document.getElementById('quit-btn').addEventListener('click', () => {
    matchActive = false; sound.updateEngine(0, false);
    if (sound.stopMusic) sound.stopMusic();
    document.getElementById('hud-layer').classList.add('hidden');
    document.getElementById('setup-overlay').classList.remove('hidden');
  });
  let hudMinimized = ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  try {
    const savedHud = localStorage.getItem('atv_tag_hud_minimized');
    if (savedHud === '1' || savedHud === '0') hudMinimized = savedHud === '1';
  } catch (e) {}
  const applyHudMinimized = () => {
    const drawer = document.getElementById('hud-menu-drawer');
    const lb = document.getElementById('hud-leaderboard-card');
    const spd = document.getElementById('hud-speed-card');
    const btn = document.getElementById('toggle-hud-btn');
    if (drawer) drawer.classList.toggle('hidden', hudMinimized);
    if (lb) lb.classList.toggle('hidden', hudMinimized);
    if (spd) spd.classList.toggle('hidden', hudMinimized);
    if (btn) btn.textContent = hudMinimized ? '☰ HUD' : '✕ Hide HUD';
  };
  applyHudMinimized();
  const toggleHud = () => {
    hudMinimized = !hudMinimized;
    try { localStorage.setItem('atv_tag_hud_minimized', hudMinimized ? '1' : '0'); } catch (e) {}
    applyHudMinimized();
  };
  const hudBtn = document.getElementById('toggle-hud-btn');
  if (hudBtn) hudBtn.addEventListener('click', toggleHud);

  const applyMinimapVisibility = () => {
    const box = document.getElementById('minimap-container');
    const btn = document.getElementById('toggle-minimap-btn');
    if (box) box.classList.toggle('hidden', minimapHidden);
    if (btn) {
      btn.textContent = minimapHidden ? '🗺️ Show Map' : '🗺️ Hide Map';
      btn.classList.toggle('text-emerald-300', !minimapHidden);
      btn.classList.toggle('text-slate-400', minimapHidden);
    }
  };
  applyMinimapVisibility();
  const toggleMinimap = () => {
    minimapHidden = !minimapHidden;
    try { localStorage.setItem('atv_tag_minimap_hidden', minimapHidden ? '1' : '0'); } catch (e) {}
    applyMinimapVisibility();
  };
  const mmBtn = document.getElementById('toggle-minimap-btn');
  if (mmBtn) mmBtn.addEventListener('click', toggleMinimap);

  const applyCameraModeUI = () => {
    const isTop = cameraMode === 'topdown';
    const camBtn = document.getElementById('toggle-cam-btn');
    if (camBtn) {
      camBtn.textContent = isTop ? '🛰️ Top-Down' : '📷 Chase Cam';
      camBtn.classList.toggle('text-amber-300', isTop);
      camBtn.classList.toggle('text-sky-300', !isTop);
    }
    const ret = document.getElementById('aim-reticle');
    if (ret) ret.classList.toggle('hidden', isTop);
    const tCam = document.getElementById('touch-cam');
    if (tCam) tCam.classList.toggle('pressed', isTop);
  };
  const toggleCameraMode = () => {
    cameraMode = (cameraMode === 'chase') ? 'topdown' : 'chase';
    applyCameraModeUI();
  };
  applyCameraModeUI();
  const camBtnEl = document.getElementById('toggle-cam-btn');
  if (camBtnEl) camBtnEl.addEventListener('click', toggleCameraMode);

  const applyCrtFilterUI = () => {
    const ov = document.getElementById('crt-overlay');
    if (ov) ov.classList.toggle('crt-off', !crtFilterEnabled);
    const btn = document.getElementById('toggle-crt-btn');
    if (btn) {
      btn.textContent = crtFilterEnabled ? '📺 WDL TV' : '📺 Clean';
      btn.classList.toggle('text-amber-300', crtFilterEnabled);
      btn.classList.toggle('text-slate-400', !crtFilterEnabled);
    }
  };
  const toggleCrtFilter = () => {
    crtFilterEnabled = !crtFilterEnabled;
    try { localStorage.setItem('wdl_crt_filter', crtFilterEnabled ? '1' : '0'); } catch (e) {}
    applyCrtFilterUI();
  };
  applyCrtFilterUI();
  const crtBtnEl = document.getElementById('toggle-crt-btn');
  if (crtBtnEl) crtBtnEl.addEventListener('click', toggleCrtFilter);

  const applyMusicUI = () => {
    const btn = document.getElementById('toggle-music-btn');
    if (btn) {
      btn.textContent = musicEnabled ? '🎵 Music: ON' : '🎵 Music: OFF';
      btn.classList.toggle('text-emerald-300', musicEnabled);
      btn.classList.toggle('text-slate-400', !musicEnabled);
    }
  };
  const toggleMusic = () => {
    sound.init();
    if (sound.setMusicEnabled) sound.setMusicEnabled(!musicEnabled);
    applyMusicUI();
  };
  applyMusicUI();
  const musicBtnEl = document.getElementById('toggle-music-btn');
  if (musicBtnEl) musicBtnEl.addEventListener('click', toggleMusic);

  // Secret WDL Cheat Booth Announcer Switcher (Tap/Click WDL logo 5x to unlock Steamboat Willie!)
  const applyVoicePackUI = () => {
    const row = document.getElementById('secret-announcer-row');
    if (row) row.classList.toggle('hidden', !secretMenuUnlocked);
    document.querySelectorAll('#voice-pack-group .select-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.voice === announcerPack);
    });
  };
  const setVoicePack = (pack, preview) => {
    announcerPack = (pack === 'willie' || pack === 'off') ? pack : 'wdl';
    try { localStorage.setItem('wdl_announcer_pack', announcerPack); } catch (e) {}
    applyVoicePackUI();
    if (announcerPack === 'off') {
      if (sound.stopVoiceLine) sound.stopVoiceLine();
      return;
    }
    if (preview) {
      sound.init();
      if (sound.playVoiceLine) {
        sound.playVoiceLine(announcerPack === 'willie' ? 'train_watch' : 'heavy_crush', true, announcerPack);
      }
    }
  };
  applyVoicePackUI();
  document.querySelectorAll('#voice-pack-group .select-pill').forEach((b) => {
    b.addEventListener('click', () => setVoicePack(b.dataset.voice, true));
  });
  let secretTapCount = 0;
  let secretTapLast = 0;
  const logoTrigger = document.getElementById('wdl-logo-secret-trigger');
  if (logoTrigger) {
    logoTrigger.addEventListener('click', () => {
      const now = performance.now();
      if (now - secretTapLast > 3000) secretTapCount = 0;
      secretTapLast = now;
      secretTapCount += 1;
      if (secretTapCount >= 5) {
        secretTapCount = 0;
        secretMenuUnlocked = true;
        try { localStorage.setItem('wdl_secret_booth', '1'); } catch (e) {}
        setVoicePack('willie', true);
      }
    });
  }

  document.getElementById('reset-atv-btn').addEventListener('click', () => {
    if (matchActive && playerATV) { if (playerATV.tipped) playerATV.recoverFromTip(); else playerATV.resetPosition(); }
  });
  document.getElementById('mute-btn').addEventListener('click', () => {
    sound.init(); sound.setMuted(!sound.muted);
    document.getElementById('mute-btn').textContent = sound.muted ? '🔇' : '🔊';
  });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyR' && matchActive && playerATV) { if (playerATV.tipped) playerATV.recoverFromTip(); else playerATV.resetPosition(); }
    if (e.code === 'KeyM' && matchActive) toggleMinimap();
    if (e.code === 'KeyH' && matchActive) toggleHud();
    if ((e.code === 'KeyC' || e.code === 'KeyV') && matchActive && !e.repeat) toggleCameraMode();
    if (e.code === 'KeyB' && !e.repeat && document.activeElement?.tagName !== 'INPUT') toggleCrtFilter();
    if (e.code === 'KeyN' && !e.repeat && document.activeElement?.tagName !== 'INPUT') toggleMusic();
    if (e.code === 'Space' && matchActive) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
    document.body.classList.add('is-touch');
  }

  const bindT = (id, k) => {
    const el = document.getElementById(id); if (!el) return;
    const activePointers = new Set();
    const setPressed = (on) => {
      touchInput[k] = on;
      el.classList.toggle('pressed', on);
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activePointers.add(e.pointerId);
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      setPressed(true);
    });
    const release = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) setPressed(false);
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  const gameCanvas = document.getElementById('game-canvas');
  if (gameCanvas) {
    gameCanvas.addEventListener('mousedown', (e) => { if (e.button === 0 && matchActive) mouseFireDown = true; });
    window.addEventListener('mouseup', () => { mouseFireDown = false; });
    window.addEventListener('blur', () => { mouseFireDown = false; });
  }

  // Tank Hangar & Garage Mod Selector + Slot Budget Enforcement + Live Stat Preview
  const clampModsToBudget = () => {
    if (typeof getModsCost !== 'function') return;
    const budget = Math.max(0, config.modBudget ?? 3);
    if (getModsCost(config.mods) <= budget) return;
    // Trim utility -> engine -> gun back to stock until within budget
    const order = [
      ['utility', 'none'],
      ['engine', 'stock'],
      ['gun', 'stock']
    ];
    for (let i = 0; i < order.length && getModsCost(config.mods) > budget; i++) {
      config.mods[order[i][0]] = order[i][1];
    }
  };

  const refreshGaragePreview = () => {
    if (typeof resolveTankLoadout !== 'function') return;
    clampModsToBudget();
    const budget = Math.max(0, config.modBudget ?? 3);
    const used = (typeof getModsCost === 'function') ? getModsCost(config.mods) : 0;

    // Update slot pip bar & readout
    const slotsText = document.getElementById('garage-slots-text');
    if (slotsText) {
      slotsText.textContent = budget === 0 ? 'STOCK MATCH (0 SLOTS)' : `SLOTS USED: ${used} / ${budget}`;
      slotsText.className = budget === 0
        ? 'font-arcade text-xs font-bold uppercase text-slate-400'
        : (used >= budget ? 'font-arcade text-xs font-bold uppercase text-amber-300' : 'font-arcade text-xs font-bold uppercase text-emerald-300');
    }
    const slotsBar = document.getElementById('garage-slots-bar');
    if (slotsBar) {
      if (budget === 0) {
        slotsBar.innerHTML = '<span class="text-[10px] font-arcade text-slate-500 uppercase">Mods Locked (Stock)</span>';
      } else {
        let pips = '';
        for (let i = 0; i < budget; i++) {
          const filled = i < used;
          pips += `<span class="h-2.5 flex-1 rounded-full ${filled ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]' : 'bg-slate-800 border border-white/10'}"></span>`;
        }
        slotsBar.innerHTML = pips;
      }
    }

    // Sync select values and disable options that exceed remaining budget
    const slotDefs = [
      { id: 'mod-gun-select', slot: 'gun', table: TANK_MODS.gun },
      { id: 'mod-engine-select', slot: 'engine', table: TANK_MODS.engine },
      { id: 'mod-utility-select', slot: 'utility', table: TANK_MODS.utility }
    ];
    for (let s = 0; s < slotDefs.length; s++) {
      const def = slotDefs[s];
      const sel = document.getElementById(def.id);
      if (!sel) continue;
      sel.value = config.mods[def.slot];
      sel.disabled = (budget === 0);
      sel.classList.toggle('opacity-50', budget === 0);
      const curCost = (def.table[config.mods[def.slot]] && def.table[config.mods[def.slot]].cost) || 0;
      const otherCost = used - curCost;
      for (let o = 0; o < sel.options.length; o++) {
        const opt = sel.options[o];
        const optCost = (def.table[opt.value] && def.table[opt.value].cost) || 0;
        opt.disabled = (otherCost + optCost > budget);
      }
    }

    const lo = resolveTankLoadout(config.tankClass, config.mods);
    const base = TANK_CLASSES[config.tankClass] || TANK_CLASSES.abrams;
    const titleEl = document.getElementById('tank-title-readout');
    if (titleEl) titleEl.textContent = base.name;
    const sumEl = document.getElementById('lobby-tank-summary');
    if (sumEl) {
      const slotTag = budget === 0 ? 'STOCK' : `${used}/${budget} SLOTS`;
      sumEl.textContent = `${base.name} • ${slotTag}`;
    }
    const descEl = document.getElementById('tank-desc-readout');
    if (descEl) descEl.textContent = `${base.role}: ${base.desc}`;
    const wEl = document.getElementById('garage-weapon-readout');
    if (wEl) wEl.textContent = lo.weapon.name;
    const armorEl = document.getElementById('garage-armor-readout');
    if (armorEl) armorEl.textContent = `Front ${Math.round((1 - lo.armor.front) * 100)}% Resist • Rear +${Math.round((lo.armor.rear - 1) * 100)}% Crit`;
    const hpBar = document.getElementById('stat-hp-bar');
    if (hpBar) hpBar.style.width = `${Math.min(100, Math.round((lo.maxHp / 190) * 100))}%`;
    const spdBar = document.getElementById('stat-spd-bar');
    if (spdBar) spdBar.style.width = `${Math.min(100, Math.round((lo.maxSpeed / 52) * 100))}%`;
    const dps = (lo.weapon.damage * (lo.weapon.count || 1)) / Math.max(0.12, lo.weapon.cooldown);
    const dmgBar = document.getElementById('stat-dmg-bar');
    if (dmgBar) dmgBar.style.width = `${Math.min(100, Math.round((dps / 82) * 100))}%`;

    // Live 1-line mod descriptions inside the Mod Bay Monitor
    const gDesc = document.getElementById('mod-gun-desc');
    if (gDesc && TANK_MODS.gun[config.mods.gun]) gDesc.textContent = TANK_MODS.gun[config.mods.gun].desc;
    const eDesc = document.getElementById('mod-engine-desc');
    if (eDesc && TANK_MODS.engine[config.mods.engine]) eDesc.textContent = TANK_MODS.engine[config.mods.engine].desc;
    const uDesc = document.getElementById('mod-utility-desc');
    if (uDesc && TANK_MODS.utility[config.mods.utility]) uDesc.textContent = TANK_MODS.utility[config.mods.utility].desc;

    // Update live rotating 3D tank turntable model
    if (typeof updateGarageTurntableModel === 'function') {
      updateGarageTurntableModel(lo);
    }
  };

  window.syncBudgetUI = () => {
    const budget = Math.max(0, config.modBudget ?? 3);
    document.querySelectorAll('#budget-group .select-pill').forEach((b) => {
      b.classList.toggle('active', parseInt(b.dataset.budget, 10) === budget);
    });
    const bReadout = document.getElementById('budget-readout');
    if (bReadout) {
      bReadout.textContent = budget === 0 ? '0 (STOCK)' : (budget >= 5 ? `${budget} (MAX)` : `${budget} SLOTS`);
    }
    refreshGaragePreview();
  };

  const tankButtons = Array.from(document.querySelectorAll('#tank-class-group .select-pill'));
  const selectTankClass = (tankId) => {
    config.tankClass = tankId;
    tankButtons.forEach((b) => b.classList.toggle('active', b.dataset.tank === tankId));
    refreshGaragePreview();
  };
  tankButtons.forEach((btn) => {
    btn.addEventListener('click', () => selectTankClass(btn.dataset.tank));
  });
  const cycleTank = (delta) => {
    if (!tankButtons.length) return;
    const curIdx = Math.max(0, tankButtons.findIndex((b) => b.dataset.tank === config.tankClass));
    const nextIdx = (curIdx + delta + tankButtons.length) % tankButtons.length;
    selectTankClass(tankButtons[nextIdx].dataset.tank);
  };
  const tankPrevBtn = document.getElementById('tank-prev-btn');
  const tankNextBtn = document.getElementById('tank-next-btn');
  if (tankPrevBtn) tankPrevBtn.addEventListener('click', () => cycleTank(-1));
  if (tankNextBtn) tankNextBtn.addEventListener('click', () => cycleTank(1));
  const bindModSelect = (id, slot) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', () => {
      const candidate = Object.assign({}, config.mods, { [slot]: el.value });
      if (typeof getModsCost === 'function' && getModsCost(candidate) > Math.max(0, config.modBudget ?? 3)) {
        el.value = config.mods[slot];
        return;
      }
      config.mods[slot] = el.value;
      refreshGaragePreview();
    });
  };
  bindModSelect('mod-gun-select', 'gun');
  bindModSelect('mod-engine-select', 'engine');
  bindModSelect('mod-utility-select', 'utility');
  window.syncBudgetUI();

  bindT('touch-drift', 'drift');
  bindT('touch-fire', 'fire');
  bindT('touch-util', 'util');

  // Left Analog Virtual Thumbstick (multi-touch pointer capture)
  const joyBase = document.getElementById('touch-joystick-base');
  const joyKnob = document.getElementById('touch-joystick-knob');
  if (joyBase && joyKnob) {
    let joyPointerId = null;
    const maxR = 40;
    const updateJoy = (clientX, clientY) => {
      const rect = joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      touchInput.joyX = +(dx / maxR).toFixed(3);
      touchInput.joyY = +(-dy / maxR).toFixed(3);
    };
    const resetJoy = () => {
      joyPointerId = null;
      joyKnob.style.transform = 'translate(0px, 0px)';
      touchInput.joyX = 0;
      touchInput.joyY = 0;
    };
    joyBase.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      joyPointerId = e.pointerId;
      try { joyBase.setPointerCapture(e.pointerId); } catch (err) {}
      updateJoy(e.clientX, e.clientY);
    });
    joyBase.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyPointerId) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });
    const endJoy = (e) => {
      if (e.pointerId !== joyPointerId) return;
      resetJoy();
    };
    joyBase.addEventListener('pointerup', endJoy);
    joyBase.addEventListener('pointercancel', endJoy);
    joyBase.addEventListener('lostpointercapture', resetJoy);
    joyBase.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const tCamBtn = document.getElementById('touch-cam');
  if (tCamBtn) {
    tCamBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (matchActive) toggleCameraMode();
    });
  }
  const flp = document.getElementById('touch-recover');
  if (flp) {
    flp.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      flp.classList.add('pressed');
      if (matchActive && playerATV) { if (playerATV.tipped) playerATV.recoverFromTip(); else playerATV.resetPosition(); }
    });
    const clearFlip = () => flp.classList.remove('pressed');
    flp.addEventListener('pointerup', clearFlip);
    flp.addEventListener('pointercancel', clearFlip);
  }
}

window.onload = function () {
  setupUI();
  initScene();
  animate();
};
