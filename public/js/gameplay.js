'use strict';

// World loader, red ball, particle pool, ATV physics/AI, ball tag collisions, minimap, and HUD

function buildWorld() {
  const segs = currentMapId === 'desert_dunes' ? 168 : 130;
  const geo = new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE, segs, segs); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3), col = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = getBaseTerrainHeight(x, z);
    pos.setY(i, y);
    const dist = Math.hypot(x, z), trail = getTrailFactor(x, z);
    if (currentMapId === 'iron_rail') {
      const railD = Math.abs(dist - IRON_RAIL_RADIUS);
      if (dist > BOWL_START_RADIUS + 8) { const t = Math.min(1, (dist - BOWL_START_RADIUS) / 50); col.setRGB(0.58 - t * 0.14, 0.25 - t * 0.06, 0.15 - t * 0.03); }
      else if (railD < 6.5) col.setRGB(0.36, 0.34, 0.32);
      else if (trail > 0.25) col.setRGB(0.56, 0.34, 0.20).lerp(new THREE.Color(0.72, 0.44, 0.24), 1 - trail * 0.7);
      else { const s = Math.max(-0.07, Math.min(0.09, y * 0.008)); col.setRGB(0.72 + s * 0.6, 0.41 + s * 0.45, 0.24 + s * 0.3); }
    } else if (currentMapId === 'desert_dunes') {
      const duneBoost = getDesertDuneBoost(x, z);
      const od = Math.hypot((x - DESERT_OASIS.x) / DESERT_OASIS.rx, (z - DESERT_OASIS.z) / DESERT_OASIS.rz);
      if (od < 1.38) {
        if (od < 0.96) col.setRGB(0.55, 0.58, 0.44);
        else if (od < 1.24) {
          const gMix = 1 - Math.abs(od - 1.10) / 0.14;
          col.setRGB(0.84, 0.64, 0.36).lerp(new THREE.Color(0.32, 0.54, 0.24), Math.max(0, gMix) * 0.85);
        } else {
          const fMix = (1.38 - od) / 0.14;
          col.setRGB(0.86, 0.64, 0.35).lerp(new THREE.Color(0.52, 0.56, 0.30), fMix * 0.45);
        }
      }
      else if (dist > BOWL_START_RADIUS + 10) { const t = Math.min(1, (dist - BOWL_START_RADIUS) / 60); col.setRGB(0.68 - t * 0.12, 0.34 - t * 0.08, 0.18 - t * 0.04); }
      else if (duneBoost > 2.2) { const t = Math.min(1, duneBoost / 10.5); col.setRGB(0.90 + t * 0.08, 0.70 + t * 0.10, 0.38 + t * 0.08); }
      else if (trail > 0.25) col.setRGB(0.75, 0.47, 0.25).lerp(new THREE.Color(0.86, 0.65, 0.36), 1 - trail * 0.75);
      else { const s = Math.max(-0.08, Math.min(0.10, y * 0.008)); col.setRGB(0.86 + s * 0.5, 0.64 + s * 0.5, 0.35 + s * 0.4); }
    } else if (currentMapId === 'frozen_basin') {
      if (dist > BOWL_START_RADIUS + 8) { const t = Math.min(1, (dist - BOWL_START_RADIUS) / 50); col.setRGB(0.55 + t * 0.15, 0.66 + t * 0.14, 0.78 + t * 0.12); }
      else if (y <= ICE_LEVEL_Y + 0.18 && getIceLakeFactor(x, z) > 0.65) col.setRGB(0.62, 0.85, 0.96);
      else if (trail > 0.25) col.setRGB(0.74, 0.82, 0.90).lerp(new THREE.Color(0.90, 0.94, 0.98), 1 - trail * 0.75);
      else { const s = Math.max(-0.06, Math.min(0.06, y * 0.005)); col.setRGB(0.88 + s, 0.92 + s, 0.97 + s * 0.5); }
    } else if (currentMapId === 'timber_creek') {
      if (dist > BOWL_START_RADIUS + 8) { const t = Math.min(1, (dist - BOWL_START_RADIUS) / 50); col.setRGB(0.32 + t * 0.14, 0.38 + t * 0.1, 0.30 + t * 0.12); }
      else if (y < CREEK_WATER_Y + 0.45) col.setRGB(0.45, 0.40, 0.30);
      else if (trail > 0.25) col.setRGB(0.42, 0.34, 0.22).lerp(new THREE.Color(0.18, 0.40, 0.17), 1 - trail * 0.8);
      else { const s = Math.max(-0.07, Math.min(0.11, y * 0.009)); col.setRGB(0.16 + s * 0.4, 0.41 + s, 0.16 + s * 0.4); }
    } else {
      if (dist > BOWL_START_RADIUS + 8) { const t = Math.min(1, (dist - BOWL_START_RADIUS) / 50); col.setRGB(0.36 + t * 0.16, 0.42 + t * 0.1, 0.31 + t * 0.14); }
      else if (trail > 0.25) col.setRGB(0.48, 0.38, 0.25).lerp(new THREE.Color(0.24, 0.46, 0.20), 1 - trail * 0.85);
      else { const s = Math.max(-0.07, Math.min(0.12, y * 0.012)); col.setRGB(0.20 + s * 0.5, 0.47 + s, 0.18 + s * 0.4); }
    }
    colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const tMatOpts = { vertexColors: true };
  if (currentMapId === 'pine_valley' || currentMapId === 'timber_creek') tMatOpts.map = getPineValleyGroundTexture();
  else if (currentMapId === 'iron_rail' && typeof getIronRailGrittyDirtTexture === 'function') tMatOpts.map = getIronRailGrittyDirtTexture();
  else if (currentMapId === 'desert_dunes' || currentMapId === 'iron_rail') tMatOpts.map = getDesertSandTexture();
  else if (currentMapId === 'frozen_basin') tMatOpts.map = getSnowGroundTexture();
  let tMat;
  if (getGfx().pbrTerrain) {
    tMatOpts.bumpMap = getTerrainBumpTexture();
    tMatOpts.bumpScale = currentMapId === 'iron_rail' ? 0.36 : (currentMapId === 'desert_dunes' ? 0.16 : (currentMapId === 'frozen_basin' ? 0.14 : 0.22));
    tMatOpts.roughness = currentMapId === 'frozen_basin' ? 0.64 : (currentMapId === 'iron_rail' ? 0.96 : (currentMapId === 'desert_dunes' ? 0.88 : 0.92));
    tMatOpts.metalness = currentMapId === 'frozen_basin' ? 0.06 : 0.02;
    tMat = new THREE.MeshStandardMaterial(tMatOpts);
  } else {
    tMat = new THREE.MeshLambertMaterial(tMatOpts);
  }
  const tMesh = new THREE.Mesh(geo, tMat); tMesh.receiveShadow = true; worldGroup.add(tMesh);

  if (currentMapId === 'timber_creek') { buildPineValleySky(); buildTimberCreekFeatures(); }
  else if (currentMapId === 'desert_dunes') { buildDesertDunesSky(); buildDesertDunesFeatures(); }
  else if (currentMapId === 'frozen_basin') { buildFrozenBasinSky(); buildFrozenBasinFeatures(); }
  else if (currentMapId === 'iron_rail') { buildIronRailSky(); buildIronRailFeatures(); }
  else { buildPineValleySky(); buildPineValleyRamps(); }

  let seed = currentMapId === 'timber_creek' ? 8831 : currentMapId === 'desert_dunes' ? 5517 : currentMapId === 'frozen_basin' ? 9923 : currentMapId === 'iron_rail' ? 7741 : 4219;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  if (currentMapId === 'pine_valley') {
    buildPineValleyDetails(rand);
    buildGraphicsLabDetails(rand);
    return;
  }
  if (currentMapId === 'timber_creek') {
    buildTimberCreekDetails(rand);
    buildGraphicsLabDetails(rand);
    return;
  }
  if (currentMapId === 'desert_dunes') {
    buildDesertDunesDetails(rand);
    buildGraphicsLabDetails(rand);
    return;
  }
  if (currentMapId === 'frozen_basin') {
    buildFrozenBasinDetails(rand);
    buildGraphicsLabDetails(rand);
    return;
  }
  if (currentMapId === 'iron_rail') {
    buildIronRailDetails(rand);
    buildGraphicsLabDetails(rand);
    return;
  }

  if (currentMapId === 'desert_dunes') {
    const cMat = new THREE.MeshLambertMaterial({ color: 0x2f7d44, flatShading: true });
    const sGeo = new THREE.CylinderGeometry(0.45, 0.55, 5.2, 7), aGeo = new THREE.CylinderGeometry(0.32, 0.36, 2.2, 6);
    let n = 0, att = 0;
    while (n < 125 && att < 1100) {
      att++;
      const a = rand() * Math.PI * 2, r = 28 + rand() * (BOWL_START_RADIUS - 16), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x, z) < 24 || Math.abs(Math.hypot(x, z) - 72) < 12 || getTrailFactor(x, z) > 0.35) continue;
      if (getDesertDuneBoost(x, z) > 0.5) continue;
      if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 10)) continue;
      const y = getBaseTerrainHeight(x, z), sc = 0.75 + rand() * 0.6, g = new THREE.Group();
      const st = new THREE.Mesh(sGeo, cMat); st.position.y = 2.6; st.castShadow = true; g.add(st);
      const al = new THREE.Mesh(aGeo, cMat); al.position.set(-0.9, 3.0, 0); al.rotation.z = 0.45; g.add(al);
      const ar = new THREE.Mesh(aGeo, cMat); ar.position.set(0.9, 2.4, 0); ar.rotation.z = -0.45; g.add(ar);
      g.position.set(x, y - 0.2, z); g.rotation.y = rand() * Math.PI * 2; g.scale.setScalar(sc);
      worldGroup.add(g); obstacles.push({ x, z, radius: 1.15 * sc }); n++;
    }
  } else {
    const tGeo = new THREE.CylinderGeometry(0.45, 0.65, 3.2, 7), tMat = new THREE.MeshLambertMaterial({ color: 0x5c3a21 });
    const m1 = new THREE.MeshLambertMaterial({ color: currentMapId === 'frozen_basin' ? 0x1e4d3b : (currentMapId === 'timber_creek' ? 0x143d1c : 0x1b4d24), flatShading: true });
    const m2 = new THREE.MeshLambertMaterial({ color: currentMapId === 'frozen_basin' ? 0xe2effa : (currentMapId === 'timber_creek' ? 0x1c5226 : 0x23632e), flatShading: true });
    const g1 = new THREE.ConeGeometry(3.2, 5.2, 7), g2 = new THREE.ConeGeometry(2.5, 4.5, 7), g3 = new THREE.ConeGeometry(1.7, 3.6, 7);
    const target = currentMapId === 'timber_creek' ? 135 : (currentMapId === 'frozen_basin' ? 105 : 120);
    let n = 0, att = 0;
    while (n < target && att < 950) {
      att++;
      const a = rand() * Math.PI * 2, r = 26 + rand() * (BOWL_START_RADIUS - 14), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x, z) < 22 || Math.abs(Math.hypot(x, z) - 72) < 12 || getTrailFactor(x, z) > 0.35) continue;
      if (ramps.some((rp) => Math.hypot(x - rp.x, z - rp.z) < 16)) continue;
      if (boxObstacles.some((b) => Math.hypot(x - b.x, z - b.z) < 18)) continue;
      if (bridges.some((b) => Math.hypot(x - b.x, z - b.z) < 34)) continue;
      if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < 9)) continue;
      const y = getBaseTerrainHeight(x, z);
      if (currentMapId === 'timber_creek' && y < CREEK_WATER_Y + 0.9) continue;
      if (currentMapId === 'frozen_basin' && getIceLakeFactor(x, z) > 0.2) continue;
      const sc = 0.85 + rand() * 0.55, tr = new THREE.Group();
      const tk = new THREE.Mesh(tGeo, tMat); tk.position.y = 1.6; tk.castShadow = true; tr.add(tk);
      const c1 = new THREE.Mesh(g1, m1); c1.position.y = 4.4; c1.castShadow = true; tr.add(c1);
      const c2 = new THREE.Mesh(g2, m2); c2.position.y = 6.8; c2.castShadow = true; tr.add(c2);
      const c3 = new THREE.Mesh(g3, currentMapId === 'frozen_basin' ? m2 : m1); c3.position.y = 8.9; tr.add(c3);
      tr.position.set(x, y - 0.2, z); tr.scale.setScalar(sc); worldGroup.add(tr);
      obstacles.push({ x, z, radius: 1.35 * sc }); n++;
    }
  }

  const rGeo = new THREE.DodecahedronGeometry(1.7, 0);
  const rMat = new THREE.MeshLambertMaterial({ color: currentMapId === 'desert_dunes' ? 0xb4532a : (currentMapId === 'frozen_basin' ? 0x94a3b8 : 0x717982), flatShading: true });
  let rk = 0, ra = 0;
  const rockTarget = currentMapId === 'desert_dunes' ? 68 : 45;
  while (rk < rockTarget && ra < 650) {
    ra++;
    const a = rand() * Math.PI * 2, r = 28 + rand() * (BOWL_START_RADIUS - 16), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(Math.hypot(x, z) - 72) < 12 || getTrailFactor(x, z) > 0.35) continue;
    if (currentMapId === 'desert_dunes' && getDesertDuneBoost(x, z) > 0.5) continue;
    if (ramps.some((rp) => Math.hypot(x - rp.x, z - rp.z) < 15) || boxObstacles.some((b) => Math.hypot(x - b.x, z - b.z) < 16) || bridges.some((b) => Math.hypot(x - b.x, z - b.z) < 32)) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 7)) continue;
    if (currentMapId === 'frozen_basin' && getIceLakeFactor(x, z) > 0.25) continue;
    const y = getBaseTerrainHeight(x, z), sc = 0.8 + rand() * 0.95;
    const rock = new THREE.Mesh(rGeo, rMat);
    rock.position.set(x, y + 0.55 * sc, z); rock.rotation.set(rand() * 3, rand() * 3, rand() * 3); rock.scale.set(sc * 1.25, sc * 0.8, sc);
    rock.castShadow = true; rock.receiveShadow = true; worldGroup.add(rock);
    obstacles.push({ x, z, radius: 1.65 * sc }); rk++;
  }
}

function loadMap(mapId) {
  const valid = ['pine_valley', 'timber_creek', 'desert_dunes', 'frozen_basin', 'iron_rail', 'steel_mill', 'metro_city'];
  currentMapId = valid.includes(mapId) ? mapId : 'steel_mill';
  config.map = currentMapId;
  destructibles.length = 0;
  if (currentMapId === 'desert_dunes') {
    ARENA_SIZE = 760; ARENA_HALF = 380; BOWL_START_RADIUS = 310; BOWL_EDGE_RADIUS = 374;
  } else {
    ARENA_SIZE = 500; ARENA_HALF = 250; BOWL_START_RADIUS = 195; BOWL_EDGE_RADIUS = 246;
  }
  const rl = document.getElementById('radar-size-label');
  if (rl) rl.textContent = `${ARENA_SIZE}m Radar`;
  clearWorldGroup();
  if (currentMapId === 'steel_mill') {
    scene.background = new THREE.Color(0x1e1410);
    if (typeof buildSteelMillWorld === 'function') buildSteelMillWorld();
    bakeMinimapTerrain();
    return;
  }
  if (currentMapId === 'metro_city') {
    scene.background = new THREE.Color(0x141b2d);
    if (typeof buildMetroCityWorld === 'function') buildMetroCityWorld();
    bakeMinimapTerrain();
    return;
  }
  if (currentMapId === 'timber_creek') {
    scene.background = new THREE.Color(0x69a9d6); scene.fog = new THREE.FogExp2(0x88bdd9, 0.00185);
    if (hemiLight) { hemiLight.color.setHex(0xdbeafe); hemiLight.groundColor.setHex(0x2f4f20); hemiLight.intensity = 0.75; }
    if (sunLight) { sunLight.color.setHex(0xfff7ed); sunLight.intensity = 1.05; sunLight.position.set(110, 160, 85); }
  } else if (currentMapId === 'desert_dunes') {
    scene.background = new THREE.Color(0xf0b878); scene.fog = new THREE.FogExp2(0xeab882, 0.00135);
    if (hemiLight) { hemiLight.color.setHex(0xffedd5); hemiLight.groundColor.setHex(0x7c4a1e); hemiLight.intensity = 0.82; }
    if (sunLight) { sunLight.color.setHex(0xffe4b5); sunLight.intensity = 1.2; sunLight.position.set(145, 130, 75); }
  } else if (currentMapId === 'frozen_basin') {
    scene.background = new THREE.Color(0xb7daf5); scene.fog = new THREE.FogExp2(0xd6ebfa, 0.00175);
    if (hemiLight) { hemiLight.color.setHex(0xe0f2fe); hemiLight.groundColor.setHex(0x64748b); hemiLight.intensity = 0.85; }
    if (sunLight) { sunLight.color.setHex(0xf0f9ff); sunLight.intensity = 1.0; sunLight.position.set(95, 150, 105); }
  } else if (currentMapId === 'iron_rail') {
    scene.background = new THREE.Color(0x9e7248); scene.fog = new THREE.FogExp2(0x9e7248, 0.0032);
    if (hemiLight) { hemiLight.color.setHex(0xfde68a); hemiLight.groundColor.setHex(0x3a2414); hemiLight.intensity = 0.68; }
    if (sunLight) { sunLight.color.setHex(0xffe0a8); sunLight.intensity = 1.48; sunLight.position.set(165, 86, 68); }
  } else {
    scene.background = new THREE.Color(0x7cc4f8); scene.fog = new THREE.FogExp2(0x9fd3f6, 0.00175);
    if (hemiLight) { hemiLight.color.setHex(0xdbeafe); hemiLight.groundColor.setHex(0x3f6212); hemiLight.intensity = 0.78; }
    if (sunLight) { sunLight.color.setHex(0xfffbeb); sunLight.intensity = 1.05; sunLight.position.set(110, 165, 85); }
  }
  buildWorld();
  bakeMinimapTerrain();
  if (redBall && !matchActive) { redBall.pos.set(0, getTerrainHeight(0, 0) + 12, 0); redBall.vel.set(0, 0, 0); redBall.group.position.copy(redBall.pos); }
}

function createRedBall() {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 26, 26), new THREE.MeshStandardMaterial({ color: 0xef233c, emissive: 0x550008, roughness: 0.2, metalness: 0.14, transparent: true, opacity: 1.0 }));
  mesh.castShadow = true; group.add(mesh);
  mesh.add(new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS * 1.005, 0.14, 10, 30), new THREE.MeshBasicMaterial({ color: 0xffffff })));
  ballLight = new THREE.PointLight(0xff2a3c, getGfx().ballLight ? 1.85 : 0, 26, 1.8);
  group.add(ballLight);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 2.5, 110, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3344, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false }));
  beacon.position.y = 55; group.add(beacon);
  const sGeo = new THREE.CircleGeometry(BALL_RADIUS * 1.15, 18); sGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
  scene.add(shadow); scene.add(group);
  return { group, mesh, beacon, shadow, pos: new THREE.Vector3(0, 20, 0), vel: new THREE.Vector3(), pickupCooldown: 0 };
}

function createNameSprite(text, accent) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(10,16,28,0.8)'; ctx.beginPath(); ctx.roundRect(16, 10, 224, 44, 22); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 24px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 128, 33);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
  sp.scale.set(2.7, 0.675, 1); return sp;
}

let cachedTireTexture = null;
function getTireTexture() {
  if (cachedTireTexture) return cachedTireTexture;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141923'; ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = '#27303f';
    ctx.fillRect(6, y + 2, 50, 9);
    ctx.fillRect(72, y + 8, 50, 9);
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, y, 128, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  cachedTireTexture = tex;
  return tex;
}

const PARTICLE_POOL_SIZE = 120;
const tireParticles = [];
let particleCursor = 0;
let particleGeo = null;

function initParticlePool() {
  if (tireParticles.length > 0) return;
  particleGeo = new THREE.DodecahedronGeometry(0.32, 0);
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x8c6d4f, transparent: true, opacity: 0.55, depthWrite: false });
    const mesh = new THREE.Mesh(particleGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    tireParticles.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.55, scale: 1 });
  }
}

function spawnTireParticle(x, y, z, vx, vy, vz, colorHex, scale) {
  if (!tireParticles.length) return;
  const p = tireParticles[particleCursor];
  particleCursor = (particleCursor + 1) % PARTICLE_POOL_SIZE;
  p.mesh.position.set(x, y, z);
  p.vx = vx; p.vy = vy; p.vz = vz;
  p.life = 0.42 + Math.random() * 0.25;
  p.maxLife = p.life;
  p.scale = scale || (0.7 + Math.random() * 0.6);
  p.mat.color.setHex(colorHex);
  p.mat.opacity = 0.58;
  p.mesh.scale.setScalar(p.scale);
  p.mesh.visible = true;
}

function spawnParticle(x, y, z, vx, vy, vz, colorHex, scale) {
  spawnTireParticle(x, y, z, vx, vy, vz, colorHex, scale);
}

function updateParticles(dt) {
  for (let i = 0; i < tireParticles.length; i++) {
    const p = tireParticles[i];
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.mesh.visible = false;
      continue;
    }
    p.vy -= 5.5 * dt;
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    const ratio = p.life / p.maxLife;
    p.mat.opacity = ratio * 0.55;
    const sc = p.scale * (1.7 - ratio * 0.7);
    p.mesh.scale.setScalar(sc);
  }
}

const _atvNorm = new THREE.Vector3();
const _atvRv = new THREE.Vector3();
const _atvFv = new THREE.Vector3();
const _atvTmpPos = new THREE.Vector3();

class ATV {
  constructor({ id, name, color, hexColor, isPlayer, isRemote, startX, startZ, tankClass, mods, team }) {
    this.id = id; this.name = name; this.color = color; this.hexColor = hexColor;
    this.isPlayer = !!isPlayer; this.isRemote = !!isRemote;
    this.team = team || '';
    this.modeScore = 0;
    this.tankClass = tankClass || 'abrams';
    this.mods = Object.assign({ gun: 'stock', engine: 'stock', utility: 'none' }, mods || {});
    this.loadout = (typeof resolveTankLoadout === 'function')
      ? resolveTankLoadout(this.tankClass, this.mods)
      : { classId: 'abrams', className: 'M1A1 THUNDER', maxHp: MAX_HP, armor: { front: 0.78, side: 1.0, rear: 1.32 }, scale: 1.38, hitRadius: 3.1, maxSpeed: 28, accel: 22, turnRate: 1.95, mass: 1.55, tipResist: 2.4, camBack: 11.4, camHeight: 4.7, enginePitch: 0.72, canDrift: false, hover: false, canStrafe: false, ramBonus: 1.0, utilityType: 'none', weapon: WEAPON_DEFS.standard, mods: this.mods };
    const startY = getTerrainHeight(startX, startZ) + (this.loadout.hover ? 0.85 : 0);
    this.pos = new THREE.Vector3(startX, startY, startZ);
    this.vel = new THREE.Vector3(); this.heading = Math.atan2(-startX, -startZ);
    this.speed = 0; this.steerAngle = 0; this.strafeInput = 0; this.grounded = true; this.prevSlopeRate = 0; this.holdTime = 0;
    this.stabilityRisk = 0; this.tipped = false; this.tipTimer = 0; this.tipSide = 1;
    this.visualRoll = 0; this.visualPitch = 0; this.suspensionBounce = 0; this.suspensionVel = 0;
    this.riderLean = 0; this.riderPitch = 0; this.braking = false; this.lastSpeed = 0; this.particleTimer = 0;
    this.bounceHistory = []; this.stuckTimer = 0; this.lastAnchorPos = new THREE.Vector3(startX, 0, startZ);
    this.aiTimer = 0; this.aiJitter = 0;
    this.netTarget = null; this.netLastTs = 0;
    // Thunder Tanks combat & utility state
    this.maxHp = this.loadout.maxHp;
    this.hp = this.maxHp;
    this.armor = this.loadout.armor;
    this.lives = config.lives || 3;
    this.kills = 0;
    this.deaths = 0;
    this.alive = true;
    this.respawnTimer = 0;
    this.spawnShieldTimer = SPAWN_SHIELD_DURATION;
    this.shieldBoostTimer = 0;
    this.fireCooldown = 0.4;
    this.weaponType = 'standard';
    this.weaponAmmo = 0;
    this.muzzleFlashTimer = 0;
    this.damageSmokeTimer = 0;
    this.utilityCooldown = 0;
    this.cloakTimer = 0;
    this.overdriveTimer = 0;
    this.ramCooldown = 0;
    const clsId = (this.loadout && this.loadout.classId) || this.tankClass;
    const isCasemate = clsId === 'rhino' || clsId === 'hovertank' || clsId === 'mototank';
    this.turretPivot = null;
    this.turretYaw = 0;
    this.netTurretYaw = 0;
    this.maxTurretYaw = isCasemate ? 0.16 : 0.42;
    this.barrelRecoilGroup = null;
    this.barrelRecoilOffset = 0;
    this.exhaustTimer = 0;
    this.hadTargetLock = false;
    this.killStreak = 0;
    this.boostPadCooldown = 0;
    this.botHealingBay = null;
    this.ownedTextures = [];
    this.hullPaintMats = [];
    this.exhaustTips = [];
    this.buildMesh();
  }
  dispose() {
    if (this.ownedTextures) {
      for (let i = 0; i < this.ownedTextures.length; i++) {
        if (this.ownedTextures[i] && this.ownedTextures[i].dispose) this.ownedTextures[i].dispose();
      }
      this.ownedTextures.length = 0;
    }
  }
  buildMesh() {
    this.group = new THREE.Group(); this.group.position.copy(this.pos);
    this.chassisPivot = new THREE.Group();
    const sc = (this.loadout && this.loadout.scale) || 1.0;
    this.chassisPivot.scale.setScalar(sc);
    this.group.add(this.chassisPivot);

    // Tank phenotypes use dedicated 3D tank hulls; MotoTank keeps the agile quad / Yamaha Raptor hero model!
    if (this.loadout && this.loadout.classId !== 'mototank' && typeof buildTankChassisMesh === 'function') {
      buildTankChassisMesh(this, this.loadout);
      const tag = createNameSprite(`${this.name} [${this.loadout.classId.toUpperCase()}]`, this.color);
      tag.position.set(0, 2.95 * sc, 0);
      this.group.add(tag);
      scene.add(this.group);
      if (typeof attachTankWeaponVisuals === 'function') attachTankWeaponVisuals(this);
      return;
    }

    const bMat = new THREE.MeshStandardMaterial({ color: this.hexColor, roughness: 0.32, metalness: 0.22 });
    const dMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.15 });
    const rackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.55 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
    const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    this.brakeLightMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x7f1d1d, emissiveIntensity: 0.6, roughness: 0.3 });
    this.hullPaintMats = [bMat];
    this.exhaustTips = [new THREE.Vector3(0.42, 0.68, -1.72)];
    this.turretPivot = new THREE.Group();
    this.turretPivot.name = 'TurretPivot';
    this.chassisPivot.add(this.turretPivot);

    // Lower chassis & body panels
    const underFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 2.35), rackMat); underFrame.position.set(0, 0.56, 0); this.chassisPivot.add(underFrame);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.42, 2.55), bMat); frame.position.set(0, 0.82, 0); frame.castShadow = true; this.chassisPivot.add(frame);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.32, 0.95), bMat); nose.position.set(0, 0.98, 1.12); nose.rotation.x = 0.26; nose.castShadow = true; this.chassisPivot.add(nose);

    // Angled front & rear fenders + side footwells
    [[-0.78, 0.96, 1.02, -0.14], [0.78, 0.96, 1.02, 0.14], [-0.80, 0.96, -1.02, -0.14], [0.80, 0.96, -1.02, 0.14]].forEach(([fx, fy, fz, rz]) => {
      const fender = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.92), bMat);
      fender.position.set(fx, fy, fz); fender.rotation.z = rz; fender.castShadow = true; this.chassisPivot.add(fender);
    });
    [-0.72, 0.72].forEach((sx) => {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 1.05), dMat);
      step.position.set(sx, 0.58, 0); this.chassisPivot.add(step);
    });

    // Front bullbar bumper & rear exhaust
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.12, 0.14), rackMat); bumper.position.set(0, 0.76, 1.54); this.chassisPivot.add(bumper);
    [-0.45, 0.45].forEach((bx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.12), rackMat); post.position.set(bx, 0.88, 1.50); this.chassisPivot.add(post);
    });
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.62, 8), chromeMat);
    exhaust.rotation.x = Math.PI / 2; exhaust.position.set(0.42, 0.68, -1.42); this.chassisPivot.add(exhaust);

    // Front & rear steel utility racks
    const fRack = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.07, 0.58), rackMat); fRack.position.set(0, 1.14, 1.15); this.chassisPivot.add(fRack);
    const rRack = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.07, 0.68), rackMat); rRack.position.set(0, 1.13, -1.12); this.chassisPivot.add(rRack);
    const rRail = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.14, 0.08), rackMat); rRail.position.set(0, 1.21, -1.44); this.chassisPivot.add(rRail);

    // LED Headlights & Brake Lights
    [-0.42, 0.42].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), headLightMat); hl.position.set(lx, 0.94, 1.48); this.chassisPivot.add(hl);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.08), this.brakeLightMat); bl.position.set(lx, 0.92, -1.38); this.chassisPivot.add(bl);
    });

    // Seat & Handlebars
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.30, 1.18), dMat); seat.position.set(0, 1.14, -0.28); this.chassisPivot.add(seat);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.45, 8), rackMat); stem.position.set(0, 1.24, 0.62); stem.rotation.x = -0.25; this.chassisPivot.add(stem);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.22, 8), rackMat); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.42, 0.68); this.chassisPivot.add(bar);

    // Articulated Rider (leans into turns & braces on jumps)
    this.riderPivot = new THREE.Group();
    this.riderPivot.position.set(0, 1.22, -0.22);
    this.chassisPivot.add(this.riderPivot);
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.42), jacketMat); torso.position.set(0, 0.40, 0.06); torso.rotation.x = 0.24; torso.castShadow = true; this.riderPivot.add(torso);
    [-0.38, 0.38].forEach((ax) => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.78, 7), jacketMat);
      arm.position.set(ax, 0.44, 0.44); arm.rotation.x = Math.PI * 0.42; arm.rotation.z = ax > 0 ? 0.16 : -0.16;
      this.riderPivot.add(arm);
    });
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 14), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.15 })); helm.position.set(0, 0.94, 0.20); helm.castShadow = true; this.riderPivot.add(helm);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.24), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.85 })); visor.position.set(0, 0.94, 0.42); this.riderPivot.add(visor);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.34, 0.56), bMat); stripe.position.set(0, 1.05, 0.18); this.riderPivot.add(stripe);

    // Suspension A-arms & Knobby Tires with Alloy Rims
    this.wheels = [];
    const wGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.46, 14); wGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.48, 10); rimGeo.rotateZ(Math.PI / 2);
    const wMat = new THREE.MeshStandardMaterial({ map: getTireTexture(), roughness: 0.88, metalness: 0.08 });
    [[-0.88,0.52,1.04],[0.88,0.52,1.04],[-0.90,0.52,-1.04],[0.90,0.52,-1.04]].forEach(([wx, wy, wz]) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 0.14), rackMat);
      arm.position.set(wx * 0.54, 0.54, wz); this.chassisPivot.add(arm);
      const p = new THREE.Group(); p.position.set(wx, wy, wz);
      const m = new THREE.Mesh(wGeo, wMat); m.castShadow = true; p.add(m);
      const rim = new THREE.Mesh(rimGeo, chromeMat); m.add(rim);
      this.chassisPivot.add(p);
      this.wheels.push({ pivot: p, mesh: m, isFront: wz > 0, sideSign: wx >= 0 ? 1 : -1, radius: 0.52 });
    });
    const tag = createNameSprite(this.name, this.color); tag.position.set(0, 2.85, 0); this.group.add(tag);
    scene.add(this.group);

    if (graphicsQuality !== 'low' && typeof tryLoadShowcaseModel === 'function') {
      const procChildren = this.chassisPivot.children.slice();
      const procRider = this.riderPivot;
      const castShadow = graphicsQuality === 'high';
      const playerColor = new THREE.Color(this.hexColor);

      tryLoadShowcaseModel('/models/raptor-atv.glb', (modelScene) => {
        if (!this.chassisPivot || !this.group.parent) return;
        const raptor = modelScene.clone(true);
        const foundWheels = [];
        raptor.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = castShadow;
            child.receiveShadow = true;
            if (child.material) {
              const mats = Array.isArray(child.material) ? child.material : [child.material];
              const clonedMats = mats.map((m) => {
                const cm = m.clone();
                if (cm.name === 'Paint_Body' && cm.color) {
                  cm.color.copy(playerColor);
                  this.hullPaintMats.push(cm);
                }
                return cm;
              });
              child.material = Array.isArray(child.material) ? clonedMats : clonedMats[0];
            }
          }
          if (/^Wheel_(FL|FR|RL|RR)$/.test(child.name)) {
            foundWheels.push(child);
          }
        });

        // Wrap separated wheel nodes in steer/spin pivots centered on their axles
        if (foundWheels.length === 4) {
          const newWheels = [];
          for (let i = 0; i < foundWheels.length; i++) {
            const wObj = foundWheels[i];
            const isFront = wObj.name === 'Wheel_FL' || wObj.name === 'Wheel_FR';
            const pivot = new THREE.Group();
            pivot.name = wObj.name + '_Pivot';
            pivot.position.copy(wObj.position);
            wObj.position.set(0, 0, 0);
            if (wObj.parent) {
              wObj.parent.add(pivot);
              pivot.add(wObj);
            }
            newWheels.push({ pivot, mesh: wObj, isFront, sideSign: wObj.name.endsWith('L') ? 1 : -1, radius: isFront ? 0.445 : 0.454 });
          }
          this.wheels = newWheels;
        }

        // Hide procedural ATV chassis/wheels while keeping rider, turretPivot, & weapon visuals independent
        for (let i = 0; i < procChildren.length; i++) {
          const ch = procChildren[i];
          if (ch !== procRider && ch !== this.turretPivot && ch !== this.gunGroup && ch !== this.shieldMesh) ch.visible = false;
        }
        if (procRider && !this.hasGlbRider) {
          procRider.scale.setScalar(0.95);
          procRider.position.set(0, 1.38, -0.05);
        }
        this.chassisPivot.add(raptor);
      });

      tryLoadShowcaseModel('/models/mx-rider.glb', (riderScene) => {
        if (!this.chassisPivot || !this.group.parent) return;
        const riderWrap = riderScene.clone(true);
        riderWrap.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = castShadow;
            child.receiveShadow = true;
            if (child.material) {
              const mats = Array.isArray(child.material) ? child.material : [child.material];
              const clonedMats = mats.map((m) => {
                const cm = m.clone();
                if (cm.name === 'Rider_Jersey' && cm.color) {
                  cm.color.copy(playerColor);
                }
                return cm;
              });
              child.material = Array.isArray(child.material) ? clonedMats : clonedMats[0];
            }
          }
        });
        if (procRider) procRider.visible = false;
        this.hasGlbRider = true;
        this.chassisPivot.add(riderWrap);
        const riderRoot = riderWrap.getObjectByName('Rider_Root') || riderWrap;
        this.riderPivot = riderRoot;
      });
    }

    if (typeof attachTankWeaponVisuals === 'function') {
      attachTankWeaponVisuals(this);
    }
  }
  triggerTipOver(side) {
    if (this.tipped) return;
    this.tipped = true; this.tipTimer = 2.4; this.tipSide = side || (Math.random() < 0.5 ? 1 : -1); this.speed *= 0.45;
    if (this.isPlayer) sound.playCrash();
    if (ballCarrier === this) {
      if (!mp.active || mp.isHost) dropBallFromCarrier(this, true);
      else sendCaptureClaim('drop');
    }
  }
  recoverFromTip() {
    this.tipped = false; this.tipTimer = 0; this.stabilityRisk = 0; this.speed *= 0.35; this.vel.y = 0; this.bounceHistory.length = 0;
    this.pos.y = getTerrainHeight(this.pos.x, this.pos.z) + 0.45;
  }
  resetPosition() {
    this.tipped = false; this.tipTimer = 0; this.stabilityRisk = 0; this.speed = 0; this.vel.set(0, 0, 0); this.bounceHistory.length = 0; this.stuckTimer = 0;
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > 18) { this.pos.x *= (r - 7) / r; this.pos.z *= (r - 7) / r; }
    this.pos.y = getTerrainHeight(this.pos.x, this.pos.z) + 0.5; this.grounded = true;
  }
  getBotInputs(dt) {
    const diff = DIFFICULTY_CONFIG[config.difficulty] || DIFFICULTY_CONFIG.medium;
    this.aiTimer -= dt;
    if (this.aiTimer <= 0) {
      this.aiTimer = 0.25 + Math.random() * 0.28;
      this.aiJitter = (Math.random() - 0.5) * (config.difficulty === 'easy' ? 0.52 : 0.16);
    }

    // 1. Seek Golden Overcharge Crate, Repair Wrench, Repair Pit-Stop Bay, or close weapon crate
    let targetX = 0, targetZ = 0, wantFire = false;
    let pickTarget = null, pickDist = Infinity;
    const hpRatio = this.hp / Math.max(1, this.maxHp || MAX_HP);
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i];
      if (!pk.active) continue;
      const d = Math.hypot(pk.x - this.pos.x, pk.z - this.pos.z);
      if (pk.type === 'overcharge' && d < 115) {
        pickTarget = pk; pickDist = d; break;
      } else if (hpRatio < 0.48 && pk.type === 'health' && d < 120 && d < pickDist) {
        pickTarget = pk; pickDist = d;
      } else if (this.weaponType === 'standard' && pk.type !== 'health' && pk.type !== 'overcharge' && d < 42 && d < pickDist) {
        pickTarget = pk; pickDist = d;
      }
    }

    let bayTarget = null, bayDist = Infinity;
    if (typeof repairBays !== 'undefined') {
      if (this.botHealingBay && (this.botHealingBay.cooldown > 0 || this.botHealingBay.charge <= 5 || hpRatio >= 0.82)) {
        this.botHealingBay = null;
      }
      if (this.botHealingBay) {
        bayTarget = this.botHealingBay;
        bayDist = Math.hypot(bayTarget.x - this.pos.x, bayTarget.z - this.pos.z);
      } else if (hpRatio < 0.48) {
        for (let i = 0; i < repairBays.length; i++) {
          const bay = repairBays[i];
          if (bay.cooldown > 0 || bay.charge <= 8) continue;
          const d = Math.hypot(bay.x - this.pos.x, bay.z - this.pos.z);
          if (d < 135 && d < bayDist) { bayDist = d; bayTarget = bay; }
        }
        if (bayTarget) this.botHealingBay = bayTarget;
      }
    }

    // 2. Find closest alive uncloaked ENEMY (ignores teammates in CTF)
    let enemy = null, enemyDist = Infinity;
    for (let i = 0; i < atvs.length; i++) {
      const a = atvs[i];
      if (!isEnemyVehicle(this, a) || !a.alive || a.respawnTimer > 0 || a.cloakTimer > 0) continue;
      const d = Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z);
      if (d < enemyDist) { enemyDist = d; enemy = a; }
    }

    let parkingBay = false;
    let modeObjTarget = null;
    if (modeState.type === 'koth' && modeState.koth.mesh) {
      const k = modeState.koth;
      if (Math.hypot(k.x - this.pos.x, k.z - this.pos.z) > k.radius * 0.72) {
        modeObjTarget = { x: k.x, z: k.z };
      }
    } else if (modeState.type === 'ctf' && this.team) {
      const enemyTm = this.team === 'blue' ? 'red' : 'blue';
      const ownFlag = modeState.ctf.flags[this.team];
      const enemyFlag = modeState.ctf.flags[enemyTm];
      const ownBase = modeState.ctf.bases[this.team];
      if (enemyFlag.carrierId === this.id) {
        modeObjTarget = { x: ownBase.x, z: ownBase.z };
      } else if (!ownFlag.atBase && !ownFlag.carrierId) {
        modeObjTarget = { x: ownFlag.x, z: ownFlag.z };
      } else if (ownFlag.carrierId) {
        const thief = atvs.find((x) => x.id === ownFlag.carrierId);
        if (thief) modeObjTarget = { x: thief.pos.x, z: thief.pos.z };
      } else if (!enemyFlag.carrierId) {
        modeObjTarget = { x: enemyFlag.x, z: enemyFlag.z };
      }
    }

    if (pickTarget && pickTarget.type === 'overcharge') {
      targetX = pickTarget.x; targetZ = pickTarget.z;
    } else if (bayTarget && (!pickTarget || pickTarget.type !== 'health' || bayDist <= pickDist)) {
      targetX = bayTarget.x; targetZ = bayTarget.z;
      parkingBay = true;
    } else if (modeObjTarget) {
      targetX = modeObjTarget.x; targetZ = modeObjTarget.z;
    } else if (pickTarget && (hpRatio < 0.48 || pickDist < 34)) {
      targetX = pickTarget.x; targetZ = pickTarget.z;
    } else if (enemy) {
      const lead = Math.min(0.75, enemyDist / 135) * (diff.predictSec || 0.35);
      targetX = enemy.pos.x + enemy.vel.x * lead;
      targetZ = enemy.pos.z + enemy.vel.z * lead;
      const closeDist = (this.loadout && this.loadout.classId === 'inferno') ? 10 : 18;
      if (enemyDist < closeDist) {
        const perpAng = Math.atan2(enemy.pos.x - this.pos.x, enemy.pos.z - this.pos.z) + 1.1;
        targetX = this.pos.x + Math.sin(perpAng) * 24;
        targetZ = this.pos.z + Math.cos(perpAng) * 24;
      }
    } else {
      const t = performance.now() * 0.00045 + this.hexColor, roamR = ARENA_HALF * 0.42;
      targetX = Math.cos(t) * roamR; targetZ = Math.sin(t * 1.3) * roamR;
    }

    let ad = Math.atan2(targetX - this.pos.x, targetZ - this.pos.z) + this.aiJitter - this.heading;
    while (ad > Math.PI) ad -= Math.PI * 2; while (ad < -Math.PI) ad += Math.PI * 2;

    // Building / skyscraper corner-avoidance feeler so bots navigate city streets cleanly
    if (boxObstacles.length > 0 && !parkingBay) {
      const hitsBox = (px, pz) => {
        for (let bi = 0; bi < boxObstacles.length; bi++) {
          const bo = boxObstacles[bi];
          if (Math.abs(px - bo.x) < bo.hw + 3.2 && Math.abs(pz - bo.z) < bo.hd + 3.2) return true;
        }
        return false;
      };
      const probeAng = this.heading + Math.max(-0.55, Math.min(0.55, ad));
      const p1x = this.pos.x + Math.sin(probeAng) * 11, p1z = this.pos.z + Math.cos(probeAng) * 11;
      if (hitsBox(p1x, p1z)) {
        const lAng = this.heading + 0.95, rAng = this.heading - 0.95;
        const lBlocked = hitsBox(this.pos.x + Math.sin(lAng) * 13, this.pos.z + Math.cos(lAng) * 13);
        const rBlocked = hitsBox(this.pos.x + Math.sin(rAng) * 13, this.pos.z + Math.cos(rAng) * 13);
        if (!lBlocked && rBlocked) ad = 1.05;
        else if (!rBlocked && lBlocked) ad = -1.05;
        else ad = (ad >= 0 ? 1.15 : -1.15);
      }
    }

    // Check firing line (Inferno flamethrower engages < 38m, cannons < 122m)
    const maxFireRange = (this.loadout && this.loadout.weapon && this.loadout.weapon.ignoreFrontArmor && this.weaponType === 'standard') ? 38 : 122;
    if (enemy && enemyDist < maxFireRange && enemy.spawnShieldTimer <= 0) {
      let aimErr = Math.atan2(enemy.pos.x - this.pos.x, enemy.pos.z - this.pos.z) - (this.heading + (this.turretYaw || 0));
      while (aimErr > Math.PI) aimErr -= Math.PI * 2; while (aimErr < -Math.PI) aimErr += Math.PI * 2;
      if (Math.abs(aimErr) < (diff.aimCone || 0.18)) wantFire = true;
    }

    const wantUtil = (this.utilityCooldown <= 0 && enemy && enemyDist < 42 && Math.random() < 0.04);

    let throttle = 1.0;
    if (parkingBay) {
      throttle = bayDist < 3.6 ? (Math.abs(this.speed) > 2 ? -0.4 : 0) : (bayDist < 12 ? 0.42 : 1.0);
    } else if (diff.crestBrake && this.stabilityRisk > 0.72) throttle = 0.45;
    else if (Math.abs(ad) > 1.35) throttle = 0.55;
    return {
      throttle,
      steer: Math.max(-1, Math.min(1, ad * 2.2 * diff.turnMult)),
      drift: !parkingBay && Math.abs(ad) > 1.1 && this.speed > 22,
      fire: wantFire,
      util: wantUtil
    };
  }
  applyNetSnapshot(s) {
    this.netTarget = s; this.netLastTs = performance.now();
    this.tipped = !!s.tipped; this.speed = s.speed || 0;
    this.vel.set(s.vx || 0, s.vy || 0, s.vz || 0);
    if (typeof s.turretYaw === 'number') this.netTurretYaw = s.turretYaw;
    if (typeof s.modeScore === 'number') this.modeScore = s.modeScore;
    if (typeof s.team === 'string') this.team = s.team;
    if (typeof s.hp === 'number') this.hp = s.hp;
    if (typeof s.lives === 'number') this.lives = s.lives;
    if (typeof s.kills === 'number') this.kills = s.kills;
    if (typeof s.alive === 'boolean') this.alive = s.alive;
    if (typeof s.respawnTimer === 'number') this.respawnTimer = s.respawnTimer;
    if (typeof s.spawnShieldTimer === 'number') this.spawnShieldTimer = s.spawnShieldTimer;
    if (typeof s.shieldBoostTimer === 'number') this.shieldBoostTimer = s.shieldBoostTimer;
    if (typeof s.weaponType === 'string') this.weaponType = s.weaponType;
    if (typeof s.weaponAmmo === 'number') this.weaponAmmo = s.weaponAmmo;
    this.group.visible = this.alive && this.respawnTimer <= 0;
    if (typeof updateHealthBarSprite === 'function') updateHealthBarSprite(this);
  }
  updateVisuals(dt) {
    const lo = this.loadout || { maxSpeed: 28, mass: 1.5, hover: false, scale: 1.0 };
    this.group.position.copy(this.pos); this.group.rotation.y = this.heading;
    const n = getTerrainNormal(this.pos.x, this.pos.z, _atvNorm);
    const rv = _atvRv.set(Math.cos(this.heading), 0, -Math.sin(this.heading));
    const fv = _atvFv.set(Math.sin(this.heading), 0, Math.cos(this.heading));
    const spdNorm = this.speed / Math.max(18, lo.maxSpeed || 28);
    let tr, tp;
    if (this.tipped) {
      tr = this.tipSide * Math.PI * 0.48;
      tp = 0.1;
    } else if (lo.hover) {
      // HoverTank smoothly banks into turns and Q/E strafes, gently following terrain slope
      tr = -n.dot(rv) * 0.42 - this.steerAngle * spdNorm * 0.28 + (this.strafeInput || 0) * 0.16;
      tp = n.dot(fv) * 0.42 - spdNorm * 0.06;
    } else {
      const rollDamp = 1 / Math.max(1.0, lo.mass || 1.0);
      tr = -n.dot(rv) * 0.85 - this.steerAngle * spdNorm * 0.34 * rollDamp;
      tp = n.dot(fv) * 0.85 - spdNorm * 0.06 * rollDamp;
    }
    this.visualRoll += (tr - this.visualRoll) * Math.min(1, dt * (lo.hover ? 8 : 12));
    this.visualPitch += (tp - this.visualPitch) * Math.min(1, dt * (lo.hover ? 8 : 12));
    this.suspensionVel += (-110 * this.suspensionBounce - 14 * this.suspensionVel) * dt;
    this.suspensionBounce = Math.max(-0.35, Math.min(0.35, this.suspensionBounce + this.suspensionVel * dt));
    const hoverBob = lo.hover ? Math.sin((gfxElapsedTime || 0) * 3.4 + this.hexColor) * 0.10 : 0;
    const effBounce = lo.hover ? this.suspensionBounce * 0.35 : this.suspensionBounce;
    this.chassisPivot.rotation.z = this.visualRoll;
    this.chassisPivot.rotation.x = this.visualPitch - effBounce * 0.25;
    this.chassisPivot.position.y = (this.tipped ? 0.55 : 0) + effBounce + hoverBob;

    // Independent left/right differential tread scrolling & wheel/sprocket rotation
    const isTracked = !lo.canDrift && !lo.hover;
    const steerDiff = (this.steerInput || 0) * (isTracked ? 9.5 : 3.0);
    const leftSpd = this.speed - steerDiff;
    const rightSpd = this.speed + steerDiff;
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      if (w.isFront) w.pivot.rotation.y = this.steerAngle;
      const wSpd = w.sideSign ? (w.sideSign > 0 ? leftSpd : rightSpd) : this.speed;
      w.mesh.rotation.x += (wSpd / (w.radius || 0.52)) * dt;
    }
    if (this.leftTreadTex) this.leftTreadTex.offset.y = (this.leftTreadTex.offset.y - leftSpd * dt * 0.28) % 1;
    if (this.rightTreadTex) this.rightTreadTex.offset.y = (this.rightTreadTex.offset.y - rightSpd * dt * 0.28) % 1;

    // Forward-cone target-tracking articulated turret & physical barrel recoil kickback return
    if (this.isRemote) {
      this.turretYaw += ((this.netTurretYaw || 0) - this.turretYaw) * Math.min(1, dt * 12);
    } else {
      const maxYaw = this.maxTurretYaw || 0.38;
      let desiredYaw = -this.steerAngle * 0.12;
      let bestDist = 130;
      let hasLock = false;
      for (let i = 0; i < atvs.length; i++) {
        const foe = atvs[i];
        if (!isEnemyVehicle(this, foe) || !foe.alive || foe.respawnTimer > 0 || foe.cloakTimer > 0) continue;
        const dx = foe.pos.x - this.pos.x, dz = foe.pos.z - this.pos.z;
        const hd = Math.hypot(dx, dz);
        if (hd < 3.5 || hd > bestDist) continue;
        let rel = Math.atan2(dx, dz) - this.heading;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        if (Math.abs(rel) <= maxYaw + 0.18) {
          bestDist = hd;
          desiredYaw = Math.max(-maxYaw, Math.min(maxYaw, rel));
          hasLock = true;
        }
      }
      if (this.isPlayer && matchActive && hasLock && !this.hadTargetLock && typeof sound !== 'undefined' && sound.playTurretLock) {
        sound.playTurretLock();
      }
      this.hadTargetLock = hasLock;
      const slewRate = (lo.classId === 'goliath') ? 2.6 : 4.2;
      const deltaYaw = desiredYaw - this.turretYaw;
      const maxStep = slewRate * dt;
      this.turretYaw += Math.max(-maxStep, Math.min(maxStep, deltaYaw));
    }
    if (this.turretPivot) this.turretPivot.rotation.y = this.turretYaw;
    this.barrelRecoilOffset = Math.max(0, (this.barrelRecoilOffset || 0) - dt * 2.4);
    if (this.barrelRecoilGroup) this.barrelRecoilGroup.position.z = -this.barrelRecoilOffset;

    // Muzzle flash decay & shield bubble pulse
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      if (this.muzzleFlash) {
        this.muzzleFlash.visible = this.muzzleFlashTimer > 0;
        this.muzzleFlash.rotation.z += dt * 28;
      }
    }
    if (this.shieldMesh) {
      const hasShield = this.spawnShieldTimer > 0 || this.shieldBoostTimer > 0;
      this.shieldMesh.visible = hasShield && this.alive && this.respawnTimer <= 0;
      if (this.shieldMesh.visible) {
        this.shieldMesh.material.color.setHex(this.spawnShieldTimer > 0 ? 0xf8fafc : 0x38bdf8);
        this.shieldMesh.material.opacity = 0.16 + Math.sin(performance.now() * 0.015) * 0.08;
      }
    }
    if (typeof updateHealthBarSprite === 'function') updateHealthBarSprite(this);

    // Living tank battle-scorch hull darkening & damage smoke/sparks
    const hpRatio = Math.max(0, Math.min(1, this.hp / Math.max(1, this.maxHp || MAX_HP)));
    if (this.hullPaintMats && this.hullPaintMats.length > 0) {
      const soot = hpRatio < 0.65 ? (0.38 + 0.62 * (hpRatio / 0.65)) : 1.0;
      for (let i = 0; i < this.hullPaintMats.length; i++) {
        const m = this.hullPaintMats[i];
        if (!m || !m.color) continue;
        if (!m.userData.baseColor) m.userData.baseColor = m.color.clone();
        m.color.copy(m.userData.baseColor).multiplyScalar(soot);
      }
    }

    // Damage smoke (<60% HP) & fire + electrical sparks (<30% HP)
    if (matchActive && this.alive && this.respawnTimer <= 0 && hpRatio < 0.60) {
      this.damageSmokeTimer -= dt;
      if (this.damageSmokeTimer <= 0) {
        this.damageSmokeTimer = hpRatio < 0.30 ? 0.08 : 0.17;
        const isCrit = hpRatio < 0.30;
        const roll = Math.random();
        const isSpark = isCrit && roll < 0.32;
        const isFire = isCrit && !isSpark && roll < 0.68;
        spawnTireParticle(
          this.pos.x + (Math.random() - 0.5) * 0.7,
          this.pos.y + 1.45 * (lo.scale || 1.0),
          this.pos.z + (Math.random() - 0.5) * 0.7,
          (Math.random() - 0.5) * (isSpark ? 9.5 : 1.8),
          (isSpark ? 5.2 : 3.8) + Math.random() * (isSpark ? 4.2 : 2.2),
          (Math.random() - 0.5) * (isSpark ? 9.5 : 1.8),
          isSpark ? 0xfef08a : (isFire ? 0xff6b00 : 0x1e293b),
          isSpark ? 0.38 : (isFire ? 0.58 : 0.90)
        );
      }
    }

    // Dynamic rider lean & pitch
    if (this.riderPivot) {
      const speedFrac = Math.min(1, Math.abs(this.speed) / 36);
      const targetLean = this.tipped ? 0 : (this.steerAngle * 0.65 * speedFrac);
      const accelDelta = (this.speed - this.lastSpeed) / Math.max(0.001, dt);
      const targetRiderPitch = this.tipped ? 0 : Math.max(-0.22, Math.min(0.24, accelDelta * 0.006 - this.suspensionBounce * 0.45));
      this.riderLean += (targetLean - this.riderLean) * Math.min(1, dt * 10);
      this.riderPitch += (targetRiderPitch - this.riderPitch) * Math.min(1, dt * 10);
      this.riderPivot.rotation.z = this.riderLean;
      this.riderPivot.rotation.x = this.riderPitch;
    }

    // Dynamic brake lights
    if (this.brakeLightMat) {
      const isSlowing = this.braking || (this.speed < this.lastSpeed - 4.0 * dt) || (this.speed < -0.5);
      this.brakeLightMat.emissive.setHex(isSlowing ? 0xff2222 : 0x7f1d1d);
      this.brakeLightMat.emissiveIntensity = isSlowing ? 2.4 : 0.45;
    }
    this.lastSpeed = this.speed;

    // Pooled rear tire/tread dust / snow / water spray (skip for hovering vehicles)
    if (matchActive && !this.tipped && !lo.hover && this.grounded && Math.abs(this.speed) > 9) {
      this.particleTimer -= dt;
      const inW = isInWater(this.pos.x, this.pos.z, this.pos.y) || isInOasisWater(this.pos.x, this.pos.z, this.pos.y);
      const interval = inW ? 0.045 : (Math.abs(this.speed) > 22 ? 0.06 : 0.11);
      if (this.particleTimer <= 0) {
        this.particleTimer = interval;
        const pColor = inW ? 0x99f6e4 : (currentMapId === 'desert_dunes' ? 0xd6a66a : (currentMapId === 'frozen_basin' ? 0xe2f1fb : 0x8c6d4f));
        const sinH = Math.sin(this.heading), cosH = Math.cos(this.heading);
        const sc = lo.scale || 1.0;
        const side = (Math.random() < 0.5 ? -0.82 : 0.82) * sc;
        const px = this.pos.x - sinH * 1.25 * sc + cosH * side;
        const pz = this.pos.z - cosH * 1.25 * sc - sinH * side;
        spawnTireParticle(
          px, this.pos.y + 0.25, pz,
          -sinH * 3.5 + (Math.random() - 0.5) * 2.2,
          (inW ? 4.2 : 2.1) + Math.random() * 1.6,
          -cosH * 3.5 + (Math.random() - 0.5) * 2.2,
          pColor,
          inW ? 0.95 : 0.72 * Math.min(1.3, sc)
        );
        if (tireTrackMesh && !inW && !isOnRamp(this.pos.x, this.pos.z)) {
          const tn = getTerrainNormal(px, pz, _atvNorm);
          const ty = getTerrainHeight(px, pz);
          if (Math.abs(ty - this.pos.y) < 1.2) {
            spawnTireTrack(px, ty, pz, this.heading, tn);
          }
        }
      }
    }
  }
  update(dt) {
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.spawnShieldTimer > 0) this.spawnShieldTimer = Math.max(0, this.spawnShieldTimer - dt);
    if (this.shieldBoostTimer > 0) this.shieldBoostTimer = Math.max(0, this.shieldBoostTimer - dt);
    if (this.utilityCooldown > 0) this.utilityCooldown = Math.max(0, this.utilityCooldown - dt);
    if (this.cloakTimer > 0) this.cloakTimer = Math.max(0, this.cloakTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    if (this.ramCooldown > 0) this.ramCooldown = Math.max(0, this.ramCooldown - dt);
    if (this.boostPadCooldown > 0) this.boostPadCooldown = Math.max(0, this.boostPadCooldown - dt);

    if (!this.alive) {
      this.group.visible = false;
      this.speed = 0;
      return;
    }
    if (this.respawnTimer > 0) {
      this.group.visible = false;
      this.speed = 0;
      if (!mp.active || mp.isHost) {
        this.respawnTimer -= dt;
        if (this.respawnTimer <= 0 && typeof respawnVehicle === 'function') {
          respawnVehicle(this);
        }
      }
      return;
    }
    // Stealth cloak visibility (translucent shimmer for self, invisible for enemies) while preserving chassis scale!
    const isCloaked = this.cloakTimer > 0;
    this.group.visible = !isCloaked || this.isPlayer;
    if (this.chassisPivot) {
      const baseSc = (this.loadout && this.loadout.scale) || 1.0;
      this.chassisPivot.scale.setScalar((this.isPlayer && isCloaked) ? baseSc * 0.98 : baseSc);
    }

    if (this.isRemote) {
      if (this.netTarget) {
        const age = Math.min(0.25, (performance.now() - this.netLastTs) * 0.001);
        const px = this.netTarget.x + (this.netTarget.vx || 0) * age;
        const pz = this.netTarget.z + (this.netTarget.vz || 0) * age;
        const py = Math.max(getTerrainHeight(px, pz), this.netTarget.y + (this.netTarget.vy || 0) * age * 0.4);
        this.pos.lerp(_atvTmpPos.set(px, py, pz), Math.min(1, dt * 14));
        let dh = (this.netTarget.heading || 0) - this.heading;
        while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2;
        this.steerInput = Math.max(-1, Math.min(1, dh * 4));
        this.heading += dh * Math.min(1, dt * 14);
      }
      this.updateVisuals(dt);
      return;
    }

    const diff = DIFFICULTY_CONFIG[config.difficulty] || DIFFICULTY_CONFIG.medium;
    const lo = this.loadout || { maxSpeed: 28, accel: 22, turnRate: 1.95, mass: 1.55, tipResist: 2.4, hitRadius: 3.1, canDrift: false, hover: false, canStrafe: false };

    if (this.tipped) {
      this.tipTimer -= dt;
      this.speed *= Math.pow(0.15, dt);
      this.vel.x = Math.sin(this.heading) * this.speed; this.vel.z = Math.cos(this.heading) * this.speed;
      this.vel.y -= GRAVITY * dt; this.pos.addScaledVector(this.vel, dt);
      const gy = getTerrainHeight(this.pos.x, this.pos.z);
      if (this.pos.y <= gy) { this.pos.y = gy; this.vel.y = 0; }
      if (this.tipTimer <= 0) this.recoverFromTip();
      this.updateVisuals(dt);
      return;
    }

    let throttle = 0, steer = 0, strafe = 0, drift = false, wantFire = false, wantUtil = false;
    if (this.isPlayer) {
      if (keys['KeyW'] || keys['ArrowUp'] || touchInput.gas) throttle += 1;
      if (keys['KeyS'] || keys['ArrowDown'] || touchInput.brake) throttle -= 0.75;
      if (keys['KeyA'] || keys['ArrowLeft'] || touchInput.left) steer += 1;
      if (keys['KeyD'] || keys['ArrowRight'] || touchInput.right) steer -= 1;
      // Smooth analog virtual thumbstick (left side on mobile)
      if (Math.abs(touchInput.joyY) > 0.08) throttle += touchInput.joyY;
      if (Math.abs(touchInput.joyX) > 0.08) steer -= touchInput.joyX;
      throttle = Math.max(-0.85, Math.min(1, throttle));
      steer = Math.max(-1, Math.min(1, steer));
      if (lo.canStrafe) {
        if (keys['KeyQ']) strafe += 1;
        if (keys['KeyE']) strafe -= 1;
      }
      drift = !!keys['ShiftLeft'] || !!keys['ShiftRight'] || !!touchInput.drift;
      wantFire = !!keys['Space'] || !!keys['KeyF'] || !!mouseFireDown || !!touchInput.fire;
      wantUtil = !!keys['KeyX'] || (!lo.canStrafe && !!keys['KeyE']) || !!touchInput.util;
    } else {
      const ai = this.getBotInputs(dt);
      throttle = ai.throttle; steer = ai.steer; drift = ai.drift; wantFire = ai.fire; wantUtil = !!ai.util;
    }
    this.strafeInput = strafe;
    this.throttleInput = throttle;
    this.steerInput = steer;
    const effectiveDrift = drift && !!lo.canDrift;
    this.driftingNow = effectiveDrift;
    this.braking = effectiveDrift || (throttle < -0.1);

    if (wantFire && matchActive && typeof fireVehicleWeapon === 'function') {
      fireVehicleWeapon(this, false);
    }
    if (wantUtil && matchActive && typeof activateVehicleUtility === 'function') {
      activateVehicleUtility(this, false);
    }

    const inWater = !lo.hover && isInWater(this.pos.x, this.pos.z, this.pos.y);
    const onIce = !lo.hover && isOnIce(this.pos.x, this.pos.z, this.pos.y);
    const overdriveMult = this.overdriveTimer > 0 ? 1.34 : 1.0;
    const terrainMult = inWater ? 0.62 : (currentMapId === 'desert_dunes' ? 1.04 : 1.0);
    const maxSpeed = (this.isPlayer ? lo.maxSpeed : lo.maxSpeed * diff.speedMult) * terrainMult * overdriveMult;
    const accel = (inWater ? lo.accel * 0.72 : (onIce ? lo.accel * 0.68 : lo.accel * 1.15)) * overdriveMult;
    const drag = lo.hover ? 0.55 : (onIce ? 0.35 : ((effectiveDrift ? 1.35 : 0.92) + (inWater ? 1.45 : 0)));

    if (throttle !== 0) this.speed += throttle * accel * dt;
    else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (onIce || lo.hover ? 6 : 20) * dt);
    this.speed *= Math.exp(-drag * dt);
    this.speed = Math.max(-maxSpeed * 0.45, Math.min(maxSpeed, this.speed));

    // Heavy tracked tanks pivot-turn smoothly in place (neutral steer); light scouts turn sharply at speed
    const isTracked = !lo.canDrift && !lo.hover;
    const pivotFloor = lo.hover ? 0.88 : (isTracked ? 0.85 : 0.42);
    const turnRate = lo.turnRate * (effectiveDrift ? 1.22 : 1.0) * (Math.abs(this.speed) > 1.5 ? 1 : pivotFloor);
    this.heading += steer * turnRate * (this.speed >= -0.2 ? 1 : -1) * dt;
    this.steerAngle += (steer * 0.42 - this.steerAngle) * Math.min(1, dt * 12);

    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = Math.cos(this.heading), rz = -Math.sin(this.heading);
    const strafeSpd = strafe * maxSpeed * 0.65;
    const desiredVx = fx * this.speed + rx * strafeSpd;
    const desiredVz = fz * this.speed + rz * strafeSpd;
    const grip = this.grounded
      ? (lo.hover ? 3.8 : (onIce ? 1.35 : (effectiveDrift ? 4.2 : (isTracked ? 14.5 : 10.5))))
      : 1.2;
    this.vel.x += (desiredVx - this.vel.x) * Math.min(1, grip * dt);
    this.vel.z += (desiredVz - this.vel.z) * Math.min(1, grip * dt);

    // Exact exhaust stack soot puffs (and Overdrive afterburner flames from exhaust tips!)
    const hasOd = this.overdriveTimer > 0;
    if (hasOd || (matchActive && !lo.hover)) {
      this.exhaustTimer -= dt;
      if (this.exhaustTimer <= 0) {
        const heavyGas = Math.abs(throttle) > 0.2;
        this.exhaustTimer = hasOd ? 0.055 : (heavyGas ? 0.11 : 0.24);
        const sc = lo.scale || 1.0;
        const chy = this.chassisPivot ? this.chassisPivot.position.y : 0;
        const tips = this.exhaustTips;
        const tipCount = (tips && tips.length) ? tips.length : 1;
        for (let tIdx = 0; tIdx < tipCount; tIdx++) {
          const tx = (tips && tips.length) ? tips[tIdx].x : 0;
          const ty = (tips && tips.length) ? tips[tIdx].y : 1.35;
          const tz = (tips && tips.length) ? tips[tIdx].z : -1.5;
          const wx = this.pos.x + (rx * tx + fx * tz) * sc;
          const wy = this.pos.y + chy + ty * sc;
          const wz = this.pos.z + (rz * tx + fz * tz) * sc;
          if (hasOd) {
            spawnTireParticle(
              wx, wy, wz,
              -fx * 7.5 + (Math.random() - 0.5) * 1.6,
              2.6 + Math.random() * 1.4,
              -fz * 7.5 + (Math.random() - 0.5) * 1.6,
              Math.random() < 0.65 ? 0x38bdf8 : 0xfacc15,
              0.70 * sc
            );
          } else {
            spawnTireParticle(
              wx + (Math.random() - 0.5) * 0.12,
              wy,
              wz + (Math.random() - 0.5) * 0.12,
              -fx * (heavyGas ? 2.4 : 0.8) + (Math.random() - 0.5) * 1.1,
              (heavyGas ? 3.5 : 2.1) + Math.random() * 1.2,
              -fz * (heavyGas ? 2.4 : 0.8) + (Math.random() - 0.5) * 1.1,
              heavyGas ? 0x1e293b : 0x475569,
              (heavyGas ? 0.48 : 0.30) * sc
            );
          }
        }
      }
    }

    const prevGY = getTerrainHeight(this.pos.x, this.pos.z);
    let slopeRise = 0;

    if (lo.hover) {
      // Smooth anti-grav air-cushion spring-damper physics (zero ATV bounce!)
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
      const groundY = getTerrainHeight(this.pos.x, this.pos.z);
      slopeRise = (groundY - prevGY) / Math.max(0.001, dt);
      const targetHoverY = groundY + 0.85;
      if (this.pos.y <= targetHoverY + 1.8) {
        const err = targetHoverY - this.pos.y;
        this.vel.y += (err * 38.0 - this.vel.y * 10.5) * dt;
        this.pos.y += this.vel.y * dt;
        if (this.pos.y < groundY + 0.28) {
          this.pos.y = groundY + 0.28;
          this.vel.y = Math.max(0, this.vel.y);
        }
        this.grounded = true;
      } else {
        this.vel.y -= GRAVITY * 0.65 * dt;
        this.pos.y += this.vel.y * dt;
        this.grounded = false;
      }
    } else {
      const preVy = this.vel.y;
      this.vel.y -= GRAVITY * dt;
      this.pos.addScaledVector(this.vel, dt);

      const newGY = getTerrainHeight(this.pos.x, this.pos.z);
      slopeRise = (newGY - prevGY) / Math.max(0.001, dt);
      const tankMass = lo.mass || 1.0;

      if (this.pos.y <= newGY + 0.08 && this.vel.y <= slopeRise + 3.5) {
        this.pos.y = newGY;
        if (!this.grounded && preVy < -5.5) {
          const imp = Math.abs(preVy - slopeRise);
          const nowS = performance.now() * 0.001;
          this.bounceHistory.push({ t: nowS, x: this.pos.x, z: this.pos.z });
          this.bounceHistory = this.bounceHistory.filter((b) => nowS - b.t < 1.5);
          const localB = this.bounceHistory.filter((b) => Math.hypot(b.x - this.pos.x, b.z - this.pos.z) < 4.5);
          this.suspensionVel = -Math.min(9.5, (imp * 0.36) / Math.max(1.0, tankMass * 0.85));

          if (imp > 11 && (Math.abs(steer) > 0.55 || effectiveDrift)) {
            this.stabilityRisk = Math.min(1.2, this.stabilityRisk + (imp * 0.045));
          }

          if (localB.length >= 3) {
            this.vel.y = Math.max(0, Math.min(16.8, slopeRise * 0.72));
            this.grounded = true;
            this.pos.x += fx * 0.85; this.pos.z += fz * 0.85; this.bounceHistory.length = 0;
          } else if (imp > 11.5 && tankMass < 1.3) {
            // Only light scouts rebound on hard landings; medium/heavy tanks land planted
            this.vel.y = Math.max(Math.min(16.8, slopeRise * 0.72), Math.min(8.5, imp * 0.24));
            this.grounded = false;
            if (this.isPlayer) sound.playBounce(imp * 0.5);
          } else {
            this.vel.y = Math.max(0, Math.min(16.8, slopeRise * 0.72));
            this.grounded = true;
            if (this.isPlayer && imp > 10) sound.playBounce(imp * 0.35);
          }
        } else if (this.grounded && isOnRamp(this.pos.x, this.pos.z) && this.prevSlopeRate > 4.0 && slopeRise <= 1.5 && this.speed > 17) {
          // Mass-scaled ramp launches: light scouts soar, heavy tanks stay grounded
          const massRampScale = Math.max(0, 1.35 - tankMass * 0.65);
          if (massRampScale > 0.15) {
            const rampBoost = Math.max(9.0, this.prevSlopeRate * 0.82 + this.speed * 0.11) * massRampScale;
            this.vel.y = Math.min(18.0, rampBoost);
            this.grounded = false; this.suspensionVel = 3.2 * massRampScale;
          } else {
            this.vel.y = Math.max(0, Math.min(12.0, slopeRise * 0.6));
            this.grounded = true;
          }
        } else if (this.grounded && tankMass < 1.1 && ((slopeRise < -10.0 && this.speed > 22) || (currentMapId === 'desert_dunes' && this.prevSlopeRate > 5.0 && slopeRise < -3.5 && this.speed > 19))) {
          const launchBoost = currentMapId === 'desert_dunes' ? Math.max(9.2, Math.max(-slopeRise, this.prevSlopeRate) * 0.78) : Math.max(7.2, -slopeRise * 0.52);
          this.vel.y = Math.min(16.2, launchBoost);
          this.grounded = false; this.suspensionVel = 3.2;
        } else {
          this.vel.y = Math.max(0, Math.min(16.8, slopeRise * 0.72));
          this.grounded = true;
        }
      } else {
        this.grounded = false;
      }
    }

    const colPad = Math.max(1.55, (lo.hitRadius || 2.2) * 0.68);
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i], dx = this.pos.x - o.x, dz = this.pos.z - o.z, md = o.radius + colPad, dSq = dx * dx + dz * dz;
      if (dSq < md * md && dSq > 0.0001) {
        const d = Math.sqrt(dSq), nx = dx / d, nz = dz / d;
        this.pos.x = o.x + nx * md; this.pos.z = o.z + nz * md;
        const vn = this.vel.x * nx + this.vel.z * nz;
        if (vn < 0) { this.vel.x -= vn * nx; this.vel.z -= vn * nz; }
        this.speed *= 0.78;
      }
    }
    for (let i = 0; i < boxObstacles.length; i++) {
      const b = boxObstacles[i], dx = this.pos.x - b.x, dz = this.pos.z - b.z;
      const ox = b.hw + colPad - Math.abs(dx), oz = b.hd + colPad - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) { this.pos.x += (dx >= 0 ? ox : -ox); this.vel.x *= -0.2; }
        else { this.pos.z += (dz >= 0 ? oz : -oz); this.vel.z *= -0.2; }
        this.speed *= 0.72;
      }
    }
    // Intact destructible walls block movement until blasted open (tactical cover props shatter under heavy/fast tanks!)
    for (let i = 0; i < destructibles.length; i++) {
      const w = destructibles[i];
      if (!w.intact) continue;
      const dx = this.pos.x - w.x, dz = this.pos.z - w.z;
      const ox = w.hw + colPad - Math.abs(dx), oz = w.hd + colPad - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (w.smashableByTank && (this.overdriveTimer > 0 || ((lo.mass || 1.0) >= 1.45 && Math.abs(this.speed) > 10) || Math.abs(this.speed) > 22)) {
          if (typeof damageDestructible === 'function') damageDestructible(w, 999, this);
          this.speed *= 0.88;
          if (this.isPlayer && typeof addCameraShake === 'function') addCameraShake(0.26);
          continue;
        }
        if (ox < oz) { this.pos.x += (dx >= 0 ? ox : -ox); this.vel.x *= -0.2; }
        else { this.pos.z += (dz >= 0 ? oz : -oz); this.vel.z *= -0.2; }
        this.speed *= 0.72;
      }
    }

    if (Math.abs(throttle) > 0.2) {
      if (Math.hypot(this.pos.x - this.lastAnchorPos.x, this.pos.z - this.lastAnchorPos.z) < 1.2) {
        this.stuckTimer += dt;
        if (this.stuckTimer > 1.5) this.resetPosition();
      } else { this.stuckTimer = 0; this.lastAnchorPos.set(this.pos.x, 0, this.pos.z); }
    } else { this.stuckTimer = 0; this.lastAnchorPos.set(this.pos.x, 0, this.pos.z); }

    const edgeR = currentMapId === 'iron_rail' ? 142 : (currentMapId === 'metro_city' ? 160 : BOWL_EDGE_RADIUS);
    const rad = Math.hypot(this.pos.x, this.pos.z);
    if (rad > edgeR) {
      const nx = this.pos.x / rad, nz = this.pos.z / rad;
      this.pos.x = nx * edgeR; this.pos.z = nz * edgeR;
      this.vel.x -= nx * 18; this.vel.z -= nz * 18; this.speed *= 0.65;
    }

    const norm = getTerrainNormal(this.pos.x, this.pos.z, _atvNorm);
    const sideTilt = Math.abs(norm.dot(_atvRv.set(Math.cos(this.heading), 0, -Math.sin(this.heading))));
    const lateralLoad = (Math.abs(this.speed) / Math.max(1, maxSpeed)) * Math.abs(steer) * (effectiveDrift ? 1.18 : 0.78) + sideTilt * (Math.abs(this.speed) / 44) * 0.55;
    const crestRate = Math.max(0, this.prevSlopeRate - slopeRise);
    this.prevSlopeRate = slopeRise;
    const crestLoad = (this.speed > 30 && crestRate > 24 && Math.abs(steer) > 0.3) ? 0.52 : 0;
    const tol = (this.isPlayer ? 1.05 : diff.tipToleranceMult) * (lo.tipResist || 1.0);
    const targetRisk = Math.min(1.2, (lateralLoad * 0.85 + crestLoad) / tol);
    this.stabilityRisk += (targetRisk - this.stabilityRisk) * Math.min(1, dt * 4.2);
    if (!lo.hover && this.stabilityRisk >= 1.0 && Math.abs(this.speed) > 22) this.triggerTipOver(steer >= 0 ? -1 : 1);

    this.updateVisuals(dt);
  }
}

function assignBallCarrier(atv, isSteal) {
  ballCarrier = atv; stealImmunityTimer = STEAL_IMMUNITY_DURATION;
  if (atv.isPlayer) { if (isSteal) sound.playSteal(); else sound.playPickup(); }
  else if (isSteal) sound.playBounce(8);
}

function dropBallFromCarrier(carrier, tippedOut) {
  ballCarrier = null; redBall.pickupCooldown = 0.85;
  const ang = carrier.heading + (Math.random() - 0.5) * 1.4, spd = tippedOut ? 20 : 15;
  redBall.pos.set(carrier.pos.x + Math.sin(ang) * 3.2, carrier.pos.y + 3.6, carrier.pos.z + Math.cos(ang) * 3.2);
  redBall.vel.set(carrier.vel.x * 0.5 + Math.sin(ang) * spd, tippedOut ? 19 : 14, carrier.vel.z * 0.5 + Math.cos(ang) * spd);
  sound.playBounce(14);
}

function updateBallAndCollisions(dt) {
  if (stealImmunityTimer > 0) stealImmunityTimer = Math.max(0, stealImmunityTimer - dt);
  if (redBall.pickupCooldown > 0) redBall.pickupCooldown = Math.max(0, redBall.pickupCooldown - dt);

  const isAuth = (!mp.active || mp.isHost);

  // If any carrier (including a remote non-host rider) is overturned, eject the ball immediately
  if (isAuth && ballCarrier && ballCarrier.tipped) {
    dropBallFromCarrier(ballCarrier, true);
    if (mp.active) sendP2PTick();
  }

  if (ballCarrier) {
    if (matchActive && isAuth) ballCarrier.holdTime += dt;
    const isPlayerC = ballCarrier.isPlayer;
    redBall.group.scale.lerp(new THREE.Vector3(CARRIED_BALL_SCALE, CARRIED_BALL_SCALE, CARRIED_BALL_SCALE), Math.min(1, dt * 16));
    redBall.beacon.visible = false;
    redBall.mesh.material.transparent = isPlayerC;
    redBall.mesh.material.opacity = isPlayerC ? 0.72 : 1.0;
    const tp = new THREE.Vector3(
      ballCarrier.pos.x - Math.sin(ballCarrier.heading) * 1.15,
      ballCarrier.pos.y + 1.85 + (ballCarrier.suspensionBounce || 0) + Math.sin(performance.now() * 0.008) * 0.1,
      ballCarrier.pos.z - Math.cos(ballCarrier.heading) * 1.15
    );
    if (redBall.pos.distanceTo(tp) < 1.2) {
      redBall.pos.copy(tp);
    } else {
      redBall.pos.lerp(tp, Math.min(1, dt * 26));
    }
    redBall.vel.copy(ballCarrier.vel);
    redBall.mesh.rotation.y += dt * 3.2; redBall.mesh.rotation.x += dt * 1.8;

    if (isAuth) {
      for (let i = 0; i < atvs.length; i++) {
        const o = atvs[i];
        if (o === ballCarrier || o.tipped) continue;
        const d = o.pos.distanceTo(ballCarrier.pos);
        const hitDist = o.isRemote ? 4.4 : 3.4;
        if (d < hitDist) {
          const px = (ballCarrier.pos.x - o.pos.x) / Math.max(0.01, d), pz = (ballCarrier.pos.z - o.pos.z) / Math.max(0.01, d);
          ballCarrier.vel.x += px * 14; ballCarrier.vel.z += pz * 14; o.vel.x -= px * 12; o.vel.z -= pz * 12;
          if (stealImmunityTimer <= 0) { assignBallCarrier(o, true); break; }
        }
      }
    } else if (playerATV && !playerATV.tipped && ballCarrier !== playerATV && stealImmunityTimer <= 0) {
      if (playerATV.pos.distanceTo(ballCarrier.pos) < 4.4) {
        sendCaptureClaim('steal');
      }
    }
  } else {
    redBall.group.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 16));
    redBall.beacon.visible = true; redBall.mesh.material.transparent = false; redBall.mesh.material.opacity = 1.0;

    redBall.vel.y -= GRAVITY * 0.72 * dt;
    redBall.pos.addScaledVector(redBall.vel, dt);
    redBall.mesh.rotation.x += redBall.vel.z * 0.25 * dt; redBall.mesh.rotation.z -= redBall.vel.x * 0.25 * dt;

    const gy = getTerrainHeight(redBall.pos.x, redBall.pos.z);
    if (redBall.pos.y - BALL_RADIUS <= gy) {
      redBall.pos.y = gy + BALL_RADIUS;
      const n = getTerrainNormal(redBall.pos.x, redBall.pos.z, new THREE.Vector3());
      const vn = redBall.vel.dot(n);
      if (vn < -1.4) {
        const bm = currentMapId === 'desert_dunes' ? 1.91 : 1.86;
        redBall.vel.addScaledVector(n, -bm * vn);
        redBall.vel.x *= 0.985; redBall.vel.z *= 0.985;
        if (Math.abs(vn) > 4.5) sound.playBounce(Math.abs(vn));
      } else {
        const hs = Math.hypot(redBall.vel.x, redBall.vel.z);
        if (hs > 8.5 && n.y < 0.975) { redBall.vel.y = Math.min(11, 5.2 + hs * 0.18); sound.playBounce(7); }
        else redBall.vel.y = 0;
        const onIce = isOnIce(redBall.pos.x, redBall.pos.z, redBall.pos.y - BALL_RADIUS);
        const rDrag = onIce ? 0.08 : (currentMapId === 'desert_dunes' ? 0.15 : 0.22);
        redBall.vel.x += n.x * 20 * dt; redBall.vel.z += n.z * 20 * dt;
        redBall.vel.x *= Math.exp(-rDrag * dt); redBall.vel.z *= Math.exp(-rDrag * dt);
      }
    }

    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i], dx = redBall.pos.x - o.x, dz = redBall.pos.z - o.z, md = o.radius + BALL_RADIUS, d = Math.hypot(dx, dz);
      if (d < md && d > 0.001) {
        const nx = dx / d, nz = dz / d;
        redBall.pos.x = o.x + nx * md; redBall.pos.z = o.z + nz * md;
        const vn = redBall.vel.x * nx + redBall.vel.z * nz;
        if (vn < 0) { redBall.vel.x -= 1.88 * vn * nx; redBall.vel.z -= 1.88 * vn * nz; }
      }
    }
    for (let i = 0; i < boxObstacles.length; i++) {
      const b = boxObstacles[i], dx = redBall.pos.x - b.x, dz = redBall.pos.z - b.z;
      const ox = b.hw + BALL_RADIUS - Math.abs(dx), oz = b.hd + BALL_RADIUS - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) { redBall.pos.x += (dx >= 0 ? ox : -ox); redBall.vel.x *= -0.88; }
        else { redBall.pos.z += (dz >= 0 ? oz : -oz); redBall.vel.z *= -0.88; }
      }
    }
    const rad = Math.hypot(redBall.pos.x, redBall.pos.z);
    if (rad > BOWL_EDGE_RADIUS - BALL_RADIUS) {
      const nx = redBall.pos.x / rad, nz = redBall.pos.z / rad;
      redBall.pos.x = nx * (BOWL_EDGE_RADIUS - BALL_RADIUS); redBall.pos.z = nz * (BOWL_EDGE_RADIUS - BALL_RADIUS);
      redBall.vel.x -= nx * 24; redBall.vel.z -= nz * 24;
    }

    if (isAuth && redBall.pickupCooldown <= 0) {
      for (let i = 0; i < atvs.length; i++) {
        const a = atvs[i]; if (a.tipped) continue;
        const pickR = a.isRemote ? (BALL_RADIUS + 3.4) : (BALL_RADIUS + 2.3);
        if (Math.hypot(a.pos.x - redBall.pos.x, a.pos.z - redBall.pos.z) < pickR && Math.abs((a.pos.y + 1.5) - redBall.pos.y) < 5.0) {
          assignBallCarrier(a, false); break;
        }
      }
    } else if (!isAuth && playerATV && !playerATV.tipped && redBall.pickupCooldown <= 0) {
      if (Math.hypot(playerATV.pos.x - redBall.pos.x, playerATV.pos.z - redBall.pos.z) < BALL_RADIUS + 3.0 && Math.abs((playerATV.pos.y + 1.5) - redBall.pos.y) < 5.2) {
        sendCaptureClaim('pickup');
      }
    }
  }

  redBall.group.position.copy(redBall.pos);
  const gb = getTerrainHeight(redBall.pos.x, redBall.pos.z);
  redBall.shadow.position.set(redBall.pos.x, gb + 0.08, redBall.pos.z);
  redBall.shadow.scale.setScalar(Math.max(0.35, 1 - Math.max(0, redBall.pos.y - gb) * 0.025));
}

function bakeMinimapTerrain() {
  minimapBgCanvas = document.createElement('canvas'); minimapBgCanvas.width = 160; minimapBgCanvas.height = 160;
  const ctx = minimapBgCanvas.getContext('2d'), img = ctx.createImageData(160, 160);
  for (let py = 0; py < 160; py++) {
    for (let px = 0; px < 160; px++) {
      const wx = ((px / 160) - 0.5) * ARENA_SIZE, wz = ((py / 160) - 0.5) * ARENA_SIZE;
      const h = getBaseTerrainHeight(wx, wz), dist = Math.hypot(wx, wz), trail = getTrailFactor(wx, wz);
      let r = 24 + h * 1.4, g = 62 + h * 2.1, b = 34 + h * 1.1;
      if (currentMapId === 'steel_mill') {
        r = 52; g = 60; b = 74;
        if (typeof getSteelMillLavaFactor === 'function' && getSteelMillLavaFactor(wx, wz) > 0.35) { r = 235; g = 88; b = 12; }
        else if (Math.abs(wx) < 16 || Math.abs(wz) < 16) { r = 74; g = 84; b = 98; }
      } else if (currentMapId === 'metro_city') {
        r = 36; g = 42; b = 54;
        if (Math.abs(wx) < 24 && Math.abs(wz) < 24) { r = 40; g = 104; b = 48; }
        else if (Math.abs(wx) < 12 || Math.abs(wz) < 12 || Math.abs(Math.abs(wx) - 72) < 11 || Math.abs(Math.abs(wz) - 72) < 11) {
          r = 56; g = 64; b = 78;
        }
      } else if (currentMapId === 'desert_dunes') {
        const db = getDesertDuneBoost(wx, wz);
        const od = Math.hypot((wx - DESERT_OASIS.x) / DESERT_OASIS.rx, (wz - DESERT_OASIS.z) / DESERT_OASIS.rz);
        r = 168 + h * 1.6 + db * 4.5; g = 118 + h * 1.3 + db * 4.0; b = 62 + h * 0.8 + db * 2.0;
        if (od < 1.02) { r = 36; g = 178; b = 182; }
        else if (od < 1.30) { r = 68; g = 132; b = 62; }
        else if (trail > 0.3) { r = 142; g = 92; b = 46; }
      }
      else if (currentMapId === 'frozen_basin') {
        r = 175 + h * 1.2; g = 192 + h * 1.1; b = 212 + h * 0.9;
        if (h <= ICE_LEVEL_Y + 0.18 && getIceLakeFactor(wx, wz) > 0.65) { r = 92; g = 188; b = 236; }
        else if (trail > 0.3) { r = 138; g = 158; b = 180; }
      } else if (currentMapId === 'timber_creek') {
        r = 18 + h * 1.1; g = 54 + h * 1.6; b = 26 + h * 0.9;
        if (h < CREEK_WATER_Y) { r = 22; g = 132; b = 196; }
        else if (h < CREEK_WATER_Y + 0.65) { r = 104; g = 92; b = 68; }
        else if (trail > 0.3) { r = 84; g = 68; b = 46; }
      } else if (trail > 0.3) { r = 92; g = 76; b = 54; }
      if (dist > BOWL_START_RADIUS) { r += 28; g += 28; b += 32; }
      const idx = (py * 160 + px) * 4;
      img.data[idx] = Math.max(0, Math.min(255, r)); img.data[idx + 1] = Math.max(0, Math.min(255, g)); img.data[idx + 2] = Math.max(0, Math.min(255, b)); img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const toM = (w) => 80 + (w / ARENA_HALF) * 72;
  bridges.forEach((br) => { ctx.fillStyle = '#c28146'; ctx.fillRect(toM(br.x) - 3, toM(br.z) - 8, 6, 16); });
  boxObstacles.forEach((bo) => {
    if (currentMapId === 'metro_city') {
      const bw = Math.max(4, (bo.hw * 2 / ARENA_HALF) * 72);
      const bd = Math.max(4, (bo.hd * 2 / ARENA_HALF) * 72);
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      ctx.fillRect(toM(bo.x) - bw * 0.5, toM(bo.z) - bd * 0.5, bw, bd);
      ctx.strokeRect(toM(bo.x) - bw * 0.5, toM(bo.z) - bd * 0.5, bw, bd);
    } else {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(toM(bo.x) - 4, toM(bo.z) - 3, 8, 6);
    }
  });
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(80, 80, 38, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(80, 80, 68, 0, Math.PI * 2); ctx.stroke();
}

function renderMinimap() {
  if (minimapHidden) return;
  const c = document.getElementById('minimap-canvas'); if (!c) return;
  const ctx = c.getContext('2d'), half = c.width / 2;
  ctx.clearRect(0, 0, c.width, c.height);
  if (minimapBgCanvas) ctx.drawImage(minimapBgCanvas, 0, 0, c.width, c.height);
  const toX = (w) => half + (w / ARENA_HALF) * (half - 8), toY = (w) => half + (w / ARENA_HALF) * (half - 8);
  if (currentMapId === 'iron_rail' && ironRailTrain) {
    for (let i = 0; i < ironRailTrain.cars.length; i++) {
      const car = ironRailTrain.cars[i];
      ctx.fillStyle = i === 0 ? '#facc15' : '#f97316';
      ctx.beginPath();
      ctx.arc(toX(car.x), toY(car.z), i === 0 ? 3.5 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Intact destructible walls (slate/amber bars)
  for (let i = 0; i < destructibles.length; i++) {
    const w = destructibles[i];
    if (!w.intact) continue;
    ctx.fillStyle = '#94a3b8';
    const mw = Math.max(2, (w.hw * 2 / ARENA_HALF) * (half - 8));
    const md = Math.max(2, (w.hd * 2 / ARENA_HALF) * (half - 8));
    ctx.fillRect(toX(w.x) - mw * 0.5, toY(w.z) - md * 0.5, mw, md);
  }
  // Armed proximity mines
  for (let i = 0; i < mines.length; i++) {
    const m = mines[i];
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath(); ctx.arc(toX(m.x), toY(m.z), 2.1, 0, Math.PI * 2); ctx.fill();
  }
  // Intact explosive barrels (tiny crimson dots)
  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (!b.intact) continue;
    ctx.fillStyle = 'rgba(239,68,68,0.75)';
    ctx.fillRect(toX(b.x) - 1.2, toY(b.z) - 1.2, 2.4, 2.4);
  }
  // Contested WDL Repair Pit-Stop Bays
  for (let i = 0; i < repairBays.length; i++) {
    const bay = repairBays[i];
    const bx = toX(bay.x), by = toY(bay.z);
    const ready = bay.cooldown <= 0 && bay.charge > 0;
    ctx.fillStyle = ready ? 'rgba(34, 197, 94, 0.28)' : 'rgba(100, 116, 139, 0.25)';
    ctx.beginPath(); ctx.arc(bx, by, 5.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ready ? '#22c55e' : '#64748b';
    ctx.fillRect(bx - 3.5, by - 1.2, 7, 2.4);
    ctx.fillRect(bx - 1.2, by - 3.5, 2.4, 7);
  }
  // Nitro Overcharge Boost Strips
  for (let i = 0; i < boostPads.length; i++) {
    const bp = boostPads[i];
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath(); ctx.arc(toX(bp.x), toY(bp.z), 3.0, 0, Math.PI * 2); ctx.fill();
  }
  // Active arena pickups
  for (let i = 0; i < pickups.length; i++) {
    const pk = pickups[i];
    if (!pk.active) continue;
    const px = toX(pk.x), py = toY(pk.z);
    if (pk.type === 'overcharge') {
      const pulseR = 4.6 + 1.2 * Math.sin((gfxElapsedTime || 0) * 6);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, pulseR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = pk.hex || '#22c55e';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  // KOTH Broadcast Zone or CTF Team Bases & Flags on minimap
  if (modeState.type === 'koth' && modeState.koth.mesh) {
    const k = modeState.koth;
    const kr = Math.max(6, (k.radius / ARENA_HALF) * (half - 8));
    ctx.fillStyle = k.contested ? 'rgba(239, 68, 68, 0.28)' : 'rgba(250, 204, 21, 0.25)';
    ctx.strokeStyle = k.contested ? '#ef4444' : '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(toX(k.x), toY(k.z), kr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (modeState.type === 'ctf') {
    ['blue', 'red'].forEach((tm) => {
      const base = modeState.ctf.bases[tm];
      const fl = modeState.ctf.flags[tm];
      const col = tm === 'blue' ? '#38bdf8' : '#ef4444';
      ctx.strokeStyle = col; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(toX(base.x), toY(base.z), 5.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = col;
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = fl.atBase ? 1 : 2;
      ctx.beginPath(); ctx.arc(toX(fl.x), toY(fl.z), fl.atBase ? 3.5 : 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
  }
  // Alive uncloaked vehicles
  for (let i = 0; i < atvs.length; i++) {
    const a = atvs[i];
    if (!a.alive || a.respawnTimer > 0) continue;
    if (a.cloakTimer > 0 && !a.isPlayer) continue;
    ctx.save(); ctx.translate(toX(a.pos.x), toY(a.pos.z)); ctx.rotate(-a.heading);
    if (a.isPlayer) {
      ctx.fillStyle = a.cloakTimer > 0 ? '#c084fc' : '#38bdf8'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(-4.5, -5); ctx.lineTo(0, -2.5); ctx.lineTo(4.5, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = a.color; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
}

function formatSec(sec) { const s = Math.max(0, Math.ceil(sec)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }

function updateHUD() {
  const tEl = document.getElementById('hud-timer'); tEl.textContent = formatSec(timeRemaining);
  tEl.classList.toggle('text-red-400', timeRemaining <= 15);

  const aliveCount = atvs.filter((a) => a.alive).length;
  const bEl = document.getElementById('status-banner');
  if (playerATV && !playerATV.alive) {
    bEl.textContent = 'ELIMINATED — SPECTATING';
    bEl.className = 'font-arcade text-xs sm:text-sm font-bold uppercase px-2.5 py-0.5 rounded-xl bg-red-600/35 border border-red-400/60 text-red-200 whitespace-nowrap';
  } else if (playerATV && playerATV.respawnTimer > 0) {
    bEl.textContent = `RESPAWNING IN ${playerATV.respawnTimer.toFixed(1)}s`;
    bEl.className = 'font-arcade text-xs sm:text-sm font-bold uppercase px-2.5 py-0.5 rounded-xl bg-amber-500/25 border border-amber-400/50 text-amber-200 whitespace-nowrap';
  } else if (modeState.type === 'koth') {
    const k = modeState.koth;
    const pPts = playerATV ? Math.floor(playerATV.modeScore || 0) : 0;
    if (k.contested) {
      bEl.textContent = `ZONE CONTESTED! (${pPts}/${k.targetScore})`;
      bEl.className = 'font-arcade text-xs sm:text-sm font-bold uppercase px-2.5 py-0.5 rounded-xl bg-red-600/35 border border-red-400/60 text-red-200 whitespace-nowrap';
    } else if (playerATV && k.holderId === playerATV.id) {
      bEl.textContent = `👑 HOLDING ZONE ${pPts}/${k.targetScore}`;
      bEl.className = 'font-arcade text-xs sm:text-sm font-bold uppercase px-2.5 py-0.5 rounded-xl bg-amber-500/30 border border-amber-300/70 text-amber-200 whitespace-nowrap';
    } else {
      bEl.textContent = `HILL: ${pPts}/${k.targetScore} PTS`;
      bEl.className = 'font-arcade text-xs sm:text-sm font-bold uppercase px-2.5 py-0.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 whitespace-nowrap';
    }
  } else if (modeState.type === 'ctf') {
    const bSc = modeState.ctf.scores.blue, rSc = modeState.ctf.scores.red;
    const holdingFlag = playerATV && (modeState.ctf.flags.red.carrierId === playerATV.id || modeState.ctf.flags.blue.carrierId === playerATV.id);
    if (holdingFlag) {
      bEl.textContent = `🚩 RETURN FLAG! (${bSc}-${rSc})`;
      bEl.className = 'font-arcade text-xs sm:text-sm font-bold uppercase px-2.5 py-0.5 rounded-xl bg-amber-500/35 border border-amber-300/70 text-amber-200 whitespace-nowrap';
    } else {
      bEl.textContent = `BLUE ${bSc} — ${rSc} RED`;
      bEl.className = 'font-arcade text-xs sm:text-sm font-bold uppercase px-2.5 py-0.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 whitespace-nowrap';
    }
  } else {
    bEl.textContent = `${aliveCount} TANKS ALIVE`;
    bEl.className = 'font-arcade text-xs sm:text-sm font-bold uppercase px-2.5 py-0.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 whitespace-nowrap';
  }

  // Spawn / Armor Shield / Cloak bar
  const sw = document.getElementById('immunity-wrap');
  if (playerATV && playerATV.alive && playerATV.respawnTimer <= 0 && (playerATV.spawnShieldTimer > 0 || playerATV.shieldBoostTimer > 0 || playerATV.cloakTimer > 0)) {
    const isCloak = playerATV.cloakTimer > 0;
    const isSpawn = !isCloak && playerATV.spawnShieldTimer > 0;
    const rem = isCloak ? playerATV.cloakTimer : (isSpawn ? playerATV.spawnShieldTimer : playerATV.shieldBoostTimer);
    const maxT = isCloak ? 4.5 : (isSpawn ? SPAWN_SHIELD_DURATION : 6.5);
    sw.classList.remove('hidden');
    const lbl = document.getElementById('immunity-label');
    if (lbl) lbl.textContent = isCloak ? 'Stealth Cloak' : (isSpawn ? 'Spawn Shield' : 'Armor Shield');
    document.getElementById('immunity-bar').style.width = `${Math.min(100, (rem / maxT) * 100)}%`;
    document.getElementById('immunity-text').textContent = `${rem.toFixed(1)}s`;
  } else sw.classList.add('hidden');

  document.getElementById('tipped-banner').classList.toggle('hidden', !(playerATV && playerATV.alive && playerATV.respawnTimer <= 0 && playerATV.tipped));

  const nb = document.getElementById('hud-net-badge');
  if (mp.active) {
    nb.classList.remove('hidden');
    nb.textContent = mp.usingP2P ? '⚡ P2P' : '🌐 HTTP';
    nb.className = mp.usingP2P ? 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300' : 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200';
  } else nb.classList.add('hidden');

  if (playerATV) {
    const mph = Math.round(Math.abs(playerATV.speed) * 1.45);
    document.getElementById('hud-speed').textContent = mph;
    document.getElementById('hud-drift-badge').classList.toggle('hidden', !((keys['ShiftLeft'] || keys['ShiftRight'] || touchInput.drift) && mph > 15 && !playerATV.tipped));
    document.getElementById('hud-water-badge').classList.toggle('hidden', !isInWater(playerATV.pos.x, playerATV.pos.z, playerATV.pos.y));
    document.getElementById('hud-ice-badge').classList.toggle('hidden', !isOnIce(playerATV.pos.x, playerATV.pos.z, playerATV.pos.y));

    const hpPct = Math.max(0, Math.min(100, Math.round((playerATV.hp / (playerATV.maxHp || MAX_HP)) * 100)));
    const hpBar = document.getElementById('hud-hp-bar');
    const hpArc = document.getElementById('hud-hp-arc');
    const hpVal = document.getElementById('hud-hp-text');
    if (hpBar) {
      hpBar.style.width = `${hpPct}%`;
      hpBar.className = `h-full transition-all duration-100 ${hpPct > 55 ? 'bg-gradient-to-r from-emerald-500 to-green-400' : (hpPct > 25 ? 'bg-gradient-to-r from-amber-500 to-yellow-400' : 'bg-gradient-to-r from-red-600 to-rose-400')}`;
    }
    if (hpArc) {
      hpArc.setAttribute('stroke-dashoffset', String(Math.round(138 * (1 - hpPct / 100))));
    }
    if (hpVal) hpVal.textContent = `${Math.round(playerATV.hp)}/${playerATV.maxHp || MAX_HP}`;

    const livesEl = document.getElementById('hud-lives-text');
    if (livesEl) {
      if (modeState.type !== 'deathmatch') {
        livesEl.textContent = modeState.type === 'ctf' ? `${(playerATV.team || 'blue').toUpperCase()} TEAM` : '∞ RESPAWN';
        livesEl.className = 'font-arcade text-xs font-bold text-sky-300 tracking-wider';
      } else {
        livesEl.textContent = playerATV.lives > 0 ? '♥'.repeat(Math.min(7, playerATV.lives)) : 'OUT';
        livesEl.className = playerATV.lives > 1 ? 'font-arcade text-sm font-bold text-rose-400 tracking-wider' : 'font-arcade text-sm font-bold text-red-500 tracking-wider';
      }
    }
    const killsEl = document.getElementById('hud-kills-text');
    if (killsEl) killsEl.textContent = `${playerATV.kills} KILLS`;

    const wDef = (typeof getActiveWeaponDef === 'function') ? getActiveWeaponDef(playerATV) : WEAPON_DEFS.standard;
    const wEl = document.getElementById('hud-weapon-name');
    const aEl = document.getElementById('hud-weapon-ammo');
    const rBar = document.getElementById('hud-reload-bar');
    if (wEl) {
      wEl.textContent = wDef.name;
      wEl.className = playerATV.weaponType === 'standard' ? 'font-arcade text-xs font-bold uppercase text-amber-200' : 'font-arcade text-xs font-bold uppercase text-fuchsia-300';
    }
    if (aEl) aEl.textContent = playerATV.weaponType === 'standard' ? '∞' : `x${playerATV.weaponAmmo}`;
    if (rBar) {
      const ready = playerATV.fireCooldown <= 0 ? 100 : Math.max(5, Math.round((1 - playerATV.fireCooldown / wDef.cooldown) * 100));
      rBar.style.width = `${ready}%`;
    }

    // Utility Ability readiness
    const uNameEl = document.getElementById('hud-util-name');
    const uBarEl = document.getElementById('hud-util-bar');
    if (uNameEl && uBarEl) {
      const uType = (playerATV.loadout && playerATV.loadout.utilityType) || 'none';
      const uInfo = (TANK_MODS && TANK_MODS.utility[uType]) || { label: 'None (Stock)' };
      if (uType === 'none') {
        uNameEl.textContent = 'NO UTILITY (STOCK)';
        uBarEl.style.width = '0%';
      } else if (uType === 'armor') {
        uNameEl.textContent = 'PASSIVE: REACTIVE ARMOR';
        uBarEl.style.width = '100%';
      } else {
        const maxCd = uType === 'mines' ? 7.0 : (uType === 'cloak' ? 14.0 : 10.5);
        const ready = playerATV.utilityCooldown <= 0;
        uNameEl.textContent = ready ? `[X] ${uInfo.label.toUpperCase()} READY` : `${uInfo.label.toUpperCase()} (${playerATV.utilityCooldown.toFixed(1)}s)`;
        uBarEl.style.width = ready ? '100%' : `${Math.max(4, Math.round((1 - playerATV.utilityCooldown / maxCd) * 100))}%`;
      }
    }
  }

  const sorted = [...atvs].sort((a, b) => {
    if (modeState.type === 'koth') return ((b.modeScore || 0) - (a.modeScore || 0)) || (b.kills - a.kills);
    if (modeState.type === 'ctf') return ((b.modeScore || 0) - (a.modeScore || 0)) || (b.kills - a.kills);
    return (b.alive - a.alive) || (b.lives - a.lives) || (b.kills - a.kills) || (b.hp - a.hp);
  });
  document.getElementById('leaderboard-list').innerHTML = sorted.map((a, idx) => `
    <div class="flex items-center justify-between px-2 py-0.5 rounded-lg ${!a.alive ? 'bg-slate-900/40 opacity-45' : (a.isPlayer ? 'bg-sky-500/20 border border-sky-400/40' : 'bg-white/5')}">
      <div class="flex items-center gap-1.5 truncate">
        <span class="font-arcade font-bold text-slate-400 w-3">${idx + 1}.</span>
        <span class="w-2 h-2 rounded-full shrink-0" style="background:${a.color}"></span>
        <span class="font-semibold truncate ${a.isPlayer ? 'text-sky-300' : 'text-slate-100'}">${a.name}</span>
      </div>
      <div class="flex items-center gap-1.5 ml-1.5 shrink-0 font-arcade text-[11px] font-bold">
        ${modeState.type === 'koth'
          ? `<span class="text-amber-300">${Math.floor(a.modeScore || 0)}P</span><span class="text-slate-400">${a.kills}K</span>`
          : (modeState.type === 'ctf'
            ? `<span class="${a.team === 'blue' ? 'text-sky-300' : 'text-red-400'}">${(a.team || '').toUpperCase()}</span><span class="text-amber-300">${a.kills}K</span>`
            : `<span class="text-amber-300">${a.kills}K</span><span class="${a.alive ? 'text-rose-400' : 'text-slate-500'}">${a.alive ? '♥' + a.lives : 'OUT'}</span>`)}
      </div>
    </div>`).join('');
}
