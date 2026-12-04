'use strict';

// Frozen Basin arena: snow, frozen lake, igloos, and Santa's Workshop

let cachedSnowGroundTex = null;
function getSnowGroundTexture() {
  if (cachedSnowGroundTex) return cachedSnowGroundTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#eef4fa'; ctx.fillRect(0, 0, 256, 256);
  let s = 5501;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  // Soft wind-drifted snow ripples
  for (let y = 0; y < 256; y += 12) {
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const wy = y + Math.sin((x / 256) * Math.PI * 2) * 3.0;
      if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const wy = y + 4.5 + Math.sin((x / 256) * Math.PI * 2) * 3.0;
      if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
    }
    ctx.strokeStyle = 'rgba(186,208,228,0.28)'; ctx.lineWidth = 2.4; ctx.stroke();
  }
  // Crisp frost sparkle grain
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = r() > 0.45 ? 'rgba(255,255,255,0.75)' : 'rgba(198,218,238,0.38)';
    ctx.fillRect(r() * 256, r() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(44, 44);
  cachedSnowGroundTex = tex;
  return tex;
}

let cachedFrozenIceTex = null;
function getFrozenIceTexture() {
  if (cachedFrozenIceTex) return cachedFrozenIceTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b4e4fb'; ctx.fillRect(0, 0, 256, 256);
  let s = 6619;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  // Soft frosted patches
  for (let i = 0; i < 36; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(235,248,255,0.25)' : 'rgba(125,195,232,0.20)';
    ctx.beginPath(); ctx.arc(r() * 256, r() * 256, 14 + r() * 34, 0, Math.PI * 2); ctx.fill();
  }
  // Crisp glacial fracture lines
  ctx.strokeStyle = 'rgba(240,250,255,0.58)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 22; i++) {
    let x = r() * 256, y = r() * 256;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let seg = 0; seg < 4; seg++) {
      x += (r() - 0.5) * 48; y += (r() - 0.5) * 48;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedFrozenIceTex = tex;
  return tex;
}

let cachedFrozenSkyTex = null;
function getFrozenSkyTexture() {
  if (cachedFrozenSkyTex) return cachedFrozenSkyTex;
  const c = document.createElement('canvas'); c.width = 32; c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1e4d8c');
  grad.addColorStop(0.30, '#5a99d6');
  grad.addColorStop(0.48, '#b8dcf7');
  grad.addColorStop(0.56, '#e6f2fc');
  grad.addColorStop(0.66, '#d2e2f0');
  grad.addColorStop(1.0, '#8ca4bc');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 32, 256);
  cachedFrozenSkyTex = new THREE.CanvasTexture(c);
  return cachedFrozenSkyTex;
}

function buildFrozenBasinSky() {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(680, 24, 16),
    new THREE.MeshBasicMaterial({ map: getFrozenSkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false })
  );
  worldGroup.add(dome);
  const sunDir = new THREE.Vector3(110, 145, 85).normalize();
  const sunPos = sunDir.clone().multiplyScalar(540);
  const sunCanvas = document.createElement('canvas'); sunCanvas.width = 128; sunCanvas.height = 128;
  const sctx = sunCanvas.getContext('2d');
  const sg = sctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  sg.addColorStop(0.0, 'rgba(255,255,250,1.0)');
  sg.addColorStop(0.30, 'rgba(232,246,255,0.92)');
  sg.addColorStop(0.62, 'rgba(195,228,255,0.32)');
  sg.addColorStop(1.0, 'rgba(195,228,255,0.0)');
  sctx.fillStyle = sg; sctx.fillRect(0, 0, 128, 128);
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sunCanvas), transparent: true, fog: false, depthWrite: false }));
  sunSprite.position.copy(sunPos);
  sunSprite.scale.set(130, 130, 1);
  worldGroup.add(sunSprite);
}

let cachedSnowyPineBoughTex = null;
function getSnowyPineBoughTexture() {
  if (cachedSnowyPineBoughTex) return cachedSnowyPineBoughTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);
  let s = 7177;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

  const fronds = 10;
  const drawNeedleCluster = (cx, cy, len, spread, col, lw) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw || 2.2;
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
    [-512, 0, 512].forEach((ox) => {
      const fx = baseX + ox;
      if (fx < -80 || fx > 592) return;
      ctx.strokeStyle = '#3b2414'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(fx, 0); ctx.lineTo(fx + (r() - 0.5) * 8, maxDepth * 0.72); ctx.stroke();

      for (let row = 0; row < 18; row++) {
        const t = row / 17;
        const y = t * maxDepth;
        const halfW = widthBase * (1 - t * 0.78);
        const tufts = Math.max(2, Math.round(5 - t * 3));
        for (let j = 0; j < tufts; j++) {
          const u = tufts === 1 ? 0 : (j / (tufts - 1)) * 2 - 1;
          const nx = fx + u * halfW + (r() - 0.5) * 6;
          const ny = y + (r() - 0.5) * 8;
          // Cool dark spruce underneath
          const red = Math.floor(24 + t * 26 + r() * 16);
          const grn = Math.min(138, Math.floor(64 + t * 44 + r() * 20));
          const blu = Math.floor(54 + t * 34 + r() * 18);
          drawNeedleCluster(nx, ny, 16 + (1 - t) * 14 + r() * 8, 0.24, `rgb(${red},${grn},${blu})`, 2.3);
          // Crisp snow dusting along outer & sunlit needle tips
          if (t > 0.34 && r() < 0.72) {
            const snowB = Math.floor(228 + r() * 26);
            drawNeedleCluster(nx, ny - 2, 11 + (1 - t) * 8 + r() * 5, 0.22, `rgb(${snowB - 8},${snowB},${Math.min(255, snowB + 8)})`, 2.6);
          }
        }
      }
    });
  }
  const collar = ctx.createLinearGradient(0, 0, 0, 44);
  collar.addColorStop(0.0, 'rgba(205, 224, 240, 0.96)');
  collar.addColorStop(0.55, 'rgba(34, 72, 62, 0.90)');
  collar.addColorStop(1.0, 'rgba(34, 72, 62, 0.0)');
  ctx.fillStyle = collar; ctx.fillRect(0, 0, 512, 44);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedSnowyPineBoughTex = tex;
  return tex;
}

let cachedIceBlockTex = null;
function getIceBlockTexture() {
  if (cachedIceBlockTex) return cachedIceBlockTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d4e8f7'; ctx.fillRect(0, 0, 256, 256);
  let s = 8231;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const rows = 8, rh = 256 / rows;
  for (let row = 0; row < rows; row++) {
    const y = row * rh, off = (row % 2) * 32;
    for (let x = -32; x < 288; x += 64) {
      const v = Math.floor(230 + r() * 22);
      ctx.fillStyle = `rgb(${v - 8},${v},${Math.min(255, v + 8)})`;
      ctx.fillRect(x + off + 2, y + 2, 60, rh - 4);
      ctx.strokeStyle = 'rgba(130,175,212,0.62)'; ctx.lineWidth = 2.5;
      ctx.strokeRect(x + off + 1, y + 1, 62, rh - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  cachedIceBlockTex = tex;
  return tex;
}

let cachedWorkshopWallTex = null;
function getWorkshopWallTexture() {
  if (cachedWorkshopWallTex) return cachedWorkshopWallTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const planks = 10, ph = 256 / planks;
  let s = 9103;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let row = 0; row < planks; row++) {
    const y = row * ph, v = Math.floor((r() - 0.5) * 18);
    ctx.fillStyle = `rgb(${168 + v},${32 + Math.floor(v * 0.4)},${34 + Math.floor(v * 0.4)})`;
    ctx.fillRect(0, y, 256, ph);
    ctx.fillStyle = 'rgba(65,10,12,0.52)';
    ctx.fillRect(0, y + ph - 2.5, 256, 2.5);
    ctx.fillStyle = 'rgba(255,180,170,0.12)';
    ctx.fillRect(0, y + 2, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  cachedWorkshopWallTex = tex;
  return tex;
}

let cachedCandyCaneTex = null;
function getCandyCaneTexture() {
  if (cachedCandyCaneTex) return cachedCandyCaneTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 64, 128);
  ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 14;
  for (let y = -64; y < 192; y += 32) {
    ctx.beginPath(); ctx.moveTo(-10, y); ctx.lineTo(74, y + 42); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  cachedCandyCaneTex = tex;
  return tex;
}

function createWorkshopSignTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#14532d'; ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#fef9c3'; ctx.font = 'bold 42px Chakra Petch, Inter, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText("SANTA'S WORKSHOP", 256, 66);
  return new THREE.CanvasTexture(c);
}

function buildSantasWorkshop() {
  const cx = -24, cz = -84, cy = getBaseTerrainHeight(cx, cz), cw = 15.0, cd = 11.0, wallH = 5.4;
  const ws = new THREE.Group();
  ws.position.set(cx, cy - 0.25, cz);

  const wallMat = new THREE.MeshLambertMaterial({ map: getWorkshopWallTexture() });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const greenTrimMat = new THREE.MeshLambertMaterial({ color: 0x166534 });
  const roofSnowMat = new THREE.MeshLambertMaterial({ map: getSnowGroundTexture(), color: 0xffffff });
  const stoneMat = new THREE.MeshLambertMaterial({ map: getStoneChimneyTexture() });
  const darkWoodMat = new THREE.MeshLambertMaterial({ color: 0x451a03 });
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const candyMat = new THREE.MeshLambertMaterial({ map: getCandyCaneTexture() });

  // Stone foundation anchored deeply into the snowy hill
  const found = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.8, 3.0, cd + 0.8), stoneMat);
  found.position.set(0, -0.55, 0); found.receiveShadow = true; ws.add(found);

  // Main festive red timber walls
  const walls = new THREE.Mesh(new THREE.BoxGeometry(cw, wallH, cd), wallMat);
  walls.position.y = 0.95 + wallH * 0.5; walls.castShadow = true; walls.receiveShadow = true; ws.add(walls);

  // Crisp white vertical corner trim boards
  [[-cw * 0.5, -cd * 0.5], [cw * 0.5, -cd * 0.5], [-cw * 0.5, cd * 0.5], [cw * 0.5, cd * 0.5]].forEach(([tx, tz]) => {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.45, wallH + 0.1, 0.45), trimMat);
    trim.position.set(tx, 0.95 + wallH * 0.5, tz); ws.add(trim);
  });

  // Triangular gable ends (left & right)
  const gableH = 4.2;
  const gShape = new THREE.Shape();
  gShape.moveTo(-cd * 0.5, 0); gShape.lineTo(cd * 0.5, 0); gShape.lineTo(0, gableH); gShape.closePath();
  const gableGeo = new THREE.ShapeGeometry(gShape);
  [-cw * 0.5, cw * 0.5].forEach((gx) => {
    const gb = new THREE.Mesh(gableGeo, wallMat);
    gb.position.set(gx, 0.95 + wallH, 0);
    gb.rotation.y = gx > 0 ? Math.PI / 2 : -Math.PI / 2;
    gb.castShadow = true; ws.add(gb);
  });

  // Snow-blanketed steep gable roof + evergreen fascia trim
  const eaveX = cw + 2.4, slopeRun = cd * 0.5 + 1.5, slopeRise = gableH + 0.8;
  const slopeLen = Math.hypot(slopeRun, slopeRise), roofPitch = Math.atan2(slopeRise, slopeRun);
  [-1, 1].forEach((side) => {
    const roofBase = new THREE.Mesh(new THREE.BoxGeometry(eaveX, 0.32, slopeLen), greenTrimMat);
    roofBase.position.set(0, 0.95 + wallH + gableH - slopeRise * 0.5 + 0.12, side * (slopeRun * 0.5));
    roofBase.rotation.x = side * roofPitch;
    roofBase.castShadow = true; ws.add(roofBase);

    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(eaveX + 0.25, 0.36, slopeLen + 0.2), roofSnowMat);
    snowCap.position.set(0, 0.95 + wallH + gableH - slopeRise * 0.5 + 0.44, side * (slopeRun * 0.5));
    snowCap.rotation.x = side * roofPitch;
    snowCap.receiveShadow = true; ws.add(snowCap);
  });
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, eaveX + 0.4, 8), roofSnowMat);
  ridge.rotation.z = Math.PI / 2; ridge.position.set(0, 0.95 + wallH + gableH + 0.42, 0); ws.add(ridge);

  // Festive Roof Clock / Bell Tower Cupola
  const cupola = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 2.6), trimMat);
  cupola.position.set(0, 0.95 + wallH + gableH + 0.8, 0); cupola.castShadow = true; ws.add(cupola);
  const cupolaRoof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.2, 4), greenTrimMat);
  cupolaRoof.position.set(0, 0.95 + wallH + gableH + 2.9, 0); cupolaRoof.rotation.y = Math.PI / 4; ws.add(cupolaRoof);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
  star.position.set(0, 0.95 + wallH + gableH + 4.3, 0); ws.add(star);

  // Covered Front Porch with Candy-Cane Pillars & "SANTA'S WORKSHOP" Sign
  const porchD = 3.0, porchZ = cd * 0.5 + porchD * 0.5;
  const porchBase = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.4, 2.4, porchD), stoneMat);
  porchBase.position.set(0, -0.45, porchZ); ws.add(porchBase);
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.6, 0.26, porchD + 0.2), darkWoodMat);
  porchDeck.position.set(0, 0.88, porchZ); porchDeck.receiveShadow = true; ws.add(porchDeck);

  for (let st = 0; st < 3; st++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 0.52), darkWoodMat);
    step.position.set(0, 0.64 - st * 0.26, cd * 0.5 + porchD + 0.30 + st * 0.45);
    ws.add(step);
  }

  [-cw * 0.46, -2.4, 2.4, cw * 0.46].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 4.0, 10), candyMat);
    post.position.set(px, 2.9, cd * 0.5 + porchD - 0.22); post.castShadow = true; ws.add(post);
  });
  const pRoof = new THREE.Mesh(new THREE.BoxGeometry(cw + 1.6, 0.32, porchD + 1.1), roofSnowMat);
  pRoof.position.set(0, 5.25, porchZ + 0.1); pRoof.rotation.x = 0.22; pRoof.castShadow = true; ws.add(pRoof);

  // Overhead "SANTA'S WORKSHOP" sign board
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 1.55, 0.22),
    new THREE.MeshLambertMaterial({ map: createWorkshopSignTexture() })
  );
  signBoard.position.set(0, 5.75, cd * 0.5 + porchD - 0.05); ws.add(signBoard);

  // Front Double Door + Wreath + Glowing Lanterns
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.7, 0.24), trimMat);
  doorFrame.position.set(0, 2.8, cd * 0.5 + 0.05); ws.add(doorFrame);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(2.35, 3.35, 0.20), greenTrimMat);
  doorLeaf.position.set(0, 2.7, cd * 0.5 + 0.10); ws.add(doorLeaf);
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.16, 8, 16), new THREE.MeshLambertMaterial({ color: 0x15803d }));
  wreath.position.set(0, 3.25, cd * 0.5 + 0.28); ws.add(wreath);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.14), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  bow.position.set(0, 3.75, cd * 0.5 + 0.34); ws.add(bow);
  [-1.85, 1.85].forEach((lx) => {
    const lant = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.44, 0.30), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    lant.position.set(lx, 3.9, cd * 0.5 + 0.30); ws.add(lant);
  });

  // Stacked colorful gift boxes on the front porch
  const gifts = [
    { x: -5.2, z: porchZ - 0.1, s: 1.05, col: 0x2563eb, rib: 0xfacc15 },
    { x: -4.1, z: porchZ + 0.2, s: 0.78, col: 0x16a34a, rib: 0xef4444 },
    { x: -4.8, z: porchZ - 0.05, s: 0.65, yOff: 0.92, col: 0xeab308, rib: 0xdc2626 },
    { x:  5.0, z: porchZ + 0.1, s: 0.95, col: 0x9333ea, rib: 0xfef08a },
    { x:  4.0, z: porchZ - 0.15, s: 0.72, col: 0xdc2626, rib: 0xffffff }
  ];
  gifts.forEach((gf) => {
    const gg = new THREE.Group();
    gg.position.set(gf.x, 1.0 + (gf.yOff || 0) + gf.s * 0.5, gf.z);
    gg.rotation.y = gf.x * 0.4;
    const bx = new THREE.Mesh(new THREE.BoxGeometry(gf.s, gf.s, gf.s), new THREE.MeshLambertMaterial({ color: gf.col }));
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(gf.s + 0.06, gf.s + 0.04, gf.s * 0.22), new THREE.MeshBasicMaterial({ color: gf.rib }));
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(gf.s * 0.22, gf.s + 0.04, gf.s + 0.06), new THREE.MeshBasicMaterial({ color: gf.rib }));
    gg.add(bx, r1, r2); ws.add(gg);
  });

  // Glowing Multi-Pane Windows with Evergreen Shutters
  const addWindow = (wx, wy, wz, rotY) => {
    const wg = new THREE.Group(); wg.position.set(wx, wy, wz); wg.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.95, 0.20), trimMat); wg.add(frame);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.62), glassMat); pane.position.z = 0.11; wg.add(pane);
    const mV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.66, 0.06), trimMat); mV.position.z = 0.12; wg.add(mV);
    const mH = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.08, 0.06), trimMat); mH.position.z = 0.12; wg.add(mH);
    [-1.38, 1.38].forEach((sx) => {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.82, 0.08), greenTrimMat); sh.position.set(sx, 0, 0.06); wg.add(sh);
    });
    ws.add(wg);
  };
  addWindow(-4.5, 3.45, cd * 0.5 + 0.05, 0);
  addWindow( 4.5, 3.45, cd * 0.5 + 0.05, 0);
  addWindow(-4.0, 3.45, -cd * 0.5 - 0.05, Math.PI);
  addWindow( 4.0, 3.45, -cd * 0.5 - 0.05, Math.PI);
  addWindow(-cw * 0.5 - 0.05, 3.45, 0, -Math.PI / 2);

  // Tall Stone Chimney + Rising Cozy Smoke Puffs (right side)
  const chimBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 5.8, 3.0), stoneMat);
  chimBase.position.set(cw * 0.5 + 0.75, 2.6, -1.0); chimBase.castShadow = true; ws.add(chimBase);
  const chimStack = new THREE.Mesh(new THREE.BoxGeometry(1.65, 6.8, 2.0), stoneMat);
  chimStack.position.set(cw * 0.5 + 0.6, 8.2, -1.0); chimStack.castShadow = true; ws.add(chimStack);
  const chimSnow = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.36, 2.35), roofSnowMat);
  chimSnow.position.set(cw * 0.5 + 0.6, 11.75, -1.0); ws.add(chimSnow);

  const smokeGeo = new THREE.DodecahedronGeometry(0.62, 1);
  for (let sp = 0; sp < 4; sp++) {
    const sMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.42, depthWrite: false });
    const puff = new THREE.Mesh(smokeGeo, sMat);
    const worldBaseX = cx + cw * 0.5 + 0.6, worldBaseY = cy - 0.25 + 12.1, worldBaseZ = cz - 1.0;
    puff.position.set(worldBaseX, worldBaseY, worldBaseZ);
    worldGroup.add(puff);
    cabinSmokePuffs.push({ mesh: puff, mat: sMat, bx: worldBaseX, by: worldBaseY, bz: worldBaseZ, phase: sp * 0.25 });
  }

  // North Pole Candy-Cane Signpost beside the porch steps
  const npPole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 4.6, 10), candyMat);
  npPole.position.set(cw * 0.5 + 2.4, 2.2, porchZ + 1.2); npPole.castShadow = true; ws.add(npPole);
  const npOrb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
  npOrb.position.set(cw * 0.5 + 2.4, 4.65, porchZ + 1.2); ws.add(npOrb);

  worldGroup.add(ws);
  boxObstacles.push({ x: cx, z: cz + 1.2, hw: cw * 0.5 + 0.8, hd: cd * 0.5 + 1.8 });
}

function buildFrozenIgloos() {
  const blockMat = new THREE.MeshLambertMaterial({ map: getIceBlockTexture(), color: 0xf4f9ff });
  const innerGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const darkOpenMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

  const specs = [
    { x: -152, z: -22,  r: 5.0, yaw:  1.2 },
    { x:  154, z:  24,  r: 4.8, yaw: -1.7 },
    { x:  -42, z: 138,  r: 5.2, yaw:  2.8 },
    { x:   56, z: -132, r: 4.9, yaw: -0.3 },
    { x: -106, z: -98,  r: 4.6, yaw:  0.8 },
    { x:  102, z: 108,  r: 5.1, yaw: -2.4 }
  ];

  specs.forEach((ig) => {
    const y = getBaseTerrainHeight(ig.x, ig.z);
    const g = new THREE.Group();
    g.position.set(ig.x, y - 0.35, ig.z);
    g.rotation.y = ig.yaw;

    // Deep snow skirt base so igloo anchors cleanly on slopes
    const base = new THREE.Mesh(new THREE.CylinderGeometry(ig.r * 1.02, ig.r * 1.08, 1.4, 16), blockMat);
    base.position.y = -0.3; base.receiveShadow = true; g.add(base);

    // Hemispherical ice-block dome
    const dome = new THREE.Mesh(new THREE.SphereGeometry(ig.r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), blockMat);
    dome.position.y = 0.1; dome.castShadow = true; dome.receiveShadow = true; g.add(dome);

    // Vaulted entrance tunnel facing forward (+Z)
    const tunLen = ig.r * 0.62, tunR = ig.r * 0.38;
    const tun = new THREE.Mesh(new THREE.CylinderGeometry(tunR, tunR * 1.06, tunLen, 12, 1, false, 0, Math.PI), blockMat);
    tun.rotation.z = Math.PI / 2; tun.rotation.y = Math.PI / 2;
    tun.position.set(0, 0.15, ig.r * 0.88);
    tun.castShadow = true; tun.receiveShadow = true; g.add(tun);

    // Entrance archway trim + warm faint interior glow
    const doorBack = new THREE.Mesh(new THREE.CircleGeometry(tunR * 0.82, 12, 0, Math.PI), darkOpenMat);
    doorBack.position.set(0, 0.18, ig.r * 0.88 + tunLen * 0.49); g.add(doorBack);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(tunR * 0.44, 10, 0, Math.PI), innerGlowMat);
    glow.position.set(0, 0.22, ig.r * 0.88 + tunLen * 0.50); g.add(glow);

    worldGroup.add(g);
    obstacles.push({ x: ig.x, z: ig.z, radius: ig.r * 1.08 });
  });
}

function buildFrozenBasinDetails(rand) {
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  // 1. Instanced Snowy Feathery Pine Forest (115 arena trees + 96 outer-rim backdrop trees)
  const pineTrees = [];
  const makePineSpec = (x, y, z, baseSc) => {
    const style = rand();
    let scX, scY;
    if (style < 0.38) {
      scX = baseSc * (0.58 + rand() * 0.22);
      scY = baseSc * (1.20 + rand() * 0.46);
    } else if (style < 0.74) {
      scX = baseSc * (0.82 + rand() * 0.28);
      scY = baseSc * (0.94 + rand() * 0.34);
    } else {
      scX = baseSc * (1.05 + rand() * 0.26);
      scY = baseSc * (0.80 + rand() * 0.24);
    }
    return { x, y, z, scX, scY, ry: rand() * Math.PI * 2, leanX: (rand() - 0.5) * 0.06, leanZ: (rand() - 0.5) * 0.06, shade: rand() };
  };

  let n = 0, att = 0;
  while (n < 115 && att < 1100) {
    att++;
    const a = rand() * Math.PI * 2, r = 26 + rand() * (BOWL_START_RADIUS - 14), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z) < 22 || Math.abs(Math.hypot(x, z) - 72) < 12 || getTrailFactor(x, z) > 0.35) continue;
    if (getIceLakeFactor(x, z) > 0.16) continue;
    if (boxObstacles.some((b) => Math.hypot(x - b.x, z - b.z) < 22)) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 8.5)) continue;
    const y = getBaseTerrainHeight(x, z), baseSc = 0.85 + rand() * 0.54;
    const spec = makePineSpec(x, y - 0.25, z, baseSc);
    pineTrees.push(spec);
    obstacles.push({ x, z, radius: Math.max(1.05, 1.32 * spec.scX) });
    n++;
  }

  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2 + (rand() - 0.5) * 0.05;
    const r = BOWL_START_RADIUS + 14 + rand() * 30;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = getBaseTerrainHeight(x, z), baseSc = 1.05 + rand() * 0.70;
    pineTrees.push(makePineSpec(x, y - 0.4, z, baseSc));
  }

  if (pineTrees.length > 0) {
    const pCount = pineTrees.length;
    const tGeo = new THREE.CylinderGeometry(0.16, 0.58, 9.6, 8);
    const barkMat = new THREE.MeshLambertMaterial({ map: getPineBarkTexture() });
    const boughGeo = new THREE.ConeGeometry(3.4, 2.1, 12, 1, true);
    const boughMat = new THREE.MeshLambertMaterial({
      map: getSnowyPineBoughTexture(),
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      color: 0xffffff
    });
    const tiers = [
      { y: 2.9, r: 1.08, h: 1.15, lum: 0.86 },
      { y: 4.1, r: 0.96, h: 1.10, lum: 0.92 },
      { y: 5.3, r: 0.84, h: 1.05, lum: 0.96 },
      { y: 6.4, r: 0.70, h: 1.00, lum: 1.02 },
      { y: 7.4, r: 0.55, h: 0.95, lum: 1.06 },
      { y: 8.3, r: 0.40, h: 0.90, lum: 1.10 },
      { y: 9.1, r: 0.24, h: 0.85, lum: 1.14 }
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
        const tint = tr.lum * (0.88 + t.shade * 0.18);
        tmpCol.setRGB(Math.min(1.18, tint * 0.94), Math.min(1.18, tint * 1.00), Math.min(1.22, tint * 1.06));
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

  // 2. Instanced Frosted Granite Boulders + Accent Stones (in-bounds only)
  const rocks = [];
  let rk = 0, ra = 0;
  while (rk < 42 && ra < 680) {
    ra++;
    const a = rand() * Math.PI * 2, r = 28 + rand() * (BOWL_START_RADIUS - 16), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(Math.hypot(x, z) - 72) < 12 || getTrailFactor(x, z) > 0.35) continue;
    if (getIceLakeFactor(x, z) > 0.22) continue;
    if (boxObstacles.some((b) => Math.hypot(x - b.x, z - b.z) < 20)) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 7.5)) continue;
    const y = getBaseTerrainHeight(x, z), sc = 0.8 + rand() * 0.95;
    rocks.push({ x, y: y + 0.55 * sc, z, rx: rand() * 3, ry: rand() * 3, rz: rand() * 3, sx: sc * 1.25, sy: sc * 0.8, sz: sc, tint: 0.86 + rand() * 0.24 });
    obstacles.push({ x, z, radius: 1.65 * sc });
    const subA = rand() * Math.PI * 2, subD = 1.6 * sc + 0.6;
    const sx2 = x + Math.cos(subA) * subD, sz2 = z + Math.sin(subA) * subD;
    const sy2 = getBaseTerrainHeight(sx2, sz2), sc2 = 0.35 + rand() * 0.42;
    rocks.push({ x: sx2, y: sy2 + 0.24 * sc2, z: sz2, rx: rand() * 3, ry: rand() * 3, rz: rand() * 3, sx: sc2 * 1.2, sy: sc2 * 0.68, sz: sc2, tint: 0.88 + rand() * 0.22 });
    rk++;
  }
  if (rocks.length > 0) {
    const rockInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.7, 0),
      new THREE.MeshLambertMaterial({ map: getRockTexture(), color: 0xe6f0fa, flatShading: true }),
      rocks.length
    );
    rockInst.castShadow = true; rockInst.receiveShadow = true;
    rocks.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.rx, b.ry, b.rz);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
      tmpCol.setRGB(Math.min(1.2, b.tint * 0.88), Math.min(1.2, b.tint * 0.94), Math.min(1.25, b.tint * 1.04));
      rockInst.setColorAt(i, tmpCol);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    worldGroup.add(rockInst);
  }
}

function buildFrozenWdlOutpost() {
  const bunkerMat = new THREE.MeshStandardMaterial({
    map: typeof getConcreteBunkerTexture === 'function' ? getConcreteBunkerTexture() : null,
    color: 0xb8c7d9, roughness: 0.9, metalness: 0.1
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.65 });
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.4 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  // 2 Towering Arctic Radar Towers overlooking the ice basin
  [{ x: 112, z: -92 }, { x: -118, z: 96 }].forEach((rt) => {
    const ry = getBaseTerrainHeight(rt.x, rt.z);
    const g = new THREE.Group(); g.position.set(rt.x, ry, rt.z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(10, 6.5, 10), bunkerMat); base.position.y = 3.2; base.castShadow = true; g.add(base);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.1, 14, 8), steelMat); mast.position.y = 13; g.add(mast);
    const dish = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.2, 12, 1, true), dishMat);
    dish.position.set(0, 19, 1.4); dish.rotation.x = Math.PI * 0.62; g.add(dish);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), beaconMat); light.position.y = 21.2; g.add(light);
    worldGroup.add(g);
    boxObstacles.push({ x: rt.x, z: rt.z, hw: 5.4, hd: 5.4 });
  });

  // 6 Tactical Concrete Snow-Drifted Cover Bunkers around the combat ring
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.45;
    const cx = Math.cos(ang) * 58, cz = Math.sin(ang) * 58;
    const cy = getBaseTerrainHeight(cx, cz);
    const bg = new THREE.Group(); bg.position.set(cx, cy, cz); bg.rotation.y = -ang;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 10.5), bunkerMat); wall.position.y = 1.5; wall.castShadow = true; wall.receiveShadow = true; bg.add(wall);
    worldGroup.add(bg);
    boxObstacles.push({ x: cx, z: cz, hw: 1.6, hd: 5.5 });
  }

  // 2 WDL Arctic Sponsor Billboards
  if (typeof getWdlBillboardTexture === 'function') {
    [{ x: 0, z: -136, ry: 0, l1: 'WDL', l2: 'ARCTIC OUTPOST', acc: '#38bdf8' }, { x: 0, z: 136, ry: Math.PI, l1: 'FROZEN', l2: 'THUNDER TANKS', acc: '#facc15' }].forEach((bb) => {
      const by = getBaseTerrainHeight(bb.x, bb.z);
      const g = new THREE.Group(); g.position.set(bb.x, by, bb.z); g.rotation.y = bb.ry;
      [-5.5, 5.5].forEach((lx) => { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 16, 0.8), steelMat); leg.position.set(lx, 8, 0); g.add(leg); });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(17, 8.5, 0.8), new THREE.MeshStandardMaterial({ map: getWdlBillboardTexture(bb.l1, bb.l2, bb.acc), roughness: 0.6 }));
      sign.position.set(0, 15.5, 0.4); g.add(sign);
      worldGroup.add(g);
    });
  }
}

function buildFrozenBasinFeatures() {
  cabinSmokePuffs = [];
  const iceMat = new THREE.MeshStandardMaterial({
    map: getFrozenIceTexture(),
    color: 0xd0eeff,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.22,
    roughness: 0.08,
    metalness: 0.32,
    transparent: true,
    opacity: 0.86
  });
  FROZEN_LAKES.forEach((lk) => {
    const geo = new THREE.CircleGeometry(1, 32);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, iceMat);
    mesh.position.set(lk.x, ICE_LEVEL_Y + 0.06, lk.z);
    mesh.scale.set(lk.rx * 1.02, 1, lk.rz * 1.02);
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
  });
  buildSantasWorkshop();
  buildFrozenIgloos();
  buildFrozenWdlOutpost();
}
