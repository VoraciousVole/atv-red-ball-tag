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
      child.castShadow = opts.castShadow !== undefined ? opts.castShadow : true;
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

function normalizeWedgeRampModel(root, width, length, height) {
  const wrap = new THREE.Group();
  const clone = root.clone(true);
  clone.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  clone.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Align longest horizontal dimension with Z (launch axis)
  if (size.x > size.z * 1.15) {
    clone.rotation.y = Math.PI * 0.5;
    clone.updateMatrixWorld(true);
    box.setFromObject(clone);
    box.getSize(size);
    box.getCenter(center);
  }

  // Detect whether the tall launch lip is at +Z or -Z by sampling high-Y vertices
  let highZSum = 0, highCount = 0;
  const thresholdY = box.max.y - size.y * 0.2;
  const vTmp = new THREE.Vector3();
  clone.traverse((child) => {
    if (child.isMesh && child.geometry && child.geometry.attributes && child.geometry.attributes.position) {
      const pos = child.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        vTmp.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld);
        if (vTmp.y >= thresholdY) { highZSum += vTmp.z; highCount++; }
      }
    }
  });
  if (highCount > 0 && (highZSum / highCount) < center.z) {
    clone.rotation.y += Math.PI;
    clone.updateMatrixWorld(true);
    box.setFromObject(clone);
    box.getSize(size);
    box.getCenter(center);
  }

  // Exact-fit scale to match physics wedge (width x height x length)
  clone.scale.set(
    clone.scale.x * (width / Math.max(0.001, size.x)),
    clone.scale.y * (height / Math.max(0.001, size.y)),
    clone.scale.z * (length / Math.max(0.001, size.z))
  );
  clone.updateMatrixWorld(true);
  box.setFromObject(clone);
  box.getCenter(center);
  clone.position.x -= center.x;
  clone.position.z -= center.z;
  clone.position.y -= box.min.y;

  wrap.add(clone);
  return wrap;
}

function createProceduralWedgeMesh(width, length, height) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-length * 0.5, 0);
  shape.lineTo(length * 0.5, 0);
  shape.lineTo(length * 0.5, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  const mat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.72, metalness: 0.25 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return g;
}

function buildIronRailRamps() {
  const r = IRON_RAIL_RADIUS;
  // Clean 1-way wedge ramps:
  // 1) Center MEGA double-wide two-way jump: 2 side-by-side ramps facing +Z, and 2 side-by-side ramps facing -Z
  // 2) 4 over-track stunt kickers aimed straight across the circular railroad tracks
  const specs = [
    // Center two-way double-wide launch set (northbound +Z)
    { x: -5.4, z: -12, yaw: 0,       width: 10.6, length: 18, height: 5.0, kind: 'wedge' },
    { x:  5.4, z: -12, yaw: 0,       width: 10.6, length: 18, height: 5.0, kind: 'wedge' },
    // Center two-way double-wide launch set (southbound -Z, facing the first pair)
    { x: -5.4, z:  12, yaw: Math.PI, width: 10.6, length: 18, height: 5.0, kind: 'wedge' },
    { x:  5.4, z:  12, yaw: Math.PI, width: 10.6, length: 18, height: 5.0, kind: 'wedge' },

    // 4 Over-track kickers aimed outward across the moving freight train
    { x:  r - 17, z: 0,       yaw: -Math.PI * 0.5, width: 12, length: 18, height: 5.6, kind: 'wedge' },
    { x: -(r - 17), z: 0,     yaw:  Math.PI * 0.5, width: 12, length: 18, height: 5.6, kind: 'wedge' },
    { x: 0,       z:  r - 17, yaw: 0,              width: 12, length: 18, height: 5.6, kind: 'wedge' },
    { x: 0,       z: -(r - 17), yaw: Math.PI,      width: 12, length: 18, height: 5.6, kind: 'wedge' }
  ];

  const rampGroups = [];
  specs.forEach((s) => {
    const baseY = getBaseTerrainHeight(s.x, s.z) - 0.25;
    ramps.push({ ...s, baseY });
    const g = new THREE.Group();
    g.position.set(s.x, baseY, s.z);
    g.rotation.y = s.yaw;
    g.add(createProceduralWedgeMesh(s.width, s.length, s.height));
    worldGroup.add(g);
    rampGroups.push({ group: g, spec: s });
  });

  // Swap in the real low-poly 3D ramp model (/models/ramp/scene.gltf) on all ramps
  tryLoadShowcaseModel('/models/ramp/scene.gltf', (modelScene) => {
    rampGroups.forEach(({ group, spec }) => {
      if (!group.parent) return;
      while (group.children.length > 0) group.remove(group.children[0]);
      group.add(normalizeWedgeRampModel(modelScene, spec.width, spec.length, spec.height));
    });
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

  // Load real Quaternius GLB models for each car on Med/High (falls back to procedural on Low)
  if (graphicsQuality !== 'low') {
    const carModelMap = [
      { idx: 0, url: '/models/train-locomotive.glb', len: 13.6 },
      { idx: 1, url: '/models/train-container.glb',  len: 12.2 },
      { idx: 2, url: '/models/train-coal.glb',       len: 12.2 },
      { idx: 3, url: '/models/train-wagon.glb',      len: 12.2 },
      { idx: 4, url: '/models/train-container.glb',  len: 11.4 }
    ];
    carModelMap.forEach(({ idx, url, len }) => {
      tryLoadShowcaseModel(url, (modelScene) => {
        if (!ironRailTrain || !ironRailTrain.cars[idx]) return;
        const carGroup = ironRailTrain.cars[idx].mesh;
        while (carGroup.children.length > 0) carGroup.remove(carGroup.children[0]);
        carGroup.add(normalizeShowcaseModel(modelScene, len, { yOffset: 0.12 }));
      });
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

  // Moving train collision & crossing horn alerts during active match
  if (!matchActive) return;
  if (loco && typeof sound !== 'undefined' && sound.playTrainHorn) {
    const locoAng = ((leadAng + loco.offsetAng) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const crossings = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
    for (let k = 0; k < crossings.length; k++) {
      let diff = locoAng - crossings[k];
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) < 0.10) {
        const dPlayer = playerATV ? Math.hypot(playerATV.pos.x - loco.x, playerATV.pos.z - loco.z) : 40;
        sound.playTrainHorn(dPlayer);
        if (dPlayer < 32 && sound.playVoiceLine && sound._canPlay('vo_train_gap', 24000)) {
          sound.playVoiceLine('train_watch', false);
        }
        break;
      }
    }
  }
  const roofY = IRON_RAIL_Y + 5.6;
  for (let aIdx = 0; aIdx < atvs.length; aIdx++) {
    const atv = atvs[aIdx];
    if (atv.isRemote || !atv.alive || atv.respawnTimer > 0) continue;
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
        // Knock vehicle outward from track, tip over, and deal train hazard damage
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
        if (atv.isPlayer && typeof sound !== 'undefined' && sound.playVoiceLine) {
          sound.playVoiceLine('train_watch', false);
        }
        if (typeof applyVehicleDamage === 'function') {
          applyVehicleDamage(atv, 35, null, outX, outZ, 0);
        }
        break;
      }
    }
  }
}

// ---- Gritty WDL Demolition Stadium Procedural Textures (Iron Rail Canyon Testbed) ----
let _ironRailDirtTex = null;
function getIronRailGrittyDirtTexture() {
  if (_ironRailDirtTex) return _ironRailDirtTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9c7c48';
  ctx.fillRect(0, 0, 256, 256);
  let s = 9182;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  // Scorched dust & mottled clay patches
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 256, y = rnd() * 256, r = 3 + rnd() * 16;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(66, 46, 24, 0.28)' : (i % 3 === 1 ? 'rgba(196, 166, 98, 0.26)' : 'rgba(34, 28, 22, 0.22)');
    ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.4 + rnd() * 0.6), rnd() * 3, 0, Math.PI * 2); ctx.fill();
  }
  // Dark tire/tread ruts & oil streaks
  ctx.strokeStyle = 'rgba(28, 22, 16, 0.26)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    const y0 = rnd() * 256;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(85, y0 + (rnd() - 0.5) * 40, 170, y0 + (rnd() - 0.5) * 40, 256, y0);
    ctx.stroke();
  }
  // Fine grit speckles
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(18,14,10,0.28)' : 'rgba(235,212,155,0.22)';
    ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  _ironRailDirtTex = tex;
  return tex;
}

let _concreteBunkerTex = null;
function getConcreteBunkerTexture() {
  if (_concreteBunkerTex) return _concreteBunkerTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7c5c3e';
  ctx.fillRect(0, 0, 256, 256);
  let s = 4421;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  // Heavy weathered adobe / concrete blocks
  for (let row = 0; row < 6; row++) {
    const y = row * 42;
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + off;
      const shade = Math.floor(rnd() * 28 - 14);
      ctx.fillStyle = `rgb(${128 + shade}, ${94 + shade}, ${64 + shade})`;
      ctx.fillRect(x + 2, y + 2, 60, 38);
      ctx.strokeStyle = 'rgba(24, 16, 10, 0.72)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1, y + 1, 62, 40);
    }
  }
  // Soot blast stains & grime drips
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(20, 14, 10, 0.25)' : 'rgba(175, 140, 96, 0.18)';
    ctx.fillRect(rnd() * 256, rnd() * 256, 4 + rnd() * 14, 6 + rnd() * 22);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  _concreteBunkerTex = tex;
  return tex;
}

let _spectatorCrowdTex = null;
function getSpectatorCrowdTexture() {
  if (_spectatorCrowdTex) return _spectatorCrowdTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1e1410';
  ctx.fillRect(0, 0, 256, 128);
  const colors = ['#991b1b', '#b91c1c', '#7f1d1d', '#d97706', '#1e3a8a', '#cbd5e1', '#78350f'];
  let s = 7711;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let row = 0; row < 8; row++) {
    const y = 8 + row * 15;
    ctx.fillStyle = '#29201a';
    ctx.fillRect(0, y + 7, 256, 4);
    for (let x = 4; x < 252; x += 8) {
      ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
      ctx.fillRect(x, y, 6, 8);
      ctx.fillStyle = '#e5c29f';
      ctx.fillRect(x + 1, y - 3, 4, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  _spectatorCrowdTex = tex;
  return tex;
}

function getWdlBillboardTexture(line1, line2, accentHex) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = accentHex || '#facc15';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = '#dc2626';
  ctx.font = 'italic bold 44px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(line1, 128, 62);
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(line2, 128, 100);
  // Gritty dust overlay
  ctx.fillStyle = 'rgba(120, 82, 42, 0.22)';
  ctx.fillRect(0, 0, 256, 128);
  return new THREE.CanvasTexture(c);
}

let _timberFenceTex = null;
function getTimberFenceTexture() {
  if (_timberFenceTex) return _timberFenceTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c4430';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? '#6e523a' : '#533c29';
    ctx.fillRect(0, y + 2, 128, 26);
    ctx.fillStyle = '#241810';
    ctx.fillRect(0, y, 128, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  _timberFenceTex = tex;
  return tex;
}

function buildIronRailDetails(rand) {
  const bunkerMat = new THREE.MeshStandardMaterial({ map: getConcreteBunkerTexture(), roughness: 0.92, metalness: 0.08 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.55 });
  const crowdMat = new THREE.MeshStandardMaterial({ map: getSpectatorCrowdTexture(), roughness: 0.9 });
  const fenceMat = new THREE.MeshStandardMaterial({ map: getTimberFenceTexture(), roughness: 0.92 });
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x574c42, roughness: 0.94, metalness: 0.05 });

  // 1. Walled-In Demolition Stadium Perimeter (24 weathered concrete bunker segments ringing R = 148m)
  const wallR = 148;
  const segCount = 24;
  const segLen = (2 * Math.PI * wallR) / segCount + 2.5;
  const ventGlowMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  for (let i = 0; i < segCount; i++) {
    const ang = (i / segCount) * Math.PI * 2;
    const wx = Math.cos(ang) * wallR, wz = Math.sin(ang) * wallR;
    const wy = getBaseTerrainHeight(wx, wz);
    const wallGrp = new THREE.Group();
    wallGrp.position.set(wx, wy, wz);
    wallGrp.rotation.y = -ang + Math.PI * 0.5;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(segLen, 13.5, 4.5), bunkerMat);
    wall.position.y = 6.2; wall.castShadow = true; wall.receiveShadow = true;
    wallGrp.add(wall);
    // Scorched circular furnace vents along alternating wall panels (iconic WDL arena touch!)
    if (i % 3 === 0) {
      [-9, 0, 9].forEach((vx) => {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 0.8, 12), darkSteelMat);
        ring.rotation.x = Math.PI / 2; ring.position.set(vx, 4.8, 2.3); wallGrp.add(ring);
        const core = new THREE.Mesh(new THREE.CircleGeometry(1.45, 10), ventGlowMat);
        core.position.set(vx, 4.8, 2.75); wallGrp.add(core);
      });
    }
    worldGroup.add(wallGrp);
  }

  // 2. 4 Towering Spectator Grandstands & Steel Light Towers overlooking the walls
  const standAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  const towerLights = [];
  standAngles.forEach((ang) => {
    const sr = wallR + 14;
    const sx = Math.cos(ang) * sr, sz = Math.sin(ang) * sr;
    const sy = getBaseTerrainHeight(sx, sz);
    const st = new THREE.Group();
    st.position.set(sx, sy, sz);
    st.rotation.y = -ang + Math.PI * 0.5;
    // Sloped crowd deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(44, 16, 14), crowdMat);
    deck.position.set(0, 15, -4); deck.rotation.x = 0.42; st.add(deck);
    // Corrugated steel canopy roof + support posts
    const roof = new THREE.Mesh(new THREE.BoxGeometry(46, 1.4, 18), darkSteelMat);
    roof.position.set(0, 27, -2); roof.rotation.x = 0.14; st.add(roof);
    [-20, 0, 20].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.2, 26, 1.2), darkSteelMat);
      post.position.set(px, 14, -9); st.add(post);
    });
    // Tall floodlight truss tower next to each grandstand
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 36, 2.6), darkSteelMat);
    tower.position.set(27, 18, -2); st.add(tower);
    const lampBank = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.2, 1.2), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
    lampBank.position.set(27, 35, 0.2); st.add(lampBank);
    worldGroup.add(st);
    towerLights.push({
      x: sx + 27 * Math.sin(ang),
      y: sy + 35,
      z: sz - 27 * Math.cos(ang),
      color: 0xfef3c7,
      tilt: 2.38
    });
  });
  if (typeof buildArenaSearchlights === 'function') buildArenaSearchlights(towerLights);

  // 3. 4 Giant WDL Sponsor Billboards on Steel Stilts
  const billboards = [
    { ang: 0.0, l1: 'WDL', l2: 'THUNDER TANKS', acc: '#facc15' },
    { ang: Math.PI * 0.5, l1: 'IRON RAIL', l2: 'LIVE FREIGHT ARENA', acc: '#f97316' },
    { ang: Math.PI, l1: 'WDL', l2: 'CRUSH OR BE CRUSHED', acc: '#ef4444' },
    { ang: Math.PI * 1.5, l1: 'DANGER', l2: 'HEAVY ARMOR ZONE', acc: '#38bdf8' }
  ];
  billboards.forEach((bb) => {
    const br = wallR + 4;
    const bx = Math.cos(bb.ang) * br, bz = Math.sin(bb.ang) * br;
    const by = getBaseTerrainHeight(bx, bz);
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    bg.rotation.y = -bb.ang + Math.PI * 0.5;
    [-6, 6].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 19, 0.9), darkSteelMat);
      leg.position.set(lx, 9.5, 0); bg.add(leg);
    });
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(18, 9, 0.8),
      new THREE.MeshStandardMaterial({ map: getWdlBillboardTexture(bb.l1, bb.l2, bb.acc), roughness: 0.65 })
    );
    board.position.set(0, 18.5, 0.4); bg.add(board);
    worldGroup.add(bg);
  });

  // 4. Street-Level Tactical Cover: Concrete Jersey Barriers & Timber Blast Fences
  const coverAngles = [0.35, 1.15, 1.95, 2.75, 3.55, 4.35, 5.15, 5.95];
  coverAngles.forEach((ang, idx) => {
    const cr = idx % 2 === 0 ? 46 : 124;
    const cx = Math.cos(ang) * cr, cz = Math.sin(ang) * cr;
    if (ramps.some((rp) => Math.hypot(cx - rp.x, cz - rp.z) < 22)) return;
    const cy = getBaseTerrainHeight(cx, cz);
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    cg.rotation.y = -ang;
    if (idx % 2 === 0) {
      // Cluster of 3 angled concrete Jersey barriers
      [-3.8, 0, 3.8].forEach((oz) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.45, 2.8, 4), barrierMat);
        b.rotation.y = Math.PI * 0.25;
        b.position.set(0, 1.3, oz); b.castShadow = true; b.receiveShadow = true;
        cg.add(b);
      });
      boxObstacles.push({ x: cx, z: cz, hw: 2.2, hd: 5.4 });
    } else {
      // Weathered timber blast fence
      const f = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.8, 12.5), fenceMat);
      f.position.y = 1.9; f.castShadow = true; f.receiveShadow = true;
      cg.add(f);
      boxObstacles.push({ x: cx, z: cz, hw: 1.6, hd: 6.4 });
    }
    worldGroup.add(cg);
  });

  // 5. 2 Parked Olive Military Supply Trucks near the perimeter walls
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x4b5336, roughness: 0.85 });
  const canvasMat = new THREE.MeshStandardMaterial({ color: 0x6b6a52, roughness: 0.92 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
  [{ x: 118, z: -64, yaw: 0.6 }, { x: -116, z: 68, yaw: -2.2 }].forEach((tr) => {
    const ty = getBaseTerrainHeight(tr.x, tr.z);
    const tg = new THREE.Group();
    tg.position.set(tr.x, ty, tr.z); tg.rotation.y = tr.yaw;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 2.8), oliveMat); cab.position.set(0, 2.0, 2.8); cab.castShadow = true; tg.add(cab);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, 6.2), canvasMat); bed.position.set(0, 2.4, -1.8); bed.castShadow = true; tg.add(bed);
    [[-1.6, 0.9, 2.6], [1.6, 0.9, 2.6], [-1.6, 0.9, -1.5], [1.6, 0.9, -1.5], [-1.6, 0.9, -3.6], [1.6, 0.9, -3.6]].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.6, 10), wheelMat);
      w.rotation.z = Math.PI / 2; w.position.set(wx, wy, wz); tg.add(w);
    });
    worldGroup.add(tg);
    boxObstacles.push({ x: tr.x, z: tr.z, hw: 2.8, hd: 5.2 });
  });

  // 6. Gritty red-rock canyon boulders scattered around the outer rail yard
  const mesaMat = new THREE.MeshStandardMaterial({ map: getSandstoneTexture(), color: 0x9a4824, roughness: 0.92, flatShading: true });
  const rockGeo = new THREE.DodecahedronGeometry(2.2, 0);
  let rk = 0, att = 0;
  while (rk < 28 && att < 400) {
    att++;
    const a = rand() * Math.PI * 2;
    const r = 34 + rand() * 102;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(Math.hypot(x, z) - IRON_RAIL_RADIUS) < 16) continue;
    if (Math.abs(Math.hypot(x, z) - 72) < 12) continue;
    if (ramps.some((rp) => Math.hypot(x - rp.x, z - rp.z) < 20)) continue;
    if (obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 9)) continue;
    if (boxObstacles.some((b) => Math.hypot(x - b.x, z - b.z) < 14)) continue;

    const y = getBaseTerrainHeight(x, z);
    const sc = 0.85 + rand() * 1.25;
    const rock = new THREE.Mesh(rockGeo, mesaMat);
    rock.position.set(x, y + 0.65 * sc, z);
    rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    rock.scale.set(sc * 1.35, sc * 0.95, sc);
    rock.castShadow = true; rock.receiveShadow = true;
    worldGroup.add(rock);
    obstacles.push({ x, z, radius: 2.1 * sc });
    rk++;
  }
}

function buildIronRailFeatures() {
  buildIronRailTrack();
  buildIronRailRamps();
  buildIronRailTrain();
}
