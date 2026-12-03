'use strict';

// Thunder Tanks v1 Combat Engine: forward cannon, shells, explosions, HP/lives/respawns,
// floating health bars, arena pickups, explosive barrels, and kill feed.

let combatGroup = null;
const _shellGeoCache = {};
const _expGeo = new THREE.SphereGeometry(1, 12, 10);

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
  pickups.length = 0;
  barrels.length = 0;
  killFeed.length = 0;
  matchEndDelayTimer = 0;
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

// ---- Forward Cannon Barrel, Muzzle Flash & Energy Shield Visuals ----
function attachTankWeaponVisuals(atv) {
  const gunGroup = new THREE.Group();
  gunGroup.name = 'TankCannonMount';
  gunGroup.position.set(0, 1.18, 0.55);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.65 });

  // Breech block
  const breech = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.46), darkMat);
  breech.position.set(0, 0, 0.15);
  gunGroup.add(breech);

  // Main forward barrel pointing along +Z
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 1.45, 10), steelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, 0.96);
  barrel.castShadow = true;
  gunGroup.add(barrel);

  // Muzzle brake at tip
  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.22, 10), darkMat);
  brake.rotation.x = Math.PI / 2;
  brake.position.set(0, 0.02, 1.72);
  gunGroup.add(brake);

  // Muzzle flash star
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.92 });
  const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), flashMat);
  flash.position.set(0, 0.02, 1.98);
  flash.scale.set(0.85, 0.85, 1.8);
  flash.visible = false;
  gunGroup.add(flash);

  atv.chassisPivot.add(gunGroup);
  atv.gunGroup = gunGroup;
  atv.muzzleFlash = flash;

  // Energy shield bubble (spawn invulnerability / shield powerup)
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8, transparent: true, opacity: 0.22, wireframe: false, depthWrite: false
  });
  const shield = new THREE.Mesh(new THREE.SphereGeometry(2.15, 14, 12), shieldMat);
  shield.position.set(0, 1.15, 0);
  shield.visible = false;
  atv.chassisPivot.add(shield);
  atv.shieldMesh = shield;

  // Floating HP bar right below nametag
  atv.hpSprite = createHealthBarSprite();
  atv.hpSprite.position.set(0, 2.38, 0);
  atv.group.add(atv.hpSprite);
  updateHealthBarSprite(atv);
}

// ---- Kill Feed UI ----
function pushKillFeed(text, color) {
  killFeed.unshift({ text, color: color || '#f8fafc', ts: performance.now() });
  if (killFeed.length > 4) killFeed.length = 4;
  renderKillFeed();
}

function renderKillFeed() {
  const el = document.getElementById('kill-feed');
  if (!el) return;
  const now = performance.now();
  const active = killFeed.filter((k) => now - k.ts < 5200);
  if (active.length !== killFeed.length) {
    killFeed.length = 0;
    active.forEach((k) => killFeed.push(k));
  }
  el.innerHTML = active.map((k) => `
    <div class="glass-panel rounded-lg px-2.5 py-1 text-[11px] font-arcade font-bold uppercase tracking-wide border-l-4" style="border-left-color:${k.color};">
      ${k.text}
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
    maxLife: isBig ? 0.48 : 0.30,
    maxScale: Math.max(2.2, radius * 0.72)
  });

  // Fire & smoke burst using existing pooled particle system
  const count = isBig ? 14 : 7;
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = (isBig ? 14 : 8) * (0.4 + Math.random() * 0.8);
    const vy = (isBig ? 12 : 7) * (0.4 + Math.random() * 0.9);
    const col = (i % 3 === 0) ? 0x1e293b : (i % 2 === 0 ? (colorHex || 0xf97316) : 0xfef08a);
    spawnParticle(x, y + 0.4, z, Math.cos(ang) * spd, vy, Math.sin(ang) * spd, col, isBig ? 1.05 : 0.65, isBig ? 0.7 : 0.45);
  }
  sound.playExplosion(!!isBig);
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

// ---- Firing & Projectiles ----
function computeAutoPitch(shooter, muzzlePos, fwdX, fwdZ, projSpeed) {
  // Subtle vertical elevation assist so fixed forward shots connect over rolling hills
  let bestPitch = 0.04;
  let bestDist = 125;
  for (let i = 0; i < atvs.length; i++) {
    const t = atvs[i];
    if (t === shooter || !t.alive || t.respawnTimer > 0) continue;
    const dx = t.pos.x - muzzlePos.x;
    const dz = t.pos.z - muzzlePos.z;
    const hd = Math.hypot(dx, dz);
    if (hd < 4 || hd > bestDist) continue;
    const dot = (dx * fwdX + dz * fwdZ) / hd;
    if (dot < 0.96) continue; // within ~16 deg forward cone
    const dy = (t.pos.y + 1.25) - muzzlePos.y;
    const flightT = hd / Math.max(30, projSpeed);
    const gravComp = 0.5 * 11 * flightT * flightT;
    bestPitch = Math.max(-0.22, Math.min(0.32, Math.atan2(dy + gravComp, hd)));
    bestDist = hd;
  }
  return bestPitch;
}

function fireVehicleWeapon(atv, fromNet, overrideWeapon) {
  if (!atv || !atv.alive || atv.respawnTimer > 0 || atv.tipped) return false;
  if (!fromNet && atv.fireCooldown > 0) return false;

  const wId = overrideWeapon || atv.weaponType || 'standard';
  const def = WEAPON_DEFS[wId] || WEAPON_DEFS.standard;

  const diff = DIFFICULTY_CONFIG[config.difficulty] || DIFFICULTY_CONFIG.medium;
  const cdMult = (!atv.isPlayer && !atv.isRemote) ? (diff.fireRateMult || 1.0) : 1.0;
  atv.fireCooldown = def.cooldown * cdMult;
  atv.muzzleFlashTimer = 0.075;
  if (atv.muzzleFlash) atv.muzzleFlash.visible = true;

  // Recoil kick into suspension & pitch
  atv.suspensionVel = Math.max(-6, (atv.suspensionVel || 0) - (wId === 'nuke' ? 3.2 : (wId === 'rapid' ? 0.65 : 1.5)));
  atv.visualPitch = (atv.visualPitch || 0) - (wId === 'nuke' ? 0.14 : (wId === 'rapid' ? 0.025 : 0.065));

  const sinH = Math.sin(atv.heading);
  const cosH = Math.cos(atv.heading);
  const muzzlePos = new THREE.Vector3(
    atv.pos.x + sinH * 2.55,
    atv.pos.y + 1.32 + (atv.suspensionBounce || 0),
    atv.pos.z + cosH * 2.55
  );
  const pitch = computeAutoPitch(atv, muzzlePos, sinH, cosH, def.speed);
  const grp = ensureCombatGroup();

  if (!_shellGeoCache[wId]) {
    _shellGeoCache[wId] = new THREE.SphereGeometry(def.radius, 8, 8);
  }

  for (let s = 0; s < def.count; s++) {
    const yawOff = def.count > 1
      ? (s - (def.count - 1) / 2) * def.spread
      : (def.spread ? (Math.random() - 0.5) * def.spread : 0);
    const yaw = atv.heading + yawOff;
    const cosP = Math.cos(pitch);
    const vx = Math.sin(yaw) * cosP * def.speed + atv.vel.x * 0.25;
    const vy = Math.sin(pitch) * def.speed;
    const vz = Math.cos(yaw) * cosP * def.speed + atv.vel.z * 0.25;

    const mat = new THREE.MeshBasicMaterial({ color: def.color });
    const mesh = new THREE.Mesh(_shellGeoCache[wId], mat);
    mesh.position.copy(muzzlePos);
    mesh.scale.set(1, 1, 2.2);
    mesh.rotation.y = yaw;
    grp.add(mesh);

    projectiles.push({
      ownerId: atv.id,
      owner: atv,
      weaponId: wId,
      def,
      pos: muzzlePos.clone(),
      vel: new THREE.Vector3(vx, vy, vz),
      mesh, mat,
      life: 0,
      maxLife: 2.8
    });
  }

  // Play cannon SFX (louder for player, softer for nearby bots)
  if (atv.isPlayer || !playerATV || atv.pos.distanceTo(playerATV.pos) < 95) {
    sound.playCannon(wId);
  }

  // Consume special ammo
  if (!fromNet && wId !== 'standard') {
    atv.weaponAmmo -= 1;
    if (atv.weaponAmmo <= 0) {
      atv.weaponType = 'standard';
      atv.weaponAmmo = 0;
    }
  }

  // Notify multiplayer peers
  if (!fromNet && mp.active && atv.isPlayer && typeof sendFireEvent === 'function') {
    sendFireEvent(wId);
  }
  return true;
}

function getSafeRespawnPoint() {
  let best = { x: 0, z: 0 };
  let bestMinDist = -1;
  for (let attempt = 0; attempt < 14; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 38 + Math.random() * Math.min(115, BOWL_START_RADIUS - 45);
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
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
  const pt = getSafeRespawnPoint();
  atv.pos.set(pt.x, getTerrainHeight(pt.x, pt.z) + 0.5, pt.z);
  atv.vel.set(0, 0, 0);
  atv.speed = 0;
  atv.heading = Math.atan2(-pt.x, -pt.z);
  atv.hp = atv.maxHp || MAX_HP;
  atv.tipped = false;
  atv.tipTimer = 0;
  atv.stabilityRisk = 0;
  atv.respawnTimer = 0;
  atv.spawnShieldTimer = SPAWN_SHIELD_DURATION;
  atv.weaponType = 'standard';
  atv.weaponAmmo = 0;
  atv.group.visible = true;
  updateHealthBarSprite(atv);
  if (atv.isPlayer) sound.playRespawn();
}

function checkLastTankStanding() {
  if (!matchActive || matchEndDelayTimer > 0) return;
  if (atvs.length <= 1) return;
  const aliveList = atvs.filter((a) => a.alive);
  if (aliveList.length <= 1) {
    matchEndDelayTimer = 1.4;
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

function showHitIndicator(label, cssClass) {
  const el = document.getElementById('hit-indicator');
  if (!el) return;
  el.textContent = label;
  el.className = `font-arcade text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-lg border shadow-lg ${cssClass}`;
  el.classList.remove('hidden');
  hitIndicatorTimer = 0.85;
}

function applyVehicleDamage(target, amount, attacker, knockX, knockZ, knockForce, hitZone) {
  if (!target || !target.alive || target.respawnTimer > 0) return;
  const isAuth = (!mp.active || mp.isHost);
  if (!isAuth) return;

  // Invulnerable during spawn shield
  if (target.spawnShieldTimer > 0) return;

  // Directional armor multiplier applies on direct hits (front resistant, side neutral, rear weaker)
  let armorMult = 1.0;
  if (hitZone && target.armor && typeof target.armor[hitZone] === 'number') {
    armorMult = target.armor[hitZone];
  }

  // 50% damage reduction during Shield Boost
  const shieldMult = target.shieldBoostTimer > 0 ? 0.5 : 1.0;
  const dmg = Math.max(1, Math.round(amount * armorMult * shieldMult));
  target.hp = Math.max(0, target.hp - dmg);
  updateHealthBarSprite(target);

  // Directional spark feedback on direct hits
  if (hitZone === 'front') {
    for (let i = 0; i < 4; i++) {
      spawnParticle(target.pos.x, target.pos.y + 1.3, target.pos.z, (Math.random() - 0.5) * 9, 5 + Math.random() * 4, (Math.random() - 0.5) * 9, 0x93c5fd, 0.45);
    }
  } else if (hitZone === 'rear') {
    for (let i = 0; i < 6; i++) {
      spawnParticle(target.pos.x, target.pos.y + 1.3, target.pos.z, (Math.random() - 0.5) * 11, 6 + Math.random() * 5, (Math.random() - 0.5) * 11, 0xfef08a, 0.65);
    }
  }

  // Physics knockback impulse
  if (knockForce > 0) {
    target.vel.x += knockX * knockForce;
    target.vel.z += knockZ * knockForce;
    target.vel.y = Math.max(target.vel.y, Math.min(13, knockForce * 0.34));
    target.grounded = false;
    target.suspensionVel = (target.suspensionVel || 0) - Math.min(5, knockForce * 0.16);
    if (knockForce >= 26 && !target.tipped) {
      target.triggerTipOver(Math.random() < 0.5 ? 1 : -1);
    }
  }

  const isFatal = target.hp <= 0;
  if (attacker && attacker.isPlayer && attacker !== target) {
    sound.playHit(isFatal, hitZone);
    if (hitZone === 'rear') showHitIndicator(`REAR CRIT! -${dmg}`, 'bg-amber-500/35 border-amber-300 text-amber-100');
    else if (hitZone === 'front') showHitIndicator(`FRONT ARMOR -${dmg}`, 'bg-sky-500/30 border-sky-300 text-sky-100');
    else if (hitZone === 'side') showHitIndicator(`DIRECT HIT -${dmg}`, 'bg-white/20 border-white/50 text-white');
  } else if (target.isPlayer) {
    sound.playHit(isFatal, hitZone);
    if (hitZone === 'rear') showHitIndicator(`REAR HIT! -${dmg}`, 'bg-red-600/50 border-red-300 text-red-100');
    else if (hitZone === 'front') showHitIndicator(`ARMOR BLOCK -${dmg}`, 'bg-sky-500/30 border-sky-300 text-sky-100');
  }

  if (isFatal) {
    spawnExplosion(target.pos.x, target.pos.y + 1.4, target.pos.z, 10.5, 0xff5500, true);
    target.deaths += 1;
    target.lives = Math.max(0, target.lives - 1);
    if (attacker && attacker !== target) {
      attacker.kills += 1;
      pushKillFeed(`${attacker.name} BLASTED ${target.name}!`, attacker.color);
    } else {
      pushKillFeed(`${target.name} WAS DESTROYED!`, target.color);
    }

    if (target.lives > 0) {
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
  const isBig = (def.id === 'nuke' || def.splashRadius >= 10);
  spawnExplosion(x, y, z, def.splashRadius, def.color, isBig);

  const isAuth = (!mp.active || mp.isHost);
  if (!isAuth) return;

  // Splash & direct-hit damage to all alive vehicles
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
      applyVehicleDamage(a, def.damage, attacker, dx / hLen, dz / hLen, def.knockback, hitZone);
    } else if (d < def.splashRadius) {
      // Self splash reduced to 35% so firing up-close feels fair
      const selfMult = (a === attacker) ? 0.35 : 1.0;
      const falloff = 1 - (d / def.splashRadius) * 0.72;
      const hLen = Math.max(0.01, Math.hypot(dx, dz));
      applyVehicleDamage(a, def.damage * falloff * selfMult, attacker, dx / hLen, dz / hLen, def.knockback * falloff, null);
    }
  }

  // Chain-detonate nearby explosive barrels
  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (!b.intact || b.fuseTimer > 0) continue;
    const d = Math.hypot(b.x - x, b.z - z);
    if (d < def.splashRadius + 1.8) {
      b.fuseTimer = 0.08 + Math.random() * 0.08;
      b.fuseAttacker = attacker;
    }
  }
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
      p.mat.dispose();
      projectiles.splice(i, 1);
      continue;
    }

    p.vel.y -= p.def.gravity * dt;
    p.pos.addScaledVector(p.vel, dt);
    p.mesh.position.copy(p.pos);

    let hit = false;
    let directTarget = null;

    // 1. Direct hit against vehicles
    for (let j = 0; j < atvs.length; j++) {
      const a = atvs[j];
      if (a === p.owner || !a.alive || a.respawnTimer > 0) continue;
      const dx = p.pos.x - a.pos.x;
      const dy = p.pos.y - (a.pos.y + 1.25);
      const dz = p.pos.z - a.pos.z;
      if (dx * dx + dz * dz < 6.25 && Math.abs(dy) < 2.2) {
        hit = true;
        directTarget = a;
        break;
      }
    }

    // 2. Direct hit against intact explosive barrels
    if (!hit) {
      for (let j = 0; j < barrels.length; j++) {
        const b = barrels[j];
        if (!b.intact) continue;
        const dx = p.pos.x - b.x;
        const dz = p.pos.z - b.z;
        if (dx * dx + dz * dz < 2.6 && Math.abs(p.pos.y - (b.y + 1.0)) < 2.0) {
          hit = true;
          detonateBarrel(b, p.owner);
          break;
        }
      }
    }

    // 3. Terrain impact
    if (!hit) {
      const gy = getTerrainHeight(p.pos.x, p.pos.z);
      if (p.pos.y <= gy + 0.15) {
        p.pos.y = gy + 0.15;
        hit = true;
      }
    }

    // 4. Obstacle / train / arena wall impact
    if (!hit) {
      for (let j = 0; j < obstacles.length; j++) {
        const o = obstacles[j];
        const dx = p.pos.x - o.x, dz = p.pos.z - o.z;
        if (dx * dx + dz * dz < (o.radius + 0.5) * (o.radius + 0.5)) { hit = true; break; }
      }
    }
    if (!hit && currentMapId === 'iron_rail' && ironRailTrain) {
      for (let j = 0; j < ironRailTrain.cars.length; j++) {
        const car = ironRailTrain.cars[j];
        if (Math.hypot(p.pos.x - car.x, p.pos.z - car.z) < 4.2 && p.pos.y < IRON_RAIL_Y + 5.6) {
          hit = true; break;
        }
      }
    }
    if (!hit && Math.hypot(p.pos.x, p.pos.z) > BOWL_EDGE_RADIUS) {
      hit = true;
    }

    if (hit) {
      detonateAt(p.pos.x, p.pos.y, p.pos.z, p.def, p.owner, directTarget);
      if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
      p.mat.dispose();
      projectiles.splice(i, 1);
    }
  }
}

// ---- Arena Powerup Pickups ----
const PICKUP_SPECS = [
  { type: 'health', label: 'REPAIR +40',    color: 0x22c55e, hex: '#22c55e' },
  { type: 'spread', label: 'TRIPLE SHOT',   color: 0xf97316, hex: '#f97316' },
  { type: 'rapid',  label: 'AUTOCANNON',    color: 0xfacc15, hex: '#facc15' },
  { type: 'shield', label: 'ARMOR SHIELD',  color: 0x38bdf8, hex: '#38bdf8' },
  { type: 'health', label: 'REPAIR +40',    color: 0x22c55e, hex: '#22c55e' },
  { type: 'nuke',   label: 'MEGA MORTAR',   color: 0xc084fc, hex: '#c084fc' },
  { type: 'spread', label: 'TRIPLE SHOT',   color: 0xf97316, hex: '#f97316' },
  { type: 'rapid',  label: 'AUTOCANNON',    color: 0xfacc15, hex: '#facc15' }
];

function spawnArenaPickups() {
  const grp = ensureCombatGroup();
  if (!grp) return;
  const ringR = Math.min(92, BOWL_START_RADIUS * 0.44);

  for (let i = 0; i < PICKUP_SPECS.length; i++) {
    const spec = PICKUP_SPECS[i];
    const ang = (i / PICKUP_SPECS.length) * Math.PI * 2 + 0.35;
    const r = (i === 5) ? 0 : (i % 2 === 0 ? ringR * 0.65 : ringR);
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const y = getTerrainHeight(x, z);

    const g = new THREE.Group();
    g.position.set(x, y, z);

    // Glowing base pad ring
    const ringMat = new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.85, 20), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    g.add(ring);

    // Floating icon mesh
    const iconMat = new THREE.MeshStandardMaterial({
      color: spec.color, emissive: spec.color, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.35
    });
    let icon;
    if (spec.type === 'health') {
      icon = new THREE.Group();
      icon.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 0.45), iconMat));
      icon.add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.4, 0.45), iconMat));
    } else if (spec.type === 'shield') {
      icon = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), iconMat);
    } else {
      icon = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.0, 1.25), iconMat);
    }
    icon.position.y = 1.65;
    g.add(icon);

    grp.add(g);
    pickups.push({
      id: i,
      type: spec.type,
      label: spec.label,
      color: spec.color,
      hex: spec.hex,
      x, y, z,
      group: g,
      icon,
      active: true,
      respawnTimer: 0
    });
  }
}

function applyPickupToVehicle(atv, pk) {
  if (pk.type === 'health') {
    atv.hp = Math.min(atv.maxHp || MAX_HP, atv.hp + 40);
    updateHealthBarSprite(atv);
  } else if (pk.type === 'shield') {
    atv.shieldBoostTimer = 6.5;
    updateHealthBarSprite(atv);
  } else if (WEAPON_DEFS[pk.type]) {
    atv.weaponType = pk.type;
    atv.weaponAmmo = WEAPON_DEFS[pk.type].ammo;
  }
  pk.active = false;
  pk.respawnTimer = 14.0;
  pk.icon.visible = false;
  if (atv.isPlayer) {
    sound.playPowerup();
    pushKillFeed(`PICKED UP ${pk.label}!`, pk.hex);
  }
}

function updatePickups(dt) {
  const t = gfxElapsedTime || 0;
  for (let i = 0; i < pickups.length; i++) {
    const pk = pickups[i];
    if (!pk.active) {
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

      barrels.push({
        x: bx, y: by, z: bz,
        mesh: bg,
        intact: true,
        fuseTimer: 0,
        fuseAttacker: null
      });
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
    // High-speed ramming into a barrel also detonates it!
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

function updateCombatSystem(dt) {
  updateProjectiles(dt);
  updateExplosions(dt);
  updatePickups(dt);
  updateBarrels(dt);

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

  // Periodic kill-feed fade cleanup
  if (killFeed.length > 0 && performance.now() - killFeed[killFeed.length - 1].ts > 5200) {
    renderKillFeed();
  }
}
