'use strict';

// Desert Dunes arena: dunes, sandstone mesas, oasis, palms, and cacti

let cachedDesertSandTex = null;
function getDesertSandTexture() {
  if (cachedDesertSandTex) return cachedDesertSandTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ebe2d0'; ctx.fillRect(0, 0, 256, 256);
  let s = 3319;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  // Soft wind-blown sand ripples (seamless horizontal waves)
  for (let y = 0; y < 256; y += 8) {
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const wy = y + Math.sin((x / 256) * Math.PI * 2) * 3.5;
      if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
    }
    ctx.strokeStyle = 'rgba(255,250,235,0.42)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const wy = y + 3.5 + Math.sin((x / 256) * Math.PI * 2) * 3.5;
      if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
    }
    ctx.strokeStyle = 'rgba(182,146,104,0.28)'; ctx.lineWidth = 2.5; ctx.stroke();
  }
  // Fine sand grain speckle
  for (let i = 0; i < 2200; i++) {
    const v = Math.floor(205 + r() * 48);
    ctx.fillStyle = `rgba(${v},${Math.max(180, v - 10)},${Math.max(150, v - 28)},0.45)`;
    ctx.fillRect(r() * 256, r() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(58, 58);
  cachedDesertSandTex = tex;
  return tex;
}

let cachedSandstoneTex = null;
function getSandstoneTexture() {
  if (cachedSandstoneTex) return cachedSandstoneTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b45a33'; ctx.fillRect(0, 0, 256, 256);
  let s = 4421;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  // Horizontal sedimentary red-rock strata bands
  const bands = ['#c86b3c', '#9e4422', '#d98a52', '#8a391c', '#bc5d32', '#cf7b46', '#7d341a', '#b5542c'];
  let y = 0;
  while (y < 256) {
    const bh = 8 + r() * 20;
    ctx.fillStyle = bands[Math.floor(r() * bands.length)];
    ctx.fillRect(0, y, 256, bh);
    ctx.fillStyle = 'rgba(58,20,10,0.28)';
    ctx.fillRect(0, y + bh - 2, 256, 2);
    y += bh;
  }
  // Subtle weathered vertical fissures & grit
  for (let i = 0; i < 45; i++) {
    const fx = r() * 256, fy = r() * 256, fh = 16 + r() * 54;
    ctx.fillStyle = 'rgba(52,18,8,0.22)';
    ctx.fillRect(fx, fy, 1.5 + r() * 2, fh);
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(245,190,140,0.14)' : 'rgba(65,24,10,0.16)';
    ctx.fillRect(r() * 256, r() * 256, 3 + r() * 5, 2 + r() * 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  cachedSandstoneTex = tex;
  return tex;
}

let cachedDesertSkyTex = null;
function getDesertSkyTexture() {
  if (cachedDesertSkyTex) return cachedDesertSkyTex;
  const c = document.createElement('canvas'); c.width = 32; c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1e5aa8');
  grad.addColorStop(0.28, '#4e91d4');
  grad.addColorStop(0.46, '#c7b8a8');
  grad.addColorStop(0.54, '#f5c78e');
  grad.addColorStop(0.62, '#e8a86b');
  grad.addColorStop(1.0, '#b56e3d');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 32, 256);
  cachedDesertSkyTex = new THREE.CanvasTexture(c);
  return cachedDesertSkyTex;
}

function buildDesertDunesSky() {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(960, 24, 16),
    new THREE.MeshBasicMaterial({ map: getDesertSkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false })
  );
  worldGroup.add(dome);

  const sunDir = new THREE.Vector3(110, 145, 85).normalize();
  const sunPos = sunDir.clone().multiplyScalar(820);
  const sunCanvas = document.createElement('canvas'); sunCanvas.width = 128; sunCanvas.height = 128;
  const sctx = sunCanvas.getContext('2d');
  const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  sg.addColorStop(0.0, 'rgba(255,252,225,1.0)');
  sg.addColorStop(0.30, 'rgba(255,234,170,0.92)');
  sg.addColorStop(0.62, 'rgba(252,190,115,0.34)');
  sg.addColorStop(1.0, 'rgba(252,190,115,0.0)');
  sctx.fillStyle = sg; sctx.fillRect(0, 0, 128, 128);
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sunCanvas), transparent: true, fog: false, depthWrite: false }));
  sunSprite.position.copy(sunPos);
  sunSprite.scale.set(220, 220, 1);
  worldGroup.add(sunSprite);
}

let cachedPalmFrondTex = null;
function getPalmFrondTexture() {
  if (cachedPalmFrondTex) return cachedPalmFrondTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  // Central palm rib running from bottom center (128, 252) to top center (128, 10)
  ctx.strokeStyle = '#5c7a2e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(128, 252); ctx.lineTo(128, 14); ctx.stroke();
  // Slender feathery leaflets fanning outward on both sides
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    const y = 240 - t * 222;
    const span = Math.sin(Math.pow(t, 0.75) * Math.PI) * 112 + 12;
    const droop = (1 - t) * 14 + 8;
    const rCol = Math.floor(46 + t * 38);
    const gCol = Math.floor(110 + t * 52);
    const bCol = Math.floor(32 + t * 18);
    ctx.strokeStyle = `rgb(${rCol},${gCol},${bCol})`;
    ctx.lineWidth = 4.6 - t * 1.8;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(128 + side * span * 0.55, y - 10, 128 + side * span, y + droop);
      ctx.stroke();
    });
  }
  const tex = new THREE.CanvasTexture(c);
  cachedPalmFrondTex = tex;
  return tex;
}

let cachedCactusTex = null;
function getCactusTexture() {
  if (cachedCactusTex) return cachedCactusTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d6e3e'; ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 16) {
    ctx.fillStyle = '#3b874e'; ctx.fillRect(x + 2, 0, 7, 128);
    ctx.fillStyle = '#1d4c2a'; ctx.fillRect(x + 12, 0, 4, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  cachedCactusTex = tex;
  return tex;
}

let cachedDesertScrubTex = null;
function getDesertScrubTexture() {
  if (cachedDesertScrubTex) return cachedDesertScrubTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  let s = 8191;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 65; i++) {
    const ang = -Math.PI * 0.1 - r() * Math.PI * 0.8;
    const len = 26 + r() * 48;
    const bx = 64 + (r() - 0.5) * 28, by = 116;
    const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
    ctx.strokeStyle = r() > 0.4 ? '#6e7b47' : '#898d56';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = r() > 0.5 ? '#7c8a4f' : '#586939';
    ctx.beginPath(); ctx.arc(ex, ey, 4 + r() * 5, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  cachedDesertScrubTex = tex;
  return tex;
}

function buildDesertOasis(sandstoneMat) {
  const ox = DESERT_OASIS.x, oz = DESERT_OASIS.z, wy = DESERT_OASIS.waterY;
  const waterGeo = new THREE.CircleGeometry(1, 36);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = getGfx().waterShader
    ? createAnimatedWaterMaterial(0x2dd4bf, 0x0f766e, 0.84)
    : new THREE.MeshStandardMaterial({
        map: getCreekWaterTexture(),
        color: 0x2dd4bf,
        emissive: 0x0b4a54,
        emissiveIntensity: 0.42,
        roughness: 0.12,
        metalness: 0.22,
        transparent: true,
        opacity: 0.82
      });
  const pool = new THREE.Mesh(waterGeo, waterMat);
  pool.position.set(ox, wy, oz);
  pool.scale.set(DESERT_OASIS.rx * 1.06, 1, DESERT_OASIS.rz * 1.06);
  pool.receiveShadow = true;
  worldGroup.add(pool);

  // Ring of feathery Oasis Palm Trees + smooth sandstone shoreline boulders
  const trunkMat = new THREE.MeshLambertMaterial({ map: getPineBarkTexture(), color: 0xb8966e });
  const frondMat = new THREE.MeshLambertMaterial({
    map: getPalmFrondTexture(),
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    color: 0xffffff
  });
  const frondGeo = new THREE.PlaneGeometry(3.4, 5.4);
  frondGeo.translate(0, 2.7, 0);

  const palmAngles = [0.22, 0.72, 1.18, 1.75, 2.28, 2.86, 3.42, 3.98, 4.55, 5.12, 5.65, 6.02];
  palmAngles.forEach((ang, idx) => {
    const rDist = 1.06 + (idx % 3) * 0.11;
    const px = ox + Math.cos(ang) * DESERT_OASIS.rx * rDist;
    const pz = oz + Math.sin(ang) * DESERT_OASIS.rz * rDist;
    const py = getBaseTerrainHeight(px, pz);
    const sc = 0.88 + (idx % 4) * 0.14;
    const leanAngle = ang + Math.PI; // Lean gently inward over the water

    const pg = new THREE.Group();
    pg.position.set(px, py - 0.35, pz);
    // 5 curved trunk segments
    let curX = 0, curY = 0, curZ = 0;
    const segH = 1.85 * sc;
    for (let s = 0; s < 5; s++) {
      const bend = (s + 0.5) * 0.11;
      const rBot = (0.44 - s * 0.055) * sc, rTop = (0.38 - s * 0.052) * sc;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.14, 7), trunkMat);
      const dx = Math.cos(leanAngle) * Math.sin(bend) * segH;
      const dy = Math.cos(bend) * segH;
      const dz = Math.sin(leanAngle) * Math.sin(bend) * segH;
      seg.position.set(curX + dx * 0.5, curY + dy * 0.5, curZ + dz * 0.5);
      seg.rotation.set(Math.sin(leanAngle) * bend, 0, -Math.cos(leanAngle) * bend);
      seg.castShadow = true;
      pg.add(seg);
      curX += dx; curY += dy; curZ += dz;
    }
    // Arching crown of 8 feathery palm fronds
    const crown = new THREE.Group();
    crown.position.set(curX, curY, curZ);
    for (let f = 0; f < 8; f++) {
      const fa = (f / 8) * Math.PI * 2 + idx * 0.4;
      const fHolder = new THREE.Group();
      fHolder.rotation.y = fa;
      const fm = new THREE.Mesh(frondGeo, frondMat);
      fm.rotation.x = 1.05 + (f % 2) * 0.24;
      fm.scale.setScalar(sc * (0.92 + (f % 3) * 0.08));
      fm.castShadow = true;
      fHolder.add(fm);
      crown.add(fHolder);
    }
    pg.add(crown);
    worldGroup.add(pg);
    obstacles.push({ x: px, z: pz, radius: 1.05 * sc });
  });

  // Low-profile sandstone boulders framing the oasis shoreline
  const rGeo = new THREE.DodecahedronGeometry(1.6, 0);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.15;
    const rx = ox + Math.cos(ang) * DESERT_OASIS.rx * (0.98 + (i % 3) * 0.08);
    const rz = oz + Math.sin(ang) * DESERT_OASIS.rz * (0.98 + (i % 2) * 0.09);
    const ry = getBaseTerrainHeight(rx, rz);
    const sc = 0.65 + (i % 4) * 0.32;
    const rk = new THREE.Mesh(rGeo, sandstoneMat);
    rk.position.set(rx, ry + 0.35 * sc, rz);
    rk.rotation.set(i * 0.7, i * 1.1, i * 0.4);
    rk.scale.set(sc * 1.45, sc * 0.58, sc * 1.15);
    rk.castShadow = true; rk.receiveShadow = true;
    worldGroup.add(rk);
  }
}

function buildDesertDunesDetails(rand) {
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();
  const sandstoneMat = new THREE.MeshLambertMaterial({ map: getSandstoneTexture(), color: 0xffffff, flatShading: true });

  // 1. Natural Red-Rock Boulder Groupings (56 multi-rock clusters + 22 outer canyon rim outcrops)
  const rocks = [];
  const scrubAnchors = [];
  let cl = 0, ca = 0;
  while (cl < 56 && ca < 950) {
    ca++;
    const a = rand() * Math.PI * 2, r = 34 + rand() * (BOWL_START_RADIUS - 22);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(Math.hypot(x, z) - 72) < 14 || getTrailFactor(x, z) > 0.32) continue;
    if (getDesertDuneBoost(x, z) > 0.4) continue;
    if (getDesertOasisFactor(x, z) > 0.05) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 11)) continue;

    const baseY = getBaseTerrainHeight(x, z);
    const mainSc = 1.15 + rand() * 1.15;
    // Primary boulder
    rocks.push({
      x, y: baseY + 0.62 * mainSc, z,
      rx: rand() * 3, ry: rand() * 3, rz: rand() * 3,
      sx: mainSc * (1.25 + rand() * 0.35), sy: mainSc * (0.78 + rand() * 0.32), sz: mainSc * (1.0 + rand() * 0.3),
      tint: 0.85 + rand() * 0.25
    });
    obstacles.push({ x, z, radius: 1.95 * mainSc });

    // Optional companion large boulder in ~55% of groupings
    if (rand() < 0.55) {
      const ang2 = rand() * Math.PI * 2, d2 = 2.2 * mainSc + 0.8;
      const x2 = x + Math.cos(ang2) * d2, z2 = z + Math.sin(ang2) * d2;
      const y2 = getBaseTerrainHeight(x2, z2), sc2 = mainSc * (0.68 + rand() * 0.32);
      rocks.push({
        x: x2, y: y2 + 0.52 * sc2, z: z2,
        rx: rand() * 3, ry: rand() * 3, rz: rand() * 3,
        sx: sc2 * 1.3, sy: sc2 * 0.82, sz: sc2 * 1.05,
        tint: 0.80 + rand() * 0.28
      });
      obstacles.push({ x: x2, z: z2, radius: 1.65 * sc2 });
    }

    // 3 to 5 smaller fallen stones & flat sandstone slabs hugging the grouping
    const subCount = 3 + Math.floor(rand() * 3);
    for (let s = 0; s < subCount; s++) {
      const sa = rand() * Math.PI * 2, sd = (1.6 + rand() * 2.2) * mainSc + 0.7;
      const sx = x + Math.cos(sa) * sd, sz = z + Math.sin(sa) * sd;
      const sy = getBaseTerrainHeight(sx, sz);
      const ssc = 0.38 + rand() * 0.58;
      const isSlab = rand() < 0.4;
      rocks.push({
        x: sx, y: sy + (isSlab ? 0.18 : 0.32) * ssc, z: sz,
        rx: isSlab ? (rand() - 0.5) * 0.35 : rand() * 3,
        ry: rand() * 3,
        rz: isSlab ? (rand() - 0.5) * 0.35 : rand() * 3,
        sx: ssc * (isSlab ? 1.85 : 1.25),
        sy: ssc * (isSlab ? 0.36 : 0.72),
        sz: ssc * (isSlab ? 1.45 : 1.05),
        tint: 0.78 + rand() * 0.30
      });
    }
    scrubAnchors.push({ x, z, r: mainSc * 2.4 + 1.2 });
    cl++;
  }

  if (rocks.length > 0) {
    const rockInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.7, 0), sandstoneMat, rocks.length);
    rockInst.castShadow = true; rockInst.receiveShadow = true;
    rocks.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.rx, b.ry, b.rz);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
      tmpCol.setRGB(Math.min(1.2, b.tint * 1.05), Math.min(1.2, b.tint * 0.94), Math.min(1.2, b.tint * 0.88));
      rockInst.setColorAt(i, tmpCol);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    worldGroup.add(rockInst);
  }

  // 2. GPU-Instanced Ribbed Saguaro Cacti with Varied Heights & Arms
  const cacti = [];
  let cn = 0, catt = 0;
  while (cn < 115 && catt < 1200) {
    catt++;
    const a = rand() * Math.PI * 2, r = 28 + rand() * (BOWL_START_RADIUS - 18);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z) < 24 || Math.abs(Math.hypot(x, z) - 72) < 12 || getTrailFactor(x, z) > 0.35) continue;
    if (getDesertDuneBoost(x, z) > 0.5) continue;
    if (getDesertOasisFactor(x, z) > 0.08) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 9)) continue;
    const y = getBaseTerrainHeight(x, z);
    const scX = 0.75 + rand() * 0.52, scY = 0.72 + rand() * 0.78;
    const arms = rand() < 0.22 ? 1 : (rand() < 0.78 ? 2 : 3);
    cacti.push({ x, y: y - 0.25, z, scX, scY, ry: rand() * Math.PI * 2, arms, shade: rand() });
    obstacles.push({ x, z, radius: 1.1 * scX });
    cn++;
  }

  if (cacti.length > 0) {
    const cMat = new THREE.MeshLambertMaterial({ map: getCactusTexture(), color: 0xffffff });
    const stemGeo = new THREE.CylinderGeometry(0.42, 0.54, 5.4, 8);
    const armGeo = new THREE.CylinderGeometry(0.28, 0.34, 2.3, 7);
    const totalArms = cacti.reduce((acc, c) => acc + c.arms, 0);
    const stemInst = new THREE.InstancedMesh(stemGeo, cMat, cacti.length);
    const armInst = new THREE.InstancedMesh(armGeo, cMat, totalArms);
    stemInst.castShadow = true; armInst.castShadow = true;

    let aIdx = 0;
    cacti.forEach((c, i) => {
      dummy.position.set(c.x, c.y + 2.7 * c.scY, c.z);
      dummy.rotation.set(0, c.ry, 0);
      dummy.scale.set(c.scX, c.scY, c.scX);
      dummy.updateMatrix();
      stemInst.setMatrixAt(i, dummy.matrix);
      const lum = 0.84 + c.shade * 0.28;
      tmpCol.setRGB(lum * 0.92, lum * 1.05, lum * 0.92);
      stemInst.setColorAt(i, tmpCol);

      for (let k = 0; k < c.arms; k++) {
        const aa = c.ry + k * (Math.PI * 2 / Math.max(2, c.arms)) + (k === 1 ? 0.25 : 0);
        const ah = (2.3 + (k % 2) * 0.85 + (k === 2 ? 0.45 : 0)) * c.scY;
        const off = 0.86 * c.scX;
        dummy.position.set(c.x + Math.cos(aa) * off, c.y + ah, c.z + Math.sin(aa) * off);
        dummy.rotation.set(Math.sin(aa) * 0.42, aa, -Math.cos(aa) * 0.42);
        dummy.scale.set(c.scX, c.scY * 0.92, c.scX);
        dummy.updateMatrix();
        armInst.setMatrixAt(aIdx, dummy.matrix);
        armInst.setColorAt(aIdx, tmpCol);
        aIdx++;
      }
    });
    [stemInst, armInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      worldGroup.add(m);
    });
  }

  // 3. Soft Feathery Desert Sage Scrub tucked near rock clusters & oasis edge (0 collision, 0 shadows)
  const scrubPts = [];
  scrubAnchors.forEach((sa) => {
    const cnt = 1 + (rand() < 0.55 ? 1 : 0);
    for (let j = 0; j < cnt; j++) {
      const ang = rand() * Math.PI * 2, d = sa.r + rand() * 2.4;
      const sx = sa.x + Math.cos(ang) * d, sz = sa.z + Math.sin(ang) * d;
      scrubPts.push({ x: sx, y: getBaseTerrainHeight(sx, sz), z: sz, sc: 0.85 + rand() * 0.75, ry: rand() * Math.PI });
    }
  });
  if (scrubPts.length > 0) {
    const scrubGeo = new THREE.PlaneGeometry(1.9, 1.4);
    const scrubMat = new THREE.MeshLambertMaterial({
      map: getDesertScrubTexture(),
      alphaTest: 0.30,
      side: THREE.DoubleSide,
      color: 0xffffff
    });
    const scrubInst = new THREE.InstancedMesh(scrubGeo, scrubMat, scrubPts.length * 2);
    let sIdx = 0;
    scrubPts.forEach((sb) => {
      for (let p = 0; p < 2; p++) {
        dummy.position.set(sb.x, sb.y + 0.55 * sb.sc, sb.z);
        dummy.rotation.set(0, sb.ry + p * Math.PI * 0.5, 0);
        dummy.scale.setScalar(sb.sc);
        dummy.updateMatrix();
        scrubInst.setMatrixAt(sIdx++, dummy.matrix);
      }
    });
    scrubInst.instanceMatrix.needsUpdate = true;
    worldGroup.add(scrubInst);
  }
}

function buildDesertDunesFeatures() {
  const sandstoneMat = new THREE.MeshLambertMaterial({ map: getSandstoneTexture(), color: 0xffe4d0, flatShading: true });
  const capRockMat = new THREE.MeshLambertMaterial({ map: getSandstoneTexture(), color: 0xdba07c, flatShading: true });

  // 1. Monument Valley-style Stepped Sandstone Buttes (replacing plain cylinder mesas)
  [
    { x: -64,  z: -48,  r: 12.5, h: 19, rot: 0.3 },
    { x: 88,   z: -98,  r: 14.5, h: 24, rot: 1.1 },
    { x: -145, z: 58,   r: 13.8, h: 23, rot: 2.0 },
    { x: 168,  z: 136,  r: 14.5, h: 22, rot: 0.8 },
    { x: 24,   z: 158,  r: 12.0, h: 18, rot: 1.7 },
    { x: -220, z: -185, r: 16.0, h: 27, rot: 2.6 },
    { x: 235,  z: -62,  r: 15.2, h: 25, rot: 0.5 },
    { x: -85,  z: 225,  r: 13.5, h: 21, rot: 1.4 }
  ].forEach((m, idx) => {
    const y = getBaseTerrainHeight(m.x, m.z), g = new THREE.Group();
    g.position.set(m.x, y - 1.6, m.z);
    g.rotation.y = m.rot;

    // Wide sloped talus / scree skirt at the base
    const talus = new THREE.Mesh(new THREE.CylinderGeometry(m.r * 0.82, m.r * 1.22, m.h * 0.32, 9), sandstoneMat);
    talus.position.y = m.h * 0.16; talus.scale.set(1.12, 1.0, 0.88);
    talus.castShadow = true; talus.receiveShadow = true; g.add(talus);

    // Main stepped sandstone cliff body
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(m.r * 0.62, m.r * 0.80, m.h * 0.52, 8), sandstoneMat);
    mid.position.set(m.r * 0.06, m.h * 0.52, -m.r * 0.04); mid.scale.set(1.06, 1.0, 0.84);
    mid.castShadow = true; mid.receiveShadow = true; g.add(mid);

    // Upper eroded sandstone crown & offset spire/ledge
    const top = new THREE.Mesh(new THREE.CylinderGeometry(m.r * 0.46, m.r * 0.58, m.h * 0.24, 7), capRockMat);
    top.position.set(-m.r * 0.05, m.h * 0.86, m.r * 0.05); top.scale.set(1.05, 1.0, 0.82);
    top.castShadow = true; g.add(top);

    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(m.r * 0.34, m.r * 0.48, m.h * 0.46, 7), capRockMat);
    shoulder.position.set(m.r * 0.46, m.h * 0.36, m.r * 0.18);
    shoulder.castShadow = true; g.add(shoulder);

    // Flanking fallen talus boulders around the base
    const fGeo = new THREE.DodecahedronGeometry(m.r * 0.22, 0);
    for (let f = 0; f < 4; f++) {
      const fa = (f / 4) * Math.PI * 2 + idx * 0.7;
      const fb = new THREE.Mesh(fGeo, sandstoneMat);
      fb.position.set(Math.cos(fa) * m.r * 0.98, m.r * 0.14, Math.sin(fa) * m.r * 0.86);
      fb.rotation.set(f, idx, f * 0.6);
      fb.scale.set(1.3, 0.75, 1.0);
      fb.castShadow = true; g.add(fb);
    }

    worldGroup.add(g);
    obstacles.push({ x: m.x, z: m.z, radius: m.r * 1.02 });
  });

  // 2. Natural Striated Sandstone Arches (same positions & drive-through clearance)
  [{ ax: 0, az: -36, ry: 0 }, { ax: -132, az: -62, ry: 0.7 }].forEach(({ ax, az, ry }) => {
    const ay = getBaseTerrainHeight(ax, az), ag = new THREE.Group();
    ag.position.set(ax, ay - 1.2, az); ag.rotation.y = ry;
    const pGeo = new THREE.CylinderGeometry(2.7, 4.1, 16, 8);
    const baseGeo = new THREE.DodecahedronGeometry(3.4, 0);
    [-12, 12].forEach((px) => {
      const p = new THREE.Mesh(pGeo, sandstoneMat); p.position.set(px, 8.0, 0); p.castShadow = true; p.receiveShadow = true; ag.add(p);
      const b = new THREE.Mesh(baseGeo, sandstoneMat); b.position.set(px * 1.06, 1.4, 0.4); b.scale.set(1.2, 0.7, 1.1); b.castShadow = true; ag.add(b);
      const wx = ax + px * Math.cos(ry), wz = az - px * Math.sin(ry);
      obstacles.push({ x: wx, z: wz, radius: 3.3 });
    });
    const sp = new THREE.Mesh(new THREE.BoxGeometry(28.5, 3.6, 5.4), capRockMat); sp.position.set(0, 16.0, 0); sp.castShadow = true; ag.add(sp);
    const spTop = new THREE.Mesh(new THREE.BoxGeometry(21.0, 2.0, 4.2), sandstoneMat); spTop.position.set(0, 18.2, 0); spTop.castShadow = true; ag.add(spTop);
    worldGroup.add(ag);
  });

  // 3. Natural Desert Oasis Pool & Palm Grove
  buildDesertOasis(sandstoneMat);

  // 4. Launch Dune Crest Flags (unchanged)
  const poleMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const flagMat = new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide });
  DESERT_LAUNCH_DUNES.forEach((d) => {
    const cos = Math.cos(d.yaw), sin = Math.sin(d.yaw);
    const crestLz = d.length * 0.22;
    [-d.width * 0.34, d.width * 0.34].forEach((lx) => {
      const wx = d.x + lx * cos + crestLz * sin;
      const wz = d.z - lx * sin + crestLz * cos;
      const wy = getBaseTerrainHeight(wx, wz);
      const fg = new THREE.Group(); fg.position.set(wx, wy, wz);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.2, 6), poleMat); p.position.y = 2.1; fg.add(p);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), flagMat); fl.position.set(0.9, 3.6, 0); fg.add(fl);
      worldGroup.add(fg);
    });
  });

  // 5. Gritty WDL Desert Fortress Outposts, Watchtowers & Tactical Concrete Cover
  const bunkerMat = new THREE.MeshStandardMaterial({
    map: typeof getConcreteBunkerTexture === 'function' ? getConcreteBunkerTexture() : null,
    color: 0xd4a373, roughness: 0.92, metalness: 0.06
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.55 });
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x6b5b4b, roughness: 0.94 });

  // 4 Desert Outpost Watchtowers & Bunker Walls
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.78;
    const bx = Math.cos(ang) * 112, bz = Math.sin(ang) * 112;
    const by = getBaseTerrainHeight(bx, bz);
    const g = new THREE.Group(); g.position.set(bx, by, bz); g.rotation.y = -ang;
    const bkr = new THREE.Mesh(new THREE.BoxGeometry(10, 5.2, 10), bunkerMat); bkr.position.y = 2.5; bkr.castShadow = true; bkr.receiveShadow = true; g.add(bkr);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.4, 15, 3.4), steelMat); tower.position.set(0, 10, 0); tower.castShadow = true; g.add(tower);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 5.6), bunkerMat); cab.position.set(0, 18.2, 0); g.add(cab);
    worldGroup.add(g);
    boxObstacles.push({ x: bx, z: bz, hw: 5.5, hd: 5.5 });
  }

  // 6 Concrete Jersey Barrier Cover Clusters in the mid-combat ring
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.25;
    const cx = Math.cos(ang) * 54, cz = Math.sin(ang) * 54;
    const cy = getBaseTerrainHeight(cx, cz);
    const cg = new THREE.Group(); cg.position.set(cx, cy, cz); cg.rotation.y = -ang;
    [-3.6, 0, 3.6].forEach((oz) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.45, 2.7, 4), barrierMat);
      b.rotation.y = Math.PI * 0.25; b.position.set(0, 1.3, oz); b.castShadow = true; cg.add(b);
    });
    worldGroup.add(cg);
    boxObstacles.push({ x: cx, z: cz, hw: 2.0, hd: 5.2 });
  }

  if (typeof getWdlBillboardTexture === 'function') {
    [{ x: -132, z: 0, ry: Math.PI * 0.5, l1: 'WDL', l2: 'DESERT FORTRESS', acc: '#f97316' }, { x: 132, z: 0, ry: -Math.PI * 0.5, l1: 'DANGER', l2: 'TANK COMBAT ZONE', acc: '#facc15' }].forEach((bb) => {
      const by = getBaseTerrainHeight(bb.x, bb.z);
      const g = new THREE.Group(); g.position.set(bb.x, by, bb.z); g.rotation.y = bb.ry;
      [-5.5, 5.5].forEach((lx) => { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 17, 0.8), steelMat); leg.position.set(lx, 8.5, 0); g.add(leg); });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(17, 8.5, 0.8), new THREE.MeshStandardMaterial({ map: getWdlBillboardTexture(bb.l1, bb.l2, bb.acc), roughness: 0.65 }));
      sign.position.set(0, 16.5, 0.4); g.add(sign);
      worldGroup.add(g);
    });
  }
}
