import * as THREE from 'three';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-8) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / span, 0, 1);
  return t * t * (3 - 2 * t);
}

function wrapAngleDelta(delta) {
  return Math.atan2(Math.sin(delta), Math.cos(delta));
}

function expDampFactor(rate, dt) {
  return 1 - Math.exp(-rate * dt);
}

function quatMatches(a, b, eps = 1e-5) {
  return (
    Math.abs(a.x - b.x) <= eps &&
    Math.abs(a.y - b.y) <= eps &&
    Math.abs(a.z - b.z) <= eps &&
    Math.abs(a.w - b.w) <= eps
  );
}

const GLB_GUARDED_BONES = [
  'Spine_01',
  'Spine_02',
  'Neck_01',
  'Neck_02',
  'Head',
  'Tail_01',
  'Tail_02',
  'Tail_03',
  'Tail_04'
];

// Longitudinal (+Z) and lateral (+X) probe half-spans in meters at unit adult GLB scale
const SPECIES_PROBE_SPANS = {
  trex: { x: 1.35, z: 2.35 },
  dakotaraptor: { x: 0.78, z: 1.15 },
  triceratops: { x: 1.28, z: 1.92 }
};

// Species-weighted spring & spine lean profiles
const SPECIES_KINEMATICS = {
  trex: { stiffness: 26, damping: 5.2, gain: 0.16, maxLag: 0.36, spineLean: 0.92, bankMult: 0.85 },
  dakotaraptor: { stiffness: 62, damping: 7.4, gain: 0.19, maxLag: 0.44, spineLean: 1.18, bankMult: 1.25 },
  triceratops: { stiffness: 44, damping: 9.2, gain: 0.10, maxLag: 0.22, spineLean: 0.65, bankMult: 0.65 }
};

const TAIL_SEGMENT_WEIGHTS = [0.36, 0.52, 0.66, 0.80];

/**
 * 1. DinoKinematicsController
 * Drives 4-point terrain slope alignment, yaw angular velocity spine/neck banking,
 * species-weighted spring-damped tail inertia, and rest-quaternion protection
 * for GLB AnimationMixer bones and procedural fallback rigs.
 */
export class DinoKinematicsController {
  constructor() {
    this._scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._scratchQuat = new THREE.Quaternion();
    this._rigGuards = new WeakMap();
  }

  _getRigGuard(rig) {
    let guard = this._rigGuards.get(rig);
    if (!guard) {
      guard = Object.create(null);
      this._rigGuards.set(rig, guard);
    }
    return guard;
  }

  _applyBoneAdditive(bone, key, guard, rx, ry, rz) {
    if (!bone || !bone.quaternion) return;

    let entry = guard[key];
    if (!entry) {
      entry = {
        base: bone.quaternion.clone(),
        written: bone.quaternion.clone(),
        hasWritten: false
      };
      guard[key] = entry;
    }

    if (entry.hasWritten) {
      if (quatMatches(bone.quaternion, entry.written)) {
        // AnimationClip did not key/overwrite this bone this frame; restore base before re-applying delta
        bone.quaternion.copy(entry.base);
      } else {
        // AnimationMixer (or upstream pose step) updated this bone; capture fresh base pose
        entry.base.copy(bone.quaternion);
      }
    } else {
      entry.base.copy(bone.quaternion);
    }

    this._scratchEuler.set(rx, ry, rz, 'YXZ');
    this._scratchQuat.setFromEuler(this._scratchEuler);
    bone.quaternion.multiply(this._scratchQuat).normalize();
    entry.written.copy(bone.quaternion);
    entry.hasWritten = true;
  }

  updateSlopeAndSpine(dino, dt, options = {}) {
    if (!dino || !dino.rig || !dino.rig.root) return;
    const opts = options || {};
    const getTerrainHeight = opts.getTerrainHeight;
    if (typeof getTerrainHeight !== 'function') return;
    if (!Number.isFinite(dt) || dt <= 0) return;

    const waterY = Number.isFinite(opts.waterY) ? opts.waterY : -1.2;
    const safeDt = clamp(dt, 1e-4, 0.08);
    const rig = dino.rig;
    const root = rig.root;
    const species = dino.species || 'trex';
    const isGlb = Boolean(rig.isGlb);

    const x = Number.isFinite(dino.x) ? dino.x : (dino.pos && Number.isFinite(dino.pos.x) ? dino.pos.x : 0);
    const y = Number.isFinite(dino.y) ? dino.y : (dino.pos && Number.isFinite(dino.pos.y) ? dino.pos.y : 0);
    const z = Number.isFinite(dino.z) ? dino.z : (dino.pos && Number.isFinite(dino.pos.z) ? dino.pos.z : 0);
    const yaw = Number.isFinite(dino.yaw)
      ? dino.yaw
      : (Number.isFinite(dino.heading)
        ? dino.heading
        : (dino.group && dino.group.rotation
          ? dino.group.rotation.y
          : (root.rotation ? root.rotation.y : 0)));

    const rawScale = root.scale && Number.isFinite(root.scale.y) && root.scale.y > 0
      ? root.scale.y
      : (Number.isFinite(dino.scale) && dino.scale > 0 ? dino.scale : 1.0);
    const dinoScale = isGlb
      ? rawScale
      : (species === 'dakotaraptor' ? rawScale * 0.72 : rawScale * 0.44);

    // --- 4-Point Terrain Slope Alignment ---
    const spans = SPECIES_PROBE_SPANS[species] || SPECIES_PROBE_SPANS.trex;
    const spanX = Math.max(0.32, spans.x * dinoScale);
    const spanZ = Math.max(0.45, spans.z * dinoScale);
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    const hC = getTerrainHeight(x, z);
    const fallbackH = Number.isFinite(hC) ? hC : y;
    const hFRaw = getTerrainHeight(x + sinY * spanZ, z + cosY * spanZ);
    const hBRaw = getTerrainHeight(x - sinY * spanZ, z - cosY * spanZ);
    const hLRaw = getTerrainHeight(x + cosY * spanX, z - sinY * spanX);
    const hRRaw = getTerrainHeight(x - cosY * spanX, z + sinY * spanX);

    const hF = Number.isFinite(hFRaw) ? hFRaw : fallbackH;
    const hB = Number.isFinite(hBRaw) ? hBRaw : fallbackH;
    const hL = Number.isFinite(hLRaw) ? hLRaw : fallbackH;
    const hR = Number.isFinite(hRRaw) ? hRRaw : fallbackH;

    // Model +Z is forward, +X is left:
    // Uphill (hF > hB) -> nose tilts up (-rotation.x); higher left bank (hL > hR) -> +rotation.z
    let targetPitch = clamp(-Math.atan2(hF - hB, 2 * spanZ), -0.44, 0.44);
    let targetRoll = clamp(Math.atan2(hL - hR, 2 * spanX), -0.26, 0.26);

    const waterDepth = Number.isFinite(hC) ? Math.max(0, waterY - hC) : 0;
    const isSwimming = dino.gait === 'swim' || waterDepth > Math.max(0.48, dinoScale * 0.72);
    const explicitJump = Number.isFinite(dino.jumpY);
    const heightAboveGround = explicitJump ? dino.jumpY : Math.max(0, y - fallbackH);
    const isAirborne = (dino.grounded === false) || (explicitJump ? dino.jumpY > 0.12 : (heightAboveGround > 0.22 && !isSwimming));

    let groundBlend = 1.0;
    if (isAirborne) {
      groundBlend = 0.0;
    } else if (explicitJump && dino.jumpY > 0.02) {
      groundBlend = 1.0 - smoothstep(0.02, 0.12, dino.jumpY);
    }
    if (isSwimming) {
      groundBlend = Math.min(groundBlend, 0.15);
    }

    targetPitch *= groundBlend;
    targetRoll *= groundBlend;

    if (!Number.isFinite(dino._terrainPitch)) dino._terrainPitch = 0;
    if (!Number.isFinite(dino._terrainRoll)) dino._terrainRoll = 0;

    const slopeRate = groundBlend < 0.5 ? 7.5 : (species === 'dakotaraptor' ? 12.0 : 9.0);
    const slopeAlpha = expDampFactor(slopeRate, safeDt);
    dino._terrainPitch += (targetPitch - dino._terrainPitch) * slopeAlpha;
    dino._terrainRoll += (targetRoll - dino._terrainRoll) * slopeAlpha;

    if (root.rotation) {
      if (root.rotation.order !== 'YXZ') root.rotation.order = 'YXZ';
      root.rotation.x = dino._terrainPitch;
      root.rotation.z = dino._terrainRoll;
    }

    // --- Turn Rate & Spine / Neck Leaning + Spring-Damped Tail Inertia ---
    if (!Number.isFinite(dino._prevYaw)) dino._prevYaw = yaw;
    const dYaw = wrapAngleDelta(yaw - dino._prevYaw);
    dino._prevYaw = yaw;

    const isInactive = dino.alive === false || dino.sleeping === true || dino.resting === true;
    const rawTurnRate = isInactive ? 0 : clamp(dYaw / safeDt, -6.5, 6.5);
    if (!Number.isFinite(dino._smoothTurnRate)) dino._smoothTurnRate = 0;
    dino._smoothTurnRate += (rawTurnRate - dino._smoothTurnRate) * expDampFactor(10.5, safeDt);

    const kCfg = SPECIES_KINEMATICS[species] || SPECIES_KINEMATICS.trex;
    const gNorm = clamp(Number.isFinite(dino.growth) ? dino.growth : 0.65, 0.08, 1.2);
    const stiffness = kCfg.stiffness * (1.15 - gNorm * 0.20);
    const damping = kCfg.damping;
    const airAtten = isAirborne ? 0.5 : 1.0;

    if (!Number.isFinite(dino._tailLag)) dino._tailLag = 0;
    if (!Number.isFinite(dino._tailVel)) dino._tailVel = 0;

    const targetTailLag = isInactive
      ? 0
      : clamp(dino._smoothTurnRate * kCfg.gain * airAtten, -kCfg.maxLag, kCfg.maxLag);

    const subSteps = safeDt > 0.025 ? 2 : 1;
    const subDt = safeDt / subSteps;
    for (let s = 0; s < subSteps; s += 1) {
      const springForce = (targetTailLag - dino._tailLag) * stiffness - dino._tailVel * damping;
      dino._tailVel = clamp(dino._tailVel + springForce * subDt, -6.0, 6.0);
      dino._tailLag = clamp(dino._tailLag + dino._tailVel * subDt, -kCfg.maxLag * 1.25, kCfg.maxLag * 1.25);
    }

    const speed = Number.isFinite(dino.speed) ? dino.speed : 0;
    const sprintSpeed = dino.stats && Number.isFinite(dino.stats.sprintSpeed) && dino.stats.sprintSpeed > 0
      ? dino.stats.sprintSpeed
      : 14.0;
    const speedNorm = clamp(speed / sprintSpeed, 0, 1.2);
    const turnVal = isInactive ? 0 : dino._smoothTurnRate * airAtten;
    const lean = kCfg.spineLean;
    const bank = kCfg.bankMult * (0.35 + 0.65 * speedNorm);
    const tailLag = dino._tailLag;

    const guard = this._getRigGuard(rig);
    const boneMap = rig.boneMap;
    let modulatedGlbBone = false;

    if (boneMap) {
      for (let i = 0; i < GLB_GUARDED_BONES.length; i += 1) {
        const bName = GLB_GUARDED_BONES[i];
        const bone = boneMap[bName];
        if (!bone) continue;
        modulatedGlbBone = true;

        let rx = 0;
        let ry = 0;
        let rz = 0;
        if (bName === 'Spine_01') {
          ry = clamp(turnVal * 0.048 * lean, -0.15, 0.15);
          rz = clamp(-turnVal * 0.045 * bank, -0.14, 0.14);
        } else if (bName === 'Spine_02') {
          ry = clamp(turnVal * 0.042 * lean, -0.13, 0.13);
          rz = clamp(-turnVal * 0.032 * bank, -0.11, 0.11);
        } else if (bName === 'Neck_01') {
          ry = clamp(turnVal * 0.088 * lean, -0.25, 0.25);
          rz = clamp(-turnVal * 0.036 * bank, -0.11, 0.11);
        } else if (bName === 'Neck_02') {
          ry = clamp(turnVal * 0.080 * lean, -0.22, 0.22);
        } else if (bName === 'Head') {
          ry = clamp(turnVal * 0.095 * lean, -0.26, 0.26);
          rz = clamp(-turnVal * 0.045 * bank, -0.12, 0.12);
        } else if (bName === 'Tail_01') {
          ry = clamp(tailLag * TAIL_SEGMENT_WEIGHTS[0], -0.22, 0.22);
          rz = clamp(tailLag * 0.10 * bank, -0.10, 0.10);
        } else if (bName === 'Tail_02') {
          ry = clamp(tailLag * TAIL_SEGMENT_WEIGHTS[1], -0.28, 0.28);
        } else if (bName === 'Tail_03') {
          ry = clamp(tailLag * TAIL_SEGMENT_WEIGHTS[2], -0.34, 0.34);
        } else if (bName === 'Tail_04') {
          ry = clamp(tailLag * TAIL_SEGMENT_WEIGHTS[3], -0.40, 0.40);
        }
        this._applyBoneAdditive(bone, bName, guard, rx, ry, rz);
      }
    }

    if (!modulatedGlbBone) {
      // Procedural fallback rig support (rig.parts or createDinoRig pivot hierarchy)
      const parts = rig.parts;
      if (parts) {
        if (parts.neck) {
          this._applyBoneAdditive(
            parts.neck,
            'parts_neck',
            guard,
            0,
            clamp(turnVal * 0.14 * lean, -0.35, 0.35),
            clamp(-turnVal * 0.042 * bank, -0.12, 0.12)
          );
        }
        if (parts.head) {
          this._applyBoneAdditive(
            parts.head,
            'parts_head',
            guard,
            0,
            clamp(turnVal * 0.11 * lean, -0.28, 0.28),
            clamp(-turnVal * 0.045 * bank, -0.12, 0.12)
          );
        }
        if (Array.isArray(parts.tailSegments)) {
          for (let i = 0; i < parts.tailSegments.length; i += 1) {
            const seg = parts.tailSegments[i];
            if (!seg) continue;
            const w = TAIL_SEGMENT_WEIGHTS[Math.min(i, TAIL_SEGMENT_WEIGHTS.length - 1)];
            this._applyBoneAdditive(
              seg,
              `parts_tail_${i}`,
              guard,
              0,
              clamp(tailLag * w, -0.40, 0.40),
              i === 0 ? clamp(tailLag * 0.10 * bank, -0.10, 0.10) : 0
            );
          }
        }
      } else {
        if (rig.neckPivot) {
          this._applyBoneAdditive(
            rig.neckPivot,
            'pivot_neck',
            guard,
            0,
            clamp(turnVal * 0.12 * lean, -0.30, 0.30),
            clamp(-turnVal * 0.04 * bank, -0.12, 0.12)
          );
        }
        if (rig.headPivot) {
          this._applyBoneAdditive(
            rig.headPivot,
            'pivot_head',
            guard,
            0,
            clamp(turnVal * 0.10 * lean, -0.26, 0.26),
            clamp(-turnVal * 0.045 * bank, -0.12, 0.12)
          );
        }
        const pivots = [rig.tailBase, rig.tailMid, rig.tailTip];
        for (let i = 0; i < pivots.length; i += 1) {
          if (!pivots[i]) continue;
          this._applyBoneAdditive(
            pivots[i],
            `pivot_tail_${i}`,
            guard,
            0,
            clamp(tailLag * TAIL_SEGMENT_WEIGHTS[i], -0.36, 0.36),
            i === 0 ? clamp(tailLag * 0.10 * bank, -0.10, 0.10) : 0
          );
        }
      }
    }
  }
}

const PARTICLE_VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aAlpha;
attribute float aShape;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vShape;

void main() {
  vUv = uv;
  vColor = aColor;
  vAlpha = aAlpha;
  vShape = aShape;

  if (aAlpha <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  vec4 mvPosition = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
  #endif
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;
}
`;

const PARTICLE_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vShape;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float mask = 0.0;

  if (vShape < 0.5) {
    // Soft organic radial dust / mist puff
    float r = length(p);
    float ang = atan(p.y, p.x);
    float wobble = 0.94 + 0.06 * sin(ang * 3.0 + vColor.g * 9.0);
    mask = smoothstep(wobble, 0.10, r);
    mask = mask * mask;
  } else if (vShape < 1.5) {
    // Directional spray / water foam / arterial droplet streak
    vec2 sp = vec2(p.x * 1.85, p.y * 0.94 + 0.06);
    float r = length(sp);
    float taper = smoothstep(-0.9, 0.55, p.y);
    mask = smoothstep(1.0, 0.16, r) * (0.45 + 0.55 * taper);
  } else {
    // Faceted mud clod / leaf litter / scale fleck
    float r = length(p);
    float ang = atan(p.y, p.x);
    float edge = 0.72 + 0.15 * sin(ang * 3.0 + vColor.r * 14.0) + 0.08 * cos(ang * 5.0);
    mask = smoothstep(edge, edge * 0.42, r);
  }

  float alpha = mask * vAlpha;
  if (alpha < 0.006) discard;

  float topLit = 0.86 + 0.20 * p.y;
  gl_FragColor = vec4(vColor * topLit, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const SURFACE_PALETTES = {
  water: {
    primary: [0xdde8e4, 0xc7dcd8, 0xeef6f4],
    secondary: [0x9eb8b4, 0xb5ccc8]
  },
  mud: {
    primary: [0x3b2f24, 0x4b3c2d, 0x2c231a],
    secondary: [0x695a47, 0x574837]
  },
  forest: {
    primary: [0x594935, 0x6b5a42, 0x4b3d2b],
    secondary: [0x4c5e33, 0x765d34, 0x3b4a28]
  },
  sand: {
    primary: [0xb9a483, 0xa89271, 0xc9b798],
    secondary: [0x8e7a5d, 0xb5a080]
  },
  rock: {
    primary: [0x9a9182, 0x867d6f, 0xb0a798],
    secondary: [0x6e665b, 0xa39a8b]
  },
  dirt: {
    primary: [0x827158, 0x705f48, 0x948268],
    secondary: [0x5c4d3a, 0x8a785f]
  }
};

/**
 * 2. TerrainParticleSystem
 * Single-draw-call InstancedMesh ring-buffer particle pool for surface-tuned
 * footsteps, landing impacts, and combat contact bursts with zero per-frame allocations.
 */
export class TerrainParticleSystem {
  constructor({ maxInstances = 280, isSoftwareGl = false } = {}) {
    const cap = isSoftwareGl
      ? Math.max(32, Math.min(maxInstances, 128))
      : Math.max(16, maxInstances);
    this._capacity = cap;
    this._cursor = 0;
    this._activeCount = 0;
    this._emitDirty = false;
    this._needsClearFlush = false;

    // Flat typed-array particle pool (zero GC during gameplay)
    this._active = new Uint8Array(cap);
    this._px = new Float32Array(cap);
    this._py = new Float32Array(cap);
    this._pz = new Float32Array(cap);
    this._vx = new Float32Array(cap);
    this._vy = new Float32Array(cap);
    this._vz = new Float32Array(cap);
    this._life = new Float32Array(cap);
    this._maxLife = new Float32Array(cap);
    this._startSize = new Float32Array(cap);
    this._endSize = new Float32Array(cap);
    this._gravity = new Float32Array(cap);
    this._drag = new Float32Array(cap);
    this._bounce = new Float32Array(cap);
    this._spin = new Float32Array(cap);
    this._angle = new Float32Array(cap);
    this._alpha0 = new Float32Array(cap);
    this._streakScale = new Float32Array(cap);

    // GPU instanced buffers
    this._alphaArr = new Float32Array(cap);
    this._colorArr = new Float32Array(cap * 3);
    this._shapeArr = new Float32Array(cap);

    this._alphaAttr = new THREE.InstancedBufferAttribute(this._alphaArr, 1);
    this._alphaAttr.setUsage(THREE.DynamicDrawUsage);
    this._colorAttr = new THREE.InstancedBufferAttribute(this._colorArr, 3);
    this._colorAttr.setUsage(THREE.DynamicDrawUsage);
    this._shapeAttr = new THREE.InstancedBufferAttribute(this._shapeArr, 1);
    this._shapeAttr.setUsage(THREE.DynamicDrawUsage);

    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.setAttribute('aAlpha', this._alphaAttr);
    geometry.setAttribute('aColor', this._colorAttr);
    geometry.setAttribute('aShape', this._shapeAttr);

    const material = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      fog: false
    });

    this.mesh = new THREE.InstancedMesh(geometry, material, cap);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;

    // Reusable scratch objects
    this._camQuat = new THREE.Quaternion();
    this._rotQuat = new THREE.Quaternion();
    this._billboardQuat = new THREE.Quaternion();
    this._dummyPos = new THREE.Vector3();
    this._dummyScale = new THREE.Vector3();
    this._dummyMat = new THREE.Matrix4();
    this._axisZ = new THREE.Vector3(0, 0, 1);
    this._scratchColor = new THREE.Color();

    // Initialize zeroed matrices
    this._dummyPos.set(0, 0, 0);
    this._dummyScale.set(0, 0, 0);
    this._dummyMat.compose(this._dummyPos, this._rotQuat, this._dummyScale);
    for (let i = 0; i < cap; i += 1) {
      this.mesh.setMatrixAt(i, this._dummyMat);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  _spawnParticle(
    x, y, z,
    vx, vy, vz,
    startSize, endSize,
    maxLife, gravity, drag, bounce,
    spin, angle, alpha0,
    colorHex, shapeMode, streakScale
  ) {
    const idx = this._cursor;
    this._cursor = (this._cursor + 1) % this._capacity;
    if (this._active[idx] === 0) {
      this._active[idx] = 1;
      this._activeCount += 1;
    }

    this._px[idx] = x;
    this._py[idx] = y;
    this._pz[idx] = z;
    this._vx[idx] = vx;
    this._vy[idx] = vy;
    this._vz[idx] = vz;
    this._life[idx] = 0;
    this._maxLife[idx] = Math.max(0.08, maxLife);
    this._startSize[idx] = startSize;
    this._endSize[idx] = endSize;
    this._gravity[idx] = gravity;
    this._drag[idx] = drag;
    this._bounce[idx] = bounce;
    this._spin[idx] = spin;
    this._angle[idx] = angle;
    this._alpha0[idx] = alpha0;
    this._streakScale[idx] = streakScale;

    this._scratchColor.setHex(colorHex);
    const cOff = idx * 3;
    this._colorArr[cOff] = this._scratchColor.r;
    this._colorArr[cOff + 1] = this._scratchColor.g;
    this._colorArr[cOff + 2] = this._scratchColor.b;
    this._shapeArr[idx] = shapeMode;
    this._alphaArr[idx] = alpha0 * 0.25;

    this._dummyPos.set(x, y, z);
    this._rotQuat.setFromAxisAngle(this._axisZ, angle);
    this._dummyScale.set(startSize * (streakScale > 1 ? 0.62 : 1), startSize * streakScale, 1);
    this._dummyMat.compose(this._dummyPos, this._rotQuat, this._dummyScale);
    this.mesh.setMatrixAt(idx, this._dummyMat);

    this.mesh.count = this._capacity;
    this._emitDirty = true;
    this._needsClearFlush = true;
  }

  emitFootstep({ x = 0, y = 0, z = 0, scale = 1, surface = 'dirt', speedRatio = 1, heading = 0 } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const sc = clamp(Number.isFinite(scale) ? scale : 1, 0.25, 3.2);
    const spd = clamp(Number.isFinite(speedRatio) ? speedRatio : 1, 0.2, 2.0);
    const safeHeading = Number.isFinite(heading) ? heading : 0;
    const surf = SURFACE_PALETTES[surface] ? surface : 'dirt';
    const pal = SURFACE_PALETTES[surf];

    const count = 3 + Math.min(3, Math.floor(spd * 1.9));
    const backX = -Math.sin(safeHeading);
    const backZ = -Math.cos(safeHeading);
    const sideX = Math.cos(safeHeading);
    const sideZ = -Math.sin(safeHeading);

    for (let i = 0; i < count; i += 1) {
      const jitterAng = Math.random() * Math.PI * 2;
      const spreadR = (0.12 + Math.random() * 0.28) * sc;
      const px = x + Math.cos(jitterAng) * spreadR;
      const pz = z + Math.sin(jitterAng) * spreadR;
      const py = y + 0.06 * sc;

      const kick = (0.85 + Math.random() * 1.25) * spd * Math.sqrt(sc);
      const lateral = (Math.random() - 0.5) * 1.45 * spd;

      if (surf === 'water') {
        const isSpray = i % 2 === 0;
        const col = isSpray
          ? pal.primary[i % pal.primary.length]
          : pal.secondary[i % pal.secondary.length];
        this._spawnParticle(
          px, py + 0.05, pz,
          backX * kick * 0.65 + sideX * lateral * 1.15,
          (2.1 + Math.random() * 2.4) * Math.sqrt(sc),
          backZ * kick * 0.65 + sideZ * lateral * 1.15,
          (isSpray ? 0.18 : 0.34) * sc,
          (isSpray ? 0.44 : 0.95) * sc,
          0.38 + Math.random() * 0.24,
          11.5, 1.8, 0.14,
          (Math.random() - 0.5) * 1.2,
          (Math.random() - 0.5) * 0.4,
          isSpray ? 0.72 : 0.48,
          col,
          isSpray ? 1.0 : 0.0,
          isSpray ? 1.65 : 1.0
        );
      } else if (surf === 'mud') {
        const isClod = i % 2 === 0;
        const col = isClod
          ? pal.primary[i % pal.primary.length]
          : pal.secondary[i % pal.secondary.length];
        this._spawnParticle(
          px, py, pz,
          backX * kick * 0.9 + sideX * lateral,
          (isClod ? 2.2 + Math.random() * 1.8 : 0.9 + Math.random() * 0.8) * Math.sqrt(sc),
          backZ * kick * 0.9 + sideZ * lateral,
          (isClod ? 0.16 : 0.36) * sc,
          (isClod ? 0.24 : 0.98) * sc,
          isClod ? 0.48 + Math.random() * 0.22 : 0.62 + Math.random() * 0.28,
          isClod ? 15.0 : 2.2,
          isClod ? 1.2 : 3.4,
          isClod ? 0.12 : 0.0,
          (Math.random() - 0.5) * 6.5,
          Math.random() * Math.PI * 2,
          isClod ? 0.85 : 0.46,
          col,
          isClod ? 2.0 : 0.0,
          1.0
        );
      } else if (surf === 'forest') {
        const isLeaf = i % 2 === 1;
        const col = isLeaf
          ? pal.secondary[i % pal.secondary.length]
          : pal.primary[i % pal.primary.length];
        this._spawnParticle(
          px, py, pz,
          backX * kick * 0.6 + sideX * lateral * 1.1,
          (isLeaf ? 1.4 + Math.random() * 1.4 : 0.7 + Math.random() * 0.7) * Math.sqrt(sc),
          backZ * kick * 0.6 + sideZ * lateral * 1.1,
          (isLeaf ? 0.15 : 0.34) * sc,
          (isLeaf ? 0.22 : 1.02) * sc,
          isLeaf ? 0.75 + Math.random() * 0.35 : 0.60 + Math.random() * 0.28,
          isLeaf ? 3.2 : 1.2,
          isLeaf ? 4.2 : 3.2,
          0.0,
          isLeaf ? (Math.random() - 0.5) * 7.0 : (Math.random() - 0.5) * 1.6,
          Math.random() * Math.PI * 2,
          isLeaf ? 0.78 : 0.42,
          col,
          isLeaf ? 2.0 : 0.0,
          1.0
        );
      } else {
        // 'sand', 'rock', or 'dirt'
        const isChip = (surf === 'rock' && i === 0);
        const col = isChip
          ? pal.secondary[0]
          : pal.primary[i % pal.primary.length];
        this._spawnParticle(
          px, py, pz,
          backX * kick * 0.75 + sideX * lateral,
          (isChip ? 2.0 + Math.random() * 1.4 : 0.65 + Math.random() * 0.85) * Math.sqrt(sc),
          backZ * kick * 0.75 + sideZ * lateral,
          (isChip ? 0.14 : 0.32) * sc,
          (isChip ? 0.20 : 1.05) * sc,
          isChip ? 0.45 + Math.random() * 0.2 : 0.58 + Math.random() * 0.32,
          isChip ? 14.0 : 1.35,
          isChip ? 1.4 : 3.4,
          isChip ? 0.22 : 0.0,
          (Math.random() - 0.5) * (isChip ? 7.5 : 1.8),
          Math.random() * Math.PI * 2,
          isChip ? 0.82 : (surf === 'sand' ? 0.48 : 0.42),
          col,
          isChip ? 2.0 : 0.0,
          1.0
        );
      }
    }
  }

  emitLandingImpact({ x = 0, y = 0, z = 0, scale = 1, surface = 'dirt', mass = 1 } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const sc = clamp(Number.isFinite(scale) ? scale : 1, 0.25, 3.5);
    const rawMass = Number.isFinite(mass) ? mass : 1;
    const massFactor = rawMass > 10
      ? clamp(Math.pow(rawMass / 1000, 0.32), 0.65, 2.2)
      : clamp(rawMass, 0.5, 2.5);

    const surf = SURFACE_PALETTES[surface] ? surface : 'dirt';
    const pal = SURFACE_PALETTES[surf];
    const count = Math.round(clamp(10 + massFactor * 5, 10, 22));
    const ringRadius = 0.42 * sc * Math.sqrt(massFactor);

    for (let i = 0; i < count; i += 1) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const radialSpeed = (2.1 + Math.random() * 2.6) * massFactor * Math.sqrt(sc);

      const isDroplet = (surf === 'water' && i % 2 === 0);
      const isChunk = (surf === 'mud' || surf === 'rock' || surf === 'forest') && (i % 3 === 0);
      const shapeMode = isDroplet ? 1.0 : isChunk ? 2.0 : 0.0;
      const col = (i % 2 === 0)
        ? pal.primary[i % pal.primary.length]
        : pal.secondary[i % pal.secondary.length];

      this._spawnParticle(
        x + cosA * ringRadius,
        y + 0.08 * sc,
        z + sinA * ringRadius,
        cosA * radialSpeed,
        (isDroplet ? 2.8 + Math.random() * 2.6 : 0.9 + Math.random() * 1.4) * Math.sqrt(massFactor),
        sinA * radialSpeed,
        (isChunk ? 0.18 : 0.42) * sc * Math.sqrt(massFactor),
        (isChunk ? 0.26 : 1.48) * sc * Math.sqrt(massFactor),
        isDroplet ? 0.48 + Math.random() * 0.25 : 0.68 + Math.random() * 0.34,
        isDroplet ? 11.5 : (isChunk ? 13.5 : 1.6),
        isDroplet ? 1.8 : (isChunk ? 1.4 : 3.2),
        isChunk ? 0.18 : (isDroplet ? 0.12 : 0.0),
        (Math.random() - 0.5) * (isChunk ? 6.0 : 1.8),
        isDroplet ? 0.0 : Math.random() * Math.PI * 2,
        isDroplet ? 0.78 : (isChunk ? 0.85 : 0.54),
        col,
        shapeMode,
        isDroplet ? 1.7 : 1.0
      );
    }
  }

  emitCombatHit({ x = 0, y = 0, z = 0, scale = 1, colorHex = 0x7c1111 } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const sc = clamp(Number.isFinite(scale) ? scale : 1, 0.3, 3.5);
    const baseHex = Number.isFinite(colorHex) ? colorHex : 0x7c1111;
    const count = 14;

    for (let i = 0; i < count; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.25) * 1.2;
      const spd = (2.2 + Math.random() * 3.8) * Math.sqrt(sc);
      const vx = Math.cos(theta) * Math.cos(phi) * spd;
      const vy = (1.6 + Math.abs(Math.sin(phi)) * 3.2) * Math.sqrt(sc);
      const vz = Math.sin(theta) * Math.cos(phi) * spd;

      if (i < 5) {
        // Crimson impact mist
        this._spawnParticle(
          x + (Math.random() - 0.5) * 0.35 * sc,
          y + (Math.random() - 0.3) * 0.35 * sc,
          z + (Math.random() - 0.5) * 0.35 * sc,
          vx * 0.45,
          vy * 0.35,
          vz * 0.45,
          0.32 * sc,
          1.15 * sc,
          0.42 + Math.random() * 0.22,
          2.8, 3.8, 0.0,
          (Math.random() - 0.5) * 2.4,
          Math.random() * Math.PI * 2,
          0.74,
          baseHex,
          0.0,
          1.0
        );
      } else if (i < 11) {
        // High-velocity arterial droplets / streaks
        this._spawnParticle(
          x, y, z,
          vx, vy, vz,
          0.16 * sc,
          0.26 * sc,
          0.45 + Math.random() * 0.24,
          13.5, 1.5, 0.0,
          (Math.random() - 0.5) * 1.5,
          (Math.random() - 0.5) * 0.5,
          0.88,
          i % 2 === 0 ? baseHex : 0xa31b1b,
          1.0,
          1.75
        );
      } else {
        // Scale & dust shock flecks
        this._spawnParticle(
          x, y, z,
          vx * 0.9, vy * 0.7, vz * 0.9,
          0.14 * sc,
          0.18 * sc,
          0.46 + Math.random() * 0.20,
          12.0, 2.0, 0.16,
          (Math.random() - 0.5) * 8.0,
          Math.random() * Math.PI * 2,
          0.75,
          i % 2 === 0 ? 0xc2b092 : 0x7b6b56,
          2.0,
          1.0
        );
      }
    }
  }

  update(dt, camera, getTerrainHeight) {
    if (this._activeCount === 0 && !this._needsClearFlush) {
      return;
    }
    if (!Number.isFinite(dt) || dt <= 0) return;
    const safeDt = clamp(dt, 1e-4, 0.08);

    if (camera && camera.quaternion) {
      this._camQuat.copy(camera.quaternion);
    } else {
      this._camQuat.identity();
    }

    const cap = this._capacity;
    const active = this._active;
    const px = this._px;
    const py = this._py;
    const pz = this._pz;
    const vx = this._vx;
    const vy = this._vy;
    const vz = this._vz;
    const life = this._life;
    const maxLife = this._maxLife;
    const startSize = this._startSize;
    const endSize = this._endSize;
    const gravity = this._gravity;
    const drag = this._drag;
    const bounce = this._bounce;
    const spin = this._spin;
    const angle = this._angle;
    const alpha0 = this._alpha0;
    const streakScale = this._streakScale;
    const alphaArr = this._alphaArr;
    const hasTerrainFn = typeof getTerrainHeight === 'function';

    for (let i = 0; i < cap; i += 1) {
      if (active[i] === 0) continue;

      life[i] += safeDt;
      if (life[i] >= maxLife[i]) {
        active[i] = 0;
        this._activeCount -= 1;
        alphaArr[i] = 0;
        this._dummyPos.set(0, 0, 0);
        this._dummyScale.set(0, 0, 0);
        this._dummyMat.compose(this._dummyPos, this._camQuat, this._dummyScale);
        this.mesh.setMatrixAt(i, this._dummyMat);
        continue;
      }

      const t = life[i] / maxLife[i];
      const dragFactor = Math.exp(-drag[i] * safeDt);
      vx[i] *= dragFactor;
      vy[i] = vy[i] * dragFactor - gravity[i] * safeDt;
      vz[i] *= dragFactor;

      px[i] += vx[i] * safeDt;
      py[i] += vy[i] * safeDt;
      pz[i] += vz[i] * safeDt;

      const easeOut = 1 - (1 - t) * (1 - t);
      let size = startSize[i] + (endSize[i] - startSize[i]) * easeOut;

      if (hasTerrainFn) {
        const groundY = getTerrainHeight(px[i], pz[i]);
        if (Number.isFinite(groundY)) {
          const floorY = groundY + size * 0.14;
          if (py[i] < floorY) {
            py[i] = floorY;
            if (vy[i] < -0.25) {
              if (bounce[i] > 0.02) {
                vy[i] = -vy[i] * bounce[i];
                vx[i] *= 0.65;
                vz[i] *= 0.65;
              } else {
                vy[i] = 0;
                vx[i] *= 1.15;
                vz[i] *= 1.15;
                endSize[i] = Math.max(endSize[i], size * 1.32);
                size = startSize[i] + (endSize[i] - startSize[i]) * easeOut;
              }
            } else {
              vy[i] = 0;
            }
          }
        }
      }

      const fadeIn = t < 0.12 ? t / 0.12 : 1.0;
      const fadeOut = Math.pow(1 - t, 1.4);
      alphaArr[i] = alpha0[i] * fadeIn * fadeOut;

      angle[i] += spin[i] * safeDt;
      this._rotQuat.setFromAxisAngle(this._axisZ, angle[i]);
      this._billboardQuat.multiplyQuaternions(this._camQuat, this._rotQuat);

      const sx = size * (streakScale[i] > 1.0 ? 0.62 : 1.0);
      const sy = size * streakScale[i];
      this._dummyPos.set(px[i], py[i], pz[i]);
      this._dummyScale.set(sx, sy, 1);
      this._dummyMat.compose(this._dummyPos, this._billboardQuat, this._dummyScale);
      this.mesh.setMatrixAt(i, this._dummyMat);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    this._alphaAttr.needsUpdate = true;
    if (this._emitDirty) {
      this._colorAttr.needsUpdate = true;
      this._shapeAttr.needsUpdate = true;
      this._emitDirty = false;
    }

    if (this._activeCount <= 0) {
      this._activeCount = 0;
      this.mesh.count = 0;
      this._needsClearFlush = false;
    } else {
      this.mesh.count = cap;
    }
  }

  clear() {
    this._active.fill(0);
    this._alphaArr.fill(0);
    this._activeCount = 0;
    this._cursor = 0;
    this._emitDirty = false;
    this._needsClearFlush = false;
    this.mesh.count = 0;
    this._alphaAttr.needsUpdate = true;
  }

  dispose() {
    if (!this.mesh) return;
    if (this.mesh.geometry && typeof this.mesh.geometry.dispose === 'function') {
      this.mesh.geometry.dispose();
    }
    if (this.mesh.material && typeof this.mesh.material.dispose === 'function') {
      this.mesh.material.dispose();
    }
  }
}

/**
 * 3. SurvivalCameraController
 * Evrima-inspired over-the-shoulder survival camera with mass-weighted stride bob,
 * dynamic sprint/rest FOV rush, and spring-arm terrain + rock obstacle collision.
 */
export class SurvivalCameraController {
  constructor() {
    this._camPos = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._lookVec = new THREE.Vector3();
    this._desiredCamPos = new THREE.Vector3();
    this._rayStart = new THREE.Vector3();
    this._rayDir = new THREE.Vector3();
    this._samplePos = new THREE.Vector3();
    this._rightVec = new THREE.Vector3();
    this._fwdVec = new THREE.Vector3();

    this._initialized = false;
    this._smoothDist = 14.0;
    this._smoothFov = 60.0;
    this._lastAppliedFov = 60.0;
    this._bobWeight = 0.0;
    this._bobY = 0.0;
    this._bobX = 0.0;
    this._stridePhase = 0.0;
  }

  _pointHitsObstacle(px, py, pz, obstacles, getTerrainHeight) {
    if (!Array.isArray(obstacles) || obstacles.length === 0) return false;
    const camPad = 0.45;
    for (let i = 0; i < obstacles.length; i += 1) {
      const obs = obstacles[i];
      if (!obs) continue;
      const r = Number.isFinite(obs.r) ? obs.r : (Number.isFinite(obs.radius) ? obs.radius : 0);
      if (r <= 0) continue;

      const ox = Number.isFinite(obs.x) ? obs.x : 0;
      const oz = Number.isFinite(obs.z) ? obs.z : 0;
      const dx = px - ox;
      const dz = pz - oz;
      const rad = r + camPad;

      if (Number.isFinite(obs.y) && !Number.isFinite(obs.height)) {
        // Bounding sphere obstacle
        const dy = py - obs.y;
        if (dx * dx + dy * dy + dz * dz < rad * rad) return true;
      } else {
        // Vertical bounding cylinder obstacle
        if (dx * dx + dz * dz >= rad * rad) continue;
        if (Number.isFinite(obs.height)) {
          const baseY = Number.isFinite(obs.y)
            ? obs.y
            : (typeof getTerrainHeight === 'function' ? getTerrainHeight(ox, oz) : 0);
          if (py >= baseY - camPad && py <= baseY + obs.height + camPad) return true;
        } else {
          const baseY = typeof getTerrainHeight === 'function' ? getTerrainHeight(ox, oz) : 0;
          const safeBaseY = Number.isFinite(baseY) ? baseY : 0;
          if (py <= safeBaseY + r * 1.55 + 0.65) return true;
        }
      }
    }
    return false;
  }

  _isRayPointBlocked(px, py, pz, obstacles, getTerrainHeight) {
    if (typeof getTerrainHeight === 'function') {
      const groundY = getTerrainHeight(px, pz);
      if (Number.isFinite(groundY) && py < groundY + 0.55) {
        return true;
      }
    }
    return this._pointHitsObstacle(px, py, pz, obstacles, getTerrainHeight);
  }

  updateGameplayCamera({
    camera,
    playerDino,
    cameraOrbit,
    cameraShake,
    getTerrainHeight,
    worldRockObstacles,
    dt,
    scale,
    portraitMult
  } = {}) {
    if (!camera || !playerDino) return;

    const safeDt = Number.isFinite(dt) && dt > 0 ? clamp(dt, 1e-4, 0.08) : 0.016;
    const orbit = cameraOrbit || { yaw: 0, pitch: 0.34, dist: 14 };
    const orbitYaw = Number.isFinite(orbit.yaw) ? orbit.yaw : 0;
    const orbitPitch = Number.isFinite(orbit.pitch) ? orbit.pitch : 0.34;
    const orbitDist = Number.isFinite(orbit.dist) ? orbit.dist : 14;

    const pMult = Number.isFinite(portraitMult) && portraitMult > 0
      ? portraitMult
      : (camera.aspect && camera.aspect < 1 ? Math.min(1.52, Math.pow(1 / Math.max(0.45, camera.aspect), 0.56)) : 1.0);

    const dinoX = playerDino.pos && Number.isFinite(playerDino.pos.x)
      ? playerDino.pos.x
      : (Number.isFinite(playerDino.x) ? playerDino.x : 0);
    const dinoY = playerDino.pos && Number.isFinite(playerDino.pos.y)
      ? playerDino.pos.y
      : (Number.isFinite(playerDino.y) ? playerDino.y : 0);
    const dinoZ = playerDino.pos && Number.isFinite(playerDino.pos.z)
      ? playerDino.pos.z
      : (Number.isFinite(playerDino.z) ? playerDino.z : 0);

    const rig = playerDino.rig;
    const rawScale = Number.isFinite(scale) && scale > 0
      ? scale
      : (rig && rig.root && rig.root.scale && Number.isFinite(rig.root.scale.y) && rig.root.scale.y > 0
        ? rig.root.scale.y
        : (Number.isFinite(playerDino.scale) && playerDino.scale > 0 ? playerDino.scale : 1.0));

    const species = playerDino.species || 'trex';
    const isGlb = Boolean(rig && rig.isGlb);
    const effScale = isGlb
      ? rawScale * (species === 'dakotaraptor' ? 1.38 : species === 'triceratops' ? 2.15 : 2.45)
      : rawScale;

    // --- Mass-Weighted Locomotion Stride Dip & Sway ---
    const speed = Number.isFinite(playerDino.speed) ? playerDino.speed : 0;
    const gait = playerDino.gait || 'idle';
    const isResting = Boolean(
      playerDino.resting || playerDino.sleeping ||
      playerDino.action === 'rest' || playerDino.action === 'sleep'
    );
    const isCrouching = Boolean(playerDino.crouching || gait === 'crouch');
    const isGrounded = playerDino.grounded !== false && (!Number.isFinite(playerDino.jumpY) || playerDino.jumpY <= 0.12);
    const isMoving = isGrounded && !isResting && gait !== 'idle' && gait !== 'swim' && speed > 0.35;

    const targetBobWeight = isMoving ? clamp(speed / 12.0, 0.15, 1.0) : 0.0;
    this._bobWeight += (targetBobWeight - this._bobWeight) * expDampFactor(8.0, safeDt);

    if (Number.isFinite(playerDino.animPhase)) {
      this._stridePhase = playerDino.animPhase;
    } else if (isMoving) {
      this._stridePhase += safeDt * (gait === 'sprint' ? 11.5 : 7.2);
    }

    const rawMass = playerDino.stats && Number.isFinite(playerDino.stats.mass) ? playerDino.stats.mass : 1000;
    const massWeight = clamp(Math.log10(Math.max(20, rawMass)) / 3.86, 0.32, 1.15);
    const bobScale = clamp(effScale * 0.45, 0.35, 1.25);

    const targetBobY = -0.5 * (1 - Math.cos(this._stridePhase * 2)) * 0.095 * massWeight * bobScale * this._bobWeight;
    const targetBobX = Math.sin(this._stridePhase) * 0.048 * massWeight * bobScale * this._bobWeight;
    const bobLerp = expDampFactor(14.0, safeDt);
    this._bobY += (targetBobY - this._bobY) * bobLerp;
    this._bobX += (targetBobX - this._bobX) * bobLerp;

    // --- Dynamic Sprint FOV Rush ---
    let targetFov = 60.0;
    if (isResting || isCrouching) {
      targetFov = 56.0;
    } else if (
      gait === 'sprint' ||
      (playerDino.stats && Number.isFinite(playerDino.stats.sprintSpeed) && speed >= playerDino.stats.sprintSpeed * 0.86)
    ) {
      targetFov = 67.5;
    } else if (gait === 'trot' && speed > 1.0) {
      targetFov = 61.5;
    }

    if (!this._initialized) {
      this._smoothFov = Number.isFinite(camera.fov) ? camera.fov : 60.0;
      this._lastAppliedFov = this._smoothFov;
    }
    const fovRate = targetFov > this._smoothFov ? 5.5 : 4.2;
    this._smoothFov += (targetFov - this._smoothFov) * expDampFactor(fovRate, safeDt);
    if (Math.abs(this._smoothFov - this._lastAppliedFov) > 0.015) {
      camera.fov = this._smoothFov;
      this._lastAppliedFov = this._smoothFov;
      if (typeof camera.updateProjectionMatrix === 'function') {
        camera.updateProjectionMatrix();
      }
    }

    // --- Evrima Over-the-Shoulder Offset ---
    const sinYaw = Math.sin(orbitYaw);
    const cosYaw = Math.cos(orbitYaw);
    const cosPitch = Math.cos(orbitPitch);
    const sinPitch = Math.sin(orbitPitch);

    // Camera forward = (-sinYaw, 0, -cosYaw); camera right = (+cosYaw, 0, -sinYaw)
    this._fwdVec.set(-sinYaw, 0, -cosYaw);
    this._rightVec.set(cosYaw, 0, -sinYaw);

    const shoulderBias = 0.28 + effScale * 0.44;
    const postureDrop = isResting ? -0.42 * effScale : (isCrouching ? -0.26 * effScale : 0);
    const lookY = dinoY + 0.72 + effScale * 1.12 + postureDrop + this._bobY;

    // Core spine point (guaranteed clear of obstacle penetration)
    this._rayStart.set(dinoX, lookY, dinoZ);

    // Over-the-shoulder look target (slight right shoulder offset + stride sway)
    this._lookTarget.set(
      dinoX + this._rightVec.x * (shoulderBias * 0.85 + this._bobX),
      lookY,
      dinoZ + this._rightVec.z * (shoulderBias * 0.85 + this._bobX)
    );

    const desiredArmDist = (4.1 + effScale * 4.15) * (orbitDist / 14) * pMult;
    this._desiredCamPos.set(
      dinoX + sinYaw * cosPitch * desiredArmDist + this._rightVec.x * (shoulderBias + this._bobX * 0.65),
      dinoY + 1.05 + effScale * 1.18 + postureDrop * 0.75 + sinPitch * desiredArmDist + this._bobY * 0.85,
      dinoZ + cosYaw * cosPitch * desiredArmDist + this._rightVec.z * (shoulderBias + this._bobX * 0.65)
    );

    // --- Spring-Arm Terrain & Rock Collision (Multi-Sample Ray Step + Binary Refine) ---
    this._rayDir.subVectors(this._desiredCamPos, this._rayStart);
    const fullRayDist = this._rayDir.length();
    const minArmDist = Math.min(fullRayDist, 1.25 + effScale * 0.45);
    let hitDist = fullRayDist;

    if (fullRayDist > 1e-4) {
      const sampleSteps = 12;
      let prevT = 0;
      let blocked = false;
      for (let s = 1; s <= sampleSteps; s += 1) {
        const t = s / sampleSteps;
        this._samplePos.copy(this._rayStart).addScaledVector(this._rayDir, t);
        if (this._isRayPointBlocked(this._samplePos.x, this._samplePos.y, this._samplePos.z, worldRockObstacles, getTerrainHeight)) {
          // Refine exact collision boundary between prevT and t
          let lo = prevT;
          let hi = t;
          for (let r = 0; r < 4; r += 1) {
            const mid = 0.5 * (lo + hi);
            this._samplePos.copy(this._rayStart).addScaledVector(this._rayDir, mid);
            if (this._isRayPointBlocked(this._samplePos.x, this._samplePos.y, this._samplePos.z, worldRockObstacles, getTerrainHeight)) {
              hi = mid;
            } else {
              lo = mid;
            }
          }
          hitDist = Math.max(minArmDist, lo * fullRayDist);
          blocked = true;
          break;
        }
        prevT = t;
      }
      if (!blocked) {
        hitDist = fullRayDist;
      }
    }

    const jumpedOrTeleported = !this._initialized || this._camPos.distanceToSquared(this._rayStart) > (desiredArmDist * 3.5 + 24) ** 2;
    if (jumpedOrTeleported) {
      this._initialized = true;
      this._smoothDist = hitDist;
      if (fullRayDist > 1e-4) {
        this._camPos.copy(this._rayStart).addScaledVector(this._rayDir, hitDist / fullRayDist);
      } else {
        this._camPos.copy(this._desiredCamPos);
      }
    } else {
      // Fast pull-in on obstruction, gentle release damping when clear
      const distRate = hitDist < this._smoothDist ? 24.0 : 4.5;
      this._smoothDist += (hitDist - this._smoothDist) * expDampFactor(distRate, safeDt);
      if (hitDist < this._smoothDist && fullRayDist > 1e-4) {
        // Ensure smooth pull-in stays ahead of hard obstacle surface
        this._smoothDist = Math.min(this._smoothDist, hitDist + 0.12);
      }

      if (fullRayDist > 1e-4) {
        this._samplePos.copy(this._rayStart).addScaledVector(this._rayDir, clamp(this._smoothDist / fullRayDist, 0, 1));
      } else {
        this._samplePos.copy(this._desiredCamPos);
      }
      this._camPos.lerp(this._samplePos, expDampFactor(18.0, safeDt));
    }

    // Final terrain floor guarantee
    if (typeof getTerrainHeight === 'function') {
      const floorMinY = getTerrainHeight(this._camPos.x, this._camPos.z) + 0.55;
      if (Number.isFinite(floorMinY) && this._camPos.y < floorMinY) {
        this._camPos.y = floorMinY;
      }
    }

    const pullScale = fullRayDist > 1e-4 ? clamp(this._smoothDist / fullRayDist, 0.08, 1.0) : 1.0;
    this._lookTarget.set(
      dinoX + this._rightVec.x * (shoulderBias * 0.85 * pullScale + this._bobX),
      lookY,
      dinoZ + this._rightVec.z * (shoulderBias * 0.85 * pullScale + this._bobX)
    );

    camera.position.copy(this._camPos);
    this._lookVec.copy(this._lookTarget);

    // Apply & decay transient camera shake cleanly without polluting damped _camPos
    if (cameraShake && cameraShake.intensity > 0.002) {
      const amp = cameraShake.intensity * cameraShake.intensity * 0.42;
      cameraShake.offsetX = (Math.random() - 0.5) * 2.0 * amp;
      cameraShake.offsetY = (Math.random() - 0.5) * 1.4 * amp;
      cameraShake.offsetZ = (Math.random() - 0.5) * 2.0 * amp;
      camera.position.x += cameraShake.offsetX;
      camera.position.y += cameraShake.offsetY;
      camera.position.z += cameraShake.offsetZ;
      this._lookVec.x += cameraShake.offsetX * 0.45;
      this._lookVec.y += cameraShake.offsetY * 0.45;
      this._lookVec.z += cameraShake.offsetZ * 0.45;
      cameraShake.intensity = Math.max(0, cameraShake.intensity - safeDt * 2.4);
    } else if (cameraShake) {
      cameraShake.intensity = 0;
      cameraShake.offsetX = 0;
      cameraShake.offsetY = 0;
      cameraShake.offsetZ = 0;
    }

    camera.lookAt(this._lookVec);
    playerDino.lookYaw = Math.atan2(-sinYaw, -cosYaw);
  }
}
