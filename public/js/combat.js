'use strict';

// Thunder Tanks Combat Engine: per-tank & modded weapons (Twin Hydra, Rail Laser bounce,
// Flamethrower armor-pierce, Homing Rockets), active utilities (Overdrive, Proximity Mines,
// Stealth Cloak), destructible shortcut walls, directional armor, pickups, barrels, & kill feed.

let combatGroup = null;
const _shellGeoCache = {};
const _expGeo = new THREE.SphereGeometry(1, 12, 10);
const WDL_TAUNTS = ['OBLITERATED', 'SCRAPPED', 'VAPORIZED', 'WRECKED', 'BLASTED', 'CRUSHED'];

function ensureCombatGroup() {
  if (!combatGroup && scene) {
    combatGroup = new THREE.Group();
    combatGroup.name = 'CombatGroup';
    scene.add(combatGroup);
  }
  return combatGroup;
}

function clearCombatEntities() {
  if (combatGroup) {
    while (combatGroup.children.length > 0) {
      combatGroup.remove(combatGroup.children[0]);
    }
  }
  projectiles.length = 0;
  explosions.length = 0;
  wrecks.length = 0;
  pickups.length = 0;
  barrels.length = 0;
  mines.length = 0;
  killFeed.length = 0;
  for (let i = 0; i < turretDebris.length; i++) {
    const td = turretDebris[i];
    if (td.mesh && td.mesh.parent) td.mesh.parent.remove(td.mesh);
    if (td.disposeMats) td.disposeMats.forEach((m) => m.dispose());
  }
  turretDebris.length = 0;
  for (let i = 0; i < debrisChunks.length; i++) {
    const dc = debrisChunks[i];
    if (dc.mesh && dc.mesh.parent) dc.mesh.parent.remove(dc.mesh);
    if (dc.mat) dc.mat.dispose();
  }
  debrisChunks.length = 0;
  for (let i = 0; i < beamTrails.length; i++) {
    const bt = beamTrails[i];
    if (bt.mesh && bt.mesh.parent) bt.mesh.parent.remove(bt.mesh);
    if (bt.geo) bt.geo.dispose();
    if (bt.mat) bt.mat.dispose();
  }
  beamTrails.length = 0;
  for (let i = 0; i < repairBays.length; i++) {
    if (repairBays[i].mesh && repairBays[i].mesh.parent) repairBays[i].mesh.parent.remove(repairBays[i].mesh);
  }
  repairBays.length = 0;
  for (let i = 0; i < boostPads.length; i++) {
    if (boostPads[i].mesh && boostPads[i].mesh.parent) boostPads[i].mesh.parent.remove(boostPads[i].mesh);
  }
  boostPads.length = 0;
  for (let i = destructibles.length - 1; i >= 0; i--) {
    if (destructibles[i].smashableByTank) destructibles.splice(i, 1);
  }
  for (let i = 0; i < combatFlashLights.length; i++) {
    combatFlashLights[i].life = 0;
    combatFlashLights[i].light.intensity = 0;
  }
  arenaEventState.nextTimer = 42;
  arenaEventState.activeTimer = 0;
  arenaEventState.type = '';
  arenaEventState.count = 0;
  arenaEventState.warned30 = false;
  if (modeState.koth.mesh && modeState.koth.mesh.parent) modeState.koth.mesh.parent.remove(modeState.koth.mesh);
  modeState.koth.mesh = null; modeState.koth.ringMat = null; modeState.koth.beamMat = null;
  modeState.koth.holderId = ''; modeState.koth.contested = false; modeState.koth.rotateTimer = 35;
  ['blue', 'red'].forEach((tm) => {
    const f = modeState.ctf.flags[tm];
    if (f.mesh && f.mesh.parent) f.mesh.parent.remove(f.mesh);
    if (f.baseMesh && f.baseMesh.parent) f.baseMesh.parent.remove(f.baseMesh);
    f.mesh = null; f.baseMesh = null; f.carrierId = ''; f.atBase = true; f.dropTimer = 0;
  });
  modeState.ctf.scores.blue = 0;
  modeState.ctf.scores.red = 0;
  threatArcTimers.front = 0;
  threatArcTimers.right = 0;
  threatArcTimers.rear = 0;
  threatArcTimers.left = 0;
  if (typeof updateDirectionalThreatUI === 'function') updateDirectionalThreatUI(0);
  announcerTimer = 0;
  const annEl = document.getElementById('wdl-announcer');
  if (annEl) annEl.classList.add('hidden');
  const repEl = document.getElementById('hud-repair-badge');
  if (repEl) repEl.classList.add('hidden');
  matchEndDelayTimer = 0;
  finalSlowMoTimer = 0;
  hitStopTimer = 0;
  hitStopCooldown = 0;
  cameraFovKick = 0;
  // Reset any destructible walls back to intact for the new match
  for (let i = 0; i < destructibles.length; i++) {
    const d = destructibles[i];
    d.intact = true;
    d.hp = d.maxHp;
    if (d.mesh) d.mesh.visible = true;
    if (d.bodyMat) d.bodyMat.color.setHex(0x64748b);
  }
  renderKillFeed();
}

// ---- Floating World-Space Health Bar ----
function createHealthBarSprite() {
  const c = document.createElement('canvas');
  c.width = 160; c.height = 28;
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const spr = new THREE.Sprite(mat);
  spr.scale.set(2.8, 0.50, 1);
  spr.userData = { canvas: c, tex, lastHp: -1, lastShield: false };
  return spr;
}

function updateHealthBarSprite(atv) {
  const spr = atv.hpSprite;
  if (!spr) return;
  const hp = Math.max(0, Math.round(atv.hp));
  const shielded = (atv.spawnShieldTimer > 0 || atv.shieldBoostTimer > 0);
  if (spr.userData.lastHp === hp && spr.userData.lastShield === shielded) return;
  spr.userData.lastHp = hp;
  spr.userData.lastShield = shielded;

  const c = spr.userData.canvas;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  const ratio = Math.max(0, Math.min(1, hp / (atv.maxHp || MAX_HP)));
  const fillCol = ratio > 0.55 ? '#22c55e' : (ratio > 0.25 ? '#f59e0b' : '#ef4444');

  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.beginPath();
  ctx.roundRect(4, 4, 152, 20, 7);
  ctx.fill();

  if (ratio > 0) {
    ctx.fillStyle = fillCol;
    ctx.beginPath();
    ctx.roundRect(8, 8, Math.max(4, Math.round(144 * ratio)), 12, 4);
    ctx.fill();
  }

  ctx.strokeStyle = shielded ? '#38bdf8' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = shielded ? 3.5 : 2;
  ctx.beginPath();
  ctx.roundRect(4, 4, 152, 20, 7);
  ctx.stroke();

  spr.userData.tex.needsUpdate = true;
}

// ---- Forward Cannon Barrel(s), Muzzle Flash & Energy Shield Visuals ----
function attachTankWeaponVisuals(atv) {
  const loadout = atv.loadout || resolveTankLoadout('abrams', null);
  const w = loadout.weapon;
  const gunGroup = new THREE.Group();
  gunGroup.name = 'TankCannonMount';
  const yMount = loadout.classId === 'goliath' ? 1.52 : (loadout.classId === 'hovertank' ? 1.24 : 1.32);
  gunGroup.position.set(0, yMount, 0.55);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.65 });
  const isTwin = (w.count === 2 && w.parallel);
  const isHeavy = (loadout.classId === 'goliath' || loadout.mods.gun === 'siege' || loadout.mods.gun === 'mortar');
  const isRail = (loadout.classId === 'rhino' || loadout.mods.gun === 'rail');
  const barrelLen = isRail ? 2.05 : (isHeavy ? 1.80 : 1.45);
  const barrelR = isHeavy ? 0.125 : (isTwin ? 0.065 : 0.085);

  const breech = new THREE.Mesh(new THREE.BoxGeometry(isTwin ? 0.65 : 0.36, 0.26, 0.48), darkMat);
  breech.position.set(0, 0, 0.15);
  gunGroup.add(breech);

  const recoilGroup = new THREE.Group();
  recoilGroup.name = 'BarrelRecoilGroup';
  gunGroup.add(recoilGroup);
  atv.barrelRecoilGroup = recoilGroup;

  const xOffsets = isTwin ? [-0.26, 0.26] : [0];
  xOffsets.forEach((bx) => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(barrelR * 0.88, barrelR, barrelLen, 10), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, 0.02, 0.35 + barrelLen * 0.5);
    barrel.castShadow = true;
    recoilGroup.add(barrel);

    const brake = new THREE.Mesh(new THREE.CylinderGeometry(barrelR * 1.32, barrelR * 1.18, 0.24, 10), isRail ? new THREE.MeshBasicMaterial({ color: 0x38bdf8 }) : darkMat);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(bx, 0.02, 0.35 + barrelLen + 0.06);
    recoilGroup.add(brake);
  });

  const flashMat = new THREE.MeshBasicMaterial({ color: w.color || 0xfff3b0, transparent: true, opacity: 0.92 });
  const flash = new THREE.Mesh(new THREE.OctahedronGeometry(isHeavy ? 0.56 : 0.40, 0), flashMat);
  flash.position.set(0, 0.02, 0.35 + barrelLen + 0.30);
  flash.scale.set(0.9, 0.9, 1.9);
  flash.visible = false;
  recoilGroup.add(flash);

  (atv.turretPivot || atv.chassisPivot).add(gunGroup);
  atv.gunGroup = gunGroup;
  atv.muzzleFlash = flash;

  // Energy shield bubble
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8, transparent: true, opacity: 0.22, depthWrite: false
  });
  const shield = new THREE.Mesh(new THREE.SphereGeometry(loadout.classId === 'goliath' ? 2.65 : 2.18, 14, 12), shieldMat);
  shield.position.set(0, 1.18, 0);
  shield.visible = false;
  atv.chassisPivot.add(shield);
  atv.shieldMesh = shield;

  // Floating HP bar right below nametag
  const sc = loadout.scale || 1.0;
  atv.hpSprite = createHealthBarSprite();
  atv.hpSprite.position.set(0, 2.42 * sc, 0);
  atv.group.add(atv.hpSprite);
  updateHealthBarSprite(atv);
}

// ---- Pooled Dynamic Combat Flash Lights (Zero Shader-Stall) ----
function initCombatFlashLights() {
  if (combatFlashLights.length > 0 || !scene) return;
  for (let i = 0; i < 2; i++) {
    const light = new THREE.PointLight(0xff7b00, 0, 38, 1.8);
    light.position.set(0, -100, 0);
    scene.add(light);
    combatFlashLights.push({ light, life: 0, maxLife: 0.1, peak: 0 });
  }
}

function triggerCombatFlashLight(x, y, z, colorHex, intensity, distance, dur) {
  if (typeof getGfx === 'function' && !getGfx().dynamicLights) return;
  if (!scene) return;
  initCombatFlashLights();
  if (!combatFlashLights.length) return;
  let slot = combatFlashLights[0];
  let bestScore = Infinity;
  for (let i = 0; i < combatFlashLights.length; i++) {
    const s = combatFlashLights[i];
    if (s.life <= 0) { slot = s; break; }
    const frac = s.life / Math.max(0.01, s.maxLife);
    if (frac < bestScore) { bestScore = frac; slot = s; }
  }
  slot.light.position.set(x, y, z);
  slot.light.color.setHex(colorHex || 0xff7b00);
  slot.light.distance = distance || 34;
  slot.peak = intensity || 2.5;
  slot.maxLife = dur || 0.12;
  slot.life = slot.maxLife;
  slot.light.intensity = slot.peak;
}

function updateCombatFlashLights(dt) {
  for (let i = 0; i < combatFlashLights.length; i++) {
    const s = combatFlashLights[i];
    if (s.life <= 0) continue;
    s.life = Math.max(0, s.life - dt);
    const t = s.life / Math.max(0.001, s.maxLife);
    s.light.intensity = s.peak * t * t;
  }
}

// ---- Lingering Ionized Beam Trails (Rail & Plasma) ----
const _beamUp = new THREE.Vector3(0, 1, 0);
function spawnBeamSegment(p0, p1, colorHex, radius) {
  const grp = ensureCombatGroup();
  if (!grp || !p0 || !p1) return;
  const diff = new THREE.Vector3().subVectors(p1, p0);
  const len = diff.length();
  if (len < 0.25) return;
  const geo = new THREE.CylinderGeometry(radius || 0.13, radius || 0.13, len, 6, 1, true);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex || 0x38bdf8,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.addVectors(p0, p1).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_beamUp, diff.normalize());
  grp.add(mesh);
  beamTrails.push({ mesh, geo, mat, life: 0, maxLife: 0.42 });
}

function updateBeamTrails(dt) {
  for (let i = beamTrails.length - 1; i >= 0; i--) {
    const b = beamTrails[i];
    b.life += dt;
    const t = b.life / b.maxLife;
    if (t >= 1) {
      if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
      b.geo.dispose();
      b.mat.dispose();
      beamTrails.splice(i, 1);
      continue;
    }
    b.mat.opacity = (1 - t) * 0.78;
    const w = 1 - t * 0.65;
    b.mesh.scale.set(w, 1, w);
  }
}

// ---- Tumbling 3D Debris Chunks (Shared BoxGeometry, Bounded Pool) ----
const _debrisGeo = new THREE.BoxGeometry(0.55, 0.42, 0.65);
function spawnDebrisBurst(x, y, z, colorHex, count) {
  const grp = ensureCombatGroup();
  if (!grp) return;
  const n = Math.min(12, count || 8);
  for (let i = 0; i < n; i++) {
    while (debrisChunks.length >= 48) {
      const old = debrisChunks.shift();
      if (old.mesh && old.mesh.parent) old.mesh.parent.remove(old.mesh);
      if (old.mat) old.mat.dispose();
    }
    const baseCol = new THREE.Color(colorHex || 0x64748b);
    if (i % 3 === 0) baseCol.multiplyScalar(0.55);
    const mat = new THREE.MeshStandardMaterial({ color: baseCol, roughness: 0.85, metalness: 0.25 });
    const mesh = new THREE.Mesh(_debrisGeo, mat);
    const sc = 0.7 + Math.random() * 1.1;
    mesh.scale.set(sc, sc * (0.6 + Math.random() * 0.7), sc);
    mesh.position.set(x + (Math.random() - 0.5) * 2.2, y + Math.random() * 1.6, z + (Math.random() - 0.5) * 2.2);
    grp.add(mesh);
    const ang = Math.random() * Math.PI * 2;
    const spd = 6 + Math.random() * 12;
    debrisChunks.push({
      mesh, mat,
      vx: Math.cos(ang) * spd,
      vy: 7 + Math.random() * 11,
      vz: Math.sin(ang) * spd,
      rx: (Math.random() - 0.5) * 9,
      ry: (Math.random() - 0.5) * 9,
      rz: (Math.random() - 0.5) * 9,
      life: 0,
      maxLife: 2.6 + Math.random() * 0.8,
      bounced: false
    });
  }
}

function updateDebrisChunks(dt) {
  for (let i = debrisChunks.length - 1; i >= 0; i--) {
    const c = debrisChunks[i];
    c.life += dt;
    if (c.life >= c.maxLife) {
      if (c.mesh.parent) c.mesh.parent.remove(c.mesh);
      c.mat.dispose();
      debrisChunks.splice(i, 1);
      continue;
    }
    c.vy -= 36 * dt;
    c.mesh.position.x += c.vx * dt;
    c.mesh.position.y += c.vy * dt;
    c.mesh.position.z += c.vz * dt;
    c.mesh.rotation.x += c.rx * dt;
    c.mesh.rotation.y += c.ry * dt;
    c.mesh.rotation.z += c.rz * dt;
    const gy = getTerrainHeight(c.mesh.position.x, c.mesh.position.z) + 0.2;
    if (c.mesh.position.y <= gy) {
      c.mesh.position.y = gy;
      if (!c.bounced && c.vy < -3) {
        c.vy = Math.abs(c.vy) * 0.36;
        c.vx *= 0.55; c.vz *= 0.55;
        c.rx *= 0.5; c.ry *= 0.5; c.rz *= 0.5;
        c.bounced = true;
      } else {
        c.vy = 0; c.vx *= 0.82; c.vz *= 0.82;
        c.rx = 0; c.ry = 0; c.rz = 0;
      }
    }
    if (c.life > c.maxLife - 0.6) {
      const s = Math.max(0.01, (c.maxLife - c.life) / 0.6);
      c.mesh.scale.multiplyScalar(Math.pow(s, dt * 6));
    }
  }
}

// ---- WDL Broadcast TV Announcer & Directional Threat Ring ----
function triggerAnnouncer(title, subtitle, accentHex, isMajor, voiceId) {
  const el = document.getElementById('wdl-announcer');
  const tEl = document.getElementById('wdl-announcer-title');
  const sEl = document.getElementById('wdl-announcer-sub');
  if (!el || !tEl || !sEl) return;
  tEl.textContent = title || '';
  tEl.style.color = accentHex || '#facc15';
  sEl.textContent = subtitle || '';
  el.style.borderColor = accentHex || '#facc15';
  el.classList.remove('hidden');
  announcerTimer = isMajor ? 2.8 : 2.0;
  if (typeof sound !== 'undefined' && announcerPack !== 'off') {
    if (voiceId && sound.playVoiceLine) sound.playVoiceLine(voiceId, !!isMajor);
    else if (sound.playAnnouncerSting) sound.playAnnouncerSting(!!isMajor);
  }
}

function triggerDirectionalThreat(attackerPos) {
  if (!playerATV || !attackerPos) return;
  const dx = attackerPos.x - playerATV.pos.x;
  const dz = attackerPos.z - playerATV.pos.z;
  if (dx * dx + dz * dz < 1) return;
  let rel = Math.atan2(dx, dz) - playerATV.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const absRel = Math.abs(rel);
  if (absRel <= Math.PI * 0.25) threatArcTimers.front = 0.85;
  else if (absRel >= Math.PI * 0.75) threatArcTimers.rear = 0.85;
  else if (rel > 0) threatArcTimers.left = 0.85;
  else threatArcTimers.right = 0.85;
}

function updateDirectionalThreatUI(dt) {
  const dirs = ['front', 'right', 'rear', 'left'];
  for (let i = 0; i < dirs.length; i++) {
    const d = dirs[i];
    if (threatArcTimers[d] > 0) threatArcTimers[d] = Math.max(0, threatArcTimers[d] - dt);
    const el = document.getElementById(`threat-arc-${d}`);
    if (el) el.style.opacity = (threatArcTimers[d] / 0.85).toFixed(2);
  }
}

// ---- Kill Feed UI (Compact Boxless Corner Event List) ----
function pushKillFeed(text, color) {
  const maxItems = (typeof window !== 'undefined' && window.innerWidth < 768) ? 3 : 4;
  killFeed.unshift({ text, color: color || '#f8fafc', ts: performance.now() });
  if (killFeed.length > maxItems) killFeed.length = maxItems;
  renderKillFeed();
}

function renderKillFeed() {
  const el = document.getElementById('kill-feed');
  if (!el) return;
  const now = performance.now();
  const active = killFeed.filter((k) => now - k.ts < 4000);
  if (active.length !== killFeed.length) {
    killFeed.length = 0;
    active.forEach((k) => killFeed.push(k));
  }
  el.innerHTML = active.map((k) => `
    <div class="wdl-event-line flex items-center gap-1.5 text-[10px] sm:text-[11px] font-arcade font-bold uppercase tracking-wide text-slate-100">
      <span class="inline-block w-1.5 h-1.5 rounded-full shrink-0" style="background:${k.color};"></span>
      <span class="truncate">${k.text}</span>
    </div>`).join('');
}

// ---- Explosions ----
function spawnExplosion(x, y, z, radius, colorHex, isBig) {
  const grp = ensureCombatGroup();
  if (!grp) return;
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex || 0xff7b00, transparent: true, opacity: 0.85, depthWrite: false
  });
  const mesh = new THREE.Mesh(_expGeo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(0.5);
  grp.add(mesh);

  explosions.push({
    mesh, mat,
    life: 0,
    maxLife: isBig ? 0.48 : 0.28,
    maxScale: Math.max(2.0, radius * 0.70)
  });

  const count = isBig ? 22 : 10;
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = (isBig ? 15 : 8.5) * (0.3 + Math.random() * 0.85);
    const vy = (isBig ? 14 : 8) * (0.4 + Math.random() * 0.95);
    const col = (i % 3 === 0) ? 0x18181b : (i % 3 === 1 ? (colorHex || 0xff5500) : 0xfef08a);
    spawnParticle(x + (Math.random() - 0.5) * 1.1, y + 0.45, z + (Math.random() - 0.5) * 1.1, Math.cos(ang) * spd, vy, Math.sin(ang) * spd, col, isBig ? 1.35 : 0.82);
  }
  triggerCombatFlashLight(x, y + 1.5, z, colorHex || 0xff6b00, isBig ? 4.6 : 2.6, isBig ? 52 : 30, isBig ? 0.36 : 0.20);
  const expDist = playerATV ? Math.hypot(playerATV.pos.x - x, playerATV.pos.z - z) : 0;
  sound.playExplosion(!!isBig, expDist);
}

function updateExplosions(dt) {
  for (let i = explosions.length - 1; i >= 0; i--) {
    const e = explosions[i];
    e.life += dt;
    const t = e.life / e.maxLife;
    if (t >= 1) {
      if (e.mesh.parent) e.mesh.parent.remove(e.mesh);
      e.mat.dispose();
      explosions.splice(i, 1);
      continue;
    }
    const sc = 0.5 + e.maxScale * (1 - Math.pow(1 - t, 3));
    e.mesh.scale.setScalar(sc);
    e.mat.opacity = (1 - t) * 0.82;
  }
}

// ---- Smoking Charred Tank Wrecks & Popped-Off Turrets ----
function _charClonedHierarchy(rootNode, disposeMats) {
  const sootColor = new THREE.Color(0x16161a);
  const emberTint = new THREE.Color(0x3b1200);
  const toRemove = [];
  rootNode.traverse((node) => {
    if (node.isSprite || node.isLight) {
      toRemove.push(node);
      return;
    }
    if (!node.isMesh) return;
    if (node.material && !Array.isArray(node.material)) {
      if (node.material.blending === THREE.AdditiveBlending || (node.material.transparent && node.material.opacity < 0.85)) {
        node.visible = false;
        return;
      }
    }
    node.visible = true;
    node.castShadow = false;
    node.receiveShadow = true;

    const charOne = (srcMat) => {
      const m = new THREE.MeshStandardMaterial({
        color: sootColor.clone(),
        map: (srcMat && srcMat.map) ? srcMat.map : null,
        roughness: 0.95,
        metalness: 0.28,
        emissive: emberTint.clone(),
        emissiveIntensity: 0.28
      });
      if (srcMat && srcMat.color) {
        m.color.copy(srcMat.color).multiplyScalar(0.18).lerp(sootColor, 0.58);
      }
      disposeMats.push(m);
      return m;
    };

    if (Array.isArray(node.material)) node.material = node.material.map(charOne);
    else node.material = charOne(node.material);
  });
  for (let i = 0; i < toRemove.length; i++) {
    if (toRemove[i].parent) toRemove[i].parent.remove(toRemove[i]);
  }
}

function spawnTankWreck(atv) {
  const grp = ensureCombatGroup();
  if (!grp || !atv) return;
  const sc = (atv.loadout && atv.loadout.scale) || 1.2;
  const baseY = getTerrainHeight(atv.pos.x, atv.pos.z);

  if (typeof spawnScorchDecal === 'function') {
    spawnScorchDecal(atv.pos.x, atv.pos.z, 7.2 * sc);
  }

  const wGrp = new THREE.Group();
  wGrp.position.set(atv.pos.x, baseY, atv.pos.z);
  wGrp.rotation.y = atv.heading;

  const disposeMats = [];
  const disposeGeos = [];
  const hasPopTurret = !!(atv.turretPivot && atv.turretPivot.children.length > 0);

  if (atv.chassisPivot) {
    const husk = atv.chassisPivot.clone(true);
    husk.position.set(0, -0.22 * sc, 0);
    husk.rotation.set(
      (Math.random() - 0.5) * 0.16,
      (Math.random() - 0.5) * 0.12,
      (Math.random() < 0.5 ? 1 : -1) * (0.12 + Math.random() * 0.14)
    );
    husk.scale.set(sc * 1.03, sc * 0.80, sc * 1.02);
    _charClonedHierarchy(husk, disposeMats);
    if (hasPopTurret) {
      const tp = husk.getObjectByName('TurretPivot');
      if (tp) tp.visible = false;
    }
    wGrp.add(husk);
  } else {
    const charMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.96, metalness: 0.25 });
    const hullGeo = new THREE.BoxGeometry(1.9, 0.62, 2.8);
    disposeMats.push(charMat);
    disposeGeos.push(hullGeo);
    const hull = new THREE.Mesh(hullGeo, charMat);
    hull.position.set(0, 0.36 * sc, 0);
    hull.scale.setScalar(sc);
    wGrp.add(hull);
  }

  // Launch spinning popped-off turret into the air!
  if (hasPopTurret) {
    const tWrap = new THREE.Group();
    const tClone = atv.turretPivot.clone(true);
    const tMats = [];
    _charClonedHierarchy(tClone, tMats);
    // Offset clone down so its center of mass spins around tWrap origin
    tClone.position.set(0, -1.25, 0);
    tWrap.add(tClone);
    tWrap.position.set(atv.pos.x, baseY + 1.35 * sc, atv.pos.z);
    tWrap.rotation.y = atv.heading + (atv.turretYaw || 0);
    tWrap.scale.setScalar(sc);
    grp.add(tWrap);

    const ang = Math.random() * Math.PI * 2;
    const hSpd = 3.5 + Math.random() * 5.5;
    turretDebris.push({
      mesh: tWrap,
      disposeMats: tMats,
      vx: Math.cos(ang) * hSpd,
      vy: 11.5 + Math.random() * 4.5,
      vz: Math.sin(ang) * hSpd,
      rx: (Math.random() - 0.5) * 6.5,
      ry: (Math.random() - 0.5) * 5.5,
      rz: (Math.random() - 0.5) * 6.5,
      sc,
      bounces: 0,
      settled: false,
      baseY: baseY,
      life: 0,
      maxLife: 6.2
    });
  }

  // Smoldering glowing ember core inside the ruined hull
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff5a00, transparent: true, opacity: 0.85 });
  const emberGeo = new THREE.SphereGeometry(0.42 * sc, 8, 8);
  disposeMats.push(emberMat);
  disposeGeos.push(emberGeo);
  const glow = new THREE.Mesh(emberGeo, emberMat);
  glow.position.set(0, 0.52 * sc, 0);
  wGrp.add(glow);

  grp.add(wGrp);
  wrecks.push({
    mesh: wGrp,
    baseY,
    emberMat,
    disposeMats,
    disposeGeos,
    x: atv.pos.x,
    y: baseY,
    z: atv.pos.z,
    sc,
    life: 0,
    maxLife: 6.5,
    smokeTimer: 0
  });
}

function updateTurretDebris(dt) {
  for (let i = turretDebris.length - 1; i >= 0; i--) {
    const td = turretDebris[i];
    td.life += dt;
    if (td.life >= td.maxLife) {
      if (td.mesh.parent) td.mesh.parent.remove(td.mesh);
      if (td.disposeMats) td.disposeMats.forEach((m) => m.dispose());
      turretDebris.splice(i, 1);
      continue;
    }
    if (!td.settled) {
      td.vy -= 36 * dt;
      td.mesh.position.x += td.vx * dt;
      td.mesh.position.y += td.vy * dt;
      td.mesh.position.z += td.vz * dt;
      td.mesh.rotation.x += td.rx * dt;
      td.mesh.rotation.y += td.ry * dt;
      td.mesh.rotation.z += td.rz * dt;
      const gy = getTerrainHeight(td.mesh.position.x, td.mesh.position.z) + 0.35 * td.sc;
      if (td.mesh.position.y <= gy) {
        td.mesh.position.y = gy;
        td.baseY = gy;
        if (td.bounces < 1 && td.vy < -3) {
          td.vy = Math.abs(td.vy) * 0.35;
          td.vx *= 0.45; td.vz *= 0.45;
          td.rx *= 0.4; td.ry *= 0.4; td.rz *= 0.4;
          td.bounces += 1;
          for (let s = 0; s < 5; s++) {
            spawnParticle(td.mesh.position.x, gy + 0.3, td.mesh.position.z, (Math.random() - 0.5) * 9, 4 + Math.random() * 5, (Math.random() - 0.5) * 9, 0xfacc15, 0.5);
          }
          const d = playerATV ? playerATV.pos.distanceTo(td.mesh.position) : 0;
          if (typeof sound !== 'undefined' && sound.playDebrisSmash) sound.playDebrisSmash(d);
        } else {
          td.vy = 0; td.vx = 0; td.vz = 0;
          td.settled = true;
        }
      }
    } else if (td.life > td.maxLife - 1.1) {
      const st = (td.life - (td.maxLife - 1.1)) / 1.1;
      td.mesh.position.y = td.baseY - st * st * 1.8 * td.sc;
    }
  }
}

function updateWrecks(dt) {
  for (let i = wrecks.length - 1; i >= 0; i--) {
    const w = wrecks[i];
    w.life += dt;
    if (w.life >= w.maxLife) {
      if (w.mesh.parent) w.mesh.parent.remove(w.mesh);
      if (w.disposeMats) for (let m = 0; m < w.disposeMats.length; m++) w.disposeMats[m].dispose();
      if (w.disposeGeos) for (let g = 0; g < w.disposeGeos.length; g++) w.disposeGeos[g].dispose();
      wrecks.splice(i, 1);
      continue;
    }

    // Flicker smoldering ember core and fade out over time
    const remain = Math.max(0, 1 - w.life / w.maxLife);
    if (w.emberMat) {
      w.emberMat.opacity = Math.max(0, remain * (0.65 + Math.random() * 0.35));
    }

    // Smoothly sink into the ground during the final 1.2s
    const sinkStart = w.maxLife - 1.2;
    if (w.life > sinkStart) {
      const st = (w.life - sinkStart) / 1.2;
      w.mesh.position.y = w.baseY - st * st * 2.2 * w.sc;
    }

    w.smokeTimer -= dt;
    if (w.smokeTimer <= 0 && w.life < sinkStart + 0.4) {
      w.smokeTimer = 0.14;
      const isFlame = Math.random() < (0.38 * remain);
      spawnParticle(
        w.x + (Math.random() - 0.5) * 1.1 * w.sc,
        w.y + 0.75 * w.sc,
        w.z + (Math.random() - 0.5) * 1.1 * w.sc,
        (Math.random() - 0.5) * 1.8,
        4.0 + Math.random() * 2.2,
        (Math.random() - 0.5) * 1.8,
        isFlame ? 0xff6b00 : 0x18181b,
        (isFlame ? 0.62 : 1.05) * Math.min(1.4, w.sc)
      );
    }
  }
}

let _damageFlashTimer = 0;
function flashDamageVignette(hitZone) {
  const el = document.getElementById('damage-vignette');
  if (!el) return;
  const isFrontBlock = hitZone === 'front';
  el.style.boxShadow = isFrontBlock
    ? 'inset 0 0 80px 18px rgba(56, 189, 248, 0.55)'
    : 'inset 0 0 110px 28px rgba(220, 38, 38, 0.72)';
  el.style.opacity = '1';
  _damageFlashTimer = 0.28;
}

function updateTargetLockReticle() {
  const ret = document.getElementById('aim-reticle');
  if (!ret || !playerATV || !playerATV.alive || playerATV.respawnTimer > 0 || cameraMode === 'topdown') return;
  const aimYaw = playerATV.heading + (playerATV.turretYaw || 0);
  const fx = Math.sin(aimYaw), fz = Math.cos(aimYaw);
  let locked = false;
  for (let i = 0; i < atvs.length; i++) {
    const t = atvs[i];
    if (!isEnemyVehicle(playerATV, t) || !t.alive || t.respawnTimer > 0 || t.cloakTimer > 0) continue;
    const dx = t.pos.x - playerATV.pos.x, dz = t.pos.z - playerATV.pos.z;
    const hd = Math.hypot(dx, dz);
    if (hd < 4 || hd > 135) continue;
    if ((dx * fx + dz * fz) / hd > 0.965) { locked = true; break; }
  }
  ret.classList.toggle('reticle-locked', locked);
}

// ---- Active Utility Abilities ([E] / UTIL Button) ----
function activateVehicleUtility(atv, fromNet) {
  if (!atv || !atv.alive || atv.respawnTimer > 0 || atv.tipped) return false;
  if (!fromNet && atv.utilityCooldown > 0) return false;

  const uType = (atv.loadout && atv.loadout.utilityType) || 'none';
  if (uType === 'none' || uType === 'armor') return false; // Stock (no util) or Passive armor mod

  if (uType === 'mines') {
    atv.utilityCooldown = 7.0;
    const sinH = Math.sin(atv.heading), cosH = Math.cos(atv.heading);
    const sc = (atv.loadout && atv.loadout.scale) || 1.0;
    const mx = atv.pos.x - sinH * (3.0 * sc);
    const mz = atv.pos.z - cosH * (3.0 * sc);
    const my = getTerrainHeight(mx, mz);
    spawnProximityMine(mx, my, mz, atv);
    if (atv.isPlayer) {
      sound.playMine();
      pushKillFeed('PROXIMITY MINE ARMED!', '#f43f5e');
    }
  } else if (uType === 'cloak') {
    atv.utilityCooldown = 14.0;
    atv.cloakTimer = 4.5;
    if (atv.isPlayer) {
      sound.playCloak();
      pushKillFeed('STEALTH CLOAK ENGAGED!', '#a855f7');
    }
  } else if (uType === 'overdrive') {
    atv.utilityCooldown = 10.5;
    atv.overdriveTimer = 3.2;
    atv.speed = Math.max(atv.speed, (atv.loadout ? atv.loadout.maxSpeed : 32) * 1.25);
    if (atv.isPlayer) {
      sound.playOverdrive();
      pushKillFeed('OVERDRIVE TURBO ENGAGED!', '#38bdf8');
    }
  } else {
    return false;
  }

  if (!fromNet && mp.active && atv.isPlayer && typeof sendUtilityEvent === 'function') {
    sendUtilityEvent(uType);
  }
  return true;
}

// ---- Proximity Landmines (HoverTanks glide safely over them!) ----
function spawnProximityMine(x, y, z, owner) {
  const grp = ensureCombatGroup();
  if (!grp) return;
  const g = new THREE.Group();
  g.position.set(x, y + 0.14, z);

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.78, 0.24, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.7 })
  );
  g.add(disc);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), ledMat);
  led.position.y = 0.18;
  g.add(led);
  grp.add(g);

  mines.push({
    x, y, z,
    owner,
    mesh: g,
    ledMat,
    armTimer: 0.85,
    life: 28.0
  });
}

const MINE_DEF = { id: 'mine', damage: 44, splashRadius: 9.5, knockback: 26, color: 0xef4444 };

function updateMines(dt) {
  const t = gfxElapsedTime || 0;
  for (let i = mines.length - 1; i >= 0; i--) {
    const m = mines[i];
    m.life -= dt;
    if (m.armTimer > 0) m.armTimer -= dt;
    m.ledMat.color.setHex(Math.sin(t * 14 + i) > 0 ? 0xff2222 : 0x7f1d1d);

    let triggered = (m.life <= 0);
    if (!triggered && m.armTimer <= 0) {
      for (let j = 0; j < atvs.length; j++) {
        const a = atvs[j];
        if (!a.alive || a.respawnTimer > 0 || !isEnemyVehicle(m.owner, a)) continue;
        // Classic WDL/BattleTanx rule: HoverTanks glide right over ground mines!
        if (a.loadout && a.loadout.hover) continue;
        const dx = a.pos.x - m.x, dz = a.pos.z - m.z;
        if (dx * dx + dz * dz < 8.5 && Math.abs(a.pos.y - m.y) < 2.2) {
          triggered = true;
          break;
        }
      }
    }

    if (triggered) {
      if (m.life > 0) detonateAt(m.x, m.y + 0.8, m.z, MINE_DEF, m.owner, null);
      if (m.mesh.parent) m.mesh.parent.remove(m.mesh);
      mines.splice(i, 1);
    }
  }
}

// ---- Destructible Foundry Shortcut Walls & Smashable Arena Cover ----
function damageDestructible(wall, amount, attacker) {
  if (!wall || !wall.intact) return;
  wall.hp -= amount;
  const dDist = playerATV ? Math.hypot(playerATV.pos.x - wall.x, playerATV.pos.z - wall.z) : 0;
  if (wall.hp <= 0) {
    wall.intact = false;
    if (wall.mesh) wall.mesh.visible = false;
    spawnDebrisBurst(wall.x, wall.y + wall.hh * 0.45, wall.z, wall.debrisColor || 0x64748b, wall.smashableByTank ? 8 : 12);
    if (typeof sound !== 'undefined' && sound.playDebrisSmash) sound.playDebrisSmash(dDist);
    if (!wall.smashableByTank) {
      spawnExplosion(wall.x, wall.y + wall.hh * 0.5, wall.z, 9.5, 0xf59e0b, true);
      if (attacker && attacker.isPlayer) {
        pushKillFeed('SHORTCUT BLASTED OPEN!', '#f59e0b');
      }
    } else {
      spawnParticle(wall.x, wall.y + 0.8, wall.z, 0, 4.5, 0, 0x94a3b8, 0.9);
      if (attacker && attacker.isPlayer) {
        pushKillFeed('COVER SMASHED!', '#cbd5e1');
      }
    }
  } else {
    spawnDebrisBurst(wall.x, wall.y + wall.hh * 0.5, wall.z, wall.debrisColor || 0x64748b, 3);
    if (wall.bodyMat) {
      const dmgFrac = 1 - wall.hp / wall.maxHp;
      wall.bodyMat.color.setRGB(0.39 - dmgFrac * 0.22, 0.45 - dmgFrac * 0.28, 0.54 - dmgFrac * 0.34);
    }
  }
}

// ---- Firing & Projectiles ----
function getActiveWeaponDef(atv, overrideWeapon) {
  const wId = overrideWeapon || atv.weaponType || 'standard';
  if (wId !== 'standard' && WEAPON_DEFS[wId]) return WEAPON_DEFS[wId];
  return (atv.loadout && atv.loadout.weapon) ? atv.loadout.weapon : WEAPON_DEFS.standard;
}

function computeAutoPitch(shooter, muzzlePos, fwdX, fwdZ, projSpeed, projGrav) {
  let bestPitch = projGrav > 15 ? 0.14 : 0.035;
  let bestDist = 135;
  for (let i = 0; i < atvs.length; i++) {
    const t = atvs[i];
    if (!isEnemyVehicle(shooter, t) || !t.alive || t.respawnTimer > 0) continue;
    const dx = t.pos.x - muzzlePos.x;
    const dz = t.pos.z - muzzlePos.z;
    const hd = Math.hypot(dx, dz);
    if (hd < 4 || hd > bestDist) continue;
    const dot = (dx * fwdX + dz * fwdZ) / hd;
    if (dot < 0.96) continue;
    const dy = (t.pos.y + 1.25) - muzzlePos.y;
    const flightT = hd / Math.max(30, projSpeed);
    const gravComp = 0.5 * Math.max(0, projGrav) * flightT * flightT;
    bestPitch = Math.max(-0.22, Math.min(0.38, Math.atan2(dy + gravComp, hd)));
    bestDist = hd;
  }
  return bestPitch;
}

function fireVehicleWeapon(atv, fromNet, overrideWeapon, overrideYaw) {
  if (!atv || !atv.alive || atv.respawnTimer > 0 || atv.tipped) return false;
  if (!fromNet && atv.fireCooldown > 0) return false;

  const wId = overrideWeapon || atv.weaponType || 'standard';
  const def = getActiveWeaponDef(atv, overrideWeapon);

  // Firing breaks stealth cloak
  if (atv.cloakTimer > 0) atv.cloakTimer = 0;

  const diff = DIFFICULTY_CONFIG[config.difficulty] || DIFFICULTY_CONFIG.medium;
  const cdMult = (!atv.isPlayer && !atv.isRemote) ? (diff.fireRateMult || 1.0) : 1.0;
  atv.fireCooldown = def.cooldown * cdMult;
  atv.muzzleFlashTimer = 0.075;
  if (atv.muzzleFlash) atv.muzzleFlash.visible = true;

  // Physical barrel recoil kickback + hull pitch recoil
  atv.barrelRecoilOffset = def.damage >= 38 ? 0.48 : (def.cooldown < 0.25 ? 0.16 : 0.30);
  const massFactor = 1 / Math.max(0.65, (atv.loadout ? atv.loadout.mass : 1.0));
  const recoil = (def.damage >= 40 ? 2.6 : (def.cooldown < 0.25 ? 0.45 : 1.35)) * massFactor;
  atv.suspensionVel = Math.max(-6, (atv.suspensionVel || 0) - recoil);
  atv.visualPitch = (atv.visualPitch || 0) - recoil * 0.04;

  const aimYaw = (typeof overrideYaw === 'number') ? overrideYaw : (atv.heading + (atv.turretYaw || 0));
  const sinH = Math.sin(aimYaw);
  const cosH = Math.cos(aimYaw);
  const rightX = cosH, rightZ = -sinH;
  const sc = (atv.loadout && atv.loadout.scale) || 1.0;
  const muzzlePos = new THREE.Vector3(
    atv.pos.x + sinH * (2.65 * sc),
    atv.pos.y + 1.36 * sc + (atv.suspensionBounce || 0),
    atv.pos.z + cosH * (2.65 * sc)
  );
  const pitch = computeAutoPitch(atv, muzzlePos, sinH, cosH, def.speed, def.gravity);
  const grp = ensureCombatGroup();

  // Cordite muzzle smoke puffs & muzzle light flash
  if (!def.ignoreFrontArmor) {
    for (let sm = 0; sm < 2; sm++) {
      spawnParticle(
        muzzlePos.x + (Math.random() - 0.5) * 0.35,
        muzzlePos.y + 0.1,
        muzzlePos.z + (Math.random() - 0.5) * 0.35,
        sinH * (4.5 + sm * 2.5) + (Math.random() - 0.5) * 2.2,
        1.4 + Math.random() * 1.4,
        cosH * (4.5 + sm * 2.5) + (Math.random() - 0.5) * 2.2,
        0x94a3b8,
        (def.damage >= 38 ? 0.72 : 0.48) * sc
      );
    }
  }
  triggerCombatFlashLight(muzzlePos.x, muzzlePos.y, muzzlePos.z, def.color || 0xffb703, def.damage >= 38 ? 2.8 : 1.6, 22, 0.08);

  const isBeamWeapon = !!(def.bounces || (atv.mods && atv.mods.gun === 'rail') || (atv.loadout && (atv.loadout.classId === 'rhino' || atv.loadout.classId === 'hovertank')));
  const geoKey = `${def.radius.toFixed(2)}`;
  if (!_shellGeoCache[geoKey]) {
    _shellGeoCache[geoKey] = new THREE.SphereGeometry(def.radius, 8, 8);
  }

  for (let s = 0; s < def.count; s++) {
    let yawOff = 0;
    let latOff = 0;
    if (def.count > 1 && def.parallel) {
      latOff = (s - (def.count - 1) / 2) * def.parallel * sc;
      yawOff = def.spread ? (Math.random() - 0.5) * def.spread : 0;
    } else if (def.count > 1) {
      yawOff = (s - (def.count - 1) / 2) * (def.spread || 0.13);
    } else if (def.spread) {
      yawOff = (Math.random() - 0.5) * def.spread;
    }

    const yaw = aimYaw + yawOff;
    const cosP = Math.cos(pitch);
    const vx = Math.sin(yaw) * cosP * def.speed + atv.vel.x * 0.25;
    const vy = Math.sin(pitch) * def.speed;
    const vz = Math.cos(yaw) * cosP * def.speed + atv.vel.z * 0.25;

    const spawnPos = new THREE.Vector3(
      muzzlePos.x + rightX * latOff,
      muzzlePos.y,
      muzzlePos.z + rightZ * latOff
    );

    const mat = new THREE.MeshBasicMaterial({ color: def.color });
    const mesh = new THREE.Mesh(_shellGeoCache[geoKey], mat);
    mesh.position.copy(spawnPos);
    mesh.scale.set(1, 1, def.bounces ? 4.2 : (def.ignoreFrontArmor ? 1.5 : 2.3));
    mesh.rotation.y = yaw;
    grp.add(mesh);

    projectiles.push({
      ownerId: atv.id,
      owner: atv,
      weaponId: wId,
      def,
      pos: spawnPos,
      vel: new THREE.Vector3(vx, vy, vz),
      mesh, mat,
      life: 0,
      maxLife: def.maxLife || 2.8,
      bouncesLeft: def.bounces || 0,
      isBeamWeapon,
      lastBeamPos: isBeamWeapon ? spawnPos.clone() : null,
      smokeAcc: 0
    });
  }

  const shotDist = atv.isPlayer ? 0 : (playerATV ? atv.pos.distanceTo(playerATV.pos) : 0);
  if (shotDist < 135) {
    sound.playWeaponShot({
      weaponId: wId,
      def,
      classId: (atv.loadout && atv.loadout.classId) || atv.tankClass || 'abrams',
      gunMod: (atv.mods && atv.mods.gun) || 'stock',
      isPlayer: !!atv.isPlayer,
      dist: shotDist
    });
  }
  if (atv.isPlayer) {
    if (typeof addCameraShake === 'function') {
      addCameraShake(def.damage >= 38 ? 0.36 : (def.cooldown < 0.25 ? 0.06 : 0.16));
    }
    if (def.damage >= 38) addCameraFovKick(-2.4);
  }

  if (!fromNet && wId !== 'standard') {
    atv.weaponAmmo -= 1;
    if (atv.weaponAmmo <= 0) {
      atv.weaponType = 'standard';
      atv.weaponAmmo = 0;
    }
  }

  if (!fromNet && mp.active && atv.isPlayer && typeof sendFireEvent === 'function') {
    sendFireEvent(wId, aimYaw);
  }
  return true;
}

function getSafeRespawnPoint() {
  let best = { x: 0, z: 0 };
  let bestMinDist = -1;
  for (let attempt = 0; attempt < 16; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 36 + Math.random() * Math.min(115, BOWL_START_RADIUS - 45);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (typeof isInLavaZone === 'function' && isInLavaZone(x, z, 0)) continue;
    if (currentMapId === 'metro_city' && !_isSpotClearOfHazards(x, z, 4)) continue;
    let minD = Infinity;
    for (let i = 0; i < atvs.length; i++) {
      const a = atvs[i];
      if (!a.alive || a.respawnTimer > 0) continue;
      const d = Math.hypot(a.pos.x - x, a.pos.z - z);
      if (d < minD) minD = d;
    }
    if (minD > bestMinDist) {
      bestMinDist = minD;
      best = { x, z };
    }
  }
  return best;
}

function respawnVehicle(atv) {
  let pt = getSafeRespawnPoint();
  if (modeState.type === 'ctf' && atv.team && modeState.ctf.bases[atv.team]) {
    const base = modeState.ctf.bases[atv.team];
    const spreadAng = Math.random() * Math.PI * 2;
    pt = findClearArenaSpot(base.x + Math.cos(spreadAng) * 14, base.z + Math.sin(spreadAng) * 14);
  }
  const yOff = (atv.loadout && atv.loadout.hover) ? 0.85 : 0.5;
  atv.pos.set(pt.x, getTerrainHeight(pt.x, pt.z) + yOff, pt.z);
  atv.vel.set(0, 0, 0);
  atv.speed = 0;
  atv.heading = Math.atan2(-pt.x, -pt.z);
  atv.hp = atv.maxHp || MAX_HP;
  atv.tipped = false;
  atv.tipTimer = 0;
  atv.stabilityRisk = 0;
  atv.respawnTimer = 0;
  atv.spawnShieldTimer = SPAWN_SHIELD_DURATION;
  atv.cloakTimer = 0;
  atv.overdriveTimer = 0;
  atv.weaponType = 'standard';
  atv.weaponAmmo = 0;
  atv.turretYaw = 0;
  atv.barrelRecoilOffset = 0;
  atv.hadTargetLock = false;
  atv.killStreak = 0;
  atv.group.visible = true;
  updateHealthBarSprite(atv);
  if (atv.isPlayer) sound.playRespawn();
}

function checkLastTankStanding() {
  if (!matchActive || matchEndDelayTimer > 0) return;
  if (modeState.type !== 'deathmatch') return;
  if (atvs.length <= 1) return;
  const aliveList = atvs.filter((a) => a.alive);
  if (aliveList.length <= 1) {
    matchEndDelayTimer = 1.6;
    finalSlowMoTimer = 1.05;
    triggerAnnouncer('KNOCKOUT!', 'LAST TANK STANDING!', '#facc15', true, 'knockout');
  }
}

function getDirectHitZone(target, hitX, hitZ) {
  const dx = hitX - target.pos.x;
  const dz = hitZ - target.pos.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.001) return 'side';
  const fwdX = Math.sin(target.heading);
  const fwdZ = Math.cos(target.heading);
  const dot = (dx * fwdX + dz * fwdZ) / len;
  if (dot > 0.52) return 'front';
  if (dot < -0.52) return 'rear';
  return 'side';
}

function showHitIndicator(label, colorClass) {
  const el = document.getElementById('hit-indicator');
  if (!el) return;
  el.textContent = label;
  el.className = `wdl-event-line font-arcade text-[10px] sm:text-xs font-bold uppercase tracking-wider ${colorClass}`;
  el.classList.remove('hidden');
  hitIndicatorTimer = 0.72;
}

function applyVehicleDamage(target, amount, attacker, knockX, knockZ, knockForce, hitZone, ignoreFrontArmor, isRam) {
  if (!target || !target.alive || target.respawnTimer > 0) return;
  const isAuth = (!mp.active || mp.isHost);
  if (!isAuth) return;

  if (target.spawnShieldTimer > 0) return;
  // No friendly fire in Capture the Flag team battles
  if (attacker && attacker !== target && !isEnemyVehicle(attacker, target)) return;

  // Directional armor multiplier applies on direct hits (Inferno flamethrower ignores front armor!)
  let armorMult = 1.0;
  if (hitZone && target.armor && typeof target.armor[hitZone] === 'number') {
    if (!(ignoreFrontArmor && hitZone === 'front')) {
      armorMult = target.armor[hitZone];
    }
  }

  const shieldMult = target.shieldBoostTimer > 0 ? 0.5 : 1.0;
  const dmg = Math.max(1, Math.round(amount * armorMult * shieldMult));
  target.hp = Math.max(0, target.hp - dmg);
  updateHealthBarSprite(target);

  if (hitZone === 'front' && !ignoreFrontArmor) {
    for (let i = 0; i < 4; i++) {
      spawnParticle(target.pos.x, target.pos.y + 1.3, target.pos.z, (Math.random() - 0.5) * 9, 5 + Math.random() * 4, (Math.random() - 0.5) * 9, 0x93c5fd, 0.45);
    }
  } else if (hitZone === 'rear') {
    for (let i = 0; i < 6; i++) {
      spawnParticle(target.pos.x, target.pos.y + 1.3, target.pos.z, (Math.random() - 0.5) * 11, 6 + Math.random() * 5, (Math.random() - 0.5) * 11, 0xfef08a, 0.65);
    }
  }

  if (knockForce > 0) {
    const massDiv = Math.max(0.75, target.loadout ? target.loadout.mass : 1.0);
    const effKnock = knockForce / massDiv;
    target.vel.x += knockX * effKnock;
    target.vel.z += knockZ * effKnock;
    target.vel.y = Math.max(target.vel.y, Math.min(13, effKnock * 0.34));
    target.grounded = false;
    target.suspensionVel = (target.suspensionVel || 0) - Math.min(5, effKnock * 0.16);
    if (effKnock >= 26 && !target.tipped && !(target.loadout && target.loadout.hover)) {
      target.triggerTipOver(Math.random() < 0.5 ? 1 : -1);
    }
  }

  const isFatal = target.hp <= 0;
  const impDist = ((attacker && attacker.isPlayer) || target.isPlayer) ? 0 : (playerATV ? target.pos.distanceTo(playerATV.pos) : 999);
  if (attacker && attacker.isPlayer && attacker !== target) {
    sound.playImpact({ isFatal, hitZone, isFlame: !!ignoreFrontArmor, dist: 0 });
    if (hitZone === 'rear' || isFatal) triggerHitStop(isFatal ? 0.045 : 0.028);
    if (ignoreFrontArmor && hitZone === 'front') showHitIndicator(`ARMOR MELT -${dmg}`, 'text-orange-300');
    else if (hitZone === 'rear') showHitIndicator(`REAR CRIT! -${dmg}`, 'text-amber-300');
    else if (hitZone === 'front') showHitIndicator(`FRONT ARMOR -${dmg}`, 'text-sky-300');
    else if (hitZone === 'side') showHitIndicator(`HIT -${dmg}`, 'text-white');
  } else if (target.isPlayer) {
    sound.playImpact({ isFatal, hitZone, isFlame: !!ignoreFrontArmor, dist: 0 });
    if (attacker && attacker !== target) triggerDirectionalThreat(attacker.pos);
    if (hitZone === 'rear' || isFatal) triggerHitStop(isFatal ? 0.045 : 0.028);
    if (typeof addCameraShake === 'function') addCameraShake(hitZone === 'rear' ? 0.78 : (hitZone === 'front' ? 0.28 : 0.48));
    flashDamageVignette(hitZone);
    if (hitZone === 'rear') showHitIndicator(`REAR HIT! -${dmg}`, 'text-red-400');
    else if (hitZone === 'front' && !ignoreFrontArmor) showHitIndicator(`ARMOR BLOCK -${dmg}`, 'text-sky-300');
  } else if (impDist < 95 && hitZone) {
    sound.playImpact({ isFatal, hitZone, isFlame: !!ignoreFrontArmor, dist: impDist });
  }

  if (isFatal) {
    spawnExplosion(target.pos.x, target.pos.y + 1.4, target.pos.z, 10.5, 0xff5500, true);
    spawnTankWreck(target);
    if (target.isPlayer && typeof addCameraShake === 'function') addCameraShake(1.15);
    target.deaths += 1;
    target.killStreak = 0;
    if (modeState.type === 'ctf') {
      ['blue', 'red'].forEach((tm) => {
        const fl = modeState.ctf.flags[tm];
        if (fl.carrierId === target.id) {
          fl.carrierId = '';
          fl.atBase = false;
          fl.dropTimer = 16.0;
          fl.x = target.pos.x;
          fl.z = target.pos.z;
          fl.y = getTerrainHeight(fl.x, fl.z);
          pushKillFeed(`${tm.toUpperCase()} FLAG DROPPED!`, tm === 'blue' ? '#38bdf8' : '#ef4444');
        }
      });
    }
    if (modeState.type === 'deathmatch') {
      target.lives = Math.max(0, target.lives - 1);
    }
    if (attacker && attacker !== target) {
      const isFirstBlood = atvs.every((a) => (a.kills || 0) === 0);
      attacker.kills += 1;
      attacker.killStreak = (attacker.killStreak || 0) + 1;
      const taunt = WDL_TAUNTS[Math.floor(Math.random() * WDL_TAUNTS.length)];
      pushKillFeed(`${attacker.name} ${taunt} ${target.name}!`, attacker.color);

      if (attacker.killStreak >= 3) {
        triggerAnnouncer('WDL RAMPAGE!', `${attacker.name.toUpperCase()} — ${attacker.killStreak} TANK STREAK!`, '#ef4444', true, 'rampage');
      } else if (attacker.killStreak === 2) {
        triggerAnnouncer('DOUBLE WRECK!', `${attacker.name.toUpperCase()} IS ON FIRE!`, '#f97316', false, 'double_wreck');
      } else if (isFirstBlood) {
        triggerAnnouncer('FIRST BLOOD!', `${attacker.name.toUpperCase()} DRAWS FIRST METAL!`, '#facc15', false, 'first_blood');
      } else if (isRam) {
        triggerAnnouncer('HEAVY METAL CRUSH!', `${attacker.name.toUpperCase()} RAMMED ${target.name.toUpperCase()}!`, '#38bdf8', false, 'heavy_crush');
      } else if (hitZone === 'rear') {
        triggerAnnouncer('REAR ARMOR SHREDDED!', `${attacker.name.toUpperCase()} CRIT ${target.name.toUpperCase()}!`, '#facc15', false, 'rear_shred');
      } else if (announcerPack === 'willie' && Math.random() < 0.35) {
        triggerAnnouncer('PUBLIC DOMAIN!', `${target.name.toUpperCase()} IS FREE TO USE!`, '#facc15', false, 'crater');
      }
    } else {
      pushKillFeed(`${target.name} WAS DESTROYED!`, target.color);
    }

    if (modeState.type !== 'deathmatch' || target.lives > 0) {
      target.respawnTimer = RESPAWN_DELAY;
      target.group.visible = false;
    } else {
      target.alive = false;
      target.respawnTimer = 0;
      target.group.visible = false;
      pushKillFeed(`${target.name} ELIMINATED!`, '#ef4444');
      checkLastTankStanding();
    }
  }
}

function detonateAt(x, y, z, def, attacker, directTarget) {
  const isFlame = !!def.ignoreFrontArmor;
  const isBig = (def.id === 'nuke' || def.splashRadius >= 10);
  if (!isFlame) {
    spawnExplosion(x, y, z, def.splashRadius, def.color, isBig);
    if (def.id === 'nuke' && typeof sound !== 'undefined' && sound.playVoiceLine) {
      sound.playVoiceLine('crater', false);
    }
    if (y <= getTerrainHeight(x, z) + 2.5 && typeof spawnScorchDecal === 'function') {
      spawnScorchDecal(x, z, Math.max(2.6, def.splashRadius * 0.65));
    }
    if (!directTarget) {
      const tDist = playerATV ? Math.hypot(playerATV.pos.x - x, playerATV.pos.z - z) : 0;
      sound.playImpact({ isTerrain: true, splashRadius: def.splashRadius, dist: tDist });
    }
  } else {
    spawnParticle(x, y, z, (Math.random() - 0.5) * 4, 3.5, (Math.random() - 0.5) * 4, 0xff6b00, 0.72);
  }

  const isAuth = (!mp.active || mp.isHost);
  if (!isAuth) return;

  for (let i = 0; i < atvs.length; i++) {
    const a = atvs[i];
    if (!a.alive || a.respawnTimer > 0) continue;
    const dx = a.pos.x - x;
    const dy = (a.pos.y + 1.1) - y;
    const dz = a.pos.z - z;
    const d = Math.hypot(dx, dy, dz);
    if (a === directTarget) {
      const hLen = Math.max(0.01, Math.hypot(dx, dz));
      const hitZone = getDirectHitZone(a, x, z);
      applyVehicleDamage(a, def.damage, attacker, dx / hLen, dz / hLen, def.knockback, hitZone, isFlame);
    } else if (d < def.splashRadius) {
      const selfMult = (a === attacker) ? 0.30 : 1.0;
      const falloff = 1 - (d / def.splashRadius) * 0.72;
      const hLen = Math.max(0.01, Math.hypot(dx, dz));
      applyVehicleDamage(a, def.damage * falloff * selfMult, attacker, dx / hLen, dz / hLen, def.knockback * falloff, null, isFlame);
    }
  }

  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (!b.intact || b.fuseTimer > 0) continue;
    const d = Math.hypot(b.x - x, b.z - z);
    if (d < def.splashRadius + 1.8) {
      b.fuseTimer = 0.08 + Math.random() * 0.08;
      b.fuseAttacker = attacker;
    }
  }

  // Damage nearby destructible shortcut walls & smashable cover
  for (let i = 0; i < destructibles.length; i++) {
    const w = destructibles[i];
    if (!w.intact) continue;
    const d = Math.hypot(w.x - x, w.z - z);
    if (d < def.splashRadius + Math.max(w.hw, w.hd)) {
      damageDestructible(w, def.damage * 0.85, attacker);
    }
  }
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      if (p.isBeamWeapon && p.lastBeamPos) {
        spawnBeamSegment(p.lastBeamPos, p.pos, p.def.color || 0x38bdf8, p.def.radius * 0.45);
      }
      if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
      p.mat.dispose();
      projectiles.splice(i, 1);
      continue;
    }

    // Homing micro-rocket guidance (Hornet)
    if (p.def.homing > 0) {
      let best = null, bestD = 95;
      for (let j = 0; j < atvs.length; j++) {
        const a = atvs[j];
        if (!isEnemyVehicle(p.owner, a) || !a.alive || a.respawnTimer > 0 || a.cloakTimer > 0) continue;
        const d = p.pos.distanceTo(a.pos);
        if (d < bestD) { bestD = d; best = a; }
      }
      if (best) {
        const curSpd = p.vel.length();
        const desired = new THREE.Vector3(best.pos.x - p.pos.x, (best.pos.y + 1.2) - p.pos.y, best.pos.z - p.pos.z).normalize();
        const curDir = p.vel.clone().normalize();
        curDir.lerp(desired, Math.min(1, dt * p.def.homing)).normalize();
        p.vel.copy(curDir.multiplyScalar(curSpd));
        p.mesh.rotation.y = Math.atan2(p.vel.x, p.vel.z);
      }
    }

    p.vel.y -= p.def.gravity * dt;
    p.pos.addScaledVector(p.vel, dt);
    p.mesh.position.copy(p.pos);

    // Curling smoke trails for homing rockets and heavy mortar / nuke shells
    if (p.def.homing > 0 || p.def.gravity >= 16 || p.weaponId === 'nuke') {
      p.smokeAcc = (p.smokeAcc || 0) + dt;
      if (p.smokeAcc >= 0.035) {
        p.smokeAcc = 0;
        spawnParticle(
          p.pos.x, p.pos.y, p.pos.z,
          (Math.random() - 0.5) * 1.2, 0.8, (Math.random() - 0.5) * 1.2,
          p.def.homing > 0 ? 0xe2e8f0 : 0x475569,
          p.def.homing > 0 ? 0.36 : 0.48
        );
      }
    }

    let hit = false;
    let directTarget = null;
    let bounced = false;

    // 1. Direct hit against vehicles
    for (let j = 0; j < atvs.length; j++) {
      const a = atvs[j];
      if (!isEnemyVehicle(p.owner, a) || !a.alive || a.respawnTimer > 0) continue;
      const sc = (a.loadout && a.loadout.scale) || 1.0;
      const hr = (a.loadout && a.loadout.hitRadius) || 2.5;
      const dx = p.pos.x - a.pos.x;
      const dy = p.pos.y - (a.pos.y + 1.15 * sc);
      const dz = p.pos.z - a.pos.z;
      if (dx * dx + dz * dz < hr * hr && Math.abs(dy) < 2.15 * sc) {
        hit = true;
        directTarget = a;
        break;
      }
    }

    // 2. Destructible foundry walls (bounce rail lasers or blow open cover!)
    if (!hit) {
      for (let j = 0; j < destructibles.length; j++) {
        const w = destructibles[j];
        if (!w.intact) continue;
        const dx = p.pos.x - w.x, dz = p.pos.z - w.z;
        if (Math.abs(dx) < w.hw + 0.5 && Math.abs(dz) < w.hd + 0.5 && p.pos.y < w.y + w.hh) {
          damageDestructible(w, p.def.damage, p.owner);
          if (p.bouncesLeft > 0) {
            p.bouncesLeft -= 1;
            if (Math.abs(dx) / w.hw > Math.abs(dz) / w.hd) p.vel.x *= -1;
            else p.vel.z *= -1;
            p.mesh.rotation.y = Math.atan2(p.vel.x, p.vel.z);
            spawnParticle(p.pos.x, p.pos.y, p.pos.z, 0, 5, 0, p.def.color, 0.55);
            const rDist = playerATV ? playerATV.pos.distanceTo(p.pos) : 0;
            sound.playRicochet(rDist, true);
            bounced = true;
          } else {
            hit = true;
          }
          break;
        }
      }
    }

    // 3. Explosive barrels
    if (!hit && !bounced) {
      for (let j = 0; j < barrels.length; j++) {
        const b = barrels[j];
        if (!b.intact) continue;
        const dx = p.pos.x - b.x, dz = p.pos.z - b.z;
        if (dx * dx + dz * dz < 2.6 && Math.abs(p.pos.y - (b.y + 1.0)) < 2.0) {
          hit = true;
          detonateBarrel(b, p.owner);
          break;
        }
      }
    }

    // 4. Terrain impact
    if (!hit && !bounced) {
      const gy = getTerrainHeight(p.pos.x, p.pos.z);
      if (p.pos.y <= gy + 0.15) {
        p.pos.y = gy + 0.15;
        hit = true;
      }
    }

    // 5. Obstacles / solid city buildings / train / arena rim (bounce rail/plasma bolts once!)
    if (!hit && !bounced) {
      for (let j = 0; j < boxObstacles.length; j++) {
        const bo = boxObstacles[j];
        const dx = p.pos.x - bo.x, dz = p.pos.z - bo.z;
        const maxH = bo.hh || 18;
        if (Math.abs(dx) < bo.hw + 0.45 && Math.abs(dz) < bo.hd + 0.45 && p.pos.y < maxH) {
          if (p.bouncesLeft > 0) {
            p.bouncesLeft -= 1;
            if (Math.abs(dx) / bo.hw > Math.abs(dz) / bo.hd) p.vel.x *= -1;
            else p.vel.z *= -1;
            p.mesh.rotation.y = Math.atan2(p.vel.x, p.vel.z);
            spawnParticle(p.pos.x, p.pos.y, p.pos.z, 0, 5, 0, p.def.color, 0.55);
            const rDist = playerATV ? playerATV.pos.distanceTo(p.pos) : 0;
            sound.playRicochet(rDist, true);
            bounced = true;
          } else {
            hit = true;
          }
          break;
        }
      }
    }
    if (!hit && !bounced) {
      for (let j = 0; j < obstacles.length; j++) {
        const o = obstacles[j];
        const dx = p.pos.x - o.x, dz = p.pos.z - o.z;
        const r = o.radius + 0.5;
        if (dx * dx + dz * dz < r * r) {
          if (p.bouncesLeft > 0) {
            p.bouncesLeft -= 1;
            const d = Math.max(0.01, Math.hypot(dx, dz));
            const nx = dx / d, nz = dz / d;
            const vn = p.vel.x * nx + p.vel.z * nz;
            p.vel.x -= 2 * vn * nx; p.vel.z -= 2 * vn * nz;
            p.mesh.rotation.y = Math.atan2(p.vel.x, p.vel.z);
            const rDist = playerATV ? playerATV.pos.distanceTo(p.pos) : 0;
            sound.playRicochet(rDist, true);
            bounced = true;
          } else {
            hit = true;
          }
          break;
        }
      }
    }
    if (!hit && !bounced && currentMapId === 'iron_rail' && ironRailTrain) {
      for (let j = 0; j < ironRailTrain.cars.length; j++) {
        const car = ironRailTrain.cars[j];
        if (Math.hypot(p.pos.x - car.x, p.pos.z - car.z) < 4.2 && p.pos.y < IRON_RAIL_Y + 5.6) {
          hit = true; break;
        }
      }
    }
    if (!hit && !bounced && Math.hypot(p.pos.x, p.pos.z) > BOWL_EDGE_RADIUS) {
      hit = true;
    }

    // Emit glowing ionized beam segments along rail/plasma path
    if (p.isBeamWeapon && p.lastBeamPos) {
      if (bounced || hit || p.pos.distanceToSquared(p.lastBeamPos) >= 36) {
        spawnBeamSegment(p.lastBeamPos, p.pos, p.def.color || 0x38bdf8, p.def.radius * 0.45);
        p.lastBeamPos.copy(p.pos);
      }
    }

    if (hit) {
      detonateAt(p.pos.x, p.pos.y, p.pos.z, p.def, p.owner, directTarget);
      if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
      p.mat.dispose();
      projectiles.splice(i, 1);
    }
  }
}

// ---- Arena Powerup Pickups (includes WDL Teleporter Warp!) ----
const PICKUP_SPECS = [
  { type: 'health',   label: 'REPAIR +40',    color: 0x22c55e, hex: '#22c55e' },
  { type: 'spread',   label: 'TRIPLE SHOT',   color: 0xf97316, hex: '#f97316' },
  { type: 'rapid',    label: 'AUTOCANNON',    color: 0xfacc15, hex: '#facc15' },
  { type: 'shield',   label: 'ARMOR SHIELD',  color: 0x38bdf8, hex: '#38bdf8' },
  { type: 'health',   label: 'REPAIR +40',    color: 0x22c55e, hex: '#22c55e' },
  { type: 'nuke',     label: 'MEGA MORTAR',   color: 0xc084fc, hex: '#c084fc' },
  { type: 'teleport', label: 'WARP TELEPORT', color: 0xe879f9, hex: '#e879f9' },
  { type: 'rapid',    label: 'AUTOCANNON',    color: 0xfacc15, hex: '#facc15' }
];

function spawnArenaPickups() {
  const grp = ensureCombatGroup();
  if (!grp) return;
  const ringR = Math.min(92, BOWL_START_RADIUS * 0.44);

  for (let i = 0; i < PICKUP_SPECS.length; i++) {
    const spec = PICKUP_SPECS[i];
    const ang = (i / PICKUP_SPECS.length) * Math.PI * 2 + 0.35;
    const r = (i === 5) ? 0 : (i % 2 === 0 ? ringR * 0.65 : ringR);
    let x = Math.cos(ang) * r;
    let z = Math.sin(ang) * r;
    if (currentMapId === 'metro_city') {
      const clr = findClearArenaSpot(x, z);
      x = clr.x; z = clr.z;
    }
    if (typeof isInLavaZone === 'function' && isInLavaZone(x, z, 0)) {
      x *= 0.45; z *= 0.45;
    }
    const y = getTerrainHeight(x, z);

    const g = new THREE.Group();
    g.position.set(x, y, z);

    const ringMat = new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.85, 20), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    g.add(ring);

    const iconMat = new THREE.MeshStandardMaterial({
      color: spec.color, emissive: spec.color, emissiveIntensity: 0.48, roughness: 0.25, metalness: 0.35
    });
    let icon;
    if (spec.type === 'health') {
      icon = new THREE.Group();
      icon.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 0.45), iconMat));
      icon.add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.4, 0.45), iconMat));
    } else if (spec.type === 'shield' || spec.type === 'teleport') {
      icon = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), iconMat);
    } else {
      icon = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.0, 1.25), iconMat);
    }
    icon.position.y = 1.65;
    g.add(icon);

    grp.add(g);
    pickups.push({
      id: i, type: spec.type, label: spec.label, color: spec.color, hex: spec.hex,
      x, y, z, group: g, icon, active: true, respawnTimer: 0
    });
  }
}

function applyPickupToVehicle(atv, pk) {
  if (pk.type === 'overcharge') {
    atv.hp = Math.min(atv.maxHp || MAX_HP, atv.hp + 60);
    atv.shieldBoostTimer = Math.max(atv.shieldBoostTimer, 7.0);
    atv.overdriveTimer = Math.max(atv.overdriveTimer, 3.0);
    atv.weaponType = Math.random() < 0.5 ? 'nuke' : 'spread';
    atv.weaponAmmo = WEAPON_DEFS[atv.weaponType].ammo;
    updateHealthBarSprite(atv);
    if (atv.isPlayer) addCameraFovKick(5.5);
    triggerAnnouncer('OVERCHARGE CLAIMED!', `${atv.name.toUpperCase()} SEIZED THE GOLDEN CRATE!`, '#facc15', false, 'overcharge_claimed');
  } else if (pk.type === 'health') {
    atv.hp = Math.min(atv.maxHp || MAX_HP, atv.hp + 40);
    updateHealthBarSprite(atv);
  } else if (pk.type === 'shield') {
    atv.shieldBoostTimer = 6.5;
    updateHealthBarSprite(atv);
  } else if (pk.type === 'teleport') {
    const pt = getSafeRespawnPoint();
    spawnExplosion(atv.pos.x, atv.pos.y + 1.2, atv.pos.z, 4.0, 0xe879f9, false);
    atv.pos.set(pt.x, getTerrainHeight(pt.x, pt.z) + 0.6, pt.z);
    atv.vel.set(0, 0, 0);
    atv.spawnShieldTimer = Math.max(atv.spawnShieldTimer, 1.2);
    if (atv.isPlayer) sound.playTeleport();
  } else if (WEAPON_DEFS[pk.type]) {
    atv.weaponType = pk.type;
    atv.weaponAmmo = WEAPON_DEFS[pk.type].ammo;
  }
  pk.active = false;
  pk.respawnTimer = pk.oneShot ? 9999 : 14.0;
  pk.icon.visible = false;
  if (pk.oneShot && pk.group) pk.group.visible = false;
  if (atv.isPlayer) {
    if (pk.type !== 'teleport') sound.playPowerup();
    pushKillFeed(`PICKED UP ${pk.label}!`, pk.hex);
  }
}

function updatePickups(dt) {
  const t = gfxElapsedTime || 0;
  for (let i = 0; i < pickups.length; i++) {
    const pk = pickups[i];
    if (!pk.active) {
      if (pk.oneShot) continue;
      pk.respawnTimer -= dt;
      if (pk.respawnTimer <= 0) {
        pk.active = true;
        pk.icon.visible = true;
      }
      continue;
    }
    pk.icon.rotation.y += dt * 2.1;
    pk.icon.position.y = 1.65 + Math.sin(t * 3.2 + pk.id) * 0.25;

    for (let j = 0; j < atvs.length; j++) {
      const a = atvs[j];
      if (!a.alive || a.respawnTimer > 0) continue;
      if (pk.type === 'health' && a.hp >= (a.maxHp || MAX_HP)) continue;
      const dx = a.pos.x - pk.x, dz = a.pos.z - pk.z;
      if (dx * dx + dz * dz < 11.5 && Math.abs(a.pos.y - pk.y) < 4.0) {
        applyPickupToVehicle(a, pk);
        break;
      }
    }
  }
}

// ---- Destructible Explosive Red Fuel Barrels ----
const BARREL_DEF = { id: 'barrel', damage: 46, splashRadius: 11.5, knockback: 28, color: 0xff4500 };

function spawnArenaBarrels() {
  const grp = ensureCombatGroup();
  if (!grp) return;

  const cylGeo = new THREE.CylinderGeometry(0.68, 0.68, 1.85, 10);
  const bandGeo = new THREE.CylinderGeometry(0.71, 0.71, 0.34, 10);
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.35 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.2 });

  const clusterCount = 12;
  const maxR = Math.min(130, BOWL_START_RADIUS * 0.65);

  for (let c = 0; c < clusterCount; c++) {
    const ang = (c / clusterCount) * Math.PI * 2 + 0.18;
    const dist = (c % 2 === 0 ? 0.38 : 0.78) * maxR;
    const cx = Math.cos(ang) * dist;
    const cz = Math.sin(ang) * dist;
    if (typeof isInLavaZone === 'function' && isInLavaZone(cx, cz, 0)) continue;
    if (currentMapId === 'metro_city' && !_isSpotClearOfHazards(cx, cz, 4)) continue;
    const countInCluster = (c % 3 === 0) ? 3 : 2;

    for (let k = 0; k < countInCluster; k++) {
      const ka = k * 2.1 + c;
      const bx = cx + Math.cos(ka) * 1.9;
      const bz = cz + Math.sin(ka) * 1.9;
      const by = getTerrainHeight(bx, bz);

      const bg = new THREE.Group();
      bg.position.set(bx, by + 0.92, bz);
      const body = new THREE.Mesh(cylGeo, redMat);
      body.castShadow = graphicsQuality === 'high';
      bg.add(body);
      const band = new THREE.Mesh(bandGeo, stripeMat);
      bg.add(band);
      grp.add(bg);

      barrels.push({ x: bx, y: by, z: bz, mesh: bg, intact: true, fuseTimer: 0, fuseAttacker: null });
    }
  }
}

function detonateBarrel(b, attacker) {
  if (!b || !b.intact) return;
  b.intact = false;
  b.fuseTimer = 0;
  b.mesh.visible = false;
  detonateAt(b.x, b.y + 1.1, b.z, BARREL_DEF, attacker, null);
}

function updateBarrels(dt) {
  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (!b.intact) continue;
    if (b.fuseTimer > 0) {
      b.fuseTimer -= dt;
      if (b.fuseTimer <= 0) detonateBarrel(b, b.fuseAttacker);
      continue;
    }
    for (let j = 0; j < atvs.length; j++) {
      const a = atvs[j];
      if (!a.alive || a.respawnTimer > 0) continue;
      const dx = a.pos.x - b.x, dz = a.pos.z - b.z;
      if (dx * dx + dz * dz < 4.5 && Math.abs(a.pos.y - b.y) < 2.5) {
        detonateBarrel(b, a);
        break;
      }
    }
  }
}

// ---- Vehicle-to-Vehicle Ramming Collisions (Heavy Goliath & Turbo Ram crush light tanks!) ----
function updateVehicleRamming() {
  if (mp.active && !mp.isHost) return;
  for (let i = 0; i < atvs.length; i++) {
    const a = atvs[i];
    if (!a.alive || a.respawnTimer > 0) continue;
    for (let j = i + 1; j < atvs.length; j++) {
      const b = atvs[j];
      if (!b.alive || b.respawnTimer > 0) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      const rA = (a.loadout && a.loadout.hitRadius) || 2.5;
      const rB = (b.loadout && b.loadout.hitRadius) || 2.5;
      const minDist = (rA + rB) * 0.72;
      if (d < minDist && d > 0.01 && Math.abs(a.pos.y - b.pos.y) < 3.0) {
        const nx = dx / d, nz = dz / d;
        const overlap = minDist - d;
        const mA = a.loadout ? a.loadout.mass : 1.0;
        const mB = b.loadout ? b.loadout.mass : 1.0;
        const totM = mA + mB;
        a.pos.x -= nx * overlap * (mB / totM);
        a.pos.z -= nz * overlap * (mB / totM);
        b.pos.x += nx * overlap * (mA / totM);
        b.pos.z += nz * overlap * (mA / totM);

        const relSpd = Math.hypot(a.vel.x - b.vel.x, a.vel.z - b.vel.z);
        // Each tank's own closing speed INTO the other tank (before bounce impulse)
        const approachA = a.vel.x * nx + a.vel.z * nz;
        const approachB = -(b.vel.x * nx + b.vel.z * nz);
        const vn = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
        if (vn < 0) {
          const impulse = -vn * 1.15;
          a.vel.x -= nx * impulse * (mB / totM);
          a.vel.z -= nz * impulse * (mB / totM);
          b.vel.x += nx * impulse * (mA / totM);
          b.vel.z += nz * impulse * (mA / totM);
          a.speed *= 0.85;
          b.speed *= 0.85;
        }
        if (relSpd > 16 && isEnemyVehicle(a, b)) {
          const ramA = (a.loadout ? a.loadout.ramBonus : 1.0) * (a.overdriveTimer > 0 ? 1.5 : 1.0);
          const ramB = (b.loadout ? b.loadout.ramBonus : 1.0) * (b.overdriveTimer > 0 ? 1.5 : 1.0);
          const isTurboRam = ramA > 1.2 || ramB > 1.2;
          let landedRam = false;
          // Only deal ram damage if the heavier/ramming tank is actually driving INTO the target
          // (so a light tank bumping a stationary heavy tank won't blow itself up, while head-on collisions still crush!)
          if (approachA > 11 && mA * ramA > mB * 1.15 && (a.ramCooldown || 0) <= 0) {
            a.ramCooldown = 0.7;
            const effSpdA = Math.min(relSpd, approachA + Math.max(0, approachB));
            const dmg = Math.min(34, Math.round((effSpdA - 12) * 0.65 * (mA / mB) * ramA));
            if (dmg >= 6) {
              applyVehicleDamage(b, dmg, a, nx, nz, 18 * (mA / mB), null, false, true);
              landedRam = true;
            }
          }
          if (approachB > 11 && mB * ramB > mA * 1.15 && (b.ramCooldown || 0) <= 0) {
            b.ramCooldown = 0.7;
            const effSpdB = Math.min(relSpd, approachB + Math.max(0, approachA));
            const dmg = Math.min(34, Math.round((effSpdB - 12) * 0.65 * (mB / mA) * ramB));
            if (dmg >= 6) {
              applyVehicleDamage(a, dmg, b, -nx, -nz, 18 * (mB / mA), null, false, true);
              landedRam = true;
            }
          }
          if (landedRam || ((a.ramCooldown || 0) <= 0 && (b.ramCooldown || 0) <= 0 && vn < -10)) {
            if (!landedRam) { a.ramCooldown = 0.35; b.ramCooldown = 0.35; }
            const ramDist = (a.isPlayer || b.isPlayer) ? 0 : (playerATV ? Math.hypot(playerATV.pos.x - a.pos.x, playerATV.pos.z - a.pos.z) : 999);
            if (ramDist < 90) sound.playRamImpact(relSpd, isTurboRam, ramDist);
            if (landedRam && (a.isPlayer || b.isPlayer) && isTurboRam) triggerHitStop(0.028);
          }
        }
      }
    }
  }
}

// ---- Smashable Tactical Cover Props Across All Arenas ----
function _isSpotClearOfHazards(x, z, pad) {
  const p = pad || 8;
  const r = Math.hypot(x, z);
  if (r > BOWL_START_RADIUS - 14) return false;
  if (typeof isInLavaZone === 'function' && isInLavaZone(x, z, 0)) return false;
  if (currentMapId === 'steel_mill' && typeof getSteelMillLavaFactor === 'function' && getSteelMillLavaFactor(x, z) > 0.15) return false;
  if (currentMapId === 'iron_rail' && Math.abs(r - IRON_RAIL_RADIUS) < 15) return false;
  const y = getBaseTerrainHeight(x, z);
  if (currentMapId === 'timber_creek' && y < CREEK_WATER_Y + 0.9) return false;
  if (currentMapId === 'frozen_basin' && typeof getIceLakeFactor === 'function' && getIceLakeFactor(x, z) > 0.25) return false;
  if (currentMapId === 'desert_dunes' && typeof getDesertOasisFactor === 'function' && getDesertOasisFactor(x, z) > 0.25) return false;
  for (let i = 0; i < ramps.length; i++) {
    if (Math.hypot(x - ramps[i].x, z - ramps[i].z) < Math.max(ramps[i].width, ramps[i].length) * 0.75 + p) return false;
  }
  for (let i = 0; i < bridges.length; i++) {
    if (Math.hypot(x - bridges[i].x, z - bridges[i].z) < 28) return false;
  }
  for (let i = 0; i < obstacles.length; i++) {
    if (Math.hypot(x - obstacles[i].x, z - obstacles[i].z) < obstacles[i].radius + p) return false;
  }
  for (let i = 0; i < boxObstacles.length; i++) {
    if (Math.hypot(x - boxObstacles[i].x, z - boxObstacles[i].z) < Math.max(boxObstacles[i].hw, boxObstacles[i].hd) + p) return false;
  }
  for (let i = 0; i < destructibles.length; i++) {
    if (Math.hypot(x - destructibles[i].x, z - destructibles[i].z) < p + 4) return false;
  }
  return true;
}

function findClearArenaSpot(prefX, prefZ) {
  if (_isSpotClearOfHazards(prefX, prefZ, 6)) return { x: prefX, z: prefZ };
  for (let ring = 8; ring <= 48; ring += 8) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const nx = prefX + Math.cos(a) * ring;
      const nz = prefZ + Math.sin(a) * ring;
      if (_isSpotClearOfHazards(nx, nz, 6)) return { x: nx, z: nz };
    }
  }
  return { x: prefX, z: prefZ };
}

function spawnArenaSmashables() {
  const grp = ensureCombatGroup();
  if (!grp) return;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, metalness: 0.15 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92623a, roughness: 0.85, metalness: 0.08 });
  const radarSteelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.48, metalness: 0.65 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x78350f, emissiveIntensity: 0.35, roughness: 0.4 });
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.55 });

  let seed = 31337 + currentMapId.length * 193;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  const minR = currentMapId === 'desert_dunes' ? 54 : 38;
  const spanR = currentMapId === 'desert_dunes' ? 140 : 94;
  let placed = 0;
  let attempts = 0;

  while (placed < 12 && attempts < 140) {
    attempts++;
    const ang = rnd() * Math.PI * 2;
    const rad = minR + rnd() * spanR;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (Math.abs(Math.hypot(x, z) - 72) < 12) continue;
    if (!_isSpotClearOfHazards(x, z, 7)) continue;

    const gy = getTerrainHeight(x, z);
    const kind = placed % 3;
    const g = new THREE.Group();
    g.position.set(x, gy, z);
    g.rotation.y = ang + Math.PI * 0.5;

    let hw = 2.4, hh = 2.8, hd = 1.6, hp = 30, debrisColor = 0x64748b, dishObj = null;
    if (kind === 0) {
      // Concrete Jersey barrier cluster
      [-1.9, 0, 1.9].forEach((ox) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.9, 1.35), concreteMat);
        b.position.set(ox, 0.95, 0);
        b.castShadow = graphicsQuality === 'high';
        b.receiveShadow = true;
        g.add(b);
      });
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.32, 1.42), amberMat);
      stripe.position.y = 1.35;
      g.add(stripe);
      hw = 2.9; hh = 2.2; hd = 1.2; hp = 36; debrisColor = 0x94a3b8;
    } else if (kind === 1) {
      // Reinforced WDL wooden supply crate stack
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 2.1), woodMat);
      c1.position.set(-1.1, 1.0, 0); c1.castShadow = graphicsQuality === 'high'; g.add(c1);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 2.1), woodMat);
      c2.position.set(1.1, 1.0, 0.15); c2.castShadow = graphicsQuality === 'high'; g.add(c2);
      const c3 = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.75, 1.85), woodMat);
      c3.position.set(0, 2.85, 0); c3.rotation.y = 0.28; g.add(c3);
      hw = 2.3; hh = 3.8; hd = 1.6; hp = 26; debrisColor = 0xa16207;
    } else {
      // Spinning tactical WDL radar dish relay
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.65, 2.0, 8), radarSteelMat);
      base.position.y = 1.0; base.castShadow = graphicsQuality === 'high'; g.add(base);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 1.6, 6), radarSteelMat);
      mast.position.y = 2.7; g.add(mast);
      const dishGrp = new THREE.Group();
      dishGrp.position.y = 3.55;
      const dish = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.9, 10), dishMat);
      dish.rotation.x = Math.PI * 0.38;
      dishGrp.add(dish);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), amberMat);
      beacon.position.set(0, 0.75, 0);
      dishGrp.add(beacon);
      g.add(dishGrp);
      dishObj = dishGrp;
      hw = 1.7; hh = 4.5; hd = 1.7; hp = 28; debrisColor = 0x64748b;
    }

    grp.add(g);
    destructibles.push({
      id: 100 + placed,
      x, y: gy, z,
      hw, hh, hd,
      hp, maxHp: hp,
      intact: true,
      mesh: g,
      dish: dishObj,
      debrisColor,
      smashableByTank: true
    });
    placed++;
  }
}

// ---- Contested WDL Repair Pit-Stop Bays & Nitro Boost Strips ----
function spawnArenaChokepoints() {
  const grp = ensureCombatGroup();
  if (!grp) return;

  const bayCandidates = currentMapId === 'steel_mill'
    ? [{ x: -62, z: 0 }, { x: 62, z: 0 }]
    : (currentMapId === 'metro_city'
      ? [{ x: -72, z: 0 }, { x: 72, z: 0 }]
      : (currentMapId === 'iron_rail'
        ? [{ x: -66, z: 0 }, { x: 66, z: 0 }]
        : (currentMapId === 'timber_creek'
          ? [{ x: -64, z: 54 }, { x: 64, z: -54 }]
          : (currentMapId === 'desert_dunes'
            ? [{ x: -95, z: -36 }, { x: 92, z: -48 }]
            : (currentMapId === 'frozen_basin'
              ? [{ x: -68, z: -46 }, { x: 68, z: 46 }]
              : [{ x: -66, z: 0 }, { x: 66, z: 0 }])))));

  const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.65 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.4 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.75 });

  for (let i = 0; i < bayCandidates.length; i++) {
    const pt = findClearArenaSpot(bayCandidates[i].x, bayCandidates[i].z);
    const y = getTerrainHeight(pt.x, pt.z);
    const g = new THREE.Group();
    g.position.set(pt.x, y, pt.z);

    const floor = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.9, 0.22, 16), padMat);
    floor.position.y = 0.11; floor.receiveShadow = true; g.add(floor);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.0, 4.8, 24), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.24; g.add(ring);

    [-3.6, 3.6].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.6, 0.65), postMat);
      post.position.set(px, 2.3, 0); g.add(post);
    });
    const arch = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.65, 0.85), steelMat);
    arch.position.set(0, 4.7, 0); g.add(arch);

    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), beaconMat);
    beacon.position.set(0, 5.5, 0); g.add(beacon);

    const crossMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.85 });
    const cross = new THREE.Group();
    cross.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.42), crossMat));
    cross.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.5, 0.42), crossMat));
    cross.position.set(0, 3.2, 0); g.add(cross);

    grp.add(g);
    repairBays.push({
      id: i, x: pt.x, y, z: pt.z,
      mesh: g, ringMat, beacon, beaconMat, cross, crossMat,
      charge: 55, maxCharge: 55, cooldown: 0, weldSoundTimer: 0
    });
  }

  // 2 Nitro Overcharge Boost Strips aligned along central arena lanes
  const boostCandidates = currentMapId === 'timber_creek'
    ? [{ x: -44, z: 0, yaw: Math.PI * 0.5 }, { x: 44, z: 0, yaw: -Math.PI * 0.5 }]
    : (currentMapId === 'metro_city'
      ? [{ x: 0, z: -72, yaw: 0 }, { x: 0, z: 72, yaw: Math.PI }]
      : (currentMapId === 'iron_rail'
        ? [{ x: 0, z: -42, yaw: 0 }, { x: 0, z: 42, yaw: Math.PI }]
        : [{ x: 0, z: -48, yaw: 0 }, { x: 0, z: 48, yaw: Math.PI }]));

  for (let i = 0; i < boostCandidates.length; i++) {
    const bc = boostCandidates[i];
    const pt = findClearArenaSpot(bc.x, bc.z);
    const y = getTerrainHeight(pt.x, pt.z);
    const g = new THREE.Group();
    g.position.set(pt.x, y, pt.z);
    g.rotation.y = bc.yaw;

    const strip = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 7.6), padMat);
    strip.position.y = 0.08; g.add(strip);
    const chevMats = [];
    [-2.1, 0, 2.1].forEach((cz) => {
      const cm = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85 });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 0.85), cm);
      bar.position.set(0, 0.18, cz);
      g.add(bar);
      chevMats.push(cm);
    });
    grp.add(g);
    boostPads.push({ id: i, x: pt.x, y, z: pt.z, mesh: g, chevMats });
  }
}

function updateArenaChokepoints(dt) {
  const t = gfxElapsedTime || 0;
  // Spin radar dishes on intact smashable cover
  for (let i = 0; i < destructibles.length; i++) {
    const d = destructibles[i];
    if (d.dish && d.intact) d.dish.rotation.y += dt * 1.8;
  }

  let playerWelding = false;
  for (let i = 0; i < repairBays.length; i++) {
    const bay = repairBays[i];
    bay.beacon.rotation.y += dt * 2.2;
    bay.cross.rotation.y += dt * 1.6;

    if (bay.cooldown > 0) {
      bay.cooldown = Math.max(0, bay.cooldown - dt);
      bay.ringMat.color.setHex(0x64748b);
      bay.beaconMat.color.setHex(0x475569);
      bay.cross.visible = false;
      if (bay.cooldown <= 0) {
        bay.charge = bay.maxCharge;
      }
      continue;
    }

    bay.ringMat.color.setHex(0x22c55e);
    bay.beaconMat.color.setHex(0x4ade80);
    bay.cross.visible = true;
    bay.cross.position.y = 3.1 + Math.sin(t * 3.0 + i) * 0.22;

    const isAuth = (!mp.active || mp.isHost);
    for (let j = 0; j < atvs.length; j++) {
      const a = atvs[j];
      if (!a.alive || a.respawnTimer > 0) continue;
      if (a.hp >= (a.maxHp || MAX_HP)) continue;
      const dx = a.pos.x - bay.x, dz = a.pos.z - bay.z;
      if (dx * dx + dz * dz < 27 && Math.abs(a.pos.y - bay.y) < 3.6 && Math.abs(a.speed) < 16) {
        const healAmt = Math.min((a.maxHp || MAX_HP) - a.hp, 15 * dt, bay.charge);
        if (healAmt > 0.01) {
          if (isAuth) {
            a.hp = Math.min(a.maxHp || MAX_HP, a.hp + healAmt);
            updateHealthBarSprite(a);
          }
          bay.charge -= healAmt;
          if (Math.random() < 0.55) {
            spawnParticle(
              a.pos.x + (Math.random() - 0.5) * 1.6,
              a.pos.y + 1.2 + Math.random() * 0.8,
              a.pos.z + (Math.random() - 0.5) * 1.6,
              (Math.random() - 0.5) * 7, 4 + Math.random() * 5, (Math.random() - 0.5) * 7,
              Math.random() < 0.5 ? 0x38bdf8 : 0xfacc15, 0.5
            );
          }
          triggerCombatFlashLight(bay.x, bay.y + 2.2, bay.z, 0x38bdf8, 1.8, 18, 0.08);
          if (a.isPlayer) {
            playerWelding = true;
            if (typeof sound !== 'undefined' && sound.playWeldTick) sound.playWeldTick();
            if (a.hp >= (a.maxHp || MAX_HP) - 0.5 && typeof sound !== 'undefined' && sound.playVoiceLine) {
              sound.playVoiceLine('pit_stop', false);
            }
          }
          if (bay.charge <= 0.1) {
            bay.charge = 0;
            bay.cooldown = 18.0;
          }
        }
        break;
      }
    }
  }
  const repBadge = document.getElementById('hud-repair-badge');
  if (repBadge) repBadge.classList.toggle('hidden', !playerWelding);

  // Nitro Overcharge Boost Strips
  for (let i = 0; i < boostPads.length; i++) {
    const bp = boostPads[i];
    for (let c = 0; c < bp.chevMats.length; c++) {
      const pulse = 0.4 + 0.6 * Math.max(0, Math.sin(t * 7.0 - c * 1.4));
      bp.chevMats[c].opacity = pulse;
      bp.chevMats[c].color.setHex(pulse > 0.82 ? 0xfacc15 : 0x22d3ee);
    }
    for (let j = 0; j < atvs.length; j++) {
      const a = atvs[j];
      if (!a.alive || a.respawnTimer > 0 || (a.boostPadCooldown || 0) > 0) continue;
      const dx = a.pos.x - bp.x, dz = a.pos.z - bp.z;
      if (dx * dx + dz * dz < 19.5 && Math.abs(a.pos.y - bp.y) < 3.2) {
        a.boostPadCooldown = 3.5;
        a.overdriveTimer = Math.max(a.overdriveTimer, 1.4);
        const targetSpd = (a.loadout ? a.loadout.maxSpeed : 30) * 1.28;
        if (Math.abs(a.speed) < targetSpd) a.speed = (a.speed >= 0 ? 1 : -1) * targetSpd;
        if (a.isPlayer) {
          addCameraFovKick(6.5);
          if (typeof sound !== 'undefined' && sound.playBoostPad) sound.playBoostPad();
        }
      }
    }
  }
}

// ---- Mid-Match Dynamic Arena Events (Slag Surge & WDL Overcharge Drop) ----
function spawnOverchargeDrop() {
  const grp = ensureCombatGroup();
  if (!grp) return;
  const ang = Math.random() * Math.PI * 2;
  const pref = findClearArenaSpot(Math.cos(ang) * 18, Math.sin(ang) * 18);
  const y = getTerrainHeight(pref.x, pref.z);

  const g = new THREE.Group();
  g.position.set(pref.x, y, pref.z);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.8, 2.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.14; g.add(ring);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 1.5, 65, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
  );
  beacon.position.y = 32.5; g.add(beacon);

  const icon = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.25, 0),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.75, roughness: 0.2, metalness: 0.5 })
  );
  icon.position.y = 1.9; g.add(icon);
  grp.add(g);

  pickups.push({
    id: 900 + pickups.length,
    type: 'overcharge',
    label: 'WDL OVERCHARGE',
    color: 0xfacc15,
    hex: '#facc15',
    x: pref.x, y, z: pref.z,
    group: g, icon,
    active: true, respawnTimer: 0, oneShot: true
  });
}

function updateArenaEvents(dt) {
  if (!matchActive) return;
  if (!arenaEventState.warned30 && timeRemaining > 0 && timeRemaining <= 30) {
    arenaEventState.warned30 = true;
    triggerAnnouncer('30 SECONDS LEFT!', "FINISH 'EM OFF!", '#ef4444', true, 'thirty_seconds');
  }
  if (arenaEventState.activeTimer > 0) {
    arenaEventState.activeTimer = Math.max(0, arenaEventState.activeTimer - dt);
    if (arenaEventState.activeTimer <= 0) arenaEventState.type = '';
  }
  arenaEventState.nextTimer -= dt;
  if (arenaEventState.nextTimer <= 0) {
    arenaEventState.nextTimer = 44.0;
    arenaEventState.count += 1;
    if (typeof sound !== 'undefined' && sound.playKlaxon) sound.playKlaxon();

    if (currentMapId === 'steel_mill' && arenaEventState.count % 2 === 1) {
      arenaEventState.type = 'slag_surge';
      arenaEventState.activeTimer = 8.0;
      triggerAnnouncer('⚠️ FOUNDRY SLAG SURGE', 'MOLTEN PITS ERUPTING — STAY CLEAR!', '#f97316', true, 'slag_surge');
      pushKillFeed('⚠️ FOUNDRY SLAG SURGE ACTIVE!', '#f97316');
    } else {
      arenaEventState.type = 'overcharge_drop';
      arenaEventState.activeTimer = 10.0;
      if (!mp.active || mp.isHost) spawnOverchargeDrop();
      triggerAnnouncer('⚡ WDL OVERCHARGE DROP', 'CONTEST GOLDEN SUPPLY CRATE!', '#facc15', true, 'overcharge_drop');
      pushKillFeed('⚡ GOLDEN OVERCHARGE CRATE DROPPED!', '#facc15');
    }
  }
}

// ---- Classic WDL Game Mode Objectives (King of the Hill & Capture the Flag) ----
function _pickKothSpot() {
  const candidates = currentMapId === 'metro_city'
    ? [
        { x: 0, z: 0 },
        { x: 72, z: 0 }, { x: -72, z: 0 },
        { x: 0, z: 72 }, { x: 0, z: -72 }
      ]
    : [
        { x: 0, z: 0 },
        { x: 56, z: 0 }, { x: -56, z: 0 },
        { x: 0, z: 56 }, { x: 0, z: -56 }
      ];
  const cur = (typeof modeState !== 'undefined' && modeState.koth) ? modeState.koth : null;
  const filtered = (cur && cur.active)
    ? candidates.filter((c) => Math.hypot(c.x - cur.x, c.z - cur.z) > 15)
    : candidates;
  const pool = filtered.length > 0 ? filtered : candidates;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const pt = findClearArenaSpot(pick.x, pick.z);
  return { x: pt.x, z: pt.z, y: getTerrainHeight(pt.x, pt.z) };
}

function _buildFlagMesh(colorHex) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 5.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.8 })
  );
  pole.position.y = 2.6;
  g.add(pole);
  const cloth = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.45, 0.12),
    new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.45, roughness: 0.4 })
  );
  cloth.position.set(1.3, 4.35, 0);
  g.add(cloth);
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.30, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  orb.position.y = 5.3;
  g.add(orb);
  return g;
}

function spawnModeObjectives(gameMode) {
  modeState.type = gameMode || 'deathmatch';
  const grp = ensureCombatGroup();
  if (!grp) return;

  if (modeState.type === 'koth') {
    const pt = findClearArenaSpot(0, 0);
    const y = getTerrainHeight(pt.x, pt.z);
    const k = modeState.koth;
    k.x = pt.x; k.z = pt.z; k.y = y;
    k.rotateTimer = 35;
    k.holderId = '';
    k.contested = false;

    const g = new THREE.Group();
    g.position.set(k.x, k.y, k.z);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(k.radius - 1.1, k.radius, 36), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.22; g.add(ring);

    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(k.radius * 0.92, k.radius, 42, 24, 1, true), beamMat);
    beam.position.y = 21; g.add(beam);

    grp.add(g);
    k.mesh = g; k.ringMat = ringMat; k.beamMat = beamMat;
  } else if (modeState.type === 'ctf') {
    modeState.ctf.scores.blue = 0;
    modeState.ctf.scores.red = 0;
    const basePts = {
      blue: findClearArenaSpot(0, -78),
      red:  findClearArenaSpot(0,  78)
    };
    ['blue', 'red'].forEach((tm) => {
      const pt = basePts[tm];
      const y = getTerrainHeight(pt.x, pt.z);
      const hex = tm === 'blue' ? 0x38bdf8 : 0xef4444;
      modeState.ctf.bases[tm] = { x: pt.x, z: pt.z, y };

      const baseGrp = new THREE.Group();
      baseGrp.position.set(pt.x, y, pt.z);
      const pad = new THREE.Mesh(
        new THREE.RingGeometry(5.2, 6.4, 28),
        new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      pad.rotation.x = -Math.PI / 2; pad.position.y = 0.18; baseGrp.add(pad);
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 1.4, 34, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })
      );
      pillar.position.y = 17; baseGrp.add(pillar);
      grp.add(baseGrp);

      const flagMesh = _buildFlagMesh(hex);
      flagMesh.position.set(pt.x, y, pt.z);
      grp.add(flagMesh);

      const f = modeState.ctf.flags[tm];
      f.x = pt.x; f.z = pt.z; f.y = y;
      f.carrierId = ''; f.atBase = true; f.dropTimer = 0;
      f.mesh = flagMesh; f.baseMesh = baseGrp;
    });
  }
}

function updateModeObjectives(dt) {
  if (!matchActive) return;
  const isAuth = (!mp.active || mp.isHost);
  const t = gfxElapsedTime || 0;

  if (modeState.type === 'koth') {
    const k = modeState.koth;
    if (!k.mesh) return;
    k.mesh.position.set(k.x, k.y, k.z);

    if (isAuth) {
      k.rotateTimer -= dt;
      if (k.rotateTimer <= 0) {
        k.rotateTimer = 35;
        const np = _pickKothSpot();
        k.x = np.x; k.z = np.z; k.y = np.y;
        triggerAnnouncer('ZONE SHIFTED!', 'CAPTURE THE NEW WDL HILL!', '#38bdf8', false);
        pushKillFeed('📡 KOTH ZONE MOVED!', '#38bdf8');
      }

      const inside = [];
      for (let i = 0; i < atvs.length; i++) {
        const a = atvs[i];
        if (!a.alive || a.respawnTimer > 0) continue;
        if (Math.hypot(a.pos.x - k.x, a.pos.z - k.z) <= k.radius) inside.push(a);
      }
      if (inside.length === 1) {
        k.contested = false;
        k.holderId = inside[0].id;
        inside[0].modeScore = (inside[0].modeScore || 0) + dt;
        if (inside[0].modeScore >= k.targetScore && matchEndDelayTimer <= 0) {
          matchEndDelayTimer = 1.4;
          finalSlowMoTimer = 0.9;
          triggerAnnouncer('KING OF THE HILL!', `${inside[0].name.toUpperCase()} CLAIMS THE CROWN!`, '#facc15', true, 'knockout');
        }
      } else if (inside.length > 1) {
        k.contested = true;
        k.holderId = '';
      } else {
        k.contested = false;
        k.holderId = '';
      }
    }

    const holder = k.holderId ? atvs.find((a) => a.id === k.holderId) : null;
    const colHex = k.contested ? 0xef4444 : (holder ? holder.hexColor : 0xfacc15);
    if (k.ringMat) {
      k.ringMat.color.setHex(colHex);
      k.ringMat.opacity = k.contested ? (0.45 + 0.4 * Math.abs(Math.sin(t * 10))) : 0.72;
    }
    if (k.beamMat) {
      k.beamMat.color.setHex(colHex);
      k.beamMat.opacity = holder ? 0.20 : 0.12;
    }
  } else if (modeState.type === 'ctf') {
    ['blue', 'red'].forEach((tm) => {
      const fl = modeState.ctf.flags[tm];
      const base = modeState.ctf.bases[tm];
      if (!fl.mesh) return;
      const carrier = fl.carrierId ? atvs.find((a) => a.id === fl.carrierId && a.alive && a.respawnTimer <= 0) : null;

      if (carrier) {
        const sc = (carrier.loadout && carrier.loadout.scale) || 1.2;
        fl.x = carrier.pos.x;
        fl.z = carrier.pos.z;
        fl.y = carrier.pos.y + 1.4 * sc;
        fl.mesh.position.set(fl.x, fl.y, fl.z);
        fl.mesh.rotation.y = t * 2.5;

        // Check capture at carrier's own team base!
        const ownBase = modeState.ctf.bases[carrier.team];
        const ownFlag = modeState.ctf.flags[carrier.team];
        if (isAuth && ownBase && ownFlag && ownFlag.atBase) {
          if (Math.hypot(carrier.pos.x - ownBase.x, carrier.pos.z - ownBase.z) < 8.5) {
            modeState.ctf.scores[carrier.team] += 1;
            carrier.modeScore = (carrier.modeScore || 0) + 1;
            fl.carrierId = '';
            fl.atBase = true;
            fl.dropTimer = 0;
            fl.x = base.x; fl.z = base.z; fl.y = base.y;
            const bSc = modeState.ctf.scores.blue, rSc = modeState.ctf.scores.red;
            const winTeam = carrier.team.toUpperCase();
            const acc = carrier.team === 'blue' ? '#38bdf8' : '#ef4444';
            pushKillFeed(`🚩 ${carrier.name} CAPTURED THE FLAG! (${bSc}-${rSc})`, acc);
            if (typeof sound !== 'undefined' && sound.playPickup) sound.playPickup();
            if (modeState.ctf.scores[carrier.team] >= modeState.ctf.targetScore && matchEndDelayTimer <= 0) {
              matchEndDelayTimer = 1.5;
              finalSlowMoTimer = 0.9;
              triggerAnnouncer(`${winTeam} TEAM WINS!`, `FINAL SCORE ${bSc} — ${rSc}`, acc, true, 'knockout');
            } else {
              triggerAnnouncer(`${winTeam} SCORES!`, `${carrier.name.toUpperCase()} CAPTURED THE FLAG! (${bSc}-${rSc})`, acc, true, 'overcharge_claimed');
            }
          }
        }
      } else {
        if (isAuth && fl.carrierId) {
          // Carrier died or disappeared
          fl.carrierId = '';
          fl.atBase = false;
          fl.dropTimer = 16.0;
        }
        if (isAuth && !fl.atBase) {
          fl.dropTimer -= dt;
          if (fl.dropTimer <= 0) {
            fl.atBase = true;
            fl.x = base.x; fl.z = base.z; fl.y = base.y;
            pushKillFeed(`${tm.toUpperCase()} FLAG RETURNED TO BASE!`, tm === 'blue' ? '#38bdf8' : '#ef4444');
          }
        }
        fl.mesh.position.set(fl.x, fl.y + Math.sin(t * 3.5) * 0.18, fl.z);
        fl.mesh.rotation.y = Math.sin(t * 2.2) * 0.35;

        if (isAuth) {
          for (let i = 0; i < atvs.length; i++) {
            const a = atvs[i];
            if (!a.alive || a.respawnTimer > 0) continue;
            if (Math.hypot(a.pos.x - fl.x, a.pos.z - fl.z) < 5.5 && Math.abs(a.pos.y - fl.y) < 3.5) {
              if (a.team === tm && !fl.atBase) {
                fl.atBase = true; fl.dropTimer = 0;
                fl.x = base.x; fl.z = base.z; fl.y = base.y;
                pushKillFeed(`${a.name} RETURNED THE ${tm.toUpperCase()} FLAG!`, tm === 'blue' ? '#38bdf8' : '#ef4444');
                if (a.isPlayer && typeof sound !== 'undefined') sound.playPickup();
                break;
              } else if (a.team && a.team !== tm) {
                fl.carrierId = a.id;
                fl.atBase = false;
                fl.dropTimer = 0;
                const acc = a.team === 'blue' ? '#38bdf8' : '#ef4444';
                pushKillFeed(`🚩 ${a.name} STOLE THE ${tm.toUpperCase()} FLAG!`, acc);
                triggerAnnouncer('FLAG STOLEN!', `${a.name.toUpperCase()} HAS THE ${tm.toUpperCase()} FLAG!`, acc, false);
                if (a.isPlayer && typeof sound !== 'undefined') sound.playSteal();
                break;
              }
            }
          }
        }
      }
    });
  }
}

function updateCombatSystem(dt) {
  updateProjectiles(dt);
  updateExplosions(dt);
  updateWrecks(dt);
  updateTurretDebris(dt);
  updateDebrisChunks(dt);
  updateBeamTrails(dt);
  updateCombatFlashLights(dt);
  updatePickups(dt);
  updateBarrels(dt);
  updateMines(dt);
  updateArenaChokepoints(dt);
  updateArenaEvents(dt);
  updateModeObjectives(dt);
  updateVehicleRamming();
  updateTargetLockReticle();
  updateDirectionalThreatUI(dt);

  if (_damageFlashTimer > 0) {
    _damageFlashTimer = Math.max(0, _damageFlashTimer - dt);
    const dv = document.getElementById('damage-vignette');
    if (dv) dv.style.opacity = (_damageFlashTimer / 0.28).toFixed(2);
  }

  if (announcerTimer > 0) {
    announcerTimer = Math.max(0, announcerTimer - dt);
    if (announcerTimer <= 0) {
      const annEl = document.getElementById('wdl-announcer');
      if (annEl) annEl.classList.add('hidden');
    }
  }

  if (matchEndDelayTimer > 0) {
    matchEndDelayTimer -= dt;
    if (matchEndDelayTimer <= 0 && matchActive) {
      endMatch();
    }
  }

  if (hitIndicatorTimer > 0) {
    hitIndicatorTimer -= dt;
    if (hitIndicatorTimer <= 0) {
      const el = document.getElementById('hit-indicator');
      if (el) el.classList.add('hidden');
    }
  }

  if (killFeed.length > 0 && performance.now() - killFeed[killFeed.length - 1].ts > 4000) {
    renderKillFeed();
  }
}
