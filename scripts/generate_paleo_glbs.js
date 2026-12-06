#!/usr/bin/env node
'use strict';

/**
 * Pure Node.js 20+ Procedural Paleo Skinned GLB & Meshopt Builder for Thy Kingdom Come.
 *
 * Generates continuous, welded-normal, single-mesh / single-material SkinnedMesh glTF 2.0
 * binaries in gitignored assets/build/ for:
 *   - trex, trex_lod1
 *   - dakotaraptor, dakotaraptor_lod1
 *   - triceratops, triceratops_lod1
 *
 * Each GLB includes:
 *   - Continuous anatomical spinal loft + smooth-skinned limbs, toes/claws, jaw, teeth/beak, eyes,
 *     plus species features (Dakotaraptor wing/tail/dorsal plumage + sickle claws; Triceratops
 *     concave dish frill + 11 epoccipitals + curved brow/nasal horns + hooked beak; T. rex brow/nasal bosses)
 *   - Embedded 128x128 neutral earthy PNG atlas texture (roughnessFactor: 0.84, metallicFactor: 0.02)
 *   - 26-bone skeleton matching src/config/speciesConfig.js with column-major inverseBindMatrices
 *   - All 5 morph targets (Morph_MuscleBulk, Morph_SnoutDeep, Morph_CrestHorns, Morph_Osteoderms, Morph_PrimeScars)
 *   - All 17 canonical 24 fps skeletal animation clips
 *
 * Compresses all 6 GLBs into assets/models/*.glb via scripts/compress_dino.js (--tool gltfpack).
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { runGltfpack, inspectGlbBuffer, CANONICAL_CLIPS } = require('./compress_dino');

const ROOT_DIR = path.resolve(__dirname, '..');
const BUILD_DIR = path.join(ROOT_DIR, 'assets', 'build');
const MODELS_DIR = path.join(ROOT_DIR, 'assets', 'models');

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

const MORPH_TARGET_NAMES = [
  'Morph_MuscleBulk',
  'Morph_SnoutDeep',
  'Morph_CrestHorns',
  'Morph_Osteoderms',
  'Morph_PrimeScars'
];

const BONE_NAMES = [
  'Root',       // 0
  'Pelvis',     // 1
  'Spine_01',   // 2
  'Torso',      // 3
  'Neck_01',    // 4
  'Neck_02',    // 5
  'Head',       // 6
  'Snout',      // 7
  'Jaw',        // 8
  'Frill',      // 9
  'Eye_L',      // 10
  'Eye_R',      // 11
  'Tail_01',    // 12
  'Tail_02',    // 13
  'Tail_03',    // 14
  'Tail_04',    // 15
  'Thigh_L',    // 16
  'Shin_L',     // 17
  'Foot_L',     // 18
  'Thigh_R',    // 19
  'Shin_R',     // 20
  'Foot_R',     // 21
  'Arm_L',      // 22
  'Wing_L',     // 23
  'Arm_R',      // 24
  'Wing_R'      // 25
];

const BONE_INDEX = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i]));

const BONE_PARENTS = {
  Root: null,
  Pelvis: 'Root',
  Spine_01: 'Pelvis',
  Torso: 'Spine_01',
  Neck_01: 'Spine_01',
  Neck_02: 'Neck_01',
  Head: 'Neck_02',
  Snout: 'Head',
  Jaw: 'Head',
  Frill: 'Head',
  Eye_L: 'Head',
  Eye_R: 'Head',
  Tail_01: 'Pelvis',
  Tail_02: 'Tail_01',
  Tail_03: 'Tail_02',
  Tail_04: 'Tail_03',
  Thigh_L: 'Pelvis',
  Shin_L: 'Thigh_L',
  Foot_L: 'Shin_L',
  Thigh_R: 'Pelvis',
  Shin_R: 'Thigh_R',
  Foot_R: 'Shin_R',
  Arm_L: 'Spine_01',
  Wing_L: 'Arm_L',
  Arm_R: 'Spine_01',
  Wing_R: 'Arm_R'
};

// ---------------------------------------------------------------------------
// Math & Vector Helpers
// ---------------------------------------------------------------------------

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function v3(x = 0, y = 0, z = 0) {
  return [x, y, z];
}

function add3(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function sub3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function scale3(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function len3(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

function norm3(a) {
  const l = len3(a);
  return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
}

function eulerXYZToQuat(rx, ry, rz) {
  const cx = Math.cos(rx * 0.5);
  const sx = Math.sin(rx * 0.5);
  const cy = Math.cos(ry * 0.5);
  const sy = Math.sin(ry * 0.5);
  const cz = Math.cos(rz * 0.5);
  const sz = Math.sin(rz * 0.5);

  const qx = sx * cy * cz + cx * sy * sz;
  const qy = cx * sy * cz - sx * cy * sz;
  const qz = cx * cy * sz + sx * sy * cz;
  const qw = cx * cy * cz - sx * sy * sz;
  const l = Math.hypot(qx, qy, qz, qw) || 1;
  return [qx / l, qy / l, qz / l, qw / l];
}

function catmullRom1D(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function sampleKeyframes(keys, s) {
  if (s <= keys[0].s) return keys[0];
  if (s >= keys[keys.length - 1].s) return keys[keys.length - 1];

  let seg = 0;
  for (let i = 0; i < keys.length - 1; i += 1) {
    if (s >= keys[i].s && s <= keys[i + 1].s) {
      seg = i;
      break;
    }
  }
  const k0 = keys[Math.max(0, seg - 1)];
  const k1 = keys[seg];
  const k2 = keys[seg + 1];
  const k3 = keys[Math.min(keys.length - 1, seg + 2)];
  const span = Math.max(1e-6, k2.s - k1.s);
  const t = clamp((s - k1.s) / span, 0, 1);

  const out = { s };
  for (const prop of Object.keys(k1)) {
    if (prop === 's') continue;
    const v0 = k0[prop] ?? k1[prop];
    const v1 = k1[prop];
    const v2 = k2[prop];
    const v3 = k3[prop] ?? k2[prop];
    if (typeof v1 === 'number') {
      const val = catmullRom1D(v0, v1, v2, v3, t);
      // Prevent Catmull-Rom overshoot below tiny positive radii
      out[prop] = (prop.startsWith('r') || prop.startsWith('w') || prop.startsWith('h'))
        ? Math.max(0.002, val)
        : val;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Deterministic 128x128 Neutral Earthy Paleo PNG Atlas Encoder (Pure Node zlib)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function hash2D(ix, iy, seed = 1337) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x, y, seed = 1337) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
}

function buildNeutralAtlasPng(speciesId) {
  const W = 128;
  const H = 128;
  const rgba = Buffer.alloc(W * H * 4);

  const palettes = {
    trex: { dorsal: [68, 74, 52], flank: [108, 115, 84], belly: [206, 195, 166], crest: [166, 122, 60] },
    dakotaraptor: { dorsal: [72, 54, 40], flank: [142, 102, 68], belly: [214, 198, 170], crest: [184, 90, 50] },
    triceratops: { dorsal: [74, 82, 82], flank: [110, 119, 120], belly: [199, 201, 190], crest: [148, 67, 72] }
  };
  const pal = palettes[speciesId] || palettes.trex;
  const seed = speciesId.charCodeAt(0) * 97 + speciesId.length * 31;

  for (let y = 0; y < H; y += 1) {
    const v = (y + 0.5) / H;
    for (let x = 0; x < W; x += 1) {
      const u = (x + 0.5) / W;
      const idx = (y * W + x) * 4;

      const grit = valueNoise2D(u * 26, v * 26, seed) * 0.5 + valueNoise2D(u * 54, v * 54, seed + 17) * 0.5;
      const scaleBump = (grit - 0.5) * 26;

      let r, g, b;

      if (v <= 0.74) {
        // Body countershaded skin: v=0.04 dorsal -> v=0.38 flank -> v=0.72 belly
        const tDorsal = smoothstep(0.04, 0.24, v);
        const tBelly = smoothstep(0.46, 0.70, v);
        const stripeWave = 0.5 + 0.5 * Math.sin(u * Math.PI * 18 + valueNoise2D(u * 8, v * 8, seed) * 3.0);
        const stripeMask = (1 - tBelly) * smoothstep(0.55, 0.9, stripeWave) * 0.35;

        r = lerp(lerp(pal.dorsal[0], pal.flank[0], tDorsal), pal.belly[0], tBelly);
        g = lerp(lerp(pal.dorsal[1], pal.flank[1], tDorsal), pal.belly[1], tBelly);
        b = lerp(lerp(pal.dorsal[2], pal.flank[2], tDorsal), pal.belly[2], tBelly);

        r = lerp(r, pal.dorsal[0] * 0.65, stripeMask) + scaleBump;
        g = lerp(g, pal.dorsal[1] * 0.65, stripeMask) + scaleBump;
        b = lerp(b, pal.dorsal[2] * 0.65, stripeMask) + scaleBump;
      } else if (u <= 0.24) {
        // Keratin horns, claws, teeth, beak (u in [0.02,0.22], v in [0.76,0.96])
        const tipGrad = smoothstep(0.04, 0.22, u);
        const ridge = Math.sin(u * 95 + grit * 2.5) * 10;
        r = lerp(204, 72, tipGrad * 0.75) + ridge;
        g = lerp(192, 62, tipGrad * 0.75) + ridge;
        b = lerp(162, 50, tipGrad * 0.75) + ridge;
      } else if (u <= 0.46) {
        // Eye socket / iris / pupil region (u in [0.26,0.44], v in [0.76,0.96])
        const cx = 0.35;
        const cy = 0.86;
        const dx = (u - cx) / 0.065;
        const dy = (v - cy) / 0.075;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.92) {
          // Dark orbital socket surround
          r = 22; g = 19; b = 16;
        } else {
          // Amber-gold iris + vertical or round dark pupil
          const isSlit = speciesId !== 'triceratops';
          const pupilDist = isSlit ? Math.hypot(dx * 3.1, dy * 1.15) : dist * 2.3;
          if (pupilDist < 0.42) {
            r = 8; g = 8; b = 9;
          } else {
            const irisShade = 1.0 - dist * 0.32 + (grit - 0.5) * 0.25;
            r = 178 * irisShade;
            g = 128 * irisShade;
            b = 44 * irisShade;
          }
        }
      } else {
        // Feather / frill crest region (u in [0.48,0.96], v in [0.76,0.96])
        const barb = 0.5 + 0.5 * Math.sin(u * 140 + v * 35);
        const band = smoothstep(0.76, 0.95, v);
        r = lerp(pal.crest[0], pal.dorsal[0], band * 0.55) + (barb - 0.5) * 24 + scaleBump * 0.5;
        g = lerp(pal.crest[1], pal.dorsal[1], band * 0.55) + (barb - 0.5) * 20 + scaleBump * 0.5;
        b = lerp(pal.crest[2], pal.dorsal[2], band * 0.55) + (barb - 0.5) * 16 + scaleBump * 0.5;
      }

      rgba[idx] = clamp(Math.round(r), 0, 255);
      rgba[idx + 1] = clamp(Math.round(g), 0, 255);
      rgba[idx + 2] = clamp(Math.round(b), 0, 255);
      rgba[idx + 3] = 255;
    }
  }

  const rawRows = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y += 1) {
    const rowOff = y * (1 + W * 4);
    rawRows[rowOff] = 0; // filter None
    rgba.copy(rawRows, rowOff + 1, y * W * 4, (y + 1) * W * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', zlib.deflateSync(rawRows, { level: 9 })),
    makePngChunk('IEND', Buffer.alloc(0))
  ]);
}

// ---------------------------------------------------------------------------
// Unified Welded-Normal Skinned Mesh Builder
// ---------------------------------------------------------------------------

function normalizeBoneWeights(pairs) {
  const merged = new Map();
  for (const [bName, w] of pairs) {
    if (w <= 1e-6) continue;
    const jIdx = BONE_INDEX[bName];
    if (jIdx === undefined) throw new Error(`Unknown bone name: ${bName}`);
    merged.set(jIdx, (merged.get(jIdx) || 0) + w);
  }
  const sorted = [...merged.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  let sum = 0;
  for (const [, w] of sorted) sum += w;
  if (sum <= 1e-8) {
    return { joints: [0, 0, 0, 0], weights: [1, 0, 0, 0] };
  }
  const joints = [0, 0, 0, 0];
  const weights = [0, 0, 0, 0];
  for (let i = 0; i < sorted.length; i += 1) {
    joints[i] = sorted[i][0];
    weights[i] = sorted[i][1] / sum;
  }
  return { joints, weights };
}

class MeshBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.joints = [];
    this.weights = [];
    this.indices = [];
    this.meta = [];
  }

  get vertexCount() {
    return this.meta.length;
  }

  get triangleCount() {
    return this.indices.length / 3;
  }

  addVertex(pos, uv, bonePairs, meta = {}) {
    const idx = this.meta.length;
    const bw = normalizeBoneWeights(bonePairs);
    this.positions.push(pos[0], pos[1], pos[2]);
    this.normals.push(0, 0, 0);
    this.uvs.push(uv[0], uv[1]);
    this.joints.push(bw.joints[0], bw.joints[1], bw.joints[2], bw.joints[3]);
    this.weights.push(bw.weights[0], bw.weights[1], bw.weights[2], bw.weights[3]);
    this.meta.push({
      part: meta.part || 'body',
      s: meta.s ?? 0,
      theta: meta.theta ?? 0,
      side: meta.side ?? 0,
      center: meta.center || pos,
      hornT: meta.hornT ?? 0,
      dorsal: meta.dorsal ?? 0
    });
    return idx;
  }

  getPos(i) {
    const k = i * 3;
    return [this.positions[k], this.positions[k + 1], this.positions[k + 2]];
  }

  /**
   * Accumulate smooth area-weighted vertex normals strictly across a welded component's
   * triangle range [startTriIdx .. endTriIdx) and vertex range [startVertIdx .. endVertIdx).
   */
  computeSmoothNormalsForComponent(startVert, endVert, startIndexOffset, endIndexOffset) {
    for (let i = startIndexOffset; i < endIndexOffset; i += 3) {
      const i0 = this.indices[i];
      const i1 = this.indices[i + 1];
      const i2 = this.indices[i + 2];
      const p0 = this.getPos(i0);
      const p1 = this.getPos(i1);
      const p2 = this.getPos(i2);
      const fn = cross3(sub3(p1, p0), sub3(p2, p0));
      for (const vi of [i0, i1, i2]) {
        const k = vi * 3;
        this.normals[k] += fn[0];
        this.normals[k + 1] += fn[1];
        this.normals[k + 2] += fn[2];
      }
    }
    for (let v = startVert; v < endVert; v += 1) {
      const k = v * 3;
      const nx = this.normals[k];
      const ny = this.normals[k + 1];
      const nz = this.normals[k + 2];
      const l = Math.hypot(nx, ny, nz);
      if (l > 1e-8) {
        this.normals[k] = nx / l;
        this.normals[k + 1] = ny / l;
        this.normals[k + 2] = nz / l;
      } else {
        this.normals[k] = 0;
        this.normals[k + 1] = 1;
        this.normals[k + 2] = 0;
      }
    }
  }

  /**
   * Add a continuous welded loft through an ordered sequence of rings.
   * Each ring: { center: [x,y,z], points: [[x,y,z]...], u, vAt(j), weightsAt(j), metaAt(j) }
   * Automatically handles start/end rounded dome poles (zero open holes or flat cylinder end-caps!)
   * and verifies outward CCW triangle winding against ring center.
   */
  addContinuousLoft(rings, options = {}) {
    const closeStartPole = options.closeStartPole !== false;
    const closeEndPole = options.closeEndPole !== false;
    const radialCount = rings[0].points.length;

    const startVert = this.vertexCount;
    const startIdxOff = this.indices.length;

    let startPoleIdx = -1;
    if (closeStartPole && options.startPole) {
      const sp = options.startPole;
      startPoleIdx = this.addVertex(sp.pos, sp.uv, sp.weights, sp.meta);
    }

    const ringVertIndices = [];
    for (let r = 0; r < rings.length; r += 1) {
      const ring = rings[r];
      const verts = [];
      for (let j = 0; j < radialCount; j += 1) {
        const pt = ring.points[j];
        const uv = ring.uvs[j];
        const w = ring.weights[j];
        const m = ring.metas[j];
        verts.push(this.addVertex(pt, uv, w, m));
      }
      ringVertIndices.push(verts);
    }

    let endPoleIdx = -1;
    if (closeEndPole && options.endPole) {
      const ep = options.endPole;
      endPoleIdx = this.addVertex(ep.pos, ep.uv, ep.weights, ep.meta);
    }

    // Determine winding direction on first mid-loft quad so face normals point outward from center
    let flipWinding = false;
    if (rings.length >= 2) {
      const midR = Math.floor((rings.length - 1) * 0.5);
      const a = ringVertIndices[midR][0];
      const b = ringVertIndices[midR + 1][0];
      const c = ringVertIndices[midR + 1][1 % radialCount];
      const pa = this.getPos(a);
      const pb = this.getPos(b);
      const pc = this.getPos(c);
      const fn = cross3(sub3(pb, pa), sub3(pc, pa));
      const avg = scale3(add3(add3(pa, pb), pc), 1 / 3);
      const outDir = sub3(avg, rings[midR].center);
      if (dot3(fn, outDir) < 0) flipWinding = true;
    }

    const pushTri = (a, b, c) => {
      if (flipWinding) {
        this.indices.push(a, c, b);
      } else {
        this.indices.push(a, b, c);
      }
    };

    if (startPoleIdx !== -1) {
      const r0 = ringVertIndices[0];
      for (let j = 0; j < radialCount; j += 1) {
        const jNext = (j + 1) % radialCount;
        // Outward check relative to startPole vs ring[0]
        pushTri(startPoleIdx, r0[jNext], r0[j]);
      }
    }

    for (let r = 0; r < rings.length - 1; r += 1) {
      const cur = ringVertIndices[r];
      const nxt = ringVertIndices[r + 1];
      for (let j = 0; j < radialCount; j += 1) {
        const jNext = (j + 1) % radialCount;
        const a = cur[j];
        const b = nxt[j];
        const c = nxt[jNext];
        const d = cur[jNext];
        pushTri(a, b, c);
        pushTri(a, c, d);
      }
    }

    if (endPoleIdx !== -1) {
      const rLast = ringVertIndices[ringVertIndices.length - 1];
      for (let j = 0; j < radialCount; j += 1) {
        const jNext = (j + 1) % radialCount;
        pushTri(endPoleIdx, rLast[j], rLast[jNext]);
      }
    }

    this.computeSmoothNormalsForComponent(startVert, this.vertexCount, startIdxOff, this.indices.length);
  }

  /**
   * Add a smooth sculpted 3D double-sided blade/feather/hornlet/crest welded along a spine.
   * Uses 4-point diamond/airfoil cross-section rings with welded tip and base.
   */
  addSculptedBlade(stations, uvRegion, weightsFn, partTag, side = 0) {
    // stations: [{ center, widthVec, thickVec, widthScale, thickScale, s }]
    const rings = [];
    for (let i = 0; i < stations.length; i += 1) {
      const st = stations[i];
      const w = scale3(st.widthVec, st.widthScale);
      const t = scale3(st.thickVec, st.thickScale);
      const pts = [
        add3(st.center, t),
        add3(st.center, w),
        sub3(st.center, t),
        sub3(st.center, w)
      ];
      const uMid = lerp(uvRegion.u0, uvRegion.u1, st.s);
      const vTop = uvRegion.v0;
      const vEdge = (uvRegion.v0 + uvRegion.v1) * 0.5;
      const vBot = uvRegion.v1;
      const uvs = [
        [uMid, vTop],
        [uMid, vEdge],
        [uMid, vBot],
        [uMid, vEdge]
      ];
      const bw = weightsFn(st);
      rings.push({
        center: st.center,
        points: pts,
        uvs,
        weights: [bw, bw, bw, bw],
        metas: [0, 1, 2, 3].map((k) => ({
          part: partTag,
          s: st.s,
          theta: k * Math.PI * 0.5,
          side,
          center: st.center,
          hornT: st.hornT ?? st.s,
          dorsal: st.dorsal ?? 0
        }))
      });
    }

    const first = stations[0];
    const last = stations[stations.length - 1];
    const startDir = stations.length > 1 ? norm3(sub3(stations[1].center, first.center)) : [0, 0, 1];
    const endDir = stations.length > 1 ? norm3(sub3(last.center, stations[stations.length - 2].center)) : [0, 0, 1];
    const startW = weightsFn(first);
    const endW = weightsFn(last);

    this.addContinuousLoft(rings, {
      startPole: {
        pos: sub3(first.center, scale3(startDir, 0.01)),
        uv: [uvRegion.u0, (uvRegion.v0 + uvRegion.v1) * 0.5],
        weights: startW,
        meta: { part: partTag, s: 0, side, center: first.center, hornT: first.hornT ?? 0 }
      },
      endPole: {
        pos: add3(last.center, scale3(endDir, 0.03)),
        uv: [uvRegion.u1, (uvRegion.v0 + uvRegion.v1) * 0.5],
        weights: endW,
        meta: { part: partTag, s: 1, side, center: last.center, hornT: last.hornT ?? 1 }
      }
    });
  }

  /**
   * Add a cambered 6-point airfoil feather card with raised central rachis and sharp tapered vane edges.
   */
  addSculptedAirfoil(stations, uvRegion, weightsFn, partTag, side = 0) {
    const rings = [];
    for (let i = 0; i < stations.length; i += 1) {
      const st = stations[i];
      const w = scale3(st.widthVec, st.widthScale);
      const t = scale3(st.thickVec, st.thickScale);
      const pts = [
        add3(st.center, scale3(t, 1.35)),
        add3(add3(st.center, scale3(w, 0.55)), scale3(t, 0.42)),
        add3(st.center, w),
        sub3(st.center, scale3(t, 0.52)),
        sub3(st.center, w),
        add3(sub3(st.center, scale3(w, 0.55)), scale3(t, 0.42))
      ];
      const uMid = lerp(uvRegion.u0, uvRegion.u1, st.s);
      const v0 = uvRegion.v0;
      const v1 = lerp(uvRegion.v0, uvRegion.v1, 0.28);
      const v2 = lerp(uvRegion.v0, uvRegion.v1, 0.50);
      const v3 = uvRegion.v1;
      const uvs = [
        [uMid, v0],
        [uMid, v1],
        [uMid, v2],
        [uMid, v3],
        [uMid, v2],
        [uMid, v1]
      ];
      const bw = weightsFn(st);
      rings.push({
        center: st.center,
        points: pts,
        uvs,
        weights: Array(6).fill(bw),
        metas: [0, 1, 2, 3, 4, 5].map((k) => ({
          part: partTag,
          s: st.s,
          theta: (k / 6) * Math.PI * 2,
          side,
          center: st.center,
          hornT: st.hornT ?? st.s,
          dorsal: st.dorsal ?? 0
        }))
      });
    }

    const first = stations[0];
    const last = stations[stations.length - 1];
    const startDir = stations.length > 1 ? norm3(sub3(stations[1].center, first.center)) : [0, 0, 1];
    const endDir = stations.length > 1 ? norm3(sub3(last.center, stations[stations.length - 2].center)) : [0, 0, 1];
    this.addContinuousLoft(rings, {
      startPole: {
        pos: sub3(first.center, scale3(startDir, 0.008)),
        uv: [uvRegion.u0, (uvRegion.v0 + uvRegion.v1) * 0.5],
        weights: weightsFn(first),
        meta: { part: partTag, s: 0, side, center: first.center, hornT: first.hornT ?? 0 }
      },
      endPole: {
        pos: add3(last.center, scale3(endDir, 0.024)),
        uv: [uvRegion.u1, (uvRegion.v0 + uvRegion.v1) * 0.5],
        weights: weightsFn(last),
        meta: { part: partTag, s: 1, side, center: last.center, hornT: last.hornT ?? 1 }
      }
    });
  }

  /**
   * Add a smooth welded variable-segment sculpted cone/horn/tooth/scute loft.
   * stations: [{ center, rx, ry, s, hornT, dorsal }]
   */
  addSculptedCone(stations, uvRegion, weightsFn, partTag, side = 0, radialSegs = 8, shapeFn = null) {
    const rings = [];
    for (let i = 0; i < stations.length; i += 1) {
      const st = stations[i];
      const prev = stations[Math.max(0, i - 1)].center;
      const next = stations[Math.min(stations.length - 1, i + 1)].center;
      const tang = norm3(sub3(next, prev));
      const fallbackAxis = Math.abs(dot3(tang, [1, 0, 0])) > 0.88 ? [0, 1, 0] : [1, 0, 0];
      const refAxis = st.refAxis || fallbackAxis;
      const b2 = norm3(cross3(tang, refAxis));
      const b1 = norm3(cross3(b2, tang));

      const pts = [];
      const uvs = [];
      const weights = [];
      const metas = [];
      const bw = weightsFn(st);
      const u = lerp(uvRegion.u0, uvRegion.u1, st.s);

      for (let j = 0; j < radialSegs; j += 1) {
        const a = (j / radialSegs) * Math.PI * 2;
        const mod = shapeFn ? shapeFn(a, st) : 1.0;
        const lx = Math.sin(a) * st.rx * mod;
        const ly = Math.cos(a) * st.ry * mod;
        const pt = add3(st.center, add3(scale3(b1, lx), scale3(b2, ly)));
        const v = lerp(uvRegion.v0, uvRegion.v1, 0.5 + 0.5 * Math.cos(a));
        pts.push(pt);
        uvs.push([u, v]);
        weights.push(bw);
        metas.push({
          part: partTag,
          s: st.s,
          theta: a,
          side,
          center: st.center,
          hornT: st.hornT ?? st.s,
          dorsal: st.dorsal ?? 0
        });
      }
      rings.push({ center: st.center, points: pts, uvs, weights, metas });
    }

    const first = stations[0];
    const last = stations[stations.length - 1];
    const startDir = stations.length > 1 ? norm3(sub3(stations[1].center, first.center)) : [0, 1, 0];
    const endDir = stations.length > 1 ? norm3(sub3(last.center, stations[stations.length - 2].center)) : [0, 1, 0];
    const endTipOffset = last.tipExtend !== undefined ? last.tipExtend : 0.015;

    this.addContinuousLoft(rings, {
      startPole: {
        pos: sub3(first.center, scale3(startDir, first.baseExtend !== undefined ? first.baseExtend : 0.012)),
        uv: [uvRegion.u0, (uvRegion.v0 + uvRegion.v1) * 0.5],
        weights: weightsFn(first),
        meta: { part: partTag, s: 0, side, center: first.center, hornT: first.hornT ?? 0 }
      },
      endPole: {
        pos: add3(last.center, scale3(endDir, endTipOffset)),
        uv: [uvRegion.u1, (uvRegion.v0 + uvRegion.v1) * 0.5],
        weights: weightsFn(last),
        meta: { part: partTag, s: 1, side, center: last.center, hornT: last.hornT ?? 1 }
      }
    });
  }

  /**
   * Add a smooth welded UV-sphere (used for eye corneas/eyeballs with iris-mapped front hemisphere).
   */
  addEyeSphere(center, radius, side, boneName, isTriceratops = false, rings = 8, segs = 12) {
    const startVert = this.vertexCount;
    const startIdxOff = this.indices.length;

    const topIdx = this.addVertex(
      [center[0], center[1] + radius, center[2]],
      [0.27, 0.77],
      [[boneName, 1.0]],
      { part: 'eyeBall', side, center }
    );

    const latRings = [];
    for (let r = 1; r < rings; r += 1) {
      const phi = (r / rings) * Math.PI;
      const y = Math.cos(phi);
      const sinPhi = Math.sin(phi);
      const row = [];
      for (let s = 0; s < segs; s += 1) {
        const theta = (s / segs) * Math.PI * 2;
        const nx = Math.cos(theta) * sinPhi;
        const nz = Math.sin(theta) * sinPhi;
        const ny = y;
        const pos = [
          center[0] + nx * radius * 0.88,
          center[1] + ny * radius,
          center[2] + nz * radius
        ];
        // Map outward lateral face (nx * side > 0) cleanly onto centered iris+pupil in [0.26,0.44]x[0.76,0.96]
        const facingOut = nx * side;
        let u = 0.27;
        let v = 0.77;
        if (facingOut > 0.15) {
          const du = clamp((nz * side) * 0.085, -0.075, 0.075);
          const dv = clamp(-ny * 0.085, -0.085, 0.085);
          u = 0.35 + du * (isTriceratops ? 0.9 : 1.0);
          v = 0.86 + dv;
        }
        row.push(this.addVertex(pos, [u, v], [[boneName, 1.0]], { part: 'eyeBall', side, center }));
      }
      latRings.push(row);
    }

    const botIdx = this.addVertex(
      [center[0], center[1] - radius, center[2]],
      [0.27, 0.77],
      [[boneName, 1.0]],
      { part: 'eyeBall', side, center }
    );

    const pushOut = (a, b, c) => {
      const pa = this.getPos(a);
      const pb = this.getPos(b);
      const pc = this.getPos(c);
      const fn = cross3(sub3(pb, pa), sub3(pc, pa));
      const avg = scale3(add3(add3(pa, pb), pc), 1 / 3);
      if (dot3(fn, sub3(avg, center)) < 0) {
        this.indices.push(a, c, b);
      } else {
        this.indices.push(a, b, c);
      }
    };

    for (let s = 0; s < segs; s += 1) {
      const sn = (s + 1) % segs;
      pushOut(topIdx, latRings[0][sn], latRings[0][s]);
    }
    for (let r = 0; r < latRings.length - 1; r += 1) {
      for (let s = 0; s < segs; s += 1) {
        const sn = (s + 1) % segs;
        pushOut(latRings[r][s], latRings[r + 1][s], latRings[r + 1][sn]);
        pushOut(latRings[r][s], latRings[r + 1][sn], latRings[r][sn]);
      }
    }
    const lastR = latRings[latRings.length - 1];
    for (let s = 0; s < segs; s += 1) {
      const sn = (s + 1) % segs;
      pushOut(botIdx, lastR[s], lastR[sn]);
    }

    this.computeSmoothNormalsForComponent(startVert, this.vertexCount, startIdxOff, this.indices.length);
  }
}

// ---------------------------------------------------------------------------
// Species Anatomy Specs & Procedural Loft Builders
// ---------------------------------------------------------------------------

const UV_TEETH = { u0: 0.015, u1: 0.075, v0: 0.77, v1: 0.95 };
const UV_KERATIN = { u0: 0.095, u1: 0.225, v0: 0.77, v1: 0.95 };
const UV_EYE_DARK = [0.26, 0.77];
const UV_MUCOSA = { u0: 0.468, u1: 0.532, v0: 0.77, v1: 0.95 };
const UV_CREST = { u0: 0.555, u1: 0.960, v0: 0.77, v1: 0.95 };

function computeSpineWeights(species, z, y) {
  if (species === 'trex') {
    if (z < -4.2) return [['Tail_04', 0.78], ['Tail_03', 0.22]];
    if (z < -3.0) {
      const t = smoothstep(-4.2, -3.0, z);
      return [['Tail_04', 1 - t], ['Tail_03', t]];
    }
    if (z < -1.8) {
      const t = smoothstep(-3.0, -1.8, z);
      return [['Tail_03', 1 - t], ['Tail_02', t]];
    }
    if (z < -0.75) {
      const t = smoothstep(-1.8, -0.75, z);
      return [['Tail_02', 1 - t], ['Tail_01', t]];
    }
    if (z < 0.05) {
      const t = smoothstep(-0.75, 0.05, z);
      return [['Tail_01', (1 - t) * 0.75], ['Pelvis', 0.25 + t * 0.75]];
    }
    if (z < 0.80) {
      const t = smoothstep(0.05, 0.80, z);
      return [['Pelvis', 1 - t * 0.75], ['Spine_01', t * 0.65], ['Torso', t * 0.10]];
    }
    if (z < 2.05) {
      const t = smoothstep(0.80, 2.05, z);
      const ribBell = Math.sin(t * Math.PI);
      const torsoW = 0.65 * ribBell;
      const spineW = (1 - torsoW) * (1 - t * 0.45);
      const neckW = (1 - torsoW) * (t * 0.45);
      return [['Torso', torsoW], ['Spine_01', spineW], ['Neck_01', neckW]];
    }
    if (z < 2.75) {
      const t = smoothstep(2.05, 2.75, z);
      return [['Spine_01', (1 - t) * 0.25], ['Neck_01', 0.75 - t * 0.25], ['Neck_02', t * 0.50]];
    }
    if (z < 3.45) {
      const t = smoothstep(2.75, 3.45, z);
      return [['Neck_01', (1 - t) * 0.4], ['Neck_02', 0.6 - t * 0.3], ['Head', t * 0.7]];
    }
    if (z < 4.05) {
      const t = smoothstep(3.45, 4.05, z);
      return [['Neck_02', (1 - t) * 0.22], ['Head', 0.78 - t * 0.48], ['Snout', t * 0.70]];
    }
    const t = smoothstep(4.05, 4.75, z);
    return [['Head', (1 - t) * 0.25], ['Snout', 0.75 + t * 0.25]];
  }

  if (species === 'dakotaraptor') {
    if (z < -2.35) return [['Tail_04', 0.82], ['Tail_03', 0.18]];
    if (z < -1.70) {
      const t = smoothstep(-2.35, -1.70, z);
      return [['Tail_04', 1 - t], ['Tail_03', t]];
    }
    if (z < -1.05) {
      const t = smoothstep(-1.70, -1.05, z);
      return [['Tail_03', 1 - t], ['Tail_02', t]];
    }
    if (z < -0.45) {
      const t = smoothstep(-1.05, -0.45, z);
      return [['Tail_02', 1 - t], ['Tail_01', t]];
    }
    if (z < 0.02) {
      const t = smoothstep(-0.45, 0.02, z);
      return [['Tail_01', (1 - t) * 0.72], ['Pelvis', 0.28 + t * 0.72]];
    }
    if (z < 0.42) {
      const t = smoothstep(0.02, 0.42, z);
      return [['Pelvis', 1 - t * 0.72], ['Spine_01', t * 0.62], ['Torso', t * 0.10]];
    }
    if (z < 1.02) {
      const t = smoothstep(0.42, 1.02, z);
      const ribBell = Math.sin(t * Math.PI);
      const torsoW = 0.60 * ribBell;
      return [['Torso', torsoW], ['Spine_01', (1 - torsoW) * (1 - t * 0.42)], ['Neck_01', (1 - torsoW) * t * 0.42]];
    }
    if (z < 1.38) {
      const t = smoothstep(1.02, 1.38, z);
      return [['Neck_01', 1 - t * 0.6], ['Neck_02', t * 0.6]];
    }
    if (z < 1.72) {
      const t = smoothstep(1.38, 1.72, z);
      return [['Neck_02', 1 - t * 0.75], ['Head', t * 0.75]];
    }
    if (z < 2.02) {
      const t = smoothstep(1.72, 2.02, z);
      return [['Head', 1 - t * 0.72], ['Snout', t * 0.72]];
    }
    return [['Snout', 0.90], ['Head', 0.10]];
  }

  // Triceratops
  if (z < -3.85) return [['Tail_04', 0.80], ['Tail_03', 0.20]];
  if (z < -3.15) {
    const t = smoothstep(-3.85, -3.15, z);
    return [['Tail_04', 1 - t], ['Tail_03', t]];
  }
  if (z < -2.40) {
    const t = smoothstep(-3.15, -2.40, z);
    return [['Tail_03', 1 - t], ['Tail_02', t]];
  }
  if (z < -1.55) {
    const t = smoothstep(-2.40, -1.55, z);
    return [['Tail_02', 1 - t], ['Tail_01', t]];
  }
  if (z < -0.75) {
    const t = smoothstep(-1.55, -0.75, z);
    return [['Tail_01', (1 - t) * 0.72], ['Pelvis', 0.28 + t * 0.72]];
  }
  if (z < -0.05) {
    const t = smoothstep(-0.75, -0.05, z);
    return [['Pelvis', 1 - t * 0.70], ['Spine_01', t * 0.55], ['Torso', t * 0.15]];
  }
  if (z < 1.48) {
    const t = smoothstep(-0.05, 1.48, z);
    const ribBell = Math.sin(t * Math.PI);
    const torsoW = 0.64 * ribBell;
    return [['Torso', torsoW], ['Spine_01', (1 - torsoW) * (1 - t * 0.35)], ['Neck_01', (1 - torsoW) * t * 0.35]];
  }
  if (z < 2.05) {
    const t = smoothstep(1.48, 2.05, z);
    return [['Neck_01', 1 - t * 0.65], ['Neck_02', t * 0.65]];
  }
  if (z < 2.65) {
    const t = smoothstep(2.05, 2.65, z);
    return [['Neck_02', 1 - t * 0.80], ['Head', t * 0.80]];
  }
  if (z < 3.45) {
    const t = smoothstep(2.65, 3.45, z);
    return [['Head', 1 - t * 0.68], ['Snout', t * 0.68]];
  }
  return [['Snout', 0.92], ['Head', 0.08]];
}

function getSpeciesConfig(speciesId, isLod1) {
  if (speciesId === 'trex') {
    return {
      id: 'trex',
      tier: isLod1 ? 'lod1' : 'adult',
      isLod1,
      spineStations: isLod1 ? 40 : 116,
      ringSegs: isLod1 ? 14 : 26,
      bones: {
        Root: [0, 0, 0],
        Pelvis: [0, 3.05, -0.35],
        Spine_01: [0, 3.16, 0.55],
        Torso: [0, 3.10, 1.35],
        Neck_01: [0, 3.24, 2.25],
        Neck_02: [0, 3.55, 2.95],
        Head: [0, 3.82, 3.50],
        Snout: [0, 3.82, 4.15],
        Jaw: [0, 3.60, 3.62],
        Frill: [0, 4.02, 3.35],
        Eye_L: [0.41, 3.98, 3.92],
        Eye_R: [-0.41, 3.98, 3.92],
        Tail_01: [0, 3.06, -1.35],
        Tail_02: [0, 2.95, -2.55],
        Tail_03: [0, 2.86, -3.75],
        Tail_04: [0, 2.82, -4.85],
        Thigh_L: [0.64, 2.96, -0.30],
        Shin_L: [0.64, 1.70, 0.08],
        Foot_L: [0.64, 0.42, -0.25],
        Thigh_R: [-0.64, 2.96, -0.30],
        Shin_R: [-0.64, 1.70, 0.08],
        Foot_R: [-0.64, 0.42, -0.25],
        Arm_L: [0.58, 2.58, 1.92],
        Wing_L: [0.54, 2.15, 2.24],
        Arm_R: [-0.58, 2.58, 1.92],
        Wing_R: [-0.54, 2.15, 2.24]
      },
      // Tail tip -> Tail -> Pelvis -> Waist -> Torso -> Neck -> Head -> Snout tip
      spineKeys: [
        { s: 0.00, y: 2.80, z: -5.56, rx: 0.05, rTop: 0.07, rBot: 0.06, ridge: 0.015 },
        { s: 0.08, y: 2.83, z: -4.75, rx: 0.13, rTop: 0.16, rBot: 0.14, ridge: 0.03 },
        { s: 0.17, y: 2.88, z: -3.70, rx: 0.23, rTop: 0.28, rBot: 0.25, ridge: 0.045 },
        { s: 0.26, y: 2.96, z: -2.45, rx: 0.35, rTop: 0.44, rBot: 0.40, ridge: 0.06 },
        { s: 0.34, y: 3.06, z: -1.30, rx: 0.52, rTop: 0.62, rBot: 0.56, ridge: 0.075 },
        { s: 0.42, y: 3.12, z: -0.35, rx: 0.68, rTop: 0.72, rBot: 0.66, ridge: 0.09 }, // Pelvis/hips
        { s: 0.49, y: 3.16, z: 0.42, rx: 0.58, rTop: 0.64, rBot: 0.56, ridge: 0.075 },  // Lumbar waist tuck
        { s: 0.58, y: 3.10, z: 1.35, rx: 0.76, rTop: 0.76, rBot: 0.88, ridge: 0.09 },  // Deep ribcage
        { s: 0.66, y: 3.18, z: 2.15, rx: 0.62, rTop: 0.66, rBot: 0.72, ridge: 0.075 },  // Pectoral collar
        { s: 0.73, y: 3.44, z: 2.75, rx: 0.44, rTop: 0.48, rBot: 0.46, ridge: 0.06 },  // Lower neck S-curve
        { s: 0.79, y: 3.74, z: 3.22, rx: 0.40, rTop: 0.42, rBot: 0.38, ridge: 0.045 },  // Upper neck
        { s: 0.84, y: 3.88, z: 3.62, rx: 0.47, rTop: 0.46, rBot: 0.30, ridge: 0.045 },  // Temporal cheek cranium
        { s: 0.89, y: 3.86, z: 4.02, rx: 0.36, rTop: 0.41, rBot: 0.25, ridge: 0.058 },  // Orbit / brow
        { s: 0.95, y: 3.80, z: 4.55, rx: 0.28, rTop: 0.34, rBot: 0.21, ridge: 0.052 },  // Deep rugose maxilla snout
        { s: 1.00, y: 3.76, z: 4.98, rx: 0.19, rTop: 0.22, rBot: 0.14, ridge: 0.015 }   // Premaxilla snout tip
      ]
    };
  }

  if (speciesId === 'dakotaraptor') {
    return {
      id: 'dakotaraptor',
      tier: isLod1 ? 'lod1' : 'juvenile',
      isLod1,
      spineStations: isLod1 ? 36 : 96,
      ringSegs: isLod1 ? 14 : 22,
      bones: {
        Root: [0, 0, 0],
        Pelvis: [0, 1.56, -0.22],
        Spine_01: [0, 1.62, 0.25],
        Torso: [0, 1.59, 0.68],
        Neck_01: [0, 1.68, 1.12],
        Neck_02: [0, 1.94, 1.44],
        Head: [0, 2.08, 1.74],
        Snout: [0, 2.06, 2.08],
        Jaw: [0, 1.95, 1.82],
        Frill: [0, 2.18, 1.66],
        Eye_L: [0.19, 2.14, 1.95],
        Eye_R: [-0.19, 2.14, 1.95],
        Tail_01: [0, 1.56, -0.76],
        Tail_02: [0, 1.53, -1.42],
        Tail_03: [0, 1.50, -2.06],
        Tail_04: [0, 1.48, -2.58],
        Thigh_L: [0.30, 1.52, -0.20],
        Shin_L: [0.30, 0.90, 0.04],
        Foot_L: [0.30, 0.26, -0.14],
        Thigh_R: [-0.30, 1.52, -0.20],
        Shin_R: [-0.30, 0.90, 0.04],
        Foot_R: [-0.30, 0.26, -0.14],
        Arm_L: [0.29, 1.38, 0.98],
        Wing_L: [0.35, 1.06, 1.26],
        Arm_R: [-0.29, 1.38, 0.98],
        Wing_R: [-0.35, 1.06, 1.26]
      },
      spineKeys: [
        { s: 0.00, y: 1.47, z: -2.92, rx: 0.03, rTop: 0.03, rBot: 0.03, ridge: 0.01 },
        { s: 0.09, y: 1.48, z: -2.45, rx: 0.07, rTop: 0.08, rBot: 0.07, ridge: 0.01 },
        { s: 0.19, y: 1.50, z: -1.90, rx: 0.11, rTop: 0.12, rBot: 0.11, ridge: 0.015 },
        { s: 0.29, y: 1.54, z: -1.25, rx: 0.16, rTop: 0.18, rBot: 0.16, ridge: 0.02 },
        { s: 0.37, y: 1.56, z: -0.68, rx: 0.23, rTop: 0.26, rBot: 0.24, ridge: 0.025 },
        { s: 0.44, y: 1.59, z: -0.20, rx: 0.31, rTop: 0.33, rBot: 0.30, ridge: 0.03 }, // Pelvis
        { s: 0.51, y: 1.62, z: 0.22, rx: 0.26, rTop: 0.29, rBot: 0.25, ridge: 0.025 }, // Waist
        { s: 0.59, y: 1.58, z: 0.68, rx: 0.34, rTop: 0.35, rBot: 0.40, ridge: 0.03 },  // Ribcage
        { s: 0.66, y: 1.64, z: 1.06, rx: 0.27, rTop: 0.30, rBot: 0.32, ridge: 0.025 }, // Shoulders
        { s: 0.73, y: 1.84, z: 1.32, rx: 0.18, rTop: 0.20, rBot: 0.19, ridge: 0.02 },  // Neck curve
        { s: 0.79, y: 2.04, z: 1.56, rx: 0.16, rTop: 0.18, rBot: 0.16, ridge: 0.02 },
        { s: 0.84, y: 2.11, z: 1.80, rx: 0.21, rTop: 0.21, rBot: 0.15, ridge: 0.018 }, // Cranium
        { s: 0.89, y: 2.09, z: 2.00, rx: 0.15, rTop: 0.17, rBot: 0.12, ridge: 0.020 }, // Orbits
        { s: 0.95, y: 2.05, z: 2.26, rx: 0.11, rTop: 0.13, rBot: 0.09, ridge: 0.012 }, // Aerodynamic snout
        { s: 1.00, y: 2.03, z: 2.45, rx: 0.07, rTop: 0.08, rBot: 0.06, ridge: 0.005 }
      ]
    };
  }

  // Triceratops
  return {
    id: 'triceratops',
    tier: isLod1 ? 'lod1' : 'adult',
    isLod1,
    spineStations: isLod1 ? 38 : 108,
    ringSegs: isLod1 ? 14 : 26,
    bones: {
      Root: [0, 0, 0],
      Pelvis: [0, 2.28, -1.10],
      Spine_01: [0, 2.42, -0.08],
      Torso: [0, 2.24, 0.60],
      Neck_01: [0, 2.34, 1.62],
      Neck_02: [0, 2.30, 2.15],
      Head: [0, 2.26, 2.75],
      Snout: [0, 2.02, 3.65],
      Jaw: [0, 1.88, 3.00],
      Frill: [0, 2.62, 2.52],
      Eye_L: [0.53, 2.44, 3.12],
      Eye_R: [-0.53, 2.44, 3.12],
      Tail_01: [0, 2.22, -2.05],
      Tail_02: [0, 1.98, -2.85],
      Tail_03: [0, 1.72, -3.55],
      Tail_04: [0, 1.56, -4.12],
      Thigh_L: [0.76, 2.18, -1.12],
      Shin_L: [0.76, 1.24, -0.96],
      Foot_L: [0.76, 0.34, -1.04],
      Thigh_R: [-0.76, 2.18, -1.12],
      Shin_R: [-0.76, 1.24, -0.96],
      Foot_R: [-0.76, 0.34, -1.04],
      Arm_L: [0.80, 1.88, 1.28],
      Wing_L: [0.86, 0.96, 1.24],
      Arm_R: [-0.80, 1.88, 1.28],
      Wing_R: [-0.86, 0.96, 1.24]
    },
    spineKeys: [
      { s: 0.00, y: 1.52, z: -4.38, rx: 0.08, rTop: 0.08, rBot: 0.07, ridge: 0.015 },
      { s: 0.08, y: 1.62, z: -3.90, rx: 0.18, rTop: 0.20, rBot: 0.18, ridge: 0.03 },
      { s: 0.17, y: 1.84, z: -3.25, rx: 0.32, rTop: 0.36, rBot: 0.32, ridge: 0.045 },
      { s: 0.26, y: 2.12, z: -2.40, rx: 0.48, rTop: 0.54, rBot: 0.48, ridge: 0.06 },
      { s: 0.35, y: 2.30, z: -1.45, rx: 0.72, rTop: 0.68, rBot: 0.64, ridge: 0.075 }, // Rump / pelvis
      { s: 0.44, y: 2.36, z: -0.55, rx: 0.88, rTop: 0.76, rBot: 0.80, ridge: 0.075 }, // Deep barrel belly
      { s: 0.54, y: 2.34, z: 0.42, rx: 0.96, rTop: 0.82, rBot: 0.88, ridge: 0.09 },  // Massive ribcage
      { s: 0.63, y: 2.38, z: 1.22, rx: 0.84, rTop: 0.78, rBot: 0.76, ridge: 0.075 },  // Muscular shoulder hump
      { s: 0.71, y: 2.34, z: 1.92, rx: 0.66, rTop: 0.62, rBot: 0.58, ridge: 0.06 },  // Thick bull neck
      { s: 0.78, y: 2.28, z: 2.58, rx: 0.58, rTop: 0.56, rBot: 0.46, ridge: 0.045 },  // Occipital skull base
      { s: 0.84, y: 2.26, z: 3.12, rx: 0.54, rTop: 0.52, rBot: 0.36, ridge: 0.045 },  // Jugal / orbit skull
      { s: 0.90, y: 2.10, z: 3.68, rx: 0.38, rTop: 0.42, rBot: 0.26, ridge: 0.045 },  // Nasal slope
      { s: 0.96, y: 1.96, z: 4.14, rx: 0.24, rTop: 0.28, rBot: 0.18, ridge: 0.03 },  // Narrow rostrum
      { s: 1.00, y: 1.88, z: 4.38, rx: 0.14, rTop: 0.16, rBot: 0.12, ridge: 0.015 }
    ]
  };
}

// ---------------------------------------------------------------------------
// Build Continuous Spine Loft (Tail Tip -> Pelvis -> Torso -> Neck -> Head -> Snout)
// ---------------------------------------------------------------------------

function buildSpinalLoft(mb, spec) {
  const { id: species, spineKeys, spineStations, ringSegs } = spec;
  const samples = [];
  for (let i = 0; i < spineStations; i += 1) {
    // Keep away from exact 0 and 1 endpoints so dome poles close cleanly
    const s = 0.012 + (i / (spineStations - 1)) * 0.976;
    samples.push(sampleKeyframes(spineKeys, s));
  }

  const rings = [];
  for (let i = 0; i < samples.length; i += 1) {
    const cur = samples[i];
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    const center = [0, cur.y, cur.z];
    const tangent = norm3([0, next.y - prev.y, next.z - prev.z]);
    const right = [1, 0, 0];
    const up = norm3(cross3(tangent, right));

    const u = clamp(0.03 + cur.s * 0.94, 0.03, 0.97);
    const pts = [];
    const uvs = [];
    const weights = [];
    const metas = [];

    for (let j = 0; j < ringSegs; j += 1) {
      // theta = 0 is dorsal top (+up), +PI/2 is left (+X), PI is belly (-up), -PI/2 is right (-X)
      const rawT = (j / ringSegs) * Math.PI * 2;
      const theta = rawT > Math.PI ? rawT - Math.PI * 2 : rawT;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      let rx = cur.rx;
      let ry = cosT >= 0 ? cur.rTop : cur.rBot;

      // 1. Dorsum neural spine ridge + subtle parasagittal epaxial muscle furrow
      const dorsalPeak = Math.pow(Math.max(0, cosT), 8) * (cur.ridge || 0);
      const epaxialMask = cur.s > 0.10 && cur.s < 0.78 ? 1 : 0;
      const epaxialGroove = -0.022 * epaxialMask * Math.exp(-Math.pow((Math.abs(theta) - 0.36) / 0.16, 2));

      // 2. Pectoralis breast keel (chest zone s ~ 0.55..0.69)
      const pecBell = Math.exp(-Math.pow((cur.s - 0.61) / 0.055, 2));
      const pecKeel = Math.pow(Math.max(0, -cosT), 3) * pecBell * (species === 'trex' ? 0.135 : species === 'triceratops' ? 0.115 : 0.055);

      // 3. Subtle costal ribcage contour (flank zone s ~ 0.49..0.65)
      const ribEnv = Math.exp(-Math.pow((cur.s - 0.56) / 0.075, 2)) * Math.max(0, Math.abs(sinT) - 0.25);
      const ribRipple = Math.sin((cur.s - 0.48) * Math.PI * 18) * (species === 'dakotaraptor' ? 0.011 : 0.022) * ribEnv;

      // 4. Tucked gastralia belly (theropod lumbar waist s ~ 0.43..0.53)
      const gastEnv = Math.exp(-Math.pow((cur.s - 0.48) / 0.045, 2)) * Math.pow(Math.max(0, -cosT), 2);
      const gastTuck = gastEnv * (species === 'trex' ? 0.088 : species === 'dakotaraptor' ? 0.046 : 0.014);

      // 5. Iliac hip crest flare (s ~ 0.42)
      const hipS = Math.exp(-Math.pow((cur.s - 0.42) / 0.048, 2));
      const iliumWidth = 1 + (species === 'triceratops' ? 0.12 : 0.11) * hipS * (cosT > 0.05 ? Math.abs(sinT) : 0);
      const iliumCrest = (species === 'triceratops' ? 0.060 : 0.056) * hipS * Math.exp(-Math.pow((Math.abs(theta) - 0.65) / 0.26, 2));

      // 6. Heavy caudofemoralis thigh-to-tail muscle bridge (s ~ 0.22..0.39)
      const caudoS = Math.exp(-Math.pow((cur.s - 0.33) / 0.075, 2));
      const caudoMask = Math.exp(-Math.pow((Math.abs(theta) - 1.72) / 0.52, 2));
      const caudoBulge = 1 + (species === 'trex' ? 0.20 : species === 'dakotaraptor' ? 0.16 : 0.14) * caudoS * caudoMask;

      // 7. Palatal tuck under snout so lower jaw & teeth seat cleanly
      const isSnoutUnder = cur.s > 0.86 && cosT < -0.2;
      if (isSnoutUnder) {
        ry *= 0.65;
      }

      // 8. Sunken orbital eye sockets + supraorbital brow arch + temporal fenestra hollows
      const orbitCenter = species === 'triceratops' ? 0.845 : 0.868;
      const orbitS = Math.exp(-Math.pow((cur.s - orbitCenter) / 0.022, 2));
      const orbitSide = Math.exp(-Math.pow((Math.abs(sinT) - 0.92) / 0.24, 2)) * (cosT > -0.18 && cosT < 0.48 ? 1 : 0);
      const orbitHollow = 1 - (species === 'trex' ? 0.26 : 0.22) * orbitS * orbitSide;

      const tempCenter = species === 'triceratops' ? 0.818 : 0.834;
      const tempS = Math.exp(-Math.pow((cur.s - tempCenter) / 0.022, 2));
      const tempSide = Math.exp(-Math.pow((Math.abs(theta) - 1.05) / 0.32, 2)) * (cosT > 0.05 ? 1 : 0);
      const tempHollow = 1 - (species === 'trex' ? 0.17 : 0.14) * tempS * tempSide;

      // 9. Species-specific maxillary/nasal sculpt
      let snoutSculptX = 1.0;
      let snoutSculptY = 0.0;
      if (species === 'trex' && cur.s > 0.88 && cur.s < 0.985) {
        // Deep squared rugose maxilla shelf & nasal rugosity
        if (cosT > -0.15 && cosT < 0.45) snoutSculptX = 1.08;
        if (cosT > 0.55) snoutSculptY += 0.012 * Math.sin(cur.s * 150);
      } else if (species === 'dakotaraptor' && cur.s > 0.84) {
        // Aerodynamic compressed antorbital fossa hollow
        const antOrbS = Math.exp(-Math.pow((cur.s - 0.905) / 0.025, 2));
        const antOrbSide = Math.exp(-Math.pow((Math.abs(sinT) - 0.90) / 0.25, 2)) * (cosT > -0.1 && cosT < 0.4 ? 1 : 0);
        snoutSculptX = 1.0 - 0.14 * antOrbS * antOrbSide;
      }

      const lx = sinT * (rx * orbitHollow * tempHollow * iliumWidth * caudoBulge * snoutSculptX + ribRipple);
      const ly = cosT * ry + dorsalPeak + epaxialGroove - pecKeel + gastTuck + iliumCrest + snoutSculptY;
      const worldPt = add3(center, add3(scale3(right, lx), scale3(up, ly)));

      // Symmetrical continuous v in [0.04, 0.72]: 0.04 dorsal -> 0.38 flank -> 0.72 underbelly
      const v = 0.04 + 0.68 * (Math.abs(theta) / Math.PI);

      pts.push(worldPt);
      uvs.push([u, v]);
      weights.push(computeSpineWeights(species, cur.z, worldPt[1]));
      metas.push({
        part: cur.s > 0.88 ? 'snout' : cur.s > 0.80 ? 'head' : cur.s < 0.35 ? 'tail' : 'torso',
        s: cur.s,
        theta,
        side: sinT >= 0 ? 1 : -1,
        center,
        dorsal: Math.pow(Math.max(0, cosT), 4)
      });
    }

    rings.push({ center, points: pts, uvs, weights, metas });
  }

  const tailTipK = spineKeys[0];
  const snoutTipK = spineKeys[spineKeys.length - 1];
  const tailTipPos = [0, tailTipK.y, tailTipK.z];
  const snoutTipPos = [0, snoutTipK.y, snoutTipK.z];

  mb.addContinuousLoft(rings, {
    startPole: {
      pos: tailTipPos,
      uv: [0.02, 0.38],
      weights: [['Tail_04', 1.0]],
      meta: { part: 'tail', s: 0, center: tailTipPos }
    },
    endPole: {
      pos: snoutTipPos,
      uv: [0.98, 0.38],
      weights: [['Snout', 1.0]],
      meta: { part: 'snout', s: 1, center: snoutTipPos }
    }
  });
}

// ---------------------------------------------------------------------------
// Smooth Welded Hindleg, Toes, Sickle Claws & Forelimb/Wing Builders
// ---------------------------------------------------------------------------

function buildLimbChainLoft(mb, stations, radialSegs, boneChainWeightsFn, uStart, uEnd, partTag, side) {
  const isLimb = partTag === 'leg' || partTag === 'arm';
  const rings = [];
  for (let i = 0; i < stations.length; i += 1) {
    const st = stations[i];
    const prev = stations[Math.max(0, i - 1)].pos;
    const next = stations[Math.min(stations.length - 1, i + 1)].pos;
    const tang = norm3(sub3(next, prev));
    const b2 = norm3(cross3(tang, [1, 0, 0])); // forward (+Z) on vertical limbs, up (+Y) on jaw
    const b1 = norm3(cross3(b2, tang));        // consistently lateral (+X), zero 90-deg twist

    const pts = [];
    const uvs = [];
    const weights = [];
    const metas = [];
    const t = i / (stations.length - 1);
    const uLine = lerp(uStart, uEnd, t);

    for (let j = 0; j < radialSegs; j += 1) {
      const rawA = (j / radialSegs) * Math.PI * 2;
      const a = rawA > Math.PI ? rawA - Math.PI * 2 : rawA;
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      let modX = 1.0;
      let modZ = 1.0;
      // Optional anatomical muscular cross-section harmonics on limbs/jaws
      if (st.muscleSplit) {
        // Bilateral gastrocnemius / thigh quadriceps groove
        modX += st.muscleSplit * (1 - Math.abs(cosA)) * 0.14;
        modZ += st.muscleSplit * (cosA < 0 ? 0.16 : 0.08);
      }
      if (st.jawFlange && cosA > 0) {
        // Slightly flatten inner jaw oral deck
        modZ *= 0.82;
      }
      const lx = sinA * st.rx * modX;
      const ly = cosA * st.rz * modZ;
      const pt = add3(st.pos, add3(scale3(b1, lx), scale3(b2, ly)));
      if (st.groundClamp && pt[1] < 0) pt[1] = 0;
      const u = isLimb ? lerp(uStart, uEnd, Math.abs(a) / Math.PI) : uLine;
      const v = isLimb ? lerp(0.18, 0.50, t) : (0.16 + 0.52 * (Math.abs(a) / Math.PI));
      pts.push(pt);
      uvs.push([u, v]);
      weights.push(boneChainWeightsFn(t, st));
      metas.push({ part: partTag, s: t, theta: a, side, center: st.pos });
    }

    rings.push({ center: st.pos, points: pts, uvs, weights, metas });
  }

  const first = stations[0];
  const last = stations[stations.length - 1];
  const startTang = norm3(sub3(stations[1].pos, first.pos));
  const endTang = norm3(sub3(last.pos, stations[stations.length - 2].pos));

  const endPos = add3(last.pos, scale3(endTang, 0.02));
  if (last.groundClamp && endPos[1] < 0) endPos[1] = 0;

  mb.addContinuousLoft(rings, {
    startPole: {
      pos: sub3(first.pos, scale3(startTang, 0.02)),
      uv: isLimb ? [(uStart + uEnd) * 0.5, 0.18] : [uStart, 0.38],
      weights: boneChainWeightsFn(0, first),
      meta: { part: partTag, s: 0, side, center: first.pos }
    },
    endPole: {
      pos: endPos,
      uv: isLimb ? [(uStart + uEnd) * 0.5, 0.50] : [uEnd, 0.58],
      weights: boneChainWeightsFn(1, last),
      meta: { part: partTag, s: 1, side, center: last.pos }
    }
  });
}

function buildDigitToeAndClaw(mb, basePos, dirZ, length, toeRadius, clawLen, boneName, side, isLod1, isHoof = false, lowDetail = false) {
  const segs = lowDetail ? (isLod1 ? 5 : 6) : isLod1 ? 6 : 12;
  const dir = norm3(dirZ);
  const right = norm3(cross3([0, 1, 0], dir));
  const up = [0, 1, 0];

  const stations = isHoof
    ? (isLod1
      ? [
          { s: 0.0, offset: 0.0, rx: toeRadius * 1.02, ry: toeRadius * 0.92, keratin: false },
          { s: 0.62, offset: length * 0.68, rx: toeRadius * 0.98, ry: toeRadius * 0.80, keratin: true },
          { s: 1.0, offset: length + clawLen * 0.48, rx: toeRadius * 0.64, ry: toeRadius * 0.46, keratin: true }
        ]
      : [
          { s: 0.0, offset: 0.0, rx: toeRadius * 1.02, ry: toeRadius * 0.94, keratin: false },
          { s: 0.25, offset: length * 0.28, rx: toeRadius * 0.96, ry: toeRadius * 0.88, keratin: false },
          { s: 0.48, offset: length * 0.54, rx: toeRadius * 1.00, ry: toeRadius * 0.84, keratin: true },
          { s: 0.72, offset: length * 0.80, rx: toeRadius * 0.94, ry: toeRadius * 0.76, keratin: true },
          { s: 0.90, offset: length + clawLen * 0.28, rx: toeRadius * 0.80, ry: toeRadius * 0.58, keratin: true },
          { s: 1.0, offset: length + clawLen * 0.50, rx: toeRadius * 0.58, ry: toeRadius * 0.40, keratin: true }
        ])
    : lowDetail
      ? [
          { s: 0.0, offset: 0.0, rx: toeRadius, ry: toeRadius * 0.9, keratin: false },
          { s: 0.42, offset: length * 0.54, rx: toeRadius * 0.84, ry: toeRadius * 0.78, keratin: false },
          { s: 0.70, offset: length, rx: toeRadius * 0.70, ry: toeRadius * 0.68, keratin: true },
          { s: 1.0, offset: length + clawLen, rx: toeRadius * 0.16, ry: toeRadius * 0.16, keratin: true }
        ]
      : [
          { s: 0.0, offset: 0.0, rx: toeRadius, ry: toeRadius * 0.92, keratin: false },
          { s: 0.25, offset: length * 0.30, rx: toeRadius * 0.88, ry: toeRadius * 0.84, keratin: false },
          { s: 0.48, offset: length * 0.58, rx: toeRadius * 0.84, ry: toeRadius * 0.80, keratin: false },
          { s: 0.64, offset: length * 0.82, rx: toeRadius * 0.78, ry: toeRadius * 0.76, keratin: false },
          { s: 0.72, offset: length, rx: toeRadius * 0.72, ry: toeRadius * 0.72, keratin: true },
          { s: 0.86, offset: length + clawLen * 0.50, rx: toeRadius * 0.44, ry: toeRadius * 0.48, keratin: true },
          { s: 1.0, offset: length + clawLen, rx: toeRadius * 0.14, ry: toeRadius * 0.16, keratin: true }
        ];

  const rings = [];
  for (let i = 0; i < stations.length; i += 1) {
    const st = stations[i];
    const center = add3(basePos, scale3(dir, st.offset));
    if (st.keratin && !isHoof) {
      center[1] -= (st.s - 0.68) * clawLen * 0.30;
    }
    center[1] = Math.max(st.ry, center[1]);

    const pts = [];
    const uvs = [];
    const weights = [];
    const metas = [];

    for (let j = 0; j < segs; j += 1) {
      const rawA = (j / segs) * Math.PI * 2;
      const a = rawA > Math.PI ? rawA - Math.PI * 2 : rawA;
      const lx = Math.sin(a) * st.rx;
      const ly = Math.cos(a) * st.ry;
      const pt = add3(center, add3(scale3(right, lx), scale3(up, ly)));
      if (pt[1] < 0) pt[1] = 0;

      let u, v;
      if (st.keratin) {
        u = lerp(UV_KERATIN.u0, UV_KERATIN.u1, clamp((st.s - 0.48) / 0.52, 0, 1));
        v = lerp(UV_KERATIN.v0, UV_KERATIN.v1, Math.abs(a) / Math.PI);
      } else {
        u = lerp(0.32, 0.48, st.s);
        v = 0.42 + 0.24 * (Math.abs(a) / Math.PI);
      }
      pts.push(pt);
      uvs.push([u, v]);
      weights.push([[boneName, 1.0]]);
      metas.push({ part: st.keratin ? 'claw' : 'toe', s: st.s, side, center });
    }
    rings.push({ center, points: pts, uvs, weights, metas });
  }

  const tipCenter = add3(basePos, scale3(dir, length + (isHoof ? clawLen * 0.58 : clawLen * 1.06)));
  tipCenter[1] = Math.max(0.004, isHoof ? basePos[1] * 0.35 : tipCenter[1] - clawLen * 0.14);

  mb.addContinuousLoft(rings, {
    startPole: {
      pos: sub3(basePos, scale3(dir, 0.02)),
      uv: [0.32, 0.52],
      weights: [[boneName, 1.0]],
      meta: { part: 'toe', s: 0, side, center: basePos }
    },
    endPole: {
      pos: tipCenter,
      uv: [UV_KERATIN.u1, 0.86],
      weights: [[boneName, 1.0]],
      meta: { part: 'claw', s: 1, side, center: tipCenter }
    }
  });
}

function buildSpeciesHindLegs(mb, spec) {
  const { id: species, bones, isLod1 } = spec;
  const isTrike = species === 'triceratops';
  const isRaptor = species === 'dakotaraptor';
  const radSegs = isLod1 ? 10 : isRaptor ? 20 : 22;

  for (const side of [1, -1]) {
    const suf = side > 0 ? 'L' : 'R';
    const thighB = `Thigh_${suf}`;
    const shinB = `Shin_${suf}`;
    const footB = `Foot_${suf}`;

    const hip = bones[thighB];
    const knee = bones[shinB];
    const ankle = bones[footB];

    const scaleR = isRaptor ? 0.50 : isTrike ? 1.15 : 1.0;
    const footY = isTrike ? (isLod1 ? 0.08 : 0.11) : isRaptor ? 0.05 : 0.09;
    const footPos = [ankle[0], footY, ankle[2] + (isTrike ? 0.06 : isRaptor ? 0.18 : 0.34)];

    // High-sculpt muscular leg chain with defined thigh, patella/knee, gastrocnemius calf swell, and hock/ankle taper
    const ctrlPts = isLod1
      ? [
          { pos: [hip[0] * 0.88, hip[1] + 0.16, hip[2] - 0.04], rx: 0.31 * scaleR, rz: 0.42 * scaleR, muscleSplit: 0.5 },
          { pos: [hip[0] * 0.96, hip[1] - 0.14, hip[2]], rx: 0.37 * scaleR, rz: 0.50 * scaleR, muscleSplit: 0.8 },
          { pos: lerp3(hip, knee, 0.50), rx: 0.28 * scaleR, rz: 0.35 * scaleR, muscleSplit: 0.6 },
          { pos: knee, rx: 0.20 * scaleR, rz: 0.23 * scaleR },
          { pos: lerp3(knee, ankle, 0.28), rx: 0.22 * scaleR, rz: 0.26 * scaleR, muscleSplit: 0.7 }, // Calf swell
          { pos: lerp3(knee, ankle, 0.68), rx: 0.14 * scaleR, rz: 0.16 * scaleR }, // Defined hock taper
          { pos: ankle, rx: 0.125 * scaleR, rz: 0.135 * scaleR },
          { pos: lerp3(ankle, footPos, 0.62), rx: (isTrike ? 0.24 : 0.15) * scaleR, rz: (isTrike ? 0.24 : 0.19) * scaleR, groundClamp: true },
          { pos: footPos, rx: (isTrike ? 0.30 : 0.21) * scaleR, rz: (isTrike ? 0.29 : 0.22) * scaleR, groundClamp: true }
        ]
      : [
          { pos: [hip[0] * 0.84, hip[1] + 0.18, hip[2] - 0.04], rx: 0.30 * scaleR, rz: 0.42 * scaleR, muscleSplit: 0.4 },
          { pos: [hip[0] * 0.94, hip[1] + 0.02, hip[2]], rx: 0.36 * scaleR, rz: 0.50 * scaleR, muscleSplit: 0.8 },
          { pos: [hip[0] * 0.98, hip[1] - 0.18, hip[2] + 0.02], rx: 0.36 * scaleR, rz: 0.48 * scaleR, muscleSplit: 0.9 },
          { pos: lerp3(hip, knee, 0.36), rx: 0.31 * scaleR, rz: 0.39 * scaleR, muscleSplit: 0.7 },
          { pos: lerp3(hip, knee, 0.68), rx: 0.25 * scaleR, rz: 0.30 * scaleR, muscleSplit: 0.4 },
          { pos: knee, rx: 0.205 * scaleR, rz: 0.235 * scaleR }, // Knee patella
          { pos: lerp3(knee, ankle, 0.18), rx: 0.22 * scaleR, rz: 0.26 * scaleR, muscleSplit: 0.7 }, // Upper gastrocnemius calf bulge
          { pos: lerp3(knee, ankle, 0.36), rx: 0.205 * scaleR, rz: 0.245 * scaleR, muscleSplit: 0.6 },
          { pos: lerp3(knee, ankle, 0.58), rx: 0.155 * scaleR, rz: 0.180 * scaleR }, // Tapered calf-to-tendon
          { pos: lerp3(knee, ankle, 0.80), rx: 0.130 * scaleR, rz: 0.145 * scaleR }, // Defined hock taper
          { pos: ankle, rx: 0.122 * scaleR, rz: 0.135 * scaleR }, // Hock / ankle joint
          { pos: lerp3(ankle, footPos, 0.35), rx: (isTrike ? 0.20 : 0.125) * scaleR, rz: (isTrike ? 0.21 : 0.150) * scaleR }, // Metatarsal shaft
          { pos: lerp3(ankle, footPos, 0.70), rx: (isTrike ? 0.26 : 0.165) * scaleR, rz: (isTrike ? 0.26 : 0.195) * scaleR, groundClamp: true },
          { pos: footPos, rx: (isTrike ? 0.30 : 0.215) * scaleR, rz: (isTrike ? 0.29 : 0.225) * scaleR, groundClamp: true }
        ];

    // Subdivide limb chain to 22-24 stations on LOD0 for silky smooth muscle flow
    const stations = isLod1 ? ctrlPts : [];
    if (!isLod1) {
      const targetSteps = 22;
      for (let si = 0; si < targetSteps; si += 1) {
        const u = si / (targetSteps - 1);
        const fIdx = u * (ctrlPts.length - 1);
        const i0 = Math.min(ctrlPts.length - 2, Math.floor(fIdx));
        const lt = fIdx - i0;
        const a = ctrlPts[i0];
        const b = ctrlPts[i0 + 1];
        stations.push({
          pos: lerp3(a.pos, b.pos, lt),
          rx: lerp(a.rx, b.rx, lt),
          rz: lerp(a.rz, b.rz, lt),
          muscleSplit: lerp(a.muscleSplit || 0, b.muscleSplit || 0, lt),
          groundClamp: a.groundClamp || b.groundClamp
        });
      }
    }

    const legWeights = (t) => {
      if (t < 0.16) {
        const u = smoothstep(0.0, 0.16, t);
        return [['Pelvis', 1 - u * 0.72], [thighB, u * 0.72]];
      }
      if (t < 0.42) {
        const u = smoothstep(0.32, 0.48, t);
        return [[thighB, 1 - u * 0.55], [shinB, u * 0.55]];
      }
      if (t < 0.72) {
        const u = smoothstep(0.42, 0.72, t);
        return [[thighB, (1 - u) * 0.35], [shinB, 0.65 + (1 - u) * 0.15], [footB, u * 0.35]];
      }
      const u = smoothstep(0.72, 1.0, t);
      return [[shinB, (1 - u) * 0.40], [footB, 0.60 + u * 0.40]];
    };

    buildLimbChainLoft(mb, stations, radSegs, legWeights, 0.24, 0.48, 'leg', side);

    if (isTrike) {
      // 3 broad, heavy hoofed weight-bearing pillar toes per hind foot
      for (let ti = -1; ti <= 1; ti += 1) {
        const ang = ti * 0.46;
        const toeBase = [footPos[0] + Math.sin(ang) * 0.17, 0.095, footPos[2] + Math.cos(ang) * 0.17];
        buildDigitToeAndClaw(mb, toeBase, [Math.sin(ang) * 0.65, 0, Math.cos(ang)], 0.18, ti === 0 ? 0.096 : 0.088, 0.11, footB, side, isLod1, true);
      }
    } else if (isRaptor) {
      // Grounded forward toes (Digit III & IV)
      const groundedDirs = isLod1 ? [0] : [0, 1];
      for (const ti of groundedDirs) {
        const toeLen = ti === 0 ? 0.25 : 0.19;
        const toeBase = [footPos[0] + side * ti * 0.072, 0.045, footPos[2] + 0.04];
        buildDigitToeAndClaw(mb, toeBase, [side * ti * 0.22, 0, 1], toeLen, 0.046, 0.115, footB, side, isLod1, false, isLod1);
      }

      // Dakotaraptor raised >45 deg recurved Hallux / Digit-II sickle claw on both hind feet!
      const innerX = footPos[0] - side * 0.095;
      const innerZ = footPos[2] + 0.02;
      const phalanxPts = isLod1
        ? [
            { center: [innerX, 0.10, innerZ - 0.01], rx: 0.028, ry: 0.026, s: 0.0 },
            { center: [innerX, 0.20, innerZ + 0.05], rx: 0.024, ry: 0.024, s: 0.5 },
            { center: [innerX, 0.28, innerZ + 0.095], rx: 0.022, ry: 0.026, s: 1.0 }
          ]
        : [
            { center: [innerX, 0.10, innerZ - 0.01], rx: 0.030, ry: 0.028, s: 0.0 },
            { center: [innerX, 0.17, innerZ + 0.03], rx: 0.027, ry: 0.026, s: 0.35 },
            { center: [innerX, 0.24, innerZ + 0.07], rx: 0.024, ry: 0.025, s: 0.72 },
            { center: [innerX, 0.28, innerZ + 0.095], rx: 0.022, ry: 0.026, s: 1.0 }
          ];
      mb.addSculptedCone(
        phalanxPts,
        { u0: 0.34, u1: 0.46, v0: 0.44, v1: 0.62 },
        () => [[footB, 1.0]],
        'toe',
        side,
        isLod1 ? 6 : 10
      );

      // Recurved Digit-II killing talon pitched ~60 deg up then hooking forward/down
      const talonPts = isLod1
        ? [
            { center: [innerX, 0.28, innerZ + 0.095], rx: 0.016, ry: 0.028, s: 0.0 },
            { center: [innerX, 0.31, innerZ + 0.155], rx: 0.012, ry: 0.024, s: 0.5 },
            { center: [innerX, 0.18, innerZ + 0.225], rx: 0.004, ry: 0.008, s: 1.0, tipExtend: 0.02 }
          ]
        : [
            { center: [innerX, 0.275, innerZ + 0.092], rx: 0.018, ry: 0.030, s: 0.0 },
            { center: [innerX, 0.320, innerZ + 0.132], rx: 0.016, ry: 0.032, s: 0.25 },
            { center: [innerX, 0.312, innerZ + 0.175], rx: 0.013, ry: 0.027, s: 0.52 },
            { center: [innerX, 0.255, innerZ + 0.212], rx: 0.009, ry: 0.019, s: 0.78 },
            { center: [innerX, 0.170, innerZ + 0.224], rx: 0.003, ry: 0.007, s: 1.0, tipExtend: 0.022 }
          ];
      mb.addSculptedCone(
        talonPts,
        UV_KERATIN,
        () => [[footB, 1.0]],
        'claw',
        side,
        isLod1 ? 6 : 12,
        (a) => (Math.cos(a) < 0 ? 1.15 : 0.92) // Sharp inner cutting keel
      );

      // Raised inner Hallux (Digit I) dewclaw above heel
      if (!isLod1) {
        mb.addSculptedCone(
          [
            { center: [innerX + side * 0.015, 0.15, innerZ - 0.12], rx: 0.016, ry: 0.018, s: 0.0 },
            { center: [innerX + side * 0.020, 0.19, innerZ - 0.15], rx: 0.011, ry: 0.014, s: 0.5 },
            { center: [innerX + side * 0.022, 0.16, innerZ - 0.19], rx: 0.003, ry: 0.005, s: 1.0 }
          ],
          UV_KERATIN,
          () => [[footB, 1.0]],
          'claw',
          side,
          8
        );
      }
    } else {
      // T. rex 3 broad weight-bearing cursorial toes + small inner hallux dewclaw
      for (let ti = -1; ti <= 1; ti += 1) {
        const toeLen = ti === 0 ? 0.44 : 0.34;
        const toeBase = [footPos[0] + ti * 0.145, 0.085, footPos[2] + 0.04];
        buildDigitToeAndClaw(mb, toeBase, [ti * 0.22, 0, 1], toeLen, 0.085, 0.20, footB, side, isLod1, false, false);
      }
      if (!isLod1) {
        const dewX = footPos[0] - side * 0.14;
        const dewZ = footPos[2] - 0.18;
        mb.addSculptedCone(
          [
            { center: [dewX, 0.26, dewZ], rx: 0.032, ry: 0.036, s: 0.0 },
            { center: [dewX, 0.22, dewZ - 0.07], rx: 0.022, ry: 0.026, s: 0.55 },
            { center: [dewX, 0.15, dewZ - 0.13], rx: 0.006, ry: 0.008, s: 1.0 }
          ],
          UV_KERATIN,
          () => [[footB, 1.0]],
          'claw',
          side,
          8
        );
      }
    }
  }
}

function buildSpeciesForelimbs(mb, spec) {
  const { id: species, bones, isLod1 } = spec;
  const isRaptor = species === 'dakotaraptor';
  const radSegs = isLod1 ? 8 : isRaptor ? 14 : species === 'triceratops' ? 20 : 14;

  for (const side of [1, -1]) {
    const suf = side > 0 ? 'L' : 'R';
    const armB = `Arm_${suf}`;
    const wingB = `Wing_${suf}`;
    const sh = bones[armB];
    const el = bones[wingB];

    if (species === 'triceratops') {
      const wristPos = [el[0] - side * 0.05, isLod1 ? 0.08 : 0.11, el[2] + 0.06];
      const ctrlArm = [
        { pos: [sh[0] * 0.72, sh[1] + 0.14, sh[2]], rx: 0.28, rz: 0.34, muscleSplit: 0.5 },
        { pos: [sh[0] * 0.98, sh[1] - 0.08, sh[2]], rx: 0.31, rz: 0.37, muscleSplit: 0.8 },
        { pos: lerp3(sh, el, 0.55), rx: 0.23, rz: 0.26, muscleSplit: 0.5 },
        { pos: el, rx: 0.21, rz: 0.23 },
        { pos: lerp3(el, wristPos, 0.55), rx: 0.19, rz: 0.20 },
        { pos: wristPos, rx: 0.28, rz: 0.28, groundClamp: true }
      ];
      const stations = isLod1 ? ctrlArm : [];
      if (!isLod1) {
        const steps = 16;
        for (let si = 0; si < steps; si += 1) {
          const u = si / (steps - 1);
          const fIdx = u * (ctrlArm.length - 1);
          const i0 = Math.min(ctrlArm.length - 2, Math.floor(fIdx));
          const lt = fIdx - i0;
          stations.push({
            pos: lerp3(ctrlArm[i0].pos, ctrlArm[i0 + 1].pos, lt),
            rx: lerp(ctrlArm[i0].rx, ctrlArm[i0 + 1].rx, lt),
            rz: lerp(ctrlArm[i0].rz, ctrlArm[i0 + 1].rz, lt),
            muscleSplit: lerp(ctrlArm[i0].muscleSplit || 0, ctrlArm[i0 + 1].muscleSplit || 0, lt),
            groundClamp: ctrlArm[i0].groundClamp || ctrlArm[i0 + 1].groundClamp
          });
        }
      }
      const armW = (t) => {
        if (t < 0.2) return [['Spine_01', 0.65], [armB, 0.35]];
        if (t < 0.58) return [[armB, 0.85], [wingB, 0.15]];
        return [[armB, 0.20], [wingB, 0.80]];
      };
      buildLimbChainLoft(mb, stations, radSegs, armW, 0.58, 0.74, 'arm', side);

      // 3 hoofed weight-bearing pillar toes per forefoot
      for (let ti = -1; ti <= 1; ti += 1) {
        const ang = ti * 0.48;
        const toeBase = [wristPos[0] + Math.sin(ang) * 0.155, 0.09, wristPos[2] + Math.cos(ang) * 0.155];
        buildDigitToeAndClaw(mb, toeBase, [Math.sin(ang) * 0.65, 0, Math.cos(ang)], 0.16, ti === 0 ? 0.088 : 0.080, 0.10, wingB, side, isLod1, true);
      }
    } else if (species === 'dakotaraptor') {
      const handPos = [el[0] - side * 0.05, el[1] - 0.16, el[2] + 0.26];
      const ctrlArm = [
        { pos: [sh[0] * 0.76, sh[1] + 0.04, sh[2]], rx: 0.09, rz: 0.11 },
        { pos: sh, rx: 0.09, rz: 0.10 },
        { pos: lerp3(sh, el, 0.55), rx: 0.068, rz: 0.075 },
        { pos: el, rx: 0.062, rz: 0.068 },
        { pos: lerp3(el, handPos, 0.6), rx: 0.048, rz: 0.055 },
        { pos: handPos, rx: 0.042, rz: 0.050 }
      ];
      const stations = isLod1 ? ctrlArm : [];
      if (!isLod1) {
        const steps = 14;
        for (let si = 0; si < steps; si += 1) {
          const u = si / (steps - 1);
          const fIdx = u * (ctrlArm.length - 1);
          const i0 = Math.min(ctrlArm.length - 2, Math.floor(fIdx));
          const lt = fIdx - i0;
          stations.push({
            pos: lerp3(ctrlArm[i0].pos, ctrlArm[i0 + 1].pos, lt),
            rx: lerp(ctrlArm[i0].rx, ctrlArm[i0 + 1].rx, lt),
            rz: lerp(ctrlArm[i0].rz, ctrlArm[i0 + 1].rz, lt)
          });
        }
      }
      const armW = (t) => (t < 0.22 ? [['Spine_01', 0.6], [armB, 0.4]] : t < 0.58 ? [[armB, 0.85], [wingB, 0.15]] : [[wingB, 1.0]]);
      buildLimbChainLoft(mb, stations, radSegs, armW, 0.55, 0.70, 'arm', side);

      const claws = isLod1 ? 1 : 3;
      for (let ci = 0; ci < claws; ci += 1) {
        const spread = claws === 1 ? 0 : (ci - 1) * 0.028;
        const cBase = [handPos[0] + spread * side, handPos[1] - ci * 0.01, handPos[2]];
        buildDigitToeAndClaw(mb, cBase, [-side * 0.15, -0.55, 0.82], 0.085 - ci * 0.01, 0.018, 0.095 - ci * 0.012, wingB, side, isLod1, false, true);
      }

      // Multi-layered wing primary, secondary & upper covert feather cards (sharp tapered vanes)
      const addFeatherCard = (anchor, fDir, fLen, maxW, weightFn) => {
        const p1 = add3(anchor, scale3(fDir, fLen * 0.26));
        const p2 = add3(anchor, scale3(fDir, fLen * 0.58));
        const p3 = add3(anchor, scale3(fDir, fLen * 0.84));
        const tip = add3(anchor, scale3(fDir, fLen));
        const widthV = norm3(cross3(fDir, [side * 0.28, 1, 0]));
        const thickV = norm3(cross3(fDir, widthV));
        const sts = isLod1
          ? [
              { center: anchor, widthVec: widthV, thickVec: thickV, widthScale: maxW * 0.45, thickScale: 0.008, s: 0.0 },
              { center: p2, widthVec: widthV, thickVec: thickV, widthScale: maxW, thickScale: 0.010, s: 0.55 },
              { center: tip, widthVec: widthV, thickVec: thickV, widthScale: maxW * 0.16, thickScale: 0.003, s: 1.0 }
            ]
          : [
              { center: anchor, widthVec: widthV, thickVec: thickV, widthScale: maxW * 0.42, thickScale: 0.008, s: 0.0 },
              { center: p1, widthVec: widthV, thickVec: thickV, widthScale: maxW * 0.86, thickScale: 0.010, s: 0.26 },
              { center: p2, widthVec: widthV, thickVec: thickV, widthScale: maxW, thickScale: 0.009, s: 0.58 },
              { center: p3, widthVec: widthV, thickVec: thickV, widthScale: maxW * 0.62, thickScale: 0.006, s: 0.84 },
              { center: tip, widthVec: widthV, thickVec: thickV, widthScale: maxW * 0.12, thickScale: 0.002, s: 1.0 }
            ];
        if (isLod1) mb.addSculptedBlade(sts, UV_CREST, weightFn, 'feather', side);
        else mb.addSculptedAirfoil(sts, UV_CREST, weightFn, 'feather', side);
      };

      // Primary remiges (outer hand -> wrist)
      const primCount = isLod1 ? 4 : 11;
      for (let fi = 0; fi < primCount; fi += 1) {
        const ft = fi / Math.max(1, primCount - 1);
        const anchor = lerp3(el, handPos, 0.35 + ft * 0.62);
        const fLen = lerp(0.50, 0.78, Math.sin((0.25 + ft * 0.75) * Math.PI * 0.78));
        const fDir = norm3([side * (0.30 + ft * 0.20), -0.38 - ft * 0.06, -0.84]);
        addFeatherCard(anchor, fDir, fLen, 0.052, () => [[wingB, 1.0]]);
      }

      // Secondary remiges (along forearm from elbow -> mid-ulna)
      const secCount = isLod1 ? 3 : 9;
      for (let fi = 0; fi < secCount; fi += 1) {
        const ft = fi / Math.max(1, secCount - 1);
        const anchor = lerp3(lerp3(sh, el, 0.55), el, ft);
        const fLen = lerp(0.32, 0.52, ft);
        const fDir = norm3([side * (0.22 + ft * 0.08), -0.45, -0.86]);
        addFeatherCard(anchor, fDir, fLen, 0.048, () => (ft < 0.45 ? [[armB, 0.45], [wingB, 0.55]] : [[wingB, 1.0]]));
      }

      // Upper wing covert plumes (layered dorsal plumage)
      if (!isLod1) {
        const covCount = 8;
        for (let fi = 0; fi < covCount; fi += 1) {
          const ft = fi / (covCount - 1);
          const anchor = lerp3(el, handPos, ft * 0.85);
          anchor[1] += 0.022;
          anchor[0] += side * 0.015;
          const fLen = lerp(0.22, 0.34, Math.sin(ft * Math.PI * 0.85));
          const fDir = norm3([side * (0.28 + ft * 0.14), -0.34, -0.88]);
          addFeatherCard(anchor, fDir, fLen, 0.044, () => (ft < 0.3 ? [[armB, 0.35], [wingB, 0.65]] : [[wingB, 1.0]]));
        }
      }
    } else {
      // T. rex diminutive muscular 2-fingered forelimb
      const handPos = [el[0] - side * 0.02, el[1] - 0.18, el[2] + 0.18];
      const ctrlArm = [
        { pos: [sh[0] * 0.78, sh[1] + 0.06, sh[2]], rx: 0.135, rz: 0.165, muscleSplit: 0.5 },
        { pos: sh, rx: 0.118, rz: 0.138, muscleSplit: 0.6 },
        { pos: lerp3(sh, el, 0.55), rx: 0.088, rz: 0.098 },
        { pos: el, rx: 0.075, rz: 0.082 },
        { pos: handPos, rx: 0.058, rz: 0.065 }
      ];
      const stations = isLod1 ? ctrlArm : [];
      if (!isLod1) {
        const steps = 14;
        for (let si = 0; si < steps; si += 1) {
          const u = si / (steps - 1);
          const fIdx = u * (ctrlArm.length - 1);
          const i0 = Math.min(ctrlArm.length - 2, Math.floor(fIdx));
          const lt = fIdx - i0;
          stations.push({
            pos: lerp3(ctrlArm[i0].pos, ctrlArm[i0 + 1].pos, lt),
            rx: lerp(ctrlArm[i0].rx, ctrlArm[i0 + 1].rx, lt),
            rz: lerp(ctrlArm[i0].rz, ctrlArm[i0 + 1].rz, lt),
            muscleSplit: lerp(ctrlArm[i0].muscleSplit || 0, ctrlArm[i0 + 1].muscleSplit || 0, lt)
          });
        }
      }
      const armW = (t) => (t < 0.22 ? [['Spine_01', 0.6], [armB, 0.4]] : t < 0.58 ? [[armB, 0.85], [wingB, 0.15]] : [[wingB, 1.0]]);
      buildLimbChainLoft(mb, stations, radSegs, armW, 0.58, 0.72, 'arm', side);

      if (!isLod1) {
        for (let ci = 0; ci < 2; ci += 1) {
          const cBase = [handPos[0] + (ci - 0.5) * 0.04 * side, handPos[1], handPos[2]];
          buildDigitToeAndClaw(mb, cBase, [-side * 0.15, -0.65, 0.74], 0.08, 0.022, 0.09, wingB, side, false, false, true);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Lower Jaw, Teeth Rows, Eyes, and Species Cranial/Plumage Details
// ---------------------------------------------------------------------------

function buildLowerJawAndTeeth(mb, spec) {
  const { id: species, bones, isLod1 } = spec;
  const jawPivot = bones.Jaw;
  const isRaptor = species === 'dakotaraptor';
  const jawRad = isLod1 ? 10 : isRaptor ? 18 : 20;

  let jawLen, baseW, baseH, tipW, tipH, tipDrop;
  if (species === 'trex') {
    jawLen = 1.22; baseW = 0.28; baseH = 0.165; tipW = 0.14; tipH = 0.098; tipDrop = 0.03;
  } else if (species === 'dakotaraptor') {
    jawLen = 0.58; baseW = 0.14; baseH = 0.085; tipW = 0.055; tipH = 0.042; tipDrop = 0.02;
  } else {
    jawLen = 1.26; baseW = 0.34; baseH = 0.22; tipW = 0.12; tipH = 0.11; tipDrop = -0.08;
  }

  const ctrlJaw = species === 'trex'
    ? [
        { pos: [0, jawPivot[1] + 0.05, jawPivot[2] - 0.16], rx: baseW * 0.68, rz: baseH * 0.62, jawFlange: true },
        { pos: [0, jawPivot[1] + 0.05, jawPivot[2] + 0.02], rx: baseW * 0.96, rz: baseH * 0.92, jawFlange: true },
        { pos: [0, jawPivot[1] + 0.03, jawPivot[2] + jawLen * 0.30], rx: baseW, rz: baseH, jawFlange: true },
        { pos: [0, jawPivot[1] + tipDrop * 0.45, jawPivot[2] + jawLen * 0.65], rx: lerp(baseW, tipW, 0.55), rz: lerp(baseH, tipH, 0.50), jawFlange: true },
        { pos: [0, jawPivot[1] + tipDrop, jawPivot[2] + jawLen], rx: tipW, rz: tipH, jawFlange: true }
      ]
    : [
        { pos: [0, jawPivot[1] + 0.04, jawPivot[2] - 0.08], rx: baseW * 0.92, rz: baseH * 0.9, jawFlange: true },
        { pos: [0, jawPivot[1] + 0.02, jawPivot[2] + jawLen * 0.25], rx: baseW, rz: baseH, jawFlange: true },
        { pos: [0, jawPivot[1] + tipDrop * 0.4, jawPivot[2] + jawLen * 0.62], rx: lerp(baseW, tipW, 0.52), rz: lerp(baseH, tipH, 0.48), jawFlange: true },
        { pos: [0, jawPivot[1] + tipDrop, jawPivot[2] + jawLen], rx: tipW, rz: tipH, jawFlange: true }
      ];

  const jawStations = isLod1 ? ctrlJaw : [];
  if (!isLod1) {
    const jSteps = 16;
    for (let si = 0; si < jSteps; si += 1) {
      const u = si / (jSteps - 1);
      const fIdx = u * (ctrlJaw.length - 1);
      const i0 = Math.min(ctrlJaw.length - 2, Math.floor(fIdx));
      const lt = fIdx - i0;
      jawStations.push({
        pos: lerp3(ctrlJaw[i0].pos, ctrlJaw[i0 + 1].pos, lt),
        rx: lerp(ctrlJaw[i0].rx, ctrlJaw[i0 + 1].rx, lt),
        rz: lerp(ctrlJaw[i0].rz, ctrlJaw[i0 + 1].rz, lt),
        jawFlange: true
      });
    }
  }

  const jawWeights = (t) => (
    species === 'trex' && t < 0.22
      ? [['Neck_02', 0.22], ['Head', 0.48], ['Jaw', 0.30]]
      : (t < 0.18 ? [['Head', 0.35], ['Jaw', 0.65]] : [['Jaw', 1.0]])
  );
  buildLimbChainLoft(mb, jawStations, jawRad, jawWeights, 0.78, 0.94, 'jaw', 0);

  // Muscular Tongue + Vascular Gum Ridges on LOD0
  if (!isLod1) {
    const tongueLen = jawLen * 0.68;
    const tW = baseW * 0.42;
    const tH = baseH * 0.28;
    const tonguePts = [];
    const tongueSteps = 8;
    for (let ti = 0; ti < tongueSteps; ti += 1) {
      const f = ti / (tongueSteps - 1);
      const bulge = Math.sin(f * Math.PI * 0.85);
      tonguePts.push({
        center: [0, jawPivot[1] + baseH * 0.58 + f * tipDrop * 0.4, jawPivot[2] + jawLen * 0.12 + f * tongueLen],
        rx: lerp(tW * 0.75, tW * 0.22, f) * (0.85 + 0.30 * bulge),
        ry: lerp(tH, tH * 0.32, f) * (0.85 + 0.25 * bulge),
        s: f
      });
    }
    mb.addSculptedCone(tonguePts, UV_MUCOSA, () => [['Jaw', 1.0]], 'mucosa', 0, 10);

    // Paired mucosal gum ridges along upper maxilla & lower dentary
    if (species !== 'triceratops') {
      const gumZ0 = species === 'trex' ? 3.82 : 1.88;
      const gumZ1 = species === 'trex' ? 4.86 : 2.38;
      const gumW = species === 'trex' ? 0.24 : 0.095;
      const gumUY = species === 'trex' ? 3.65 : 1.99;
      const gumLY = species === 'trex' ? 3.60 : 1.93;
      const gumRad = species === 'trex' ? 0.036 : 0.017;

      for (const side of [1, -1]) {
        const uPts = [];
        const lPts = [];
        for (let gi = 0; gi < 8; gi += 1) {
          const f = gi / 7;
          const gz = lerp(gumZ0, gumZ1, f);
          const gx = side * gumW * (1 - f * 0.38);
          uPts.push({ center: [gx, gumUY - f * 0.02, gz], rx: gumRad * (1 - f * 0.25), ry: gumRad * 0.78, s: f });
          lPts.push({ center: [gx * 0.85, gumLY - f * 0.02, gz - 0.03], rx: gumRad * 0.88 * (1 - f * 0.25), ry: gumRad * 0.70, s: f });
        }
        mb.addSculptedCone(uPts, UV_MUCOSA, () => [['Snout', 1.0]], 'mucosa', side, 8);
        mb.addSculptedCone(lPts, UV_MUCOSA, () => [['Jaw', 1.0]], 'mucosa', side, 8);
      }
    }
  }

  // Jagged curved conical teeth rows on carnivores (omit tiny teeth on LOD1 to save tris)
  if (species !== 'triceratops' && !isLod1) {
    const tCount = species === 'trex' ? 11 : 10;
    const tRadius = species === 'trex' ? 0.029 : 0.014;
    const tHeight = species === 'trex' ? 0.145 : 0.068;
    const widthCurve = species === 'trex' ? 0.24 : 0.095;
    const zStart = species === 'trex' ? 3.84 : 1.89;
    const zEnd = species === 'trex' ? 4.84 : 2.38;
    const upperY = species === 'trex' ? 3.635 : 1.98;
    const lowerY = species === 'trex' ? 3.605 : 1.938;
    const toothSegs = species === 'trex' ? 8 : 6;

    for (let i = 0; i < tCount; i += 1) {
      const f = i / (tCount - 1);
      const zPos = lerp(zStart, zEnd, f);
      const taper = 1 - f * 0.38;
      // Alternating tooth replacement pattern (jagged realistic heterodont profile!)
      const fangMult = (i === 2 || i === 3 || i === 5) ? 1.26 : (i % 2 === 0 ? 0.96 : 0.78);
      const xOff = widthCurve * taper;

      for (const side of [1, -1]) {
        const uBase = [side * xOff, upperY - f * 0.02, zPos];
        const uTip = [side * xOff * 0.94, uBase[1] - tHeight * fangMult, zPos - tHeight * 0.30];
        const uMid1 = [side * xOff * 0.98, uBase[1] - tHeight * 0.34 * fangMult, zPos - tHeight * 0.06];
        const uMid2 = [side * xOff * 0.96, uBase[1] - tHeight * 0.68 * fangMult, zPos - tHeight * 0.16];
        mb.addSculptedCone(
          [
            { center: uBase, rx: tRadius * 0.74, ry: tRadius, s: 0.0 },
            { center: uMid1, rx: tRadius * 0.56, ry: tRadius * 0.80, s: 0.34 },
            { center: uMid2, rx: tRadius * 0.34, ry: tRadius * 0.50, s: 0.68 },
            { center: uTip, rx: 0.0025, ry: 0.0035, s: 1.0, tipExtend: 0.006 }
          ],
          UV_TEETH,
          () => [['Snout', 1.0]],
          'tooth',
          side,
          toothSegs
        );

        if (i < tCount - 1) {
          const lBase = [side * xOff * 0.84, lowerY - f * 0.02, zPos - 0.025];
          const lTip = [side * xOff * 0.84, lBase[1] + tHeight * 0.80 * fangMult, zPos - 0.025 - tHeight * 0.22];
          const lMid1 = [side * xOff * 0.84, lBase[1] + tHeight * 0.28 * fangMult, zPos - 0.025 - tHeight * 0.05];
          const lMid2 = [side * xOff * 0.84, lBase[1] + tHeight * 0.55 * fangMult, zPos - 0.025 - tHeight * 0.13];
          mb.addSculptedCone(
            [
              { center: lBase, rx: tRadius * 0.64, ry: tRadius * 0.84, s: 0.0 },
              { center: lMid1, rx: tRadius * 0.48, ry: tRadius * 0.66, s: 0.34 },
              { center: lMid2, rx: tRadius * 0.28, ry: tRadius * 0.42, s: 0.68 },
              { center: lTip, rx: 0.002, ry: 0.003, s: 1.0, tipExtend: 0.005 }
            ],
            UV_TEETH,
            () => [['Jaw', 1.0]],
            'tooth',
            side,
            toothSegs
          );
        }
      }
    }
  }
}

function buildEyes(mb, spec) {
  const { id: species, bones, isLod1 } = spec;
  const eyeRadius = species === 'dakotaraptor' ? 0.056 : species === 'triceratops' ? 0.095 : 0.105;
  const isTrike = species === 'triceratops';
  const rings = isLod1 ? 6 : 14;
  const segs = isLod1 ? 10 : 20;

  for (const side of [1, -1]) {
    const boneName = side > 0 ? 'Eye_L' : 'Eye_R';
    const center = bones[boneName];

    // Recessed dark orbital socket collar & sculpted eyelid crease ring on Head
    if (!isLod1) {
      const sockSegs = 16;
      const sockRing = [];
      for (let i = 0; i < sockSegs; i += 1) {
        const a = (i / sockSegs) * Math.PI * 2;
        const c = [center[0] - side * 0.03 + Math.cos(a) * eyeRadius * 0.16, center[1] + Math.sin(a) * eyeRadius * 1.18, center[2] + Math.cos(a) * eyeRadius * 1.18];
        sockRing.push({
          center: c,
          points: [
            [c[0] + side * 0.042, c[1], c[2]],
            [c[0] + side * 0.01, c[1] + Math.sin(a) * 0.036, c[2] + Math.cos(a) * 0.036],
            [c[0] - side * 0.032, c[1], c[2]],
            [c[0], c[1] - Math.sin(a) * 0.028, c[2] - Math.cos(a) * 0.028]
          ],
          uvs: [UV_EYE_DARK, UV_EYE_DARK, UV_EYE_DARK, UV_EYE_DARK],
          weights: Array(4).fill([['Head', 1.0]]),
          metas: Array(4).fill({ part: 'eyeSocket', side, center: c })
        });
      }
      sockRing.push(sockRing[0]);
      mb.addContinuousLoft(sockRing, { closeStartPole: false, closeEndPole: false });
    }

    mb.addEyeSphere(center, eyeRadius, side, boneName, isTrike, rings, segs);
  }
}

// ---------------------------------------------------------------------------
// Species-Specific Signature Features
// ---------------------------------------------------------------------------

function buildTrexDetails(mb, spec) {
  if (spec.isLod1) {
    // Lacrimal brow bosses & dorsal ridge osteoderms for crisp silhouette readability
    for (const side of [1, -1]) {
      const b0 = [side * 0.28, 4.10, 3.85];
      const b1 = [side * 0.34, 4.24, 3.74];
      mb.addSculptedCone(
        [
          { center: b0, rx: 0.08, ry: 0.14, s: 0.0 },
          { center: b1, rx: 0.04, ry: 0.07, s: 1.0 }
        ],
        UV_CREST,
        () => [['Head', 1.0]],
        'crest',
        side,
        8
      );
    }
    for (let i = 0; i < 10; i += 1) {
      const z = 2.85 - i * 0.52;
      const spineK = sampleKeyframes(spec.spineKeys, clamp((z + 5.56) / 10.54, 0.05, 0.95));
      const y = spineK.y + spineK.rTop + (spineK.ridge || 0) * 0.45;
      const bName = z > 2.45 ? 'Neck_02' : z > 1.85 ? 'Neck_01' : z > 0.90 ? 'Torso' : z > 0.05 ? 'Spine_01' : z > -0.75 ? 'Pelvis' : 'Tail_01';
      mb.addSculptedBlade(
        [
          { center: [0, y - 0.03, z], widthVec: [1, 0, 0], thickVec: [0, 0, 1], widthScale: 0.038, thickScale: 0.095, s: 0.0 },
          { center: [0, y + 0.13, z - 0.16], widthVec: [1, 0, 0], thickVec: [0, 0, 1], widthScale: 0.010, thickScale: 0.025, s: 1.0 }
        ],
        UV_CREST,
        () => [[bName, 1.0]],
        'osteoderm',
        0
      );
    }
    return;
  }

  // 1. Paired lacrimal supraorbital brow horns & postorbital crests
  for (const side of [1, -1]) {
    mb.addSculptedCone(
      [
        { center: [side * 0.25, 4.06, 3.96], rx: 0.075, ry: 0.12, s: 0.0 },
        { center: [side * 0.29, 4.16, 3.90], rx: 0.082, ry: 0.15, s: 0.35 },
        { center: [side * 0.33, 4.25, 3.81], rx: 0.068, ry: 0.12, s: 0.70 },
        { center: [side * 0.36, 4.32, 3.71], rx: 0.032, ry: 0.055, s: 1.0 }
      ],
      UV_CREST,
      () => [['Head', 1.0]],
      'crest',
      side,
      12
    );
    // Postorbital temporal arch ridge behind eye socket
    mb.addSculptedCone(
      [
        { center: [side * 0.36, 4.10, 3.72], rx: 0.045, ry: 0.065, s: 0.0 },
        { center: [side * 0.42, 3.96, 3.60], rx: 0.052, ry: 0.070, s: 0.55 },
        { center: [side * 0.45, 3.80, 3.55], rx: 0.035, ry: 0.045, s: 1.0 }
      ],
      UV_CREST,
      () => [['Head', 1.0]],
      'crest',
      side,
      10
    );
  }

  // 2. Sculpted rugose nasal boss nodules along upper maxilla bridge
  for (let i = 0; i < 5; i += 1) {
    const z = 4.16 + i * 0.15;
    const cY = 4.04 - i * 0.028;
    mb.addSculptedCone(
      [
        { center: [0, cY - 0.04, z - 0.06], rx: 0.105 - i * 0.01, ry: 0.055, s: 0.0 },
        { center: [0, cY + 0.045, z], rx: 0.095 - i * 0.01, ry: 0.068, s: 0.5 },
        { center: [0, cY - 0.03, z + 0.06], rx: 0.072 - i * 0.008, ry: 0.040, s: 1.0 }
      ],
      UV_CREST,
      () => [['Snout', 1.0]],
      'osteoderm',
      0,
      10
    );
  }

  // 3. Dorsal keeled osteoderm/scute ridge along neck, back, pelvis & tail base
  for (let i = 0; i < 20; i += 1) {
    const z = 2.95 - i * 0.32;
    const spineK = sampleKeyframes(spec.spineKeys, clamp((z + 5.56) / 10.54, 0.05, 0.95));
    const y = spineK.y + spineK.rTop + (spineK.ridge || 0) * 0.45;
    const bName = z > 2.45 ? 'Neck_02' : z > 1.85 ? 'Neck_01' : z > 0.90 ? 'Torso' : z > 0.05 ? 'Spine_01' : z > -0.75 ? 'Pelvis' : z > -1.85 ? 'Tail_01' : 'Tail_02';
    const scuteScale = 0.72 + 0.36 * Math.sin((i / 19) * Math.PI);
    mb.addSculptedCone(
      [
        { center: [0, y - 0.04, z + 0.04], rx: 0.045 * scuteScale, ry: 0.095 * scuteScale, s: 0.0 },
        { center: [0, y + 0.08 * scuteScale, z - 0.06], rx: 0.032 * scuteScale, ry: 0.075 * scuteScale, s: 0.45 },
        { center: [0, y + 0.145 * scuteScale, z - 0.15], rx: 0.018 * scuteScale, ry: 0.042 * scuteScale, s: 0.80 },
        { center: [0, y + 0.165 * scuteScale, z - 0.22], rx: 0.006, ry: 0.014, s: 1.0 }
      ],
      UV_CREST,
      () => [[bName, 1.0]],
      'osteoderm',
      0,
      8
    );
  }

  // 4. Lateral osteoderm tubercle rows flanking torso & hips
  for (const side of [1, -1]) {
    for (let i = 0; i < 10; i += 1) {
      const z = 1.95 - i * 0.34;
      const spineK = sampleKeyframes(spec.spineKeys, clamp((z + 5.56) / 10.54, 0.05, 0.95));
      const x = side * spineK.rx * 0.86;
      const y = spineK.y + spineK.rTop * 0.46;
      const bName = z > 0.90 ? 'Torso' : z > 0.05 ? 'Spine_01' : z > -0.75 ? 'Pelvis' : 'Tail_01';
      mb.addSculptedCone(
        [
          { center: [x - side * 0.03, y, z], rx: 0.055, ry: 0.075, s: 0.0 },
          { center: [x + side * 0.035, y + 0.02, z - 0.03], rx: 0.030, ry: 0.045, s: 0.6 },
          { center: [x + side * 0.06, y + 0.025, z - 0.06], rx: 0.010, ry: 0.015, s: 1.0 }
        ],
        UV_CREST,
        () => [[bName, 1.0]],
        'osteoderm',
        side,
        8
      );
    }
  }
}

function buildDakotaraptorDetails(mb, spec) {
  const { isLod1 } = spec;

  // 1. Swept-back occipital head crest plumes
  const headPlumeCount = isLod1 ? 3 : 8;
  for (let i = 0; i < headPlumeCount; i += 1) {
    const f = headPlumeCount === 1 ? 0 : (i / (headPlumeCount - 1)) * 2 - 1;
    const sideOff = f * 0.068;
    const layer = (i % 2) * 0.025;
    const base = [sideOff, 2.22 + (1 - Math.abs(f)) * 0.025, 1.74 - layer];
    const p1 = [sideOff * 1.06, base[1] + 0.065, base[2] - 0.10];
    const p2 = [sideOff * 1.15, base[1] + 0.11, base[2] - 0.24];
    const tip = [sideOff * 1.25, base[1] + 0.125, base[2] - 0.40 + Math.abs(f) * 0.05];
    const sts = isLod1
      ? [
          { center: base, widthVec: [1, 0, 0], thickVec: [0, 1, 0], widthScale: 0.024, thickScale: 0.014, s: 0.0 },
          { center: p2, widthVec: [1, 0, 0], thickVec: [0, 1, 0], widthScale: 0.030, thickScale: 0.011, s: 0.55 },
          { center: tip, widthVec: [1, 0, 0], thickVec: [0, 1, 0], widthScale: 0.007, thickScale: 0.003, s: 1.0 }
        ]
      : [
          { center: base, widthVec: [1, 0, 0], thickVec: [0, 1, 0], widthScale: 0.022, thickScale: 0.012, s: 0.0 },
          { center: p1, widthVec: [1, 0, 0], thickVec: [0, 1, 0], widthScale: 0.032, thickScale: 0.011, s: 0.32 },
          { center: p2, widthVec: [1, 0, 0], thickVec: [0, 1, 0], widthScale: 0.026, thickScale: 0.009, s: 0.68 },
          { center: tip, widthVec: [1, 0, 0], thickVec: [0, 1, 0], widthScale: 0.005, thickScale: 0.003, s: 1.0 }
        ];
    if (isLod1) mb.addSculptedBlade(sts, UV_CREST, () => [['Head', 1.0]], 'feather', 0);
    else mb.addSculptedAirfoil(sts, UV_CREST, () => [['Head', 1.0]], 'feather', 0);
  }

  // 2. Supraorbital brow ridges on aerodynamic skull
  if (!isLod1) {
    for (const side of [1, -1]) {
      mb.addSculptedCone(
        [
          { center: [side * 0.12, 2.21, 2.02], rx: 0.022, ry: 0.036, s: 0.0 },
          { center: [side * 0.16, 2.24, 1.94], rx: 0.024, ry: 0.040, s: 0.5 },
          { center: [side * 0.17, 2.23, 1.84], rx: 0.016, ry: 0.024, s: 1.0 }
        ],
        UV_CREST,
        () => [['Head', 1.0]],
        'crest',
        side,
        8
      );
    }
  }

  // 3. Dorsal cervical & spinal feather hackle plumes
  const dorsalCount = isLod1 ? 6 : 16;
  for (let i = 0; i < dorsalCount; i += 1) {
    const f = i / Math.max(1, dorsalCount - 1);
    const z = lerp(1.42, -0.45, f);
    const spineK = sampleKeyframes(spec.spineKeys, clamp((z + 2.92) / 5.37, 0.05, 0.95));
    const y = spineK.y + spineK.rTop + (spineK.ridge || 0) * 0.4;
    const bName = z > 1.15 ? 'Neck_02' : z > 0.85 ? 'Neck_01' : z > 0.30 ? 'Torso' : z > -0.15 ? 'Spine_01' : 'Pelvis';
    const sts = isLod1
      ? [
          { center: [0, y - 0.02, z], widthVec: [1, 0, 0], thickVec: [0, 0, 1], widthScale: 0.024, thickScale: 0.055, s: 0.0 },
          { center: [0, y + 0.14, z - 0.15], widthVec: [1, 0, 0], thickVec: [0, 0, 1], widthScale: 0.005, thickScale: 0.014, s: 1.0 }
        ]
      : [
          { center: [0, y - 0.02, z], widthVec: [1, 0, 0], thickVec: [0, 0, 1], widthScale: 0.024, thickScale: 0.052, s: 0.0 },
          { center: [0, y + 0.07, z - 0.06], widthVec: [1, 0, 0], thickVec: [0, 0, 1], widthScale: 0.028, thickScale: 0.044, s: 0.40 },
          { center: [0, y + 0.13, z - 0.13], widthVec: [1, 0, 0], thickVec: [0, 0, 1], widthScale: 0.016, thickScale: 0.028, s: 0.75 },
          { center: [0, y + 0.17, z - 0.20], widthVec: [1, 0, 0], thickVec: [0, 0, 1], widthScale: 0.004, thickScale: 0.010, s: 1.0 }
        ];
    if (isLod1) mb.addSculptedBlade(sts, UV_CREST, () => [[bName, 1.0]], 'feather', 0);
    else mb.addSculptedAirfoil(sts, UV_CREST, () => [[bName, 1.0]], 'feather', 0);
  }

  // 4. Sculpted pennaceous tail fan plumes (rectrices + dorsal coverts) at Tail_03 / Tail_04
  const fanVanes = isLod1 ? 5 : 13;
  for (let vi = 0; vi < fanVanes; vi += 1) {
    const u = fanVanes === 1 ? 0 : (vi / (fanVanes - 1)) * 2 - 1; // -1 .. +1
    const base = [u * 0.055, 1.49, -2.18 - (1 - Math.abs(u)) * 0.18];
    const fLen = lerp(0.84, 0.42, Math.abs(u));
    const dir = norm3([u * 0.44, 0.03, -1]);
    const p1 = add3(base, scale3(dir, fLen * 0.30));
    const p2 = add3(base, scale3(dir, fLen * 0.62));
    const tip = add3(base, scale3(dir, fLen));
    const wVec = norm3(cross3(dir, [0, 1, 0]));
    const tVec = norm3(cross3(wVec, dir));
    const wFn = () => (Math.abs(u) > 0.55 ? [['Tail_03', 0.45], ['Tail_04', 0.55]] : [['Tail_04', 1.0]]);
    const sts = isLod1
      ? [
          { center: base, widthVec: wVec, thickVec: tVec, widthScale: 0.052, thickScale: 0.011, s: 0.0 },
          { center: p2, widthVec: wVec, thickVec: tVec, widthScale: 0.095, thickScale: 0.010, s: 0.55 },
          { center: tip, widthVec: wVec, thickVec: tVec, widthScale: 0.025, thickScale: 0.004, s: 1.0 }
        ]
      : [
          { center: base, widthVec: wVec, thickVec: tVec, widthScale: 0.042, thickScale: 0.010, s: 0.0 },
          { center: p1, widthVec: wVec, thickVec: tVec, widthScale: 0.082, thickScale: 0.011, s: 0.30 },
          { center: p2, widthVec: wVec, thickVec: tVec, widthScale: 0.088, thickScale: 0.009, s: 0.62 },
          { center: tip, widthVec: wVec, thickVec: tVec, widthScale: 0.016, thickScale: 0.003, s: 1.0 }
        ];
    if (isLod1) mb.addSculptedBlade(sts, UV_CREST, wFn, 'feather', Math.sign(u));
    else mb.addSculptedAirfoil(sts, UV_CREST, wFn, 'feather', Math.sign(u));
  }

  // Overlapping dorsal tail covert plumes
  if (!isLod1) {
    for (let ci = 0; ci < 6; ci += 1) {
      const u = (ci / 5) * 2 - 1;
      const base = [u * 0.045, 1.52, -1.96 - (1 - Math.abs(u)) * 0.10];
      const fLen = lerp(0.46, 0.28, Math.abs(u));
      const dir = norm3([u * 0.32, 0.06, -1]);
      const p1 = add3(base, scale3(dir, fLen * 0.50));
      const tip = add3(base, scale3(dir, fLen));
      mb.addSculptedAirfoil(
        [
          { center: base, widthVec: [1, 0, 0], thickVec: [0, 1, 0], widthScale: 0.036, thickScale: 0.009, s: 0.0 },
          { center: p1, widthVec: [1, 0, 0], thickVec: [0, 1, 0], widthScale: 0.062, thickScale: 0.009, s: 0.52 },
          { center: tip, widthVec: [1, 0, 0], thickVec: [0, 1, 0], widthScale: 0.014, thickScale: 0.003, s: 1.0 }
        ],
        UV_CREST,
        () => [['Tail_03', 0.6], ['Tail_04', 0.4]],
        'feather',
        Math.sign(u)
      );
    }
  }
}

/**
 * Evaluates Triceratops brow horn curve point for hornT in [0,1].
 * morphAlpha = 0 -> Calf horn (-11 deg backward/upward, shorter)
 * morphAlpha = 1 -> Adult gore horn (+70 deg sweeping strongly forward & upward at tip)
 */
function evalTrikeBrowHornPoint(hornT, side, morphAlpha) {
  const base = [side * 0.34, 2.66, 3.04];
  const calfLen = 0.54;
  const adultLen = 1.24;
  const len = lerp(calfLen, adultLen, morphAlpha);

  // Calf direction: upward and slightly backward (-0.22 rad ~ -12 deg)
  const calfX = side * (0.12 * hornT);
  const calfY = Math.cos(-0.20) * hornT * len;
  const calfZ = Math.sin(-0.20) * hornT * len - Math.sin(hornT * Math.PI) * 0.04;

  // Adult gore sweep: pitches steeply forward (+1.18 rad ~ +68 deg) with classic S-curve tip upturn!
  const adultX = side * (0.20 * hornT - 0.06 * hornT * hornT);
  const adultY = (0.48 * hornT - 0.18 * Math.sin(hornT * Math.PI) + 0.14 * hornT * hornT) * len;
  const adultZ = (0.86 * hornT + 0.12 * Math.sin(hornT * Math.PI * 0.7)) * len;

  return [
    base[0] + lerp(calfX, adultX, morphAlpha),
    base[1] + lerp(calfY, adultY, morphAlpha),
    base[2] + lerp(calfZ, adultZ, morphAlpha)
  ];
}

function buildTriceratopsDetails(mb, spec) {
  const { isLod1 } = spec;

  // 1. Wide Swept Concave Dish Frill (double-sided sculpted dome shield welded along thick rolled rim)
  const frillCols = isLod1 ? 15 : 32;
  const frillRows = isLod1 ? 6 : 16;
  const frillRings = [];

  for (let r = 0; r < frillRows; r += 1) {
    const rt = r / (frillRows - 1); // 0 = base near skull -> 1 = outer epoccipital rim
    const rowPts = [];
    const rowUvs = [];
    const rowW = [];
    const rowMeta = [];

    const radSteps = frillCols * 2;
    const center = [0, 2.55 + rt * 0.58, 2.55 - rt * 0.25];
    for (let j = 0; j < radSteps; j += 1) {
      const isFront = j < frillCols;
      const colFrac = isFront ? j / (frillCols - 1) : 1 - (j - frillCols) / (frillCols - 1);
      const ang = (colFrac - 0.5) * Math.PI * 1.22; // Wide swept lateral arc (-110 deg .. +110 deg)

      const radW = lerp(0.42, 1.14, rt) * (0.92 + 0.15 * Math.sin(colFrac * Math.PI));
      const radH = lerp(0.32, 0.98, rt);
      const x = Math.sin(ang) * radW;
      const y = 2.46 + Math.cos(ang) * radH + rt * 0.26;
      // Concave dish curvature + subtle paired parietal fossa contour + thickened outer rim!
      const dishBowl = (x * x) * 0.21 + Math.max(0, y - 2.6) * 0.15;
      const fossaIndent = isFront ? -0.022 * Math.exp(-Math.pow((Math.abs(colFrac - 0.5) - 0.22) / 0.11, 2)) * Math.sin(rt * Math.PI) : 0;
      const rimRoll = rt > 0.85 ? 0.018 * Math.sin(((rt - 0.85) / 0.15) * Math.PI) : 0;
      const thickness = (1 - rt * 0.30) * 0.068 + rimRoll;
      const zTilt = 2.66 - (y - 2.46) * 0.42 + dishBowl + fossaIndent;
      const z = zTilt + (isFront ? thickness : -thickness);

      rowPts.push([x, y, z]);
      if (isFront) {
        rowUvs.push([lerp(UV_CREST.u0, UV_CREST.u1, colFrac), lerp(UV_CREST.v0, UV_CREST.v1, rt)]);
      } else {
        rowUvs.push([lerp(0.55, 0.72, colFrac), lerp(0.18, 0.48, rt)]);
      }
      rowW.push(rt < 0.22 ? [['Head', 0.35], ['Frill', 0.65]] : [['Frill', 1.0]]);
      rowMeta.push({ part: 'frill', s: rt, side: Math.sign(x), center });
    }
    frillRings.push({ center, points: rowPts, uvs: rowUvs, weights: rowW, metas: rowMeta });
  }

  mb.addContinuousLoft(frillRings, {
    startPole: {
      pos: [0, 2.48, 2.62],
      uv: [0.65, 0.30],
      weights: [['Head', 0.5], ['Frill', 0.5]],
      meta: { part: 'frill', s: 0, center: [0, 2.48, 2.62] }
    },
    endPole: {
      pos: [0, 3.52, 2.38],
      uv: [0.72, UV_CREST.v1],
      weights: [['Frill', 1.0]],
      meta: { part: 'frill', s: 1, center: [0, 3.52, 2.38] }
    }
  });

  // 2. 17 Triangular Marginal Epoccipital Osteoderm Scallops along Frill rim (9 on LOD1)
  const epCount = isLod1 ? 9 : 17;
  for (let ei = 0; ei < epCount; ei += 1) {
    const colFrac = ei / (epCount - 1);
    const ang = (colFrac - 0.5) * Math.PI * 1.18;
    const radW = 1.14 * (0.92 + 0.15 * Math.sin(colFrac * Math.PI));
    const radH = 0.98;
    const bx = Math.sin(ang) * radW;
    const by = 2.46 + Math.cos(ang) * radH + 0.26;
    const dishBowl = (bx * bx) * 0.21 + Math.max(0, by - 2.6) * 0.15;
    const bz = 2.66 - (by - 2.46) * 0.42 + dishBowl;
    const outDir = norm3([Math.sin(ang), Math.cos(ang) * 0.95, 0.28]);
    const epLen = (isLod1 ? 0.16 : 0.22) * (0.85 + 0.25 * Math.sin(colFrac * Math.PI));
    const p1 = add3([bx, by, bz], scale3(outDir, epLen * 0.48));
    const tip = add3([bx, by, bz], scale3(outDir, epLen));

    if (isLod1) {
      mb.addSculptedBlade(
        [
          { center: [bx, by, bz], widthVec: norm3(cross3(outDir, [0, 0, 1])), thickVec: [0, 0, 1], widthScale: 0.088, thickScale: 0.048, s: 0.0 },
          { center: tip, widthVec: norm3(cross3(outDir, [0, 0, 1])), thickVec: [0, 0, 1], widthScale: 0.012, thickScale: 0.010, s: 1.0 }
        ],
        UV_KERATIN,
        () => [['Frill', 1.0]],
        'epoccipital',
        Math.sign(bx)
      );
    } else {
      mb.addSculptedCone(
        [
          { center: [bx, by, bz], rx: 0.095, ry: 0.055, s: 0.0, refAxis: [0, 0, 1] },
          { center: p1, rx: 0.058, ry: 0.036, s: 0.5, refAxis: [0, 0, 1] },
          { center: tip, rx: 0.012, ry: 0.010, s: 1.0, refAxis: [0, 0, 1] }
        ],
        UV_KERATIN,
        () => [['Frill', 1.0]],
        'epoccipital',
        Math.sign(bx),
        10
      );
    }
  }

  // 3. Helically Grooved Sweeping Twin Brow Horns (base = calf -11 deg backward; Morph_CrestHorns = adult +70 deg forward sweep!)
  const hornRings = isLod1 ? 8 : 18;
  const hornSegs = isLod1 ? 10 : 18;
  for (const side of [1, -1]) {
    const rings = [];
    for (let r = 0; r < hornRings; r += 1) {
      const ht = r / (hornRings - 1);
      const center = evalTrikeBrowHornPoint(ht, side, 0.0);
      const nextC = evalTrikeBrowHornPoint(Math.min(1, ht + 0.06), side, 0.0);
      const prevC = evalTrikeBrowHornPoint(Math.max(0, ht - 0.06), side, 0.0);
      const tang = norm3(sub3(nextC, prevC));
      const b1 = norm3(cross3(tang, [0, 0, 1]));
      const b2 = norm3(cross3(b1, tang));
      const radius = lerp(0.118, 0.018, Math.pow(ht, 0.85));

      const pts = [];
      const uvs = [];
      const weights = [];
      const metas = [];
      for (let j = 0; j < hornSegs; j += 1) {
        const a = (j / hornSegs) * Math.PI * 2;
        // 5 longitudinal helical vascular/keratin grooves twisting along the brow horn!
        const grooveDepth = isLod1 ? 0.025 : 0.048 * (1 - ht * 0.45);
        const rMod = radius * (1 + grooveDepth * Math.cos(5 * a + side * ht * 11.5));
        const pt = add3(center, add3(scale3(b1, Math.cos(a) * rMod), scale3(b2, Math.sin(a) * rMod)));
        pts.push(pt);
        uvs.push([lerp(UV_KERATIN.u0, UV_KERATIN.u1, ht), lerp(UV_KERATIN.v0, UV_KERATIN.v1, 0.5 + 0.5 * Math.cos(a))]);
        weights.push([['Head', 1.0]]);
        metas.push({ part: 'browHorn', s: ht, hornT: ht, side, center });
      }
      rings.push({ center, points: pts, uvs, weights, metas });
    }
    const baseTip = evalTrikeBrowHornPoint(0, side, 0.0);
    const endTip = add3(evalTrikeBrowHornPoint(1, side, 0.0), [side * 0.005, 0.03, -0.006]);
    mb.addContinuousLoft(rings, {
      startPole: { pos: sub3(baseTip, [0, 0.04, 0]), uv: [UV_KERATIN.u0, 0.86], weights: [['Head', 1.0]], meta: { part: 'browHorn', hornT: 0, side, center: baseTip } },
      endPole: { pos: endTip, uv: [UV_KERATIN.u1, 0.86], weights: [['Head', 1.0]], meta: { part: 'browHorn', hornT: 1, side, center: endTip } }
    });
  }

  // 4. Fluted Nasal Horn (on Snout)
  const nhBase = [0, 2.24, 3.88];
  const nhTip = [0, 2.68, 4.04];
  const nhSteps = isLod1 ? 5 : 12;
  const nhStations = [];
  for (let i = 0; i < nhSteps; i += 1) {
    const ht = i / (nhSteps - 1);
    const c = lerp3(nhBase, nhTip, ht);
    c[2] += Math.sin(ht * Math.PI) * 0.035;
    nhStations.push({
      center: c,
      rx: lerp(0.088, 0.012, Math.pow(ht, 0.88)),
      ry: lerp(0.118, 0.015, Math.pow(ht, 0.88)),
      s: ht,
      hornT: ht
    });
  }
  mb.addSculptedCone(
    nhStations,
    UV_KERATIN,
    () => [['Snout', 1.0]],
    'nasalHorn',
    0,
    isLod1 ? 8 : 16,
    (a, st) => 1 + (isLod1 ? 0.03 : 0.055 * (1 - st.s * 0.4)) * Math.cos(6 * a)
  );

  // 5. Sharp Hooked Keratin Upper & Lower Rostral Beak
  mb.addSculptedCone(
    [
      { center: [0, 1.94, 4.16], rx: 0.145, ry: 0.145, s: 0.0 },
      { center: [0, 1.91, 4.30], rx: 0.115, ry: 0.125, s: 0.35 },
      { center: [0, 1.84, 4.42], rx: 0.072, ry: 0.095, s: 0.70 },
      { center: [0, 1.71, 4.49], rx: 0.022, ry: 0.034, s: 1.0 }
    ],
    UV_KERATIN,
    () => [['Snout', 1.0]],
    'beak',
    0,
    isLod1 ? 6 : 12
  );
  mb.addSculptedCone(
    [
      { center: [0, 1.80, 4.08], rx: 0.105, ry: 0.085, s: 0.0 },
      { center: [0, 1.805, 4.20], rx: 0.078, ry: 0.068, s: 0.5 },
      { center: [0, 1.82, 4.30], rx: 0.042, ry: 0.042, s: 1.0 }
    ],
    UV_KERATIN,
    () => [['Jaw', 1.0]],
    'beak',
    0,
    isLod1 ? 6 : 12
  );

  // 6. Jugal cheek horns
  for (const side of [1, -1]) {
    mb.addSculptedCone(
      [
        { center: [side * 0.44, 2.08, 2.95], rx: 0.092, ry: 0.082, s: 0.0, refAxis: [0, 1, 0] },
        { center: [side * 0.56, 2.03, 2.92], rx: 0.056, ry: 0.050, s: 0.5, refAxis: [0, 1, 0] },
        { center: [side * 0.67, 1.99, 2.89], rx: 0.018, ry: 0.018, s: 1.0, refAxis: [0, 1, 0] }
      ],
      UV_KERATIN,
      () => [['Head', 1.0]],
      'epoccipital',
      side,
      isLod1 ? 6 : 10
    );
  }

  // 7. Dorsal / Rump / Tail Osteoderm Tubercle Rows on LOD0
  if (!isLod1) {
    for (let i = 0; i < 16; i += 1) {
      const z = 1.60 - i * 0.34;
      const spineK = sampleKeyframes(spec.spineKeys, clamp((z + 4.38) / 8.76, 0.06, 0.94));
      const y = spineK.y + spineK.rTop + (spineK.ridge || 0) * 0.42;
      const bName = z > 1.48 ? 'Neck_01' : z > -0.05 ? 'Torso' : z > -0.75 ? 'Spine_01' : z > -1.55 ? 'Pelvis' : z > -2.40 ? 'Tail_01' : 'Tail_02';
      const sc = 0.8 + 0.35 * Math.sin((i / 15) * Math.PI);
      mb.addSculptedCone(
        [
          { center: [0, y - 0.03, z + 0.03], rx: 0.048 * sc, ry: 0.085 * sc, s: 0.0 },
          { center: [0, y + 0.06 * sc, z - 0.05], rx: 0.032 * sc, ry: 0.060 * sc, s: 0.55 },
          { center: [0, y + 0.11 * sc, z - 0.12], rx: 0.012 * sc, ry: 0.022 * sc, s: 1.0 }
        ],
        UV_CREST,
        () => [[bName, 1.0]],
        'osteoderm',
        0,
        8
      );
    }
  }
}

function lerp3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

// ---------------------------------------------------------------------------
// 5 Morph Targets Computation (POSITION Delta Arrays)
// ---------------------------------------------------------------------------

function buildMorphTargetDeltas(mb, spec) {
  const nVerts = mb.vertexCount;
  const species = spec.id;
  const targets = {};
  for (const name of MORPH_TARGET_NAMES) {
    targets[name] = new Float32Array(nVerts * 3);
  }

  for (let i = 0; i < nVerts; i += 1) {
    const k = i * 3;
    const px = mb.positions[k];
    const py = mb.positions[k + 1];
    const pz = mb.positions[k + 2];
    const nx = mb.normals[k];
    const ny = mb.normals[k + 1];
    const nz = mb.normals[k + 2];
    const m = mb.meta[i];
    const outVec = norm3([px - m.center[0], py - m.center[1], pz - m.center[2]]);

    // 1. Morph_MuscleBulk: thickens thigh, ribcage, neck base, tail base & jaw adductors
    let bulkAmt = 0;
    if (m.part === 'leg' && m.s < 0.65) {
      bulkAmt = (species === 'dakotaraptor' ? 0.032 : 0.085) * (1 - m.s / 0.65);
    } else if (m.part === 'torso') {
      bulkAmt = (species === 'dakotaraptor' ? 0.028 : 0.095) * Math.sin(clamp((m.s - 0.34) / 0.36, 0, 1) * Math.PI);
    } else if (m.part === 'tail' && m.s > 0.18) {
      bulkAmt = (species === 'dakotaraptor' ? 0.022 : 0.075) * smoothstep(0.18, 0.35, m.s);
    } else if (m.part === 'head') {
      bulkAmt = species === 'dakotaraptor' ? 0.015 : 0.055;
    }
    if (bulkAmt > 0) {
      targets.Morph_MuscleBulk[k] = outVec[0] * bulkAmt;
      targets.Morph_MuscleBulk[k + 1] = outVec[1] * bulkAmt * 0.75;
      targets.Morph_MuscleBulk[k + 2] = outVec[2] * bulkAmt * 0.45;
    }

    // 2. Morph_SnoutDeep: deepens upper maxilla, lower jaw & snout vertical profile
    if (m.part === 'snout' || m.part === 'jaw' || m.part === 'mucosa' || (m.part === 'head' && m.s > 0.84)) {
      const snoutStrength = species === 'trex' ? 1.0 : species === 'triceratops' ? 0.45 : 0.38;
      const depthSign = (m.part === 'jaw' || m.part === 'mucosa') ? -0.85 : (Math.cos(m.theta) > 0 ? 0.75 : -0.65);
      const scaleF = (species === 'dakotaraptor' ? 0.035 : 0.115) * snoutStrength;
      targets.Morph_SnoutDeep[k] = outVec[0] * scaleF * 0.32;
      targets.Morph_SnoutDeep[k + 1] = depthSign * scaleF;
      targets.Morph_SnoutDeep[k + 2] = 0;
    }

    // 3. Morph_CrestHorns
    if (species === 'triceratops') {
      if (m.part === 'browHorn') {
        const calfC = evalTrikeBrowHornPoint(m.hornT, m.side, 0.0);
        const adultC = evalTrikeBrowHornPoint(m.hornT, m.side, 1.0);
        // Also smoothly thicken horn cross section slightly toward adult bull girth
        const offsetFromC = [px - calfC[0], py - calfC[1], pz - calfC[2]];
        const adultPt = add3(adultC, scale3(offsetFromC, 1.18));
        targets.Morph_CrestHorns[k] = adultPt[0] - px;
        targets.Morph_CrestHorns[k + 1] = adultPt[1] - py;
        targets.Morph_CrestHorns[k + 2] = adultPt[2] - pz;
      } else if (m.part === 'nasalHorn') {
        targets.Morph_CrestHorns[k + 1] = m.hornT * 0.16;
        targets.Morph_CrestHorns[k + 2] = m.hornT * 0.09;
      } else if (m.part === 'epoccipital') {
        targets.Morph_CrestHorns[k] = outVec[0] * 0.06;
        targets.Morph_CrestHorns[k + 1] = outVec[1] * 0.08;
      }
    } else if (species === 'trex') {
      if (m.part === 'crest' || (m.part === 'head' && m.dorsal > 0.3)) {
        targets.Morph_CrestHorns[k] = outVec[0] * 0.04;
        targets.Morph_CrestHorns[k + 1] = 0.085;
        targets.Morph_CrestHorns[k + 2] = 0.02;
      }
    } else if (species === 'dakotaraptor') {
      if (m.part === 'feather') {
        targets.Morph_CrestHorns[k] = nx * 0.025 + outVec[0] * 0.04;
        targets.Morph_CrestHorns[k + 1] = 0.045;
        targets.Morph_CrestHorns[k + 2] = (pz < 0 ? -0.14 : -0.05);
      }
    }

    // 4. Morph_Osteoderms: smooth anatomical nuchal/dorsal spinal ridge (fine scales come from normalMap)
    if (m.part === 'osteoderm' || (m.dorsal > 0.35 && (m.part === 'torso' || m.part === 'tail' || m.part === 'head'))) {
      const ridgeProfile = smoothstep(0.10, 0.34, m.s) * (1.0 - smoothstep(0.76, 0.90, m.s));
      const lift = (species === 'dakotaraptor' ? 0.014 : 0.036) * ridgeProfile * m.dorsal;
      targets.Morph_Osteoderms[k] = nx * lift * 0.4;
      targets.Morph_Osteoderms[k + 1] = ny * lift + lift * 0.45;
      targets.Morph_Osteoderms[k + 2] = nz * lift * 0.2;
    } else if (species === 'triceratops' && m.part === 'frill' && m.s > 0.72) {
      targets.Morph_Osteoderms[k] = nx * 0.045;
      targets.Morph_Osteoderms[k + 1] = ny * 0.045;
      targets.Morph_Osteoderms[k + 2] = nz * 0.045;
    }

    // 5. Morph_PrimeScars: subtle healed battle-scar ridge welts on snout/brow (+X) & flank (-X)
    const isSnoutScar = (m.part === 'snout' || m.part === 'head') && px > 0.08;
    const isFlankScar = m.part === 'torso' && px < -0.15 && m.s > 0.46 && m.s < 0.64;
    if (isSnoutScar || isFlankScar) {
      const scarLine = isSnoutScar
        ? Math.exp(-Math.pow((py - m.center[1] - 0.06 + (pz - m.center[2]) * 0.25) / 0.04, 2))
        : Math.exp(-Math.pow((py - m.center[1] + (pz - m.center[2]) * 0.35) / 0.07, 2));
      const welt = (species === 'dakotaraptor' ? 0.018 : 0.038) * scarLine;
      if (welt > 0.002) {
        targets.Morph_PrimeScars[k] = nx * welt;
        targets.Morph_PrimeScars[k + 1] = ny * welt;
        targets.Morph_PrimeScars[k + 2] = nz * welt;
      }
    }
  }

  return targets;
}

// ---------------------------------------------------------------------------
// 16 Canonical 24 fps Skeletal Animation Clips
// ---------------------------------------------------------------------------

function buildCanonicalAnimations(spec) {
  const { id: species, bones } = spec;
  const isQuad = species === 'triceratops';
  const isRaptor = species === 'dakotaraptor';
  const hipRest = bones.Pelvis;
  const fps = 24;

  // Helper to sample a procedural pose callback poseAt(u) over [0..1] into keyframes
  function sampleClip(name, durationSec, loop, poseAt) {
    const frameCount = Math.max(2, Math.round(durationSec * fps));
    const times = new Float32Array(frameCount + 1);
    const tracks = new Map(); // key: `${boneName}.${path}` -> array of values

    const ensureTrack = (boneName, prop) => {
      const k = `${boneName}.${prop}`;
      if (!tracks.has(k)) tracks.set(k, { boneName, prop, values: [] });
      return tracks.get(k);
    };

    for (let f = 0; f <= frameCount; f += 1) {
      const t = (f / frameCount) * durationSec;
      const u = loop && f === frameCount ? 0.0 : f / frameCount;
      times[f] = t;
      const pose = poseAt(u, f, frameCount);

      // Pelvis translation if provided
      if (pose.pelvisPos) {
        const tr = ensureTrack('Pelvis', 'translation');
        tr.values.push(pose.pelvisPos[0], pose.pelvisPos[1], pose.pelvisPos[2]);
      }
      // Bone rotations [rx, ry, rz]
      if (pose.rot) {
        for (const boneName of Object.keys(pose.rot)) {
          const [rx, ry, rz] = pose.rot[boneName];
          let q = eulerXYZToQuat(rx, ry, rz);
          const tr = ensureTrack(boneName, 'rotation');
          // Shortest-arc quaternion sign continuity
          if (tr.values.length >= 4) {
            const n = tr.values.length;
            const dot = tr.values[n - 4] * q[0] + tr.values[n - 3] * q[1] + tr.values[n - 2] * q[2] + tr.values[n - 1] * q[3];
            if (dot < 0) q = [-q[0], -q[1], -q[2], -q[3]];
          }
          tr.values.push(q[0], q[1], q[2], q[3]);
        }
      }
    }

    return { name, times, tracks: [...tracks.values()] };
  }

  const hipBobAmp = isRaptor ? 0.05 : 0.09;
  const legStrideWalk = isQuad ? 0.34 : isRaptor ? 0.48 : 0.42;
  const legStrideTrot = isQuad ? 0.46 : isRaptor ? 0.64 : 0.56;
  const legStrideSprint = isQuad ? 0.62 : isRaptor ? 0.85 : 0.72;

  const locPose = (u, stride, speedFactor, leanPitch) => {
    const ph = u * Math.PI * 2;
    const sL = Math.sin(ph);
    const sR = -sL;
    const liftL = Math.max(0, Math.cos(ph));
    const liftR = Math.max(0, -Math.cos(ph));

    // Remember right-hand rule (+X left): Rx < 0 swings downward thigh FORWARD (+Z); Rx > 0 bends shin BACKWARD
    const thighL = -sL * stride - liftL * 0.14 * speedFactor;
    const thighR = -sR * stride - liftR * 0.14 * speedFactor;
    const shinL = liftL * (0.45 + 0.25 * speedFactor) + Math.max(0, sL) * 0.15;
    const shinR = liftR * (0.45 + 0.25 * speedFactor) + Math.max(0, sR) * 0.15;
    const footL = -liftL * 0.28 - thighL * 0.35;
    const footR = -liftR * 0.28 - thighR * 0.35;

    const bob = -Math.abs(sL) * hipBobAmp * (0.5 + 0.5 * speedFactor);
    const rot = {
      Pelvis: [leanPitch, sL * 0.04 * speedFactor, sL * 0.03 * speedFactor],
      Spine_01: [0.04 * speedFactor + Math.cos(ph * 2) * 0.02, -sL * 0.05, 0],
      Neck_01: [-leanPitch * 0.55 + Math.cos(ph * 2) * 0.03, sL * 0.03, 0],
      Neck_02: [-leanPitch * 0.35 - Math.cos(ph * 2) * 0.03, 0, 0],
      Head: [Math.cos(ph * 2) * 0.03, 0, 0],
      Tail_01: [-leanPitch * 0.6 + Math.cos(ph * 2) * 0.03, sL * 0.10 * speedFactor, 0],
      Tail_02: [Math.cos(ph * 2 - 0.6) * 0.03, sL * 0.13 * speedFactor, 0],
      Tail_03: [0, Math.sin(ph - 0.9) * 0.15 * speedFactor, 0],
      Tail_04: [0, Math.sin(ph - 1.5) * 0.18 * speedFactor, 0],
      Thigh_L: [thighL, 0, 0],
      Shin_L: [shinL, 0, 0],
      Foot_L: [footL, 0, 0],
      Thigh_R: [thighR, 0, 0],
      Shin_R: [shinR, 0, 0],
      Foot_R: [footR, 0, 0]
    };

    if (isQuad) {
      // Diagonal quadrupedal step cycle
      rot.Arm_L = [-sR * stride * 0.85 - liftR * 0.12, 0, 0];
      rot.Wing_L = [-liftR * 0.42, 0, 0];
      rot.Arm_R = [-sL * stride * 0.85 - liftL * 0.12, 0, 0];
      rot.Wing_R = [-liftL * 0.42, 0, 0];
    } else {
      rot.Arm_L = [0.12 + sL * 0.18 * speedFactor, 0, 0.08 * speedFactor];
      rot.Wing_L = [-0.15 - sL * 0.15 * speedFactor, 0, 0];
      rot.Arm_R = [0.12 + sR * 0.18 * speedFactor, 0, -0.08 * speedFactor];
      rot.Wing_R = [-0.15 - sR * 0.15 * speedFactor, 0, 0];
    }

    return { pelvisPos: [hipRest[0], hipRest[1] + bob, hipRest[2]], rot };
  };

  const clips = [];

  // 1. Idle
  clips.push(sampleClip('Idle', 2.5, true, (u) => {
    const p = u * Math.PI * 2;
    const breath = Math.sin(p);
    return {
      pelvisPos: [hipRest[0], hipRest[1] + breath * 0.015, hipRest[2]],
      rot: {
        Pelvis: [0, Math.sin(p * 0.5) * 0.02, 0],
        Spine_01: [breath * 0.025, 0, 0],
        Neck_01: [-breath * 0.03, Math.sin(p) * 0.06, 0],
        Neck_02: [breath * 0.02, Math.sin(p + 0.5) * 0.05, 0],
        Head: [Math.sin(p * 2) * 0.02, Math.sin(p) * 0.07, 0],
        Jaw: [0.03 + Math.max(0, breath) * 0.03, 0, 0],
        Tail_01: [breath * 0.02, Math.sin(p) * 0.07, 0],
        Tail_02: [0, Math.sin(p - 0.6) * 0.09, 0],
        Tail_03: [0, Math.sin(p - 1.2) * 0.11, 0],
        Tail_04: [0, Math.sin(p - 1.8) * 0.12, 0],
        Arm_L: [0.04 * breath, 0, 0],
        Arm_R: [0.04 * breath, 0, 0]
      }
    };
  }));

  // 2. Walk
  clips.push(sampleClip('Walk', 1.5, true, (u) => locPose(u, legStrideWalk, 0.45, 0.03)));

  // 3. Trot
  clips.push(sampleClip('Trot', 1.0, true, (u) => locPose(u, legStrideTrot, 0.85, 0.07)));

  // 4. Sprint
  clips.push(sampleClip('Sprint', 0.75, true, (u) => locPose(u, legStrideSprint, 1.25, isQuad ? 0.14 : 0.16)));

  // 5. Swim
  clips.push(sampleClip('Swim', 1.25, true, (u) => {
    const p = u * Math.PI * 2;
    const wave = Math.sin(p);
    return {
      pelvisPos: [hipRest[0], hipRest[1] - 0.25 + Math.sin(p * 2) * 0.04, hipRest[2]],
      rot: {
        Pelvis: [-0.08, wave * 0.10, 0],
        Spine_01: [0.06, -wave * 0.12, 0],
        Neck_01: [-0.14, wave * 0.08, 0],
        Neck_02: [-0.10, 0, 0],
        Head: [-0.08, 0, 0],
        Tail_01: [0.04, wave * 0.22, 0],
        Tail_02: [0, Math.sin(p - 0.6) * 0.28, 0],
        Tail_03: [0, Math.sin(p - 1.2) * 0.34, 0],
        Tail_04: [0, Math.sin(p - 1.8) * 0.38, 0],
        Thigh_L: [-0.25 + Math.sin(p) * 0.55, 0, 0],
        Shin_L: [0.55 + Math.cos(p) * 0.35, 0, 0],
        Foot_L: [-0.35, 0, 0],
        Thigh_R: [-0.25 - Math.sin(p) * 0.55, 0, 0],
        Shin_R: [0.55 - Math.cos(p) * 0.35, 0, 0],
        Foot_R: [-0.35, 0, 0],
        Arm_L: [0.3 + Math.cos(p) * 0.45, 0, 0.2],
        Arm_R: [0.3 - Math.cos(p) * 0.45, 0, -0.2]
      }
    };
  }));

  // 5b. Jump (pre-jump crouch coil -> hindleg launch extension -> tucked airborne hold -> landing settle)
  clips.push(sampleClip('Jump', 0.875, false, (u) => {
    const coil = smoothstep(0.0, 0.14, u) * (1 - smoothstep(0.14, 0.28, u));
    const push = smoothstep(0.14, 0.28, u) * (1 - smoothstep(0.28, 0.46, u));
    const air = smoothstep(0.16, 0.36, u) * (1 - smoothstep(0.76, 0.96, u));
    const land = smoothstep(0.78, 0.90, u) * (1 - smoothstep(0.90, 1.0, u));
    return {
      pelvisPos: [
        hipRest[0],
        hipRest[1] - coil * 0.16 + air * (isRaptor ? 0.12 : isQuad ? 0.06 : 0.08) - land * 0.12,
        hipRest[2] + push * 0.10
      ],
      rot: {
        Pelvis: [-push * 0.12 + air * 0.06 + land * 0.08, 0, 0],
        Spine_01: [coil * 0.14 - push * 0.20 - air * 0.08 + land * 0.12, 0, 0],
        Neck_01: [-push * 0.16 + air * 0.14, 0, 0],
        Neck_02: [air * 0.10, 0, 0],
        Head: [push * 0.10 - air * 0.12, 0, 0],
        Jaw: [push * 0.22 + air * 0.10, 0, 0],
        Tail_01: [push * 0.16 - air * 0.12, 0, 0],
        Tail_02: [-air * 0.08, 0, 0],
        Tail_03: [-air * 0.06, 0, 0],
        Thigh_L: [-coil * 0.38 + push * 0.52 - air * 0.68 - land * 0.32, 0, 0],
        Shin_L: [coil * 0.72 - push * 0.48 + air * 1.18 + land * 0.62, 0, 0],
        Foot_L: [push * 0.45 - air * 0.55, 0, 0],
        Thigh_R: [-coil * 0.38 + push * 0.52 - air * 0.68 - land * 0.32, 0, 0],
        Shin_R: [coil * 0.72 - push * 0.48 + air * 1.18 + land * 0.62, 0, 0],
        Foot_R: [push * 0.45 - air * 0.55, 0, 0],
        Arm_L: isRaptor
          ? [-air * 0.48, 0, 0.68 * air]
          : isQuad
            ? [-coil * 0.32 + push * 0.42 - air * 0.65 - land * 0.28, 0, 0]
            : [0.35 - air * 0.25, 0, 0],
        Wing_L: isRaptor
          ? [air * 0.24, 0, 0.32 * air]
          : isQuad
            ? [air * 0.95 + coil * 0.45, 0, 0]
            : [-0.20, 0, 0],
        Arm_R: isRaptor
          ? [-air * 0.48, 0, -0.68 * air]
          : isQuad
            ? [-coil * 0.32 + push * 0.42 - air * 0.65 - land * 0.28, 0, 0]
            : [0.35 - air * 0.25, 0, 0],
        Wing_R: isRaptor
          ? [air * 0.24, 0, -0.32 * air]
          : isQuad
            ? [air * 0.95 + coil * 0.45, 0, 0]
            : [-0.20, 0, 0]
      }
    };
  }));

  // 6. Bite_Attack
  clips.push(sampleClip('Bite_Attack', 0.625, false, (u) => {
    const wind = smoothstep(0.0, 0.28, u) * (1 - smoothstep(0.28, 0.55, u));
    const strike = Math.sin(smoothstep(0.25, 0.65, u) * Math.PI);
    const recover = 1 - smoothstep(0.65, 1.0, u);
    const snap = strike * recover;
    return {
      pelvisPos: [hipRest[0], hipRest[1] - strike * 0.12, hipRest[2] + strike * 0.28],
      rot: {
        Spine_01: [-wind * 0.18 + strike * 0.26, 0, 0],
        Neck_01: [-wind * 0.28 + strike * 0.30, 0, 0],
        Neck_02: [-wind * 0.22 + strike * 0.22, 0, 0],
        Head: [-wind * 0.15 + (isQuad ? -strike * 0.35 : strike * 0.18), 0, 0],
        Jaw: [isQuad ? 0.08 : (wind * 0.45 + snap * 0.62), 0, 0],
        Tail_01: [strike * 0.14, 0, 0],
        Tail_02: [strike * 0.10, 0, 0]
      }
    };
  }));

  // 7. Secondary_Attack (Crush / Pounce-Latch / Gore Sweep)
  clips.push(sampleClip('Secondary_Attack', 0.75, false, (u) => {
    const coil = smoothstep(0.0, 0.26, u) * (1 - smoothstep(0.26, 0.48, u));
    const lunge = Math.sin(smoothstep(0.24, 0.80, u) * Math.PI);
    const sweep = Math.sin(smoothstep(0.30, 0.85, u) * Math.PI * 2);
    return {
      pelvisPos: [
        hipRest[0],
        hipRest[1] - coil * 0.26 + (isRaptor ? lunge * 0.45 : -lunge * 0.16),
        hipRest[2] + lunge * 0.36
      ],
      rot: {
        Spine_01: [coil * 0.12 + lunge * 0.28, sweep * 0.14, 0],
        Neck_01: [isQuad ? lunge * 0.42 : -coil * 0.22 + lunge * 0.22, sweep * 0.20, 0],
        Neck_02: [isQuad ? -lunge * 0.28 : lunge * 0.18, sweep * 0.18, 0],
        Head: [isQuad ? (0.45 - lunge * 0.85) : lunge * 0.15, sweep * 0.22, sweep * 0.18],
        Jaw: [isQuad ? 0.10 : lunge * 0.68, 0, 0],
        Thigh_L: [isRaptor ? (-coil * 0.55 - lunge * 0.65) : -lunge * 0.25, 0, 0],
        Shin_L: [isRaptor ? (coil * 0.90 + lunge * 0.45) : lunge * 0.35, 0, 0],
        Foot_L: [isRaptor ? -lunge * 0.55 : 0, 0, 0],
        Thigh_R: [isRaptor ? (-coil * 0.55 - lunge * 0.65) : lunge * 0.20, 0, 0],
        Shin_R: [isRaptor ? (coil * 0.90 + lunge * 0.45) : 0.15, 0, 0],
        Arm_L: [isRaptor ? -lunge * 0.75 : 0.25, 0, isRaptor ? 0.65 * lunge : 0],
        Arm_R: [isRaptor ? -lunge * 0.75 : 0.25, 0, isRaptor ? -0.65 * lunge : 0]
      }
    };
  }));

  // 8. Eat
  clips.push(sampleClip('Eat', 1.25, true, (u) => {
    const p = u * Math.PI * 2;
    const tear = Math.sin(p);
    const chomp = 0.5 + 0.5 * Math.sin(p * 2);
    return {
      pelvisPos: [hipRest[0], hipRest[1] - 0.16, hipRest[2]],
      rot: {
        Spine_01: [0.38 + tear * 0.08, 0, 0],
        Neck_01: [0.34 + tear * 0.10, Math.sin(p) * 0.10, 0],
        Neck_02: [0.26 - tear * 0.08, 0, 0],
        Head: [0.22 + tear * 0.12, Math.sin(p) * 0.14, Math.cos(p) * 0.08],
        Jaw: [0.12 + chomp * 0.42, 0, 0],
        Tail_01: [-0.14, Math.sin(p) * 0.06, 0],
        Thigh_L: [-0.22, 0, 0],
        Shin_L: [0.34, 0, 0],
        Thigh_R: [-0.22, 0, 0],
        Shin_R: [0.34, 0, 0]
      }
    };
  }));

  // 9. Drink
  clips.push(sampleClip('Drink', 1.5, true, (u) => {
    const p = u * Math.PI * 2;
    const sip = Math.sin(p * 2);
    return {
      pelvisPos: [hipRest[0], hipRest[1] - 0.20, hipRest[2]],
      rot: {
        Spine_01: [0.42 + sip * 0.03, 0, 0],
        Neck_01: [0.40 + sip * 0.04, 0, 0],
        Neck_02: [0.30 + sip * 0.05, 0, 0],
        Head: [0.18 + sip * 0.08, 0, 0],
        Jaw: [0.08 + Math.max(0, sip) * 0.16, 0, 0],
        Tail_01: [-0.16, Math.sin(p) * 0.04, 0],
        Thigh_L: [-0.26, 0, 0],
        Shin_L: [0.42, 0, 0],
        Thigh_R: [-0.26, 0, 0],
        Shin_R: [0.42, 0, 0]
      }
    };
  }));

  // 10. Rest_Sleep (tucked curl onto ground)
  clips.push(sampleClip('Rest_Sleep', 2.5, true, (u) => {
    const p = u * Math.PI * 2;
    const breath = Math.sin(p);
    const lowY = isRaptor ? 0.46 : isQuad ? 0.96 : 0.95;
    return {
      pelvisPos: [hipRest[0], lowY + breath * 0.02, hipRest[2]],
      rot: {
        Pelvis: [0.06, 0, 0.18],
        Spine_01: [0.08 + breath * 0.025, 0.24, 0],
        Neck_01: [0.22, 0.35, 0],
        Neck_02: [0.28, 0.40, 0],
        Head: [0.18, 0.35, -0.15],
        Jaw: [0.03, 0, 0],
        Tail_01: [-0.12, -0.32, 0],
        Tail_02: [0, -0.45, 0],
        Tail_03: [0, -0.48, 0],
        Tail_04: [0, -0.42, 0],
        Thigh_L: [-1.15, 0, 0.12],
        Shin_L: [1.95, 0, 0],
        Foot_L: [-0.85, 0, 0],
        Thigh_R: [-1.15, 0, -0.12],
        Shin_R: [1.95, 0, 0],
        Foot_R: [-0.85, 0, 0],
        Arm_L: [isQuad ? -0.95 : 0.45, 0, 0],
        Wing_L: [isQuad ? 1.55 : -0.35, 0, 0],
        Arm_R: [isQuad ? -0.95 : 0.45, 0, 0],
        Wing_R: [isQuad ? 1.55 : -0.35, 0, 0]
      }
    };
  }));

  // 11. Call_Broadcast (deep chest inhale -> full-body towering roar/bellow -> heavy recover)
  clips.push(sampleClip('Call_Broadcast', 1.333, false, (u) => {
    const inhale = smoothstep(0.0, 0.14, u) * (1 - smoothstep(0.14, 0.28, u));
    const arch = Math.sin(smoothstep(0.14, 0.88, u) * Math.PI);
    const recover = 1 - smoothstep(0.84, 1.0, u);
    const trem = Math.sin(u * Math.PI * 10) * arch;
    const sweep = Math.sin(u * Math.PI * 2.2) * arch;
    return {
      pelvisPos: [
        hipRest[0],
        hipRest[1] - inhale * 0.12 + arch * (isQuad ? 0.08 : 0.14),
        hipRest[2] + arch * 0.12
      ],
      rot: {
        Pelvis: [-arch * 0.07 + inhale * 0.06, sweep * 0.05, 0],
        Spine_01: [inhale * 0.10 - arch * (isQuad ? 0.14 : 0.24), sweep * 0.06, 0],
        Neck_01: [inhale * 0.12 - arch * (isQuad ? 0.24 : 0.38), sweep * 0.10 + trem * 0.025, 0],
        Neck_02: [-arch * (isQuad ? 0.18 : 0.30), sweep * 0.08, 0],
        Head: [-arch * (isQuad ? 0.34 : 0.32) + trem * 0.03, sweep * 0.14 + trem * 0.035, 0],
        Jaw: [inhale * 0.12 + arch * (isQuad ? 0.38 : 0.78) * recover + Math.max(0, trem) * 0.05, 0, 0],
        Frill: [isQuad ? -0.20 * arch : 0, 0, trem * 0.04],
        Tail_01: [arch * 0.18, -sweep * 0.08, 0],
        Tail_02: [arch * 0.10, -sweep * 0.12, 0],
        Arm_L: [isRaptor ? -0.35 * arch : 0.12 * arch, 0, isRaptor ? 0.55 * arch : 0],
        Wing_L: [isRaptor ? 0.22 * arch : 0, 0, isRaptor ? 0.28 * arch : 0],
        Arm_R: [isRaptor ? -0.35 * arch : 0.12 * arch, 0, isRaptor ? -0.55 * arch : 0],
        Wing_R: [isRaptor ? 0.22 * arch : 0, 0, isRaptor ? -0.28 * arch : 0]
      }
    };
  }));

  // 12. Call_Friendly (warm head bob & tail wag)
  clips.push(sampleClip('Call_Friendly', 1.0, false, (u) => {
    const env = Math.sin(u * Math.PI);
    const bob = Math.sin(u * Math.PI * 4) * env;
    return {
      pelvisPos: [hipRest[0], hipRest[1], hipRest[2]],
      rot: {
        Neck_01: [-0.08 * env + bob * 0.12, Math.sin(u * Math.PI * 2) * 0.16, 0],
        Head: [bob * 0.18, Math.sin(u * Math.PI * 2) * 0.18, 0],
        Jaw: [0.24 * env, 0, 0],
        Tail_01: [0, Math.sin(u * Math.PI * 4) * 0.22 * env, 0],
        Tail_02: [0, Math.sin(u * Math.PI * 4 - 0.5) * 0.26 * env, 0]
      }
    };
  }));

  // 13. Call_Threat (low intimidating flare / wing spread / frill threat dip & stamp)
  clips.push(sampleClip('Call_Threat', 0.875, false, (u) => {
    const env = Math.sin(smoothstep(0.02, 0.96, u) * Math.PI);
    const shake = Math.sin(u * Math.PI * 6) * env;
    const stampLift = isQuad ? Math.sin(smoothstep(0.18, 0.52, u) * Math.PI) : 0;
    const snap = smoothstep(0.55, 0.72, u) * (1 - smoothstep(0.72, 0.92, u));
    return {
      pelvisPos: [hipRest[0], hipRest[1] - env * (isQuad ? 0.18 : 0.24) + stampLift * 0.06, hipRest[2]],
      rot: {
        Pelvis: [env * 0.08, shake * 0.05, 0],
        Spine_01: [env * 0.26, shake * 0.07, 0],
        Neck_01: [env * 0.22, shake * 0.16, 0],
        Neck_02: [env * 0.12, shake * 0.14, 0],
        Head: [-env * (isQuad ? 0.08 : 0.16), shake * 0.22, shake * 0.12],
        Jaw: [isQuad ? 0.24 * env : (0.68 * env * (1 - snap * 0.65)), 0, 0],
        Frill: [isQuad ? -0.26 * env : 0, shake * 0.12, shake * 0.10],
        Tail_01: [env * 0.22, shake * 0.16, 0],
        Arm_L: [isQuad ? (-stampLift * 0.42 + env * 0.12) : -env * 0.42, 0, isRaptor ? env * 0.68 : 0],
        Wing_L: [isQuad ? stampLift * 0.52 : (isRaptor ? env * 0.25 : 0), 0, isRaptor ? env * 0.30 : 0],
        Arm_R: [isQuad ? env * 0.10 : -env * 0.42, 0, isRaptor ? -env * 0.68 : 0],
        Wing_R: [isRaptor ? env * 0.25 : 0, 0, isRaptor ? -env * 0.30 : 0]
      }
    };
  }));

  // 14. Call_Help (high alert lookout + quick distress cries)
  clips.push(sampleClip('Call_Help', 0.917, false, (u) => {
    const env = Math.sin(u * Math.PI);
    const yelp = Math.max(0, Math.sin(u * Math.PI * 4)) * env;
    return {
      pelvisPos: [hipRest[0], hipRest[1] + env * 0.06, hipRest[2]],
      rot: {
        Neck_01: [-env * 0.24, Math.sin(u * Math.PI * 2) * 0.30, 0],
        Neck_02: [-env * 0.18, 0, 0],
        Head: [-yelp * 0.18, Math.sin(u * Math.PI * 2) * 0.35, 0],
        Jaw: [yelp * 0.58, 0, 0],
        Tail_02: [0, Math.sin(u * Math.PI * 6) * 0.22 * env, 0]
      }
    };
  }));

  // 15. Hurt (sharp visceral impact recoil)
  clips.push(sampleClip('Hurt', 0.50, false, (u) => {
    const hit = Math.sin(Math.pow(u, 0.55) * Math.PI);
    return {
      pelvisPos: [hipRest[0] - hit * 0.12, hipRest[1] - hit * 0.15, hipRest[2] - hit * 0.14],
      rot: {
        Pelvis: [-hit * 0.10, hit * 0.18, hit * 0.16],
        Spine_01: [-hit * 0.20, -hit * 0.22, 0],
        Neck_01: [-hit * 0.18, hit * 0.28, -hit * 0.15],
        Head: [-hit * 0.22, hit * 0.25, 0],
        Jaw: [hit * 0.48, 0, 0],
        Tail_01: [hit * 0.15, -hit * 0.25, 0]
      }
    };
  }));

  // 16. Death (collapse onto side carcass rest)
  clips.push(sampleClip('Death', 1.25, false, (u) => {
    const stag = smoothstep(0.0, 0.35, u) * (1 - smoothstep(0.35, 0.55, u));
    const fall = smoothstep(0.22, 0.92, u);
    const groundY = isRaptor ? 0.36 : isQuad ? 0.85 : 0.82;
    return {
      pelvisPos: [
        hipRest[0],
        lerp(hipRest[1], groundY, fall) - stag * 0.15,
        hipRest[2]
      ],
      rot: {
        Pelvis: [stag * 0.12, 0, fall * 1.38],
        Spine_01: [fall * 0.12, fall * 0.18, 0],
        Neck_01: [fall * 0.28 - stag * 0.2, fall * 0.22, 0],
        Neck_02: [fall * 0.22, 0, 0],
        Head: [fall * 0.25, fall * 0.18, -fall * 0.25],
        Jaw: [0.32 * fall, 0, 0],
        Tail_01: [-fall * 0.08, -fall * 0.25, 0],
        Tail_02: [0, -fall * 0.32, 0],
        Tail_03: [0, -fall * 0.28, 0],
        Thigh_L: [-fall * 0.45, 0, fall * 0.35],
        Shin_L: [fall * 0.72, 0, 0],
        Thigh_R: [-fall * 0.20, 0, -fall * 0.25],
        Shin_R: [fall * 0.48, 0, 0],
        Arm_L: [fall * 0.35, 0, fall * 0.40],
        Arm_R: [-fall * 0.25, 0, -fall * 0.35]
      }
    };
  }));

  return clips;
}

// ---------------------------------------------------------------------------
// GLB v2 Binary Assembler
// ---------------------------------------------------------------------------

function assembleSpeciesGlb(speciesId, isLod1) {
  const spec = getSpeciesConfig(speciesId, isLod1);
  const mb = new MeshBuilder();

  buildSpinalLoft(mb, spec);
  buildSpeciesHindLegs(mb, spec);
  buildSpeciesForelimbs(mb, spec);
  buildLowerJawAndTeeth(mb, spec);
  buildEyes(mb, spec);

  if (speciesId === 'trex') buildTrexDetails(mb, spec);
  else if (speciesId === 'dakotaraptor') buildDakotaraptorDetails(mb, spec);
  else buildTriceratopsDetails(mb, spec);

  // Validate grounding at y=0
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < mb.vertexCount; i += 1) {
    const y = mb.positions[i * 3 + 1];
    const z = mb.positions[i * 3 + 2];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  // Shift whole model + non-Root bone Y slightly ONLY if needed so lowest foot vertex sits cleanly at y=0.000
  if (Math.abs(minY) > 1e-4) {
    const yShift = -minY;
    for (let i = 0; i < mb.vertexCount; i += 1) {
      mb.positions[i * 3 + 1] += yShift;
      mb.meta[i].center = [mb.meta[i].center[0], mb.meta[i].center[1] + yShift, mb.meta[i].center[2]];
    }
    for (const bName of BONE_NAMES) {
      if (bName !== 'Root') spec.bones[bName][1] += yShift;
    }
    minY += yShift;
    maxY += yShift;
  }

  const morphDeltas = buildMorphTargetDeltas(mb, spec);
  const animations = buildCanonicalAnimations(spec);
  const pngBuffer = buildNeutralAtlasPng(speciesId);

  // Build binary buffer chunks (all 4-byte aligned)
  const chunks = [];
  const bufferViews = [];
  const accessors = [];
  let binOffset = 0;

  function appendBufferView(buf, target = undefined) {
    const pad = (4 - (binOffset % 4)) % 4;
    if (pad > 0) {
      chunks.push(Buffer.alloc(pad, 0));
      binOffset += pad;
    }
    const bvIdx = bufferViews.length;
    const bv = { buffer: 0, byteOffset: binOffset, byteLength: buf.length };
    if (target !== undefined) bv.target = target;
    bufferViews.push(bv);
    chunks.push(buf);
    binOffset += buf.length;
    return bvIdx;
  }

  function addVecMinMax(typedArr, stride) {
    const min = Array(stride).fill(Infinity);
    const max = Array(stride).fill(-Infinity);
    for (let i = 0; i < typedArr.length; i += stride) {
      for (let c = 0; c < stride; c += 1) {
        const v = typedArr[i + c];
        if (v < min[c]) min[c] = v;
        if (v > max[c]) max[c] = v;
      }
    }
    return { min, max };
  }

  const posArr = new Float32Array(mb.positions);
  const normArr = new Float32Array(mb.normals);
  const uvArr = new Float32Array(mb.uvs);
  const jointArr = new Uint8Array(mb.joints);
  const weightArr = new Float32Array(mb.weights);
  const useUint32 = mb.vertexCount > 65534;
  const idxArr = useUint32 ? new Uint32Array(mb.indices) : new Uint16Array(mb.indices);

  const posBv = appendBufferView(Buffer.from(posArr.buffer), 34962);
  const normBv = appendBufferView(Buffer.from(normArr.buffer), 34962);
  const uvBv = appendBufferView(Buffer.from(uvArr.buffer), 34962);
  const jointBv = appendBufferView(Buffer.from(jointArr.buffer), 34962);
  const weightBv = appendBufferView(Buffer.from(weightArr.buffer), 34962);
  const idxBv = appendBufferView(Buffer.from(idxArr.buffer), 34963);

  const posMinMax = addVecMinMax(posArr, 3);
  const posAcc = accessors.length;
  accessors.push({ bufferView: posBv, componentType: 5126, count: mb.vertexCount, type: 'VEC3', min: posMinMax.min, max: posMinMax.max });
  const normAcc = accessors.length;
  accessors.push({ bufferView: normBv, componentType: 5126, count: mb.vertexCount, type: 'VEC3' });
  const uvAcc = accessors.length;
  accessors.push({ bufferView: uvBv, componentType: 5126, count: mb.vertexCount, type: 'VEC2' });
  const jointAcc = accessors.length;
  accessors.push({ bufferView: jointBv, componentType: 5121, count: mb.vertexCount, type: 'VEC4' });
  const weightAcc = accessors.length;
  accessors.push({ bufferView: weightBv, componentType: 5126, count: mb.vertexCount, type: 'VEC4' });
  const idxAcc = accessors.length;
  accessors.push({ bufferView: idxBv, componentType: useUint32 ? 5125 : 5123, count: idxArr.length, type: 'SCALAR' });

  const morphTargetDefs = [];
  for (const name of MORPH_TARGET_NAMES) {
    const arr = morphDeltas[name];
    const bv = appendBufferView(Buffer.from(arr.buffer), 34962);
    const mm = addVecMinMax(arr, 3);
    const accIdx = accessors.length;
    accessors.push({ bufferView: bv, componentType: 5126, count: mb.vertexCount, type: 'VEC3', min: mm.min, max: mm.max });
    morphTargetDefs.push({ POSITION: accIdx });
  }

  // Column-major inverseBindMatrices: each bone is pure translation in rest pose
  const ibmArr = new Float32Array(BONE_NAMES.length * 16);
  for (let bi = 0; bi < BONE_NAMES.length; bi += 1) {
    const wp = spec.bones[BONE_NAMES[bi]];
    const o = bi * 16;
    ibmArr[o + 0] = 1;
    ibmArr[o + 5] = 1;
    ibmArr[o + 10] = 1;
    ibmArr[o + 12] = -wp[0];
    ibmArr[o + 13] = -wp[1];
    ibmArr[o + 14] = -wp[2];
    ibmArr[o + 15] = 1;
  }
  const ibmBv = appendBufferView(Buffer.from(ibmArr.buffer));
  const ibmAcc = accessors.length;
  accessors.push({ bufferView: ibmBv, componentType: 5126, count: BONE_NAMES.length, type: 'MAT4' });

  // PNG base texture image
  const imgBv = appendBufferView(pngBuffer);

  // Nodes: node 0 is SkinnedMesh node, nodes 1..26 are the 26 bones!
  const nodes = [{ name: `${speciesId}_DinoMesh`, mesh: 0, skin: 0 }];
  const boneChildren = Object.fromEntries(BONE_NAMES.map((n) => [n, []]));
  for (const bName of BONE_NAMES) {
    const pName = BONE_PARENTS[bName];
    if (pName) boneChildren[pName].push(1 + BONE_INDEX[bName]);
  }
  for (const bName of BONE_NAMES) {
    const pName = BONE_PARENTS[bName];
    const wp = spec.bones[bName];
    const pp = pName ? spec.bones[pName] : [0, 0, 0];
    const node = {
      name: bName,
      translation: [
        +(wp[0] - pp[0]).toFixed(6),
        +(wp[1] - pp[1]).toFixed(6),
        +(wp[2] - pp[2]).toFixed(6)
      ]
    };
    if (boneChildren[bName].length > 0) {
      node.children = boneChildren[bName];
    }
    nodes.push(node);
  }

  // Animations
  const gltfAnimations = [];
  for (const clip of animations) {
    const timeBv = appendBufferView(Buffer.from(clip.times.buffer));
    const timeAcc = accessors.length;
    accessors.push({
      bufferView: timeBv,
      componentType: 5126,
      count: clip.times.length,
      type: 'SCALAR',
      min: [clip.times[0]],
      max: [clip.times[clip.times.length - 1]]
    });

    const samplers = [];
    const channels = [];
    for (const trk of clip.tracks) {
      const valArr = new Float32Array(trk.values);
      const valBv = appendBufferView(Buffer.from(valArr.buffer));
      const valAcc = accessors.length;
      accessors.push({
        bufferView: valBv,
        componentType: 5126,
        count: clip.times.length,
        type: trk.prop === 'rotation' ? 'VEC4' : 'VEC3'
      });
      const sampIdx = samplers.length;
      samplers.push({ input: timeAcc, output: valAcc, interpolation: 'LINEAR' });
      channels.push({
        sampler: sampIdx,
        target: { node: 1 + BONE_INDEX[trk.boneName], path: trk.prop }
      });
    }
    gltfAnimations.push({ name: clip.name, samplers, channels });
  }

  // Pad final BIN chunk to 4 bytes
  const binPad = (4 - (binOffset % 4)) % 4;
  if (binPad > 0) {
    chunks.push(Buffer.alloc(binPad, 0));
    binOffset += binPad;
  }
  const binBuf = Buffer.concat(chunks);

  const gltf = {
    asset: {
      version: '2.0',
      generator: 'ThyKingdomCome-PaleoBuilder-1.0'
    },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes,
    meshes: [
      {
        name: `${speciesId}_Mesh`,
        weights: MORPH_TARGET_NAMES.map(() => 0),
        extras: { targetNames: [...MORPH_TARGET_NAMES] },
        primitives: [
          {
            attributes: {
              POSITION: posAcc,
              NORMAL: normAcc,
              TEXCOORD_0: uvAcc,
              JOINTS_0: jointAcc,
              WEIGHTS_0: weightAcc
            },
            indices: idxAcc,
            material: 0,
            targets: morphTargetDefs
          }
        ]
      }
    ],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
    images: [{ mimeType: 'image/png', bufferView: imgBv }],
    textures: [{ sampler: 0, source: 0 }],
    materials: [
      {
        name: `${speciesId}_Atlas`,
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          roughnessFactor: 0.84,
          metallicFactor: 0.02
        }
      }
    ],
    skins: [
      {
        name: `${speciesId}_Rig`,
        inverseBindMatrices: ibmAcc,
        skeleton: 1,
        joints: BONE_NAMES.map((_, i) => 1 + i)
      }
    ],
    animations: gltfAnimations,
    buffers: [{ byteLength: binBuf.length }],
    bufferViews,
    accessors
  };

  const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
  const jsonChunk = Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]);

  const totalLen = 12 + 8 + jsonChunk.length + 8 + binBuf.length;
  const glb = Buffer.alloc(totalLen);
  glb.writeUInt32LE(GLB_MAGIC, 0);
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(totalLen, 8);
  glb.writeUInt32LE(jsonChunk.length, 12);
  glb.writeUInt32LE(CHUNK_JSON, 16);
  jsonChunk.copy(glb, 20);
  glb.writeUInt32LE(binBuf.length, 20 + jsonChunk.length);
  glb.writeUInt32LE(CHUNK_BIN, 24 + jsonChunk.length);
  binBuf.copy(glb, 28 + jsonChunk.length);

  return {
    glb,
    stats: {
      species: speciesId,
      isLod1,
      tier: spec.tier,
      vertices: mb.vertexCount,
      triangles: mb.triangleCount,
      bones: BONE_NAMES.length,
      morphTargets: MORPH_TARGET_NAMES.length,
      clips: gltfAnimations.length,
      boundsY: [+minY.toFixed(4), +maxY.toFixed(4)],
      boundsZ: [+minZ.toFixed(4), +maxZ.toFixed(4)]
    }
  };
}

// ---------------------------------------------------------------------------
// Main Build & Compression Driver
// ---------------------------------------------------------------------------

const TARGET_RANGES = {
  'trex.glb': { tier: 'adult', minTris: 16000, maxTris: 28000 },
  'trex_lod1.glb': { tier: 'lod1', minTris: 2400, maxTris: 4200 },
  'dakotaraptor.glb': { tier: 'juvenile', minTris: 16000, maxTris: 26000 },
  'dakotaraptor_lod1.glb': { tier: 'lod1', minTris: 2400, maxTris: 4200 },
  'triceratops.glb': { tier: 'adult', minTris: 16000, maxTris: 28000 },
  'triceratops_lod1.glb': { tier: 'lod1', minTris: 2400, maxTris: 4200 }
};

function main() {
  fs.mkdirSync(BUILD_DIR, { recursive: true });
  fs.mkdirSync(MODELS_DIR, { recursive: true });

  const jobs = [
    { species: 'trex', isLod1: false, file: 'trex.glb' },
    { species: 'trex', isLod1: true, file: 'trex_lod1.glb' },
    { species: 'dakotaraptor', isLod1: false, file: 'dakotaraptor.glb' },
    { species: 'dakotaraptor', isLod1: true, file: 'dakotaraptor_lod1.glb' },
    { species: 'triceratops', isLod1: false, file: 'triceratops.glb' },
    { species: 'triceratops', isLod1: true, file: 'triceratops_lod1.glb' }
  ];

  const results = [];
  for (const job of jobs) {
    const rawPath = path.join(BUILD_DIR, job.file);
    const outPath = path.join(MODELS_DIR, job.file);
    const { glb, stats } = assembleSpeciesGlb(job.species, job.isLod1);
    fs.writeFileSync(rawPath, glb);

    const budget = TARGET_RANGES[job.file];
    if (stats.triangles < budget.minTris || stats.triangles > budget.maxTris) {
      throw new Error(
        `Triangle count ${stats.triangles} for ${job.file} outside required [${budget.minTris}, ${budget.maxTris}]`
      );
    }

    runGltfpack(rawPath, outPath);
    const compressedBuf = fs.readFileSync(outPath);
    const report = inspectGlbBuffer(compressedBuf, { tier: budget.tier, requireMeshopt: true });

    if (!report.ok) {
      throw new Error(`Compression validation failed for ${job.file}: ${report.errors.join('; ')}`);
    }
    if (report.meshes !== 1 || report.materials !== 1) {
      throw new Error(`${job.file} expected 1 mesh / 1 material, got ${report.meshes} / ${report.materials}`);
    }
    if (report.morphTargets.length !== 5) {
      throw new Error(`${job.file} missing morph targets: ${JSON.stringify(report.morphTargets)}`);
    }
    if (report.clips.length !== CANONICAL_CLIPS.size) {
      throw new Error(`${job.file} expected ${CANONICAL_CLIPS.size} clips, got ${report.clips.length}`);
    }

    results.push({
      file: job.file,
      tier: report.tier,
      triangles: report.triangles,
      bones: report.bones,
      bytes: report.bytes,
      meshes: report.meshes,
      materials: report.materials,
      morphTargets: report.morphTargets,
      clipsCount: report.clips.length,
      boundsY: stats.boundsY,
      boundsZ: stats.boundsZ
    });
  }

  console.log(JSON.stringify(results, null, 2));
}

if (require.main === module) {
  main();
}

module.exports = {
  BONE_NAMES,
  MORPH_TARGET_NAMES,
  assembleSpeciesGlb
};
