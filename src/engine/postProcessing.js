import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GodRaysShader = {
  name: 'GodRaysShader',
  uniforms: {
    tDiffuse: { value: null },
    uSunScreenPos: { value: new THREE.Vector2(0.5, 0.72) },
    uSunColor: { value: new THREE.Color(0xFFF1D6) },
    uSunIntensity: { value: 0.0 },
    uScatterIntensity: { value: 0.0 },
    uAspect: { value: 16 / 9 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 uSunScreenPos;
    uniform vec3 uSunColor;
    uniform float uSunIntensity;
    uniform float uScatterIntensity;
    uniform float uAspect;
    varying vec2 vUv;

    float interleavedGradientNoise(vec2 fragCoord) {
      return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      if (uSunIntensity <= 0.001 && uScatterIntensity <= 0.001) {
        gl_FragColor = base;
        return;
      }

      vec2 deltaAspect = (vUv - uSunScreenPos) * vec2(uAspect, 1.0);
      float sunDist = length(deltaAspect);

      vec2 rayDelta = uSunScreenPos - vUv;
      // Limit max ray march span so far-corner pixels stay coherent without stretching
      float rayLen = length(rayDelta);
      if (rayLen > 0.88) {
        rayDelta *= (0.88 / rayLen);
      }

      const int NUM_SAMPLES = 16;
      vec2 stepUv = rayDelta / float(NUM_SAMPLES);
      float jitter = interleavedGradientNoise(gl_FragCoord.xy);
      vec2 sampleUv = vUv + stepUv * jitter;

      vec3 shafts = vec3(0.0);
      float illuminationDecay = 1.0;

      for (int i = 0; i < NUM_SAMPLES; i++) {
        vec2 clampedUv = clamp(sampleUv, vec2(0.001), vec2(0.999));
        float edgeMask =
          smoothstep(0.0, 0.06, sampleUv.x) *
          smoothstep(1.0, 0.94, sampleUv.x) *
          smoothstep(0.0, 0.06, sampleUv.y) *
          smoothstep(1.0, 0.94, sampleUv.y);

        vec3 tap = texture2D(tDiffuse, clampedUv).rgb;
        float tapLum = dot(tap, vec3(0.2126, 0.7152, 0.0722));
        float skyTransmittance = smoothstep(0.50, 1.32, tapLum) * edgeMask;

        shafts += tap * (skyTransmittance * illuminationDecay);
        illuminationDecay *= 0.89;
        sampleUv += stepUv;
      }

      shafts /= float(NUM_SAMPLES);

      float radialFalloff = exp(-sunDist * 1.90);
      float mieScatter = pow(clamp(1.0 - sunDist * 0.82, 0.0, 1.0), 3.0) * uScatterIntensity;
      float horizonGlow = smoothstep(0.75, 0.25, vUv.y) * smoothstep(0.0, 0.24, vUv.y);

      vec3 beamContribution = shafts * uSunColor * (radialFalloff * uSunIntensity * 1.55);
      vec3 scatterContribution = uSunColor * (mieScatter * (0.60 + 0.55 * horizonGlow));
      vec3 totalGlow = min(beamContribution + scatterContribution, vec3(0.65));

      gl_FragColor = vec4(base.rgb + totalGlow, base.a);
    }
  `
};

const EvrimaLensShader = {
  name: 'EvrimaLensShader',
  uniforms: {
    tDiffuse: { value: null },
    uNightVision: { value: 0.0 },
    uDayRatio: { value: 1.0 },
    uDuskRatio: { value: 0.0 },
    uChromaticAberration: { value: 0.0007 },
    uContrast: { value: 1.06 },
    uVignetteStrength: { value: 0.22 },
    uNightVignetteStrength: { value: 0.44 },
    uResolution: { value: new THREE.Vector2(1280, 720) }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uNightVision;
    uniform float uDayRatio;
    uniform float uDuskRatio;
    uniform float uChromaticAberration;
    uniform float uContrast;
    uniform float uVignetteStrength;
    uniform float uNightVignetteStrength;
    uniform vec2 uResolution;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float edgeDist = length(centered);
      float caRamp = smoothstep(0.16, 0.72, edgeDist);
      vec2 caShift = centered * (caRamp * uChromaticAberration);

      vec4 centerSample = texture2D(tDiffuse, vUv);
      float r = texture2D(tDiffuse, clamp(vUv + caShift, vec2(0.0005), vec2(0.9995))).r;
      float g = centerSample.g;
      float b = texture2D(tDiffuse, clamp(vUv - caShift, vec2(0.0005), vec2(0.9995))).b;
      vec3 col = max(vec3(0.0), vec3(r, g, b));

      float nv = clamp(uNightVision, 0.0, 1.0);
      float dusk = clamp(uDuskRatio, 0.0, 1.0);

      // Warm/cool split grading in linear HDR space
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.0, 0.34, luma);
      float hiMask = smoothstep(0.26, 1.15, luma);

      vec3 coolShadow = mix(vec3(0.94, 0.99, 1.04), vec3(0.96, 0.95, 1.04), dusk * 0.45);
      vec3 warmHighlight = mix(vec3(1.04, 1.01, 0.96), vec3(1.10, 0.99, 0.89), dusk);
      vec3 splitTint = mix(vec3(1.0), coolShadow, shadowMask * 0.65) * mix(vec3(1.0), warmHighlight, hiMask * 0.75);
      col = mix(col * splitTint, col, nv);

      // Subtle filmic contrast pivot around 0.18 linear mid-gray
      float pivot = 0.18;
      float contrastPow = mix(uContrast, 1.15, nv);
      vec3 contrasted = pow(max(col / pivot, vec3(0.0)), vec3(contrastPow)) * pivot;
      col = mix(col, contrasted, 0.52);

      // Night Sense monochrome-slate contrast shift synced to envUniforms.uNightVision
      if (nv > 0.001) {
        float nvLum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float maxC = max(col.r, max(col.g, col.b));
        float minC = min(col.r, min(col.g, col.b));
        float chroma = maxC > 0.0001 ? (maxC - minC) / maxC : 0.0;
        // Keep vivid crimson/amber Sniff cues partially legible while turning world cool slate
        float preserveCue = smoothstep(0.56, 0.92, chroma) * 0.30;
        vec3 slateGrade = vec3(pow(max(nvLum, 0.0), 0.90) * 1.12) * vec3(0.84, 0.93, 0.91);
        col = mix(col, mix(slateGrade, col, preserveCue), nv * 0.88);
      }

      // Subtle optical edge vignette
      float vigDist = length(centered * vec2(1.0, 0.92));
      float vigStrength = mix(uVignetteStrength, uNightVignetteStrength, nv);
      float vig = 1.0 - smoothstep(0.42, 0.94, vigDist) * vigStrength;
      col *= vig;

      // Subtle micro-dither before OutputPass sRGB encoding
      float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * (1.0 / 255.0);
      col = max(vec3(0.0), col + dither);

      gl_FragColor = vec4(col, centerSample.a);
    }
  `
};

function clamp01(v) {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Builds the max-spec HDR MSAA Three.js 0.180.0 post-processing pipeline and
 * configures texel-snapped directional sunlight shadows for Thy Kingdom Come.
 */
export function createPostProcessingPipeline({
  renderer,
  scene,
  camera,
  sunLight = null,
  envUniforms = null,
  isSoftwareGl = false
} = {}) {
  if (!renderer || !scene || !camera) {
    return null;
  }

  let activeCamera = camera;
  let disposed = false;

  // Ensure modern Three.js 0.180.0 linear->sRGB OutputPass presentation
  if ('outputColorSpace' in renderer && renderer.outputColorSpace !== THREE.SRGBColorSpace) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  const shadowMapSize = isSoftwareGl ? 1024 : 2048;

  if (sunLight && sunLight.shadow) {
    const prevMap = sunLight.shadow.map;
    if (prevMap && (prevMap.width !== shadowMapSize || prevMap.height !== shadowMapSize)) {
      prevMap.dispose();
      sunLight.shadow.map = null;
    }
    sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    sunLight.shadow.bias = -0.00035;
    sunLight.shadow.normalBias = 0.025;
    if (sunLight.shadow.camera) {
      sunLight.shadow.camera.near = Math.max(0.5, sunLight.shadow.camera.near || 1);
      sunLight.shadow.camera.far = Math.max(420, sunLight.shadow.camera.far || 420);
      sunLight.shadow.camera.updateProjectionMatrix();
    }
    sunLight.shadow.needsUpdate = true;
  }

  // Scratch vectors for zero-allocation shadow stabilization & sun projection
  const _focus = new THREE.Vector3();
  const _sunOff = new THREE.Vector3();
  const _shadowFwd = new THREE.Vector3();
  const _shadowRight = new THREE.Vector3();
  const _shadowUp = new THREE.Vector3();
  const _worldUp = new THREE.Vector3(0, 1, 0);
  const _snappedTarget = new THREE.Vector3();

  const _camForward = new THREE.Vector3();
  const _sunDir = new THREE.Vector3(0.55, 0.68, 0.48).normalize();
  const _sunWorldPos = new THREE.Vector3();
  const _sunProj = new THREE.Vector3();

  function updateSunShadowFrustum(focusPos, sunOffset) {
    if (!sunLight || !sunLight.shadow || !sunLight.shadow.camera || !sunLight.target) return;

    if (focusPos) {
      _focus.set(
        Number.isFinite(focusPos.x) ? focusPos.x : 0,
        Number.isFinite(focusPos.y) ? focusPos.y : 0,
        Number.isFinite(focusPos.z) ? focusPos.z : 0
      );
    } else {
      _focus.set(0, 0, 0);
    }

    if (sunOffset) {
      _sunOff.set(
        Number.isFinite(sunOffset.x) ? sunOffset.x : 110,
        Number.isFinite(sunOffset.y) ? sunOffset.y : 150,
        Number.isFinite(sunOffset.z) ? sunOffset.z : 80
      );
    } else {
      _sunOff.copy(sunLight.position).sub(sunLight.target.position);
      if (_sunOff.lengthSq() < 1e-4) {
        _sunOff.set(110, 150, 80);
      }
    }

    _shadowFwd.copy(_sunOff).normalize();
    if (Math.abs(_shadowFwd.y) > 0.995) {
      _worldUp.set(0, 0, 1);
    } else {
      _worldUp.set(0, 1, 0);
    }
    _shadowRight.crossVectors(_worldUp, _shadowFwd).normalize();
    _shadowUp.crossVectors(_shadowFwd, _shadowRight).normalize();

    const shadowCam = sunLight.shadow.camera;
    const frustumW = Math.abs(shadowCam.right - shadowCam.left) || 172;
    const frustumH = Math.abs(shadowCam.top - shadowCam.bottom) || 172;
    const mapW = Math.max(1, sunLight.shadow.mapSize.width || shadowMapSize);
    const mapH = Math.max(1, sunLight.shadow.mapSize.height || shadowMapSize);

    const texelW = frustumW / mapW;
    const texelH = frustumH / mapH;
    const texelD = Math.max(texelW, texelH);

    const snappedU = Math.round(_focus.dot(_shadowRight) / texelW) * texelW;
    const snappedV = Math.round(_focus.dot(_shadowUp) / texelH) * texelH;
    const depthN = Math.round(_focus.dot(_shadowFwd) / texelD) * texelD;

    _snappedTarget
      .set(0, 0, 0)
      .addScaledVector(_shadowRight, snappedU)
      .addScaledVector(_shadowUp, snappedV)
      .addScaledVector(_shadowFwd, depthN);

    sunLight.target.position.copy(_snappedTarget);
    sunLight.position.copy(_snappedTarget).add(_sunOff);
    sunLight.target.updateMatrixWorld();
    sunLight.updateMatrixWorld();
  }

  // Query initial viewport safely
  const initSize = new THREE.Vector2();
  if (typeof renderer.getSize === 'function') {
    renderer.getSize(initSize);
  }
  let currentW = Math.max(1, Math.floor(Number.isFinite(initSize.x) ? initSize.x : 1280));
  let currentH = Math.max(1, Math.floor(Number.isFinite(initSize.y) ? initSize.y : 720));
  let currentPr = Number.isFinite(renderer.getPixelRatio?.()) && renderer.getPixelRatio() > 0
    ? renderer.getPixelRatio()
    : 1;
  if (currentW * currentPr < 1 || currentH * currentPr < 1) {
    currentPr = Math.max(currentPr, 1 / Math.min(currentW, currentH));
  }

  const effInitW = Math.max(1, Math.round(currentW * currentPr));
  const effInitH = Math.max(1, Math.round(currentH * currentPr));
  const maxSamples = (renderer.capabilities && typeof renderer.capabilities.maxSamples === 'number')
    ? renderer.capabilities.maxSamples
    : 4;
  const samples = isSoftwareGl ? 0 : Math.min(4, Math.max(0, maxSamples));

  const composerTarget = new THREE.WebGLRenderTarget(currentW, currentH, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    samples
  });
  composerTarget.texture.name = 'TKC.HDRComposerTarget';

  const composer = new EffectComposer(renderer, composerTarget);
  composer.setPixelRatio(currentPr);
  composer.setSize(currentW, currentH);

  // Pass 1: HDR Beauty Render
  const renderPass = new RenderPass(scene, activeCamera);
  composer.addPass(renderPass);

  // Pass 2: Ground-Truth Ambient Occlusion (enabled max-spec, bypassed on software GL)
  let gtaoPass = null;
  try {
    gtaoPass = new GTAOPass(scene, activeCamera, effInitW, effInitH);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.blendIntensity = 0.65;
    gtaoPass.updateGtaoMaterial({
      radius: 0.55,
      distanceExponent: 1.45,
      thickness: 1.15,
      distanceFallOff: 0.85,
      scale: 1.0,
      samples: 12
    });
    gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 6,
      samples: 12
    });

    // Exclude transparent surfaces, alpha-cutout foliage cards, sky domes, and custom
    // GPU-displaced grass from the MeshNormalMaterial GBuffer pass to prevent box halos.
    const baseOverrideVisibility = gtaoPass._overrideVisibility.bind(gtaoPass);
    gtaoPass._overrideVisibility = function overrideGtaoVisibility() {
      baseOverrideVisibility();
      const cache = this._visibilityCache;
      this.scene.traverse((obj) => {
        if (!obj.visible) return;
        if (obj.isSprite || (obj.userData && obj.userData.skipGtao)) {
          obj.visible = false;
          cache.push(obj);
          return;
        }
        if (obj.isMesh && obj.material) {
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (mat && (mat.transparent === true || mat.depthWrite === false || mat.alphaTest > 0)) {
            obj.visible = false;
            cache.push(obj);
          }
        }
      });
    };

    gtaoPass.enabled = !isSoftwareGl;
    composer.addPass(gtaoPass);
  } catch {
    gtaoPass = null;
  }

  // Pass 3: Directional Crepuscular God Rays + Horizon Scatter
  const godRaysPass = new ShaderPass(GodRaysShader);
  godRaysPass.uniforms.uAspect.value = currentW / currentH;
  composer.addPass(godRaysPass);

  // Pass 4: Selective HDR Unreal Bloom
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(effInitW, effInitH),
    0.25,
    0.44,
    0.94
  );
  composer.addPass(bloomPass);

  // Pass 5: Evrima Cinematic Lens Grading & Night Sense Sync
  const lensPass = new ShaderPass(EvrimaLensShader);
  if (envUniforms && envUniforms.uNightVision) {
    lensPass.uniforms.uNightVision = envUniforms.uNightVision;
  }
  lensPass.uniforms.uResolution.value.set(effInitW, effInitH);
  composer.addPass(lensPass);

  // Pass 6: Final Tone Mapping + sRGB Presentation
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  function setSize(width, height, pixelRatio) {
    if (disposed) return;
    const safeW = Math.max(1, Math.floor(Number.isFinite(width) && width > 0 ? width : 1));
    const safeH = Math.max(1, Math.floor(Number.isFinite(height) && height > 0 ? height : 1));
    let safePr = Number.isFinite(pixelRatio) && pixelRatio > 0
      ? pixelRatio
      : (Number.isFinite(renderer.getPixelRatio?.()) && renderer.getPixelRatio() > 0 ? renderer.getPixelRatio() : 1);

    if (safeW * safePr < 1 || safeH * safePr < 1) {
      safePr = Math.max(safePr, 1 / Math.min(safeW, safeH));
    }

    if (safeW === currentW && safeH === currentH && Math.abs(safePr - currentPr) < 1e-4) {
      return;
    }

    currentW = safeW;
    currentH = safeH;
    currentPr = safePr;

    const effW = Math.max(1, Math.round(safeW * safePr));
    const effH = Math.max(1, Math.round(safeH * safePr));

    composer._width = safeW;
    composer._height = safeH;
    composer.setPixelRatio(safePr);

    if (bloomPass && bloomPass.resolution) {
      bloomPass.resolution.set(effW, effH);
    }
    if (godRaysPass && godRaysPass.uniforms && godRaysPass.uniforms.uAspect) {
      godRaysPass.uniforms.uAspect.value = safeW / safeH;
    }
    if (lensPass && lensPass.uniforms && lensPass.uniforms.uResolution) {
      lensPass.uniforms.uResolution.value.set(effW, effH);
    }
  }

  function update({
    dt = 0.016,
    camera: camOverride = null,
    sunDir = null,
    dayRatio = 1.0,
    duskRatio = 0.0,
    weatherState = 'clear',
    nightSenseOn = undefined
  } = {}) {
    if (disposed) return;

    if (camOverride && camOverride !== activeCamera) {
      activeCamera = camOverride;
      renderPass.camera = activeCamera;
      if (gtaoPass) {
        gtaoPass.camera = activeCamera;
        if (gtaoPass.gtaoMaterial && gtaoPass.gtaoMaterial.defines) {
          gtaoPass.gtaoMaterial.defines.PERSPECTIVE_CAMERA = activeCamera.isPerspectiveCamera ? 1 : 0;
        }
      }
    }

    const safeDt = Math.max(0.0, Math.min(0.25, Number.isFinite(dt) ? dt : 0.016));
    const day = clamp01(dayRatio);
    const dusk = clamp01(duskRatio);

    let nvVal = 0.0;
    if (typeof nightSenseOn === 'boolean') {
      nvVal = nightSenseOn ? 1.0 : 0.0;
    } else if (envUniforms && envUniforms.uNightVision) {
      nvVal = clamp01(envUniforms.uNightVision.value);
    } else if (envUniforms && envUniforms.uNightSense) {
      nvVal = clamp01(envUniforms.uNightSense.value);
    }

    // Resolve sun direction toward the sun
    if (sunDir) {
      _sunDir.set(sunDir.x, sunDir.y, sunDir.z);
    } else if (envUniforms && envUniforms.uSunDir && envUniforms.uSunDir.value) {
      _sunDir.copy(envUniforms.uSunDir.value);
    } else if (sunLight && sunLight.target) {
      _sunDir.copy(sunLight.position).sub(sunLight.target.position);
    } else {
      _sunDir.set(0.55, 0.68, 0.48);
    }
    if (_sunDir.lengthSq() > 1e-6) {
      _sunDir.normalize();
    } else {
      _sunDir.set(0.55, 0.68, 0.48).normalize();
    }

    // Project uSunDir into screen UV and compute directional falloff
    activeCamera.getWorldDirection(_camForward);
    const forwardDot = _camForward.dot(_sunDir);
    const dirFalloff = Math.pow(smoothstep(0.0, 0.42, forwardDot), 1.35);

    if (forwardDot > 0.01) {
      _sunWorldPos.copy(activeCamera.position).addScaledVector(_sunDir, 500.0);
      _sunProj.copy(_sunWorldPos).project(activeCamera);
      godRaysPass.uniforms.uSunScreenPos.value.set(
        _sunProj.x * 0.5 + 0.5,
        _sunProj.y * 0.5 + 0.5
      );
    }

    const elevFactor = smoothstep(-0.04, 0.14, _sunDir.y);
    const timeVis = clamp01(Math.max(day, dusk * 0.9));
    const weatherMult = weatherState === 'rain' ? 0.22 : weatherState === 'mist' ? 0.72 : 1.0;
    const nightGate = 1.0 - nvVal;

    const targetGodRayInt = dirFalloff * elevFactor * timeVis * weatherMult * nightGate * (0.28 + dusk * 0.44);
    const targetScatterInt = dirFalloff * elevFactor * timeVis * (weatherState === 'rain' ? 0.25 : weatherState === 'mist' ? 0.95 : 0.68) * nightGate * (0.10 + dusk * 0.22);

    godRaysPass.uniforms.uSunIntensity.value = targetGodRayInt;
    godRaysPass.uniforms.uScatterIntensity.value = targetScatterInt;

    if (envUniforms && envUniforms.uSunColor && envUniforms.uSunColor.value) {
      godRaysPass.uniforms.uSunColor.value.copy(envUniforms.uSunColor.value);
    } else if (sunLight && sunLight.color) {
      godRaysPass.uniforms.uSunColor.value.copy(sunLight.color);
    }

    // Selective Bloom strength: 0.25 noon / 0.35 dusk / 0.42 Night Sense
    const targetBloomStrength = nvVal > 0.5
      ? 0.42
      : THREE.MathUtils.lerp(0.25, 0.35, dusk);
    const smoothFactor = safeDt > 0 ? (1.0 - Math.exp(-safeDt * 10.0)) : 1.0;
    bloomPass.strength = THREE.MathUtils.lerp(bloomPass.strength, targetBloomStrength, smoothFactor);
    bloomPass.threshold = 0.94;
    bloomPass.radius = 0.44;

    // Sync Evrima Lens grading uniforms
    lensPass.uniforms.uDayRatio.value = day;
    lensPass.uniforms.uDuskRatio.value = dusk;
    if (envUniforms && envUniforms.uNightVision) {
      lensPass.uniforms.uNightVision.value = envUniforms.uNightVision.value;
    } else {
      lensPass.uniforms.uNightVision.value = nvVal;
    }
  }

  let softwareMode = Boolean(isSoftwareGl);

  function setSoftwareMode(flag) {
    softwareMode = Boolean(flag);
    if (gtaoPass) {
      gtaoPass.enabled = !softwareMode;
    }
    if (sunLight && sunLight.shadow && sunLight.shadow.mapSize) {
      const targetSz = softwareMode ? 1024 : 2048;
      if (sunLight.shadow.mapSize.width !== targetSz) {
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
        sunLight.shadow.mapSize.set(targetSz, targetSz);
        sunLight.shadow.needsUpdate = true;
      }
    }
  }

  function render(dt) {
    if (disposed) return;
    if (softwareMode) {
      renderer.render(scene, activeCamera);
      return;
    }
    // Always mirror latest envUniforms.uNightVision right before rendering
    if (envUniforms && envUniforms.uNightVision && lensPass.uniforms.uNightVision !== envUniforms.uNightVision) {
      lensPass.uniforms.uNightVision.value = envUniforms.uNightVision.value;
    }
    composer.render(dt);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    if (gtaoPass) {
      try { gtaoPass.dispose(); } catch {}
      if (gtaoPass.gtaoMaterial) gtaoPass.gtaoMaterial.dispose();
      if (gtaoPass.blendMaterial) gtaoPass.blendMaterial.dispose();
      if (gtaoPass.depthTexture) gtaoPass.depthTexture.dispose();
    }
    try { renderPass.dispose?.(); } catch {}
    try { godRaysPass.dispose(); } catch {}
    try { bloomPass.dispose(); } catch {}
    try { lensPass.dispose(); } catch {}
    try { outputPass.dispose(); } catch {}
    try { composer.dispose(); } catch {}
    try { composerTarget.dispose(); } catch {}
  }

  return {
    composer,
    gtaoPass,
    godRaysPass,
    bloomPass,
    lensPass,
    outputPass,
    setSize,
    setSoftwareMode,
    updateSunShadowFrustum,
    update,
    render,
    dispose
  };
}
