'use strict';

// Pine Valley arena: textures, sky, forest details, and 4-way ramps

function createRampTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b5a2b'; ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) { ctx.fillStyle = y % 32 === 0 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.05)'; ctx.fillRect(0, y, 256, 2); }
  ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, 0, 14, 256); ctx.fillRect(242, 0, 14, 256);
  ctx.strokeStyle = '#fde047'; ctx.lineWidth = 14; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  [195, 130, 65].forEach((cy) => { ctx.beginPath(); ctx.moveTo(64, cy + 28); ctx.lineTo(128, cy - 22); ctx.lineTo(192, cy + 28); ctx.stroke(); });
  return new THREE.CanvasTexture(c);
}

let cachedPineGroundTex = null;
function getPineValleyGroundTexture() {
  if (cachedPineGroundTex) return cachedPineGroundTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e6e8e2'; ctx.fillRect(0, 0, 256, 256);
  let s = 1337;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 2400; i++) {
    const x = r() * 256, y = r() * 256, w = 1 + r() * 3, h = 1 + r() * 3;
    const v = Math.floor(206 + r() * 44);
    ctx.fillStyle = `rgb(${v},${Math.min(255, v + 4)},${Math.max(190, v - 6)})`;
    ctx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 420; i++) {
    const x = r() * 256, y = r() * 256;
    ctx.strokeStyle = r() > 0.5 ? 'rgba(180,195,165,0.45)' : 'rgba(255,255,245,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 4, y - 4 - r() * 5); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(44, 44);
  cachedPineGroundTex = tex;
  return tex;
}

let cachedRockTex = null;
function getRockTexture() {
  if (cachedRockTex) return cachedRockTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9aa2ab'; ctx.fillRect(0, 0, 128, 128);
  let s = 7711;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 700; i++) {
    const v = Math.floor(110 + r() * 85);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(r() * 128, r() * 128, 2 + r() * 5, 2 + r() * 4);
  }
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = 'rgba(72, 115, 62, 0.32)';
    ctx.beginPath(); ctx.arc(r() * 128, r() * 128, 3 + r() * 8, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  cachedRockTex = tex;
  return tex;
}

let cachedPineSkyTex = null;
function getPineValleySkyTexture() {
  if (cachedPineSkyTex) return cachedPineSkyTex;
  const c = document.createElement('canvas'); c.width = 32; c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1d6ec2');
  grad.addColorStop(0.32, '#4ba3eb');
  grad.addColorStop(0.50, '#9bd4fa');
  grad.addColorStop(0.56, '#dceffb');
  grad.addColorStop(0.66, '#b8d5c2');
  grad.addColorStop(1.0, '#5a7852');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 32, 256);
  cachedPineSkyTex = new THREE.CanvasTexture(c);
  return cachedPineSkyTex;
}

function buildPineValleySky() {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(680, 24, 16),
    new THREE.MeshBasicMaterial({ map: getPineValleySkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false })
  );
  worldGroup.add(dome);

  // Glowing sun disc matching directional light direction (110, 165, 85)
  const sunDir = new THREE.Vector3(110, 165, 85).normalize();
  const sunPos = sunDir.clone().multiplyScalar(540);
  const sunCanvas = document.createElement('canvas'); sunCanvas.width = 128; sunCanvas.height = 128;
  const sctx = sunCanvas.getContext('2d');
  const sg = sctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  sg.addColorStop(0.0, 'rgba(255,254,235,1.0)');
  sg.addColorStop(0.28, 'rgba(255,246,195,0.9)');
  sg.addColorStop(0.58, 'rgba(255,232,160,0.28)');
  sg.addColorStop(1.0, 'rgba(255,232,160,0.0)');
  sctx.fillStyle = sg; sctx.fillRect(0, 0, 128, 128);
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sunCanvas), transparent: true, fog: false, depthWrite: false }));
  sunSprite.position.copy(sunPos);
  sunSprite.scale.set(135, 135, 1);
  worldGroup.add(sunSprite);
}

let cachedPineBarkTex = null;
function getPineBarkTexture() {
  if (cachedPineBarkTex) return cachedPineBarkTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4a2e1b'; ctx.fillRect(0, 0, 128, 256);
  let s = 3141;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 90; i++) {
    const x = r() * 128, w = 2 + r() * 5;
    ctx.fillStyle = r() > 0.45 ? 'rgba(32,18,10,0.65)' : 'rgba(112,74,46,0.45)';
    ctx.fillRect(x, 0, w, 256);
  }
  for (let i = 0; i < 420; i++) {
    const x = r() * 128, y = r() * 256, w = 2 + r() * 4, h = 8 + r() * 24;
    const v = r();
    ctx.fillStyle = v < 0.35 ? 'rgba(26,14,8,0.55)' : (v < 0.75 ? 'rgba(94,60,36,0.45)' : 'rgba(132,90,56,0.35)');
    ctx.fillRect(x, y, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  cachedPineBarkTex = tex;
  return tex;
}

let cachedPineBoughTex = null;
function getPineBoughTexture() {
  if (cachedPineBoughTex) return cachedPineBoughTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);
  let s = 6174;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

  // Draw 10 overlapping drooping pine branch fronds around the 360-degree wrap
  const fronds = 10;
  const drawNeedleCluster = (cx, cy, len, spread, col) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let k = -3; k <= 3; k++) {
      const ang = Math.PI * 0.5 + k * spread + (r() - 0.5) * 0.14;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      ctx.stroke();
    }
  };

  for (let f = 0; f < fronds; f++) {
    const baseX = (f + 0.5) * (512 / fronds) + (r() - 0.5) * 14;
    const maxDepth = 185 + r() * 62;
    const widthBase = 34 + r() * 14;

    // Draw wrapped at -512, 0, +512 so seam is invisible
    [-512, 0, 512].forEach((ox) => {
      const fx = baseX + ox;
      if (fx < -80 || fx > 592) return;

      // Dark inner woody twig
      ctx.strokeStyle = '#3b2414';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(fx, 0);
      ctx.lineTo(fx + (r() - 0.5) * 8, maxDepth * 0.72);
      ctx.stroke();

      // Layered feathery needle clusters from top (inner) to bottom (outer tips)
      for (let row = 0; row < 18; row++) {
        const t = row / 17;
        const y = t * maxDepth;
        const halfW = widthBase * (1 - t * 0.78);
        const tufts = Math.max(2, Math.round(5 - t * 3));
        for (let j = 0; j < tufts; j++) {
          const u = tufts === 1 ? 0 : (j / (tufts - 1)) * 2 - 1;
          const nx = fx + u * halfW + (r() - 0.5) * 6;
          const ny = y + (r() - 0.5) * 8;
          const light = Math.floor(42 + t * 52 + r() * 24);
          const g = Math.min(185, Math.floor(72 + t * 72 + r() * 28));
          const b = Math.floor(34 + t * 30 + r() * 16);
          drawNeedleCluster(nx, ny, 16 + (1 - t) * 14 + r() * 8, 0.24, `rgb(${light},${g},${b})`);
        }
      }
    });
  }

  // Solid dense collar at very top (inner trunk attachment) so there's no hollow gap
  const collar = ctx.createLinearGradient(0, 0, 0, 44);
  collar.addColorStop(0.0, 'rgba(28, 56, 30, 0.98)');
  collar.addColorStop(0.7, 'rgba(34, 68, 36, 0.85)');
  collar.addColorStop(1.0, 'rgba(34, 68, 36, 0.0)');
  ctx.fillStyle = collar;
  ctx.fillRect(0, 0, 512, 44);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedPineBoughTex = tex;
  return tex;
}

let cachedOakLeafTex = null;
function getOakLeafTexture() {
  if (cachedOakLeafTex) return cachedOakLeafTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  let s = 4829;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

  // Paint layered, feathery oak-leaf clusters radiating from center with alpha cutout edges
  for (let i = 0; i < 150; i++) {
    const ang = r() * Math.PI * 2;
    const dist = Math.pow(r(), 0.72) * 96;
    const lx = 128 + Math.cos(ang) * dist;
    const ly = 128 + Math.sin(ang) * dist;
    const rad = 11 + r() * 14;
    const outer = dist / 96;
    const red = Math.floor(42 + outer * 46 + r() * 24);
    const grn = Math.min(198, Math.floor(82 + outer * 68 + r() * 28));
    const blu = Math.floor(26 + outer * 22 + r() * 14);
    ctx.fillStyle = `rgb(${red},${grn},${blu})`;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang + (r() - 0.5) * 0.9);
    // Lobed oak-leaf silhouette (3 overlapping ovals)
    ctx.beginPath();
    ctx.ellipse(0, 0, rad * 1.15, rad * 0.58, 0, 0, Math.PI * 2);
    ctx.ellipse(-rad * 0.35, -rad * 0.35, rad * 0.55, rad * 0.35, -0.5, 0, Math.PI * 2);
    ctx.ellipse(rad * 0.35, rad * 0.35, rad * 0.55, rad * 0.35, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  cachedOakLeafTex = tex;
  return tex;
}

function buildPineValleyDetails(rand) {
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  // 1. Instanced Mixed Forest: Varied Pines (tall/skinny to wide/full) + Feathery Oaks
  const pineTrees = [];
  const oakTrees = [];
  const makeTreeSpec = (x, y, z, baseSc, isRim) => {
    const isOak = rand() < 0.25;
    if (isOak) {
      const scX = baseSc * (0.88 + rand() * 0.42);
      const scY = baseSc * (0.82 + rand() * 0.36);
      return { isOak: true, x, y, z, scX, scY, ry: rand() * Math.PI * 2, leanX: (rand() - 0.5) * 0.06, leanZ: (rand() - 0.5) * 0.06, shade: rand() };
    }
    // Pine silhouette variety: skinny tall spires, medium, and fuller pines
    const style = rand();
    let scX, scY;
    if (style < 0.36) {
      // Tall & skinny alpine spire
      scX = baseSc * (0.58 + rand() * 0.22);
      scY = baseSc * (1.18 + rand() * 0.45);
    } else if (style < 0.72) {
      // Classic balanced pine
      scX = baseSc * (0.82 + rand() * 0.28);
      scY = baseSc * (0.92 + rand() * 0.34);
    } else {
      // Shorter, fuller pine
      scX = baseSc * (1.05 + rand() * 0.26);
      scY = baseSc * (0.78 + rand() * 0.24);
    }
    return { isOak: false, x, y, z, scX, scY, ry: rand() * Math.PI * 2, leanX: (rand() - 0.5) * 0.06, leanZ: (rand() - 0.5) * 0.06, shade: rand() };
  };

  let n = 0, att = 0;
  while (n < 120 && att < 950) {
    att++;
    const a = rand() * Math.PI * 2, r = 26 + rand() * (BOWL_START_RADIUS - 14), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z) < 22 || Math.abs(Math.hypot(x, z) - 72) < 12 || getTrailFactor(x, z) > 0.35) continue;
    if (ramps.some((rp) => Math.hypot(x - rp.x, z - rp.z) < 16)) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < 9.5)) continue;
    const y = getBaseTerrainHeight(x, z), baseSc = 0.85 + rand() * 0.52;
    const spec = makeTreeSpec(x, y - 0.25, z, baseSc, false);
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
    const y = getBaseTerrainHeight(x, z), baseSc = 1.05 + rand() * 0.65;
    const spec = makeTreeSpec(x, y - 0.4, z, baseSc, true);
    if (spec.isOak) oakTrees.push(spec);
    else pineTrees.push(spec);
  }

  const barkMat = new THREE.MeshLambertMaterial({ map: getPineBarkTexture() });

  // 1A. Instanced Varied Pines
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
      { y: 2.9, r: 1.08, h: 1.15, lum: 0.82 },
      { y: 4.1, r: 0.96, h: 1.10, lum: 0.88 },
      { y: 5.3, r: 0.84, h: 1.05, lum: 0.94 },
      { y: 6.4, r: 0.70, h: 1.00, lum: 1.00 },
      { y: 7.4, r: 0.55, h: 0.95, lum: 1.06 },
      { y: 8.3, r: 0.40, h: 0.90, lum: 1.12 },
      { y: 9.1, r: 0.24, h: 0.85, lum: 1.16 }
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

        const tint = tr.lum * (0.86 + t.shade * 0.24);
        tmpCol.setRGB(
          Math.min(1.2, tint * (0.94 + hueShift)),
          Math.min(1.2, tint * (1.02 - hueShift * 0.3)),
          Math.min(1.2, tint * (0.92 - hueShift * 0.5))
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

  // 1B. Instanced Feathery Oak Trees (sturdy forked trunk + crossed leafy crown)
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
    // 9 crossed leaf cards per oak crown (forming a full, feathery 3D canopy from every angle)
    const crownOffsets = [
      { x:  0.0, y: 6.4, z:  0.0, s: 1.25, rx: 0.15, ry: 0.0,  rz: 0.0,  lum: 1.12 },
      { x:  0.0, y: 6.4, z:  0.0, s: 1.25, rx: 0.15, ry: 1.57, rz: 0.0,  lum: 1.08 },
      { x:  1.7, y: 5.5, z:  1.1, s: 1.05, rx: 0.25, ry: 0.6,  rz: -0.2, lum: 1.02 },
      { x: -1.8, y: 5.4, z:  1.0, s: 1.05, rx: 0.20, ry: 2.1,  rz: 0.2,  lum: 0.96 },
      { x:  1.5, y: 5.3, z: -1.6, s: 1.02, rx: -0.2, ry: 1.2,  rz: -0.15,lum: 0.94 },
      { x: -1.6, y: 5.6, z: -1.4, s: 1.08, rx: -0.2, ry: 2.7,  rz: 0.15, lum: 1.00 },
      { x:  0.2, y: 7.5, z:  0.3, s: 0.98, rx: 0.35, ry: 0.8,  rz: 0.1,  lum: 1.18 },
      { x: -0.3, y: 7.4, z: -0.2, s: 0.95, rx: -0.3, ry: 2.4,  rz: -0.1, lum: 1.16 },
      { x:  0.0, y: 5.8, z:  0.0, s: 1.32, rx: Math.PI * 0.46, ry: 0.4, rz: 0.0, lum: 0.90 }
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

      // 3 spreading limbs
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

      // Feathery oak crown with warm green / olive / sunlit-gold tint variety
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

        const tint = co.lum * (0.86 + warm * 0.24);
        tmpCol.setRGB(
          Math.min(1.25, tint * (0.98 + warm * 0.14)),
          Math.min(1.25, tint * (1.04 + warm * 0.04)),
          Math.min(1.25, tint * (0.78 - warm * 0.08))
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

  // 2. Instanced Textured Boulders (45 main boulders + 45 small non-colliding accent stones)
  const rocks = [];
  let rk = 0, ra = 0;
  while (rk < 45 && ra < 650) {
    ra++;
    const a = rand() * Math.PI * 2, r = 28 + rand() * (BOWL_START_RADIUS - 16), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(Math.hypot(x, z) - 72) < 12 || getTrailFactor(x, z) > 0.35) continue;
    if (ramps.some((rp) => Math.hypot(x - rp.x, z - rp.z) < 15)) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 7)) continue;
    const y = getBaseTerrainHeight(x, z), sc = 0.8 + rand() * 0.95;
    rocks.push({ x, y: y + 0.55 * sc, z, rx: rand() * 3, ry: rand() * 3, rz: rand() * 3, sx: sc * 1.25, sy: sc * 0.8, sz: sc, tint: 0.82 + rand() * 0.28 });
    obstacles.push({ x, z, radius: 1.65 * sc });
    const subA = rand() * Math.PI * 2, subD = 1.6 * sc + 0.6;
    const sx2 = x + Math.cos(subA) * subD, sz2 = z + Math.sin(subA) * subD;
    const sy2 = getBaseTerrainHeight(sx2, sz2), sc2 = 0.35 + rand() * 0.4;
    rocks.push({ x: sx2, y: sy2 + 0.25 * sc2, z: sz2, rx: rand() * 3, ry: rand() * 3, rz: rand() * 3, sx: sc2 * 1.2, sy: sc2 * 0.7, sz: sc2, tint: 0.78 + rand() * 0.25 });
    rk++;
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
    tmpCol.setRGB(b.tint * 0.85, b.tint * 0.88, b.tint * 0.90);
    rockInst.setColorAt(i, tmpCol);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  worldGroup.add(rockInst);

  // 3. Decorative Tree Stumps (low-profile, off-trail)
  const stumpGeo = new THREE.CylinderGeometry(0.55, 0.72, 0.85, 7);
  const stumpMat = new THREE.MeshLambertMaterial({ color: 0x6b4423, flatShading: true });
  const stumpPts = [];
  for (let i = 0; i < 24; i++) {
    const a = rand() * Math.PI * 2, r = 34 + rand() * (BOWL_START_RADIUS - 24);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (getTrailFactor(x, z) > 0.25 || Math.abs(Math.hypot(x, z) - 72) < 12) continue;
    if (ramps.some((rp) => Math.hypot(x - rp.x, z - rp.z) < 15)) continue;
    stumpPts.push({ x, y: getBaseTerrainHeight(x, z), z, ry: rand() * Math.PI * 2, sc: 0.75 + rand() * 0.55 });
  }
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

function buildPineValleyRamps() {
  const rampTex = createRampTexture();
  const sideMat = new THREE.MeshLambertMaterial({ map: rampTex });
  const topMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });
  const poleMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
  const flagMat = new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide });
  const specs = [
    { x: 0,   z: -48, yaw: 0,              width: 19, length: 19, height: 4.2, topRatio: 0.24 },
    { x: 78,  z: 18,  yaw: Math.PI * 0.25, width: 19, length: 19, height: 4.3, topRatio: 0.24 },
    { x: -82, z: -24, yaw: -Math.PI * 0.2, width: 19, length: 19, height: 4.3, topRatio: 0.24 },
    { x: 28,  z: 96,  yaw: Math.PI * 0.15, width: 18, length: 18, height: 4.1, topRatio: 0.24 },
    { x: -45, z: 112, yaw: Math.PI * 0.3,  width: 18, length: 18, height: 4.1, topRatio: 0.24 }
  ];
  specs.forEach((s) => {
    const baseY = getBaseTerrainHeight(s.x, s.z) - 0.35;
    ramps.push({ ...s, baseY });
    const g = new THREE.Group(); g.position.set(s.x, baseY, s.z); g.rotation.y = s.yaw;
    const bR = (s.width * 0.5) * Math.SQRT2, tR = (s.width * 0.5 * s.topRatio) * Math.SQRT2;
    const pyr = new THREE.Mesh(new THREE.CylinderGeometry(tR, bR, s.height, 4, 1, true), sideMat);
    pyr.position.y = s.height * 0.5; pyr.rotation.y = Math.PI / 4; pyr.castShadow = true; pyr.receiveShadow = true; g.add(pyr);
    const padW = s.width * s.topRatio;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.14, padW), topMat); pad.position.y = s.height; g.add(pad);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(padW + 0.5, 0.08, padW + 0.5), trimMat); rim.position.y = s.height - 0.04; g.add(rim);
    const hw = s.width * 0.5 - 0.5;
    [[-hw,-hw],[hw,-hw],[-hw,hw],[hw,hw]].forEach(([cx, cz]) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6), poleMat); p.position.set(cx, 1.2, cz); g.add(p);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.5), flagMat); fl.position.set(cx + 0.45, 2.1, cz); g.add(fl);
    });
    worldGroup.add(g);
  });
}
