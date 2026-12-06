import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TEXTURE_SETS = ['forest', 'mud', 'sand', 'rock', 'bark'];
const MODEL_NAMES = [
  'rock_face_01',
  'rock_07',
  'tree_stump_01',
  'dead_tree_trunk',
  'fern_02',
  'shrub_03'
];
const BOTANICAL_MODELS = new Set(['fern_02', 'shrub_03']);

function mulberry32(seed) {
  let a = (seed >>> 0) || 0x51a7e1;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v) {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

function configureLoadedTexture(tex, { isColor = false, anisotropy = 8, repeat = true } = {}) {
  if (!tex) return null;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, Math.min(16, anisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function dequantizeAndCenterMeshGeometry(mesh) {
  const src = mesh && mesh.geometry;
  if (!src) return null;
  const posAttr = src.getAttribute('position');
  if (!posAttr) return null;

  const count = posAttr.count;
  const geo = new THREE.BufferGeometry();

  const posF32 = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    posF32[i * 3] = posAttr.getX(i);
    posF32[i * 3 + 1] = posAttr.getY(i);
    posF32[i * 3 + 2] = posAttr.getZ(i);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(posF32, 3));

  const nrmAttr = src.getAttribute('normal');
  if (nrmAttr) {
    const nrmF32 = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      nrmF32[i * 3] = nrmAttr.getX(i);
      nrmF32[i * 3 + 1] = nrmAttr.getY(i);
      nrmF32[i * 3 + 2] = nrmAttr.getZ(i);
    }
    geo.setAttribute('normal', new THREE.BufferAttribute(nrmF32, 3));
  }

  const uvAttr = src.getAttribute('uv');
  if (uvAttr) {
    const uvF32 = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      uvF32[i * 2] = uvAttr.getX(i);
      uvF32[i * 2 + 1] = uvAttr.getY(i);
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvF32, 2));
  }

  const colAttr = src.getAttribute('color');
  if (colAttr) {
    const itemSize = colAttr.itemSize || 3;
    const colF32 = new Float32Array(count * itemSize);
    for (let i = 0; i < count; i++) {
      colF32[i * itemSize] = colAttr.getX(i);
      colF32[i * itemSize + 1] = colAttr.getY(i);
      colF32[i * itemSize + 2] = colAttr.getZ(i);
      if (itemSize === 4) colF32[i * itemSize + 3] = colAttr.getW(i);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colF32, itemSize));
  }

  if (src.index) {
    geo.setIndex(src.index.clone());
  }

  mesh.updateMatrixWorld(true);
  geo.applyMatrix4(mesh.matrixWorld);
  if (!nrmAttr) {
    geo.computeVertexNormals();
  }

  geo.computeBoundingBox();
  const gBox = geo.boundingBox;
  if (gBox && !gBox.isEmpty()) {
    const gCenter = new THREE.Vector3();
    gBox.getCenter(gCenter);
    geo.translate(-gCenter.x, -gBox.min.y, -gCenter.z);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  }
  return geo;
}

function normalizeAndIndexBotanicalVariants(root, name, anisotropy = 8, isSoftwareGl = false) {
  root.updateMatrixWorld(true);
  const fullBox = new THREE.Box3().setFromObject(root);
  const fullCenter = new THREE.Vector3();
  if (!fullBox.isEmpty()) {
    fullBox.getCenter(fullCenter);
    for (const child of root.children) {
      child.position.x -= fullCenter.x;
      child.position.y -= fullBox.min.y;
      child.position.z -= fullCenter.z;
    }
  }
  root.updateMatrixWorld(true);

  const isBotanical = BOTANICAL_MODELS.has(name);
  const variants = [];

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = !isSoftwareGl;
    obj.receiveShadow = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.anisotropy = isSoftwareGl ? 1 : Math.max(1, Math.min(16, anisotropy));
        mat.map.needsUpdate = true;
      }
      if (isSoftwareGl) {
        mat.normalMap = null;
        mat.roughnessMap = null;
        mat.metalnessMap = null;
        mat.aoMap = null;
        mat.needsUpdate = true;
      } else {
        if (mat.normalMap) {
          mat.normalMap.colorSpace = THREE.NoColorSpace;
          mat.normalMap.anisotropy = Math.max(1, Math.min(16, anisotropy));
          mat.normalMap.needsUpdate = true;
        }
        if (mat.roughnessMap) {
          mat.roughnessMap.colorSpace = THREE.NoColorSpace;
          mat.roughnessMap.anisotropy = Math.max(1, Math.min(16, anisotropy));
          mat.roughnessMap.needsUpdate = true;
        }
        if (mat.metalnessMap) {
          mat.metalnessMap.colorSpace = THREE.NoColorSpace;
          mat.metalnessMap.needsUpdate = true;
        }
        if (mat.aoMap) {
          mat.aoMap.colorSpace = THREE.NoColorSpace;
          mat.aoMap.needsUpdate = true;
        }
      }

      if (isBotanical) {
        mat.alphaTest = 0.45;
        mat.side = THREE.DoubleSide;
        mat.transparent = false;
        mat.depthWrite = true;
        if (typeof mat.roughness === 'number') {
          mat.roughness = Math.max(0.72, mat.roughness);
        }
        mat.needsUpdate = true;
      }
    }

    const geo = dequantizeAndCenterMeshGeometry(obj);
    if (geo && geo.boundingBox && !geo.boundingBox.isEmpty()) {
      const size = new THREE.Vector3();
      geo.boundingBox.getSize(size);
      variants.push({
        name: obj.name || name,
        geometry: geo,
        material: mats[0] || null,
        size,
        box: geo.boundingBox.clone()
      });
    }
  });

  root.userData.normalizedBounds = new THREE.Box3().setFromObject(root);
  root.userData.variants = variants;
  return root;
}

/**
 * Load HDR sky probe (sky_valley_1k.hdr -> PMREM), 5 photogrammetry PBR texture sets,
 * and 6 meshopt-compressed photogrammetry GLB models cleanly and concurrently.
 */
export async function loadEnvironmentAssets({ renderer, scene, isSoftwareGl = false, onEnvReady } = {}) {
  const maxAniso = isSoftwareGl
    ? 1
    : (renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function'
        ? Math.max(1, Math.min(16, renderer.capabilities.getMaxAnisotropy()))
        : 8);

  let hdrTex = null;
  let envMap = null;
  const textures = {};
  const envModels = {};

  const hdrPromise = isSoftwareGl
    ? Promise.resolve()
    : (async () => {
        try {
          // HDRLoader replaces deprecated RGBELoader in Three.js r180 while parsing the same .hdr RGBE format.
          const hdrLoader = new HDRLoader();
          hdrTex = await hdrLoader.loadAsync('/assets/env/sky_valley_1k.hdr');
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
          hdrTex.needsUpdate = true;

          if (renderer) {
            const pmrem = new THREE.PMREMGenerator(renderer);
            pmrem.compileEquirectangularShader();
            const envRT = pmrem.fromEquirectangular(hdrTex);
            envMap = envRT.texture;
            pmrem.dispose();
          } else {
            envMap = hdrTex;
          }

          if (scene && envMap) {
            scene.environment = envMap;
            scene.environmentIntensity = 0.90;
          }
        } catch (err) {
          console.warn('[environmentPbr] Failed to load /assets/env/sky_valley_1k.hdr:', err?.message || err);
        }
      })();

  const texLoader = new THREE.TextureLoader();
  const texturePromises = [];
  for (const setName of TEXTURE_SETS) {
    textures[setName] = { diff: null, nor: null, rough: null };
    const slots = [
      { key: 'diff', file: `${setName}_diff.jpg`, isColor: true },
      { key: 'nor', file: `${setName}_nor.jpg`, isColor: false },
      { key: 'rough', file: `${setName}_rough.jpg`, isColor: false }
    ];
    for (const slot of slots) {
      texturePromises.push(
        texLoader
          .loadAsync(`/assets/textures/${slot.file}`)
          .then((tex) => {
            textures[setName][slot.key] = configureLoadedTexture(tex, {
              isColor: slot.isColor,
              anisotropy: maxAniso,
              repeat: true
            });
          })
          .catch((err) => {
            console.warn(`[environmentPbr] Missing texture /assets/textures/${slot.file}:`, err?.message || err);
          })
      );
    }
  }

  const gltfLoader = new GLTFLoader();
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  const modelPromises = MODEL_NAMES.map((name) =>
    gltfLoader
      .loadAsync(`/assets/env/${name}.glb`)
      .then((gltf) => {
        const root = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
        if (!root) return;
        envModels[name] = normalizeAndIndexBotanicalVariants(root, name, maxAniso, isSoftwareGl);
      })
      .catch((err) => {
        console.warn(`[environmentPbr] Missing model /assets/env/${name}.glb:`, err?.message || err);
      })
  );

  await Promise.allSettled([hdrPromise, ...texturePromises, ...modelPromises]);

  const result = { hdrTex, envMap, textures, envModels };
  if (typeof onEnvReady === 'function') {
    try {
      onEnvReady(result);
    } catch (err) {
      console.warn('[environmentPbr] onEnvReady callback error:', err?.message || err);
    }
  }
  return result;
}

/**
 * Smoothly modulate scene.environmentIntensity across day, dawn/dusk, weather,
 * and dino Night Sense states.
 */
export function updateEnvironmentLighting({
  dayRatio = 1,
  duskRatio = 0,
  weatherState = 'clear',
  nightSenseOn = false,
  scene
} = {}) {
  if (!scene) return 0;

  const dRatio = clamp01(dayRatio);
  const twiRatio = clamp01(duskRatio);
  const weather = typeof weatherState === 'string' ? weatherState.toLowerCase() : 'clear';

  // Clear-sky diurnal curve: night ~0.24 -> noon ~0.95
  let envInt = THREE.MathUtils.lerp(0.24, 0.95, dRatio);

  // Dawn / dusk golden-hour softening toward ~0.60
  if (twiRatio > 0.001) {
    envInt = THREE.MathUtils.lerp(envInt, 0.60, twiRatio * 0.85);
  }

  // Overcast mist / rain / storm attenuation: noon storm ~0.68, night storm ~0.22
  if (weather === 'rain' || weather === 'storm') {
    const stormTarget = THREE.MathUtils.lerp(0.22, 0.68, dRatio);
    const stormWeight = weather === 'storm' ? 1.0 : 0.96;
    envInt = THREE.MathUtils.lerp(envInt, Math.min(envInt, stormTarget), stormWeight);
  } else if (weather === 'mist') {
    envInt *= THREE.MathUtils.lerp(0.92, 0.86, dRatio);
  }

  // Night Sense elevates ambient IBL visibility (~0.52 at night)
  if (nightSenseOn) {
    const nightBoostFloor = THREE.MathUtils.lerp(0.52, 0.60, dRatio);
    envInt = Math.max(envInt, nightBoostFloor);
  }

  scene.environmentIntensity = Number(envInt.toFixed(4));
  return scene.environmentIntensity;
}

/**
 * Create a world-space 4-layer photogrammetry terrain MeshStandardMaterial
 * blending forest, mud, sand, and rock (albedo, normal, roughness) with slope
 * cliff strata, waterline mud/sand, compacted game trail, and rain uWetness.
 */
export function createPhotogrammetryTerrainMaterial({ envUniforms, textures } = {}) {
  const safeTex = textures && typeof textures === 'object' ? textures : {};
  const forest = safeTex.forest || {};
  const mud = safeTex.mud || {};
  const sand = safeTex.sand || {};
  const rock = safeTex.rock || {};

  const hasForestDiff = Boolean(forest.diff);
  const hasForestNor = Boolean(forest.nor);
  const hasForestRough = Boolean(forest.rough);
  const hasMudDiff = Boolean(mud.diff);
  const hasMudNor = Boolean(mud.nor);
  const hasMudRough = Boolean(mud.rough);
  const hasSandDiff = Boolean(sand.diff);
  const hasSandNor = Boolean(sand.nor);
  const hasSandRough = Boolean(sand.rough);
  const hasRockDiff = Boolean(rock.diff);
  const hasRockNor = Boolean(rock.nor);
  const hasRockRough = Boolean(rock.rough);

  const uWaterY = (envUniforms && envUniforms.uWaterY) ? envUniforms.uWaterY : { value: -1.2 };
  const uWetness = (envUniforms && envUniforms.uWetness) ? envUniforms.uWetness : { value: 0.0 };
  const uRainIntensity = (envUniforms && envUniforms.uRainIntensity) ? envUniforms.uRainIntensity : { value: 0.0 };
  const uNightSense = (envUniforms && envUniforms.uNightSense) ? envUniforms.uNightSense : null;
  const uNightRange = (envUniforms && envUniforms.uNightRange) ? envUniforms.uNightRange : { value: 36.0 };
  const uCamPos = (envUniforms && envUniforms.uCamPos) ? envUniforms.uCamPos : { value: new THREE.Vector3() };

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: forest.diff || null,
    normalMap: forest.nor || null,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: forest.rough || null,
    roughness: 0.90,
    metalness: 0.02
  });

  const maskKey = [
    hasForestDiff ? 1 : 0, hasForestNor ? 1 : 0, hasForestRough ? 1 : 0,
    hasMudDiff ? 1 : 0, hasMudNor ? 1 : 0, hasMudRough ? 1 : 0,
    hasSandDiff ? 1 : 0, hasSandNor ? 1 : 0, hasSandRough ? 1 : 0,
    hasRockDiff ? 1 : 0, hasRockNor ? 1 : 0, hasRockRough ? 1 : 0,
    uNightSense ? 1 : 0
  ].join('');
  mat.customProgramCacheKey = () => `tkc_pbr_terrain_v1_${maskKey}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterY = uWaterY;
    shader.uniforms.uWetness = uWetness;
    shader.uniforms.uRainIntensity = uRainIntensity;
    if (uNightSense) {
      shader.uniforms.uNightSense = uNightSense;
      shader.uniforms.uNightRange = uNightRange;
      shader.uniforms.uCamPos = uCamPos;
    }

    if (hasMudDiff) shader.uniforms.uMudDiff = { value: mud.diff };
    if (hasMudNor) shader.uniforms.uMudNor = { value: mud.nor };
    if (hasMudRough) shader.uniforms.uMudRough = { value: mud.rough };
    if (hasSandDiff) shader.uniforms.uSandDiff = { value: sand.diff };
    if (hasSandNor) shader.uniforms.uSandNor = { value: sand.nor };
    if (hasSandRough) shader.uniforms.uSandRough = { value: sand.rough };
    if (hasRockDiff) shader.uniforms.uRockDiff = { value: rock.diff };
    if (hasRockNor) shader.uniforms.uRockNor = { value: rock.nor };
    if (hasRockRough) shader.uniforms.uRockRough = { value: rock.rough };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNormal;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 tkcWPos = vec4(transformed, 1.0);
          vec3 tkcWNrm = objectNormal;
          #ifdef USE_INSTANCING
            tkcWPos = instanceMatrix * tkcWPos;
            tkcWNrm = mat3(instanceMatrix) * tkcWNrm;
          #endif
          tkcWPos = modelMatrix * tkcWPos;
          vTerrainWorldPos = tkcWPos.xyz;
          vTerrainWorldNormal = normalize(mat3(modelMatrix) * tkcWNrm);
        }`
      );

    const definesBlock = [
      hasForestDiff ? '#define TKC_HAS_FOREST_DIFF' : '',
      hasForestNor ? '#define TKC_HAS_FOREST_NOR' : '',
      hasForestRough ? '#define TKC_HAS_FOREST_ROUGH' : '',
      hasMudDiff ? '#define TKC_HAS_MUD_DIFF' : '',
      hasMudNor ? '#define TKC_HAS_MUD_NOR' : '',
      hasMudRough ? '#define TKC_HAS_MUD_ROUGH' : '',
      hasSandDiff ? '#define TKC_HAS_SAND_DIFF' : '',
      hasSandNor ? '#define TKC_HAS_SAND_NOR' : '',
      hasSandRough ? '#define TKC_HAS_SAND_ROUGH' : '',
      hasRockDiff ? '#define TKC_HAS_ROCK_DIFF' : '',
      hasRockNor ? '#define TKC_HAS_ROCK_NOR' : '',
      hasRockRough ? '#define TKC_HAS_ROCK_ROUGH' : '',
      uNightSense ? '#define TKC_HAS_NIGHT_SENSE' : ''
    ].filter(Boolean).join('\n');

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${definesBlock}
        uniform float uWaterY;
        uniform float uWetness;
        uniform float uRainIntensity;
        #ifdef TKC_HAS_NIGHT_SENSE
          uniform float uNightSense;
          uniform float uNightRange;
          uniform vec3 uCamPos;
        #endif
        #ifdef TKC_HAS_MUD_DIFF
          uniform sampler2D uMudDiff;
        #endif
        #ifdef TKC_HAS_MUD_NOR
          uniform sampler2D uMudNor;
        #endif
        #ifdef TKC_HAS_MUD_ROUGH
          uniform sampler2D uMudRough;
        #endif
        #ifdef TKC_HAS_SAND_DIFF
          uniform sampler2D uSandDiff;
        #endif
        #ifdef TKC_HAS_SAND_NOR
          uniform sampler2D uSandNor;
        #endif
        #ifdef TKC_HAS_SAND_ROUGH
          uniform sampler2D uSandRough;
        #endif
        #ifdef TKC_HAS_ROCK_DIFF
          uniform sampler2D uRockDiff;
        #endif
        #ifdef TKC_HAS_ROCK_NOR
          uniform sampler2D uRockNor;
        #endif
        #ifdef TKC_HAS_ROCK_ROUGH
          uniform sampler2D uRockRough;
        #endif
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNormal;

        float tkcHash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float tkcNoise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = tkcHash21(i);
          float b = tkcHash21(i + vec2(1.0, 0.0));
          float c = tkcHash21(i + vec2(0.0, 1.0));
          float d = tkcHash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        float tkcFbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 3; i++) {
            v += amp * tkcNoise2(p);
            p = rot * p * 2.04 + vec2(17.3, 9.7);
            amp *= 0.5;
          }
          return v;
        }

        vec4 tkcSampleStochastic(sampler2D tex, vec2 worldUv, float blendNoise) {
          vec2 uvA = worldUv;
          vec2 uvB = vec2(worldUv.x * 0.7986 - worldUv.y * 0.6018, worldUv.x * 0.6018 + worldUv.y * 0.7986) * 0.43 + vec2(0.37, 0.71);
          float w = smoothstep(0.28, 0.72, blendNoise);
          return mix(texture2D(tex, uvA), texture2D(tex, uvB), w);
        }

        vec3 tkcSampleStochasticNormal(sampler2D tex, vec2 worldUv, float blendNoise) {
          vec2 uvA = worldUv;
          vec2 uvB = vec2(worldUv.x * 0.7986 - worldUv.y * 0.6018, worldUv.x * 0.6018 + worldUv.y * 0.7986) * 0.43 + vec2(0.37, 0.71);
          vec3 nA = texture2D(tex, uvA).xyz * 2.0 - 1.0;
          vec3 nB = texture2D(tex, uvB).xyz * 2.0 - 1.0;
          // Rotate second octave tangent normal back into aligned XZ UV space
          vec2 nBRot = vec2(nB.x * 0.7986 + nB.y * 0.6018, -nB.x * 0.6018 + nB.y * 0.7986);
          nB.xy = nBRot;
          float w = smoothstep(0.28, 0.72, blendNoise);
          return normalize(mix(nA, nB, w));
        }

        mat3 tkcBuildTangentFrame(vec3 eyePos, vec3 surfNorm, vec2 uvCoord) {
          vec3 q0 = dFdx(eyePos);
          vec3 q1 = dFdy(eyePos);
          vec2 st0 = dFdx(uvCoord);
          vec2 st1 = dFdy(uvCoord);
          vec3 N = normalize(surfNorm);
          vec3 q1perp = cross(q1, N);
          vec3 q0perp = cross(N, q0);
          vec3 T = q1perp * st0.x + q0perp * st1.x;
          vec3 B = q1perp * st0.y + q0perp * st1.y;
          float det = max(dot(T, T), dot(B, B));
          float scale = (det <= 1e-8) ? 0.0 : inversesqrt(det);
          return mat3(T * scale, B * scale, N);
        }`
      )
      .replace(
        '#include <map_fragment>',
        `vec3 tkcWorldN = normalize(vTerrainWorldNormal);
        vec2 tkcWorldXZ = vTerrainWorldPos.xz;
        float tkcNoiseMacro = tkcFbm(tkcWorldXZ * 0.032);
        float tkcNoiseDetail = tkcFbm(tkcWorldXZ * 0.14 + vec2(31.4, -19.2));
        float tkcTileBlend = tkcFbm(tkcWorldXZ * 0.045 + vec2(-11.7, 23.1));

        // Hell Creek winding river & game trail geometry masks
        float tkcRc = sin(vTerrainWorldPos.z * 0.016) * 52.0 - 12.0;
        float tkcOxbow = exp(-pow((vTerrainWorldPos.z - 55.0) / 36.0, 2.0)) * 12.0;
        float tkcRw = 19.0 + sin(vTerrainWorldPos.z * 0.025) * 4.0 + tkcOxbow;
        float tkcDistRiver = abs(vTerrainWorldPos.x - tkcRc) - tkcRw;

        float tkcTrailX = tkcRc + max(tkcRw + 6.5, 30.0 + sin(vTerrainWorldPos.z * 0.031) * 14.0);
        float tkcTrailNorm = abs(vTerrainWorldPos.x - tkcTrailX) / 4.8;
        float tkcRadius = length(tkcWorldXZ);
        float tkcTrailFactor = (tkcRadius < 170.0 && tkcTrailNorm < 1.0) ? max(0.0, 1.0 - tkcTrailNorm * tkcTrailNorm) : 0.0;
        tkcTrailFactor *= smoothstep(0.0, 4.0, tkcDistRiver);

        float tkcShoreH = vTerrainWorldPos.y - uWaterY;
        float tkcSlope = 1.0 - clamp(tkcWorldN.y, 0.0, 1.0);

        // Layer weights: Rock (cliff slope + perimeter ridges), Mud (submerged + trail), Sand (shoreline + sandbars), Forest (default)
        float tkcRockSlope = smoothstep(0.15, 0.40, tkcSlope + (tkcNoiseDetail - 0.5) * 0.09);
        float tkcRockRim = smoothstep(166.0, 186.0, tkcRadius) * smoothstep(2.0, 7.5, vTerrainWorldPos.y);
        float tkcWRock = clamp(max(tkcRockSlope, tkcRockRim * 0.85), 0.0, 1.0);

        float tkcSubmergedMud = 1.0 - smoothstep(-0.35, 0.55 + (tkcNoiseDetail - 0.5) * 0.35, tkcShoreH);
        float tkcForestHollowMud = smoothstep(0.58, 0.84, tkcNoiseMacro) * smoothstep(2.2, 0.2, tkcShoreH) * 0.42;
        float tkcWMud = clamp(max(tkcSubmergedMud, max(tkcTrailFactor * 0.72, tkcForestHollowMud)), 0.0, 1.0);

        float tkcShoreSandBand = (1.0 - smoothstep(0.15, 1.65 + tkcNoiseMacro * 0.9, tkcShoreH)) * smoothstep(-0.28, 0.25, tkcShoreH);
        float tkcBankProx = 1.0 - smoothstep(1.5, 14.5 + tkcNoiseMacro * 6.0, tkcDistRiver);
        float tkcWSand = clamp(max(tkcShoreSandBand, tkcBankProx * 0.78) + tkcTrailFactor * 0.36, 0.0, 1.0);
        tkcWSand *= (1.0 - tkcSubmergedMud * 0.85);

        // Normalize priority so steep cliffs override soil/sand cleanly
        float tkcSoilBudget = max(0.0001, 1.0 - tkcWRock);
        tkcWMud *= tkcSoilBudget;
        tkcWSand *= tkcSoilBudget * (1.0 - tkcWMud * 0.65);
        float tkcWForest = max(0.0, 1.0 - tkcWRock - tkcWMud - tkcWSand);
        float tkcWSum = max(0.0001, tkcWForest + tkcWMud + tkcWSand + tkcWRock);
        tkcWForest /= tkcWSum;
        tkcWMud /= tkcWSum;
        tkcWSand /= tkcWSum;
        tkcWRock /= tkcWSum;

        vec2 tkcUvGround = vec2(vTerrainWorldPos.x, -vTerrainWorldPos.z) * 0.145;
        vec2 tkcUvMud = vec2(vTerrainWorldPos.x, -vTerrainWorldPos.z) * 0.18;
        vec2 tkcUvSand = vec2(vTerrainWorldPos.x, -vTerrainWorldPos.z) * 0.21;
        vec2 tkcUvRockXZ = vec2(vTerrainWorldPos.x, -vTerrainWorldPos.z) * 0.11;
        vec2 tkcUvRockXY = vTerrainWorldPos.xy * 0.125;
        vec2 tkcUvRockZY = vTerrainWorldPos.zy * 0.125;

        vec3 tkcTriW = pow(abs(tkcWorldN), vec3(4.0));
        tkcTriW /= max(0.0001, tkcTriW.x + tkcTriW.y + tkcTriW.z);

        // Linear-space albedos (WebGL2 decodes SRGBColorSpace sampler2D automatically)
        #ifdef TKC_HAS_FOREST_DIFF
          vec3 tkcAlbForest = tkcSampleStochastic(map, tkcUvGround, tkcTileBlend).rgb;
        #else
          vec3 tkcAlbForest = mix(vec3(0.075, 0.105, 0.042), vec3(0.115, 0.145, 0.055), tkcNoiseDetail);
        #endif
        // Subtle floodplain prairie olive lift vs deep redwood leaf litter
        float tkcPrairieLift = smoothstep(-28.0, 35.0, vTerrainWorldPos.x) * smoothstep(-45.0, 20.0, vTerrainWorldPos.z);
        tkcAlbForest *= mix(vec3(0.88, 0.86, 0.80), vec3(1.04, 1.12, 0.90), tkcPrairieLift * 0.65);

        #ifdef TKC_HAS_MUD_DIFF
          vec3 tkcAlbMud = tkcSampleStochastic(uMudDiff, tkcUvMud, tkcTileBlend).rgb;
        #else
          vec3 tkcAlbMud = mix(vec3(0.055, 0.042, 0.030), vec3(0.085, 0.066, 0.048), tkcNoiseDetail);
        #endif

        #ifdef TKC_HAS_SAND_DIFF
          vec3 tkcAlbSand = tkcSampleStochastic(uSandDiff, tkcUvSand, tkcTileBlend).rgb;
        #else
          vec3 tkcAlbSand = mix(vec3(0.24, 0.20, 0.13), vec3(0.32, 0.27, 0.18), tkcNoiseDetail);
        #endif

        #ifdef TKC_HAS_ROCK_DIFF
          vec3 tkcAlbRock = texture2D(uRockDiff, tkcUvRockZY).rgb * tkcTriW.x
                          + tkcSampleStochastic(uRockDiff, tkcUvRockXZ, tkcTileBlend).rgb * tkcTriW.y
                          + texture2D(uRockDiff, tkcUvRockXY).rgb * tkcTriW.z;
        #else
          float tkcStrata = 0.5 + 0.35 * sin(vTerrainWorldPos.y * 4.5 + tkcNoiseMacro * 3.0);
          vec3 tkcAlbRock = mix(vec3(0.14, 0.12, 0.10), vec3(0.26, 0.22, 0.18), tkcStrata);
        #endif

        vec3 tkcBlendedAlb = tkcAlbForest * tkcWForest
                           + tkcAlbMud * tkcWMud
                           + tkcAlbSand * tkcWSand
                           + tkcAlbRock * tkcWRock;

        // Waterline capillary dampness & rain uWetness
        float tkcShoreWet = 1.0 - smoothstep(-0.15, 0.82, tkcShoreH);
        float tkcRainWet = clamp(max(uWetness, uRainIntensity * 0.92), 0.0, 1.0);
        float tkcTotalWet = clamp(max(tkcShoreWet * 0.96, tkcRainWet * 0.74), 0.0, 1.0);
        tkcBlendedAlb *= mix(1.0, 0.50, tkcTotalWet * (1.0 - tkcWRock * 0.35));

        diffuseColor.rgb *= tkcBlendedAlb;`
      )
      .replace(
        '#include <color_fragment>',
        `#if defined( USE_COLOR_ALPHA )
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.76), vec3(1.12), smoothstep(0.02, 0.45, vColor.rgb)), 0.32);
          diffuseColor.a *= vColor.a;
        #elif defined( USE_COLOR )
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.76), vec3(1.12), smoothstep(0.02, 0.45, vColor.rgb)), 0.32);
        #endif`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = roughness;
        float tkcRoughForest = 0.92;
        #ifdef TKC_HAS_FOREST_ROUGH
          tkcRoughForest = tkcSampleStochastic(roughnessMap, tkcUvGround, tkcTileBlend).g;
        #endif
        float tkcRoughMud = 0.84;
        #ifdef TKC_HAS_MUD_ROUGH
          tkcRoughMud = tkcSampleStochastic(uMudRough, tkcUvMud, tkcTileBlend).g;
        #endif
        float tkcRoughSand = 0.88;
        #ifdef TKC_HAS_SAND_ROUGH
          tkcRoughSand = tkcSampleStochastic(uSandRough, tkcUvSand, tkcTileBlend).g;
        #endif
        float tkcRoughRock = 0.86;
        #ifdef TKC_HAS_ROCK_ROUGH
          tkcRoughRock = texture2D(uRockRough, tkcUvRockZY).g * tkcTriW.x
                       + tkcSampleStochastic(uRockRough, tkcUvRockXZ, tkcTileBlend).g * tkcTriW.y
                       + texture2D(uRockRough, tkcUvRockXY).g * tkcTriW.z;
        #endif
        float tkcLayerRough = tkcRoughForest * tkcWForest
                            + tkcRoughMud * tkcWMud
                            + tkcRoughSand * tkcWSand
                            + tkcRoughRock * tkcWRock;
        roughnessFactor = clamp(roughness * mix(0.65, 1.10, tkcLayerRough), 0.08, 0.99);
        roughnessFactor = mix(roughnessFactor, 0.14, tkcTotalWet * 0.88);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{
          mat3 tkcTerrainTbn = tkcBuildTangentFrame(-vViewPosition, nonPerturbedNormal, tkcUvGround);
          vec3 tkcNorForest = vec3(0.0, 0.0, 1.0);
          #ifdef TKC_HAS_FOREST_NOR
            tkcNorForest = tkcSampleStochasticNormal(normalMap, tkcUvGround, tkcTileBlend);
          #endif
          vec3 tkcNorMud = vec3(0.0, 0.0, 1.0);
          #ifdef TKC_HAS_MUD_NOR
            tkcNorMud = tkcSampleStochasticNormal(uMudNor, tkcUvMud, tkcTileBlend);
          #endif
          vec3 tkcNorSand = vec3(0.0, 0.0, 1.0);
          #ifdef TKC_HAS_SAND_NOR
            tkcNorSand = tkcSampleStochasticNormal(uSandNor, tkcUvSand, tkcTileBlend);
          #endif
          vec3 tkcGroundMapN = tkcNorForest * tkcWForest + tkcNorMud * tkcWMud + tkcNorSand * tkcWSand;
          vec3 tkcRockWorldPerturb = vec3(0.0);
          #ifdef TKC_HAS_ROCK_NOR
            vec3 tkcRZY = texture2D(uRockNor, tkcUvRockZY).xyz * 2.0 - 1.0;
            vec3 tkcRXZ = tkcSampleStochasticNormal(uRockNor, tkcUvRockXZ, tkcTileBlend);
            vec3 tkcRXY = texture2D(uRockNor, tkcUvRockXY).xyz * 2.0 - 1.0;
            tkcRockWorldPerturb = vec3(0.0, tkcRZY.y, tkcRZY.x * sign(tkcWorldN.x + 0.0001)) * tkcTriW.x
                                + vec3(tkcRXZ.x, 0.0, -tkcRXZ.y) * tkcTriW.y
                                + vec3(tkcRXY.x, tkcRXY.y, 0.0) * tkcTriW.z;
          #endif
          float tkcNorScale = mix(1.28, 0.35, tkcTotalWet * 0.78);
          tkcGroundMapN.xy *= tkcNorScale * (1.0 - tkcWRock * 0.7);
          vec3 tkcViewPerturb = tkcTerrainTbn * normalize(vec3(tkcGroundMapN.xy, 1.0));
          vec3 tkcRockView = (viewMatrix * vec4(tkcRockWorldPerturb * (tkcWRock * 1.15), 0.0)).xyz;
          normal = normalize(tkcViewPerturb + tkcRockView);
        }`
      );

    if (uNightSense) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `if (uNightSense > 0.01) {
          float tkcCamDist = distance(vTerrainWorldPos, uCamPos);
          float tkcNightMask = 1.0 - smoothstep(uNightRange * 0.28, uNightRange, tkcCamDist);
          vec3 tkcLitNoEmissive = max(vec3(0.0), gl_FragColor.rgb - totalEmissiveRadiance);
          float tkcLum = dot(tkcLitNoEmissive, vec3(0.299, 0.587, 0.114));
          vec3 tkcViewDir = normalize(vViewPosition);
          float tkcFresnel = pow(1.0 - clamp(abs(dot(normalize(normal), tkcViewDir)), 0.0, 1.0), 2.35);
          vec3 tkcSilverAsh = vec3(tkcLum) * vec3(0.84, 0.90, 0.87) * (0.28 + 1.15 * tkcNightMask);
          tkcSilverAsh += vec3(0.24, 0.29, 0.27) * tkcFresnel * tkcNightMask * 0.45;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, tkcSilverAsh + totalEmissiveRadiance, uNightSense);
        }
        #include <tonemapping_fragment>`
      );
    }
  };

  mat.needsUpdate = true;
  return mat;
}

function buildOrganicTubeGeometry({
  points,
  radiusFn,
  radialSegments = 10,
  tubularSegments = 16,
  uRepeats = 2,
  vScale = 0.36,
  fluteStrength = 0,
  fluteCount = 6,
  fluteTwist = 0.45,
  aoBase = 0.95,
  aoCrevice = 0.55,
  capTip = false
}) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.45);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const ringStride = radialSegments + 1;
  const vertCount = (tubularSegments + 1) * ringStride + (capTip ? 1 : 0);

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);

  const arcLen = curve.getLength();
  const p = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const prevP = new THREE.Vector3();
  let cumDist = 0;

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, p);
    if (i > 0) {
      cumDist += p.distanceTo(prevP);
    }
    prevP.copy(p);

    const N = frames.normals[i];
    const B = frames.binormals[i];
    const baseR = Math.max(0.012, radiusFn(t));

    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * ringStride + j;
      const uFrac = j / radialSegments;
      const theta = uFrac * Math.PI * 2;

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let rMod = 1.0;
      let ao = aoBase;
      if (fluteStrength > 0.001) {
        const fluteTaper = Math.exp(-t * 5.2);
        const lobeWave = Math.cos(theta * fluteCount + t * fluteTwist * Math.PI * 2);
        const ridge = Math.pow(Math.max(0, 0.5 + 0.5 * lobeWave), 1.75);
        rMod += (ridge - 0.36) * fluteStrength * fluteTaper;
        ao = THREE.MathUtils.lerp(aoCrevice, aoBase, 0.25 + 0.75 * ridge);
        ao = THREE.MathUtils.lerp(ao, aoBase, 1.0 - fluteTaper * 0.85);
      }

      const r = baseR * rMod;
      dir.set(0, 0, 0).addScaledVector(N, cosT).addScaledVector(B, sinT).normalize();
      const vx = p.x + dir.x * r;
      const vy = p.y + dir.y * r;
      const vz = p.z + dir.z * r;

      positions[idx * 3] = vx;
      positions[idx * 3 + 1] = vy;
      positions[idx * 3 + 2] = vz;

      norm.copy(dir);
      normals[idx * 3] = norm.x;
      normals[idx * 3 + 1] = norm.y;
      normals[idx * 3 + 2] = norm.z;

      uvs[idx * 2] = uFrac * uRepeats;
      uvs[idx * 2 + 1] = (cumDist + t * arcLen * 0.0) * vScale;

      colors[idx * 3] = ao;
      colors[idx * 3 + 1] = ao * 0.98;
      colors[idx * 3 + 2] = ao * 0.94;
    }
  }

  const indices = [];
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (capTip) {
    const tipIdx = (tubularSegments + 1) * ringStride;
    const tipPt = curve.getPointAt(1.0);
    const tipTan = frames.tangents[tubularSegments];
    positions[tipIdx * 3] = tipPt.x + tipTan.x * 0.04;
    positions[tipIdx * 3 + 1] = tipPt.y + tipTan.y * 0.04;
    positions[tipIdx * 3 + 2] = tipPt.z + tipTan.z * 0.04;
    normals[tipIdx * 3] = tipTan.x;
    normals[tipIdx * 3 + 1] = tipTan.y;
    normals[tipIdx * 3 + 2] = tipTan.z;
    uvs[tipIdx * 2] = 0.5 * uRepeats;
    uvs[tipIdx * 2 + 1] = cumDist * vScale + 0.05;
    colors[tipIdx * 3] = aoBase;
    colors[tipIdx * 3 + 1] = aoBase;
    colors[tipIdx * 3 + 2] = aoBase;

    const lastRingStart = tubularSegments * ringStride;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(lastRingStart + j, tipIdx, lastRingStart + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildNeedleBoughCard({
  origin,
  dir,
  width,
  length,
  roll,
  droop = 0.45,
  cup = 0.24,
  crownCenterY = 12.0,
  aoFloor = 0.34,
  aoTop = 0.96
}) {
  const segX = 2;
  const segZ = 2;
  const cols = segX + 1;
  const rows = segZ + 1;
  const vertCount = cols * rows;

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);

  const forward = dir.clone().normalize();
  const upRef = Math.abs(forward.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(forward, upRef).normalize();
  const localUp = new THREE.Vector3().crossVectors(right, forward).normalize();

  const quatRoll = new THREE.Quaternion().setFromAxisAngle(forward, roll);
  right.applyQuaternion(quatRoll);
  localUp.applyQuaternion(quatRoll);

  const pos = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  for (let rz = 0; rz <= segZ; rz++) {
    const v = rz / segZ; // 0 = inner attachment, 1 = outer tip
    for (let cx = 0; cx <= segX; cx++) {
      const u = cx / segX;
      const sx = (u - 0.5) * 2.0; // -1..1
      // Taper slightly at base and tip for natural frond pad silhouette
      const lateralW = width * 0.5 * sx * (0.65 + 0.52 * Math.sin(v * Math.PI * 0.85));
      const archY = Math.sin(v * Math.PI * 0.72) * (cup * 0.55) - (v * v * droop) - Math.abs(sx) * cup * 0.38;

      pos.copy(origin)
        .addScaledVector(forward, v * length)
        .addScaledVector(right, lateralW)
        .addScaledVector(localUp, archY);

      const idx = rz * cols + cx;
      positions[idx * 3] = pos.x;
      positions[idx * 3 + 1] = pos.y;
      positions[idx * 3 + 2] = pos.z;

      // Soft crown-outward + upward-biased normal avoids flat card edges
      nrm.set(pos.x * 0.55, Math.max(0.55, (pos.y - crownCenterY) * 0.45 + 0.85), pos.z * 0.55).normalize();
      normals[idx * 3] = nrm.x;
      normals[idx * 3 + 1] = nrm.y;
      normals[idx * 3 + 2] = nrm.z;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      // Interior AO shading: dark near trunk/core, sunlit olive needles at outer upper tips
      const outerFactor = clamp01(0.30 + v * 0.55 + Math.abs(sx) * 0.18);
      const heightBoost = clamp01((pos.y - 7.0) / 12.0) * 0.24;
      const shade = THREE.MathUtils.lerp(aoFloor, aoTop, clamp01(outerFactor + heightBoost));
      colors[idx * 3] = shade * 0.88;
      colors[idx * 3 + 1] = shade;
      colors[idx * 3 + 2] = shade * 0.76;
    }
  }

  const indices = [];
  for (let rz = 0; rz < segZ; rz++) {
    for (let cx = 0; cx < segX; cx++) {
      const a = rz * cols + cx;
      const b = (rz + 1) * cols + cx;
      const c = (rz + 1) * cols + (cx + 1);
      const d = rz * cols + (cx + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Build detailed, organic Cretaceous Hell Creek Dawn Redwood geometry
 * with fluted buttress roots, crooked tapered trunk, 5+ primary/secondary limbs,
 * continuous bark UVs, and multi-layered needle bough clusters with interior AO.
 */
export function buildDetailedRedwoodTreeGeometry(seed = 0x72656477) {
  const rand = mulberry32(seed);
  const trunkParts = [];
  const canopyParts = [];

  // 1. Crooked tapered main trunk with deep fluted buttress base
  const trunkSpine = [
    new THREE.Vector3(0.0, -0.35, 0.0),
    new THREE.Vector3((rand() - 0.5) * 0.14, 1.8, (rand() - 0.5) * 0.14),
    new THREE.Vector3(-0.22 + (rand() - 0.5) * 0.18, 4.9, 0.16 + (rand() - 0.5) * 0.16),
    new THREE.Vector3(0.18 + (rand() - 0.5) * 0.18, 8.6, -0.14 + (rand() - 0.5) * 0.18),
    new THREE.Vector3(-0.12 + (rand() - 0.5) * 0.22, 12.6, 0.18 + (rand() - 0.5) * 0.20),
    new THREE.Vector3(0.14 + (rand() - 0.5) * 0.20, 16.0, -0.06 + (rand() - 0.5) * 0.18),
    new THREE.Vector3((rand() - 0.5) * 0.24, 18.2, (rand() - 0.5) * 0.24)
  ];
  const trunkCurve = new THREE.CatmullRomCurve3(trunkSpine, false, 'catmullrom', 0.45);
  trunkParts.push(
    buildOrganicTubeGeometry({
      points: trunkSpine,
      radiusFn: (t) => {
        const buttressFlare = Math.exp(-t * 7.2) * 0.68;
        const burl = Math.sin(t * 21.0) * 0.045 * (1.0 - t);
        return Math.max(0.12, 0.88 * Math.pow(1.0 - t * 0.84, 1.12) + buttressFlare + burl);
      },
      radialSegments: 8,
      tubularSegments: 11,
      uRepeats: 3,
      vScale: 0.34,
      fluteStrength: 0.46,
      fluteCount: 5,
      fluteTwist: 0.35,
      aoBase: 0.96,
      aoCrevice: 0.46,
      capTip: true
    })
  );

  // 2. 5 gnarled surface buttress roots anchoring into the forest floor
  const rootCount = 5;
  for (let r = 0; r < rootCount; r++) {
    const ang = (r / rootCount) * Math.PI * 2 + (rand() - 0.5) * 0.38;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const reach = 1.9 + rand() * 0.95;
    const startY = 1.7 + rand() * 0.75;
    const rootPts = [
      new THREE.Vector3(ca * 0.38, startY, sa * 0.38),
      new THREE.Vector3(ca * (reach * 0.44), startY * 0.42 + 0.18, sa * (reach * 0.44)),
      new THREE.Vector3(ca * (reach * 0.82) - sa * 0.18, 0.08, sa * (reach * 0.82) + ca * 0.18),
      new THREE.Vector3(ca * reach, -0.45, sa * reach)
    ];
    trunkParts.push(
      buildOrganicTubeGeometry({
        points: rootPts,
        radiusFn: (t) => 0.38 * (1.0 - t * 0.68),
        radialSegments: 5,
        tubularSegments: 5,
        uRepeats: 1,
        vScale: 0.45,
        fluteStrength: 0.18,
        fluteCount: 4,
        aoBase: 0.88,
        aoCrevice: 0.42,
        capTip: true
      })
    );
  }

  // 3. 5 asymmetric primary 3D limbs + forked secondary limbs + needle bough clusters
  const boughAnchors = [];
  const primaryCount = 5;
  const goldenAngle = 2.39996323;

  for (let l = 0; l < primaryCount; l++) {
    const tHeight = 0.36 + (l / (primaryCount - 1)) * 0.48; // ~6.2m to 15.2m
    const basePos = trunkCurve.getPointAt(tHeight);
    const az = l * goldenAngle + (rand() - 0.5) * 0.42;
    const ca = Math.cos(az);
    const sa = Math.sin(az);
    const reach = (4.9 - tHeight * 2.2) * (0.85 + rand() * 0.32);
    const rise = (0.45 + rand() * 0.85) + tHeight * 0.75;

    const p0 = basePos.clone().add(new THREE.Vector3(ca * 0.15, 0, sa * 0.15));
    const p1 = basePos.clone().add(new THREE.Vector3(ca * (reach * 0.38), rise * 0.18 - 0.25, sa * (reach * 0.38)));
    const p2 = basePos.clone().add(new THREE.Vector3(ca * (reach * 0.72) - sa * 0.35, rise * 0.48 - 0.18, sa * (reach * 0.72) + ca * 0.35));
    const p3 = basePos.clone().add(new THREE.Vector3(ca * reach, rise, sa * reach));

    const limbPts = [p0, p1, p2, p3];
    const limbCurve = new THREE.CatmullRomCurve3(limbPts, false, 'catmullrom', 0.45);
    const baseLimbR = 0.23 * (1.0 - tHeight * 0.38);

    trunkParts.push(
      buildOrganicTubeGeometry({
        points: limbPts,
        radiusFn: (t) => baseLimbR * (1.0 - t * 0.72),
        radialSegments: 5,
        tubularSegments: 6,
        uRepeats: 1,
        vScale: 0.46,
        aoBase: 0.90,
        aoCrevice: 0.56,
        capTip: true
      })
    );

    boughAnchors.push({
      pos: p3.clone(),
      dir: new THREE.Vector3().subVectors(p3, p2).normalize(),
      scale: 1.10 - tHeight * 0.24
    });
    boughAnchors.push({
      pos: limbCurve.getPointAt(0.62),
      dir: new THREE.Vector3(ca, 0.28, sa).normalize(),
      scale: 0.96 - tHeight * 0.20
    });

    // Fork 1-2 secondary branches off each primary limb
    const secCount = l < 3 ? 2 : 1;
    for (let s = 0; s < secCount; s++) {
      const st = s === 0 ? 0.42 + rand() * 0.14 : 0.68 + rand() * 0.12;
      const sOrigin = limbCurve.getPointAt(st);
      const sideSign = ((l + s) % 2 === 0) ? 1 : -1;
      const sAz = az + sideSign * (0.58 + rand() * 0.42);
      const sca = Math.cos(sAz);
      const ssa = Math.sin(sAz);
      const sReach = reach * (0.42 + rand() * 0.18);
      const sRise = 0.35 + rand() * 0.55;

      const sp1 = sOrigin.clone().add(new THREE.Vector3(sca * sReach * 0.52, sRise * 0.25, ssa * sReach * 0.52));
      const sp2 = sOrigin.clone().add(new THREE.Vector3(sca * sReach, sRise, ssa * sReach));

      trunkParts.push(
        buildOrganicTubeGeometry({
          points: [sOrigin, sp1, sp2],
          radiusFn: (t) => Math.max(0.032, baseLimbR * 0.48 * (1.0 - t * 0.72)),
          radialSegments: 4,
          tubularSegments: 4,
          uRepeats: 1,
          vScale: 0.52,
          aoBase: 0.88,
          aoCrevice: 0.54,
          capTip: true
        })
      );

      boughAnchors.push({
        pos: sp2.clone(),
        dir: new THREE.Vector3().subVectors(sp2, sp1).normalize(),
        scale: 0.90 - tHeight * 0.16
      });
    }
  }

  // Upper crown apex bough clusters
  const apexPt = trunkCurve.getPointAt(0.96);
  for (let c = 0; c < 5; c++) {
    const caAz = (c / 5) * Math.PI * 2 + rand() * 0.4;
    const hOff = -1.8 + (c / 4) * 2.2;
    const dir = new THREE.Vector3(Math.cos(caAz) * 0.78, 0.58 + (c % 2) * 0.22, Math.sin(caAz) * 0.78).normalize();
    boughAnchors.push({
      pos: apexPt.clone().add(new THREE.Vector3(Math.cos(caAz) * 0.35, hOff, Math.sin(caAz) * 0.35)),
      dir,
      scale: 0.88 + rand() * 0.24
    });
  }

  // 4. Build multi-layered asymmetric needle bough clusters at every limb/crown anchor
  for (let i = 0; i < boughAnchors.length; i++) {
    const anchor = boughAnchors[i];
    const padCount = 2;
    for (let k = 0; k < padCount; k++) {
      const yawJitter = (k === 0 ? -0.45 : 0.45) + (rand() - 0.5) * 0.35;
      const pitchLift = (k === 1 ? 0.20 : -0.06) + (rand() - 0.5) * 0.14;
      const frondDir = anchor.dir
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), yawJitter);
      frondDir.y += pitchLift;
      frondDir.normalize();

      const originOffset = anchor.pos.clone().add(
        new THREE.Vector3((rand() - 0.5) * 0.55, (k - 0.5) * 0.42, (rand() - 0.5) * 0.55)
      );

      canopyParts.push(
        buildNeedleBoughCard({
          origin: originOffset,
          dir: frondDir,
          width: (3.6 + rand() * 1.1) * anchor.scale,
          length: (3.2 + rand() * 1.1) * anchor.scale,
          roll: (k - 0.5) * 0.42 + (rand() - 0.5) * 0.28,
          droop: 0.42 + rand() * 0.28,
          cup: 0.26 + rand() * 0.14,
          crownCenterY: 11.8,
          aoFloor: 0.30,
          aoTop: 0.98
        })
      );
    }
  }

  const trunkGeo = mergeGeometries(trunkParts, false);
  const canopyGeo = mergeGeometries(canopyParts, false);
  if (trunkGeo) {
    trunkGeo.computeBoundingBox();
    trunkGeo.computeBoundingSphere();
  }
  if (canopyGeo) {
    canopyGeo.computeBoundingBox();
    canopyGeo.computeBoundingSphere();
  }

  return { trunkGeo, canopyGeo };
}

function getModelVariants(model, name) {
  if (!model) return [];
  if (Array.isArray(model.userData?.variants) && model.userData.variants.length > 0) {
    return model.userData.variants;
  }
  const variants = [];
  model.updateMatrixWorld(true);
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    const geo = dequantizeAndCenterMeshGeometry(obj);
    if (geo && geo.boundingBox && !geo.boundingBox.isEmpty()) {
      const size = new THREE.Vector3();
      geo.boundingBox.getSize(size);
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      variants.push({
        name: obj.name || name,
        geometry: geo,
        material: mat || null,
        size,
        box: geo.boundingBox.clone()
      });
    }
  });
  return variants;
}

function buildCompositeShrubVariants(shrubModel, isSoftwareGl = false) {
  const variants = getModelVariants(shrubModel, 'shrub_03');
  if (isSoftwareGl || variants.length <= 1) {
    return variants.map((v) => ({ geometry: v.geometry, material: v.material }));
  }

  const clumps = [];
  const clumpConfigs = [
    [
      { idx: 0, rotY: 0.0, ox: 0.0, oz: 0.0, s: 1.08 },
      { idx: 1, rotY: 1.45, ox: 0.11, oz: 0.06, s: 0.96 },
      { idx: 2, rotY: 2.9, ox: -0.09, oz: 0.08, s: 0.92 },
      { idx: 3, rotY: 4.5, ox: 0.04, oz: -0.10, s: 0.98 }
    ],
    [
      { idx: 1, rotY: 0.4, ox: -0.08, oz: -0.06, s: 1.04 },
      { idx: 2, rotY: 2.0, ox: 0.09, oz: 0.02, s: 1.00 },
      { idx: 3, rotY: 3.7, ox: -0.02, oz: 0.11, s: 0.96 },
      { idx: 0, rotY: 5.2, ox: 0.05, oz: -0.09, s: 0.90 }
    ]
  ];

  const baseMaterial = variants[0]?.material || null;
  for (const cfg of clumpConfigs) {
    const parts = [];
    for (const item of cfg) {
      const src = variants[item.idx % variants.length];
      if (!src || !src.geometry) continue;
      const g = src.geometry.clone();
      g.scale(item.s, item.s, item.s);
      g.rotateY(item.rotY);
      g.translate(item.ox, 0, item.oz);
      parts.push(g);
    }
    if (parts.length > 0) {
      const merged = mergeGeometries(parts, false);
      if (merged) {
        merged.computeBoundingBox();
        const box = merged.boundingBox;
        const c = new THREE.Vector3();
        box.getCenter(c);
        merged.translate(-c.x, -box.min.y, -c.z);
        merged.computeBoundingBox();
        merged.computeBoundingSphere();
        clumps.push({ geometry: merged, material: baseMaterial });
      }
    }
  }
  return clumps.length > 0 ? clumps : variants.map((v) => ({ geometry: v.geometry, material: v.material }));
}

function getGameTrailFactorLocal(x, z, rc, rw) {
  if (Math.hypot(x, z) >= 170) return 0;
  const trailX = rc + Math.max(rw + 6.5, 30 + Math.sin(z * 0.031) * 14);
  const normDist = Math.abs(x - trailX) / 4.8;
  if (normDist >= 1) return 0;
  return Math.max(0, 1 - normDist * normDist);
}

/**
 * Scatter instanced photogrammetry rocks, river rapids, nurse logs, stumps,
 * and dense fern/shrub ambush clusters across Hell Creek.
 */
export function populatePhotogrammetryProps({
  worldGroup,
  envAssets,
  terrainSize = 440,
  waterY = -1.2,
  getTerrainHeight = () => 0,
  riverCenterX = () => 0,
  riverHalfWidth = () => 19,
  worldRockObstacles = null,
  rand = Math.random,
  isSoftwareGl = false
} = {}) {
  const swScale = isSoftwareGl ? 0.22 : 1.0;
  const group = new THREE.Group();
  group.name = 'photogrammetry_props';
  if (worldGroup) worldGroup.add(group);

  const envModels = (envAssets && envAssets.envModels) ? envAssets.envModels : (envAssets || {});
  const instancedMeshes = [];
  let totalInstances = 0;

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  const halfExtent = terrainSize * 0.5;
  const maxPlayRadius = halfExtent - 24; // ~196m for 440m map

  const addInstancedBatch = (geometry, material, matrices, colors, { castShadow = true, receiveShadow = true } = {}) => {
    if (!geometry || !material || matrices.length === 0) return null;
    const inst = new THREE.InstancedMesh(geometry, material, matrices.length);
    inst.castShadow = isSoftwareGl ? false : castShadow;
    inst.receiveShadow = receiveShadow;
    for (let i = 0; i < matrices.length; i++) {
      inst.setMatrixAt(i, matrices[i]);
      if (colors && colors[i]) inst.setColorAt(i, colors[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
    instancedMeshes.push(inst);
    totalInstances += matrices.length;
    return inst;
  };

  // 1. rock_face_01 — Canyon rim ridges & western cut-bank river bluffs
  const rockFaceModel = envModels.rock_face_01;
  const rockFaceVar = getModelVariants(rockFaceModel, 'rock_face_01')[0];
  if (rockFaceVar) {
    const mats = [];
    const cols = [];
    const rfTintPalette = [0xF6EFE4, 0xEAE4D7, 0xDFD9CB, 0xEFE2CE];
    const rfBounds = rockFaceVar.size || new THREE.Vector3(5, 3.5, 3.8);
    const baseHoriz = Math.max(1.0, Math.hypot(rfBounds.x, rfBounds.z) * 0.5);

    const totalBluffs = Math.max(8, Math.round(48 * swScale));
    const bluffRiverLimit = Math.max(3, Math.round(14 * swScale));
    for (let i = 0; i < totalBluffs; i++) {
      let ox = 0;
      let oz = 0;
      let rotY = rand() * Math.PI * 2;
      if (i < bluffRiverLimit) {
        // Western river bluffs
        const bz = -152 + (i / Math.max(1, bluffRiverLimit - 1)) * 304 + (rand() - 0.5) * 14;
        const rc = riverCenterX(bz);
        const rw = riverHalfWidth(bz);
        ox = Math.max(-maxPlayRadius, Math.min(maxPlayRadius, rc - (rw + 24 + rand() * 26)));
        oz = Math.max(-maxPlayRadius, Math.min(maxPlayRadius, bz));
        const oy = getTerrainHeight(ox, oz);
        const tf = getGameTrailFactorLocal(ox, oz, rc, rw);
        if (oy < 2.2 || Math.hypot(ox, oz) < 62 || tf > 0.30) {
          const ang = i * 0.45 + rand() * 0.3;
          const rad = Math.min(maxPlayRadius - 4, 166 + rand() * 24);
          ox = Math.cos(ang) * rad;
          oz = Math.sin(ang) * rad;
        }
        rotY = -0.35 + (rand() - 0.5) * 0.85;
      } else {
        // Canyon perimeter rim ridges
        const ang = ((i - bluffRiverLimit) / Math.max(1, totalBluffs - bluffRiverLimit)) * Math.PI * 2 + (rand() - 0.5) * 0.14;
        const rad = Math.min(maxPlayRadius - 4, 166 + rand() * 24);
        ox = Math.cos(ang) * rad;
        oz = Math.sin(ang) * rad;
        if (Math.abs(ox - riverCenterX(oz)) < riverHalfWidth(oz) + 10) continue;
        rotY = ang + Math.PI * 0.5 + (rand() - 0.5) * 0.55;
      }

      const oy = getTerrainHeight(ox, oz);
      const sx = 1.25 + rand() * 1.15;
      const sy = 1.10 + rand() * 1.10;
      const sz = 1.25 + rand() * 1.15;
      const posY = oy - 0.28 * sy;
      dummy.position.set(ox, posY, oz);
      dummy.scale.set(sx, sy, sz);
      dummy.rotation.set((rand() - 0.5) * 0.14, rotY, (rand() - 0.5) * 0.14);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());

      colorTmp.setHex(rfTintPalette[i % rfTintPalette.length]);
      cols.push(colorTmp.clone());

      if (Array.isArray(worldRockObstacles)) {
        worldRockObstacles.push({
          x: ox,
          z: oz,
          r: baseHoriz * Math.max(sx, sz) * 0.72,
          topY: posY + rfBounds.y * sy
        });
      }
    }
    addInstancedBatch(rockFaceVar.geometry, rockFaceVar.material, mats, cols, { castShadow: true, receiveShadow: true });
  }

  // 2. rock_07 — Floodplain boulders & Hell Creek river rapids (with collision bounds)
  const rock07Model = envModels.rock_07;
  const rock07Var = getModelVariants(rock07Model, 'rock_07')[0];
  if (rock07Var) {
    const mats = [];
    const cols = [];
    const rTintPalette = [0xFAF6EE, 0xEAE4D8, 0xDCE2D8, 0xF0E6D4];
    const rBounds = rock07Var.size || new THREE.Vector3(0.2, 0.15, 0.3);
    const maxRawDim = Math.max(0.05, Math.max(rBounds.x, rBounds.z));

    const boulderCount = Math.max(10, Math.round(52 * swScale));
    const rapidLimit = Math.max(4, Math.round(22 * swScale));
    for (let i = 0; i < boulderCount; i++) {
      let rx = 0;
      let rz = 0;
      const isRapid = i < rapidLimit;
      let placed = false;

      for (let attempt = 0; attempt < 24; attempt++) {
        if (isRapid) {
          rz = (rand() - 0.5) * (terrainSize * 0.72);
          const rc = riverCenterX(rz);
          const rw = riverHalfWidth(rz);
          rx = rc + (rand() - 0.5) * (rw * 1.85);
          const ry = getTerrainHeight(rx, rz);
          const depth = waterY - ry;
          if (Math.hypot(rx, rz) < maxPlayRadius - 12 && depth > -0.45 && depth < 1.35) {
            placed = true;
            break;
          }
        } else {
          rx = (rand() - 0.5) * (terrainSize * 0.74);
          rz = (rand() - 0.5) * (terrainSize * 0.74);
          if (Math.hypot(rx - 24, rz - 8) < 16) continue;
          const rc = riverCenterX(rz);
          const rw = riverHalfWidth(rz);
          const tf = getGameTrailFactorLocal(rx, rz, rc, rw);
          if (Math.hypot(rx, rz) < maxPlayRadius - 14 && tf < 0.35 && getTerrainHeight(rx, rz) > waterY + 0.15) {
            placed = true;
            break;
          }
        }
      }
      if (!placed) continue;

      const ry = getTerrainHeight(rx, rz);
      const targetWorldSize = isRapid ? (1.6 + rand() * 1.9) : (1.7 + rand() * 2.4);
      const baseScale = targetWorldSize / maxRawDim;
      const sx = baseScale * (0.92 + rand() * 0.24);
      const sy = baseScale * (0.85 + rand() * 0.32);
      const sz = baseScale * (0.92 + rand() * 0.24);
      const posY = ry - 0.14 * sy * rBounds.y;

      dummy.position.set(rx, posY, rz);
      dummy.scale.set(sx, sy, sz);
      dummy.rotation.set((rand() - 0.5) * 0.24, rand() * Math.PI * 2, (rand() - 0.5) * 0.24);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());

      colorTmp.setHex(rTintPalette[i % rTintPalette.length]);
      cols.push(colorTmp.clone());

      if (Array.isArray(worldRockObstacles)) {
        worldRockObstacles.push({
          x: rx,
          z: rz,
          r: Math.max(rBounds.x * sx, rBounds.z * sz) * (isRapid ? 0.42 : 0.48),
          topY: posY + rBounds.y * sy
        });
      }
    }
    const dioramaRc = riverCenterX(18);
    const heroRocks = [
      { x: dioramaRc + 28.4, z: 12.6, size: 2.35, rotY: 0.75 },
      { x: dioramaRc + 30.2, z: 23.8, size: 2.05, rotY: 2.45 }
    ];
    for (let hi = 0; hi < heroRocks.length; hi++) {
      const hr = heroRocks[hi];
      const ry = getTerrainHeight(hr.x, hr.z);
      const baseScale = hr.size / maxRawDim;
      const sx = baseScale;
      const sy = baseScale * 0.92;
      const sz = baseScale * 1.04;
      const posY = ry - 0.14 * sy * rBounds.y;
      dummy.position.set(hr.x, posY, hr.z);
      dummy.scale.set(sx, sy, sz);
      dummy.rotation.set(0.04, hr.rotY, -0.05);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());
      colorTmp.setHex(rTintPalette[hi % rTintPalette.length]);
      cols.push(colorTmp.clone());
      if (Array.isArray(worldRockObstacles)) {
        worldRockObstacles.push({
          x: hr.x,
          z: hr.z,
          r: Math.max(rBounds.x * sx, rBounds.z * sz) * 0.46,
          topY: posY + rBounds.y * sy
        });
      }
    }
    addInstancedBatch(rock07Var.geometry, rock07Var.material, mats, cols, { castShadow: true, receiveShadow: true });
  }

  // 3. tree_stump_01 — Weathered redwood stumps in wooded zones
  const stumpModel = envModels.tree_stump_01;
  const stumpVar = getModelVariants(stumpModel, 'tree_stump_01')[0];
  if (stumpVar) {
    const mats = [];
    const cols = [];
    const sBounds = stumpVar.size || new THREE.Vector3(1.4, 0.6, 1.5);
    const maxRawDim = Math.max(0.2, Math.max(sBounds.x, sBounds.z));

    const stumpTarget = Math.max(6, Math.round(28 * swScale));
    for (let attempt = 0; attempt < 240 && mats.length < stumpTarget; attempt++) {
      const sx = (rand() - 0.5) * (terrainSize * 0.74);
      const sz = (rand() - 0.5) * (terrainSize * 0.74);
      if (Math.hypot(sx, sz) > 172) continue;
      const rc = riverCenterX(sz);
      const rw = riverHalfWidth(sz);
      const distRiver = Math.abs(sx - rc) - rw;
      const inWoodedZone = (sx < -12 || sz < -32 || (distRiver > 4 && distRiver < 30));
      if (!inWoodedZone) continue;

      const sy = getTerrainHeight(sx, sz);
      if (sy <= waterY + 0.12) continue;
      if (getGameTrailFactorLocal(sx, sz, rc, rw) > 0.35) continue;

      const targetW = 1.85 + rand() * 1.45;
      const sc = targetW / maxRawDim;
      dummy.position.set(sx, sy - 0.16 * sc * sBounds.y, sz);
      dummy.scale.set(sc * (0.94 + rand() * 0.14), sc * (0.95 + rand() * 0.25), sc * (0.94 + rand() * 0.14));
      dummy.rotation.set((rand() - 0.5) * 0.12, rand() * Math.PI * 2, (rand() - 0.5) * 0.12);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());

      colorTmp.setHex(mats.length % 2 === 0 ? 0xF5EFE6 : 0xE6DFD3);
      cols.push(colorTmp.clone());
    }
    addInstancedBatch(stumpVar.geometry, stumpVar.material, mats, cols, { castShadow: true, receiveShadow: true });
  }

  // 4. dead_tree_trunk — Fallen nurse logs aligned to forest slopes
  const trunkModel = envModels.dead_tree_trunk;
  const trunkVar = getModelVariants(trunkModel, 'dead_tree_trunk')[0];
  if (trunkVar) {
    const mats = [];
    const cols = [];
    const tBounds = trunkVar.size || new THREE.Vector3(3.0, 0.3, 0.3);
    const maxRawLen = Math.max(0.2, Math.max(tBounds.x, tBounds.z));

    const trunkTarget = Math.max(6, Math.round(24 * swScale));
    for (let attempt = 0; attempt < 260 && mats.length < trunkTarget; attempt++) {
      const lx = (rand() - 0.5) * (terrainSize * 0.72);
      const lz = (rand() - 0.5) * (terrainSize * 0.72);
      if (Math.hypot(lx, lz) > 170) continue;
      const rc = riverCenterX(lz);
      const rw = riverHalfWidth(lz);
      const distRiver = Math.abs(lx - rc) - rw;
      const inWoodedZone = (lx < -12 || lz < -32 || (distRiver > 3 && distRiver < 28));
      if (!inWoodedZone) continue;

      const ly = getTerrainHeight(lx, lz);
      if (ly <= waterY + 0.08) continue;
      if (getGameTrailFactorLocal(lx, lz, rc, rw) > 0.30) continue;

      const targetLen = 5.4 + rand() * 3.6;
      const sc = targetLen / maxRawLen;
      const yaw = rand() * Math.PI * 2;
      const halfSpan = targetLen * 0.42;
      const hA = getTerrainHeight(lx + Math.cos(yaw) * halfSpan, lz - Math.sin(yaw) * halfSpan);
      const hB = getTerrainHeight(lx - Math.cos(yaw) * halfSpan, lz + Math.sin(yaw) * halfSpan);
      const pitch = Math.atan2(hA - hB, halfSpan * 2);

      dummy.position.set(lx, ly - 0.08 * sc * tBounds.y, lz);
      dummy.scale.set(sc, sc * (0.95 + rand() * 0.2), sc * (0.95 + rand() * 0.2));
      dummy.rotation.set(0, yaw, Math.max(-0.35, Math.min(0.35, pitch)));
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());

      colorTmp.setHex(mats.length % 2 === 0 ? 0xEDE6DC : 0xDDD5C8);
      cols.push(colorTmp.clone());
    }
    addInstancedBatch(trunkVar.geometry, trunkVar.material, mats, cols, { castShadow: true, receiveShadow: true });
  }

  // 5. fern_02 — Dense undergrowth clusters under forest canopy & moist riverbanks
  const fernModel = envModels.fern_02;
  const fernVars = getModelVariants(fernModel, 'fern_02');
  if (fernVars.length > 0) {
    const varBatches = fernVars.map(() => ({ matrices: [], colors: [] }));
    const fernPalette = [0xFFFFFF, 0xEDF4E2, 0xE2ECD4, 0xF5F6E8];

    const clusterCenters = Math.max(18, Math.round(56 * swScale));
    for (let c = 0; c < clusterCenters; c++) {
      let cx = 0;
      let cz = 0;
      let validCenter = false;
      const preferRiverbank = c % 3 === 0;

      for (let attempt = 0; attempt < 25; attempt++) {
        if (preferRiverbank) {
          cz = (rand() - 0.5) * (terrainSize * 0.74);
          const rc = riverCenterX(cz);
          const rw = riverHalfWidth(cz);
          const side = rand() > 0.5 ? 1 : -1;
          cx = rc + side * (rw + 1.8 + rand() * 14.0);
        } else {
          cx = -10 - rand() * 155;
          cz = (rand() - 0.5) * 310;
          if (rand() < 0.35) {
            cx = (rand() - 0.5) * 310;
            cz = -26 - rand() * 140;
          }
        }
        if (Math.hypot(cx, cz) > 172) continue;
        const rc = riverCenterX(cz);
        const rw = riverHalfWidth(cz);
        if (Math.abs(cx - rc) <= rw + 1.0) continue;
        if (getTerrainHeight(cx, cz) <= waterY + 0.08) continue;
        if (getGameTrailFactorLocal(cx, cz, rc, rw) > 0.25) continue;
        validCenter = true;
        break;
      }
      if (!validCenter) continue;

      const perCluster = 4 + Math.floor(rand() * 3);
      for (let k = 0; k < perCluster; k++) {
        const ang = rand() * Math.PI * 2;
        const rad = rand() * 3.8;
        const fx = cx + Math.cos(ang) * rad;
        const fz = cz + Math.sin(ang) * rad;
        if (Math.hypot(fx, fz) > 174) continue;
        const rc = riverCenterX(fz);
        const rw = riverHalfWidth(fz);
        if (Math.abs(fx - rc) <= rw + 0.8) continue;
        const fy = getTerrainHeight(fx, fz);
        if (fy <= waterY + 0.06) continue;
        if (getGameTrailFactorLocal(fx, fz, rc, rw) > 0.25) continue;

        const vIdx = (c + k) % fernVars.length;
        const vInfo = fernVars[vIdx];
        const rawW = Math.max(0.15, Math.max(vInfo.size.x, vInfo.size.z));
        const targetW = 1.25 + rand() * 1.15;
        const sc = targetW / rawW;

        dummy.position.set(fx, fy - 0.05, fz);
        dummy.scale.set(sc * (0.92 + rand() * 0.2), sc * (0.95 + rand() * 0.35), sc * (0.92 + rand() * 0.2));
        dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
        dummy.updateMatrix();

        varBatches[vIdx].matrices.push(dummy.matrix.clone());
        colorTmp.setHex(fernPalette[(c + k) % fernPalette.length]);
        varBatches[vIdx].colors.push(colorTmp.clone());
      }
    }

    const dioramaRc = riverCenterX(18);
    const heroFerns = [
      { x: dioramaRc + 27.6, z: 11.4, s: 1.55, yRot: 0.5 },
      { x: dioramaRc + 29.8, z: 16.2, s: 1.72, yRot: 2.2 },
      { x: dioramaRc + 28.2, z: 24.4, s: 1.60, yRot: 4.1 }
    ];
    for (let hi = 0; hi < heroFerns.length; hi++) {
      const hf = heroFerns[hi];
      const fy = getTerrainHeight(hf.x, hf.z);
      if (fy <= waterY + 0.06) continue;
      const vIdx = hi % fernVars.length;
      const vInfo = fernVars[vIdx];
      const rawW = Math.max(0.15, Math.max(vInfo.size.x, vInfo.size.z));
      const sc = hf.s / rawW;
      dummy.position.set(hf.x, fy - 0.05, hf.z);
      dummy.scale.set(sc, sc * 1.08, sc);
      dummy.rotation.set(0.02, hf.yRot, -0.02);
      dummy.updateMatrix();
      varBatches[vIdx].matrices.push(dummy.matrix.clone());
      colorTmp.setHex(fernPalette[hi % fernPalette.length]);
      varBatches[vIdx].colors.push(colorTmp.clone());
    }

    for (let vIdx = 0; vIdx < fernVars.length; vIdx++) {
      addInstancedBatch(
        fernVars[vIdx].geometry,
        fernVars[vIdx].material,
        varBatches[vIdx].matrices,
        varBatches[vIdx].colors,
        { castShadow: false, receiveShadow: true }
      );
    }
  }

  // 6. shrub_03 — Multi-stem leafy undergrowth bushes under forest canopy & banks
  const shrubModel = envModels.shrub_03;
  const shrubClumps = buildCompositeShrubVariants(shrubModel, isSoftwareGl);
  if (shrubClumps.length > 0) {
    const clumpBatches = shrubClumps.map(() => ({ matrices: [], colors: [] }));
    const shrubPalette = [0xFFFFFF, 0xEDF2DF, 0xE6EAD6, 0xF4F2E2];

    const targetShrubs = Math.max(40, Math.round(180 * swScale));
    for (let attempt = 0; attempt < 1100 && (clumpBatches[0].matrices.length + (clumpBatches[1]?.matrices.length || 0)) < targetShrubs; attempt++) {
      const preferBank = attempt % 4 === 0;
      let sx = 0;
      let sz = 0;
      if (preferBank) {
        sz = (rand() - 0.5) * (terrainSize * 0.74);
        const rc = riverCenterX(sz);
        const rw = riverHalfWidth(sz);
        sx = rc + (rand() > 0.5 ? 1 : -1) * (rw + 2.2 + rand() * 18.0);
      } else {
        sx = (rand() - 0.5) * (terrainSize * 0.74);
        sz = (rand() - 0.5) * (terrainSize * 0.74);
        if (sx > -8 && sz > -24 && rand() > 0.28) continue;
      }

      if (Math.hypot(sx, sz) > 174) continue;
      const rc = riverCenterX(sz);
      const rw = riverHalfWidth(sz);
      if (Math.abs(sx - rc) <= rw + 0.9) continue;
      const sy = getTerrainHeight(sx, sz);
      if (sy <= waterY + 0.08) continue;
      if (getGameTrailFactorLocal(sx, sz, rc, rw) > 0.25) continue;

      const cIdx = attempt % shrubClumps.length;
      const clump = shrubClumps[cIdx];
      clump.geometry.computeBoundingBox();
      const cSize = new THREE.Vector3();
      clump.geometry.boundingBox.getSize(cSize);
      const rawW = Math.max(0.15, Math.max(cSize.x, cSize.z));
      const targetW = 1.35 + rand() * 1.15;
      const sc = targetW / rawW;

      dummy.position.set(sx, sy - 0.08, sz);
      dummy.scale.set(
        sc * (0.92 + rand() * 0.26),
        sc * (0.62 + rand() * 0.26),
        sc * (0.92 + rand() * 0.26)
      );
      dummy.rotation.set((rand() - 0.5) * 0.12, rand() * Math.PI * 2, (rand() - 0.5) * 0.12);
      dummy.updateMatrix();

      clumpBatches[cIdx].matrices.push(dummy.matrix.clone());
      colorTmp.setHex(shrubPalette[attempt % shrubPalette.length]);
      clumpBatches[cIdx].colors.push(colorTmp.clone());
    }

    for (let cIdx = 0; cIdx < shrubClumps.length; cIdx++) {
      addInstancedBatch(
        shrubClumps[cIdx].geometry,
        shrubClumps[cIdx].material,
        clumpBatches[cIdx].matrices,
        clumpBatches[cIdx].colors,
        { castShadow: false, receiveShadow: true }
      );
    }
  }

  return { group, instancedMeshes, totalInstances };
}
