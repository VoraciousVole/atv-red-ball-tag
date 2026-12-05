'use strict';

// World Destruction League: Thunder Tanks — Tank Phenotypes, Garage Mods, Loadout Resolver & 3D Hull Builders

const TANK_CLASSES = {
  abrams: {
    id: 'abrams',
    name: 'M1A1 THUNDER',
    role: 'Balanced MBT',
    desc: 'Heavy armored battle tank. Reliable 120mm cannon, solid front plate.',
    maxHp: 110,
    armor: { front: 0.78, side: 1.0, rear: 1.32 },
    scale: 1.38,
    hitRadius: 3.1,
    maxSpeed: 28,
    accel: 22,
    turnRate: 1.95,
    mass: 1.55,
    tipResist: 2.4,
    camBack: 8.4,
    camHeight: 3.4,
    enginePitch: 0.72,
    canDrift: false,
    hover: false,
    canStrafe: false,
    weapon: { id: 'abrams_cannon', name: '120MM CANNON', cooldown: 0.76, speed: 130, damage: 29, splashRadius: 6.5, knockback: 18, gravity: 11, color: 0xffd166, radius: 0.34, count: 1, spread: 0 }
  },
  goliath: {
    id: 'goliath',
    name: 'GOLIATH',
    role: 'Super-Heavy Siege',
    desc: 'Colossal rolling fortress & devastating siege gun. Slow, unstoppable, crushes light tanks.',
    maxHp: 165,
    armor: { front: 0.62, side: 0.85, rear: 1.22 },
    scale: 1.70,
    hitRadius: 3.8,
    maxSpeed: 19,
    accel: 14,
    turnRate: 1.35,
    mass: 2.75,
    tipResist: 4.5,
    camBack: 9.8,
    camHeight: 3.85,
    enginePitch: 0.50,
    canDrift: false,
    hover: false,
    canStrafe: false,
    weapon: { id: 'goliath_siege', name: 'SIEGE HOWITZER', cooldown: 1.28, speed: 108, damage: 46, splashRadius: 10.5, knockback: 30, gravity: 16, color: 0xff6b00, radius: 0.50, count: 1, spread: 0 }
  },
  rhino: {
    id: 'rhino',
    name: 'RHINO',
    role: 'Heavy Tank Hunter',
    desc: 'Fortress bulldozer front (52% resist) & high-velocity rail gun. Weak rear!',
    maxHp: 130,
    armor: { front: 0.48, side: 1.12, rear: 1.58 },
    scale: 1.48,
    hitRadius: 3.3,
    maxSpeed: 24,
    accel: 18,
    turnRate: 1.65,
    mass: 1.95,
    tipResist: 3.0,
    camBack: 8.8,
    camHeight: 3.5,
    enginePitch: 0.62,
    canDrift: false,
    hover: false,
    canStrafe: false,
    weapon: { id: 'rhino_rail', name: 'HV RAIL CANNON', cooldown: 1.05, speed: 185, damage: 40, splashRadius: 4.5, knockback: 22, gravity: 2.5, color: 0x38bdf8, radius: 0.28, count: 1, spread: 0, bounces: 1 }
  },
  mototank: {
    id: 'mototank',
    name: 'MOTOTANK',
    role: 'Fast Scout',
    desc: 'Blistering speed, sharp drifts & twin rapid cannons. Fragile — flank & never stop!',
    maxHp: 78,
    armor: { front: 0.94, side: 1.08, rear: 1.36 },
    scale: 1.0,
    hitRadius: 2.2,
    maxSpeed: 48,
    accel: 44,
    turnRate: 2.90,
    mass: 0.62,
    tipResist: 0.95,
    camBack: 6.8,
    camHeight: 3.0,
    enginePitch: 1.15,
    canDrift: true,
    hover: false,
    canStrafe: false,
    useRaptorGlb: true,
    weapon: { id: 'moto_twin', name: 'TWIN AUTOGUNS', cooldown: 0.28, speed: 146, damage: 11, splashRadius: 3.2, knockback: 6, gravity: 6, color: 0xfacc15, radius: 0.22, count: 2, parallel: 0.55, spread: 0.02 }
  },
  hovertank: {
    id: 'hovertank',
    name: 'HOVERTANK',
    role: 'Anti-Grav Strafe',
    desc: 'Smooth air-cushion glide over water & landmines! Strafe sideways (Q/E) & fire plasma.',
    maxHp: 92,
    armor: { front: 0.85, side: 1.0, rear: 1.28 },
    scale: 1.05,
    hitRadius: 2.4,
    maxSpeed: 45,
    accel: 38,
    turnRate: 2.65,
    mass: 0.80,
    tipResist: 4.0,
    camBack: 7.4,
    camHeight: 3.1,
    enginePitch: 0.95,
    canDrift: false,
    hover: true,
    canStrafe: true,
    weapon: { id: 'hover_plasma', name: 'PLASMA BOLTER', cooldown: 0.52, speed: 155, damage: 22, splashRadius: 4.8, knockback: 13, gravity: 1.5, color: 0x22d3ee, radius: 0.30, count: 1, spread: 0, bounces: 1 }
  },
  inferno: {
    id: 'inferno',
    name: 'INFERNO',
    role: 'Flame Brawler',
    desc: 'Mid-weight close-range flamethrower that MELTS right through heavy front armor!',
    maxHp: 108,
    armor: { front: 0.82, side: 1.0, rear: 1.38 },
    scale: 1.22,
    hitRadius: 2.8,
    maxSpeed: 36,
    accel: 31,
    turnRate: 2.25,
    mass: 1.15,
    tipResist: 1.65,
    camBack: 7.8,
    camHeight: 3.2,
    enginePitch: 0.85,
    canDrift: false,
    hover: false,
    canStrafe: false,
    weapon: { id: 'inferno_flame', name: 'FLAMETHROWER', cooldown: 0.14, speed: 78, damage: 11, splashRadius: 4.5, knockback: 4, gravity: -3.0, color: 0xff5500, radius: 0.52, count: 1, spread: 0.10, maxLife: 0.46, ignoreFrontArmor: true }
  },
  hornet: {
    id: 'hornet',
    name: 'HORNET',
    role: 'Missile Striker',
    desc: 'Agile rocket platform firing dual homing micro-missiles that curve at foes.',
    maxHp: 88,
    armor: { front: 0.90, side: 1.05, rear: 1.35 },
    scale: 1.22,
    hitRadius: 2.7,
    maxSpeed: 38,
    accel: 34,
    turnRate: 2.45,
    mass: 0.95,
    tipResist: 1.35,
    camBack: 7.6,
    camHeight: 3.2,
    enginePitch: 0.98,
    canDrift: true,
    hover: false,
    canStrafe: false,
    weapon: { id: 'hornet_rockets', name: 'HOMING SALVO', cooldown: 0.92, speed: 96, damage: 18, splashRadius: 5.5, knockback: 14, gravity: 2.0, color: 0xf43f5e, radius: 0.28, count: 2, parallel: 0.72, spread: 0.05, homing: 2.8 }
  }
};

const TANK_MODS = {
  gun: {
    stock:  { id: 'stock',  cost: 0, label: 'Stock Gun',       desc: 'Chassis signature weapon' },
    hydra:  { id: 'hydra',  cost: 2, label: 'Twin Hydra',      desc: 'Dual parallel barrels (2× shots, faster RoF)' },
    mortar: { id: 'mortar', cost: 2, label: 'Arc Mortar',      desc: 'Lobbed shell with huge blast radius' },
    siege:  { id: 'siege',  cost: 3, label: 'Heavy Siege',     desc: '+35% damage & knockback, slower reload' },
    rail:   { id: 'rail',   cost: 3, label: 'Rail Laser',      desc: 'High-velocity bouncing plasma beam' }
  },
  engine: {
    stock:  { id: 'stock',  cost: 0, label: 'Stock Drive',     desc: 'Balanced chassis physics' },
    gyro:   { id: 'gyro',   cost: 1, label: 'Gyro Stabilizer', desc: '+26% turn rate, ultra-stable' },
    turbo:  { id: 'turbo',  cost: 2, label: 'Turbo Ram',       desc: '+14% speed & ramming deals damage' },
    hover:  { id: 'hover',  cost: 3, label: 'Hover Kit',       desc: 'Anti-grav glide, Q/E strafe, mine-safe' }
  },
  utility: {
    none:      { id: 'none',      cost: 0, label: 'None (Stock)',  desc: 'No extra utility module (0 slots)' },
    overdrive: { id: 'overdrive', cost: 1, label: 'Overdrive',     desc: '[X] 3s Nitro Speed & Ram Surge' },
    mines:     { id: 'mines',     cost: 2, label: 'Mine Layer',    desc: '[X] Drop Proximity Landmine' },
    armor:     { id: 'armor',     cost: 2, label: 'Reactive Plate', desc: '+22 HP & -18% Front Damage (Passive)' },
    cloak:     { id: 'cloak',     cost: 3, label: 'Stealth Cloak', desc: '[X] 4.5s Invisibility + Radar Hide' }
  }
};

function getModsCost(mods) {
  const m = mods || {};
  const gCost = (TANK_MODS.gun[m.gun] && TANK_MODS.gun[m.gun].cost) || 0;
  const eCost = (TANK_MODS.engine[m.engine] && TANK_MODS.engine[m.engine].cost) || 0;
  const uCost = (TANK_MODS.utility[m.utility] && TANK_MODS.utility[m.utility].cost) || 0;
  return gCost + eCost + uCost;
}

function resolveTankLoadout(classId, mods) {
  const base = TANK_CLASSES[classId] || TANK_CLASSES.abrams;
  const m = Object.assign({ gun: 'stock', engine: 'stock', utility: 'none' }, mods || {});
  if (m.utility === 'stock') m.utility = 'none';

  let maxHp = base.maxHp;
  const armor = { front: base.armor.front, side: base.armor.side, rear: base.armor.rear };
  const scale = base.scale || 1.25;
  const hitRadius = base.hitRadius || 2.8;
  let maxSpeed = base.maxSpeed;
  let accel = base.accel;
  let turnRate = base.turnRate;
  let mass = base.mass;
  let tipResist = base.tipResist;
  const camBack = base.camBack || 11.4;
  const camHeight = base.camHeight || 4.7;
  const enginePitch = base.enginePitch || 0.78;
  let canDrift = !!base.canDrift;
  let hover = !!base.hover;
  let canStrafe = !!base.canStrafe;
  let ramBonus = 1.0;

  // Engine mods
  if (m.engine === 'turbo') {
    maxSpeed *= 1.14;
    accel *= 1.18;
    ramBonus = 1.65;
  } else if (m.engine === 'gyro') {
    turnRate *= 1.26;
    tipResist *= 2.4;
  } else if (m.engine === 'hover') {
    hover = true;
    canStrafe = true;
    canDrift = false;
    maxSpeed *= 1.06;
    tipResist *= 2.6;
  }

  // Utility passive mod
  if (m.utility === 'armor') {
    maxHp += 22;
    armor.front = Math.max(0.35, +(armor.front * 0.82).toFixed(2));
    maxSpeed *= 0.94;
    mass *= 1.15;
  }

  // Gun mods
  const weapon = Object.assign({}, base.weapon);
  if (m.gun === 'hydra') {
    weapon.name = 'TWIN HYDRA';
    weapon.count = 2;
    weapon.parallel = 0.65;
    weapon.damage = Math.max(8, Math.round(weapon.damage * 0.64));
    weapon.cooldown = +(weapon.cooldown * 0.82).toFixed(2);
    weapon.spread = 0.025;
  } else if (m.gun === 'rail') {
    weapon.name = 'RAIL LASER';
    weapon.speed = 195;
    weapon.gravity = 1.2;
    weapon.bounces = 1;
    weapon.color = 0x38bdf8;
    weapon.radius = 0.26;
    weapon.count = 1;
    weapon.damage = Math.round(weapon.damage * 1.12);
    weapon.cooldown = Math.max(0.45, +(weapon.cooldown * 1.08).toFixed(2));
    weapon.ignoreFrontArmor = false;
    weapon.homing = 0;
  } else if (m.gun === 'mortar') {
    weapon.name = 'ARC MORTAR';
    weapon.speed = 86;
    weapon.gravity = 24;
    weapon.splashRadius = Math.max(11.5, weapon.splashRadius * 1.55);
    weapon.knockback = Math.max(26, weapon.knockback * 1.4);
    weapon.damage = Math.round(weapon.damage * 1.22);
    weapon.cooldown = +(weapon.cooldown * 1.28).toFixed(2);
    weapon.color = 0xf97316;
    weapon.radius = 0.48;
    weapon.count = 1;
    weapon.homing = 0;
  } else if (m.gun === 'siege') {
    weapon.name = 'SIEGE ' + weapon.name;
    weapon.damage = Math.round(weapon.damage * 1.35);
    weapon.knockback = Math.round(weapon.knockback * 1.35);
    weapon.splashRadius = +(weapon.splashRadius * 1.18).toFixed(1);
    weapon.cooldown = +(weapon.cooldown * 1.25).toFixed(2);
  }

  return {
    classId: base.id,
    className: base.name,
    role: base.role,
    mods: m,
    maxHp,
    armor,
    scale,
    hitRadius,
    maxSpeed,
    accel,
    turnRate,
    mass,
    tipResist,
    camBack,
    camHeight,
    enginePitch,
    canDrift,
    hover,
    canStrafe,
    ramBonus,
    utilityType: m.utility || 'none',
    useRaptorGlb: !!base.useRaptorGlb && !hover,
    weapon
  };
}

// ---- Procedural Battle-Worn Team Skins & Chunky Tank Treads ----
const _tankHullTexCache = {};
let _tankTreadTex = null;

function getTankTreadTexture() {
  if (_tankTreadTex) return _tankTreadTex;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  // Base rusty-mud steel
  ctx.fillStyle = '#2d241e';
  ctx.fillRect(0, 0, 128, 256);
  // Chunky interlocking track links
  for (let y = 0; y < 256; y += 22) {
    ctx.fillStyle = '#47382e';
    ctx.fillRect(4, y + 2, 120, 16);
    ctx.fillStyle = '#634f40';
    ctx.fillRect(10, y + 4, 46, 10);
    ctx.fillRect(72, y + 4, 46, 10);
    // Dark recessed link pins & shadow gap
    ctx.fillStyle = '#120e0c';
    ctx.fillRect(0, y, 128, 3);
    ctx.fillRect(58, y + 3, 12, 16);
    // Mud & rust flecks
    ctx.fillStyle = 'rgba(130, 88, 48, 0.35)';
    ctx.fillRect((y * 13) % 90, y + 5, 22, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.5);
  _tankTreadTex = tex;
  return tex;
}

function getTankHullTexture(hexColor) {
  const key = String(hexColor || 0x0284c7);
  if (_tankHullTexCache[key]) return _tankHullTexCache[key];

  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const col = new THREE.Color(hexColor || 0x0284c7);
  const hsl = { h: 0, s: 0, l: 0 };
  col.getHSL(hsl);

  // Determine unique team livery pattern from team hue!
  // Blue (~0.55): Star-Spangled / Racing Stripes; Red (~0.0/0.98): Tiger Camo;
  // Yellow/Amber (~0.11): Hazard Chevrons; Green (~0.35): Woodland Camo;
  // Purple/Violet (~0.75): Urban Splinter Camo; Orange (~0.06): Scorched Flame Stripes
  const baseHex = '#' + col.getHexString();
  const darkCol = col.clone().multiplyScalar(0.52);
  const lightCol = col.clone().lerp(new THREE.Color(0xf8fafc), 0.32);

  // 1. Base painted steel coat
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // 2. Unique Team Livery Pattern
  const h = hsl.h;
  if (h >= 0.48 && h <= 0.66) {
    // Blue Team: WDL Patriot / Racing Twin Stripes + Star Emblem
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(104, 0, 14, 256);
    ctx.fillRect(138, 0, 14, 256);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(120, 0, 16, 256);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(0, 0, 28, 256);
    ctx.fillRect(228, 0, 28, 256);
  } else if (h >= 0.08 && h <= 0.19) {
    // Yellow/Gold Team: Industrial Hazard Chevrons
    ctx.fillStyle = '#18181b';
    for (let i = -256; i < 512; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i + 20, 0);
      ctx.lineTo(i - 60, 256); ctx.lineTo(i - 80, 256);
      ctx.closePath(); ctx.fill();
    }
  } else if (h >= 0.25 && h <= 0.47) {
    // Green Team: Woodland Camo Blobs
    const blobs = [
      [30, 40, 72, 46, '#14331d'], [155, 25, 86, 52, '#3d4f28'],
      [85, 110, 95, 58, '#1a2e1a'], [190, 145, 78, 62, '#4a3d24'],
      [20, 180, 90, 55, '#3b4a26'], [130, 200, 82, 48, '#142918']
    ];
    blobs.forEach(([bx, by, bw, bh, bc]) => {
      ctx.fillStyle = bc;
      ctx.beginPath(); ctx.ellipse(bx, by, bw * 0.5, bh * 0.5, 0.3, 0, Math.PI * 2); ctx.fill();
    });
  } else if (h >= 0.67 && h <= 0.88) {
    // Purple/Violet Team: Urban Angular Splinter Camo
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(140, 0); ctx.lineTo(75, 130); ctx.lineTo(0, 90); ctx.fill();
    ctx.fillStyle = '#' + lightCol.getHexString();
    ctx.beginPath(); ctx.moveTo(160, 40); ctx.lineTo(256, 15); ctx.lineTo(256, 160); ctx.lineTo(130, 135); ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.moveTo(40, 165); ctx.lineTo(195, 145); ctx.lineTo(155, 256); ctx.lineTo(10, 256); ctx.fill();
  } else if (h > 0.03 && h < 0.08) {
    // Orange Team: Scorched Flame & Iron Plate Stripes
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(0, 0, 256, 46);
    ctx.fillRect(0, 210, 256, 46);
    ctx.fillStyle = '#facc15';
    for (let x = 0; x < 256; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 46); ctx.lineTo(x + 16, 110); ctx.lineTo(x + 32, 46); ctx.fill();
    }
  } else {
    // Red / Crimson / Neutral Steel Team: Battle Tiger Stripes
    ctx.fillStyle = '#' + darkCol.getHexString();
    for (let y = 12; y < 256; y += 38) {
      ctx.beginPath();
      ctx.moveTo(0, y); ctx.lineTo(128, y + 14); ctx.lineTo(256, y - 8);
      ctx.lineTo(256, y + 8); ctx.lineTo(128, y + 26); ctx.lineTo(0, y + 14);
      ctx.closePath(); ctx.fill();
    }
  }

  // 3. Riveted Armor Plate Seams & Chipped Steel Edges
  ctx.strokeStyle = 'rgba(10, 12, 16, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.strokeRect(4, 132, 248, 120);
  ctx.beginPath(); ctx.moveTo(128, 4); ctx.lineTo(128, 252); ctx.stroke();

  // Metallic rivets along seams
  ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
  for (let rx = 16; rx < 248; rx += 28) {
    [12, 116, 140, 244].forEach((ry) => {
      ctx.beginPath(); ctx.arc(rx, ry, 2.3, 0, Math.PI * 2); ctx.fill();
    });
  }

  // 4. Gritty Battlefield Weathering, Rust & Mud Splatter
  let s = (hexColor || 1337) & 0xffff;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 180; i++) {
    const gx = rnd() * 256, gy = rnd() * 256, gr = 1.5 + rnd() * 5.5;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(20, 16, 12, 0.24)' : (i % 3 === 1 ? 'rgba(120, 66, 28, 0.22)' : 'rgba(226, 232, 240, 0.14)');
    ctx.fillRect(gx, gy, gr, gr * 0.7);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  _tankHullTexCache[key] = tex;
  return tex;
}

function cloneTreadTexture() {
  const base = getTankTreadTexture();
  const tex = base.clone();
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.5);
  tex.needsUpdate = true;
  return tex;
}

// ---- Distinct 3D Tank Hull & Turret Builders (Zero-Dependency Procedural Meshes) ----
function buildTankChassisMesh(atv, loadout) {
  const cId = loadout.classId;
  const hullTex = getTankHullTexture(atv.hexColor);
  const pMat = new THREE.MeshStandardMaterial({ map: hullTex, color: 0xffffff, roughness: 0.58, metalness: 0.34 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.38 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.40, metalness: 0.78 });
  atv.ownedTextures = atv.ownedTextures || [];
  atv.hullPaintMats = [pMat];
  atv.exhaustTips = [];
  atv.leftTreadTex = cloneTreadTexture();
  atv.rightTreadTex = cloneTreadTexture();
  atv.ownedTextures.push(atv.leftTreadTex, atv.rightTreadTex);
  const leftTreadMat = new THREE.MeshStandardMaterial({ map: atv.leftTreadTex, color: 0xffffff, roughness: 0.92, metalness: 0.18 });
  const rightTreadMat = new THREE.MeshStandardMaterial({ map: atv.rightTreadTex, color: 0xffffff, roughness: 0.92, metalness: 0.18 });
  const engineRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.5 });
  const glowMat = new THREE.MeshBasicMaterial({ color: cId === 'inferno' ? 0xff5500 : (cId === 'hornet' ? 0xf43f5e : 0x38bdf8) });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  atv.brakeLightMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x7f1d1d, emissiveIntensity: 0.6, roughness: 0.3 });

  const root = atv.chassisPivot;
  atv.wheels = [];

  atv.turretPivot = new THREE.Group();
  atv.turretPivot.name = 'TurretPivot';
  root.add(atv.turretPivot);

  const addTreads = (xOff, w, h, len) => {
    [-xOff, xOff].forEach((tx) => {
      const sideSign = tx >= 0 ? 1 : -1; // +X is left, -X is right
      const tread = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), sideSign > 0 ? leftTreadMat : rightTreadMat);
      tread.position.set(tx, h * 0.52, 0);
      tread.castShadow = true;
      root.add(tread);
      // Road wheels along tread side
      for (let wz = -len * 0.36; wz <= len * 0.38; wz += len * 0.24) {
        const p = new THREE.Group();
        p.position.set(tx, h * 0.42, wz);
        const rw = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.38, h * 0.38, w + 0.06, 10), steelMat);
        rw.rotation.z = Math.PI / 2;
        p.add(rw);
        root.add(p);
        atv.wheels.push({ pivot: p, mesh: rw, isFront: false, sideSign, radius: h * 0.38 });
      }
    });
  };

  // Gritty PS2-style rear engine block & twin vertical exhaust stacks (front-and-center in low chase cam!)
  const addRearEngineAndStacks = (zRear, yBase, stackSpread) => {
    const engBlock = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.52), engineRedMat);
    engBlock.position.set(0, yBase, zRear + 0.06);
    root.add(engBlock);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.46), darkMat);
    grille.position.set(0, yBase + 0.24, zRear + 0.08);
    root.add(grille);
    // Triple angled lower exhaust headers
    [-0.22, 0, 0.22].forEach((mx) => {
      const man = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.52, 7), steelMat);
      man.rotation.x = Math.PI * 0.42;
      man.position.set(mx, yBase - 0.14, zRear - 0.18);
      root.add(man);
    });
    // Twin vertical perforated steel exhaust stacks
    [-stackSpread, stackSpread].forEach((sx) => {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 1.15, 8), steelMat);
      stack.position.set(sx, yBase + 0.46, zRear - 0.02);
      stack.rotation.x = -0.14;
      stack.castShadow = true;
      root.add(stack);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.16, 8), darkMat);
      tip.position.set(sx, yBase + 1.04, zRear - 0.10);
      tip.rotation.x = -0.25;
      root.add(tip);
      atv.exhaustTips.push(new THREE.Vector3(sx, yBase + 1.12, zRear - 0.12));
    });
  };

  if (cId === 'goliath') {
    // Massive wide twin-tread Siege Behemoth
    addTreads(1.22, 0.66, 0.78, 3.35);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.72, 3.15), pMat);
    hull.position.set(0, 0.86, 0); hull.castShadow = true; root.add(hull);
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.46, 0.85), darkMat);
    glacis.position.set(0, 0.88, 1.48); glacis.rotation.x = 0.42; root.add(glacis);
    const turret = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.62, 1.75), pMat);
    turret.position.set(0, 1.52, -0.10); turret.castShadow = true; atv.turretPivot.add(turret);
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.24, 10), darkMat);
    cupola.position.set(0.35, 1.92, -0.25); atv.turretPivot.add(cupola);
    addRearEngineAndStacks(-1.55, 0.96, 0.62);
  } else if (cId === 'rhino') {
    // Sloped Fortress Tank-Hunter with Bulldozer Front Ram
    addTreads(1.06, 0.52, 0.68, 3.0);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.74, 2.75), pMat);
    hull.position.set(0, 0.82, -0.05); hull.castShadow = true; root.add(hull);
    // Massive angled bulldozer shield on front
    const wedge = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.92, 0.45), steelMat);
    wedge.position.set(0, 0.76, 1.52); wedge.rotation.x = -0.35; wedge.castShadow = true; root.add(wedge);
    const casemate = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.56, 1.65), pMat);
    casemate.position.set(0, 1.40, 0.15); casemate.castShadow = true; root.add(casemate);
    // Exposed glowing orange rear engine weak-spot + twin stacks!
    const weakSpot = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.45, 0.25), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    weakSpot.position.set(0, 0.85, -1.48); root.add(weakSpot);
    addRearEngineAndStacks(-1.38, 0.88, 0.58);
  } else if (cId === 'hovertank') {
    // Sleek Levitating Anti-Grav Hovertank with Glowing Thrusters
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.44, 2.85), pMat);
    hull.position.set(0, 0.92, 0); hull.castShadow = true; root.add(hull);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.34, 0.95), pMat);
    nose.position.set(0, 0.90, 1.55); nose.rotation.x = 0.22; root.add(nose);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.40, 1.35), darkMat);
    canopy.position.set(0, 1.30, -0.05); root.add(canopy);
    // 4 glowing cyan hover-turbine pods
    [[-1.08, 0.65, 0.95], [1.08, 0.65, 0.95], [-1.12, 0.65, -0.95], [1.12, 0.65, -0.95]].forEach(([px, py, pz]) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.34, 12), steelMat);
      pod.position.set(px, py, pz); root.add(pod);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.12, 12), glowMat);
      ring.position.set(px, py - 0.18, pz); root.add(ring);
    });
    atv.exhaustTips.push(new THREE.Vector3(-0.45, 0.92, -1.52), new THREE.Vector3(0.45, 0.92, -1.52));
  } else if (cId === 'inferno') {
    // Armored Flamethrower Tank with Twin Pressurized Rear Fuel Drums
    addTreads(0.98, 0.46, 0.64, 2.75);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.62, 2.55), pMat);
    hull.position.set(0, 0.78, 0); hull.castShadow = true; root.add(hull);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.48, 10), pMat);
    turret.position.set(0, 1.32, 0.10); turret.castShadow = true; atv.turretPivot.add(turret);
    // Twin pressurized napalm tanks on rear deck
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.3, metalness: 0.45 });
    [-0.45, 0.45].forEach((fx) => {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.05, 10), tankMat);
      drum.rotation.x = Math.PI / 2; drum.position.set(fx, 1.24, -0.92); root.add(drum);
    });
    const pilotLight = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), glowMat);
    pilotLight.position.set(0, 1.22, 2.25); atv.turretPivot.add(pilotLight);
    addRearEngineAndStacks(-1.26, 0.84, 0.56);
  } else if (cId === 'hornet') {
    // Fast Wheeled Missile-Artillery Buggy with Angled 6-Tube Rocket Pod
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.48, 2.60), pMat);
    hull.position.set(0, 0.78, 0); hull.castShadow = true; root.add(hull);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.44, 1.15), darkMat);
    cab.position.set(0, 1.18, 0.32); root.add(cab);
    // Angled missile launcher pod
    const pod = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.52, 0.92), steelMat);
    pod.position.set(0, 1.48, -0.42); pod.rotation.x = -0.18; pod.castShadow = true; atv.turretPivot.add(pod);
    [-0.36, 0, 0.36].forEach((rx) => {
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), glowMat);
      tip.position.set(rx, 1.56, 0.08); atv.turretPivot.add(tip);
    });
    // 4 chunky off-road tires
    const wGeo = new THREE.CylinderGeometry(0.50, 0.50, 0.42, 12); wGeo.rotateZ(Math.PI / 2);
    const wMat = new THREE.MeshStandardMaterial({ map: getTireTexture(), roughness: 0.88 });
    [[-0.96, 0.50, 0.95], [0.96, 0.50, 0.95], [-0.98, 0.50, -0.95], [0.98, 0.50, -0.95]].forEach(([wx, wy, wz]) => {
      const p = new THREE.Group(); p.position.set(wx, wy, wz);
      const m = new THREE.Mesh(wGeo, wMat); m.castShadow = true; p.add(m);
      root.add(p);
      atv.wheels.push({ pivot: p, mesh: m, isFront: wz > 0, sideSign: wx >= 0 ? 1 : -1, radius: 0.50 });
    });
    atv.exhaustTips.push(new THREE.Vector3(-0.42, 0.72, -1.35), new THREE.Vector3(0.42, 0.72, -1.35));
  } else {
    // M1A1 Abrams ("Thunder") — Iconic Modern Main Battle Tank
    addTreads(1.04, 0.50, 0.66, 2.95);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.56, 2.80), pMat);
    hull.position.set(0, 0.78, 0); hull.castShadow = true; root.add(hull);
    const frontSlope = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.36, 0.72), pMat);
    frontSlope.position.set(0, 0.76, 1.48); frontSlope.rotation.x = 0.38; root.add(frontSlope);
    const turret = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.48, 1.68), pMat);
    turret.position.set(0, 1.32, -0.05); turret.castShadow = true; atv.turretPivot.add(turret);
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.16, 10), darkMat);
    hatch.position.set(-0.28, 1.62, -0.18); atv.turretPivot.add(hatch);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.15, 5), steelMat);
    antenna.position.set(-0.52, 2.05, -0.68); atv.turretPivot.add(antenna);
    addRearEngineAndStacks(-1.38, 0.86, 0.52);
  }

  // Headlights & brake lights on all tank hulls
  [-0.58, 0.58].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.08), headMat);
    hl.position.set(lx, 0.96, 1.46); root.add(hl);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.08), atv.brakeLightMat);
    bl.position.set(lx, 0.94, -1.44); root.add(bl);
  });

  // Reactive front armor plate visual if utility mod === 'armor'
  let armorPlate = null;
  if (loadout.mods && loadout.mods.utility === 'armor') {
    armorPlate = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.42, 0.18), steelMat);
    armorPlate.position.set(0, 0.88, 1.62);
    armorPlate.rotation.x = -0.22;
    root.add(armorPlate);
  }

  // Upgrade procedural fallback to our sculpted Blender .glb tank model with live team camo/stripe skins!
  if (typeof tryLoadShowcaseModel === 'function') {
    const procChildren = root.children.slice();
    const glbUrl = `/models/tank-${cId}.glb`;
    const castShadow = (typeof graphicsQuality === 'undefined' || graphicsQuality === 'high');
    tryLoadShowcaseModel(glbUrl, (modelScene) => {
      if (!atv.chassisPivot) return;
      const tankModel = modelScene.clone(true);
      const glbTurretParts = [];
      const glbWheelGroups = {};
      const glbStackTips = [];

      tankModel.traverse((child) => {
        if (!child.isMesh) return;
        child.castShadow = castShadow;
        child.receiveShadow = true;
        if (child.geometry && !child.geometry.boundingBox) child.geometry.computeBoundingBox();
        const bb = child.geometry ? child.geometry.boundingBox : null;
        const cx = bb ? (bb.min.x + bb.max.x) * 0.5 : 0;

        if (child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          const cloned = mats.map((m) => {
            const cm = m.clone();
            if (cm.name === 'Armor_Paint') {
              cm.map = hullTex;
              cm.color.setHex(0xffffff);
              cm.roughness = 0.56;
              cm.metalness = 0.34;
              cm.needsUpdate = true;
              atv.hullPaintMats.push(cm);
            } else if (cm.name === 'Tread_Track') {
              cm.map = (cx >= 0) ? atv.leftTreadTex : atv.rightTreadTex;
              cm.color.setHex(0xffffff);
              cm.roughness = 0.92;
              cm.metalness = 0.18;
              cm.needsUpdate = true;
            } else if (cm.name === 'Brake_Light') {
              atv.brakeLightMat = cm;
            }
            return cm;
          });
          child.material = Array.isArray(child.material) ? cloned : cloned[0];
        }

        if (/^StackTip_/.test(child.name) && bb) {
          const tipPos = new THREE.Vector3();
          bb.getCenter(tipPos);
          glbStackTips.push(tipPos);
        } else if (/^(Turret_Body|Bustle_Rack|Commander_Cupola|Loader_Hatch|Smoke_-1|Smoke_1|Antenna|Turret_Base|Turret_Cap|Mantlet|Cupola|Turret_Oct|Turret_Hatch|Rocket_Pod|Tube_)/.test(child.name)) {
          glbTurretParts.push(child);
        } else if (/^(RoadWheel_|Hub_|Sprocket_|Tire_|Rim_)/.test(child.name) && bb) {
          const c = new THREE.Vector3();
          bb.getCenter(c);
          const key = `${c.x >= 0 ? 'L' : 'R'}_${Math.round(c.y * 25)}_${Math.round(c.z * 25)}`;
          if (!glbWheelGroups[key]) {
            glbWheelGroups[key] = { parts: [], sumX: 0, sumY: 0, sumZ: 0, count: 0, minY: bb.min.y, maxY: bb.max.y, isFront: /^Tire_/.test(child.name) && c.z > 0, sideSign: c.x >= 0 ? 1 : -1 };
          }
          const wg = glbWheelGroups[key];
          wg.parts.push(child);
          wg.sumX += c.x; wg.sumY += c.y; wg.sumZ += c.z; wg.count += 1;
          wg.minY = Math.min(wg.minY, bb.min.y);
          wg.maxY = Math.max(wg.maxY, bb.max.y);
          if (/^Tire_/.test(child.name) && c.z > 0) wg.isFront = true;
        }
      });

      if (glbStackTips.length > 0) atv.exhaustTips = glbStackTips;

      // Clear procedural turret pieces once GLB turret meshes take over, then re-parent GLB turret meshes
      if (glbTurretParts.length > 0 && atv.turretPivot) {
        const keepGun = atv.gunGroup;
        const keepShield = atv.shieldMesh;
        for (let i = atv.turretPivot.children.length - 1; i >= 0; i--) {
          const tc = atv.turretPivot.children[i];
          if (tc !== keepGun && tc !== keepShield) tc.visible = false;
        }
        for (let i = 0; i < glbTurretParts.length; i++) {
          atv.turretPivot.add(glbTurretParts[i]);
        }
      }

      // Wrap co-axial GLB wheel/hub/sprocket/tire/rim parts in centered axle spin pivots
      const wgKeys = Object.keys(glbWheelGroups);
      if (wgKeys.length > 0) {
        const glbWheels = [];
        for (let i = 0; i < wgKeys.length; i++) {
          const wg = glbWheelGroups[wgKeys[i]];
          const cx = wg.sumX / wg.count;
          const cy = wg.sumY / wg.count;
          const cz = wg.sumZ / wg.count;
          const pivot = new THREE.Group();
          pivot.position.set(cx, cy, cz);
          const spin = new THREE.Group();
          pivot.add(spin);
          for (let j = 0; j < wg.parts.length; j++) {
            const part = wg.parts[j];
            part.position.set(-cx, -cy, -cz);
            spin.add(part);
          }
          tankModel.add(pivot);
          glbWheels.push({
            pivot,
            mesh: spin,
            isFront: wg.isFront,
            sideSign: wg.sideSign,
            radius: Math.max(0.22, (wg.maxY - wg.minY) * 0.5)
          });
        }
        atv.wheels = glbWheels;
      }

      // Hide procedural fallback boxes while keeping turretPivot, cannon mount, energy shield, and reactive armor plate
      for (let i = 0; i < procChildren.length; i++) {
        const ch = procChildren[i];
        if (ch !== atv.turretPivot && ch !== atv.gunGroup && ch !== atv.shieldMesh && ch !== armorPlate) {
          ch.visible = false;
        }
      }
      atv.chassisPivot.add(tankModel);
    });
  }
}

// ---- Live 3D Rotating Tank Turntable (WDL "Choose Tank" Showcase) ----
const garageTurntable = {
  renderer: null,
  scene: null,
  camera: null,
  turntable: null,
  modelPivot: null,
  angle: 0.65,
  dragging: false,
  lastX: 0,
  isHover: false,
  lastKey: ''
};

function buildMotoPreviewMesh(root, hexColor) {
  const bMat = new THREE.MeshStandardMaterial({ map: getTankHullTexture(hexColor), color: 0xffffff, roughness: 0.42, metalness: 0.25 });
  const dMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.2 });
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48, metalness: 0.6 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.42, 2.48), bMat); frame.position.set(0, 0.82, 0); root.add(frame);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.32, 0.92), bMat); nose.position.set(0, 0.98, 1.10); nose.rotation.x = 0.26; root.add(nose);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.30, 1.15), dMat); seat.position.set(0, 1.14, -0.28); root.add(seat);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.22, 8), rackMat); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.42, 0.68); root.add(bar);
  const wGeo = new THREE.CylinderGeometry(0.50, 0.50, 0.44, 14); wGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.46, 10); rimGeo.rotateZ(Math.PI / 2);
  const wMat = new THREE.MeshStandardMaterial({ color: 0x141923, roughness: 0.88 });
  [[-0.86, 0.50, 1.02], [0.86, 0.50, 1.02], [-0.88, 0.50, -1.02], [0.88, 0.50, -1.02]].forEach(([wx, wy, wz]) => {
    const m = new THREE.Mesh(wGeo, wMat); m.position.set(wx, wy, wz); root.add(m);
    const rim = new THREE.Mesh(rimGeo, chromeMat); m.add(rim);
  });
}

function initGarageTurntable() {
  const canvas = document.getElementById('garage-3d-canvas');
  if (!canvas || garageTurntable.renderer || typeof THREE === 'undefined') return;
  try {
    const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const s = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(38, 1.6, 0.1, 100);
    cam.position.set(0, 2.85, 6.9);
    cam.lookAt(0, 0.95, 0);

    s.add(new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.85));
    const key = new THREE.DirectionalLight(0xfff7ed, 1.15);
    key.position.set(6, 9, 7);
    s.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rim.position.set(-7, 4, -6);
    s.add(rim);
    const warmRim = new THREE.DirectionalLight(0xf59e0b, 0.55);
    warmRim.position.set(5, 2, -5);
    s.add(warmRim);

    const tt = new THREE.Group();
    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.85, 3.15, 0.24, 32),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.72 })
    );
    baseDisc.position.y = -0.14;
    tt.add(baseDisc);
    const glowRing = new THREE.Mesh(
      new THREE.RingGeometry(2.55, 2.75, 36),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = -0.01;
    tt.add(glowRing);

    const mpiv = new THREE.Group();
    tt.add(mpiv);
    s.add(tt);

    garageTurntable.renderer = r;
    garageTurntable.scene = s;
    garageTurntable.camera = cam;
    garageTurntable.turntable = tt;
    garageTurntable.modelPivot = mpiv;

    canvas.addEventListener('pointerdown', (e) => {
      garageTurntable.dragging = true;
      garageTurntable.lastX = e.clientX;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!garageTurntable.dragging) return;
      const dx = e.clientX - garageTurntable.lastX;
      garageTurntable.lastX = e.clientX;
      garageTurntable.angle += dx * 0.012;
    });
    const endDrag = () => { garageTurntable.dragging = false; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
  } catch (e) {}
}

function updateGarageTurntableModel(loadout) {
  if (!garageTurntable.renderer) initGarageTurntable();
  if (!garageTurntable.modelPivot || !loadout) return;
  const key = `${loadout.classId}|${loadout.mods.gun}|${loadout.mods.engine}|${loadout.mods.utility}`;
  if (garageTurntable.lastKey === key) return;
  garageTurntable.lastKey = key;
  garageTurntable.isHover = !!loadout.hover;

  const mpiv = garageTurntable.modelPivot;
  while (mpiv.children.length > 0) mpiv.remove(mpiv.children[0]);

  const previewColors = {
    abrams: 0x0284c7,
    goliath: 0xb91c1c,
    rhino: 0x475569,
    mototank: 0xeab308,
    hovertank: 0x0891b2,
    inferno: 0xea580c,
    hornet: 0xe11d48
  };
  const hexColor = previewColors[loadout.classId] || 0x0284c7;
  const mockAtv = {
    hexColor,
    loadout,
    chassisPivot: new THREE.Group(),
    group: new THREE.Group(),
    wheels: [],
    hp: loadout.maxHp,
    maxHp: loadout.maxHp
  };

  if (loadout.classId === 'mototank') {
    buildMotoPreviewMesh(mockAtv.chassisPivot, hexColor);
    if (typeof tryLoadShowcaseModel === 'function') {
      const procChildren = mockAtv.chassisPivot.children.slice();
      const col = new THREE.Color(hexColor);
      tryLoadShowcaseModel('/models/raptor-atv.glb', (modelScene) => {
        if (!mockAtv.chassisPivot.parent) return;
        const raptor = modelScene.clone(true);
        raptor.traverse((ch) => {
          if (ch.isMesh && ch.material) {
            const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
            const cmats = mats.map((m) => { const c = m.clone(); if (c.name === 'Paint_Body' && c.color) c.color.copy(col); return c; });
            ch.material = Array.isArray(ch.material) ? cmats : cmats[0];
          }
        });
        procChildren.forEach((ch) => { if (ch !== mockAtv.gunGroup && ch !== mockAtv.shieldMesh) ch.visible = false; });
        mockAtv.chassisPivot.add(raptor);
      });
    }
  } else {
    buildTankChassisMesh(mockAtv, loadout);
  }
  if (typeof attachTankWeaponVisuals === 'function') {
    attachTankWeaponVisuals(mockAtv);
    if (mockAtv.shieldMesh) mockAtv.shieldMesh.visible = false;
  }

  // Relative display scale so Goliath feels huge while staying framed cleanly in the viewport
  const dispScale = 0.84 + ((loadout.scale || 1.25) - 1.0) * 0.44;
  mockAtv.chassisPivot.scale.setScalar(dispScale);
  mpiv.add(mockAtv.chassisPivot);
}

function renderGarageTurntable(dt) {
  const go = document.getElementById('garage-overlay');
  if (!go || go.classList.contains('hidden')) return;
  if (!garageTurntable.renderer) initGarageTurntable();
  const r = garageTurntable.renderer;
  const canvas = document.getElementById('garage-3d-canvas');
  if (!r || !canvas) return;

  const w = Math.max(120, canvas.clientWidth || 320);
  const h = Math.max(120, canvas.clientHeight || 220);
  if (canvas.width !== Math.round(w * Math.min(window.devicePixelRatio || 1, 2)) ||
      canvas.height !== Math.round(h * Math.min(window.devicePixelRatio || 1, 2))) {
    r.setSize(w, h, false);
    garageTurntable.camera.aspect = w / h;
    garageTurntable.camera.updateProjectionMatrix();
  }

  if (!garageTurntable.dragging) {
    garageTurntable.angle += dt * 0.72;
  }
  garageTurntable.turntable.rotation.y = garageTurntable.angle;
  if (garageTurntable.modelPivot) {
    garageTurntable.modelPivot.position.y = garageTurntable.isHover
      ? 0.48 + Math.sin((gfxElapsedTime || 0) * 3.4) * 0.11
      : 0.02;
  }
  r.render(garageTurntable.scene, garageTurntable.camera);
}

