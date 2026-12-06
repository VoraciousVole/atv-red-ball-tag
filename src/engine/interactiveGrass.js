import * as THREE from 'three';

const GRID_SIZE = 78.0;
const HALF_GRID = 39.0;
const MAX_COLLIDERS = 12;
const BLADE_SEGMENTS = 5;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildCurvedBladeGeometry() {
  // 5-segment tapered 3D blade: rows 0..4 have left/right vertices, row 5 converges to tip
  const vertexCount = BLADE_SEGMENTS * 2 + 1; // 11 vertices
  const positions = new Float32Array(vertexCount * 3);
  const sides = new Float32Array(vertexCount);
  const indices = [];

  for (let s = 0; s < BLADE_SEGMENTS; s++) {
    const t = s / BLADE_SEGMENTS;
    const taper = Math.pow(1.0 - t, 0.72);
    const halfW = 0.5 * taper;
    const baseIdx = s * 2;

    positions[baseIdx * 3] = -halfW;
    positions[baseIdx * 3 + 1] = t;
    positions[baseIdx * 3 + 2] = 0.0;
    sides[baseIdx] = -1.0;

    positions[(baseIdx + 1) * 3] = halfW;
    positions[(baseIdx + 1) * 3 + 1] = t;
    positions[(baseIdx + 1) * 3 + 2] = 0.0;
    sides[baseIdx + 1] = 1.0;
  }

  // Tip vertex at t = 1.0
  const tipIdx = BLADE_SEGMENTS * 2;
  positions[tipIdx * 3] = 0.0;
  positions[tipIdx * 3 + 1] = 1.0;
  positions[tipIdx * 3 + 2] = 0.0;
  sides[tipIdx] = 0.0;

  for (let s = 0; s < BLADE_SEGMENTS - 1; s++) {
    const b0 = s * 2;
    const b1 = b0 + 1;
    const t0 = b0 + 2;
    const t1 = b0 + 3;
    indices.push(b0, b1, t1);
    indices.push(b0, t1, t0);
  }
  const lastBase = (BLADE_SEGMENTS - 1) * 2;
  indices.push(lastBase, lastBase + 1, tipIdx);

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
  geo.setIndex(indices);
  return geo;
}

const GRASS_VERTEX_SHADER = /* glsl */`
  attribute float aSide;
  attribute vec4 aInstanceData;       // x: baseX, y: baseZ, z: yaw, w: heightScale
  attribute vec4 aInstanceColorSeed;  // x: archLean, y: colorMix, z: phase, w: widthScale

  uniform float uTime;
  uniform float uWaterY;
  uniform vec3 uCamPos;
  uniform float uWindStrength;
  uniform vec4 uDinoColliders[12];

  varying float vHeightFrac;
  varying float vColorMix;
  varying float vMeadowPatch;
  varying float vShoreWet;
  varying float vFogDepth;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  const float GRID_SIZE = 78.0;
  const float HALF_GRID = 39.0;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // Exact GLSL port of Hell Creek terrain math from public/index.html
  float riverCenterX(float z) {
    return sin(z * 0.016) * 52.0 - 12.0;
  }

  float riverHalfWidth(float z) {
    float oz = (z - 55.0) / 36.0;
    float oxbow = exp(-(oz * oz)) * 12.0;
    return 19.0 + sin(z * 0.025) * 4.0 + oxbow;
  }

  float getGameTrailFactor(float x, float z) {
    if (length(vec2(x, z)) >= 170.0) return 0.0;
    float rw = riverHalfWidth(z);
    float trailX = riverCenterX(z) + max(rw + 6.5, 30.0 + sin(z * 0.031) * 14.0);
    float normDist = abs(x - trailX) / 4.8;
    if (normDist >= 1.0) return 0.0;
    return max(0.0, 1.0 - normDist * normDist);
  }

  float getTerrainHeight(float x, float z) {
    float rc = riverCenterX(z);
    float rw = riverHalfWidth(z);
    float distRiver = abs(x - rc);

    float h = sin(x * 0.028) * cos(z * 0.026) * 2.2 + sin((x + z) * 0.055) * 0.75 + 1.1;
    if (x < -30.0 || z < -45.0) {
      h += max(0.0, (-x - 20.0) * 0.032) + max(0.0, (-z - 40.0) * 0.026);
    }

    float westBankDist = (rc - rw - 8.0) - x;
    if (westBankDist > 0.0 && westBankDist < 48.0) {
      float bankT = min(1.0, westBankDist / 26.0);
      float smoothBank = bankT * bankT * (3.0 - 2.0 * bankT);
      h += smoothBank * (3.6 + 1.4 * sin(z * 0.035));
    }

    float trailF = getGameTrailFactor(x, z);
    if (trailF > 0.0 && distRiver > rw + 3.0) {
      h -= trailF * 0.35;
    }

    if (distRiver < rw + 10.0) {
      float t = clamp((distRiver - (rw - 7.0)) / 17.0, 0.0, 1.0);
      float smoothT = t * t * (3.0 - 2.0 * t);
      float channelDepth = -3.3 + sin(z * 0.08) * 0.25;
      float iz = (z - 55.0) / 24.0;
      float ix = (x - rc) / 9.0;
      float island = exp(-(iz * iz)) * exp(-(ix * ix)) * 2.4;
      h = (channelDepth + island) * (1.0 - smoothT) + h * smoothT;
    }

    float r = length(vec2(x, z));
    if (r > 176.0) {
      float ang = atan(z, x);
      float rim = (r - 176.0) / 34.0;
      float ridgeProfile = sin(ang * 7.0) * 2.8 + cos(ang * 13.0 + 0.7) * 1.6 + sin(ang * 23.0) * 0.85;
      float terrace = sin(rim * 3.14159265 * 3.0) * 0.55 + rim * rim * 21.0;
      h += terrace + ridgeProfile * min(1.2, rim * 1.4);
    }
    return h;
  }

  void main() {
    vHeightFrac = position.y;
    vColorMix = aInstanceColorSeed.y;
    vMeadowPatch = 0.5;
    vShoreWet = 0.0;
    vFogDepth = 0.0;
    vWorldPos = vec3(0.0);
    vWorldNormal = vec3(0.0, 1.0, 0.0);

    // Cell-snapped toroidal modular wrapping around uCamPos.xz so blades lock to world coords
    vec2 wrapCell = floor((aInstanceData.xy - uCamPos.xz + HALF_GRID) / GRID_SIZE);
    vec2 worldXZ = aInstanceData.xy - wrapCell * GRID_SIZE;

    float camDist = length(worldXZ - uCamPos.xz);
    float distMask = 1.0 - smoothstep(28.5, 38.5, camDist);

    float worldR = length(worldXZ);
    float playMask = 1.0 - smoothstep(174.0, 186.0, worldR);

    float trailF = getGameTrailFactor(worldXZ.x, worldXZ.y);
    float trailMask = 1.0 - smoothstep(0.18, 0.45, trailF);

    float rc = riverCenterX(worldXZ.y);
    float rw = riverHalfWidth(worldXZ.y);
    float bankDist = abs(worldXZ.x - rc) - rw;
    float bankMask = smoothstep(1.2, 5.2, bankDist);

    float hC = getTerrainHeight(worldXZ.x, worldXZ.y);
    float waterMask = smoothstep(-0.95, -0.52, hC);

    float combinedMask = distMask * playMask * trailMask * bankMask * waterMask;
    if (combinedMask <= 0.002) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    // Terrain normal & steep cliff suppression
    float hX = getTerrainHeight(worldXZ.x + 1.0, worldXZ.y);
    float hZ = getTerrainHeight(worldXZ.x, worldXZ.y + 1.0);
    vec3 terrainNormal = normalize(vec3(hC - hX, 1.0, hC - hZ));
    float slopeMask = smoothstep(0.64, 0.84, terrainNormal.y);

    float patchN = valueNoise(worldXZ * 0.095) * 0.65 + valueNoise(worldXZ * 0.24) * 0.35;
    vMeadowPatch = patchN;

    float scale = combinedMask * slopeMask;
    if (scale <= 0.002) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    float bladeHeight = (0.48 + 0.56 * patchN) * aInstanceData.w * scale;
    float bladeWidth = 0.068 * aInstanceColorSeed.w * (0.65 + 0.35 * scale);

    float yaw = aInstanceData.z;
    vec2 bladeRight = vec2(cos(yaw), -sin(yaw));
    vec2 bladeFwd = vec2(sin(yaw), cos(yaw));

    float heightFrac = position.y;
    float archOffset = (heightFrac * heightFrac) * aInstanceColorSeed.x * bladeHeight;
    float vertY = heightFrac * bladeHeight * (1.0 - 0.14 * aInstanceColorSeed.x * heightFrac);

    // Multi-wave Hell Creek wind gusts + micro flutter
    float gust1 = sin(uTime * 1.65 + worldXZ.x * 0.14 + worldXZ.y * 0.09);
    float gust2 = cos(uTime * 2.45 - worldXZ.x * 0.08 + worldXZ.y * 0.19);
    float gustWave = smoothstep(-0.45, 0.95, 0.58 * gust1 + 0.42 * gust2);
    float flutter = sin(uTime * 4.1 + aInstanceColorSeed.z + worldXZ.x * 1.25 + worldXZ.y * 1.15) * 0.24;
    vec2 windDir = normalize(vec2(0.84, 0.54) + vec2(-0.22, 0.30) * sin(uTime * 0.55 + worldXZ.y * 0.06));
    float windBend = pow(max(heightFrac, 0.0001), 1.55);
    float windMag = uWindStrength * (0.28 + gustWave * 0.95 + flutter * (0.35 + uWindStrength)) * bladeHeight * windBend;
    vec2 windDisp = windDir * windMag;

    // Interactive Dinosaur Parting (nearest 12 colliders)
    vec2 partDisp = vec2(0.0);
    float partSquash = 0.0;
    float partBendPow = pow(max(heightFrac, 0.0001), 1.7);

    for (int i = 0; i < 12; i++) {
      vec4 col = uDinoColliders[i];
      if (col.w > 0.01) {
        vec2 toBlade = worldXZ - col.xz;
        float distHoriz = length(toBlade);
        float dy = abs(col.y - hC);
        if (distHoriz < col.w && dy < col.w * 1.75) {
          float push = (1.0 - smoothstep(0.0, col.w, distHoriz)) * (1.0 - smoothstep(col.w * 0.75, col.w * 1.75, dy));
          vec2 pushDir = distHoriz > 0.001 ? (toBlade / distHoriz) : bladeFwd;
          partDisp += pushDir * (push * col.w * 0.78 * partBendPow);
          partSquash += push * bladeHeight * 0.58 * partBendPow;
        }
      }
    }

    vec3 localOffset = vec3(
      bladeFwd.x * archOffset + windDisp.x + partDisp.x,
      max(0.015 * heightFrac, vertY - partSquash),
      bladeFwd.y * archOffset + windDisp.y + partDisp.y
    );

    // Conserve approximate botanical blade length under extreme parting
    float targetLen = heightFrac * bladeHeight;
    float curLen = length(localOffset);
    if (curLen > targetLen * 1.15 && curLen > 0.001) {
      localOffset *= (targetLen * 1.15) / curLen;
    }

    vec3 worldPos = vec3(
      worldXZ.x + localOffset.x + bladeRight.x * position.x * bladeWidth,
      hC - 0.03 + localOffset.y,
      worldXZ.y + localOffset.z + bladeRight.y * position.x * bladeWidth
    );

    vec3 bladeTangent = normalize(localOffset + vec3(0.0, 0.04, 0.0));
    vec3 bladeNormal = normalize(cross(vec3(bladeRight.x, 0.0, bladeRight.y), bladeTangent));
    bladeNormal = normalize(bladeNormal + vec3(bladeRight.x, 0.0, bladeRight.y) * (aSide * 0.34));
    vWorldNormal = normalize(mix(bladeNormal, terrainNormal, 0.42));

    vWorldPos = worldPos;
    vShoreWet = 1.0 - smoothstep(-0.12, 0.85, hC - uWaterY);

    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GRASS_FRAGMENT_SHADER = /* glsl */`
  uniform vec3 uCamPos;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyHorizon;
  uniform float uDayRatio;
  uniform float uRainIntensity;
  uniform float uNightVision;
  uniform float uNightRange;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying float vHeightFrac;
  varying float vColorMix;
  varying float vMeadowPatch;
  varying float vShoreWet;
  varying float vFogDepth;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    // Linear RGB palette: damp root olive -> Hell Creek meadow olive -> sunlit golden tip
    vec3 rootOlive = vec3(0.024, 0.042, 0.011);
    vec3 midOlive = mix(vec3(0.068, 0.112, 0.024), vec3(0.095, 0.132, 0.030), vColorMix);
    vec3 dryTip = mix(vec3(0.165, 0.215, 0.044), vec3(0.285, 0.235, 0.052), vColorMix * 0.65 + vMeadowPatch * 0.35);

    vec3 albedo = mix(rootOlive, midOlive, smoothstep(0.0, 0.48, vHeightFrac));
    albedo = mix(albedo, dryTip, pow(clamp(vHeightFrac, 0.0, 1.0), 1.45));

    // Shoreline & rain damp darkening
    float wetFactor = clamp(vShoreWet * 0.72 + uRainIntensity * 0.22, 0.0, 1.0);
    albedo *= mix(1.0, 0.64, wetFactor);

    // Root ambient occlusion gradient
    float rootAO = mix(0.28, 1.0, smoothstep(0.0, 0.68, vHeightFrac));

    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) {
      N = normalize(mix(-N, vec3(0.0, 1.0, 0.0), 0.55));
    }

    vec3 sunDirN = normalize(uSunDir);
    vec3 viewDir = normalize(uCamPos - vWorldPos);

    // Wrap diffuse sunlight + sky/ground hemisphere ambient fill
    float ndl = dot(N, sunDirN);
    float wrapDiffuse = clamp((ndl + 0.48) / 1.48, 0.0, 1.0);

    // Backlit subsurface translucency glow toward uSunDir
    float backScatter = pow(clamp(dot(-viewDir, sunDirN), 0.0, 1.0), 3.0);
    float translucencyMask = (0.28 + 0.72 * vHeightFrac) * uDayRatio;
    vec3 sssGlow = uSunColor * albedo * (backScatter * 1.15 * translucencyMask);

    vec3 skyFill = mix(vec3(0.035, 0.055, 0.045), mix(uSkyHorizon, uSkyZenith, 0.35) * 0.45, clamp(uDayRatio, 0.0, 1.0));
    vec3 directSun = uSunColor * (wrapDiffuse * (0.14 + 1.25 * clamp(uDayRatio, 0.0, 1.0)));

    vec3 litCol = albedo * (skyFill + directSun) * rootAO + sssGlow * rootAO;

    // Night Sense tapetum illumination & silver-slate rim visibility
    float nv = clamp(uNightVision, 0.0, 1.0);
    if (nv > 0.005) {
      float camDist = distance(vWorldPos, uCamPos);
      float nightMask = 1.0 - smoothstep(uNightRange * 0.28, uNightRange, camDist);
      float lum = dot(litCol, vec3(0.2126, 0.7152, 0.0722));
      float rim = pow(1.0 - clamp(abs(dot(N, viewDir)), 0.0, 1.0), 2.35);
      vec3 nightCol = vec3(max(lum, 0.025 * rootAO)) * vec3(0.84, 0.90, 0.87) * (0.28 + 1.15 * nightMask);
      nightCol += vec3(0.18, 0.23, 0.21) * rim * nightMask * (0.35 + 0.65 * vHeightFrac);
      litCol = mix(litCol, nightCol, nv);
    }

    // Exponential squared fog matching THREE.FogExp2
    float fogArg = uFogDensity * vFogDepth;
    float fogFactor = 1.0 - exp(-(fogArg * fogArg));
    litCol = mix(litCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(litCol, 1.0);
  }
`;

/**
 * Creates the high-density GPU-wrapped, dinosaur-parting 3D Hell Creek grass field.
 */
export function createInteractiveGrassField({ envUniforms = null, isSoftwareGl = false } = {}) {
  const cols = isSoftwareGl ? 40 : 220;
  const rows = isSoftwareGl ? 50 : 250;
  const instanceCount = cols * rows; // 2,000 software GL | 55,000 hardware GPU
  const swWidthBoost = isSoftwareGl ? 2.0 : 1.0;

  const geometry = buildCurvedBladeGeometry();

  const instanceData = new Float32Array(instanceCount * 4);
  const instanceColorSeed = new Float32Array(instanceCount * 4);
  const rand = mulberry32(0x6600a7e1);

  const cellW = GRID_SIZE / cols;
  const cellH = GRID_SIZE / rows;

  let idx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i4 = idx * 4;
      const baseX = (c + 0.08 + 0.84 * rand()) * cellW;
      const baseZ = (r + 0.08 + 0.84 * rand()) * cellH;
      const yaw = rand() * Math.PI * 2.0;
      const heightScale = 0.68 + rand() * 0.66;

      instanceData[i4] = baseX;
      instanceData[i4 + 1] = baseZ;
      instanceData[i4 + 2] = yaw;
      instanceData[i4 + 3] = heightScale;

      instanceColorSeed[i4] = 0.16 + rand() * 0.34;                    // archLean
      instanceColorSeed[i4 + 1] = rand();                              // colorMix
      instanceColorSeed[i4 + 2] = rand() * Math.PI * 2;                // phase
      instanceColorSeed[i4 + 3] = (0.82 + rand() * 0.42) * swWidthBoost; // widthScale

      idx++;
    }
  }

  geometry.setAttribute('aInstanceData', new THREE.InstancedBufferAttribute(instanceData, 4));
  geometry.setAttribute('aInstanceColorSeed', new THREE.InstancedBufferAttribute(instanceColorSeed, 4));
  geometry.instanceCount = instanceCount;

  // Pre-allocated collider uniforms and scratch insertion buffers (zero per-frame allocations)
  const colliderArray = Array.from({ length: MAX_COLLIDERS }, () => new THREE.Vector4(0, -9999, 0, 0));
  const _topDistSq = new Float64Array(MAX_COLLIDERS);
  const _topIndex = new Int32Array(MAX_COLLIDERS);

  const uniforms = {
    uTime: (envUniforms && envUniforms.uTime) || { value: 0.0 },
    uWaterY: (envUniforms && envUniforms.uWaterY) || { value: -1.2 },
    uCamPos: (envUniforms && envUniforms.uCamPos) || { value: new THREE.Vector3() },
    uWindStrength: (envUniforms && envUniforms.uWindStrength) || { value: 0.4 },
    uRainIntensity: (envUniforms && envUniforms.uRainIntensity) || { value: 0.0 },
    uSunDir: (envUniforms && envUniforms.uSunDir) || { value: new THREE.Vector3(0.55, 0.68, 0.48).normalize() },
    uSunColor: (envUniforms && envUniforms.uSunColor) || { value: new THREE.Color(0xFFF1D6) },
    uSkyZenith: (envUniforms && envUniforms.uSkyZenith) || { value: new THREE.Color(0x7FA7C6) },
    uSkyHorizon: (envUniforms && envUniforms.uSkyHorizon) || { value: new THREE.Color(0xB8C8C4) },
    uDayRatio: (envUniforms && envUniforms.uDayRatio) || { value: 1.0 },
    uNightVision: (envUniforms && (envUniforms.uNightVision || envUniforms.uNightSense)) || { value: 0.0 },
    uNightRange: (envUniforms && envUniforms.uNightRange) || { value: 36.0 },
    uFogColor: { value: new THREE.Color(0xB8C8C4) },
    uFogDensity: { value: 0.0042 },
    uDinoColliders: { value: colliderArray }
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: GRASS_VERTEX_SHADER,
    fragmentShader: GRASS_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    depthTest: true
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'HellCreekInteractiveGrass';
  mesh.frustumCulled = false;
  mesh.userData.skipGtao = true;

  function updateColliders(dinos, camPos) {
    const refPos = camPos || uniforms.uCamPos.value;
    const refX = refPos && Number.isFinite(refPos.x) ? refPos.x : 0;
    const refZ = refPos && Number.isFinite(refPos.z) ? refPos.z : 0;

    let count = 0;
    for (let i = 0; i < MAX_COLLIDERS; i++) {
      _topDistSq[i] = Infinity;
      _topIndex[i] = -1;
    }

    if (Array.isArray(dinos)) {
      for (let i = 0; i < dinos.length; i++) {
        const d = dinos[i];
        if (!d || d.alive === false) continue;
        const p = d.pos || d.position;
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;

        const dx = p.x - refX;
        const dz = p.z - refZ;
        const dSq = d.isPlayer ? -1.0 : (dx * dx + dz * dz);

        // Ignore far dinos well outside the 78m grass field (> 52m from cam)
        if (!d.isPlayer && dSq > 2704.0) continue;

        if (count < MAX_COLLIDERS || dSq < _topDistSq[MAX_COLLIDERS - 1]) {
          let insertAt = Math.min(count, MAX_COLLIDERS - 1);
          while (insertAt > 0 && dSq < _topDistSq[insertAt - 1]) {
            if (insertAt < MAX_COLLIDERS) {
              _topDistSq[insertAt] = _topDistSq[insertAt - 1];
              _topIndex[insertAt] = _topIndex[insertAt - 1];
            }
            insertAt--;
          }
          _topDistSq[insertAt] = dSq;
          _topIndex[insertAt] = i;
          if (count < MAX_COLLIDERS) count++;
        }
      }
    }

    for (let i = 0; i < MAX_COLLIDERS; i++) {
      const idxHit = i < count ? _topIndex[i] : -1;
      if (idxHit >= 0) {
        const d = dinos[idxHit];
        const p = d.pos || d.position;
        const py = Number.isFinite(p.y) ? p.y : 0.0;
        let radius = 1.0;
        if (Number.isFinite(d.colliderRadius) && d.colliderRadius > 0) {
          radius = d.colliderRadius;
        } else if (Number.isFinite(d.radius) && d.radius > 0) {
          radius = d.radius;
        } else if (d.rig && d.rig.root && d.rig.root.scale) {
          radius = d.rig.root.scale.y * 0.92;
        }
        if (d.resting || d.sleeping) radius *= 1.18;
        radius = Math.max(0.45, Math.min(3.5, radius));
        colliderArray[i].set(p.x, py, p.z, radius);
      } else {
        colliderArray[i].set(0, -9999, 0, 0);
      }
    }
  }

  function updateFog(color, density) {
    if (color !== undefined && color !== null) {
      if (color.isColor) {
        uniforms.uFogColor.value.copy(color);
      } else {
        uniforms.uFogColor.value.set(color);
      }
    }
    if (Number.isFinite(density)) {
      uniforms.uFogDensity.value = Math.max(0.0, density);
    }
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return {
    mesh,
    uniforms,
    updateColliders,
    updateFog,
    dispose
  };
}
