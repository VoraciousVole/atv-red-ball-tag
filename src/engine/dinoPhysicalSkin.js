import * as THREE from 'three';

/**
 * High-Sculpt Physical Skin PBR Material & Multi-Zone Procedural Texture Builder
 * for Thy Kingdom Come v4.0.0 (Three.js 0.180.0).
 *
 * Generates and caches 2048x2048 (1024x1024 when isSoftwareGl is true) anatomical
 * multi-zone PBR maps:
 *   - map (SRGBColorSpace): dorsal saddles/stripes, countershaded underbelly,
 *     throat/eye/cheek/horn/feather markings, pebble tubercles / hexagonal osteoderms
 *     (trex/triceratops) or barbed feather rachis detail (dakotaraptor)
 *   - normalMap (NoColorSpace): height-to-normal Sobel filter for scale pits,
 *     neck/hip/shoulder fold creases, and longitudinal horn/claw grooves
 *   - roughnessMap (NoColorSpace): variable PBR roughness across keratin horns/claws
 *     (0.52-0.70), semi-matte flank scales (0.76-0.88), and slick wet eye/gum/nostril
 *     zones (0.12-0.20)
 *   - aoMap (NoColorSpace): baked crevice ambient occlusion
 *   - clearcoatRoughnessMap (NoColorSpace): subtle wet sheen mask
 */

const textureCache = new Map();
const surfaceCache = new Map();

const DEFAULT_SKINS = {
  floodplain_camo: {
    name: 'Floodplain Camo',
    base: '#6C7354',
    belly: '#CEC3A6',
    stripe: '#293020',
    crest: '#A67A3C',
    primeGlow: '#C49246'
  },
  cypress_tiger: {
    name: 'Cypress Tiger',
    base: '#9B6B46',
    belly: '#D8C7AB',
    stripe: '#2B1F16',
    crest: '#B85A32',
    primeGlow: '#D1703B'
  },
  badlands_ochre: {
    name: 'Badlands Ochre',
    base: '#B8986E',
    belly: '#DFD2B8',
    stripe: '#4E3924',
    crest: '#A84B36',
    primeGlow: '#C98944'
  },
  creekbed_slate: {
    name: 'Creekbed Slate',
    base: '#6E7778',
    belly: '#C7C9BE',
    stripe: '#262C2E',
    crest: '#944348',
    primeGlow: '#B04D54'
  },
  melanistic_night: {
    name: 'Melanistic Shadow',
    base: '#2B3033',
    belly: '#4A5054',
    stripe: '#101315',
    crest: '#4B634B',
    primeGlow: '#658567'
  }
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hash2DInt(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function parseHexRgb(hex) {
  const s = String(hex || '#6C7354').replace('#', '');
  const full = s.length === 3 ? s.replace(/(.)/g, '$1$1') : s.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function createCanvas(width, height) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  throw new Error('createDinoPhysicalMaterial requires HTMLCanvasElement or OffscreenCanvas.');
}

function configureTexture(tex, { srgb, renderer, isSoftwareGl, isRoughness = false }) {
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const maxAniso = renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function'
    ? renderer.capabilities.getMaxAnisotropy()
    : 8;
  const desired = isSoftwareGl ? 1 : (isRoughness ? 2 : 8);
  tex.anisotropy = Math.max(1, Math.min(desired, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tileable cellular Voronoi scale tile (value 0..1: 0 = scale pit crease, 1 = convex tubercle dome)
 * plus a cell ID hash (0..1) per texel for subtle per-scale tone variation.
 */
function buildTileableVoronoiScaleTile(tileSize, cellsPerSide, seed, bevelSharpness = 1.8) {
  const len = tileSize * tileSize;
  const height = new Float32Array(len);
  const cellTint = new Float32Array(len);

  const ptsX = new Float32Array(cellsPerSide * cellsPerSide);
  const ptsY = new Float32Array(cellsPerSide * cellsPerSide);
  const ptsTint = new Float32Array(cellsPerSide * cellsPerSide);

  for (let cy = 0; cy < cellsPerSide; cy += 1) {
    for (let cx = 0; cx < cellsPerSide; cx += 1) {
      const idx = cy * cellsPerSide + cx;
      ptsX[idx] = cx + 0.16 + 0.68 * hash2DInt(cx, cy, seed);
      ptsY[idx] = cy + 0.16 + 0.68 * hash2DInt(cx, cy, seed + 101);
      ptsTint[idx] = hash2DInt(cx, cy, seed + 307);
    }
  }

  const scale = cellsPerSide / tileSize;
  for (let y = 0; y < tileSize; y += 1) {
    const py = y * scale;
    const cy0 = Math.floor(py);
    const rowOff = y * tileSize;
    for (let x = 0; x < tileSize; x += 1) {
      const px = x * scale;
      const cx0 = Math.floor(px);

      let d1Sq = 99.0;
      let d2Sq = 99.0;
      let bestTint = 0.5;

      for (let oy = -1; oy <= 1; oy += 1) {
        const wy = (cy0 + oy + cellsPerSide) % cellsPerSide;
        const wrapShiftY = cy0 + oy < 0 ? -cellsPerSide : cy0 + oy >= cellsPerSide ? cellsPerSide : 0;
        const baseCellRow = wy * cellsPerSide;
        for (let ox = -1; ox <= 1; ox += 1) {
          const wx = (cx0 + ox + cellsPerSide) % cellsPerSide;
          const wrapShiftX = cx0 + ox < 0 ? -cellsPerSide : cx0 + ox >= cellsPerSide ? cellsPerSide : 0;
          const cIdx = baseCellRow + wx;
          const dx = (ptsX[cIdx] + wrapShiftX) - px;
          const dy = (ptsY[cIdx] + wrapShiftY) - py;
          const dSq = dx * dx + dy * dy;
          if (dSq < d1Sq) {
            d2Sq = d1Sq;
            d1Sq = dSq;
            bestTint = ptsTint[cIdx];
          } else if (dSq < d2Sq) {
            d2Sq = dSq;
          }
        }
      }

      const d1 = Math.sqrt(d1Sq);
      const d2 = Math.sqrt(d2Sq);
      const edge = clamp((d2 - d1) * bevelSharpness, 0, 1);
      const dome = Math.sqrt(edge) * (1.0 - Math.min(1.0, d1 * 0.72) * 0.25);
      height[rowOff + x] = clamp(dome, 0, 1);
      cellTint[rowOff + x] = bestTint;
    }
  }

  return { tileSize, height, cellTint };
}

/**
 * Generates a tileable overlapping barbed feather tile for Dakotaraptor plumage.
 */
function buildTileableFeatherTile(tileSize, cols, rows, seed) {
  const len = tileSize * tileSize;
  const height = new Float32Array(len);
  const cellTint = new Float32Array(len);

  for (let y = 0; y < tileSize; y += 1) {
    const v = y / tileSize;
    const rowF = v * rows;
    const ri = Math.floor(rowF);
    const fy = rowF - ri; // 0 = base -> 1 = feather tip
    const rowOff = y * tileSize;
    const stagger = (ri % 2) * 0.5;

    for (let x = 0; x < tileSize; x += 1) {
      const u = x / tileSize;
      const colF = u * cols + stagger;
      const ci = Math.floor(colF);
      const fx = (colF - ci) * 2 - 1; // -1 .. +1 across feather width
      const absFx = Math.abs(fx);

      const jitter = hash2DInt(ci % cols, ri % rows, seed);
      const halfW = clamp(0.95 - fy * 0.42, 0.25, 0.95);
      const inFeather = absFx <= halfW ? 1.0 - smoothstep(halfW * 0.72, halfW, absFx) : 0.0;

      const rachis = Math.exp(-(absFx * absFx) / (0.075 * 0.075)) * (1.0 - fy * 0.45);
      const barbPhase = (fy * 8.5 - absFx * 4.2 + jitter * 1.4) * Math.PI * 2;
      const barbRidge = (0.5 + 0.5 * Math.sin(barbPhase)) * (1.0 - smoothstep(0.0, 0.20, absFx) * 0.25);

      const imbricateShadow = smoothstep(0.0, 0.22, fy);
      const h = clamp(0.18 + inFeather * (0.28 * imbricateShadow + 0.34 * barbRidge + 0.26 * rachis), 0, 1);

      height[rowOff + x] = h;
      cellTint[rowOff + x] = jitter;
    }
  }

  return { tileSize, height, cellTint };
}

/**
 * Generates shared species-level anatomical height, AO, roughness, clearcoatRoughness,
 * and tangent-space Sobel normal maps at full W x H resolution (2048 or 1024).
 */
function getOrBuildSpeciesSurfaceMaps(species, size, renderer, isSoftwareGl) {
  const sKey = `${species}_${size}`;
  if (surfaceCache.has(sKey)) return surfaceCache.get(sKey);

  const W = size;
  const H = size;
  const totalPx = W * H;
  const isRaptor = species === 'dakotaraptor';
  const isTrike = species === 'triceratops';

  const tileSize = size >= 2048 ? 512 : 256;
  const seed = hashString(species || 'trex');

  const fineScaleTile = isRaptor
    ? buildTileableFeatherTile(tileSize, 16, 18, seed + 11)
    : buildTileableVoronoiScaleTile(tileSize, isTrike ? 18 : 22, seed + 11, 2.1);

  const osteoTile = isRaptor
    ? null
    : buildTileableVoronoiScaleTile(tileSize, isTrike ? 7 : 8, seed + 79, 1.55);

  const heightBuf = new Float32Array(totalPx);
  const microTintBuf = new Float32Array(totalPx);

  const roughCanvas = createCanvas(W, H);
  const roughCtx = roughCanvas.getContext('2d');
  const roughImg = roughCtx.createImageData(W, H);
  const roughData = roughImg.data;

  const aoCanvas = createCanvas(W, H);
  const aoCtx = aoCanvas.getContext('2d');
  const aoImg = aoCtx.createImageData(W, H);
  const aoData = aoImg.data;

  const ccRoughCanvas = createCanvas(W, H);
  const ccRoughCtx = ccRoughCanvas.getContext('2d');
  const ccRoughImg = ccRoughCtx.createImageData(W, H);
  const ccRoughData = ccRoughImg.data;

  const skinH = Math.round(H * 0.74);
  const kerEndX = Math.round(W * 0.24);
  const teethEndX = Math.round(W * 0.085);
  const eyeEndX = Math.round(W * 0.46);
  const mucosaEndX = Math.round(W * 0.54);

  const tileMask = tileSize - 1;
  const eyeCenterU = 0.35;
  const eyeCenterV = 0.86;
  const eyeRx = 0.062;
  const eyeRy = 0.070;

  const invW = 1 / W;
  const invH = 1 / H;

  for (let y = 0; y < H; y += 1) {
    const v = (y + 0.5) * invH;
    const rowOff = y * W;
    const tyFine = ((y * 2) & tileMask) * tileSize;
    const tyOsteo = (y & tileMask) * tileSize;

    if (y < skinH) {
      const tDorsal = 1.0 - smoothstep(0.03, 0.26, v);
      const tBelly = smoothstep(0.48, 0.68, v);
      const tFlank = clamp(1.0 - tDorsal * 0.65 - tBelly * 0.65, 0, 1);
      const bellyWiggle = Math.sin(v * 28.0) * 0.6;
      const isBellyRow = tBelly > 0.002;
      const isLegV = v > 0.34 && v < 0.56;
      const isNostrilRow = v > 0.13 && v < 0.31;

      for (let x = 0; x < W; x += 1) {
        const u = (x + 0.5) * invW;
        const pIdx = rowOff + x;
        const cIdx = pIdx * 4;

        const txFine = (x * 2) & tileMask;
        const txOsteo = x & tileMask;
        const tileOffFine = tyFine + txFine;
        const tileOffOsteo = tyOsteo + txOsteo;

        const hFine = fineScaleTile.height[tileOffFine];
        const tFine = fineScaleTile.cellTint[tileOffFine];
        let hVal = hFine;
        let aoVal = 0.66 + 0.34 * hFine;
        let roughVal = 0.88 - 0.06 * hFine;
        let ccRoughVal = 0.56 - 0.14 * hFine;

        if (!isRaptor && osteoTile) {
          const hOst = osteoTile.height[tileOffOsteo];
          const dorsalRosette = tDorsal * (0.48 * hOst + 0.52 * hFine);
          const flankPebble = tFlank * (0.24 * hOst + 0.76 * hFine);
          let bellyScute = 0.0;
          if (isBellyRow) {
            const bellyBand = 0.5 + 0.5 * Math.sin(u * 201.06193 + bellyWiggle);
            bellyScute = tBelly * (0.62 * bellyBand + 0.38 * hFine);
          }

          hVal = dorsalRosette + flankPebble + bellyScute;
          const pitAo = smoothstep(0.08, 0.48, hVal);
          aoVal = 0.54 + 0.46 * pitAo;
          roughVal = lerp(0.96, 0.84, hVal * 0.7 + tDorsal * 0.3);
          ccRoughVal = lerp(0.68, 0.36, hVal * 0.75 + tDorsal * 0.25);
        } else {
          if (isLegV && u > 0.24 && u < 0.48) {
            const scuteWave = 0.5 + 0.5 * Math.sin(v * 210 + Math.sin(u * 90) * 1.4);
            hVal = lerp(hFine, scuteWave, 0.72);
            aoVal = 0.58 + 0.40 * hVal;
            roughVal = 0.84 - 0.08 * hVal;
            ccRoughVal = 0.48;
          } else {
            aoVal = 0.58 + 0.42 * hFine;
            roughVal = 0.92 - 0.10 * hFine;
            ccRoughVal = 0.60 - 0.18 * hFine;
          }
        }

        // Slick wet snout nostril rim
        if (isNostrilRow && u > 0.935 && u < 0.988) {
          const ndx = (u - 0.962) / 0.022;
          const ndy = (v - 0.22) / 0.085;
          const nDistSq = ndx * ndx + ndy * ndy;
          if (nDistSq < 1.0) {
            const nMask = 1.0 - smoothstep(0.35, 1.0, Math.sqrt(nDistSq));
            hVal = lerp(hVal, 0.24, nMask * 0.75);
            aoVal = lerp(aoVal, 0.46, nMask * 0.70);
            roughVal = lerp(roughVal, 0.17, nMask);
            ccRoughVal = lerp(ccRoughVal, 0.10, nMask);
          }
        }

        heightBuf[pIdx] = hVal;
        microTintBuf[pIdx] = tFine;

        const rByte = (clamp(roughVal, 0, 1) * 255 + 0.5) | 0;
        const aoByte = (clamp(aoVal, 0, 1) * 255 + 0.5) | 0;
        const ccByte = (clamp(ccRoughVal, 0, 1) * 255 + 0.5) | 0;

        roughData[cIdx] = rByte;
        roughData[cIdx + 1] = rByte;
        roughData[cIdx + 2] = rByte;
        roughData[cIdx + 3] = 255;

        aoData[cIdx] = aoByte;
        aoData[cIdx + 1] = aoByte;
        aoData[cIdx + 2] = aoByte;
        aoData[cIdx + 3] = 255;

        ccRoughData[cIdx] = ccByte;
        ccRoughData[cIdx + 1] = ccByte;
        ccRoughData[cIdx + 2] = ccByte;
        ccRoughData[cIdx + 3] = 255;
      }
    } else {
      // Bottom anatomical specialty strip (v in [0.74, 1.00])
      for (let x = 0; x < W; x += 1) {
        const u = (x + 0.5) * invW;
        const pIdx = rowOff + x;
        const cIdx = pIdx * 4;

        let hVal = 0.5;
        let aoVal = 0.85;
        let roughVal = 0.72;
        let ccRoughVal = 0.42;

        if (x < teethEndX) {
          const toothProgress = clamp(u / 0.085, 0, 1);
          const serration = 0.5 + 0.5 * Math.sin(v * 260 + u * 80);
          hVal = 0.66 + 0.08 * serration;
          aoVal = lerp(0.68, 0.98, smoothstep(0.0, 0.35, toothProgress));
          roughVal = lerp(0.30, 0.19, toothProgress);
          ccRoughVal = 0.14;
        } else if (x < kerEndX) {
          const kerT = clamp((u - 0.085) / 0.155, 0, 1);
          const longGroove = Math.sin(v * 220 + Math.sin(u * 48) * 1.8) * 0.5 + 0.5;
          const fineRidge = Math.sin(v * 520 + u * 24) * 0.5 + 0.5;
          const growthRing = Math.sin(u * 190 + longGroove * 2.1) * 0.5 + 0.5;
          hVal = 0.28 + 0.44 * longGroove + 0.16 * fineRidge + 0.12 * growthRing;
          aoVal = lerp(0.58, 0.96, longGroove * 0.7 + growthRing * 0.3);
          roughVal = lerp(0.76, 0.58, kerT * 0.72 + longGroove * 0.28);
          ccRoughVal = lerp(0.52, 0.28, kerT);
        } else if (x < eyeEndX) {
          const dx = (u - eyeCenterU) / eyeRx;
          const dy = (v - eyeCenterV) / eyeRy;
          const dSq = dx * dx + dy * dy;
          if (dSq < 0.9216) {
            const dist = Math.sqrt(dSq);
            const dome = Math.sqrt(Math.max(0, 1.0 - dSq));
            const irisAngle = Math.atan2(dy, dx);
            const irisFiber = dist > 0.28 ? (0.5 + 0.5 * Math.sin(irisAngle * 34)) * 0.04 : 0.0;
            hVal = clamp(0.58 + dome * 0.42 + irisFiber, 0, 1);
            aoVal = lerp(0.98, 0.78, dSq);
            // Slick wet cornea: effective 0.90 * (0.145..0.20) = 0.130..0.180
            roughVal = lerp(0.145, 0.20, dist);
            ccRoughVal = 0.06;
          } else {
            const rimNoise = fineScaleTile.height[tyFine + ((x * 2) & tileMask)];
            hVal = 0.22 + 0.26 * rimNoise;
            aoVal = 0.48 + 0.24 * rimNoise;
            roughVal = 0.88;
            ccRoughVal = 0.62;
          }
        } else if (x < mucosaEndX) {
          const papillae = 0.5 + 0.5 * Math.sin(u * 380) * Math.cos(v * 340);
          hVal = 0.46 + 0.26 * papillae;
          aoVal = 0.64 + 0.30 * papillae;
          roughVal = lerp(0.145, 0.215, papillae);
          ccRoughVal = 0.08;
        } else {
          const crT = clamp((u - 0.54) / 0.46, 0, 1);
          if (isRaptor) {
            const vMod = ((v - 0.74) / 0.26) * 4.0;
            const vaneY = (vMod - Math.floor(vMod)) * 2 - 1;
            const absVy = Math.abs(vaneY);
            const rachis = Math.exp(-(absVy * absVy) / (0.08 * 0.08));
            const barb = 0.5 + 0.5 * Math.sin((crT * 26.0 - absVy * 9.0) * Math.PI);
            hVal = clamp(0.28 + 0.38 * rachis + 0.30 * barb * (1 - absVy * 0.5), 0, 1);
            aoVal = 0.56 + 0.42 * hVal;
            roughVal = lerp(0.88, 0.76, rachis * 0.5 + barb * 0.5);
            ccRoughVal = lerp(0.58, 0.36, rachis);
          } else {
            const txOsteo = x & tileMask;
            const hOst = osteoTile ? osteoTile.height[tyOsteo + txOsteo] : 0.5;
            const vasc = 0.5 + 0.5 * Math.sin(u * 85 + Math.sin(v * 95) * 2.2);
            hVal = 0.35 + 0.45 * hOst + 0.20 * vasc;
            aoVal = 0.54 + 0.42 * hVal;
            roughVal = lerp(0.90, 0.74, hOst * 0.7 + crT * 0.3);
            ccRoughVal = lerp(0.54, 0.32, hOst);
          }
        }

        heightBuf[pIdx] = hVal;
        microTintBuf[pIdx] = 0.5;

        const rByte = (clamp(roughVal, 0, 1) * 255 + 0.5) | 0;
        const aoByte = (clamp(aoVal, 0, 1) * 255 + 0.5) | 0;
        const ccByte = (clamp(ccRoughVal, 0, 1) * 255 + 0.5) | 0;

        roughData[cIdx] = rByte;
        roughData[cIdx + 1] = rByte;
        roughData[cIdx + 2] = rByte;
        roughData[cIdx + 3] = 255;

        aoData[cIdx] = aoByte;
        aoData[cIdx + 1] = aoByte;
        aoData[cIdx + 2] = aoByte;
        aoData[cIdx + 3] = 255;

        ccRoughData[cIdx] = ccByte;
        ccRoughData[cIdx + 1] = ccByte;
        ccRoughData[cIdx + 2] = ccByte;
        ccRoughData[cIdx + 3] = 255;
      }
    }
  }

  // Targeted anatomical fold-crease carving (neck, shoulder, hip/caudofemoralis, jaw) over bounding rects only
  const creaseList = [
    { u0: 0.70, v0: 0.14, u1: 0.72, v1: 0.56, w: 0.0045, depth: 0.34 },
    { u0: 0.735, v0: 0.12, u1: 0.755, v1: 0.58, w: 0.0042, depth: 0.32 },
    { u0: 0.77, v0: 0.16, u1: 0.79, v1: 0.60, w: 0.0040, depth: 0.30 },
    { u0: 0.62, v0: 0.24, u1: 0.66, v1: 0.58, w: 0.0052, depth: 0.36 },
    { u0: 0.65, v0: 0.28, u1: 0.685, v1: 0.62, w: 0.0045, depth: 0.28 },
    { u0: 0.37, v0: 0.22, u1: 0.33, v1: 0.56, w: 0.0055, depth: 0.38 },
    { u0: 0.415, v0: 0.18, u1: 0.445, v1: 0.58, w: 0.0052, depth: 0.35 },
    { u0: 0.835, v0: 0.26, u1: 0.885, v1: 0.42, w: 0.0038, depth: 0.36 }
  ];
  for (let fi = 0; fi < creaseList.length; fi += 1) {
    const cr = creaseList[fi];
    const pad = cr.w * 2.6;
    const x0 = Math.max(0, Math.floor((Math.min(cr.u0, cr.u1) - pad) * W));
    const x1 = Math.min(W - 1, Math.ceil((Math.max(cr.u0, cr.u1) + pad) * W));
    const y0 = Math.max(0, Math.floor((Math.min(cr.v0, cr.v1) - pad) * H));
    const y1 = Math.min(skinH - 1, Math.ceil((Math.max(cr.v0, cr.v1) + pad) * H));
    const dx = cr.u1 - cr.u0;
    const dy = cr.v1 - cr.v0;
    const invLenSq = 1.0 / (dx * dx + dy * dy);
    const invWSq = 1.0 / (cr.w * cr.w);
    const maxDSq = pad * pad;

    for (let y = y0; y <= y1; y += 1) {
      const v = (y + 0.5) * invH;
      const rowOff = y * W;
      for (let x = x0; x <= x1; x += 1) {
        const u = (x + 0.5) * invW;
        const proj = clamp(((u - cr.u0) * dx + (v - cr.v0) * dy) * invLenSq, 0, 1);
        const px = cr.u0 + dx * proj;
        const py = cr.v0 + dy * proj;
        const dux = u - px;
        const duy = v - py;
        const dSq = dux * dux + duy * duy;
        if (dSq < maxDSq) {
          const fold = Math.exp(-dSq * invWSq) * cr.depth * Math.sin(proj * Math.PI);
          const pIdx = rowOff + x;
          heightBuf[pIdx] = clamp(heightBuf[pIdx] * (1.0 - fold * 0.72), 0, 1);
          const cIdx = pIdx * 4;
          const aoNew = Math.round(clamp(aoData[cIdx] * (1.0 - fold * 0.55), 82, 255));
          aoData[cIdx] = aoNew;
          aoData[cIdx + 1] = aoNew;
          aoData[cIdx + 2] = aoNew;
        }
      }
    }
  }

  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);
  ccRoughCtx.putImageData(ccRoughImg, 0, 0);

  // Height-to-Normal 3x3 Sobel Filter (flipY = false OpenGL/glTF tangent space)
  const normCanvas = createCanvas(W, H);
  const normCtx = normCanvas.getContext('2d');
  const normImg = normCtx.createImageData(W, H);
  const normData = normImg.data;
  const strength = size >= 2048 ? 3.2 : 2.6;

  for (let y = 0; y < H; y += 1) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y < H - 1 ? y + 1 : H - 1;
    const rowM1 = ym1 * W;
    const row0 = y * W;
    const rowP1 = yp1 * W;

    for (let x = 0; x < W; x += 1) {
      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x < W - 1 ? x + 1 : W - 1;

      const tl = heightBuf[rowM1 + xm1];
      const tc = heightBuf[rowM1 + x];
      const tr = heightBuf[rowM1 + xp1];
      const ml = heightBuf[row0 + xm1];
      const mr = heightBuf[row0 + xp1];
      const bl = heightBuf[rowP1 + xm1];
      const bc = heightBuf[rowP1 + x];
      const br = heightBuf[rowP1 + xp1];

      const gx = ((tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl)) * 0.25;
      const gy = ((bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr)) * 0.25;

      const nx = -gx * strength;
      const ny = -gy * strength;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + 1.0);

      const cIdx = (row0 + x) * 4;
      normData[cIdx] = ((nx * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      normData[cIdx + 1] = ((ny * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      normData[cIdx + 2] = ((invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      normData[cIdx + 3] = 255;
    }
  }
  normCtx.putImageData(normImg, 0, 0);

  const normalMap = configureTexture(new THREE.CanvasTexture(normCanvas), { srgb: false, renderer, isSoftwareGl });
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), { srgb: false, renderer, isSoftwareGl, isRoughness: true });
  const aoMap = configureTexture(new THREE.CanvasTexture(aoCanvas), { srgb: false, renderer, isSoftwareGl });
  const clearcoatRoughnessMap = configureTexture(new THREE.CanvasTexture(ccRoughCanvas), { srgb: false, renderer, isSoftwareGl, isRoughness: true });

  const surfaceEntry = {
    size,
    heightBuf,
    microTintBuf,
    normalMap,
    roughnessMap,
    aoMap,
    clearcoatRoughnessMap
  };
  surfaceCache.set(sKey, surfaceEntry);
  return surfaceEntry;
}

/**
 * Generates high-contrast anatomical multi-zone albedo texture (SRGBColorSpace)
 * aligned pixel-for-pixel with the species surface height/normal/roughness/AO maps.
 */
function buildAlbedoMap({ species, skinId, skinDef, size, surface, renderer, isSoftwareGl }) {
  const W = size;
  const H = size;
  const S = W / 256;
  const skinH = Math.round(H * 0.74);
  const stripH = H - skinH;

  const skin = {
    ...(DEFAULT_SKINS[skinId] || DEFAULT_SKINS.floodplain_camo),
    ...(skinDef || {})
  };
  const rng = mulberry32(hashString(`${species}_${skinId}_${size}`));

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // 1. Body countershading gradient (v: 0.00 dorsal -> 0.38 flank -> 0.74 belly)
  const bodyGrad = ctx.createLinearGradient(0, 0, 0, skinH);
  bodyGrad.addColorStop(0.00, skin.stripe);
  bodyGrad.addColorStop(0.14, skin.base);
  bodyGrad.addColorStop(0.46, skin.base);
  bodyGrad.addColorStop(0.64, skin.belly);
  bodyGrad.addColorStop(1.00, skin.belly);
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, W, skinH);

  // 2. Anatomical markings: dorsal striping/saddles, throat/cheek/eye/brow accents
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, skinH);
  ctx.clip();

  // Warm brow/crest/shoulder anatomical flush
  for (let f = 0; f < 12; f += 1) {
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = skin.crest;
    ctx.beginPath();
    ctx.ellipse(
      (0.10 + rng() * 0.80) * W,
      (0.10 + rng() * 0.30) * skinH,
      (16 + rng() * 22) * S,
      (0.05 + rng() * 0.08) * skinH,
      (rng() - 0.5) * 0.4,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Skin-specific dorsal/flank markings
  if (skinId === 'cypress_tiger') {
    const count = species === 'dakotaraptor' ? 15 : 12;
    for (let i = 0; i < count; i += 1) {
      const bx = (i + 0.5) * (W / count) + (rng() - 0.5) * 5 * S;
      const segs = 2 + Math.floor(rng() * 2);
      for (let s = 0; s < segs; s += 1) {
        const sy = (0.08 + s * 0.16 + rng() * 0.05) * skinH;
        const sw = (5.0 + rng() * 4.5) * S;
        const sh = (0.08 + rng() * 0.08) * skinH;
        const tilt = (rng() - 0.5) * 0.25 + (species === 'dakotaraptor' ? 0.24 : 0.14);
        ctx.globalAlpha = 0.52;
        ctx.fillStyle = skin.stripe;
        ctx.beginPath();
        ctx.ellipse(bx + s * 3 * S, sy, sw, sh, tilt, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = skin.crest;
        ctx.beginPath();
        ctx.ellipse(bx + (s * 3 + 2.0) * S, sy + 0.01 * skinH, sw * 0.44, sh * 0.58, tilt, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (skinId === 'badlands_ochre') {
    const saddles = 9;
    for (let i = 0; i < saddles; i += 1) {
      const cx = (i + 0.5) * (W / saddles);
      const cy = (0.19 + (i % 2) * 0.05) * skinH;
      const rw = (12 + rng() * 4) * S;
      const rh = (0.14 + rng() * 0.07) * skinH;
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = skin.stripe;
      ctx.beginPath();
      ctx.moveTo(cx, cy - rh);
      ctx.lineTo(cx + rw, cy);
      ctx.lineTo(cx, cy + rh);
      ctx.lineTo(cx - rw, cy);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = skin.crest;
      ctx.beginPath();
      ctx.moveTo(cx, cy - rh * 0.55);
      ctx.lineTo(cx + rw * 0.52, cy);
      ctx.lineTo(cx, cy + rh * 0.55);
      ctx.lineTo(cx - rw * 0.52, cy);
      ctx.closePath();
      ctx.fill();
    }
  } else if (skinId === 'creekbed_slate') {
    for (let i = 0; i < 10; i += 1) {
      const bx = (i * 26 + rng() * 6) * S;
      ctx.globalAlpha = 0.44;
      ctx.fillStyle = skin.stripe;
      ctx.beginPath();
      ctx.ellipse(bx, (0.25 + rng() * 0.08) * skinH, (8 + rng() * 5) * S, (0.18 + rng() * 0.06) * skinH, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = skin.belly;
      ctx.beginPath();
      ctx.ellipse(bx + 7 * S, (0.36 + rng() * 0.07) * skinH, 4 * S, 0.11 * skinH, 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (skinId === 'melanistic_night') {
    for (let i = 0; i < 20; i += 1) {
      ctx.globalAlpha = 0.20;
      ctx.fillStyle = skin.crest;
      ctx.beginPath();
      ctx.ellipse(rng() * W, (0.08 + rng() * 0.42) * skinH, (12 + rng() * 14) * S, (0.03 + rng() * 0.04) * skinH, (rng() - 0.5) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 30; i += 1) {
      ctx.globalAlpha = 0.52;
      ctx.fillStyle = skin.stripe;
      ctx.beginPath();
      ctx.arc(rng() * W, (0.06 + rng() * 0.44) * skinH, (4 + rng() * 5) * S, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Floodplain camo dappled dorsal saddles & organic spots
    for (let i = 0; i < 36; i += 1) {
      const rx = (6 + rng() * 244) * S;
      const ry = (0.04 + rng() * 0.44) * skinH;
      const rad = (5 + rng() * 7) * S;
      ctx.globalAlpha = 0.40;
      ctx.fillStyle = skin.stripe;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = skin.base;
      ctx.beginPath();
      ctx.arc(rx + (rng() - 0.5) * 2.4 * S, ry + (rng() - 0.5) * 2.4 * S, rad * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Head/Orbital/Cheek/Throat zone markings (u in [0.72, 0.99])
  // Bright pale throat & underside of jaw
  const throatGrad = ctx.createRadialGradient(W * 0.78, skinH * 0.72, 4 * S, W * 0.78, skinH * 0.72, 44 * S);
  throatGrad.addColorStop(0.0, skin.belly);
  throatGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.62;
  ctx.fillStyle = throatGrad;
  ctx.fillRect(W * 0.64, skinH * 0.40, W * 0.34, skinH * 0.34);

  // Darkened preorbital & cheek mask around eye/skull zone (u ~ 0.84..0.92)
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = skin.stripe;
  ctx.beginPath();
  ctx.ellipse(W * 0.875, skinH * 0.24, 14 * S, 0.14 * skinH, 0.18, 0, Math.PI * 2);
  ctx.fill();

  // Warm supraorbital brow display flash
  ctx.globalAlpha = 0.46;
  ctx.fillStyle = skin.crest;
  ctx.beginPath();
  ctx.ellipse(W * 0.87, skinH * 0.10, 12 * S, 0.055 * skinH, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Darkened wet snout nostril dot
  ctx.globalAlpha = 0.68;
  ctx.fillStyle = '#151210';
  ctx.beginPath();
  ctx.ellipse(W * 0.962, skinH * 0.22, 4.2 * S, 0.05 * skinH, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dorsal freckles & lower flank countershading speckles
  for (let d = 0; d < 72; d += 1) {
    ctx.globalAlpha = 0.26 + rng() * 0.18;
    ctx.fillStyle = skin.stripe;
    ctx.beginPath();
    ctx.arc(rng() * W, (0.03 + rng() * 0.36) * skinH, (1.2 + rng() * 2.6) * S, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let p = 0; p < 44; p += 1) {
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = skin.belly;
    ctx.beginPath();
    ctx.arc(rng() * W, (0.42 + rng() * 0.22) * skinH, (1.4 + rng() * 2.8) * S, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle damp mud splatter near lowest foot/ankle zone
  const mudGrad = ctx.createLinearGradient(0, skinH * 0.87, 0, skinH);
  mudGrad.addColorStop(0, 'rgba(38, 31, 24, 0)');
  mudGrad.addColorStop(1, 'rgba(38, 31, 24, 0.18)');
  ctx.globalAlpha = 1.0;
  ctx.fillStyle = mudGrad;
  ctx.fillRect(0, skinH * 0.87, W, skinH * 0.13);
  ctx.restore();

  // 3. Bottom UV strip (v in [0.74, 1.00])
  const teethW = Math.round(W * 0.085);
  const kerEnd = Math.round(W * 0.24);
  const eyeEnd = Math.round(W * 0.46);
  const mucosaEnd = Math.round(W * 0.54);

  // 3a. Teeth Enamel (u in [0.00, 0.085])
  const toothGrad = ctx.createLinearGradient(0, skinH, teethW, skinH);
  toothGrad.addColorStop(0.0, '#968065');
  toothGrad.addColorStop(0.28, '#D8CEB8');
  toothGrad.addColorStop(1.0, '#ECE6D6');
  ctx.fillStyle = toothGrad;
  ctx.fillRect(0, skinH, teethW, stripH);

  // 3b. Keratin Horns, Beak & Claws (u in [0.085, 0.24])
  const kerGrad = ctx.createLinearGradient(teethW, skinH, kerEnd, skinH);
  kerGrad.addColorStop(0.0, '#B9A789');
  kerGrad.addColorStop(0.45, '#685947');
  kerGrad.addColorStop(1.0, '#221B15');
  ctx.fillStyle = kerGrad;
  ctx.fillRect(teethW, skinH, kerEnd - teethW, stripH);
  ctx.save();
  for (let i = 0; i < 80; i += 1) {
    const yL = skinH + rng() * stripH;
    ctx.strokeStyle = rng() > 0.45 ? 'rgba(20, 16, 12, 0.36)' : 'rgba(220, 208, 184, 0.20)';
    ctx.lineWidth = (0.8 + rng() * 1.1) * S * 0.35;
    ctx.beginPath();
    ctx.moveTo(teethW, yL);
    ctx.lineTo(kerEnd, yL + (rng() - 0.5) * 3 * S);
    ctx.stroke();
  }
  ctx.restore();

  // 3c. Orbital Socket, Radially Striated Amber Iris & Pupil (u in [0.24, 0.46])
  ctx.fillStyle = '#14120F';
  ctx.fillRect(kerEnd, skinH, eyeEnd - kerEnd, stripH);
  const irisX = W * 0.35;
  const irisY = H * 0.86;
  const irisRx = W * 0.062;
  const irisRy = H * 0.070;
  const irisGrad = ctx.createRadialGradient(irisX, irisY, irisRx * 0.14, irisX, irisY, irisRx);
  irisGrad.addColorStop(0.0, '#DDA642');
  irisGrad.addColorStop(0.62, '#A47528');
  irisGrad.addColorStop(0.90, '#4E3414');
  irisGrad.addColorStop(1.0, '#16110B');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.ellipse(irisX, irisY, irisRx, irisRy, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = 'rgba(242, 194, 96, 0.48)';
  ctx.lineWidth = 0.8 * S * 0.45;
  for (let r = 0; r < 36; r += 1) {
    const a = (r / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(irisX + Math.cos(a) * irisRx * 0.32, irisY + Math.sin(a) * irisRy * 0.32);
    ctx.lineTo(irisX + Math.cos(a) * irisRx * 0.90, irisY + Math.sin(a) * irisRy * 0.90);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#060708';
  ctx.beginPath();
  if (species === 'triceratops') {
    ctx.ellipse(irisX, irisY, W * 0.028, H * 0.026, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(irisX, irisY, W * 0.013, H * 0.056, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = 'rgba(248, 244, 236, 0.78)';
  ctx.beginPath();
  ctx.arc(irisX - irisRx * 0.28, irisY - irisRy * 0.28, 2.0 * S, 0, Math.PI * 2);
  ctx.fill();

  // 3d. Oral Mucosa / Tongue / Gums (u in [0.46, 0.54])
  const mucGrad = ctx.createLinearGradient(eyeEnd, skinH, mucosaEnd, H);
  mucGrad.addColorStop(0.0, '#5E2428');
  mucGrad.addColorStop(0.5, '#7E3539');
  mucGrad.addColorStop(1.0, '#501D21');
  ctx.fillStyle = mucGrad;
  ctx.fillRect(eyeEnd, skinH, mucosaEnd - eyeEnd, stripH);

  // 3e. Crest, Osteoderms, Frill & Plumage Feathers (u in [0.54, 1.00])
  const crestGrad = ctx.createLinearGradient(0, skinH, 0, H);
  crestGrad.addColorStop(0.0, skin.crest);
  crestGrad.addColorStop(0.62, skin.base);
  crestGrad.addColorStop(1.0, skin.stripe);
  ctx.fillStyle = crestGrad;
  ctx.fillRect(mucosaEnd, skinH, W - mucosaEnd, stripH);

  ctx.save();
  ctx.beginPath();
  ctx.rect(mucosaEnd, skinH, W - mucosaEnd, stripH);
  ctx.clip();
  if (species === 'dakotaraptor') {
    // Crisp barred feather pattern along u with bright rachis lines
    for (let b = 0; b < 6; b += 1) {
      const bx = lerp(mucosaEnd, W, (b + 0.5) / 6);
      ctx.globalAlpha = b % 2 === 0 ? 0.34 : 0.14;
      ctx.fillStyle = b % 2 === 0 ? skin.stripe : skin.belly;
      ctx.fillRect(bx - 5 * S, skinH, 10 * S, stripH);
    }
    for (let r = 0; r < 4; r += 1) {
      const ry = skinH + ((r + 0.5) / 4) * stripH;
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = skin.belly;
      ctx.lineWidth = 0.7 * S;
      ctx.beginPath();
      ctx.moveTo(mucosaEnd, ry);
      ctx.lineTo(W, ry);
      ctx.stroke();
    }
  } else {
    // Osteoderm / Triceratops frill eyespot accents
    for (let i = 0; i < 6; i += 1) {
      const cx = lerp(mucosaEnd + 10 * S, W - 10 * S, i / 5);
      const cy = skinH + stripH * 0.48;
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = skin.stripe;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 8 * S, stripH * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = skin.primeGlow || skin.crest;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 4 * S, stripH * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 4. Pixel-aligned micro-scale / osteoderm / feather relief modulation from surface.heightBuf
  const imgData = ctx.getImageData(0, 0, W, H);
  const px = imgData.data;
  const hBuf = surface.heightBuf;
  const tBuf = surface.microTintBuf;

  // Modulate body region (y < skinH) and crest region (x >= mucosaEnd && y >= skinH)
  const crestC = parseHexRgb(skin.crest);
  for (let y = 0; y < H; y += 1) {
    const rowOff = y * W;
    const isBody = y < skinH;
    const v = (y + 0.5) / H;
    const dorsalMask = isBody ? (1.0 - smoothstep(0.06, 0.34, v)) : 0.0;

    for (let x = 0; x < W; x += 1) {
      if (!isBody && x < mucosaEnd) continue;
      const pIdx = rowOff + x;
      const cIdx = pIdx * 4;
      const h = hBuf[pIdx];
      const cellTint = tBuf[pIdx];

      // Subtle dark scale pit + crisp crown highlight
      const shade = 0.78 + 0.34 * h + (cellTint - 0.5) * 0.10;
      let r = px[cIdx] * shade;
      let g = px[cIdx + 1] * shade;
      let b = px[cIdx + 2] * shade;

      if (dorsalMask > 0.01 && h > 0.68) {
        const hl = (h - 0.68) * 0.38 * dorsalMask;
        r = lerp(r, crestC[0] * 1.15, hl);
        g = lerp(g, crestC[1] * 1.15, hl);
        b = lerp(b, crestC[2] * 1.15, hl);
      }

      px[cIdx] = clamp(Math.round(r), 0, 255);
      px[cIdx + 1] = clamp(Math.round(g), 0, 255);
      px[cIdx + 2] = clamp(Math.round(b), 0, 255);
    }
  }
  ctx.putImageData(imgData, 0, 0);

  return configureTexture(new THREE.CanvasTexture(canvas), { srgb: true, renderer, isSoftwareGl });
}

function getOrCreateSkinTextureSet({ species = 'trex', skinId = 'floodplain_camo', skinDef, renderer, isSoftwareGl = false }) {
  const safeSpecies = species || 'trex';
  const safeSkinId = skinId || 'floodplain_camo';
  const cacheKey = `${safeSpecies}_${safeSkinId}_${isSoftwareGl ? 'sw' : 'hd'}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey);
  }

  const size = isSoftwareGl ? 512 : 2048;
  const surface = getOrBuildSpeciesSurfaceMaps(safeSpecies, size, renderer, isSoftwareGl);
  const map = buildAlbedoMap({
    species: safeSpecies,
    skinId: safeSkinId,
    skinDef,
    size,
    surface,
    renderer,
    isSoftwareGl
  });

  const texSet = {
    map,
    normalMap: surface.normalMap,
    roughnessMap: surface.roughnessMap,
    aoMap: surface.aoMap,
    clearcoatRoughnessMap: surface.clearcoatRoughnessMap
  };
  textureCache.set(cacheKey, texSet);
  return texSet;
}

function fallbackUniform(u, defaultValue) {
  return u && typeof u === 'object' && 'value' in u ? u : { value: defaultValue };
}

/**
 * Constructs a Three.js 0.180.0 MeshPhysicalMaterial with cached 2048x2048 (1024x1024 SW)
 * procedural anatomical multi-zone PBR textures and dynamic shoreline/rain wetness +
 * Night Sense Fresnel / Tapetum eye glow hooks.
 */
export function createDinoPhysicalMaterial({
  species = 'trex',
  skinId = 'floodplain_camo',
  skinDef = null,
  envUniforms = null,
  renderer = null,
  isSoftwareGl = false
} = {}) {
  const textures = getOrCreateSkinTextureSet({
    species,
    skinId,
    skinDef,
    renderer,
    isSoftwareGl: Boolean(isSoftwareGl)
  });

  const safeSkin = {
    ...(DEFAULT_SKINS[skinId] || DEFAULT_SKINS.floodplain_camo),
    ...(skinDef || {})
  };
  const isRaptor = species === 'dakotaraptor';

  const isSw = Boolean(isSoftwareGl);
  const mat = isSw
    ? new THREE.MeshStandardMaterial({
        map: textures.map,
        normalMap: textures.normalMap,
        normalScale: new THREE.Vector2(1.35, 1.35),
        roughnessMap: textures.roughnessMap,
        roughness: 0.88,
        metalness: 0.03
      })
    : new THREE.MeshPhysicalMaterial({
        map: textures.map,
        normalMap: textures.normalMap,
        normalScale: new THREE.Vector2(1.45, 1.45),
        roughnessMap: textures.roughnessMap,
        roughness: 0.90,
        metalness: 0.03,
        aoMap: textures.aoMap,
        aoMapIntensity: 0.72,
        clearcoat: 0.22,
        clearcoatRoughness: 0.42,
        clearcoatRoughnessMap: textures.clearcoatRoughnessMap,
        sheen: isRaptor ? 0.45 : 0.14,
        sheenRoughness: isRaptor ? 0.48 : 0.68,
        sheenColor: new THREE.Color(safeSkin.crest || '#9A8C74'),
        envMapIntensity: 0.92
      });

  if (isSw) {
    mat.needsUpdate = true;
    return mat;
  }

  mat.customProgramCacheKey = () => `tkc_dino_physical_v4_${species}_${isSoftwareGl ? 'sw' : 'hd'}`;

  mat.onBeforeCompile = (shader) => {
    const uWaterY = fallbackUniform(envUniforms && envUniforms.uWaterY, -1.2);
    const uWetness = fallbackUniform(envUniforms && (envUniforms.uWetness || envUniforms.uRainIntensity), 0.0);
    const uNightVision = fallbackUniform(envUniforms && (envUniforms.uNightVision || envUniforms.uNightSense), 0.0);
    const uTime = fallbackUniform(envUniforms && envUniforms.uTime, 0.0);
    const uNightRange = fallbackUniform(envUniforms && envUniforms.uNightRange, 36.0);
    const uCamPos = fallbackUniform(envUniforms && envUniforms.uCamPos, new THREE.Vector3());
    const uNightOrigin = fallbackUniform(envUniforms && (envUniforms.uNightOrigin || envUniforms.uCamPos), new THREE.Vector3());

    shader.uniforms.uWaterY = uWaterY;
    shader.uniforms.uWetness = uWetness;
    shader.uniforms.uNightVision = uNightVision;
    shader.uniforms.uTime = uTime;
    shader.uniforms.uNightRange = uNightRange;
    shader.uniforms.uCamPos = uCamPos;
    shader.uniforms.uNightOrigin = uNightOrigin;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vEvrimaUv;
        varying vec3 vEvrimaWorldPos;
        varying vec3 vEvrimaWorldNormal;`
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        #ifdef USE_UV
          vEvrimaUv = uv;
        #else
          vEvrimaUv = vec2(0.0);
        #endif`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 evWPos = vec4(transformed, 1.0);
          vec3 evWNrm = objectNormal;
          #ifdef USE_BATCHING
            evWPos = batchingMatrix * evWPos;
            evWNrm = mat3(batchingMatrix) * evWNrm;
          #endif
          #ifdef USE_INSTANCING
            evWPos = instanceMatrix * evWPos;
            evWNrm = mat3(instanceMatrix) * evWNrm;
          #endif
          evWPos = modelMatrix * evWPos;
          vEvrimaWorldPos = evWPos.xyz;
          vEvrimaWorldNormal = normalize(mat3(modelMatrix) * evWNrm);
        }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaterY;
        uniform float uWetness;
        uniform float uNightVision;
        uniform float uTime;
        uniform float uNightRange;
        uniform vec3 uCamPos;
        uniform vec3 uNightOrigin;
        varying vec2 vEvrimaUv;
        varying vec3 vEvrimaWorldPos;
        varying vec3 vEvrimaWorldNormal;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float evShoreH = vEvrimaWorldPos.y - uWaterY;
          float evShoreWet = 1.0 - smoothstep(-0.14, 0.92, evShoreH);
          float evUpFacing = clamp(0.45 + 0.55 * max(normalize(vEvrimaWorldNormal).y, 0.0), 0.0, 1.0);
          float evRainWet = clamp(uWetness, 0.0, 1.0) * evUpFacing;
          float evWet = clamp(max(evShoreWet, evRainWet), 0.0, 1.0);
          diffuseColor.rgb *= mix(1.0, 0.54, evWet);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          float evRShoreH = vEvrimaWorldPos.y - uWaterY;
          float evRShoreWet = 1.0 - smoothstep(-0.14, 0.92, evRShoreH);
          float evRUp = clamp(0.45 + 0.55 * max(normalize(vEvrimaWorldNormal).y, 0.0), 0.0, 1.0);
          float evRRain = clamp(uWetness, 0.0, 1.0) * evRUp;
          float evRWet = clamp(max(evRShoreWet, evRRain), 0.0, 1.0);
          roughnessFactor = mix(roughnessFactor, 0.14, evRWet * 0.84);
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float evCamD = distance(vEvrimaWorldPos, uCamPos);
          float evClose = 1.0 - smoothstep(3.5, 22.0, evCamD);
          if (evClose > 0.01 && vEvrimaUv.y < 0.74) {
            vec2 evMicro = vEvrimaUv * 120.0;
            float evMx = cos(evMicro.x * 3.1 + sin(evMicro.y * 2.7)) * 0.07;
            float evMy = sin(evMicro.y * 2.9 + cos(evMicro.x * 2.4)) * 0.07;
            normal = normalize(normal + vec3(evMx, evMy, 0.0) * evClose);
          }
        }`
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
        {
          float evCCShoreH = vEvrimaWorldPos.y - uWaterY;
          float evCCShoreWet = 1.0 - smoothstep(-0.14, 0.92, evCCShoreH);
          float evCCUp = clamp(0.45 + 0.55 * max(normalize(vEvrimaWorldNormal).y, 0.0), 0.0, 1.0);
          float evCCWet = clamp(max(evCCShoreWet, clamp(uWetness, 0.0, 1.0) * evCCUp), 0.0, 1.0);
          material.clearcoat = clamp(mix(material.clearcoat, 0.86, evCCWet), 0.0, 1.0);
          material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.08, evCCWet * 0.88);
        }
        #endif`
      )
      .replace(
        '#include <tonemapping_fragment>',
        `if (uNightVision > 0.01) {
          float evCamDist = distance(vEvrimaWorldPos, uNightOrigin);
          float evNightMask = 1.0 - smoothstep(uNightRange * 0.28, uNightRange, evCamDist);
          vec3 evLitNoEmissive = max(vec3(0.0), gl_FragColor.rgb - totalEmissiveRadiance);
          float evLum = dot(evLitNoEmissive, vec3(0.299, 0.587, 0.114));
          vec3 evViewDir = normalize(vViewPosition);
          float evFresnel = pow(1.0 - clamp(abs(dot(normalize(normal), evViewDir)), 0.0, 1.0), 2.35);
          vec3 evSilverAsh = vec3(evLum) * vec3(0.84, 0.90, 0.87) * (0.28 + 1.15 * evNightMask);
          evSilverAsh += vec3(0.26, 0.34, 0.30) * evFresnel * evNightMask * 1.40;
          float evTapetumDist = length((vEvrimaUv - vec2(0.35, 0.86)) / vec2(0.062, 0.070));
          float evTapetum = (1.0 - smoothstep(0.28, 0.96, evTapetumDist)) * (0.72 + 0.28 * sin(uTime * 1.8));
          evSilverAsh += vec3(0.46, 0.58, 0.32) * evTapetum * (0.52 + 0.62 * evNightMask);
          vec3 evNightFinal = evSilverAsh + totalEmissiveRadiance * (1.15 + 0.35 * evNightMask);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, evNightFinal, clamp(uNightVision, 0.0, 1.0));
        }
        #include <tonemapping_fragment>`
      );
  };

  mat.needsUpdate = true;
  return mat;
}

/**
 * Disposes all cached CanvasTexture PBR assets generated by createDinoPhysicalMaterial.
 */
export function disposeCachedDinoTextures() {
  const disposed = new Set();
  const disposeTex = (t) => {
    if (t && !disposed.has(t)) {
      disposed.add(t);
      if (typeof t.dispose === 'function') t.dispose();
    }
  };

  for (const entry of textureCache.values()) {
    if (!entry) continue;
    disposeTex(entry.map);
    disposeTex(entry.normalMap);
    disposeTex(entry.roughnessMap);
    disposeTex(entry.aoMap);
    disposeTex(entry.clearcoatRoughnessMap);
  }
  for (const entry of surfaceCache.values()) {
    if (!entry) continue;
    disposeTex(entry.normalMap);
    disposeTex(entry.roughnessMap);
    disposeTex(entry.aoMap);
    disposeTex(entry.clearcoatRoughnessMap);
  }

  textureCache.clear();
  surfaceCache.clear();
}
