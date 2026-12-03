'use strict';

// Iron Rail Canyon showcase arena: red-rock canyon, railroad loop, moving freight train, steel stunt ramps, and optional GLB loader hook

let cachedIronRailSkyTex = null;
function getIronRailSkyTexture() {
  if (cachedIronRailSkyTex) return cachedIronRailSkyTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#1e2952');
  g.addColorStop(0.32, '#4c3b6e');
  g.addColorStop(0.58, '#c2593f');
  g.addColorStop(0.76, '#f59e42');
  g.addColorStop(0.90, '#fde68a');
  g.addColorStop(1.0, '#d97742');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 256);
  // Warm low golden-hour sun glow
  const sg = ctx.createRadialGradient(340, 168, 4, 340, 168, 92);
  sg.addColorStop(0, 'rgba(255,252,230,0.98)');
  sg.addColorStop(0.28, 'rgba(253,186,116,0.55)');
  sg.addColorStop(1, 'rgba(245,158,66,0)');
  ctx.fillStyle = sg; ctx.fillRect(240, 70, 200, 190);
  const tex = new THREE.CanvasTexture(c);
  cachedIronRailSkyTex = tex;
  return tex;
}

function buildIronRailSky() {
  const skyGeo = new THREE.SphereGeometry(620, 28, 18);
  const skyMat = new THREE.MeshBasicMaterial({ map: getIronRailSkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false });
  worldGroup.add(new THREE.Mesh(skyGeo, skyMat));
}

const showcaseModelCache = {};

function normalizeShowcaseModel(root, targetLength, opts = {}) {
  const wrap = new THREE.Group();
  const clone = root.clone(true);
  clone.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (opts.tintHex !== undefined && child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        const clonedMats = mats.map((m) => {
          const cm = m.clone();
          if (cm.color) {
            const lum = cm.color.r * 0.299 + cm.color.g * 0.587 + cm.color.b * 0.114;
            // Tint bright/painted body panels while leaving dark tires/frames untouched
            if (lum > 0.22) cm.color.lerp(new THREE.Color(opts.tintHex), opts.tintStrength || 0.55);
          }
          return cm;
        });
        child.material = Array.isArray(child.material) ? clonedMats : clonedMats[0];
      }
    }
  });

  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Align longest horizontal axis with +Z (forward)
  if (size.x > size.z * 1.15) {
    clone.rotation.y = Math.PI * 0.5;
    box.setFromObject(clone);
    box.getSize(size);
    box.getCenter(center);
  }
  if (opts.rotateY) {
    clone.rotation.y += opts.rotateY;
    box.setFromObject(clone);
    box.getSize(size);
    box.getCenter(center);
  }

  const maxLen = Math.max(0.001, size.z);
  const scale = targetLength / maxLen;
  clone.scale.multiplyScalar(scale);

  box.setFromObject(clone);
  box.getCenter(center);
  clone.position.x -= center.x;
  clone.position.z -= center.z;
  clone.position.y -= box.min.y - (opts.yOffset || 0);

  wrap.add(clone);
  return wrap;
}

function tryLoadShowcaseModel(url, onLoad) {
  if (typeof THREE.GLTFLoader !== 'function') return;
  const entry = showcaseModelCache[url];
  if (entry) {
    if (entry.scene) onLoad(entry.scene);
    else if (!entry.failed) entry.callbacks.push(onLoad);
    return;
  }
  const state = { scene: null, failed: false, callbacks: [onLoad] };
  showcaseModelCache[url] = state;
  try {
    const loader = new THREE.GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        if (gltf && gltf.scene) {
          state.scene = gltf.scene;
          state.callbacks.forEach((cb) => cb(gltf.scene));
          state.callbacks.length = 0;
        } else {
          state.failed = true;
        }
      },
      undefined,
      () => { state.failed = true; state.callbacks.length = 0; }
    );
  } catch (e) {
    state.failed = true;
  }
}

function buildIronRailTrack() {
  const r = IRON_RAIL_RADIUS;
  const y = IRON_RAIL_Y;

  // Gravel ballast bed ring
  const ballastGeo = new THREE.RingGeometry(r - 4.4, r + 4.4, 128);
  ballastGeo.rotateX(-Math.PI / 2);
  const ballastMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.96, metalness: 0.04 });
  const ballast = new THREE.Mesh(ballastGeo, ballastMat);
  ballast.position.y = y + 0.04;
  ballast.receiveShadow = true;
  worldGroup.add(ballast);

  // 180 instanced wooden railroad ties (1 draw call)
  const tieCount = 180;
  const tieGeo = new THREE.BoxGeometry(5.6, 0.22, 0.72);
  const tieMat = new THREE.MeshStandardMaterial({ color: 0x4a2f1b, roughness: 0.92, metalness: 0.05 });
  const ties = new THREE.InstancedMesh(tieGeo, tieMat, tieCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < tieCount; i++) {
    const ang = (i / tieCount) * Math.PI * 2;
    dummy.position.set(Math.cos(ang) * r, y + 0.12, Math.sin(ang) * r);
    dummy.rotation.set(0, -ang, 0);
    dummy.updateMatrix();
    ties.setMatrixAt(i, dummy.matrix);
  }
  ties.instanceMatrix.needsUpdate = true;
  ties.receiveShadow = true;
  worldGroup.add(ties);

  // Dual steel rails
  const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.85 });
  [-1.75, 1.75].forEach((offset) => {
    const railGeo = new THREE.TorusGeometry(r + offset, 0.14, 8, 128);
    railGeo.rotateX(Math.PI / 2);
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.y = y + 0.30;
    rail.castShadow = true;
    worldGroup.add(rail);
  });

  // 4 Railroad Crossing X-posts near the stunt jump zones
  const postMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65, metalness: 0.2 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.5, roughness: 0.35 });
  const crossAngles = [0.22, Math.PI * 0.5 + 0.22, Math.PI + 0.22, Math.PI * 1.5 + 0.22];
  crossAngles.forEach((ang) => {
    const px = Math.cos(ang) * (r + 7.2), pz = Math.sin(ang) * (r + 7.2);
    const py = getBaseTerrainHeight(px, pz);
    const g = new THREE.Group();
    g.position.set(px, py, pz);
    g.rotation.y = -ang;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 5.2, 8), postMat);
    pole.position.y = 2.6; pole.castShadow = true; g.add(pole);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.32), postMat);
    b1.position.set(0, 4.3, 0); b1.rotation.x = 0.78; g.add(b1);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.32), postMat);
    b2.position.set(0, 4.3, 0); b2.rotation.x = -0.78; g.add(b2);
    const lampL = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), redMat);
    lampL.position.set(0, 3.2, -0.55); g.add(lampL);
    const lampR = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), redMat);
    lampR.position.set(0, 3.2, 0.55); g.add(lampR);
    worldGroup.add(g);
    obstacles.push({ x: px, z: pz, radius: 0.85 });
  });
}

function buildIronRailRamps() {
  const rampTex = createRampTexture();
  const deckMat = new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.78, metalness: 0.1 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.25 });

  // 4 big stunt jump ramps positioned inside and outside the rail loop so players can launch OVER the moving train
  const r = IRON_RAIL_RADIUS;
  const specs = [
    { x: r - 17,  z: 0,       yaw: Math.PI * 0.5,  width: 15, length: 22, height: 5.8, topRatio: 0.26 },
    { x: -(r - 17), z: 0,     yaw: Math.PI * 0.5,  width: 15, length: 22, height: 5.8, topRatio: 0.26 },
    { x: 0,       z: r - 17,  yaw: 0,              width: 15, length: 22, height: 5.8, topRatio: 0.26 },
    { x: 0,       z: -(r - 17), yaw: 0,            width: 15, length: 22, height: 5.8, topRatio: 0.26 },
    // Center twin stunt pyramid
    { x: 0,       z: 0,       yaw: Math.PI * 0.25, width: 22, length: 22, height: 5.2, topRatio: 0.24 }
  ];

  specs.forEach((s) => {
    const baseY = getBaseTerrainHeight(s.x, s.z) - 0.35;
    ramps.push({ ...s, baseY });
    const g = new THREE.Group();
    g.position.set(s.x, baseY, s.z);
    g.rotation.y = s.yaw;

    const bR = (Math.max(s.width, s.length) * 0.5) * Math.SQRT2;
    const tR = (Math.max(s.width, s.length) * 0.5 * s.topRatio) * Math.SQRT2;
    const pyr = new THREE.Mesh(new THREE.CylinderGeometry(tR, bR, s.height, 4, 1, true), deckMat);
    pyr.scale.set(s.width / Math.max(s.width, s.length), 1, s.length / Math.max(s.width, s.length));
    pyr.position.y = s.height * 0.5;
    pyr.rotation.y = Math.PI / 4;
    pyr.castShadow = true;
    pyr.receiveShadow = true;
    g.add(pyr);

    const padW = s.width * s.topRatio;
    const padL = s.length * s.topRatio;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.22, padL), steelMat);
    pad.position.y = s.height;
    pad.receiveShadow = true;
    g.add(pad);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(padW + 0.5, 0.14, padL + 0.5), stripeMat);
    trim.position.y = s.height - 0.08;
    g.add(trim);

    // Steel side guardrails for a heavy industrial look
    [-s.width * 0.46, s.width * 0.46].forEach((sx) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.65, s.length * 0.65), steelMat);
      beam.position.set(sx, s.height * 0.38, 0);
      beam.castShadow = true;
      g.add(beam);
    });

    worldGroup.add(g);
  });
}

function createLocomotiveMesh() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.42, metalness: 0.58 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.36, metalness: 0.38 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.3 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.35, roughness: 0.12, metalness: 0.6 });

  // Heavy chassis
  const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 13.6), bodyMat);
  base.position.y = 1.15; base.castShadow = true; base.receiveShadow = true; g.add(base);

  // Boiler / diesel hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.8, 8.8), redMat);
  hood.position.set(0, 2.8, 1.8); hood.castShadow = true; g.add(hood);

  // Safety stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.72, 0.42, 8.9), stripeMat);
  stripe.position.set(0, 2.1, 1.8); g.add(stripe);

  // Engineer cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.8, 4.2), bodyMat);
  cab.position.set(0, 3.3, -4.3); cab.castShadow = true; g.add(cab);
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.35, 4.6), redMat);
  cabRoof.position.set(0, 5.3, -4.3); g.add(cabRoof);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.2, 4.3), glassMat);
  windshield.position.set(0, 4.1, -4.3); g.add(windshield);

  // Smokestack
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 1.9, 12), bodyMat);
  stack.position.set(0, 4.9, 4.4); stack.castShadow = true; g.add(stack);

  // Cowcatcher plow
  const plow = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.0, 4), steelMat);
  plow.rotation.x = Math.PI * 0.5; plow.rotation.y = Math.PI * 0.25;
  plow.scale.set(1.0, 0.75, 0.6);
  plow.position.set(0, 1.1, 7.1); g.add(plow);

  // Glowing front headlight
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.35, 14), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(0, 3.5, 6.25); g.add(lamp);

  if (getGfx().ballLight) {
    const headLight = new THREE.PointLight(0xfde68a, 2.2, 36, 1.7);
    headLight.position.set(0, 3.5, 8.2);
    g.add(headLight);
  }

  // Steel wheels (3 axles)
  const wheelGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.36, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  [-4.2, 0, 4.2].forEach((wz) => {
    [-1.9, 1.9].forEach((wx) => {
      const w = new THREE.Mesh(wheelGeo, steelMat);
      w.position.set(wx, 0.75, wz); g.add(w);
    });
  });

  return g;
}

function createFreightCarMesh(kind) {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.5 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.75, 12.2), baseMat);
  base.position.y = 1.05; base.castShadow = true; base.receiveShadow = true; g.add(base);

  if (kind === 'flatbed') {
    const logMat = new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.9 });
    const logGeo = new THREE.CylinderGeometry(0.62, 0.62, 10.6, 10);
    logGeo.rotateX(Math.PI / 2);
    [[-1.1, 1.95], [0, 1.95], [1.1, 1.95], [-0.55, 2.95], [0.55, 2.95]].forEach(([lx, ly]) => {
      const log = new THREE.Mesh(logGeo, logMat);
      log.position.set(lx, ly, 0); log.castShadow = true; g.add(log);
    });
  } else if (kind === 'caboose') {
    const cabMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.25 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.45 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.0, 3.1, 9.6), cabMat);
    body.position.y = 2.95; body.castShadow = true; g.add(body);
    const cupola = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 3.4), cabMat);
    cupola.position.y = 5.05; cupola.castShadow = true; g.add(cupola);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.24, 3.8), roofMat);
    roof.position.y = 5.8; g.add(roof);
  } else {
    const colorHex = kind === 'blue' ? 0x1d4ed8 : 0x9a3412;
    const boxMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.58, metalness: 0.28 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.1, 3.6, 11.4), boxMat);
    body.position.y = 3.2; body.castShadow = true; body.receiveShadow = true; g.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.28, 11.6), baseMat);
    roof.position.y = 5.1; g.add(roof);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.65, 0.65, 0.34, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  [-4.0, 4.0].forEach((wz) => {
    [-1.85, 1.85].forEach((wx) => {
      const w = new THREE.Mesh(wheelGeo, steelMat);
      w.position.set(wx, 0.68, wz); g.add(w);
    });
  });

  return g;
}

function buildIronRailTrain() {
  ironRailSmokePuffs = [];
  const cars = [];
  const specs = [
    { kind: 'loco',    length: 14.0, offsetAng: 0.0 },
    { kind: 'rust',    length: 12.6, offsetAng: -0.132 },
    { kind: 'flatbed', length: 12.6, offsetAng: -0.258 },
    { kind: 'blue',    length: 12.6, offsetAng: -0.384 },
    { kind: 'caboose', length: 11.0, offsetAng: -0.506 }
  ];

  specs.forEach((sp) => {
    const mesh = sp.kind === 'loco' ? createLocomotiveMesh() : createFreightCarMesh(sp.kind);
    worldGroup.add(mesh);
    cars.push({
      kind: sp.kind,
      length: sp.length,
      offsetAng: sp.offsetAng,
      mesh,
      x: IRON_RAIL_RADIUS,
      z: 0,
      heading: 0
    });
  });

  // Optional showcase GLB drop-in hooks: automatically swap locomotive & wagons if present in public/models/
  if (graphicsQuality !== 'low') {
    tryLoadShowcaseModel('/models/train-locomotive.glb', (modelScene) => {
      if (!ironRailTrain || !ironRailTrain.cars[0]) return;
      const locoGroup = ironRailTrain.cars[0].mesh;
      while (locoGroup.children.length > 0) locoGroup.remove(locoGroup.children[0]);
      locoGroup.add(normalizeShowcaseModel(modelScene, 13.6, { yOffset: 0.12 }));
    });
    tryLoadShowcaseModel('/models/train-wagon.glb', (modelScene) => {
      if (!ironRailTrain) return;
      for (let i = 1; i < ironRailTrain.cars.length; i++) {
        const carGroup = ironRailTrain.cars[i].mesh;
        while (carGroup.children.length > 0) carGroup.remove(carGroup.children[0]);
        carGroup.add(normalizeShowcaseModel(modelScene, 12.0, { yOffset: 0.12 }));
      }
    });
  }

  // Pooled locomotive steam puffs
  const puffGeo = new THREE.SphereGeometry(0.85, 8, 8);
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.0, depthWrite: false });
    const mesh = new THREE.Mesh(puffGeo, mat);
    worldGroup.add(mesh);
    ironRailSmokePuffs.push({ mesh, mat, phase: i / 10, ox: 0, oy: 0, oz: 0 });
  }

  ironRailTrain = {
    cars,
    angularSpeed: 0.22 // ~25 m/s (~55 MPH) around r=114m
  };
  updateIronRailTrain(0);
}

function updateIronRailTrain(dt) {
  if (!ironRailTrain || currentMapId !== 'iron_rail') return;
  const r = IRON_RAIL_RADIUS;
  const y = IRON_RAIL_Y + 0.16;
  // Deterministic time source so multiplayer host & guests always see the train in the exact same position!
  const elapsed = matchActive ? Math.max(0, config.durationMinutes * 60 - timeRemaining) : gfxElapsedTime;
  const leadAng = elapsed * ironRailTrain.angularSpeed;

  for (let i = 0; i < ironRailTrain.cars.length; i++) {
    const car = ironRailTrain.cars[i];
    const ang = leadAng + car.offsetAng;
    const cx = Math.cos(ang) * r;
    const cz = Math.sin(ang) * r;
    // Tangent direction of travel along circle as ang increases
    const tx = -Math.sin(ang);
    const tz = Math.cos(ang);
    const heading = Math.atan2(tx, tz);

    car.x = cx;
    car.z = cz;
    car.heading = heading;
    car.mesh.position.set(cx, y, cz);
    car.mesh.rotation.set(0, heading, 0);
  }

  // Animate locomotive smoke puffs
  const loco = ironRailTrain.cars[0];
  if (loco && ironRailSmokePuffs.length > 0) {
    const sx = loco.x + Math.sin(loco.heading) * 4.4;
    const sz = loco.z + Math.cos(loco.heading) * 4.4;
    const sy = y + 5.9;
    for (let i = 0; i < ironRailSmokePuffs.length; i++) {
      const sp = ironRailSmokePuffs[i];
      const prevPhase = sp.phase;
      sp.phase = (sp.phase + dt * 0.55) % 1;
      if (sp.phase < prevPhase || (sp.ox === 0 && sp.oz === 0)) {
        sp.ox = sx; sp.oy = sy; sp.oz = sz;
      }
      const t = sp.phase;
      sp.mesh.position.set(sp.ox, sp.oy + t * 8.5, sp.oz);
      sp.mesh.scale.setScalar(0.55 + t * 2.1);
      sp.mat.opacity = Math.sin(t * Math.PI) * 0.45;
    }
  }

  // Moving train collision against ATVs (and loose red ball) during active match
  if (!matchActive) return;
  const roofY = IRON_RAIL_Y + 5.6;
  for (let aIdx = 0; aIdx < atvs.length; aIdx++) {
    const atv = atvs[aIdx];
    if (atv.isRemote) continue;
    if (atv.pos.y > roofY) continue; // Jumping cleanly OVER the train!

    for (let cIdx = 0; cIdx < ironRailTrain.cars.length; cIdx++) {
      const car = ironRailTrain.cars[cIdx];
      const dx = atv.pos.x - car.x;
      const dz = atv.pos.z - car.z;
      if (Math.abs(dx) > 10 || Math.abs(dz) > 10) continue;

      const cos = Math.cos(-car.heading), sin = Math.sin(-car.heading);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const halfW = 3.1;
      const halfL = car.length * 0.5 + 1.2;

      if (Math.abs(lx) < halfW && Math.abs(lz) < halfL) {
        // Knock ATV outward from track & tip over
        const pushSign = lx >= 0 ? 1 : -1;
        const outX = Math.cos(car.heading) * pushSign;
        const outZ = -Math.sin(car.heading) * pushSign;
        atv.pos.x += outX * (halfW - Math.abs(lx) + 1.2);
        atv.pos.z += outZ * (halfW - Math.abs(lx) + 1.2);
        atv.vel.x = outX * 26;
        atv.vel.z = outZ * 26;
        atv.vel.y = Math.max(atv.vel.y, 13.5);
        atv.grounded = false;
        if (!atv.tipped) atv.triggerTipOver(pushSign);
        break;
      }
    }
  }
}

function buildIronRailDetails(rand) {
  // Red-rock canyon spires & boulders outside and inside the rail loop
  const mesaMat = new THREE.MeshStandardMaterial({ map: getSandstoneTexture(), color: 0xb4532a, roughness: 0.9, flatShading: true });
  const rockGeo = new THREE.DodecahedronGeometry(2.2, 0);

  let rk = 0, att = 0;
  while (rk < 52 && att < 600) {
    att++;
    const a = rand() * Math.PI * 2;
    const r = 24 + rand() * (BOWL_START_RADIUS - 28);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(Math.hypot(x, z) - IRON_RAIL_RADIUS) < 16) continue;
    if (Math.abs(Math.hypot(x, z) - 72) < 12) continue;
    if (ramps.some((rp) => Math.hypot(x - rp.x, z - rp.z) < 20)) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 9)) continue;

    const y = getBaseTerrainHeight(x, z);
    const sc = 0.9 + rand() * 1.4;
    const rock = new THREE.Mesh(rockGeo, mesaMat);
    rock.position.set(x, y + 0.65 * sc, z);
    rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    rock.scale.set(sc * 1.35, sc * 0.95, sc);
    rock.castShadow = true; rock.receiveShadow = true;
    worldGroup.add(rock);
    obstacles.push({ x, z, radius: 2.1 * sc });
    rk++;
  }

  // Rustic wooden rail depot building near outer north-west rim
  const dx = -148, dz = -58, dy = getBaseTerrainHeight(dx, dz);
  const depot = new THREE.Group();
  depot.position.set(dx, dy, dz);
  depot.rotation.y = 0.45;
  const wallMat = new THREE.MeshStandardMaterial({ map: getLogWallTexture(), color: 0xc2956b, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ map: getRoofShingleTexture(), color: 0x475569, roughness: 0.78 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(16, 7.2, 10), wallMat);
  body.position.y = 3.6; body.castShadow = true; body.receiveShadow = true; depot.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(12.2, 4.2, 4), roofMat);
  roof.position.y = 9.2; roof.rotation.y = Math.PI / 4; roof.scale.set(1.15, 1, 0.75); roof.castShadow = true; depot.add(roof);
  worldGroup.add(depot);
  boxObstacles.push({ x: dx, z: dz, halfW: 8.6, halfD: 5.6, yaw: 0.45 });
}

function buildIronRailFeatures() {
  buildIronRailTrack();
  buildIronRailRamps();
  buildIronRailTrain();
}
