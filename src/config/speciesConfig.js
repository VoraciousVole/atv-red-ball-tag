/**
 * Thy Kingdom Come — Single-GLB Species Manifest, Growth & Animation Config.
 *
 * Maps each species to a single Meshopt-compressed .glb (plus optional LOD1 fog
 * silhouette), continuous growth scalars (0.0 Hatchling -> 0.25 Juvenile ->
 * 0.60 Sub-Adult -> 1.00 Adult -> 1.20 Prime), proportional bone overrides,
 * shape-key morph target curves, hitboxes, and inverse timeScale playback speed.
 *
 * Works both in the browser (window.TKC_SPECIES_MANIFEST) and Node.js tests.
 */
(function (root) {
  'use strict';

  const GROWTH_STAGES = {
    hatchling: 0.0,
    juvenile: 0.25,
    subAdult: 0.60,
    adult: 1.0,
    prime: 1.20
  };

  const STANDARD_ANIMATION_CLIPS = {
    Idle: { loop: 'repeat', crossfade: 0.28, gait: 'idle' },
    Walk: { loop: 'repeat', crossfade: 0.22, gait: 'walk' },
    Trot: { loop: 'repeat', crossfade: 0.18, gait: 'trot' },
    Sprint: { loop: 'repeat', crossfade: 0.14, gait: 'sprint' },
    Swim: { loop: 'repeat', crossfade: 0.25, gait: 'swim' },
    Jump: { loop: 'once_clamp', crossfade: 0.08, gait: 'jump', action: 'jump' },
    Bite_Attack: { loop: 'once', crossfade: 0.08, action: 'bite' },
    Secondary_Attack: { loop: 'once', crossfade: 0.10, action: 'special' },
    Eat: { loop: 'repeat', crossfade: 0.20, action: 'eat' },
    Drink: { loop: 'repeat', crossfade: 0.22, action: 'drink' },
    Rest_Sleep: { loop: 'repeat', crossfade: 0.40, action: 'sleep' },
    Call_Broadcast: { loop: 'once', crossfade: 0.15, action: 'call1' },
    Call_Friendly: { loop: 'once', crossfade: 0.15, action: 'call2' },
    Call_Threat: { loop: 'once', crossfade: 0.12, action: 'call3' },
    Call_Help: { loop: 'once', crossfade: 0.15, action: 'call4' },
    Hurt: { loop: 'once', crossfade: 0.06, trigger: 'hurt' },
    Death: { loop: 'once_clamp', crossfade: 0.20, trigger: 'dead' }
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  /**
   * Maps gameplay survival growth (0.08 spawn .. 1.00 adult .. 1.20 prime)
   * onto the manifest scalar (0.00 hatchling .. 1.00 adult .. 1.20 prime).
   */
  function survivalGrowthToScalar(growth) {
    const raw = Number.isFinite(growth) ? growth : 0.08;
    if (raw <= 1.0) {
      return clamp((raw - 0.08) / 0.92, 0.0, 1.0);
    }
    return clamp(raw, 1.0, 1.2);
  }

  /**
   * Sample piecewise-linear keyframes `[ [growthScalar, valueOrVec3], ... ]`.
   */
  function sampleGrowthCurve(keyframes, g) {
    if (!Array.isArray(keyframes) || keyframes.length === 0) return 1;
    if (g <= keyframes[0][0]) return keyframes[0][1];
    const last = keyframes[keyframes.length - 1];
    if (g >= last[0]) return last[1];

    for (let i = 0; i < keyframes.length - 1; i += 1) {
      const [g0, v0] = keyframes[i];
      const [g1, v1] = keyframes[i + 1];
      if (g >= g0 && g <= g1) {
        const span = g1 - g0;
        const t = span > 1e-6 ? (g - g0) / span : 0;
        if (Array.isArray(v0) && Array.isArray(v1)) {
          return [
            v0[0] + (v1[0] - v0[0]) * t,
            v0[1] + (v1[1] - v0[1]) * t,
            v0[2] + (v1[2] - v0[2]) * t
          ];
        }
        return v0 + (v1 - v0) * t;
      }
    }
    return last[1];
  }

  const SPECIES_CONFIG = {
    trex: {
      id: 'trex',
      displayName: 'Tyrannosaurus rex',
      tier: 'adult',
      modelPath: '/assets/models/trex.glb',
      lod1Path: '/assets/models/trex_lod1.glb',
      lod1SwitchDist: 115,
      budgets: {
        maxTris: 36000,
        maxDeformBones: 45,
        maxTextureSize: 2048,
        maxGlbBytes: 6 * 1024 * 1024
      },
      rootScale: [
        [0.0, 0.16],
        [0.25, 0.34],
        [0.60, 0.66],
        [1.0, 1.0],
        [1.2, 1.14]
      ],
      boneScales: {
        // Juvenile Nanotyrannus-like proportions: larger head/eyes, shorter snout, longer shins
        Head: [[0.0, [1.34, 1.32, 1.32]], [0.25, [1.20, 1.18, 1.18]], [0.60, [1.06, 1.06, 1.06]], [1.0, [1.0, 1.0, 1.0]], [1.2, [1.06, 1.08, 1.06]]],
        Snout: [[0.0, [0.76, 0.78, 0.80]], [0.25, [0.84, 0.86, 0.88]], [0.60, [0.95, 0.96, 0.97]], [1.0, [1.04, 1.06, 1.04]], [1.2, [1.08, 1.10, 1.08]]],
        Jaw: [[0.0, [0.76, 0.78, 0.80]], [0.25, [0.84, 0.86, 0.88]], [0.60, [0.95, 0.96, 0.97]], [1.0, [1.04, 1.06, 1.04]], [1.2, [1.08, 1.10, 1.08]]],
        Eye_L: [[0.0, [1.35, 1.35, 1.35]], [0.25, [1.18, 1.18, 1.18]], [0.60, [1.04, 1.04, 1.04]], [1.0, [0.95, 0.95, 0.95]]],
        Eye_R: [[0.0, [1.35, 1.35, 1.35]], [0.25, [1.18, 1.18, 1.18]], [0.60, [1.04, 1.04, 1.04]], [1.0, [0.95, 0.95, 0.95]]],
        Torso: [[0.0, [0.78, 0.80, 0.92]], [0.25, [0.85, 0.88, 0.96]], [0.60, [0.96, 0.97, 1.0]], [1.0, [1.08, 1.06, 1.0]], [1.2, [1.16, 1.12, 1.04]]],
        Shin_L: [[0.0, [1.0, 1.24, 1.0]], [0.25, [1.0, 1.16, 1.0]], [0.60, [1.0, 1.05, 1.0]], [1.0, [1.0, 0.94, 1.0]]],
        Shin_R: [[0.0, [1.0, 1.24, 1.0]], [0.25, [1.0, 1.16, 1.0]], [0.60, [1.0, 1.05, 1.0]], [1.0, [1.0, 0.94, 1.0]]],
        Tail_01: [[0.0, [0.88, 0.88, 0.82]], [0.25, [0.92, 0.92, 0.90]], [0.60, [0.98, 0.98, 0.97]], [1.0, [1.04, 1.04, 1.04]]]
      },
      morphTargets: {
        Morph_MuscleBulk: [[0.0, 0.0], [0.25, 0.12], [0.60, 0.52], [1.0, 0.92], [1.2, 1.0]],
        Morph_SnoutDeep: [[0.0, 0.0], [0.25, 0.10], [0.60, 0.58], [1.0, 1.0], [1.2, 1.0]],
        Morph_Osteoderms: [[0.0, 0.0], [0.25, 0.05], [0.60, 0.45], [1.0, 0.90], [1.2, 1.0]],
        Morph_PrimeScars: [[0.0, 0.0], [1.0, 0.0], [1.02, 0.25], [1.2, 1.0]]
      },
      hitboxes: {
        bodyRadius: [[0.0, 0.45], [0.25, 0.85], [0.60, 1.45], [1.0, 2.25], [1.2, 2.55]],
        bodyLength: [[0.0, 1.55], [0.25, 3.30], [0.60, 6.20], [1.0, 10.6], [1.2, 11.9]],
        biteReach: [[0.0, 1.10], [0.25, 2.05], [0.60, 3.60], [1.0, 5.20], [1.2, 5.80]],
        cameraHeight: [[0.0, 0.95], [0.25, 1.65], [0.60, 2.75], [1.0, 3.85], [1.2, 4.30]]
      },
      animations: {
        locomotionTimeScale: [[0.0, 1.42], [0.25, 1.24], [0.60, 0.98], [1.0, 0.76], [1.2, 0.68]],
        strideRefSpeed: { Walk: 4.2, Trot: 8.8, Sprint: 14.2, Swim: 5.0 },
        minTimeScale: 0.45,
        maxTimeScale: 1.75
      }
    },

    dakotaraptor: {
      id: 'dakotaraptor',
      displayName: 'Dakotaraptor steini',
      tier: 'juvenile',
      modelPath: '/assets/models/dakotaraptor.glb',
      lod1Path: '/assets/models/dakotaraptor_lod1.glb',
      lod1SwitchDist: 110,
      budgets: {
        maxTris: 26000,
        maxDeformBones: 40,
        maxTextureSize: 2048,
        maxGlbBytes: 4500 * 1024
      },
      rootScale: [
        [0.0, 0.22],
        [0.25, 0.42],
        [0.60, 0.72],
        [1.0, 1.0],
        [1.2, 1.10]
      ],
      boneScales: {
        Head: [[0.0, [1.28, 1.26, 1.26]], [0.25, [1.14, 1.14, 1.14]], [0.60, [1.04, 1.04, 1.04]], [1.0, [1.0, 1.0, 1.0]]],
        Eye_L: [[0.0, [1.30, 1.30, 1.30]], [0.25, [1.15, 1.15, 1.15]], [1.0, [1.0, 1.0, 1.0]]],
        Eye_R: [[0.0, [1.30, 1.30, 1.30]], [0.25, [1.15, 1.15, 1.15]], [1.0, [1.0, 1.0, 1.0]]],
        Wing_L: [[0.0, [0.65, 0.72, 0.72]], [0.25, [0.85, 0.88, 0.88]], [0.60, [0.98, 1.0, 1.0]], [1.0, [1.08, 1.06, 1.06]]],
        Wing_R: [[0.0, [0.65, 0.72, 0.72]], [0.25, [0.85, 0.88, 0.88]], [0.60, [0.98, 1.0, 1.0]], [1.0, [1.08, 1.06, 1.06]]],
        Tail_01: [[0.0, [0.85, 0.85, 0.80]], [0.25, [0.92, 0.92, 0.90]], [1.0, [1.05, 1.05, 1.08]]]
      },
      morphTargets: {
        Morph_MuscleBulk: [[0.0, 0.0], [0.25, 0.18], [0.60, 0.56], [1.0, 0.94], [1.2, 1.0]],
        Morph_CrestHorns: [[0.0, 0.0], [0.25, 0.20], [0.60, 0.62], [1.0, 0.90], [1.2, 1.0]],
        Morph_PrimeScars: [[0.0, 0.0], [1.0, 0.0], [1.02, 0.25], [1.2, 1.0]]
      },
      hitboxes: {
        bodyRadius: [[0.0, 0.28], [0.25, 0.50], [0.60, 0.78], [1.0, 1.05], [1.2, 1.18]],
        bodyLength: [[0.0, 1.15], [0.25, 2.35], [0.60, 3.85], [1.0, 5.45], [1.2, 6.00]],
        biteReach: [[0.0, 0.85], [0.25, 1.45], [0.60, 2.15], [1.0, 2.95], [1.2, 3.25]],
        cameraHeight: [[0.0, 0.70], [0.25, 1.10], [0.60, 1.55], [1.0, 2.05], [1.2, 2.25]]
      },
      animations: {
        locomotionTimeScale: [[0.0, 1.48], [0.25, 1.30], [0.60, 1.12], [1.0, 0.96], [1.2, 0.90]],
        strideRefSpeed: { Walk: 5.4, Trot: 11.2, Sprint: 17.6, Swim: 6.0 },
        minTimeScale: 0.55,
        maxTimeScale: 1.85
      }
    },

    triceratops: {
      id: 'triceratops',
      displayName: 'Triceratops horridus',
      tier: 'adult',
      modelPath: '/assets/models/triceratops.glb',
      lod1Path: '/assets/models/triceratops_lod1.glb',
      lod1SwitchDist: 115,
      budgets: {
        maxTris: 36000,
        maxDeformBones: 45,
        maxTextureSize: 2048,
        maxGlbBytes: 6 * 1024 * 1024
      },
      rootScale: [
        [0.0, 0.18],
        [0.25, 0.36],
        [0.60, 0.68],
        [1.0, 1.0],
        [1.2, 1.15]
      ],
      boneScales: {
        Head: [[0.0, [1.26, 1.24, 1.20]], [0.25, [1.14, 1.12, 1.12]], [0.60, [1.04, 1.04, 1.04]], [1.0, [1.0, 1.0, 1.0]], [1.2, [1.08, 1.08, 1.08]]],
        Frill: [[0.0, [0.72, 0.74, 0.78]], [0.25, [0.84, 0.86, 0.88]], [0.60, [0.96, 0.98, 0.98]], [1.0, [1.06, 1.08, 1.04]], [1.2, [1.15, 1.16, 1.08]]],
        Torso: [[0.0, [0.82, 0.82, 0.88]], [0.25, [0.90, 0.90, 0.94]], [0.60, [0.98, 0.98, 1.0]], [1.0, [1.08, 1.06, 1.02]], [1.2, [1.16, 1.12, 1.05]]],
        Tail_01: [[0.0, [0.84, 0.84, 0.78]], [0.25, [0.90, 0.90, 0.88]], [1.0, [1.02, 1.02, 1.04]]]
      },
      morphTargets: {
        Morph_MuscleBulk: [[0.0, 0.0], [0.25, 0.16], [0.60, 0.56], [1.0, 0.95], [1.2, 1.0]],
        // Curves brow horns from slightly backward calf angle (-11 deg) to forward adult +70 deg sweep
        Morph_CrestHorns: [[0.0, 0.0], [0.25, 0.22], [0.60, 0.65], [1.0, 0.96], [1.2, 1.0]],
        Morph_Osteoderms: [[0.0, 0.0], [0.25, 0.10], [0.60, 0.50], [1.0, 0.92], [1.2, 1.0]],
        Morph_PrimeScars: [[0.0, 0.0], [1.0, 0.0], [1.02, 0.25], [1.2, 1.0]]
      },
      hitboxes: {
        bodyRadius: [[0.0, 0.48], [0.25, 0.95], [0.60, 1.65], [1.0, 2.40], [1.2, 2.75]],
        bodyLength: [[0.0, 1.45], [0.25, 3.05], [0.60, 5.75], [1.0, 8.85], [1.2, 10.0]],
        biteReach: [[0.0, 1.00], [0.25, 1.85], [0.60, 3.15], [1.0, 4.45], [1.2, 5.05]],
        cameraHeight: [[0.0, 0.90], [0.25, 1.50], [0.60, 2.40], [1.0, 3.30], [1.2, 3.70]]
      },
      animations: {
        locomotionTimeScale: [[0.0, 1.36], [0.25, 1.18], [0.60, 0.92], [1.0, 0.72], [1.2, 0.64]],
        strideRefSpeed: { Walk: 3.8, Trot: 7.9, Sprint: 11.4, Swim: 4.5 },
        minTimeScale: 0.42,
        maxTimeScale: 1.65
      }
    }
  };

  function evaluateBoneScales(speciesId, growthScalar) {
    const sp = SPECIES_CONFIG[speciesId];
    if (!sp || !sp.boneScales) return {};
    const out = {};
    for (const boneName of Object.keys(sp.boneScales)) {
      out[boneName] = sampleGrowthCurve(sp.boneScales[boneName], growthScalar);
    }
    return out;
  }

  function evaluateMorphWeights(speciesId, growthScalar, primeUnlocked) {
    const sp = SPECIES_CONFIG[speciesId];
    if (!sp || !sp.morphTargets) return {};
    const out = {};
    for (const morphName of Object.keys(sp.morphTargets)) {
      if (morphName === 'Morph_PrimeScars' && (!primeUnlocked || growthScalar <= 1.0)) {
        out[morphName] = 0;
      } else {
        out[morphName] = clamp(sampleGrowthCurve(sp.morphTargets[morphName], growthScalar), 0, 1);
      }
    }
    return out;
  }

  function evaluateHitbox(speciesId, growthScalar) {
    const sp = SPECIES_CONFIG[speciesId];
    if (!sp || !sp.hitboxes) return null;
    const out = {};
    for (const key of Object.keys(sp.hitboxes)) {
      out[key] = sampleGrowthCurve(sp.hitboxes[key], growthScalar);
    }
    return out;
  }

  /**
   * Computes AnimationAction.timeScale inversely proportional to growth scalar g
   * so hatchlings animate rapidly while full-grown adults carry heavy weight.
   */
  function computeClipTimeScale(speciesId, clipName, growthScalar, currentSpeed) {
    const sp = SPECIES_CONFIG[speciesId];
    if (!sp || !sp.animations) return 1.0;
    if (clipName === 'Jump') {
      const g = clamp(Number.isFinite(growthScalar) ? growthScalar : 0.0, 0.0, 1.2);
      return +(1.18 - g * 0.28).toFixed(3);
    }
    const baseWeightMult = sampleGrowthCurve(sp.animations.locomotionTimeScale, growthScalar);
    const refSpeed = sp.animations.strideRefSpeed && sp.animations.strideRefSpeed[clipName];
    let speedFactor = 1.0;
    if (refSpeed && Number.isFinite(currentSpeed) && currentSpeed > 0.05) {
      speedFactor = clamp(currentSpeed / refSpeed, 0.55, 1.45);
    }
    return clamp(
      baseWeightMult * speedFactor,
      sp.animations.minTimeScale || 0.42,
      sp.animations.maxTimeScale || 1.85
    );
  }

  const manifest = {
    GROWTH_STAGES,
    STANDARD_ANIMATION_CLIPS,
    SPECIES_CONFIG,
    survivalGrowthToScalar,
    sampleGrowthCurve,
    evaluateBoneScales,
    evaluateMorphWeights,
    evaluateHitbox,
    computeClipTimeScale
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = manifest;
  }
  if (root && typeof root === 'object') {
    root.TKC_SPECIES_MANIFEST = manifest;
  }
})(typeof window !== 'undefined' ? window : globalThis);
