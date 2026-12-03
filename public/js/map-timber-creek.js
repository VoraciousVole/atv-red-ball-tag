'use strict';

// Timber Creek arena: creek water, bridges, log cabin, and woodland details

let cachedCreekWaterTex = null;
function getCreekWaterTexture() {
  if (cachedCreekWaterTex) return cachedCreekWaterTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0e87c4'; ctx.fillRect(0, 0, 256, 256);
  let s = 2718;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 160; i++) {
    const x = r() * 256, y = r() * 256, w = 18 + r() * 44, h = 2 + r() * 4;
    ctx.fillStyle = r() > 0.42 ? 'rgba(186,230,253,0.22)' : 'rgba(7,65,98,0.25)';
    ctx.fillRect(x, y, w, h);
    if (x + w > 256) ctx.fillRect(x - 256, y, w, h);
  }
  for (let i = 0; i < 45; i++) {
    const x = r() * 256, y = r() * 256, w = 12 + r() * 26;
    ctx.fillStyle = 'rgba(224,242,254,0.34)';
    ctx.fillRect(x, y, w, 1.5);
    if (x + w > 256) ctx.fillRect(x - 256, y, w, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  cachedCreekWaterTex = tex;
  return tex;
}

let cachedLogWallTex = null;
function getLogWallTexture() {
  if (cachedLogWallTex) return cachedLogWallTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const courses = 8, lh = 256 / courses;
  let s = 4159;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let row = 0; row < courses; row++) {
    const y0 = row * lh;
    const tint = (r() - 0.5) * 18;
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + lh);
    grad.addColorStop(0.0, `rgb(${Math.floor(68 + tint)},${Math.floor(38 + tint * 0.6)},${Math.floor(20 + tint * 0.4)})`);
    grad.addColorStop(0.28, `rgb(${Math.floor(134 + tint)},${Math.floor(82 + tint * 0.6)},${Math.floor(44 + tint * 0.4)})`);
    grad.addColorStop(0.55, `rgb(${Math.floor(114 + tint)},${Math.floor(68 + tint * 0.6)},${Math.floor(36 + tint * 0.4)})`);
    grad.addColorStop(0.88, `rgb(${Math.floor(54 + tint)},${Math.floor(30 + tint * 0.6)},${Math.floor(16 + tint * 0.4)})`);
    grad.addColorStop(1.0, '#d6c7ae');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, 256, lh);
    for (let g = 0; g < 16; g++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(40,20,10,0.18)' : 'rgba(180,126,76,0.12)';
      ctx.fillRect(r() * 256, y0 + 4 + r() * (lh - 8), 24 + r() * 55, 1.5);
    }
    ctx.fillStyle = 'rgba(220,206,182,0.72)';
    ctx.fillRect(0, y0 + lh - 2.5, 256, 2.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  cachedLogWallTex = tex;
  return tex;
}

let cachedRoofShingleTex = null;
function getRoofShingleTexture() {
  if (cachedRoofShingleTex) return cachedRoofShingleTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#332016'; ctx.fillRect(0, 0, 256, 256);
  let s = 5281;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const rows = 10, rh = 256 / rows;
  for (let row = 0; row < rows; row++) {
    const y = row * rh, off = (row % 2) * 16;
    for (let x = -16; x < 272; x += 32) {
      const v = Math.floor(r() * 26);
      ctx.fillStyle = `rgb(${56 + v},${36 + Math.floor(v * 0.7)},${24 + Math.floor(v * 0.5)})`;
      ctx.fillRect(x + off + 1, y + 1, 30, rh - 2);
      ctx.fillStyle = 'rgba(18,10,6,0.55)';
      ctx.fillRect(x + off, y + rh - 2, 32, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  cachedRoofShingleTex = tex;
  return tex;
}

let cachedStoneChimneyTex = null;
function getStoneChimneyTexture() {
  if (cachedStoneChimneyTex) return cachedStoneChimneyTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5b6066'; ctx.fillRect(0, 0, 128, 256);
  let s = 6397;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let row = 0; row < 12; row++) {
    let x = (row % 2) * -12;
    const y = row * 21.5;
    while (x < 128) {
      const w = 18 + r() * 20;
      const g = Math.floor(88 + r() * 58);
      const warm = Math.floor((r() - 0.4) * 18);
      ctx.fillStyle = `rgb(${g + warm},${g},${g - Math.floor(warm * 0.5)})`;
      ctx.fillRect(x + 2, y + 2, w - 3, 18);
      x += w;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  cachedStoneChimneyTex = tex;
  return tex;
}

let cachedBridgePlankTex = null;
function getBridgePlankTexture() {
  if (cachedBridgePlankTex) return cachedBridgePlankTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6c4223'; ctx.fillRect(0, 0, 256, 256);
  let s = 7411;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let y = 0; y < 256; y += 16) {
    const v = Math.floor((r() - 0.5) * 24);
    ctx.fillStyle = `rgb(${118 + v},${74 + Math.floor(v * 0.65)},${40 + Math.floor(v * 0.45)})`;
    ctx.fillRect(0, y + 1, 256, 14);
    ctx.fillStyle = 'rgba(32,18,8,0.6)';
    ctx.fillRect(0, y, 256, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  cachedBridgePlankTex = tex;
  return tex;
}

let cabinSmokePuffs = [];
function buildTimberCreekDetails(rand) {
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  // 1. Instanced Mixed Woodland Forest (135 arena trees + 96 outer-rim backdrop trees)
  const pineTrees = [];
  const oakTrees = [];
  const makeTreeSpec = (x, y, z, baseSc) => {
    const isOak = rand() < 0.26;
    if (isOak) {
      const scX = baseSc * (0.90 + rand() * 0.42);
      const scY = baseSc * (0.84 + rand() * 0.36);
      return { isOak: true, x, y, z, scX, scY, ry: rand() * Math.PI * 2, leanX: (rand() - 0.5) * 0.06, leanZ: (rand() - 0.5) * 0.06, shade: rand() };
    }
    const style = rand();
    let scX, scY;
    if (style < 0.38) {
      scX = baseSc * (0.58 + rand() * 0.22);
      scY = baseSc * (1.20 + rand() * 0.45);
    } else if (style < 0.74) {
      scX = baseSc * (0.82 + rand() * 0.28);
      scY = baseSc * (0.94 + rand() * 0.34);
    } else {
      scX = baseSc * (1.04 + rand() * 0.26);
      scY = baseSc * (0.80 + rand() * 0.24);
    }
    return { isOak: false, x, y, z, scX, scY, ry: rand() * Math.PI * 2, leanX: (rand() - 0.5) * 0.06, leanZ: (rand() - 0.5) * 0.06, shade: rand() };
  };

  let n = 0, att = 0;
  while (n < 135 && att < 1100) {
    att++;
    const a = rand() * Math.PI * 2, r = 26 + rand() * (BOWL_START_RADIUS - 14), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z) < 22 || Math.abs(Math.hypot(x, z) - 72) < 12 || getTrailFactor(x, z) > 0.35) continue;
    if (boxObstacles.some((b) => Math.hypot(x - b.x, z - b.z) < 20)) continue;
    if (bridges.some((b) => Math.hypot(x - b.x, z - b.z) < 34)) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < 9.2)) continue;
    const y = getBaseTerrainHeight(x, z);
    if (y < CREEK_WATER_Y + 0.9) continue;
    const baseSc = 0.85 + rand() * 0.55;
    const spec = makeTreeSpec(x, y - 0.25, z, baseSc);
    if (spec.isOak) {
      oakTrees.push(spec);
      obstacles.push({ x, z, radius: 1.55 * spec.scX });
    } else {
      pineTrees.push(spec);
      obstacles.push({ x, z, radius: Math.max(1.05, 1.32 * spec.scX) });
    }
    n++;
  }

  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2 + (rand() - 0.5) * 0.05;
    const r = BOWL_START_RADIUS + 14 + rand() * 30;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = getBaseTerrainHeight(x, z);
    if (y < CREEK_WATER_Y + 0.8) continue;
    const baseSc = 1.05 + rand() * 0.68;
    const spec = makeTreeSpec(x, y - 0.4, z, baseSc);
    if (spec.isOak) oakTrees.push(spec);
    else pineTrees.push(spec);
  }

  const barkMat = new THREE.MeshLambertMaterial({ map: getPineBarkTexture() });

  if (pineTrees.length > 0) {
    const pCount = pineTrees.length;
    const tGeo = new THREE.CylinderGeometry(0.16, 0.58, 9.6, 8);
    const boughGeo = new THREE.ConeGeometry(3.4, 2.1, 12, 1, true);
    const boughMat = new THREE.MeshLambertMaterial({
      map: getPineBoughTexture(),
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      color: 0xffffff
    });
    const tiers = [
      { y: 2.9, r: 1.08, h: 1.15, lum: 0.78 },
      { y: 4.1, r: 0.96, h: 1.10, lum: 0.84 },
      { y: 5.3, r: 0.84, h: 1.05, lum: 0.90 },
      { y: 6.4, r: 0.70, h: 1.00, lum: 0.96 },
      { y: 7.4, r: 0.55, h: 0.95, lum: 1.02 },
      { y: 8.3, r: 0.40, h: 0.90, lum: 1.08 },
      { y: 9.1, r: 0.24, h: 0.85, lum: 1.12 }
    ];
    const trunkInst = new THREE.InstancedMesh(tGeo, barkMat, pCount);
    const boughInst = new THREE.InstancedMesh(boughGeo, boughMat, pCount * tiers.length);
    trunkInst.castShadow = true; trunkInst.receiveShadow = true;
    boughInst.castShadow = true; boughInst.receiveShadow = true;
    let bIdx = 0;
    for (let i = 0; i < pCount; i++) {
      const t = pineTrees[i];
      dummy.position.set(t.x, t.y + 4.8 * t.scY, t.z);
      dummy.rotation.set(t.leanX, t.ry, t.leanZ);
      dummy.scale.set(t.scX, t.scY, t.scX);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      const hueShift = (t.shade - 0.5) * 0.08;
      for (let k = 0; k < tiers.length; k++) {
        const tr = tiers[k];
        dummy.position.set(
          t.x + t.leanZ * tr.y * t.scY * 0.4,
          t.y + tr.y * t.scY,
          t.z + t.leanX * tr.y * t.scY * 0.4
        );
        dummy.rotation.set(t.leanX, t.ry + k * 0.95, t.leanZ);
        dummy.scale.set(t.scX * tr.r, t.scY * tr.h, t.scX * tr.r);
        dummy.updateMatrix();
        boughInst.setMatrixAt(bIdx, dummy.matrix);
        const tint = tr.lum * (0.82 + t.shade * 0.24);
        tmpCol.setRGB(
          Math.min(1.2, tint * (0.90 + hueShift)),
          Math.min(1.2, tint * (1.02 - hueShift * 0.3)),
          Math.min(1.2, tint * (0.90 - hueShift * 0.4))
        );
        boughInst.setColorAt(bIdx, tmpCol);
        bIdx++;
      }
    }
    [trunkInst, boughInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      worldGroup.add(m);
    });
  }

  if (oakTrees.length > 0) {
    const oCount = oakTrees.length;
    const oTrunkGeo = new THREE.CylinderGeometry(0.45, 0.82, 4.6, 8);
    const oLimbGeo = new THREE.CylinderGeometry(0.18, 0.38, 3.4, 7);
    const oLeafGeo = new THREE.PlaneGeometry(4.4, 4.4);
    const oLeafMat = new THREE.MeshLambertMaterial({
      map: getOakLeafTexture(),
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      color: 0xffffff
    });
    const oakTrunkInst = new THREE.InstancedMesh(oTrunkGeo, barkMat, oCount);
    const oakLimbInst = new THREE.InstancedMesh(oLimbGeo, barkMat, oCount * 3);
    const crownOffsets = [
      { x:  0.0, y: 6.4, z:  0.0, s: 1.25, rx: 0.15, ry: 0.0,  rz: 0.0,  lum: 1.08 },
      { x:  0.0, y: 6.4, z:  0.0, s: 1.25, rx: 0.15, ry: 1.57, rz: 0.0,  lum: 1.04 },
      { x:  1.7, y: 5.5, z:  1.1, s: 1.05, rx: 0.25, ry: 0.6,  rz: -0.2, lum: 0.98 },
      { x: -1.8, y: 5.4, z:  1.0, s: 1.05, rx: 0.20, ry: 2.1,  rz: 0.2,  lum: 0.92 },
      { x:  1.5, y: 5.3, z: -1.6, s: 1.02, rx: -0.2, ry: 1.2,  rz: -0.15,lum: 0.90 },
      { x: -1.6, y: 5.6, z: -1.4, s: 1.08, rx: -0.2, ry: 2.7,  rz: 0.15, lum: 0.96 },
      { x:  0.2, y: 7.5, z:  0.3, s: 0.98, rx: 0.35, ry: 0.8,  rz: 0.1,  lum: 1.14 },
      { x: -0.3, y: 7.4, z: -0.2, s: 0.95, rx: -0.3, ry: 2.4,  rz: -0.1, lum: 1.12 },
      { x:  0.0, y: 5.8, z:  0.0, s: 1.32, rx: Math.PI * 0.46, ry: 0.4, rz: 0.0, lum: 0.86 }
    ];
    const oakCanopyInst = new THREE.InstancedMesh(oLeafGeo, oLeafMat, oCount * crownOffsets.length);
    oakTrunkInst.castShadow = true; oakTrunkInst.receiveShadow = true;
    oakLimbInst.castShadow = true;
    oakCanopyInst.castShadow = true; oakCanopyInst.receiveShadow = true;
    let lIdx = 0, cIdx = 0;
    for (let i = 0; i < oCount; i++) {
      const t = oakTrees[i];
      dummy.position.set(t.x, t.y + 2.2 * t.scY, t.z);
      dummy.rotation.set(t.leanX, t.ry, t.leanZ);
      dummy.scale.set(t.scX, t.scY, t.scX);
      dummy.updateMatrix();
      oakTrunkInst.setMatrixAt(i, dummy.matrix);
      for (let b = 0; b < 3; b++) {
        const ba = t.ry + (b / 3) * Math.PI * 2;
        dummy.position.set(
          t.x + Math.cos(ba) * 0.95 * t.scX,
          t.y + 4.3 * t.scY,
          t.z + Math.sin(ba) * 0.95 * t.scX
        );
        dummy.rotation.set(Math.sin(ba) * 0.58, ba, -Math.cos(ba) * 0.58);
        dummy.scale.set(t.scX, t.scY, t.scX);
        dummy.updateMatrix();
        oakLimbInst.setMatrixAt(lIdx++, dummy.matrix);
      }
      const cosR = Math.cos(t.ry), sinR = Math.sin(t.ry);
      const warm = t.shade;
      for (let k = 0; k < crownOffsets.length; k++) {
        const co = crownOffsets[k];
        const ox = (co.x * cosR - co.z * sinR) * t.scX;
        const oz = (co.x * sinR + co.z * cosR) * t.scX;
        dummy.position.set(t.x + ox, t.y + co.y * t.scY, t.z + oz);
        dummy.rotation.set(co.rx, t.ry + co.ry, co.rz);
        dummy.scale.set(t.scX * co.s, t.scY * co.s, t.scX * co.s);
        dummy.updateMatrix();
        oakCanopyInst.setMatrixAt(cIdx, dummy.matrix);
        const tint = co.lum * (0.84 + warm * 0.24);
        tmpCol.setRGB(
          Math.min(1.25, tint * (0.96 + warm * 0.16)),
          Math.min(1.25, tint * (1.02 + warm * 0.04)),
          Math.min(1.25, tint * (0.76 - warm * 0.08))
        );
        oakCanopyInst.setColorAt(cIdx, tmpCol);
        cIdx++;
      }
    }
    [oakTrunkInst, oakLimbInst, oakCanopyInst].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      worldGroup.add(m);
    });
  }

  // 2. Instanced Textured Mossy Boulders + Accent Stones + Creek Bank River Rocks
  const rocks = [];
  let rk = 0, ra = 0;
  while (rk < 45 && ra < 650) {
    ra++;
    const a = rand() * Math.PI * 2, r = 28 + rand() * (BOWL_START_RADIUS - 16), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(Math.hypot(x, z) - 72) < 12 || getTrailFactor(x, z) > 0.35) continue;
    if (boxObstacles.some((b) => Math.hypot(x - b.x, z - b.z) < 18) || bridges.some((b) => Math.hypot(x - b.x, z - b.z) < 32)) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 7)) continue;
    const y = getBaseTerrainHeight(x, z), sc = 0.8 + rand() * 0.95;
    rocks.push({ x, y: y + 0.55 * sc, z, rx: rand() * 3, ry: rand() * 3, rz: rand() * 3, sx: sc * 1.25, sy: sc * 0.8, sz: sc, tint: 0.80 + rand() * 0.28 });
    obstacles.push({ x, z, radius: 1.65 * sc });
    const subA = rand() * Math.PI * 2, subD = 1.6 * sc + 0.6;
    const sx2 = x + Math.cos(subA) * subD, sz2 = z + Math.sin(subA) * subD;
    const sy2 = getBaseTerrainHeight(sx2, sz2), sc2 = 0.35 + rand() * 0.4;
    rocks.push({ x: sx2, y: sy2 + 0.25 * sc2, z: sz2, rx: rand() * 3, ry: rand() * 3, rz: rand() * 3, sx: sc2 * 1.2, sy: sc2 * 0.7, sz: sc2, tint: 0.76 + rand() * 0.25 });
    rk++;
  }
  // Decorative low-profile river stones along Timber Creek's shoreline (no collision)
  for (let i = 0; i < 36; i++) {
    const rx = -175 + rand() * 350;
    const side = rand() < 0.5 ? -1 : 1;
    const rz = getCreekCenterZ(rx) + side * (11 + rand() * 7);
    if (bridges.some((b) => Math.hypot(rx - b.x, rz - b.z) < 20)) continue;
    const ry = getBaseTerrainHeight(rx, rz);
    const sc = 0.38 + rand() * 0.48;
    rocks.push({ x: rx, y: ry + 0.16 * sc, z: rz, rx: rand() * 3, ry: rand() * 3, rz: rand() * 3, sx: sc * 1.35, sy: sc * 0.55, sz: sc * 1.1, tint: 0.72 + rand() * 0.26 });
  }
  const rockInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1.7, 0),
    new THREE.MeshLambertMaterial({ map: getRockTexture(), color: 0xffffff, flatShading: true }),
    rocks.length
  );
  rockInst.castShadow = true; rockInst.receiveShadow = true;
  rocks.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(b.rx, b.ry, b.rz);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
    tmpCol.setRGB(b.tint * 0.84, b.tint * 0.88, b.tint * 0.88);
    rockInst.setColorAt(i, tmpCol);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  worldGroup.add(rockInst);

  // 3. Decorative Tree Stumps (low-profile, off-trail, above water)
  const stumpGeo = new THREE.CylinderGeometry(0.55, 0.72, 0.85, 7);
  const stumpMat = new THREE.MeshLambertMaterial({ color: 0x6b4423, flatShading: true });
  const stumpPts = [];
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2, r = 34 + rand() * (BOWL_START_RADIUS - 24);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (getTrailFactor(x, z) > 0.25 || Math.abs(Math.hypot(x, z) - 72) < 12) continue;
    if (boxObstacles.some((b) => Math.hypot(x - b.x, z - b.z) < 18) || bridges.some((b) => Math.hypot(x - b.x, z - b.z) < 26)) continue;
    const y = getBaseTerrainHeight(x, z);
    if (y < CREEK_WATER_Y + 1.0) continue;
    stumpPts.push({ x, y, z, ry: rand() * Math.PI * 2, sc: 0.75 + rand() * 0.55 });
  }
  if (stumpPts.length > 0) {
    const stumpInst = new THREE.InstancedMesh(stumpGeo, stumpMat, stumpPts.length);
    stumpPts.forEach((st, i) => {
      dummy.position.set(st.x, st.y + 0.28 * st.sc, st.z);
      dummy.rotation.set(0, st.ry, 0);
      dummy.scale.setScalar(st.sc);
      dummy.updateMatrix();
      stumpInst.setMatrixAt(i, dummy.matrix);
    });
    stumpInst.instanceMatrix.needsUpdate = true;
    worldGroup.add(stumpInst);
  }
}

function buildTimberCreekFeatures() {
  cabinSmokePuffs = [];
  const wGeo = new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE, 1, 1); wGeo.rotateX(-Math.PI / 2);
  const wMat = getGfx().waterShader
    ? createAnimatedWaterMaterial(0x38bdf8, 0x0c4a6e, 0.78)
    : new THREE.MeshStandardMaterial({
        map: getCreekWaterTexture(),
        color: 0x38bdf8,
        emissive: 0x06354d,
        emissiveIntensity: 0.45,
        roughness: 0.14,
        metalness: 0.18,
        transparent: true,
        opacity: 0.74
      });
  const wMesh = new THREE.Mesh(wGeo, wMat); wMesh.position.y = CREEK_WATER_Y; worldGroup.add(wMesh);

  const logMat = new THREE.MeshLambertMaterial({ map: getBridgePlankTexture(), color: 0xd8b896 });
  const railMat = new THREE.MeshLambertMaterial({ color: 0x543118 });
  [-64, 62].forEach((bx) => {
    const bz = getCreekCenterZ(bx);
    const slope = (getCreekCenterZ(bx + 2) - getCreekCenterZ(bx - 2)) / 4;
    const yaw = Math.atan2(-slope, 1);
    const width = 9.2, length = 64.0, rampLen = 14.0, deckY = CREEK_WATER_Y + 2.6;
    const halfLen = length * 0.5, flatLen = length - rampLen * 2;
    const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
    const endYNeg = getBaseTerrainHeight(bx - halfLen * sinY, bz - halfLen * cosY) - 0.15;
    const endYPos = getBaseTerrainHeight(bx + halfLen * sinY, bz + halfLen * cosY) - 0.15;
    bridges.push({ x: bx, z: bz, yaw, width, length, rampLen, deckY, endYNeg, endYPos });
    const g = new THREE.Group(); g.position.set(bx, 0, bz); g.rotation.y = yaw;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.45, flatLen), logMat);
    deck.position.set(0, deckY - 0.22, 0); deck.castShadow = true; deck.receiveShadow = true; g.add(deck);
    [
      { dir: -1, endY: endYNeg },
      { dir:  1, endY: endYPos }
    ].forEach(({ dir, endY }) => {
      const rise = deckY - endY, hyp = Math.hypot(rampLen, rise), pitch = Math.atan2(rise, rampLen);
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(width, 0.45, hyp), logMat);
      ramp.position.set(0, (deckY + endY) * 0.5 - 0.22, dir * (flatLen * 0.5 + rampLen * 0.5));
      ramp.rotation.x = dir * pitch; ramp.castShadow = true; ramp.receiveShadow = true; g.add(ramp);
    });
    [-flatLen * 0.42, 0, flatLen * 0.42].forEach((pz) => {
      [-width * 0.4, width * 0.4].forEach((px) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 6.0, 6), railMat);
        post.position.set(px, deckY - 3.1, pz); g.add(post);
      });
    });
    [-width * 0.46, width * 0.46].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.65, flatLen + 4), railMat);
      rail.position.set(rx, deckY + 0.35, 0); g.add(rail);
    });
    worldGroup.add(g);
  });

  // Detailed Timber Creek Log Cabin
  const cx = -34, cz = -72, cy = getBaseTerrainHeight(cx, cz), cw = 13.0, cd = 10.0, wallH = 5.0;
  const cab = new THREE.Group(); cab.position.set(cx, cy - 0.2, cz);

  const logWallMat = new THREE.MeshLambertMaterial({ map: getLogWallTexture() });
  const roofMat = new THREE.MeshLambertMaterial({ map: getRoofShingleTexture() });
  const stoneMat = new THREE.MeshLambertMaterial({ map: getStoneChimneyTexture() });
  const trimTimberMat = new THREE.MeshLambertMaterial({ color: 0x4a2a16 });
  const darkWoodMat = new THREE.MeshLambertMaterial({ color: 0x382012 });
  const porchWoodMat = new THREE.MeshLambertMaterial({ map: getBridgePlankTexture(), color: 0xcba680 });
  const logEndMat = new THREE.MeshLambertMaterial({ color: 0xc2915f });
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const shutterMat = new THREE.MeshLambertMaterial({ color: 0x264632 });

  // River-stone foundation base (deep enough to anchor cleanly on sloped hillside)
  const found = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.6, 2.8, cd + 0.6), stoneMat);
  found.position.set(0, -0.5, 0); found.receiveShadow = true; cab.add(found);

  // Main horizontal-log walls
  const walls = new THREE.Mesh(new THREE.BoxGeometry(cw, wallH, cd), logWallMat);
  walls.position.y = 0.9 + wallH * 0.5; walls.castShadow = true; walls.receiveShadow = true; cab.add(walls);

  // Alternating saddle-notched corner log ends sticking past all 4 corners
  const endGeoX = new THREE.CylinderGeometry(0.28, 0.28, 0.72, 8); endGeoX.rotateZ(Math.PI / 2);
  const endGeoZ = new THREE.CylinderGeometry(0.28, 0.28, 0.72, 8); endGeoZ.rotateX(Math.PI / 2);
  for (let row = 0; row < 8; row++) {
    const ly = 1.2 + row * 0.62;
    [[-cw * 0.5, -cd * 0.5], [cw * 0.5, -cd * 0.5], [-cw * 0.5, cd * 0.5], [cw * 0.5, cd * 0.5]].forEach(([ex, ez]) => {
      const sx = ex < 0 ? -1 : 1, sz = ez < 0 ? -1 : 1;
      const stubX = new THREE.Mesh(endGeoX, logEndMat);
      stubX.position.set(ex + sx * 0.34, ly, ez - sz * 0.22); cab.add(stubX);
      const stubZ = new THREE.Mesh(endGeoZ, logEndMat);
      stubZ.position.set(ex - sx * 0.22, ly + 0.28, ez + sz * 0.34); cab.add(stubZ);
    });
  }

  // Triangular gable end walls (left & right ends)
  const gableH = 3.6;
  const gShape = new THREE.Shape();
  gShape.moveTo(-cd * 0.5, 0); gShape.lineTo(cd * 0.5, 0); gShape.lineTo(0, gableH); gShape.closePath();
  const gableGeo = new THREE.ShapeGeometry(gShape);
  [-cw * 0.5, cw * 0.5].forEach((gx) => {
    const gb = new THREE.Mesh(gableGeo, logWallMat);
    gb.position.set(gx, 0.9 + wallH, 0);
    gb.rotation.y = gx > 0 ? Math.PI / 2 : -Math.PI / 2;
    gb.castShadow = true; cab.add(gb);
  });

  // Pitched Gable Roof (2 overhanging shingle slopes + central ridge beam)
  const eaveX = cw + 2.0, slopeRun = cd * 0.5 + 1.35, slopeRise = gableH + 0.65;
  const slopeLen = Math.hypot(slopeRun, slopeRise), roofPitch = Math.atan2(slopeRise, slopeRun);
  [-1, 1].forEach((side) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(eaveX, 0.34, slopeLen), roofMat);
    panel.position.set(0, 0.9 + wallH + gableH - slopeRise * 0.5 + 0.22, side * (slopeRun * 0.5));
    panel.rotation.x = side * roofPitch;
    panel.castShadow = true; panel.receiveShadow = true;
    cab.add(panel);
  });
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, eaveX + 0.6, 8), trimTimberMat);
  ridge.rotation.z = Math.PI / 2; ridge.position.set(0, 0.9 + wallH + gableH + 0.15, 0); cab.add(ridge);

  // Covered Front Porch (deck, steps, timber posts, railings, sloped awning, glowing lantern)
  const porchD = 2.8, porchZ = cd * 0.5 + porchD * 0.5;
  const porchBase = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.4, 2.2, porchD), stoneMat);
  porchBase.position.set(0, -0.35, porchZ); cab.add(porchBase);
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.6, 0.24, porchD + 0.2), porchWoodMat);
  porchDeck.position.set(0, 0.85, porchZ); porchDeck.receiveShadow = true; cab.add(porchDeck);

  // Porch front steps
  for (let st = 0; st < 3; st++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.48), porchWoodMat);
    step.position.set(0, 0.62 - st * 0.26, cd * 0.5 + porchD + 0.28 + st * 0.42);
    cab.add(step);
  }

  // Porch posts, header beam, and sloped porch roof
  const postX = [-cw * 0.47, -2.0, 2.0, cw * 0.47];
  postX.forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 3.8, 8), trimTimberMat);
    post.position.set(px, 2.75, cd * 0.5 + porchD - 0.2); post.castShadow = true; cab.add(post);
  });
  const pHeader = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.8, 0.26, 0.26), trimTimberMat);
  pHeader.position.set(0, 4.65, cd * 0.5 + porchD - 0.2); cab.add(pHeader);
  const pRoof = new THREE.Mesh(new THREE.BoxGeometry(cw + 1.4, 0.22, porchD + 1.0), roofMat);
  pRoof.position.set(0, 5.15, porchZ + 0.1); pRoof.rotation.x = 0.24; pRoof.castShadow = true; cab.add(pRoof);

  // Porch railings (left & right front sections + side sections)
  [-4.1, 4.1].forEach((rx) => {
    const topR = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.12, 0.14), trimTimberMat);
    topR.position.set(rx, 2.05, cd * 0.5 + porchD - 0.2); cab.add(topR);
    const botR = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.10, 0.12), trimTimberMat);
    botR.position.set(rx, 1.15, cd * 0.5 + porchD - 0.2); cab.add(botR);
  });
  [-cw * 0.47, cw * 0.47].forEach((sx) => {
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, porchD - 0.2), trimTimberMat);
    sideR.position.set(sx, 2.05, porchZ - 0.1); cab.add(sideR);
  });

  // Front timber door with frame & porch lantern
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.55, 0.22), darkWoodMat);
  doorFrame.position.set(0, 2.7, cd * 0.5 + 0.04); cab.add(doorFrame);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.92, 3.25, 0.18), trimTimberMat);
  doorLeaf.position.set(0, 2.6, cd * 0.5 + 0.09); cab.add(doorLeaf);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.3 }));
  knob.position.set(0.66, 2.45, cd * 0.5 + 0.22); cab.add(knob);
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.28), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
  lantern.position.set(1.45, 3.85, cd * 0.5 + 0.28); cab.add(lantern);

  // Helper for framed multi-pane windows with shutters
  const addWindow = (wx, wy, wz, rotY) => {
    const wg = new THREE.Group(); wg.position.set(wx, wy, wz); wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.85, 0.18), darkWoodMat); wg.add(frame);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.16, 0.30), trimTimberMat); sill.position.set(0, -0.96, 0.06); wg.add(sill);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.52), glassMat); pane.position.z = 0.10; wg.add(pane);
    const mV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.56, 0.06), darkWoodMat); mV.position.z = 0.11; wg.add(mV);
    const mH = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.08, 0.06), darkWoodMat); mH.position.z = 0.11; wg.add(mH);
    [-1.32, 1.32].forEach((sx) => {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.72, 0.08), shutterMat); sh.position.set(sx, 0, 0.06); wg.add(sh);
    });
    cab.add(wg);
  };
  // Front, Back, and Side windows
  addWindow(-3.9, 3.3, cd * 0.5 + 0.04, 0);
  addWindow( 3.9, 3.3, cd * 0.5 + 0.04, 0);
  addWindow(-3.5, 3.3, -cd * 0.5 - 0.04, Math.PI);
  addWindow( 3.5, 3.3, -cd * 0.5 - 0.04, Math.PI);
  addWindow(-cw * 0.5 - 0.04, 3.3, 0, -Math.PI / 2);

  // River-stone Chimney + Hearth Cap + Rising Smoke Puffs (on right wall)
  const chimBase = new THREE.Mesh(new THREE.BoxGeometry(2.0, 5.4, 2.8), stoneMat);
  chimBase.position.set(cw * 0.5 + 0.7, 2.4, -0.8); chimBase.castShadow = true; cab.add(chimBase);
  const chimStack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 6.2, 1.9), stoneMat);
  chimStack.position.set(cw * 0.5 + 0.55, 7.8, -0.8); chimStack.castShadow = true; cab.add(chimStack);
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.32, 2.25), darkWoodMat);
  chimCap.position.set(cw * 0.5 + 0.55, 11.0, -0.8); cab.add(chimCap);

  const smokeGeo = new THREE.DodecahedronGeometry(0.55, 1);
  for (let sp = 0; sp < 4; sp++) {
    const sMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.36, depthWrite: false });
    const puff = new THREE.Mesh(smokeGeo, sMat);
    const worldBaseX = cx + cw * 0.5 + 0.55, worldBaseY = cy - 0.2 + 11.3, worldBaseZ = cz - 0.8;
    puff.position.set(worldBaseX, worldBaseY, worldBaseZ);
    worldGroup.add(puff);
    cabinSmokePuffs.push({ mesh: puff, mat: sMat, bx: worldBaseX, by: worldBaseY, bz: worldBaseZ, phase: sp * 0.25 });
  }

  // Stacked Firewood Pile tucked under left eave
  const fwGeo = new THREE.CylinderGeometry(0.16, 0.16, 1.25, 6); fwGeo.rotateZ(Math.PI / 2);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5 - r; c++) {
      const fl = new THREE.Mesh(fwGeo, logEndMat);
      fl.position.set(-cw * 0.5 - 0.72, 1.05 + r * 0.28, -3.4 + (c + r * 0.5) * 0.34);
      cab.add(fl);
    }
  }

  worldGroup.add(cab);
  boxObstacles.push({ x: cx, z: cz + 1.2, hw: cw * 0.5 + 0.6, hd: cd * 0.5 + 1.6 });
}
