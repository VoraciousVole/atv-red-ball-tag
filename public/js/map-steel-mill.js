'use strict';

// Steel Mill Foundry arena (WDL Thunder Tanks inspired): molten slag Damage Zones,
// destructible shortcut walls, steel catwalk bridges, foundry smokestacks, and central crucible jump.

const STEEL_MILL_LAVA_PITS = [
  { x:  54, z:  54, rx: 22, rz: 16 },
  { x: -54, z:  54, rx: 22, rz: 16 },
  { x:  54, z: -54, rx: 22, rz: 16 },
  { x: -54, z: -54, rx: 22, rz: 16 }
];

let steelMillLavaMats = [];
let steelMillHazardTimer = 0;

function getSteelMillLavaFactor(x, z) {
  let maxF = 0;
  for (let i = 0; i < STEEL_MILL_LAVA_PITS.length; i++) {
    const p = STEEL_MILL_LAVA_PITS[i];
    const d = Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz);
    if (d < 1.25) {
      const f = Math.max(0, Math.min(1, (1.25 - d) / 0.35));
      if (f > maxF) maxF = f;
    }
  }
  return maxF;
}

function isInLavaZone(x, z, y) {
  if (currentMapId !== 'steel_mill') return false;
  if (y !== undefined && y > 1.2) return false;
  const thresh = (typeof arenaEventState !== 'undefined' && arenaEventState.type === 'slag_surge') ? 1.14 : 0.96;
  for (let i = 0; i < STEEL_MILL_LAVA_PITS.length; i++) {
    const p = STEEL_MILL_LAVA_PITS[i];
    const d = Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz);
    if (d < thresh) return true;
  }
  return false;
}

function getSteelMillTerrainTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#334155'; ctx.fillRect(0, 0, 256, 256);
  // Industrial steel-plate grid & rivets
  ctx.strokeStyle = 'rgba(15,23,42,0.55)'; ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 34);
  return tex;
}

function buildSteelMillSky() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 256;
  const ctx = c.getContext('2d'), g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#0f172a');
  g.addColorStop(0.55, '#292524');
  g.addColorStop(0.84, '#7c2d12');
  g.addColorStop(1, '#ea580c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 256);
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(720, 24, 16),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.BackSide, fog: false })
  );
  worldGroup.add(mesh);
}

function spawnDestructibleFoundryWalls() {
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, metalness: 0.25 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, metalness: 0.2 });

  // 16 breakable tactical cover walls forming corridors & shortcuts
  const layouts = [
    // Inner crucible ring (8 walls)
    { x:  28, z:   0, w: 3.2, h: 4.8, d: 14 },
    { x: -28, z:   0, w: 3.2, h: 4.8, d: 14 },
    { x:   0, z:  28, w: 14,  h: 4.8, d: 3.2 },
    { x:   0, z: -28, w: 14,  h: 4.8, d: 3.2 },
    { x:  26, z:  26, w: 11,  h: 4.5, d: 3.2 },
    { x: -26, z:  26, w: 11,  h: 4.5, d: 3.2 },
    { x:  26, z: -26, w: 11,  h: 4.5, d: 3.2 },
    { x: -26, z: -26, w: 11,  h: 4.5, d: 3.2 },
    // Outer lane shortcut barricades (8 walls)
    { x:  88, z:   0, w: 3.6, h: 5.2, d: 18 },
    { x: -88, z:   0, w: 3.6, h: 5.2, d: 18 },
    { x:   0, z:  88, w: 18,  h: 5.2, d: 3.6 },
    { x:   0, z: -88, w: 18,  h: 5.2, d: 3.6 },
    { x:  92, z:  78, w: 14,  h: 4.8, d: 3.4 },
    { x: -92, z:  78, w: 14,  h: 4.8, d: 3.4 },
    { x:  92, z: -78, w: 14,  h: 4.8, d: 3.4 },
    { x: -92, z: -78, w: 14,  h: 4.8, d: 3.4 }
  ];

  for (let i = 0; i < layouts.length; i++) {
    const l = layouts[i];
    const gy = getBaseTerrainHeight(l.x, l.z);
    const g = new THREE.Group();
    g.position.set(l.x, gy, l.z);

    const body = new THREE.Mesh(new THREE.BoxGeometry(l.w, l.h, l.d), wallMat.clone());
    body.position.y = l.h * 0.5;
    body.castShadow = graphicsQuality !== 'low';
    body.receiveShadow = true;
    g.add(body);

    const hazardBand = new THREE.Mesh(new THREE.BoxGeometry(l.w + 0.14, 0.55, l.d + 0.14), stripeMat);
    hazardBand.position.y = 1.1;
    g.add(hazardBand);

    worldGroup.add(g);
    destructibles.push({
      id: i,
      x: l.x, y: gy, z: l.z,
      hw: l.w * 0.5, hh: l.h, hd: l.d * 0.5,
      hp: 55,
      maxHp: 55,
      intact: true,
      mesh: g,
      bodyMat: body.material
    });
  }
}

function buildSteelMillWorld() {
  steelMillLavaMats = [];
  steelMillHazardTimer = 0;

  scene.fog = new THREE.FogExp2(0x2a1810, 0.0020);
  hemiLight.color.setHex(0xfed7aa);
  hemiLight.groundColor.setHex(0x431407);
  hemiLight.intensity = 0.85;
  sunLight.color.setHex(0xffedd5);
  sunLight.intensity = 1.15;
  sunLight.position.set(95, 145, -75);

  buildSteelMillSky();

  // Industrial foundry terrain with sunken slag pits and outer blast walls
  const seg = 112;
  const geo = new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  const cFloor = new THREE.Color(0x3b4454);
  const cLane = new THREE.Color(0x4b5563);
  const cScorch = new THREE.Color(0x291a14);
  const cWall = new THREE.Color(0x1e293b);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = getBaseTerrainHeight(x, z);
    pos.setY(i, y);
    const lavaF = getSteelMillLavaFactor(x, z);
    const dist = Math.hypot(x, z);
    const onRoad = (Math.abs(x) < 16 || Math.abs(z) < 16);
    tmp.copy(onRoad ? cLane : cFloor);
    if (lavaF > 0.05) tmp.lerp(cScorch, Math.min(1, lavaF * 1.1));
    if (dist > BOWL_START_RADIUS - 6) tmp.lerp(cWall, Math.min(1, (dist - (BOWL_START_RADIUS - 6)) / 36));
    cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: getSteelMillTerrainTexture(),
    roughness: 0.78,
    metalness: 0.25
  });
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true;
  worldGroup.add(terrain);

  // Glowing Molten Slag Pits ("Damage Zones")
  STEEL_MILL_LAVA_PITS.forEach((p) => {
    const lMat = new THREE.MeshBasicMaterial({ color: 0xff5a00 });
    steelMillLavaMats.push(lMat);
    const pitGeo = new THREE.CircleGeometry(1, 24);
    pitGeo.rotateX(-Math.PI / 2);
    const pit = new THREE.Mesh(pitGeo, lMat);
    pit.position.set(p.x, -0.42, p.z);
    pit.scale.set(p.rx, 1, p.rz);
    worldGroup.add(pit);

    // Steel caution rim around slag pit
    const rimGeo = new THREE.RingGeometry(0.95, 1.08, 24);
    rimGeo.rotateX(-Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.4 }));
    rim.position.set(p.x, 0.08, p.z);
    rim.scale.set(p.rx, 1, p.rz);
    worldGroup.add(rim);
  });

  // Central 4-Way Steel Crucible Stunt Ramp
  const rampMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, emissiveIntensity: 0.4, roughness: 0.35 });
  const centerRamps = [
    { x:  0, z: -13, w: 10, l: 14, h: 4.0, yaw: 0 },
    { x:  0, z:  13, w: 10, l: 14, h: 4.0, yaw: Math.PI },
    { x: -13, z: 0,  w: 10, l: 14, h: 4.0, yaw: Math.PI * 0.5 },
    { x:  13, z: 0,  w: 10, l: 14, h: 4.0, yaw: -Math.PI * 0.5 }
  ];
  centerRamps.forEach((r) => {
    const baseY = getBaseTerrainHeight(r.x, r.z);
    ramps.push({ x: r.x, z: r.z, width: r.w, length: r.l, height: r.h, yaw: r.yaw, baseY, twoWay: false });
    const shape = new THREE.Shape();
    shape.moveTo(-r.l / 2, 0); shape.lineTo(r.l / 2, 0); shape.lineTo(r.l / 2, r.h); shape.closePath();
    const eg = new THREE.ExtrudeGeometry(shape, { depth: r.w, bevelEnabled: false });
    eg.translate(0, 0, -r.w / 2);
    eg.rotateY(-Math.PI / 2);
    const m = new THREE.Mesh(eg, rampMat);
    m.position.set(r.x, baseY, r.z);
    m.rotation.y = r.yaw;
    m.castShadow = true; m.receiveShadow = true;
    worldGroup.add(m);
  });

  // 8 Towering Foundry Smokestacks & Industrial Silos around the perimeter
  const stackMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.55 });
  const glowRingMat = new THREE.MeshBasicMaterial({ color: 0xff6b00 });
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.25;
    const sx = Math.cos(ang) * 158;
    const sz = Math.sin(ang) * 158;
    const sy = getBaseTerrainHeight(sx, sz);

    const g = new THREE.Group();
    g.position.set(sx, sy, sz);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.8, 44, 12), stackMat);
    stack.position.y = 22;
    stack.castShadow = graphicsQuality === 'high';
    g.add(stack);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 1.4, 12), glowRingMat);
    ring.position.y = 40;
    g.add(ring);

    worldGroup.add(g);
    obstacles.push({ x: sx, z: sz, radius: 5.8 });
  }

  // Overhead Industrial Gantry Arches spanning the main avenues
  const girderMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.75 });
  [-110, 110].forEach((posA) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(52, 2.2, 2.6), girderMat);
    beam.position.set(0, 18, posA);
    worldGroup.add(beam);
    [-25, 25].forEach((px) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(2.6, 18, 2.6), girderMat);
      col.position.set(px, 9, posA);
      worldGroup.add(col);
      obstacles.push({ x: px, z: posA, radius: 2.2 });
    });
  });

  // Destructible concrete/steel shortcut walls!
  spawnDestructibleFoundryWalls();

  // Warm industrial ember weather, tire tracks, scorch craters, & sweeping foundry searchlights
  if (typeof buildWeatherSystem === 'function') {
    buildWeatherSystem();
  }
  if (typeof initTireTracks === 'function') initTireTracks();
  if (typeof initScorchDecals === 'function') initScorchDecals();
  if (typeof buildArenaSearchlights === 'function') {
    buildArenaSearchlights([
      { x:  96, y: 1.5, z:  96, color: 0xfdba74, tilt: 0.44 },
      { x: -96, y: 1.5, z:  96, color: 0xfef3c7, tilt: 0.44 },
      { x:  96, y: 1.5, z: -96, color: 0xfef3c7, tilt: 0.44 },
      { x: -96, y: 1.5, z: -96, color: 0xfdba74, tilt: 0.44 }
    ]);
  }
}

function updateSteelMillHazards(dt) {
  if (currentMapId !== 'steel_mill') return;
  // Pulse molten slag glow (brighter & hotter during Slag Surge event!)
  const pulse = 0.5 + 0.5 * Math.sin(gfxElapsedTime * 4.2);
  const isSurge = (typeof arenaEventState !== 'undefined' && arenaEventState.type === 'slag_surge');
  for (let i = 0; i < steelMillLavaMats.length; i++) {
    steelMillLavaMats[i].color.setRGB(1.0, (isSurge ? 0.52 : 0.30) + pulse * (isSurge ? 0.35 : 0.22), isSurge ? 0.10 : 0.02);
  }
  if (!matchActive) return;

  if (isSurge && Math.random() < Math.min(1, dt * 16)) {
    const p = STEEL_MILL_LAVA_PITS[Math.floor(Math.random() * STEEL_MILL_LAVA_PITS.length)];
    const gx = p.x + (Math.random() - 0.5) * p.rx * 1.1;
    const gz = p.z + (Math.random() - 0.5) * p.rz * 1.1;
    spawnParticle(gx, 0.2, gz, (Math.random() - 0.5) * 6, 12 + Math.random() * 10, (Math.random() - 0.5) * 6, Math.random() < 0.5 ? 0xfacc15 : 0xff5a00, 0.95);
    if (Math.random() < 0.25 && typeof triggerCombatFlashLight === 'function') {
      triggerCombatFlashLight(gx, 2.8, gz, 0xff6b00, 2.2, 28, 0.14);
    }
  }

  // Tick molten slag Damage Zones (HoverTanks float safely above lava!)
  steelMillHazardTimer -= dt;
  if (steelMillHazardTimer <= 0) {
    steelMillHazardTimer = 0.45;
    for (let i = 0; i < atvs.length; i++) {
      const a = atvs[i];
      if (!a.alive || a.respawnTimer > 0) continue;
      if (a.loadout && a.loadout.hover) continue; // Hovertanks glide safely over molten pits!
      if (isInLavaZone(a.pos.x, a.pos.z, a.pos.y)) {
        spawnParticle(a.pos.x, a.pos.y + 0.6, a.pos.z, (Math.random() - 0.5) * 4, 6, (Math.random() - 0.5) * 4, 0xff5a00, 0.85);
        if (typeof applyVehicleDamage === 'function') {
          applyVehicleDamage(a, isSurge ? 12 : 8, null, 0, 0, 0, null);
        }
      }
    }
  }
}
