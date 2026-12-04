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
  matchEndDelayTimer = 0;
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

  const xOffsets = isTwin ? [-0.26, 0.26] : [0];
  xOffsets.forEach((bx) => {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(barrelR * 0.88, barrelR, barrelLen, 10), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, 0.02, 0.35 + barrelLen * 0.5);
    barrel.castShadow = true;
    gunGroup.add(barrel);

    const brake = new THREE.Mesh(new THREE.CylinderGeometry(barrelR * 1.32, barrelR * 1.18, 0.24, 10), isRail ? new THREE.MeshBasicMaterial({ color: 0x38bdf8 }) : darkMat);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(bx, 0.02, 0.35 + barrelLen + 0.06);
    gunGroup.add(brake);
  });

  const flashMat = new THREE.MeshBasicMaterial({ color: w.color || 0xfff3b0, transparent: true, opacity: 0.92 });
  const flash = new THREE.Mesh(new THREE.OctahedronGeometry(isHeavy ? 0.56 : 0.40, 0), flashMat);
  flash.position.set(0, 0.02, 0.35 + barrelLen + 0.30);
  flash.scale.set(0.9, 0.9, 1.9);
  flash.visible = false;
  gunGroup.add(flash);

  atv.chassisPivot.add(gunGroup);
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

// ---- Smoking Charred Tank Wrecks (Identifiable Burned-Out Husks) ----
function spawnTankWreck(atv) {
  const grp = ensureCombatGroup();
  if (!grp || !atv) return;
  const sc = (atv.loadout && atv.loadout.scale) || 1.2;
  const baseY = getTerrainHeight(atv.pos.x, atv.pos.z);

  const wGrp = new THREE.Group();
  wGrp.position.set(atv.pos.x, baseY, atv.pos.z);
  wGrp.rotation.y = atv.heading;

  const disposeMats = [];
  const disposeGeos = [];
  const sootColor = new THREE.Color(0x16161a);
  const emberTint = new THREE.Color(0x3b1200);

  if (atv.chassisPivot) {
    const husk = atv.chassisPivot.clone(true);
    // Reset live transform offsets and collapse/sink the hull into the crater
    husk.position.set(0, -0.22 * sc, 0);
    husk.rotation.set(
      (Math.random() - 0.5) * 0.16,
      (Math.random() - 0.5) * 0.12,
      (Math.random() < 0.5 ? 1 : -1) * (0.12 + Math.random() * 0.14)
    );
    husk.scale.set(sc * 1.03, sc * 0.80, sc * 1.02);

    const toRemove = [];
    husk.traverse((node) => {
      if (node.isSprite || node.isLight) {
        toRemove.push(node);
        return;
      }
      if (!node.isMesh) return;
      // Hide muzzle flashes / transparent energy glow shells on the dead husk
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
          // Heavily scorch original armor tint while keeping faint hue/markings identifiable
          m.color.copy(srcMat.color).multiplyScalar(0.18).lerp(sootColor, 0.58);
        }
        disposeMats.push(m);
        return m;
      };

      if (Array.isArray(node.material)) {
        node.material = node.material.map(charOne);
      } else {
        node.material = charOne(node.material);
      }
    });
    for (let i = 0; i < toRemove.length; i++) {
      if (toRemove[i].parent) toRemove[i].parent.remove(toRemove[i]);
    }
    wGrp.add(husk);
  } else {
    // Fallback minimal husk if chassisPivot was unavailable
    const charMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.96, metalness: 0.25 });
    const hullGeo = new THREE.BoxGeometry(1.9, 0.62, 2.8);
    disposeMats.push(charMat);
    disposeGeos.push(hullGeo);
    const hull = new THREE.Mesh(hullGeo, charMat);
    hull.position.set(0, 0.36 * sc, 0);
    hull.scale.setScalar(sc);
    wGrp.add(hull);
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
  const fx = Math.sin(playerATV.heading), fz = Math.cos(playerATV.heading);
  let locked = false;
  for (let i = 0; i < atvs.length; i++) {
    const t = atvs[i];
    if (t === playerATV || !t.alive || t.respawnTimer > 0 || t.cloakTimer > 0) continue;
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
        if (!a.alive || a.respawnTimer > 0 || a === m.owner) continue;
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

// ---- Destructible Foundry Shortcut Walls ----
function damageDestructible(wall, amount, attacker) {
  if (!wall || !wall.intact) return;
  wall.hp -= amount;
  if (wall.hp <= 0) {
    wall.intact = false;
    if (wall.mesh) wall.mesh.visible = false;
    spawnExplosion(wall.x, wall.y + wall.hh * 0.5, wall.z, 9.5, 0xf59e0b, true);
    if (attacker && attacker.isPlayer) {
      pushKillFeed('SHORTCUT BLASTED OPEN!', '#f59e0b');
    }
  } else if (wall.bodyMat) {
    const dmgFrac = 1 - wall.hp / wall.maxHp;
    wall.bodyMat.color.setRGB(0.39 - dmgFrac * 0.22, 0.45 - dmgFrac * 0.28, 0.54 - dmgFrac * 0.34);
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
    if (t === shooter || !t.alive || t.respawnTimer > 0) continue;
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

function fireVehicleWeapon(atv, fromNet, overrideWeapon) {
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

  // Recoil kick scaled by weapon weight and tank mass
  const massFactor = 1 / Math.max(0.65, (atv.loadout ? atv.loadout.mass : 1.0));
  const recoil = (def.damage >= 40 ? 2.6 : (def.cooldown < 0.25 ? 0.45 : 1.35)) * massFactor;
  atv.suspensionVel = Math.max(-6, (atv.suspensionVel || 0) - recoil);
  atv.visualPitch = (atv.visualPitch || 0) - recoil * 0.04;

  const sinH = Math.sin(atv.heading);
  const cosH = Math.cos(atv.heading);
  const rightX = cosH, rightZ = -sinH;
  const sc = (atv.loadout && atv.loadout.scale) || 1.0;
  const muzzlePos = new THREE.Vector3(
    atv.pos.x + sinH * (2.65 * sc),
    atv.pos.y + 1.36 * sc + (atv.suspensionBounce || 0),
    atv.pos.z + cosH * (2.65 * sc)
  );
  const pitch = computeAutoPitch(atv, muzzlePos, sinH, cosH, def.speed, def.gravity);
  const grp = ensureCombatGroup();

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

    const yaw = atv.heading + yawOff;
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
      bouncesLeft: def.bounces || 0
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
  if (atv.isPlayer && typeof addCameraShake === 'function') {
    addCameraShake(def.damage >= 38 ? 0.36 : (def.cooldown < 0.25 ? 0.06 : 0.16));
  }

  if (!fromNet && wId !== 'standard') {
    atv.weaponAmmo -= 1;
    if (atv.weaponAmmo <= 0) {
      atv.weaponType = 'standard';
      atv.weaponAmmo = 0;
    }
  }

  if (!fromNet && mp.active && atv.isPlayer && typeof sendFireEvent === 'function') {
    sendFireEvent(wId);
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

function applyVehicleDamage(target, amount, attacker, knockX, knockZ, knockForce, hitZone, ignoreFrontArmor) {
  if (!target || !target.alive || target.respawnTimer > 0) return;
  const isAuth = (!mp.active || mp.isHost);
  if (!isAuth) return;

  if (target.spawnShieldTimer > 0) return;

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
    if (ignoreFrontArmor && hitZone === 'front') showHitIndicator(`ARMOR MELT -${dmg}`, 'bg-orange-500/40 border-orange-300 text-orange-100');
    else if (hitZone === 'rear') showHitIndicator(`REAR CRIT! -${dmg}`, 'bg-amber-500/35 border-amber-300 text-amber-100');
    else if (hitZone === 'front') showHitIndicator(`FRONT ARMOR -${dmg}`, 'bg-sky-500/30 border-sky-300 text-sky-100');
    else if (hitZone === 'side') showHitIndicator(`DIRECT HIT -${dmg}`, 'bg-white/20 border-white/50 text-white');
  } else if (target.isPlayer) {
    sound.playImpact({ isFatal, hitZone, isFlame: !!ignoreFrontArmor, dist: 0 });
    if (typeof addCameraShake === 'function') addCameraShake(hitZone === 'rear' ? 0.78 : (hitZone === 'front' ? 0.28 : 0.48));
    flashDamageVignette(hitZone);
    if (hitZone === 'rear') showHitIndicator(`REAR HIT! -${dmg}`, 'bg-red-600/50 border-red-300 text-red-100');
    else if (hitZone === 'front' && !ignoreFrontArmor) showHitIndicator(`ARMOR BLOCK -${dmg}`, 'bg-sky-500/30 border-sky-300 text-sky-100');
  } else if (impDist < 95 && hitZone) {
    sound.playImpact({ isFatal, hitZone, isFlame: !!ignoreFrontArmor, dist: impDist });
  }

  if (isFatal) {
    spawnExplosion(target.pos.x, target.pos.y + 1.4, target.pos.z, 10.5, 0xff5500, true);
    spawnTankWreck(target);
    if (target.isPlayer && typeof addCameraShake === 'function') addCameraShake(1.15);
    target.deaths += 1;
    target.lives = Math.max(0, target.lives - 1);
    if (attacker && attacker !== target) {
      attacker.kills += 1;
      const taunt = WDL_TAUNTS[Math.floor(Math.random() * WDL_TAUNTS.length)];
      pushKillFeed(`${attacker.name} ${taunt} ${target.name}!`, attacker.color);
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
  const isFlame = !!def.ignoreFrontArmor;
  const isBig = (def.id === 'nuke' || def.splashRadius >= 10);
  if (!isFlame) {
    spawnExplosion(x, y, z, def.splashRadius, def.color, isBig);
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

  // Damage nearby destructible shortcut walls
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
        if (a === p.owner || !a.alive || a.respawnTimer > 0 || a.cloakTimer > 0) continue;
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

    let hit = false;
    let directTarget = null;
    let bounced = false;

    // 1. Direct hit against vehicles
    for (let j = 0; j < atvs.length; j++) {
      const a = atvs[j];
      if (a === p.owner || !a.alive || a.respawnTimer > 0) continue;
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

    // 5. Obstacles / train / arena rim (bounce rail/plasma bolts once!)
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
  if (pk.type === 'health') {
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
  pk.respawnTimer = 14.0;
  pk.icon.visible = false;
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
        if (relSpd > 16) {
          const ramA = (a.loadout ? a.loadout.ramBonus : 1.0) * (a.overdriveTimer > 0 ? 1.5 : 1.0);
          const ramB = (b.loadout ? b.loadout.ramBonus : 1.0) * (b.overdriveTimer > 0 ? 1.5 : 1.0);
          const isTurboRam = ramA > 1.2 || ramB > 1.2;
          const ramDist = (a.isPlayer || b.isPlayer) ? 0 : (playerATV ? Math.hypot(playerATV.pos.x - a.pos.x, playerATV.pos.z - a.pos.z) : 999);
          if (ramDist < 90) sound.playRamImpact(relSpd, isTurboRam, ramDist);
          if (mA * ramA > mB * 1.15 && (a.ramCooldown || 0) <= 0) {
            a.ramCooldown = 0.7;
            const dmg = Math.min(34, Math.round((relSpd - 12) * 0.65 * (mA / mB) * ramA));
            if (dmg >= 6) applyVehicleDamage(b, dmg, a, nx, nz, 18 * (mA / mB), null, false);
          }
          if (mB * ramB > mA * 1.15 && (b.ramCooldown || 0) <= 0) {
            b.ramCooldown = 0.7;
            const dmg = Math.min(34, Math.round((relSpd - 12) * 0.65 * (mB / mA) * ramB));
            if (dmg >= 6) applyVehicleDamage(a, dmg, b, -nx, -nz, 18 * (mB / mA), null, false);
          }
        }
      }
    }
  }
}

function updateCombatSystem(dt) {
  updateProjectiles(dt);
  updateExplosions(dt);
  updateWrecks(dt);
  updatePickups(dt);
  updateBarrels(dt);
  updateMines(dt);
  updateVehicleRamming();
  updateTargetLockReticle();

  if (_damageFlashTimer > 0) {
    _damageFlashTimer = Math.max(0, _damageFlashTimer - dt);
    const dv = document.getElementById('damage-vignette');
    if (dv) dv.style.opacity = (_damageFlashTimer / 0.28).toFixed(2);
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

  if (killFeed.length > 0 && performance.now() - killFeed[killFeed.length - 1].ts > 5200) {
    renderKillFeed();
  }
}
