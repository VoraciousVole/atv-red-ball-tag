'use strict';

// Metro Gridlock (WDL Downtown City Arena):
// Wide intersecting asphalt boulevards, solid indestructible skyscrapers with 4 custom
// procedural architectural skins, tight corner-to-corner sightlines, and an open Central Park plaza.

const _metroTexCache = {};

function _makeMetroRnd(seedVal) {
  let s = seedVal || 4242;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

// 1. Gritty Asphalt & Sidewalk Ground Texture
function getMetroAsphaltTexture() {
  if (_metroTexCache.asphalt) return _metroTexCache.asphalt;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#252932';
  ctx.fillRect(0, 0, 256, 256);
  const rnd = _makeMetroRnd(7101);
  for (let i = 0; i < 1400; i++) {
    const shade = 26 + Math.floor(rnd() * 28);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 2, 2 + rnd() * 2);
  }
  // Subtle tar cracks
  ctx.strokeStyle = 'rgba(10,12,16,0.45)';
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 6; k++) {
    ctx.beginPath();
    let x = rnd() * 256, y = rnd() * 256;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) { x += (rnd() - 0.5) * 45; y += (rnd() - 0.5) * 45; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  _metroTexCache.asphalt = tex;
  return tex;
}

// 2. Four Distinct Immersive Procedural City Building Facade Skins
function getMetroBuildingTexture(styleIdx) {
  const key = 'bldg_' + styleIdx;
  if (_metroTexCache[key]) return _metroTexCache[key];

  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  const rnd = _makeMetroRnd(1300 + styleIdx * 733);

  if (styleIdx === 0) {
    // STYLE 0: Steel & Glass Corporate Skyscraper (dark reflective blue-slate curtain wall + warm/cool lit offices)
    ctx.fillStyle = '#182232';
    ctx.fillRect(0, 0, 256, 512);
    // Ground-floor dark marble lobby
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 444, 256, 68);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 440, 256, 4);
    for (let y = 16; y < 432; y += 32) {
      // Floor spandrel steel beam
      ctx.fillStyle = '#283548';
      ctx.fillRect(0, y - 4, 256, 7);
      for (let x = 10; x < 246; x += 24) {
        const r = rnd();
        if (r < 0.28) ctx.fillStyle = '#fef08a';      // Warm lit office
        else if (r < 0.44) ctx.fillStyle = '#7dd3fc'; // Cool monitor glow
        else if (r < 0.52) ctx.fillStyle = '#fdba74'; // Amber dusk room
        else ctx.fillStyle = '#1e3048';               // Dark reflective glass
        ctx.fillRect(x, y + 4, 18, 22);
        // Glass reflection diagonal sheen
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(x, y + 4, 18, 6);
      }
    }
    // Storefront lobby windows
    for (let x = 14; x < 240; x += 48) {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(x, 456, 36, 44);
      ctx.fillStyle = 'rgba(15,23,42,0.45)';
      ctx.fillRect(x, 456, 36, 12);
    }
  } else if (styleIdx === 1) {
    // STYLE 1: Gritty Red-Brick Downtown Warehouse / Lofts with concrete lintels & fire escapes
    ctx.fillStyle = '#6b2f26';
    ctx.fillRect(0, 0, 256, 512);
    // Brick masonry courses
    for (let y = 0; y < 512; y += 10) {
      const off = ((y / 10) % 2) * 14;
      for (let x = -14; x < 260; x += 28) {
        const v = Math.floor(rnd() * 24 - 12);
        ctx.fillStyle = `rgb(${112 + v},${50 + Math.floor(v * 0.6)},${40 + Math.floor(v * 0.5)})`;
        ctx.fillRect(x + off + 1, y + 1, 26, 8);
      }
    }
    // Weathered grime streaks
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = 'rgba(15,12,10,0.22)';
      ctx.fillRect(rnd() * 256, rnd() * 512, 4 + rnd() * 14, 16 + rnd() * 48);
    }
    // Ground-floor dark concrete commercial base + red/gold awning
    ctx.fillStyle = '#292524';
    ctx.fillRect(0, 444, 256, 68);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 434, 256, 14);
    ctx.fillStyle = '#facc15';
    for (let x = 0; x < 256; x += 24) ctx.fillRect(x, 434, 10, 14);

    // Tall recessed loft windows with stone sills
    for (let y = 26; y < 416; y += 52) {
      for (let x = 18; x < 236; x += 46) {
        ctx.fillStyle = '#9ca3af';
        ctx.fillRect(x - 3, y - 5, 32, 5);   // Concrete lintel
        ctx.fillRect(x - 3, y + 32, 32, 4);  // Concrete sill
        const r = rnd();
        ctx.fillStyle = r < 0.34 ? '#fde68a' : (r < 0.44 ? '#fb923c' : '#18181b');
        ctx.fillRect(x, y, 26, 32);
        ctx.strokeStyle = '#3f3f46';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, 24, 30);
        ctx.beginPath(); ctx.moveTo(x + 13, y); ctx.lineTo(x + 13, y + 32); ctx.moveTo(x, y + 16); ctx.lineTo(x + 26, y + 16); ctx.stroke();
      }
    }
    // Black iron fire-escape silhouette on right column
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 3;
    for (let y = 58; y < 420; y += 52) {
      ctx.strokeRect(148, y, 86, 12);
      ctx.beginPath(); ctx.moveTo(154, y); ctx.lineTo(226, y - 40); ctx.stroke();
    }
  } else if (styleIdx === 2) {
    // STYLE 2: Classic Art-Deco Limestone & Sandstone High-Rise
    ctx.fillStyle = '#9a8f7a';
    ctx.fillRect(0, 0, 256, 512);
    // Vertical fluted stone pilasters
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = '#b4a892';
      ctx.fillRect(x, 0, 8, 512);
      ctx.fillStyle = '#786e5c';
      ctx.fillRect(x + 8, 0, 3, 512);
    }
    // Horizontal art-deco stone cornices
    for (let y = 0; y < 512; y += 128) {
      ctx.fillStyle = '#645c4d';
      ctx.fillRect(0, y, 256, 10);
      ctx.fillStyle = '#d6cbb8';
      ctx.fillRect(0, y + 10, 256, 4);
    }
    // Recessed golden-lit deco windows
    for (let y = 24; y < 428; y += 36) {
      for (let x = 13; x < 248; x += 32) {
        const r = rnd();
        ctx.fillStyle = r < 0.36 ? '#fef08a' : (r < 0.46 ? '#e0f2fe' : '#1f2937');
        ctx.fillRect(x, y, 16, 24);
        ctx.fillStyle = '#475569';
        ctx.fillRect(x, y + 24, 16, 4);
      }
    }
    // Granite ground arcade
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 444, 256, 68);
    for (let x = 16; x < 240; x += 56) {
      ctx.fillStyle = '#fcd34d';
      ctx.fillRect(x, 456, 38, 46);
    }
  } else {
    // STYLE 3: Gritty Brutalist Concrete & Neon WDL Broadcast Tower
    ctx.fillStyle = '#374151';
    ctx.fillRect(0, 0, 256, 512);
    // Concrete panel seams
    ctx.strokeStyle = 'rgba(15,23,42,0.65)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 512; y += 44) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
      for (let x = 10; x < 246; x += 28) {
        const r = rnd();
        ctx.fillStyle = r < 0.25 ? '#38bdf8' : (r < 0.45 ? '#fde047' : '#111827');
        ctx.fillRect(x, y + 12, 20, 18);
      }
    }
    // Glowing WDL neon accent bands
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 128, 256, 10);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 304, 256, 10);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 444, 256, 68);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 28px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WDL METRO', 128, 488);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  _metroTexCache[key] = tex;
  return tex;
}

function getMetroParkGrassTexture() {
  if (_metroTexCache.parkGrass) return _metroTexCache.parkGrass;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d6a32';
  ctx.fillRect(0, 0, 128, 128);
  const rnd = _makeMetroRnd(9091);
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(74, 150, 74, 0.30)' : 'rgba(22, 68, 28, 0.30)';
    ctx.fillRect(rnd() * 128, rnd() * 128, 3, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  _metroTexCache.parkGrass = tex;
  return tex;
}

function buildMetroCitySky() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 256;
  const ctx = c.getContext('2d'), g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#0f172a');
  g.addColorStop(0.45, '#1e293b');
  g.addColorStop(0.76, '#475569');
  g.addColorStop(0.90, '#b45309');
  g.addColorStop(1.0, '#7c2d12');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(c);
  worldGroup.add(new THREE.Mesh(
    new THREE.SphereGeometry(760, 24, 14),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  ));
}

function buildMetroCityWorld() {
  // Twilight urban haze: dramatic skyline depth while keeping street shootouts crisp
  scene.fog = new THREE.FogExp2(0x1e2536, 0.0024);
  if (hemiLight) { hemiLight.color.setHex(0x93c5fd); hemiLight.groundColor.setHex(0x1f2937); hemiLight.intensity = 0.85; }
  if (sunLight) { sunLight.color.setHex(0xffd6a5); sunLight.intensity = 1.25; sunLight.position.set(130, 145, 95); }

  buildMetroCitySky();

  // 1. Flat Asphalt City Floor
  const floorGeo = new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE, 24, 24);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    map: getMetroAsphaltTexture(),
    roughness: 0.88,
    metalness: 0.08
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  worldGroup.add(floor);

  // 2. Crisp Double-Yellow Boulevard Centerlines & White Crosswalks
  const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.78 });
  const avenues = [-142, -72, 0, 72, 142];
  avenues.forEach((coord) => {
    // N-S double yellow line segments (skip Central Park core for coord === 0)
    const nsSpans = (coord === 0) ? [[-148, -28], [28, 148]] : [[-148, 148]];
    nsSpans.forEach(([z0, z1]) => {
      const len = z1 - z0;
      const mid = (z0 + z1) * 0.5;
      [-0.42, 0.42].forEach((ox) => {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.26, len), yellowLineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(coord + ox, 0.04, mid);
        worldGroup.add(line);
      });
    });
    // E-W double yellow line segments
    const ewSpans = (coord === 0) ? [[-148, -28], [28, 148]] : [[-148, 148]];
    ewSpans.forEach(([x0, x1]) => {
      const len = x1 - x0;
      const mid = (x0 + x1) * 0.5;
      [-0.42, 0.42].forEach((oz) => {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.26), yellowLineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(mid, 0.04, coord + oz);
        worldGroup.add(line);
      });
    });
  });

  // White crosswalk stripes at major downtown intersections
  const crossCoords = [-72, 0, 72];
  crossCoords.forEach((ix) => {
    crossCoords.forEach((iz) => {
      if (ix === 0 && iz === 0) return; // Central Park sits at (0,0)
      for (let s = -7; s <= 7; s += 2.8) {
        const cw1 = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.8), whiteLineMat);
        cw1.rotation.x = -Math.PI / 2; cw1.position.set(ix + s, 0.045, iz + 11.5); worldGroup.add(cw1);
        const cw2 = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.8), whiteLineMat);
        cw2.rotation.x = -Math.PI / 2; cw2.position.set(ix + s, 0.045, iz - 11.5); worldGroup.add(cw2);
      }
    });
  });

  // 3. Open Central Park Plaza (48m x 48m, pop in & out from all 4 boulevards!)
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.82, metalness: 0.12 });
  const parkLawn = new THREE.Mesh(
    new THREE.BoxGeometry(48, 0.18, 48),
    new THREE.MeshStandardMaterial({ map: getMetroParkGrassTexture(), roughness: 0.92, metalness: 0.02 })
  );
  parkLawn.position.set(0, 0.09, 0);
  parkLawn.receiveShadow = true;
  worldGroup.add(parkLawn);

  // Paved stone cross-walkways feeding directly from the 4 boulevards into Central Park
  const pathMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, metalness: 0.08 });
  const pNS = new THREE.Mesh(new THREE.BoxGeometry(14, 0.22, 49), pathMat);
  pNS.position.set(0, 0.11, 0); pNS.receiveShadow = true; worldGroup.add(pNS);
  const pEW = new THREE.Mesh(new THREE.BoxGeometry(49, 0.22, 14), pathMat);
  pEW.position.set(0, 0.11, 0); pEW.receiveShadow = true; worldGroup.add(pEW);
  const centerCircle = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.2, 0.24, 24), pathMat);
  centerCircle.position.set(0, 0.12, 0); centerCircle.receiveShadow = true; worldGroup.add(centerCircle);

  // Low decorative park planters & corner trees (leaves center wide open for intense fights!)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x1e6029, roughness: 0.85, flatShading: true });
  [[-16, -16], [16, -16], [-16, 16], [16, 16]].forEach(([px, pz]) => {
    const tr = new THREE.Group();
    tr.position.set(px, 0.18, pz);
    const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 3.6, 7), trunkMat); tk.position.y = 1.8; tr.add(tk);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), leafMat); crown.position.y = 4.6; crown.castShadow = graphicsQuality === 'high'; tr.add(crown);
    worldGroup.add(tr);
    obstacles.push({ x: px, z: pz, radius: 1.3 });
  });

  // 4. Solid Indestructible Downtown City Blocks (blocks sightlines & forces corner shootouts!)
  const buildingMaterials = [0, 1, 2, 3].map((idx) =>
    new THREE.MeshStandardMaterial({
      map: getMetroBuildingTexture(idx),
      roughness: idx === 0 ? 0.35 : 0.78,
      metalness: idx === 0 ? 0.45 : 0.12
    })
  );
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9, metalness: 0.2 });
  const hvacMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.55 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, metalness: 0.06 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const neonTrimColors = [0x38bdf8, 0xfacc15, 0xf97316, 0xe879f9];

  // 16 solid downtown blocks arranged in a clean 4x4 grid with 22–24m wide boulevards between every block!
  const blockSpecs = [
    // Inner ring framing Central Park (creates tight corner ambushes right off the park & main boulevards!)
    { x: -42, z: -42, w: 28, d: 28, h: 36, style: 0 },
    { x:  42, z: -42, w: 28, d: 28, h: 30, style: 1 },
    { x: -42, z:  42, w: 28, d: 28, h: 32, style: 2 },
    { x:  42, z:  42, w: 28, d: 28, h: 42, style: 3 },
    // Mid-North & Mid-South avenue flankers
    { x: -42, z: -108, w: 28, d: 26, h: 28, style: 2 },
    { x:  42, z: -108, w: 28, d: 26, h: 34, style: 0 },
    { x: -42, z:  108, w: 28, d: 26, h: 34, style: 1 },
    { x:  42, z:  108, w: 28, d: 26, h: 26, style: 2 },
    // Mid-West & Mid-East avenue flankers
    { x: -108, z: -42, w: 26, d: 28, h: 30, style: 1 },
    { x: -108, z:  42, w: 26, d: 28, h: 38, style: 3 },
    { x:  108, z: -42, w: 26, d: 28, h: 36, style: 3 },
    { x:  108, z:  42, w: 26, d: 28, h: 28, style: 0 },
    // 4 Corner High-Rise Towers
    { x: -108, z: -108, w: 28, d: 28, h: 46, style: 0 },
    { x:  108, z: -108, w: 28, d: 28, h: 42, style: 1 },
    { x: -108, z:  108, w: 28, d: 28, h: 40, style: 2 },
    { x:  108, z:  108, w: 28, d: 28, h: 50, style: 3 }
  ];

  const roofSearchlights = [];
  blockSpecs.forEach((b, idx) => {
    const g = new THREE.Group();
    g.position.set(b.x, 0, b.z);

    // Raised concrete sidewalk apron around the building
    const sw = new THREE.Mesh(new THREE.BoxGeometry(b.w + 3.2, 0.24, b.d + 3.2), sidewalkMat);
    sw.position.y = 0.12;
    sw.receiveShadow = true;
    g.add(sw);

    // Main skyscraper tower (side faces use building facade skin; roof uses dark tar roofMat)
    const wallMat = buildingMaterials[b.style % buildingMaterials.length];
    const mats = [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat];
    const tower = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mats);
    tower.position.y = b.h * 0.5;
    tower.castShadow = graphicsQuality === 'high';
    tower.receiveShadow = true;
    g.add(tower);

    // Stepped upper penthouse / mechanical roof structure + HVAC boxes
    const pent = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.56, 3.6, b.d * 0.56), hvacMat);
    pent.position.y = b.h + 1.8;
    g.add(pent);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), beaconMat);
    beacon.position.set(0, b.h + 4.1, 0);
    g.add(beacon);

    // Glowing neon cornice accent on downtown towers
    if (b.style === 0 || b.style === 3) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 0.35, 0.65, b.d + 0.35),
        new THREE.MeshBasicMaterial({ color: neonTrimColors[idx % neonTrimColors.length] })
      );
      trim.position.y = b.h - 0.8;
      g.add(trim);
    }

    worldGroup.add(g);
    boxObstacles.push({ x: b.x, z: b.z, hw: b.w * 0.5 + 1.2, hd: b.d * 0.5 + 1.2, hh: b.h });

    if (idx < 4) {
      roofSearchlights.push({ x: b.x, y: b.h + 3.8, z: b.z, color: 0xfef3c7, tilt: 0.45 });
    }
  });

  // 5. Enclosing Outer Downtown Skyline Perimeter Wall (so you're surrounded by towering city blocks!)
  const wallR = 178;
  const perimCount = 28;
  const rndP = _makeMetroRnd(5511);
  for (let i = 0; i < perimCount; i++) {
    const ang = (i / perimCount) * Math.PI * 2;
    const px = Math.cos(ang) * wallR;
    const pz = Math.sin(ang) * wallR;
    const bh = 32 + rndP() * 38;
    const bw = 38 + rndP() * 14;
    const wallMat = buildingMaterials[i % buildingMaterials.length];
    const pBldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 24), [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat]);
    pBldg.position.set(px, bh * 0.5, pz);
    pBldg.rotation.y = -ang + Math.PI * 0.5;
    worldGroup.add(pBldg);
  }

  // 6. Streetlamps along the Central Park & Main Boulevard corners
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.7 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const lampSpots = [
    [-25, -25], [25, -25], [-25, 25], [25, 25],
    [-25, -72], [25, -72], [-25, 72], [25, 72],
    [-72, -25], [-72, 25], [72, -25], [72, 25]
  ];
  lampSpots.forEach(([lx, lz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 8.5, 6), poleMat);
    pole.position.set(lx, 4.25, lz);
    worldGroup.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), lampGlowMat);
    bulb.position.set(lx, 8.6, lz);
    worldGroup.add(bulb);
  });

  // 7. Urban atmospheric dust/ember particles, tire tracks, scorch craters, & rooftop searchlights
  if (typeof buildWeatherSystem === 'function') buildWeatherSystem();
  if (typeof initTireTracks === 'function') initTireTracks();
  if (typeof initScorchDecals === 'function') initScorchDecals();
  if (typeof buildArenaSearchlights === 'function') buildArenaSearchlights(roofSearchlights);
}
