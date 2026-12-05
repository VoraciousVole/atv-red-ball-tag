'use strict';

// Core config, graphics presets, audio engine, shared state, terrain math, and graphics-lab builders

const WP_CFG = window.ATV_TAG_WP_CONFIG || { restUrl: '', nonce: '' };
let ARENA_SIZE = 500;
let ARENA_HALF = 250;
let BOWL_START_RADIUS = 195;
let BOWL_EDGE_RADIUS = 246;
const GRAVITY = 40;
const MAX_HP = 100;
const RESPAWN_DELAY = 2.5;
const SPAWN_SHIELD_DURATION = 2.5;
const WEAPON_DEFS = {
  standard: { id: 'standard', name: 'CANNON',       cooldown: 0.78, speed: 128, damage: 28, splashRadius: 6.5,  knockback: 18, gravity: 11, color: 0xffd166, radius: 0.34, count: 1, spread: 0.0,  ammo: Infinity },
  spread:   { id: 'spread',   name: 'TRIPLE SHOT',  cooldown: 0.86, speed: 122, damage: 22, splashRadius: 5.5,  knockback: 15, gravity: 12, color: 0xf97316, radius: 0.32, count: 3, spread: 0.13, ammo: 4 },
  rapid:    { id: 'rapid',    name: 'AUTOCANNON',   cooldown: 0.19, speed: 145, damage: 13, splashRadius: 3.5,  knockback: 8,  gravity: 6,  color: 0xfacc15, radius: 0.22, count: 1, spread: 0.03, ammo: 14 },
  nuke:     { id: 'nuke',     name: 'MEGA MORTAR',  cooldown: 1.25, speed: 94,  damage: 62, splashRadius: 15.0, knockback: 34, gravity: 22, color: 0xc084fc, radius: 0.60, count: 1, spread: 0.0,  ammo: 2 }
};
const BALL_RADIUS = 2.4;
const CARRIED_BALL_SCALE = 0.48;
const STEAL_IMMUNITY_DURATION = 1.5;
const CREEK_WATER_Y = -2.2;
const ICE_LEVEL_Y = -0.8;
const FROZEN_LAKES = [
  { x: 0,   z: 0,   rx: 38, rz: 30 },
  { x: -78, z: 54,  rx: 34, rz: 26 },
  { x: 84,  z: -48, rx: 32, rz: 28 }
];
const DESERT_OASIS = { x: 95, z: 68, rx: 34, rz: 26, waterY: 1.4 };
const DESERT_LAUNCH_DUNES = [
  { x: 0,    z: -82,  yaw: 0.15,  width: 52, length: 42, height: 9.2 },
  { x: 96,   z: -24,  yaw: -0.75, width: 58, length: 46, height: 10.5 },
  { x: -102, z: 26,   yaw: 0.85,  width: 56, length: 44, height: 10.2 },
  { x: 34,   z: 112,  yaw: 2.85,  width: 60, length: 46, height: 10.8 },
  { x: -165, z: -115, yaw: 0.45,  width: 64, length: 50, height: 11.5 },
  { x: 175,  z: -130, yaw: -0.55, width: 64, length: 50, height: 11.2 },
  { x: 185,  z: 118,  yaw: -2.25, width: 62, length: 48, height: 11.4 },
  { x: -172, z: 148,  yaw: 2.35,  width: 62, length: 48, height: 11.0 },
  { x: 0,    z: 215,  yaw: 3.14,  width: 58, length: 44, height: 9.8 },
  { x: -18,  z: -210, yaw: 0.0,   width: 58, length: 44, height: 10.0 }
];

const BOT_PROFILES = [
  { name: 'Blaze', color: '#f97316', hex: 0xf97316 },
  { name: 'Viper', color: '#22c55e', hex: 0x22c55e },
  { name: 'Nova',  color: '#a855f7', hex: 0xa855f7 },
  { name: 'Dusty', color: '#eab308', hex: 0xeab308 },
  { name: 'Rocky', color: '#06b6d4', hex: 0x06b6d4 },
  { name: 'Turbo', color: '#ec4899', hex: 0xec4899 }
];

const DIFFICULTY_CONFIG = {
  easy:   { label: 'EASY', speedMult: 0.56, turnMult: 0.65, predictSec: 0.0,  crestBrake: false, tipToleranceMult: 0.85, evadeRadius: 36, fireRateMult: 1.55, aimCone: 0.24 },
  medium: { label: 'MED',  speedMult: 0.78, turnMult: 0.92, predictSec: 0.38, crestBrake: true,  tipToleranceMult: 1.0,  evadeRadius: 58, fireRateMult: 1.15, aimCone: 0.18 },
  hard:   { label: 'HARD', speedMult: 0.94, turnMult: 1.15, predictSec: 0.85, crestBrake: true,  tipToleranceMult: 1.22, evadeRadius: 82, fireRateMult: 0.88, aimCone: 0.14 }
};

const GRAPHICS_PRESETS = {
  low: {
    label: 'LOW',
    pixelRatioCap: 1.0,
    shadows: false,
    shadowMapSize: 1024,
    toneMapping: false,
    exposure: 1.0,
    pbrTerrain: false,
    grassCount: 0,
    weatherCount: 0,
    tireTrackCount: 0,
    scorchCount: 0,
    dynamicLights: false,
    ballLight: false,
    waterShader: false
  },
  medium: {
    label: 'MED',
    pixelRatioCap: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    toneMapping: true,
    exposure: 1.06,
    pbrTerrain: true,
    grassCount: 650,
    weatherCount: 220,
    tireTrackCount: 160,
    scorchCount: 48,
    dynamicLights: true,
    ballLight: true,
    waterShader: true
  },
  high: {
    label: 'HIGH',
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    toneMapping: true,
    exposure: 1.12,
    pbrTerrain: true,
    grassCount: 1600,
    weatherCount: 480,
    tireTrackCount: 320,
    scorchCount: 96,
    dynamicLights: true,
    ballLight: true,
    waterShader: true
  }
};

function detectInitialGraphicsQuality() {
  try {
    const saved = localStorage.getItem('atv_tag_graphics_quality');
    if (saved && GRAPHICS_PRESETS[saved]) return saved;
  } catch (e) {}
  const isSmallOrTouch = (window.innerWidth < 768) || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
  return isSmallOrTouch ? 'medium' : 'high';
}

let graphicsQuality = detectInitialGraphicsQuality();
function getGfx() { return GRAPHICS_PRESETS[graphicsQuality] || GRAPHICS_PRESETS.medium; }

const config = {
  mode: 'solo',
  gameMode: 'deathmatch',
  playerName: 'Player 1',
  durationMinutes: 5,
  lives: 3,
  modBudget: 3,
  botCount: 3,
  difficulty: 'medium',
  map: 'steel_mill',
  tankClass: 'abrams',
  mods: { gun: 'stock', engine: 'stock', utility: 'none' }
};

const mp = {
  active: false,
  roomCode: '',
  playerId: 'p_' + Math.random().toString(36).slice(2, 10),
  hostId: '',
  isHost: false,
  status: 'lobby',
  players: [],
  syncTimer: null,
  p2pTimer: null,
  peers: {},
  rtcOutQueue: [],
  pendingClaim: null,
  lastClaimAt: 0,
  usingP2P: false
};

let scene, camera, renderer, clock;
let hemiLight = null, sunLight = null, ballLight = null;
let foliageMesh = null, weatherSystem = null, waterShaderMats = [];
let tireTrackMesh = null, tireTrackIndex = 0, tireTrackCapacity = 0;
const tireTrackDummy = new THREE.Object3D();
let cachedTerrainBumpTex = null;
let gfxElapsedTime = 0;
const IRON_RAIL_RADIUS = 114;
const IRON_RAIL_Y = 2.5;
let ironRailTrain = null;
let ironRailSmokePuffs = [];
let worldGroup = null;
let currentMapId = 'steel_mill';
let matchActive = false;
let timeRemaining = 300;
let ballCarrier = null;
let stealImmunityTimer = 0;
let menuOrbitAngle = 0;
let matchEndDelayTimer = 0;
let mouseFireDown = false;
let cameraMode = 'chase'; // 'chase' | 'topdown'
let hitIndicatorTimer = 0;
let cameraShake = 0;
function addCameraShake(amt) { cameraShake = Math.min(1.6, Math.max(cameraShake, amt || 0)); }

const atvs = [];
let playerATV = null;
let redBall = null;
const projectiles = [];
const explosions = [];
const wrecks = [];
const pickups = [];
const barrels = [];
const mines = [];
const destructibles = [];
const killFeed = [];
const obstacles = [];
const boxObstacles = [];
const ramps = [];
const bridges = [];
const keys = {};
const touchInput = { left: false, right: false, gas: false, brake: false, drift: false, fire: false, util: false, joyX: 0, joyY: 0 };
let minimapBgCanvas = null;
let minimapHidden = false;
try { minimapHidden = localStorage.getItem('atv_tag_minimap_hidden') === '1'; } catch (e) {}
let scorchMesh = null, scorchIndex = 0, scorchCapacity = 0;
const scorchDummy = new THREE.Object3D();
let cachedScorchTex = null;
const turretDebris = [];
const debrisChunks = [];
const beamTrails = [];
const repairBays = [];
const boostPads = [];
const searchlights = [];
const combatFlashLights = [];
const arenaEventState = { nextTimer: 42, activeTimer: 0, type: '', count: 0, warned30: false };
let hitStopTimer = 0;
let hitStopCooldown = 0;
let finalSlowMoTimer = 0;
let introCamTimer = 0;
let cameraFovKick = 0;
let announcerTimer = 0;
const threatArcTimers = { front: 0, right: 0, rear: 0, left: 0 };
let crtFilterEnabled = true;
try { crtFilterEnabled = localStorage.getItem('wdl_crt_filter') !== '0'; } catch (e) {}
let announcerPack = 'wdl';
let secretMenuUnlocked = false;
let musicEnabled = true;
try {
  const savedPack = localStorage.getItem('wdl_announcer_pack');
  if (savedPack === 'willie' || savedPack === 'wdl' || savedPack === 'off') announcerPack = savedPack;
  secretMenuUnlocked = localStorage.getItem('wdl_secret_booth') === '1' || announcerPack === 'willie' || announcerPack === 'off';
  musicEnabled = localStorage.getItem('wdl_music_enabled') !== '0';
} catch (e) {}
const modeState = {
  type: 'deathmatch',
  koth: { x: 0, z: 0, y: 0, radius: 16, rotateTimer: 35, holderId: '', contested: false, mesh: null, ringMat: null, beamMat: null, targetScore: 60 },
  ctf: {
    scores: { blue: 0, red: 0 },
    targetScore: 3,
    bases: { blue: { x: 0, z: -78 }, red: { x: 0, z: 78 } },
    flags: {
      blue: { x: 0, z: -78, y: 0, carrierId: '', atBase: true, dropTimer: 0, mesh: null, baseMesh: null },
      red:  { x: 0, z:  78, y: 0, carrierId: '', atBase: true, dropTimer: 0, mesh: null, baseMesh: null }
    }
  }
};
function isEnemyVehicle(a, b) {
  if (!a || !b || a === b) return false;
  if (modeState.type === 'ctf' && a.team && b.team && a.team === b.team) return false;
  return true;
}
function triggerHitStop(dur) {
  if (hitStopCooldown > 0) return;
  hitStopTimer = Math.max(hitStopTimer, dur || 0.032);
  hitStopCooldown = 0.45;
}
function addCameraFovKick(deg) { cameraFovKick = Math.max(-6, Math.min(9, cameraFovKick + (deg || 0))); }

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
    this.compressor = null;
    this.whiteBuf = null;
    this.gritBuf = null;
    this.lastPlayed = {};
    this.voiceBuffers = {};
    this.voiceLoading = {};
    this.currentVoiceSrc = null;
    this.voiceBusyUntil = 0;
    // Subtle procedural industrial big-beat arena soundtrack
    this.musicGain = null;
    this.musicTimer = null;
    this.musicRunning = false;
    this.musicStep = 0;
    this.musicNextTime = 0;
    // Continuous multi-layer vehicle engine rig
    this.eng = null;
    this._lastChassis = '';
    this._lastHover = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();

    // Master dynamics bus so intense multi-tank firefights stay punchy without clipping
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 14;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.14;

    // Warm soft-clip saturation bus for gritty mechanical/ballistic punch (eliminates clean "pong" tones)
    this.satDrive = this.ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i * 2) / 1024 - 1;
      curve[i] = Math.tanh(x * 2.4);
    }
    this.satDrive.curve = curve;
    this.satDrive.oversample = '2x';
    this.satDrive.connect(this.compressor);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.92;
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Pre-generate shared noise buffers once to avoid per-shot allocations
    const sr = this.ctx.sampleRate;
    this.whiteBuf = this.ctx.createBuffer(1, sr * 2, sr);
    const wd = this.whiteBuf.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;

    this.gritBuf = this.ctx.createBuffer(1, sr * 2, sr);
    const gd = this.gritBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < gd.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      gd[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.18) * 2.2));
    }

    this._initEngineRig();
  }

  _initEngineRig() {
    const ctx = this.ctx;
    const out = this.compressor;

    // Layer 1: Primary engine oscillator + sub/harmonic oscillator -> lowpass filter
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc2Gain = ctx.createGain();
    const engFilter = ctx.createBiquadFilter();
    const engGain = ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.value = 46;
    osc2.frequency.value = 23;
    osc2Gain.gain.value = 0.55;
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 200;
    engFilter.Q.value = 2.0;
    engGain.gain.value = 0;
    osc1.connect(engFilter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(out);
    osc1.start();
    osc2.start();

    // Layer 2: Mechanical tread clatter / hover air-cushion / surface noise with rhythmic LFO
    const treadSrc = ctx.createBufferSource();
    treadSrc.buffer = this.gritBuf;
    treadSrc.loop = true;
    const treadFilter = ctx.createBiquadFilter();
    treadFilter.type = 'bandpass';
    treadFilter.frequency.value = 260;
    treadFilter.Q.value = 1.6;
    const treadModGain = ctx.createGain();
    treadModGain.gain.value = 0.7;
    const treadGain = ctx.createGain();
    treadGain.gain.value = 0;

    const treadLfo = ctx.createOscillator();
    treadLfo.type = 'triangle';
    treadLfo.frequency.value = 7;
    const treadLfoDepth = ctx.createGain();
    treadLfoDepth.gain.value = 0.35;
    treadLfo.connect(treadLfoDepth);
    treadLfoDepth.connect(treadModGain.gain);

    treadSrc.connect(treadFilter);
    treadFilter.connect(treadModGain);
    treadModGain.connect(treadGain);
    treadGain.connect(out);
    treadSrc.start();
    treadLfo.start();

    // Layer 3: Mod whine oscillator (Turbo spool, Gyro flywheel, Hover turbine, Overdrive jet)
    const modOsc = ctx.createOscillator();
    modOsc.type = 'sine';
    modOsc.frequency.value = 320;
    const modFilter = ctx.createBiquadFilter();
    modFilter.type = 'bandpass';
    modFilter.frequency.value = 600;
    modFilter.Q.value = 3.0;
    const modGain = ctx.createGain();
    modGain.gain.value = 0;
    modOsc.connect(modFilter);
    modFilter.connect(modGain);
    modGain.connect(out);
    modOsc.start();

    this.eng = {
      osc1, osc2, osc2Gain, engFilter, engGain,
      treadFilter, treadLfo, treadLfoDepth, treadGain,
      modOsc, modFilter, modGain
    };
  }

  _canPlay(tag, minGapMs) {
    const now = performance.now();
    const prev = this.lastPlayed[tag] || 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed[tag] = now;
    return true;
  }

  _attenuate(dist, isRemoteSource) {
    if (typeof dist !== 'number' || dist <= 0) return { gain: isRemoteSource ? 0.72 : 1.0, lpf: 12000 };
    if (dist > 130) return { gain: 0, lpf: 500 };
    const norm = Math.max(0, Math.min(1, dist / 130));
    const gain = Math.pow(1 - norm, 1.7) * (isRemoteSource ? 0.72 : 1.0);
    const lpf = Math.max(480, 10500 * Math.pow(1 - norm, 2.5));
    return { gain, lpf };
  }

  setMuted(m) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.92, this.ctx.currentTime, 0.04);
    }
  }

  updateEngine(speedRatio, active, optsOrPitch) {
    if (!this.ctx || !this.eng) return;
    const now = this.ctx.currentTime;
    const e = this.eng;
    if (this.muted || !active) {
      e.engGain.gain.setTargetAtTime(0, now, 0.08);
      e.treadGain.gain.setTargetAtTime(0, now, 0.08);
      e.modGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const opts = (optsOrPitch && typeof optsOrPitch === 'object')
      ? optsOrPitch
      : { pitchMult: typeof optsOrPitch === 'number' ? optsOrPitch : 1.0 };

    const classId = opts.classId || 'abrams';
    const mods = opts.mods || {};
    const engMod = mods.engine || 'stock';
    const isHover = !!opts.hover || engMod === 'hover' || classId === 'hovertank';
    const armorWeight = (mods.utility === 'armor') ? 0.92 : 1.0;
    const spd = Math.min(1.35, Math.abs(speedRatio || 0));
    const steer = Math.min(1, Math.abs(opts.steer || 0));
    const strafe = Math.min(1, Math.abs(opts.strafe || 0));
    const throttle = Math.min(1, Math.abs(opts.throttle || 0));
    const grounded = opts.grounded !== false;
    const inWater = !!opts.inWater;
    const onIce = !!opts.onIce;
    const drifting = !!opts.drifting;
    const overdrive = !!opts.overdrive;
    const hpRatio = typeof opts.hpRatio === 'number' ? opts.hpRatio : 1.0;

    // Per-chassis sonic profiles (base Hz, rev range, sub-harmonic ratio, waveform, filter range, tread character)
    const profiles = {
      goliath:   { base: 29, span: 38, sub: 0.50, subAmt: 0.85, w1: 'sawtooth', w2: 'triangle', fMin: 115, fMax: 310, treadFreq: 165, treadQ: 2.2, lfoMin: 3.5, lfoMax: 12, treadVol: 0.055, engVol: 0.068 },
      rhino:     { base: 36, span: 48, sub: 0.50, subAmt: 0.72, w1: 'sawtooth', w2: 'square',   fMin: 145, fMax: 390, treadFreq: 210, treadQ: 2.0, lfoMin: 4.5, lfoMax: 15, treadVol: 0.048, engVol: 0.060 },
      abrams:    { base: 44, span: 62, sub: 0.50, subAmt: 0.55, w1: 'sawtooth', w2: 'triangle', fMin: 180, fMax: 520, treadFreq: 270, treadQ: 1.8, lfoMin: 5.5, lfoMax: 18, treadVol: 0.042, engVol: 0.054 },
      inferno:   { base: 48, span: 68, sub: 0.75, subAmt: 0.50, w1: 'sawtooth', w2: 'sawtooth', fMin: 210, fMax: 600, treadFreq: 340, treadQ: 1.5, lfoMin: 6.0, lfoMax: 19, treadVol: 0.044, engVol: 0.052 },
      hornet:    { base: 64, span: 96, sub: 1.50, subAmt: 0.34, w1: 'sawtooth', w2: 'triangle', fMin: 260, fMax: 840, treadFreq: 480, treadQ: 1.2, lfoMin: 8.0, lfoMax: 24, treadVol: 0.032, engVol: 0.048 },
      mototank:  { base: 74, span: 122, sub: 2.00, subAmt: 0.28, w1: 'sawtooth', w2: 'square',  fMin: 300, fMax: 1050, treadFreq: 620, treadQ: 1.1, lfoMin: 10, lfoMax: 28, treadVol: 0.030, engVol: 0.046 },
      hovertank: { base: 86, span: 78, sub: 1.50, subAmt: 0.42, w1: 'sine',     w2: 'triangle', fMin: 280, fMax: 920, treadFreq: 760, treadQ: 0.9, lfoMin: 2.5, lfoMax: 6.0, treadVol: 0.036, engVol: 0.052 }
    };
    const p = profiles[classId] || profiles.abrams;

    // Switch oscillator waveforms only when chassis/hover mode changes
    if (this._lastChassis !== classId || this._lastHover !== isHover) {
      e.osc1.type = isHover ? 'sine' : p.w1;
      e.osc2.type = isHover ? 'triangle' : p.w2;
      this._lastChassis = classId;
      this._lastHover = isHover;
    }

    const load = Math.min(1.4, spd + throttle * 0.22 + steer * 0.14 + strafe * 0.18);
    const odMult = overdrive ? 1.28 : 1.0;
    const turboMult = engMod === 'turbo' ? 1.10 : 1.0;
    const sputter = hpRatio < 0.35 ? (0.88 + 0.16 * Math.sin(now * 26) * Math.cos(now * 11)) : 1.0;

    // 1. Primary + harmonic engine pitch & filter
    const baseHz = (isHover ? Math.max(76, p.base * 1.45) : p.base) * armorWeight * turboMult;
    const f1 = (baseHz + load * p.span * (isHover ? 0.78 : 1.0)) * odMult * sputter;
    const f2 = f1 * (isHover ? 1.498 : p.sub);
    e.osc1.frequency.setTargetAtTime(f1, now, 0.055);
    e.osc2.frequency.setTargetAtTime(f2, now, 0.055);
    e.osc2Gain.gain.setTargetAtTime(isHover ? 0.44 : p.subAmt, now, 0.08);

    const cutoff = (p.fMin + Math.min(1.2, spd + throttle * 0.35) * (p.fMax - p.fMin)) * (overdrive ? 1.45 : 1.0) * (hpRatio < 0.35 ? 0.85 : 1.0);
    e.engFilter.frequency.setTargetAtTime(cutoff, now, 0.06);
    e.engGain.gain.setTargetAtTime(p.engVol * (0.48 + Math.min(1, load) * 0.68) * (overdrive ? 1.25 : 1.0) * (hpRatio < 0.35 ? (0.82 + 0.18 * Math.sin(now * 31)) : 1.0), now, 0.06);

    // 2. Tread clatter / hover air cushion / drift screech / water splash
    const moveEnergy = Math.min(1.2, spd + steer * (isHover ? 0.25 : 0.45) + strafe * 0.55);
    const sputterDepth = hpRatio < 0.35 ? 0.16 : 0;
    if (isHover) {
      e.treadFilter.frequency.setTargetAtTime(620 + moveEnergy * 680 + strafe * 320, now, 0.07);
      e.treadFilter.Q.setTargetAtTime(1.1, now, 0.08);
      e.treadLfo.frequency.setTargetAtTime(2.6 + moveEnergy * 4.5, now, 0.08);
      e.treadLfoDepth.gain.setTargetAtTime(0.14 + sputterDepth, now, 0.08);
      e.treadGain.gain.setTargetAtTime(0.018 + moveEnergy * 0.032, now, 0.07);
    } else if (!grounded) {
      e.treadGain.gain.setTargetAtTime(0.004, now, 0.08);
    } else if (drifting && spd > 0.35) {
      // Scout tire drift screech / gravel skid
      e.treadFilter.frequency.setTargetAtTime(1150 + spd * 450, now, 0.05);
      e.treadFilter.Q.setTargetAtTime(3.6, now, 0.06);
      e.treadLfo.frequency.setTargetAtTime(22, now, 0.06);
      e.treadLfoDepth.gain.setTargetAtTime(0.18 + sputterDepth, now, 0.06);
      e.treadGain.gain.setTargetAtTime(0.048, now, 0.05);
    } else if (inWater && spd > 0.12) {
      e.treadFilter.frequency.setTargetAtTime(420 + spd * 420, now, 0.06);
      e.treadFilter.Q.setTargetAtTime(0.85, now, 0.08);
      e.treadLfo.frequency.setTargetAtTime(6 + spd * 8, now, 0.08);
      e.treadLfoDepth.gain.setTargetAtTime(0.15 + sputterDepth, now, 0.08);
      e.treadGain.gain.setTargetAtTime(0.052 * Math.min(1, spd * 1.3), now, 0.06);
    } else {
      const iceSoft = onIce ? 0.55 : 1.0;
      const treadF = p.treadFreq * (0.78 + moveEnergy * 0.65) * (onIce ? 1.55 : 1.0);
      e.treadFilter.frequency.setTargetAtTime(treadF, now, 0.06);
      e.treadFilter.Q.setTargetAtTime(p.treadQ, now, 0.08);
      e.treadLfo.frequency.setTargetAtTime(p.lfoMin + moveEnergy * (p.lfoMax - p.lfoMin), now, 0.06);
      e.treadLfoDepth.gain.setTargetAtTime((onIce ? 0.12 : 0.44) + sputterDepth, now, 0.06);
      e.treadGain.gain.setTargetAtTime((moveEnergy > 0.05 ? p.treadVol * Math.min(1.15, moveEnergy * 1.1) : 0) * iceSoft, now, 0.06);
    }

    // 3. Engine-mod & active-state turbine/gyro/overdrive layer
    let modFreq = 320;
    let modVol = 0;
    if (overdrive) {
      modFreq = 460 + spd * 540;
      modVol = 0.040;
    } else if (engMod === 'turbo') {
      modFreq = 520 + spd * 780 + throttle * 160;
      modVol = 0.007 + Math.min(1, spd) * 0.022;
    } else if (engMod === 'gyro') {
      modFreq = 360 + steer * 340 + spd * 120;
      modVol = 0.005 + steer * 0.020;
    } else if (isHover) {
      modFreq = 240 + spd * 180 + strafe * 140;
      modVol = 0.011 + (spd + strafe) * 0.013;
    }
    e.modOsc.frequency.setTargetAtTime(modFreq, now, 0.06);
    e.modFilter.frequency.setTargetAtTime(modFreq * 1.15, now, 0.06);
    e.modGain.gain.setTargetAtTime(modVol, now, 0.07);
  }

  // Helper: play a shaped noise burst routed through saturation + master compressor
  _noiseBurst(startTime, dur, filterType, freqStart, freqEnd, q, gainPeak, distAtten, useGrit, rawClean) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = useGrit ? this.gritBuf : this.whiteBuf;
    const maxOffset = Math.max(0.05, src.buffer.duration - dur - 0.05);
    const offset = Math.random() * maxOffset;

    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    const f0 = Math.min(freqStart, distAtten.lpf);
    const f1 = Math.max(40, Math.min(freqEnd, distAtten.lpf));
    filt.frequency.setValueAtTime(f0, startTime);
    if (f1 !== f0) filt.frequency.exponentialRampToValueAtTime(f1, startTime + dur);
    if (q) filt.Q.value = q;

    const g = ctx.createGain();
    const peak = Math.max(0.001, gainPeak * distAtten.gain);
    g.gain.setValueAtTime(peak, startTime);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

    src.connect(filt);
    filt.connect(g);
    g.connect(rawClean ? this.compressor : this.satDrive);
    src.start(startTime, offset, dur + 0.02);
  }

  // Helper: play a pitch-swept oscillator routed through saturation or clean bus
  _toneSweep(startTime, dur, type, freqStart, freqEnd, gainPeak, distAtten, lpfFreq, useSat) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
    if (freqEnd !== freqStart) {
      o.frequency.exponentialRampToValueAtTime(Math.max(18, freqEnd), startTime + dur);
    }

    const g = ctx.createGain();
    const peak = Math.max(0.001, gainPeak * distAtten.gain);
    g.gain.setValueAtTime(peak, startTime);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

    const dest = useSat ? this.satDrive : this.compressor;
    if (lpfFreq || distAtten.lpf < 12000) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = Math.min(lpfFreq || 14000, distAtten.lpf);
      o.connect(f);
      f.connect(g);
    } else {
      o.connect(g);
    }
    g.connect(dest);
    o.start(startTime);
    o.stop(startTime + dur + 0.02);
  }

  playWeaponShot(opts) {
    if (!this.ctx || this.muted) return;
    const o = opts || {};
    const att = this._attenuate(o.dist, !o.isPlayer);
    if (att.gain < 0.03) return;

    const wId = o.weaponId || 'standard';
    const def = o.def || {};
    const gunMod = o.gunMod || 'stock';
    const classId = o.classId || 'abrams';
    const tag = o.isPlayer ? 'shot_p' : ('shot_ai_' + (wId === 'standard' ? classId : wId));
    const minGap = def.ignoreFrontArmor ? 60 : (def.cooldown && def.cooldown < 0.3 ? 52 : 42);
    if (!this._canPlay(tag, minGap)) return;

    const now = this.ctx.currentTime;
    const jit = 0.93 + Math.random() * 0.14;

    // 1. Arena pickup weapons
    if (wId === 'nuke') {
      // Colossal Mega Mortar: cavernous steel tube THOOMP + sub-bass shockwave + gritty blast tail
      this._toneSweep(now, 0.48, 'sine', 88 * jit, 20, 0.36, att, 240, true);
      this._noiseBurst(now, 0.44, 'lowpass', 620, 85, 1.3, 0.34, att, true);
      this._noiseBurst(now, 0.16, 'bandpass', 320 * jit, 110, 2.2, 0.24, att, true);
      return;
    }
    if (wId === 'spread') {
      // Triple Shot: heavy triple-chamber scatter blast
      this._toneSweep(now, 0.22, 'sine', 130 * jit, 32, 0.28, att, 340, true);
      this._noiseBurst(now, 0.22, 'bandpass', 950, 190, 0.9, 0.28, att, true);
      this._noiseBurst(now + 0.018, 0.14, 'highpass', 1400, 520, 0.9, 0.14, att, false);
      return;
    }
    if (wId === 'rapid') {
      // Autocannon pickup: gritty high-RPM percussive gunpowder bark + bolt clack
      this._toneSweep(now, 0.075, 'sine', 135 * jit, 48, 0.18, att, 320, true);
      this._noiseBurst(now, 0.065, 'bandpass', 1350 * jit, 380, 1.3, 0.19, att, false);
      this._noiseBurst(now, 0.03, 'highpass', 2600, 1800, 1.0, 0.08, att, false);
      return;
    }

    // 2. Gun Mods that transform the weapon acoustics
    if (gunMod === 'mortar') {
      // Arc Mortar: deep hollow steel tube THOOMP + pressurized air burst (no cartoony whistle)
      this._toneSweep(now, 0.28, 'sine', 105 * jit, 28, 0.32, att, 260, true);
      this._noiseBurst(now, 0.26, 'bandpass', 380 * jit, 110, 2.4, 0.30, att, true);
      this._noiseBurst(now + 0.02, 0.18, 'lowpass', 920, 220, 0.9, 0.15, att, false);
      return;
    }
    if (gunMod === 'rail') {
      // Rail Laser mod: supersonic whip-crack + heavy capacitor thump + crackling ionized air
      this._noiseBurst(now, 0.055, 'highpass', 2200, 700, 1.1, 0.24, att, false);
      this._toneSweep(now, 0.20, 'sine', 150 * jit, 32, 0.28, att, 360, true);
      this._noiseBurst(now + 0.01, 0.18, 'bandpass', 1650 * jit, 340, 2.2, 0.20, att, true);
      return;
    }

    const isSiegeMod = (gunMod === 'siege');
    const isHydraMod = (gunMod === 'hydra');
    const siegePitch = isSiegeMod ? 0.80 : 1.0;
    const siegeDur = isSiegeMod ? 1.30 : 1.0;
    const siegeGain = isSiegeMod ? 1.22 : 1.0;

    const fireOnce = (t0, gScale, pScale) => {
      const pm = jit * siegePitch * pScale;
      const gm = siegeGain * gScale;

      if (def.ignoreFrontArmor || classId === 'inferno') {
        // Inferno Flamethrower: roaring pressurized fire jet + propane ignition thump
        this._noiseBurst(t0, 0.15 * siegeDur, 'bandpass', 720 * pm, 260 * pm, 1.0, 0.19 * gm, att, true);
        this._noiseBurst(t0, 0.09 * siegeDur, 'highpass', 2100, 1100, 0.8, 0.07 * gm, att, false);
        this._toneSweep(t0, 0.10, 'sine', 95 * pm, 48, 0.10 * gm, att, 240, true);
        return;
      }

      if (def.homing > 0 || classId === 'hornet') {
        // Hornet Homing Salvo: dual staggered missile pod pop + roaring rocket propellant fwoosh (zero pong bloop!)
        for (let m = 0; m < 2; m++) {
          const mt = t0 + m * 0.06;
          this._toneSweep(mt, 0.085, 'sine', 96 * pm, 36, 0.16 * gm, att, 220, true);
          this._noiseBurst(mt, 0.045, 'bandpass', 900 * pm, 320, 1.5, 0.14 * gm, att, true);
          this._noiseBurst(mt + 0.015, 0.26 * siegeDur, 'bandpass', 1600 * pm, 460, 1.1, 0.17 * gm, att, false);
        }
        return;
      }

      if (classId === 'goliath') {
        // Goliath Siege Howitzer: earth-shaking artillery boom + long rumbling tail + steel breech slam
        this._toneSweep(t0, 0.48 * siegeDur, 'sine', 82 * pm, 19, 0.38 * gm, att, 220, true);
        this._noiseBurst(t0, 0.44 * siegeDur, 'lowpass', 580 * pm, 82, 1.1, 0.34 * gm, att, true);
        this._noiseBurst(t0, 0.11, 'bandpass', 1250, 380, 1.3, 0.20 * gm, att, false);
        this._noiseBurst(t0 + 0.07, 0.09, 'bandpass', 420, 160, 2.4, 0.12 * gm, att, true);
        return;
      }

      if (classId === 'rhino') {
        // Rhino HV Rail Cannon: supersonic ballistic crack + heavy armor recoil boom + ionized hiss
        this._noiseBurst(t0, 0.06, 'highpass', 1900, 620, 1.0, 0.24 * gm, att, false);
        this._toneSweep(t0, 0.25 * siegeDur, 'sine', 142 * pm, 30, 0.32 * gm, att, 340, true);
        this._noiseBurst(t0 + 0.01, 0.22 * siegeDur, 'bandpass', 1300 * pm, 280, 1.8, 0.22 * gm, att, true);
        return;
      }

      if (classId === 'hovertank') {
        // HoverTank Plasma Bolter: deep electromagnetic thwump + crackling plasma discharge (gritty, not pew-pew)
        this._toneSweep(t0, 0.18 * siegeDur, 'sine', 132 * pm, 36, 0.24 * gm, att, 300, true);
        this._noiseBurst(t0, 0.14 * siegeDur, 'bandpass', 1480 * pm, 360, 2.4, 0.19 * gm, att, true);
        this._noiseBurst(t0, 0.06, 'highpass', 2400, 950, 1.1, 0.10 * gm, att, false);
        return;
      }

      if (classId === 'mototank') {
        // MotoTank Twin Autoguns: rapid mechanical dak-dak gunpowder pops + crisp bolt clacks
        for (let b = 0; b < 2; b++) {
          const bt = t0 + b * 0.038;
          this._toneSweep(bt, 0.065, 'sine', 128 * pm * (1 + b * 0.04), 46, 0.16 * gm, att, 300, true);
          this._noiseBurst(bt, 0.06, 'bandpass', 1450 * pm, 420, 1.4, 0.17 * gm, att, false);
          this._noiseBurst(bt, 0.025, 'highpass', 2800, 1600, 1.0, 0.07 * gm, att, false);
        }
        return;
      }

      // Default: Abrams M1A1 120mm Cannon — crisp balanced MBT boom + muzzle crack + breech clank
      this._toneSweep(t0, 0.28 * siegeDur, 'sine', 126 * pm, 28, 0.32 * gm, att, 320, true);
      this._noiseBurst(t0, 0.22 * siegeDur, 'bandpass', 920 * pm, 180, 1.1, 0.26 * gm, att, true);
      this._noiseBurst(t0, 0.07, 'highpass', 1800, 680, 1.0, 0.13 * gm, att, false);
    };

    if (isHydraMod && classId !== 'mototank' && classId !== 'hornet' && classId !== 'inferno') {
      fireOnce(now, 0.80, 1.06);
      fireOnce(now + 0.044, 0.74, 1.12);
    } else {
      fireOnce(now, 1.0, 1.0);
    }
  }

  playImpact(opts) {
    if (!this.ctx || this.muted) return;
    const o = opts || {};
    const att = this._attenuate(o.dist, o.dist > 0);
    if (att.gain < 0.03) return;

    const hitZone = o.hitZone || null;
    const isFatal = !!o.isFatal;
    const isFlame = !!o.isFlame;
    const isTerrain = !!o.isTerrain;
    const splash = o.splashRadius || 5;
    const tag = isTerrain ? 'imp_terr' : ('imp_' + (hitZone || 'splash'));
    if (!this._canPlay(tag, isFlame ? 75 : 48)) return;

    const now = this.ctx.currentTime;
    const jit = 0.92 + Math.random() * 0.16;

    if (isFlame) {
      this._noiseBurst(now, 0.13, 'highpass', 2200 * jit, 850, 1.1, 0.13, att, false);
      return;
    }

    if (isTerrain) {
      // Ground / wall impact thump scaled by shell splash radius
      const heavy = splash >= 9.5;
      const dur = heavy ? 0.34 : (splash <= 3.6 ? 0.11 : 0.20);
      this._toneSweep(now, dur, 'sine', (heavy ? 82 : 112) * jit, 22, heavy ? 0.24 : 0.14, att, 240, true);
      this._noiseBurst(now, dur * 0.9, 'lowpass', heavy ? 460 : 580, 90, 1.0, heavy ? 0.22 : 0.13, att, true);
      return;
    }

    if (hitZone === 'front') {
      // Front Armor Block: heavy dull steel THUNK + brief damped metallic clank (no pong boop!)
      this._toneSweep(now, 0.12, 'sine', 128 * jit, 42, 0.22, att, 280, true);
      this._noiseBurst(now, 0.085, 'bandpass', 1850 * jit, 780, 3.2, 0.18, att, false);
      this._noiseBurst(now, 0.055, 'highpass', 2600, 1400, 1.5, 0.09, att, false);
    } else if (hitZone === 'rear') {
      // Rear Critical Hit: brutal armor-shredding CRACK-CRUNCH + heavy sub-slam
      this._toneSweep(now, 0.26, 'sine', 118 * jit, 24, 0.32, att, 260, true);
      this._noiseBurst(now, 0.24, 'bandpass', 1250 * jit, 190, 1.0, 0.28, att, true);
      this._noiseBurst(now, 0.09, 'highpass', 2100, 680, 1.2, 0.18, att, false);
    } else {
      // Side / direct hull hit: solid steel-piercing crunch + heavy thud
      this._toneSweep(now, 0.18, 'sine', 124 * jit, 32, 0.25, att, 280, true);
      this._noiseBurst(now, 0.16, 'bandpass', 920 * jit, 210, 1.1, 0.22, att, true);
    }

    if (isFatal) {
      // Kill-confirm collapsing metal crunch
      this._noiseBurst(now + 0.02, 0.28, 'bandpass', 1500, 260, 1.2, 0.22, att, true);
      this._toneSweep(now + 0.02, 0.24, 'sine', 96 * jit, 26, 0.20, att, 240, true);
    }
  }

  playRicochet(dist) {
    if (!this.ctx || this.muted) return;
    const att = this._attenuate(dist, dist > 0);
    if (att.gain < 0.05 || !this._canPlay('ricochet', 65)) return;
    const now = this.ctx.currentTime;
    const jit = 0.90 + Math.random() * 0.20;
    // Short, subtle, noise-blended metallic glancing tink (not a Pong sine sweep)
    this._noiseBurst(now, 0.075, 'bandpass', 2600 * jit, 1100, 4.5, 0.11, att, false);
    this._noiseBurst(now, 0.04, 'highpass', 3200, 1800, 1.5, 0.06, att, false);
  }

  playRamImpact(intensity, isTurboRam, dist) {
    if (!this.ctx || this.muted) return;
    const att = this._attenuate(dist, dist > 0);
    if (att.gain < 0.04 || !this._canPlay('ram', 120)) return;
    const now = this.ctx.currentTime;
    const scale = Math.min(1.3, Math.max(0.45, (intensity || 20) / 28));
    const jit = 0.92 + Math.random() * 0.16;
    // Heavy steel-on-steel ramming crunch + chassis groan
    this._toneSweep(now, 0.24, 'sine', 108 * jit, 24, 0.30 * scale * (isTurboRam ? 1.25 : 1.0), att, 260, true);
    this._noiseBurst(now, 0.24, 'bandpass', isTurboRam ? 1100 : 760, 170, 1.2, 0.26 * scale, att, true);
    if (isTurboRam) {
      this._noiseBurst(now + 0.015, 0.16, 'bandpass', 1800 * jit, 520, 2.2, 0.16 * scale, att, false);
    }
  }

  playExplosion(big, dist) {
    if (!this.ctx || this.muted) return;
    const att = this._attenuate(dist, dist > 12);
    if (att.gain < 0.03) return;
    if (!this._canPlay(big ? 'exp_big' : 'exp_sm', big ? 65 : 50)) return;

    const now = this.ctx.currentTime;
    const dur = big ? 0.72 : 0.32;
    const jit = 0.92 + Math.random() * 0.16;

    // Sub-bass shockwave
    this._toneSweep(now, dur * 0.85, 'sine', (big ? 82 : 108) * jit, 18, big ? 0.36 : 0.20, att, 220, true);
    // Roaring explosion body
    this._noiseBurst(now, dur, 'lowpass', big ? 580 : 720, 75, 1.1, big ? 0.36 : 0.21, att, true);

    if (big) {
      // Secondary crackling fire debris + collapsing steel groan for tank kills / mega blasts
      this._noiseBurst(now + 0.08, 0.54, 'bandpass', 1350, 280, 1.3, 0.20, att, false);
      this._toneSweep(now + 0.06, 0.42, 'sawtooth', 120 * jit, 38, 0.10, att, 300, true);
    }
  }

  // Backward-compatible wrappers
  playCannon(weaponType, dist) {
    this.playWeaponShot({ weaponId: weaponType === 'nuke' || weaponType === 'rapid' || weaponType === 'spread' ? weaponType : 'standard', classId: weaponType === 'heavy' ? 'goliath' : 'abrams', dist });
  }
  playLaser(dist) { this.playWeaponShot({ gunMod: 'rail', dist }); }
  playFlame(dist) { this.playWeaponShot({ classId: 'inferno', def: { ignoreFrontArmor: true }, dist }); }
  playHit(isFatal, hitZone, dist) { this.playImpact({ isFatal, hitZone, dist }); }

  playOverdrive() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 12000 };
    // Rising turbo afterburner spool + ignition punch
    this._toneSweep(now, 0.38, 'sawtooth', 140, 560, 0.11, att, 1800, true);
    this._toneSweep(now, 0.24, 'sine', 90, 190, 0.18, att, 300, true);
    this._noiseBurst(now, 0.38, 'bandpass', 480, 2000, 1.2, 0.20, att, false);
  }

  playCloak() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 12000 };
    // Subtle phase-shift air shimmer
    this._noiseBurst(now, 0.28, 'bandpass', 2200, 480, 2.8, 0.13, att, false, true);
    this._toneSweep(now, 0.28, 'sine', 520, 180, 0.07, att, 1200, false);
  }

  playMine() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 12000 };
    // Heavy metallic mine drop clunk + subtle mechanical arming click
    this._toneSweep(now, 0.09, 'sine', 120, 44, 0.20, att, 260, true);
    this._noiseBurst(now, 0.07, 'bandpass', 900, 320, 1.6, 0.14, att, true);
    this._toneSweep(now + 0.08, 0.05, 'triangle', 620, 620, 0.06, att, 1800, false);
  }

  playBounce(intensity) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 12000 };
    const v = Math.min(0.22, Math.max(0.04, intensity * 0.014));
    // Heavy suspension thud instead of Pong sine bloop
    this._toneSweep(now, 0.14, 'sine', 92 + Math.min(35, intensity * 2.0), 30, v, att, 220, true);
    this._noiseBurst(now, 0.11, 'lowpass', 380, 110, 1.0, v * 0.85, att, true);
  }

  playPickup() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 14000 };
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      this._toneSweep(now + i * 0.05, 0.19, 'triangle', freq, freq, 0.11, att);
    });
  }

  playSteal() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._toneSweep(now, 0.19, 'square', 220, 620, 0.11, { gain: 1.0, lpf: 3600 });
  }

  playCrash() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 14000 };
    this._toneSweep(now, 0.24, 'sine', 110, 32, 0.22, att);
    this._noiseBurst(now, 0.26, 'lowpass', 480, 110, 1.0, 0.24, att, true);
  }

  playFanfare() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 14000 };
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this._toneSweep(now + i * 0.12, 0.40, 'triangle', freq, freq, 0.14, att);
    });
  }

  playPowerup() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 14000 };
    [440, 587.33, 880].forEach((freq, i) => {
      this._toneSweep(now + i * 0.045, 0.18, 'triangle', freq, freq, 0.12, att);
    });
  }

  playRespawn() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._toneSweep(now, 0.26, 'sine', 240, 660, 0.11, { gain: 1.0, lpf: 14000 });
  }

  playTeleport() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 14000 };
    this._toneSweep(now, 0.24, 'sine', 220, 1320, 0.13, att);
    this._noiseBurst(now, 0.18, 'bandpass', 1200, 3400, 2.0, 0.08, att, false);
  }

  playTurretLock() {
    if (!this.ctx || this.muted || !this._canPlay('tlock', 700)) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 6000 };
    this._noiseBurst(now, 0.045, 'bandpass', 1450, 1850, 3.2, 0.055, att, false, true);
    this._toneSweep(now, 0.05, 'sine', 320, 410, 0.035, att, 1200, false);
  }

  playWeldTick() {
    if (!this.ctx || this.muted || !this._canPlay('weld', 165)) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 9000 };
    const jit = 0.85 + Math.random() * 0.35;
    this._noiseBurst(now, 0.09, 'highpass', 2400 * jit, 1200, 1.4, 0.09, att, false);
    this._noiseBurst(now, 0.06, 'bandpass', 1400 * jit, 2800, 2.8, 0.07, att, false);
    this._toneSweep(now, 0.07, 'sawtooth', 120, 118, 0.045, att, 360, true);
  }

  playBoostPad() {
    if (!this.ctx || this.muted || !this._canPlay('boostpad', 260)) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 12000 };
    this._toneSweep(now, 0.28, 'sine', 105, 360, 0.20, att, 640, true);
    this._noiseBurst(now, 0.28, 'bandpass', 620, 2400, 1.4, 0.22, att, false);
  }

  playKlaxon() {
    if (!this.ctx || this.muted || !this._canPlay('klaxon', 1500)) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 4200 };
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.32;
      this._toneSweep(t, 0.24, 'sawtooth', 185, 182, 0.14, att, 950, true);
      this._toneSweep(t, 0.24, 'sawtooth', 222, 218, 0.12, att, 1100, true);
    }
  }

  playTrainHorn(dist) {
    if (!this.ctx || this.muted || !this._canPlay('trainhorn', 4500)) return;
    const att = this._attenuate(dist, true);
    if (att.gain < 0.04) return;
    const now = this.ctx.currentTime;
    [156, 196, 233].forEach((f) => {
      this._toneSweep(now, 0.65, 'sawtooth', f, f * 0.985, 0.09, att, 820, true);
    });
    this._noiseBurst(now, 0.55, 'bandpass', 480, 320, 1.5, 0.07, att, true);
  }

  playAnnouncerSting(isMajor) {
    if (!this.ctx || this.muted || !this._canPlay('ann_sting', 600)) return;
    const now = this.ctx.currentTime;
    const att = { gain: 1.0, lpf: 8000 };
    this._noiseBurst(now, 0.045, 'bandpass', 1800, 950, 2.0, 0.08, att, false, true);
    this._toneSweep(now, isMajor ? 0.18 : 0.12, 'sine', isMajor ? 140 : 120, 48, isMajor ? 0.18 : 0.12, att, 340, true);
  }

  playDebrisSmash(dist) {
    if (!this.ctx || this.muted || !this._canPlay('debris', 90)) return;
    const att = this._attenuate(dist, dist > 0);
    if (att.gain < 0.04) return;
    const now = this.ctx.currentTime;
    const jit = 0.90 + Math.random() * 0.20;
    this._toneSweep(now, 0.16, 'sine', 110 * jit, 32, 0.20, att, 260, true);
    this._noiseBurst(now, 0.18, 'bandpass', 1150 * jit, 240, 1.1, 0.20, att, true);
  }

  preloadVoiceLines(ids, packOverride) {
    if (!this.ctx || !Array.isArray(ids)) return;
    const pack = packOverride || announcerPack || 'wdl';
    if (pack === 'off') return;
    for (let i = 0; i < ids.length; i++) {
      this._loadVoiceBuffer(ids[i], pack);
    }
  }

  stopVoiceLine() {
    if (this.currentVoiceSrc) {
      try { this.currentVoiceSrc.stop(); } catch (e) {}
      this.currentVoiceSrc = null;
    }
    this.voiceBusyUntil = 0;
  }

  _resolveVoiceUrl(id, pack) {
    if (pack === 'willie') {
      const willieIds = {
        match_start: 'match_start',
        knockout: 'knockout',
        times_up: 'times_up',
        first_blood: 'first_blood',
        double_wreck: 'double_wreck',
        rampage: 'rampage',
        heavy_crush: 'heavy_crush',
        rear_shred: 'rear_shred',
        slag_surge: 'slag_surge',
        overcharge_drop: 'overcharge_drop',
        overcharge_claimed: 'train_watch',
        thirty_seconds: 'thirty_seconds',
        crater: 'crater',
        train_watch: 'train_watch'
      };
      if (willieIds[id]) return `/audio/announcer_willie/${willieIds[id]}.mp3`;
    }
    return `/audio/announcer/${id}.mp3`;
  }

  _loadVoiceBuffer(id, packOverride) {
    if (!this.ctx || !id) return Promise.resolve(null);
    const pack = packOverride || announcerPack || 'wdl';
    if (pack === 'off') return Promise.resolve(null);
    const key = `${pack}:${id}`;
    if (this.voiceBuffers[key]) return Promise.resolve(this.voiceBuffers[key]);
    if (this.voiceLoading[key]) return this.voiceLoading[key];
    const url = this._resolveVoiceUrl(id, pack);
    const p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
      .then((decoded) => {
        if (decoded) this.voiceBuffers[key] = decoded;
        return decoded;
      })
      .catch(() => null);
    this.voiceLoading[key] = p;
    return p;
  }

  playVoiceLine(id, interrupt, packOverride) {
    if (!this.ctx || this.muted || !id) return;
    const pack = packOverride || announcerPack || 'wdl';
    if (pack === 'off') return;
    const key = `${pack}:${id}`;
    const nowMs = performance.now();
    // Avoid overlapping lines unless a major broadcast callout interrupts a minor one
    if (!interrupt && nowMs < this.voiceBusyUntil) return;
    if (!this._canPlay('vo_' + id, interrupt ? 700 : 3500)) return;

    const startBuf = (buf) => {
      if (!buf || !this.ctx || this.muted) return;
      const tMs = performance.now();
      if (!interrupt && tMs < this.voiceBusyUntil) return;
      if (this.currentVoiceSrc) {
        try { this.currentVoiceSrc.stop(); } catch (e) {}
        this.currentVoiceSrc = null;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.value = 0.94;
      src.connect(g);
      g.connect(this.masterGain || this.ctx.destination);
      src.onended = () => {
        if (this.currentVoiceSrc === src) this.currentVoiceSrc = null;
      };
      this.currentVoiceSrc = src;
      this.voiceBusyUntil = tMs + Math.round(buf.duration * 1000) + 180;
      src.start();
    };

    if (this.voiceBuffers[key]) {
      startBuf(this.voiceBuffers[key]);
    } else {
      this._loadVoiceBuffer(id, pack).then((buf) => {
        if (buf && (performance.now() - nowMs) < 1500) startBuf(buf);
      });
    }
  }

  _ensureMusicBus() {
    if (!this.ctx || this.musicGain) return;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.0001;
    this.musicGain.connect(this.masterGain || this.ctx.destination);
  }

  startMusic() {
    if (!musicEnabled || !this.ctx) return;
    this._ensureMusicBus();
    if (this.musicRunning) return;
    this.musicRunning = true;
    this.musicStep = 0;
    this.musicNextTime = this.ctx.currentTime + 0.08;
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = setInterval(() => this._tickMusic(), 95);
  }

  stopMusic() {
    this.musicRunning = false;
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.14);
    }
  }

  setMusicEnabled(on) {
    musicEnabled = !!on;
    try { localStorage.setItem('wdl_music_enabled', musicEnabled ? '1' : '0'); } catch (e) {}
    if (!musicEnabled) this.stopMusic();
    else if (matchActive && this.ctx) this.startMusic();
  }

  _tickMusic() {
    if (!this.musicRunning || !this.ctx || !musicEnabled) return;
    const now = this.ctx.currentTime;
    const intense = (matchActive && (timeRemaining <= 32 || (arenaEventState && arenaEventState.activeTimer > 0)));
    const voiceActive = performance.now() < this.voiceBusyUntil;
    const targetVol = this.muted ? 0.0001 : (voiceActive ? 0.065 : (intense ? 0.19 : 0.145));
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(targetVol, now, 0.12);
    }
    const bpm = intense ? 132 : 122;
    const stepDur = 60 / bpm / 4; // 16th note
    while (this.musicNextTime < now + 0.18) {
      this._scheduleMusicStep(this.musicStep, this.musicNextTime, stepDur, intense);
      this.musicStep = (this.musicStep + 1) % 64;
      this.musicNextTime += stepDur;
    }
  }

  _scheduleMusicStep(step, t, stepDur, intense) {
    const ctx = this.ctx;
    const out = this.musicGain;
    if (!ctx || !out) return;
    const s16 = step % 16;
    const bar = Math.floor(step / 16); // 0..3

    // 1. Subtle punchy breakbeat kick (steps 0, 6, 10, + extra 14 when intense)
    if (s16 === 0 || s16 === 6 || s16 === 10 || (intense && s16 === 14)) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(98, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.11);
      g.gain.setValueAtTime(s16 === 0 ? 0.34 : 0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.14);
    }

    // 2. Tight muted industrial snare on 4 and 12
    if ((s16 === 4 || s16 === 12) && this.whiteBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this.whiteBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1280;
      flt.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      src.connect(flt); flt.connect(g); g.connect(out);
      src.start(t, Math.random() * 1.2, 0.11);
    }

    // 3. Soft hi-hat pulse on offbeats (and 16ths when intense)
    if ((s16 % 2 === 1 || (intense && s16 % 2 === 0)) && this.whiteBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this.whiteBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'highpass';
      flt.frequency.value = 6400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(s16 % 4 === 2 ? 0.065 : 0.038, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.04);
      src.connect(flt); flt.connect(g); g.connect(out);
      src.start(t, Math.random() * 1.2, 0.05);
    }

    // 4. Driving D-minor industrial bassline (warm low-passed sawtooth)
    const bassRoots = [73.42, 73.42, 65.41, 55.0]; // D2, D2, C2, A1
    const bassPattern = [1, 0, 1, 0, 0, 0, 1.189, 0, 1, 0, 1.335, 0, 0, 0, 1.189, 1];
    const mult = bassPattern[s16];
    if (mult > 0) {
      const freq = bassRoots[bar] * mult * 0.5; // D1..G1 sub-bass range
      const o = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, t);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(intense ? 340 : 250, t);
      flt.Q.value = 2.2;
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 1.65);
      o.connect(flt); flt.connect(g); g.connect(out);
      o.start(t); o.stop(t + stepDur * 1.75);
    }

    // 5. Subtle industrial fifth power-chord stab on bar downbeats (and beat 10 when intense)
    if (s16 === 0 || (intense && s16 === 10)) {
      const root = bassRoots[bar];
      const notes = [root, root * 1.498]; // Root + fifth
      for (let n = 0; n < notes.length; n++) {
        const o = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(notes[n], t);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(intense ? 760 : 540, t);
        g.gain.setValueAtTime(0.065, t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + stepDur * 2.8);
        o.connect(flt); flt.connect(g); g.connect(out);
        o.start(t); o.stop(t + stepDur * 2.9);
      }
    }
  }
}
const sound = new SoundEngine();

function getCreekCenterZ(x) { return Math.sin(x * 0.022) * 34 + Math.cos(x * 0.011) * 12; }
function isInWater(x, z, y) { return currentMapId === 'timber_creek' && y < CREEK_WATER_Y + 0.15; }
function getIceLakeFactor(x, z) {
  let best = 0;
  for (let i = 0; i < FROZEN_LAKES.length; i++) {
    const lk = FROZEN_LAKES[i];
    const d = Math.hypot((x - lk.x) / lk.rx, (z - lk.z) / lk.rz);
    if (d < 1.35) { const f = Math.max(0, Math.min(1, (1.35 - d) / 0.45)); if (f > best) best = f; }
  }
  return best;
}
function isOnIce(x, z, y) { return currentMapId === 'frozen_basin' && y <= ICE_LEVEL_Y + 0.18 && getIceLakeFactor(x, z) > 0.65; }
function getDesertOasisFactor(x, z) {
  const d = Math.hypot((x - DESERT_OASIS.x) / DESERT_OASIS.rx, (z - DESERT_OASIS.z) / DESERT_OASIS.rz);
  if (d >= 1.55) return 0;
  return Math.max(0, Math.min(1, (1.55 - d) / 0.55));
}
function isInOasisWater(x, z, y) {
  return currentMapId === 'desert_dunes' && y < DESERT_OASIS.waterY + 0.15 && getDesertOasisFactor(x, z) > 0.72;
}

function getDesertDuneBoost(x, z) {
  let boost = 0;
  for (let i = 0; i < DESERT_LAUNCH_DUNES.length; i++) {
    const d = DESERT_LAUNCH_DUNES[i];
    const dx = x - d.x, dz = z - d.z;
    const cos = Math.cos(d.yaw), sin = Math.sin(d.yaw);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    const hw = d.width * 0.5, hl = d.length * 0.5;
    if (Math.abs(lx) < hw && Math.abs(lz) < hl) {
      const lat = Math.cos((lx / hw) * Math.PI * 0.5);
      const u = (lz + hl) / d.length;
      const profile = u <= 0.72
        ? Math.pow(u / 0.72, 1.35)
        : Math.pow((1 - u) / 0.28, 1.55);
      const h = d.height * (lat * lat) * profile;
      if (h > boost) boost = h;
    }
  }
  return boost;
}

function getBaseTerrainHeight(x, z) {
  if (currentMapId === 'metro_city') return 0;
  const dist = Math.hypot(x, z);
  if (currentMapId === 'steel_mill') {
    let h = 0.25 + Math.sin(x * 0.015) * Math.cos(z * 0.015) * 0.55;
    if (typeof getSteelMillLavaFactor === 'function') {
      const lf = getSteelMillLavaFactor(x, z);
      if (lf > 0) h -= lf * 1.45;
    }
    if (dist > BOWL_START_RADIUS) h += Math.pow((dist - BOWL_START_RADIUS) / (ARENA_HALF - BOWL_START_RADIUS), 2.0) * 58;
    return h;
  }
  if (currentMapId === 'iron_rail') {
    let h = 3.2 + Math.sin(x * 0.017) * Math.cos(z * 0.019) * 7.8 + Math.sin((x + z) * 0.028) * 3.1;
    // 1) Smooth flat pad at center mega two-way jump (0, 0) so both side-by-side ramp pairs sit 100% flush
    if (dist < 42) {
      const t = Math.max(0, 1 - Math.max(0, dist - 22) / 20);
      const s = t * t * (3 - 2 * t);
      h = h * (1 - s) + IRON_RAIL_Y * s;
    }
    // 2) Smooth flat railroad bed around r = IRON_RAIL_RADIUS (widened to cover the 4 over-track ramp pads at r - 17)
    const railD = Math.abs(dist - (IRON_RAIL_RADIUS - 6));
    if (railD < 26) {
      const t = Math.max(0, 1 - Math.max(0, railD - 14) / 12);
      const s = t * t * (3 - 2 * t);
      h = h * (1 - s) + IRON_RAIL_Y * s;
    }
    if (dist > BOWL_START_RADIUS) h += Math.pow((dist - BOWL_START_RADIUS) / (ARENA_HALF - BOWL_START_RADIUS), 2.0) * 58;
    return h;
  }
  if (currentMapId === 'desert_dunes') {
    let h = 2.0
      + Math.sin(x * 0.013 + Math.cos(z * 0.010) * 1.4) * 8.5
      + Math.cos(z * 0.016 - x * 0.009) * 4.8
      + Math.sin((x + z) * 0.022) * 2.0;
    h -= Math.exp(-((x - 95) ** 2 + (z - 68) ** 2) / 1800) * 7.2;
    h -= Math.exp(-((x + 105) ** 2 + (z + 74) ** 2) / 1800) * 7.2;
    h += getDesertDuneBoost(x, z);
    const od = Math.hypot((x - DESERT_OASIS.x) / DESERT_OASIS.rx, (z - DESERT_OASIS.z) / DESERT_OASIS.rz);
    if (od < 1.55) {
      const blend = Math.max(0, Math.min(1, (1.55 - od) / 0.55));
      const s = blend * blend * (3 - 2 * blend);
      const targetY = od < 1.0 ? (DESERT_OASIS.waterY - 1.25 * (1 - od * od)) : (DESERT_OASIS.waterY + (od - 1.0) * 3.2);
      h = h * (1 - s) + targetY * s;
    }
    if (dist > BOWL_START_RADIUS) h += Math.pow((dist - BOWL_START_RADIUS) / (ARENA_HALF - BOWL_START_RADIUS), 1.95) * 62;
    return h;
  }
  if (currentMapId === 'frozen_basin') {
    let h = 3.5 + Math.sin(x * 0.020) * Math.cos(z * 0.019) * 10.5 + Math.sin((x - z) * 0.031) * 4.0 + Math.cos(x * 0.045 + z * 0.038) * 2.1;
    h += Math.exp(-((x + 92) ** 2 + (z - 84) ** 2) / 560) * 11.0;
    h += Math.exp(-((x - 96) ** 2 + (z + 78) ** 2) / 580) * 11.5;
    if (h < ICE_LEVEL_Y + 1.2) h = ICE_LEVEL_Y + 1.2;
    const iceF = getIceLakeFactor(x, z);
    if (iceF > 0) { const s = iceF * iceF * (3 - 2 * iceF); h = h * (1 - s) + ICE_LEVEL_Y * s; }
    if (dist > BOWL_START_RADIUS) h += Math.pow((dist - BOWL_START_RADIUS) / (ARENA_HALF - BOWL_START_RADIUS), 2.05) * 50;
    return h;
  }
  if (currentMapId === 'timber_creek') {
    let h = 4.2 + Math.sin(x * 0.021) * Math.cos(z * 0.020) * 12.2 + Math.sin((x - z) * 0.033) * 4.8 + Math.cos(x * 0.052 + z * 0.044) * 2.5;
    h += Math.exp(-((x - 75) ** 2 + (z - 75) ** 2) / 520) * 12.0;
    h += Math.exp(-((x + 82) ** 2 + (z + 65) ** 2) / 560) * 12.5;
    if (h < CREEK_WATER_Y + 2.2) h = CREEK_WATER_Y + 2.2;
    const creekD = Math.abs(z - getCreekCenterZ(x));
    if (creekD < 28) {
      const t = Math.max(0, 1 - creekD / 28);
      const carve = t * t * (3 - 2 * t);
      h = h * (1 - carve) + (CREEK_WATER_Y - 1.35) * carve;
    }
    if (dist > BOWL_START_RADIUS) h += Math.pow((dist - BOWL_START_RADIUS) / (ARENA_HALF - BOWL_START_RADIUS), 2.1) * 52;
    return h;
  }
  let h = Math.sin(x * 0.019) * Math.cos(z * 0.018) * 8.2 + Math.sin((x + z) * 0.032) * 3.5 + Math.cos(x * 0.048 - z * 0.041) * 2.0;
  h += Math.exp(-((x - 52) ** 2 + (z + 44) ** 2) / 420) * 7.8;
  h += Math.exp(-((x + 68) ** 2 + (z - 55) ** 2) / 460) * 8.4;
  h += Math.exp(-((x + 22) ** 2 + (z + 88) ** 2) / 380) * 7.0;
  h += Math.exp(-((x - 92) ** 2 + (z - 76) ** 2) / 440) * 7.5;
  if (dist > BOWL_START_RADIUS) h += Math.pow((dist - BOWL_START_RADIUS) / (ARENA_HALF - BOWL_START_RADIUS), 2.1) * 46;
  return h;
}

function getTerrainHeight(x, z) {
  let h = getBaseTerrainHeight(x, z);
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i], dx = x - r.x, dz = z - r.z;
    const cos = Math.cos(r.yaw), sin = Math.sin(r.yaw);
    const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    if (r.kind === 'wedge') {
      if (Math.abs(lx) <= r.width * 0.5 && Math.abs(lz) <= r.length * 0.5) {
        const t = Math.max(0, Math.min(1, (lz + r.length * 0.5) / r.length));
        const ry = r.baseY + Math.pow(t, 1.15) * r.height;
        if (ry > h) h = ry;
      }
      continue;
    }
    const edgeDist = Math.max(Math.abs(lx) / (r.width * 0.5), Math.abs(lz) / (r.length * 0.5));
    if (edgeDist <= 1.0) {
      const tr = r.topRatio || 0.24;
      const p = edgeDist <= tr ? 1.0 : (1.0 - edgeDist) / (1.0 - tr);
      const ry = r.baseY + p * r.height;
      if (ry > h) h = ry;
    }
  }
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i], dx = x - b.x, dz = z - b.z;
    const cos = Math.cos(b.yaw), sin = Math.sin(b.yaw);
    const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    const halfLen = b.length * 0.5, flatHalf = halfLen - b.rampLen;
    if (Math.abs(lx) <= b.width * 0.5 && Math.abs(lz) <= halfLen) {
      let by = b.deckY;
      if (Math.abs(lz) > flatHalf) {
        const t = (Math.abs(lz) - flatHalf) / b.rampLen;
        const targetEndY = lz < 0 ? b.endYNeg : b.endYPos;
        by = b.deckY * (1 - t) + targetEndY * t;
      }
      if (by > h) h = by;
    }
  }
  return h;
}

function isOnRamp(x, z) {
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i], dx = x - r.x, dz = z - r.z;
    const cos = Math.cos(r.yaw), sin = Math.sin(r.yaw);
    const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= r.width * 0.5 && Math.abs(lz) <= r.length * 0.5) return true;
  }
  return false;
}

function getTerrainNormal(x, z, out) {
  const e = 0.85;
  return out.set(
    getTerrainHeight(x - e, z) - getTerrainHeight(x + e, z),
    2 * e,
    getTerrainHeight(x, z - e) - getTerrainHeight(x, z + e)
  ).normalize();
}

function getTrailFactor(x, z) {
  if (currentMapId === 'desert_dunes') return Math.max(0, 1 - Math.abs(Math.hypot(x * 0.92, z * 0.92) - 185) / 12);
  if (currentMapId === 'frozen_basin') return Math.max(0, 1 - Math.abs(Math.hypot(x * 0.88, z * 1.02) - 114) / 9);
  if (currentMapId === 'timber_creek') return Math.max(0, 1 - Math.abs(Math.hypot(x * 0.9, z * 0.95) - 108) / 9);
  const l1 = Math.abs(Math.hypot(x * 0.85, z * 1.1) - 96), l2 = Math.abs(z - Math.sin(x * 0.03) * 14);
  return Math.max(0, 1 - Math.min(l1, l2) / 11);
}

function clearWorldGroup() {
  if (worldGroup) {
    worldGroup.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
    });
    scene.remove(worldGroup);
  }
  worldGroup = new THREE.Group();
  scene.add(worldGroup);
  obstacles.length = 0; boxObstacles.length = 0; ramps.length = 0; bridges.length = 0; cabinSmokePuffs = [];
  foliageMesh = null;
  weatherSystem = null;
  waterShaderMats = [];
  tireTrackMesh = null;
  tireTrackIndex = 0;
  tireTrackCapacity = 0;
  scorchMesh = null;
  scorchIndex = 0;
  scorchCapacity = 0;
  searchlights.length = 0;
  ironRailTrain = null;
  ironRailSmokePuffs = [];
}

function getTerrainBumpTexture() {
  if (cachedTerrainBumpTex) return cachedTerrainBumpTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  let s = 13379;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(96 + rnd() * 118);
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // Add subtle organic grain blotches so slopes catch directional light
  for (let k = 0; k < 220; k++) {
    const x = rnd() * 256, y = rnd() * 256, r = 4 + rnd() * 14;
    const bright = rnd() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 34);
  cachedTerrainBumpTex = tex;
  return tex;
}

function createAnimatedWaterMaterial(baseHex, deepHex, opacity) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(baseHex) },
      uDeepColor: { value: new THREE.Color(deepHex) },
      uSkyColor: { value: new THREE.Color(0xe0f2fe) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
      uOpacity: { value: opacity }
    },
    vertexShader: [
      'varying vec3 vWorldPos;',
      'void main() {',
      '  vec4 wp = modelMatrix * vec4(position, 1.0);',
      '  vWorldPos = wp.xyz;',
      '  gl_Position = projectionMatrix * viewMatrix * wp;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform float uTime;',
      'uniform vec3 uBaseColor;',
      'uniform vec3 uDeepColor;',
      'uniform vec3 uSkyColor;',
      'uniform vec3 uSunDir;',
      'uniform float uOpacity;',
      'varying vec3 vWorldPos;',
      'void main() {',
      '  vec2 p = vWorldPos.xz * 0.14;',
      '  float w1 = sin(p.x * 2.1 + uTime * 1.9 + cos(p.y * 1.4 - uTime * 1.1));',
      '  float w2 = cos(p.y * 2.7 - uTime * 1.6 + sin(p.x * 1.8 + uTime * 0.9));',
      '  float w3 = sin((p.x + p.y) * 3.8 + uTime * 2.4) * 0.5;',
      '  float wave = (w1 + w2 + w3) * 0.22;',
      '  vec3 n = normalize(vec3(wave * 0.28, 1.0, (w2 - w1) * 0.18));',
      '  vec3 viewDir = normalize(cameraPosition - vWorldPos);',
      '  float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);',
      '  vec3 halfVec = normalize(uSunDir + viewDir);',
      '  float spec = pow(max(dot(n, halfVec), 0.0), 48.0) * 0.75;',
      '  float foam = smoothstep(0.36, 0.55, wave) * 0.16;',
      '  vec3 col = mix(uDeepColor, uBaseColor, 0.55 + wave * 0.35);',
      '  col = mix(col, uSkyColor, clamp(fresnel * 0.55, 0.0, 0.55));',
      '  col += vec3(1.0, 0.98, 0.92) * (spec + foam);',
      '  gl_FragColor = vec4(col, uOpacity);',
      '}'
    ].join('\n')
  });
  waterShaderMats.push(mat);
  return mat;
}

function buildInstancedGroundDetails(rand) {
  const gfx = getGfx();
  if (!gfx.grassCount) return;

  const isFrozen = currentMapId === 'frozen_basin';
  const isDesert = currentMapId === 'desert_dunes' || currentMapId === 'iron_rail';
  const count = isDesert ? Math.round(gfx.grassCount * 0.45) : (isFrozen ? Math.round(gfx.grassCount * 0.45) : gfx.grassCount);

  let geo, mat;
  if (isDesert) {
    geo = new THREE.ConeGeometry(0.32, 0.75, 4);
    geo.translate(0, 0.35, 0);
    mat = new THREE.MeshStandardMaterial({ color: 0x8a7d4b, roughness: 0.92, metalness: 0.0, flatShading: true });
  } else if (isFrozen) {
    geo = new THREE.OctahedronGeometry(0.24, 0);
    geo.scale(1.0, 1.4, 1.0);
    geo.translate(0, 0.22, 0);
    mat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x1e3a5f, emissiveIntensity: 0.12, roughness: 0.25, metalness: 0.15, flatShading: true });
  } else {
    // Crossed grass tuft built from a tapered 3-sided blade cluster
    geo = new THREE.ConeGeometry(0.28, 1.15, 3);
    geo.translate(0, 0.52, 0);
    mat = new THREE.MeshStandardMaterial({ color: currentMapId === 'timber_creek' ? 0x2f6e2c : 0x3b8432, roughness: 0.88, metalness: 0.0, flatShading: true });
  }

  const imesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let placed = 0, attempts = 0;
  const maxAttempts = count * 5;
  while (placed < count && attempts < maxAttempts) {
    attempts++;
    const a = rand() * Math.PI * 2;
    const r = 14 + Math.sqrt(rand()) * (BOWL_START_RADIUS - 12);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (getTrailFactor(x, z) > 0.22) continue;
    const y = getBaseTerrainHeight(x, z);
    if (currentMapId === 'timber_creek' && y < CREEK_WATER_Y + 0.5) continue;
    if (currentMapId === 'frozen_basin' && getIceLakeFactor(x, z) > 0.25) continue;
    if (currentMapId === 'desert_dunes' && (getDesertDuneBoost(x, z) > 1.4 || isInOasisWater(x, z, y))) continue;
    if (ramps.some((rp) => Math.hypot(x - rp.x, z - rp.z) < 12)) continue;
    if (bridges.some((b) => Math.hypot(x - b.x, z - b.z) < 28)) continue;

    const sc = 0.65 + rand() * 0.85;
    dummy.position.set(x, y - 0.06, z);
    dummy.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI * 2, (rand() - 0.5) * 0.22);
    dummy.scale.set(sc, sc * (0.8 + rand() * 0.5), sc);
    dummy.updateMatrix();
    imesh.setMatrixAt(placed, dummy.matrix);

    if (isDesert) color.setHSL(0.11 + rand() * 0.05, 0.34, 0.34 + rand() * 0.14);
    else if (isFrozen) color.setHSL(0.55 + rand() * 0.04, 0.45, 0.80 + rand() * 0.15);
    else color.setHSL(0.28 + rand() * 0.06, 0.46 + rand() * 0.14, 0.26 + rand() * 0.14);
    imesh.setColorAt(placed, color);
    placed++;
  }

  imesh.count = placed;
  imesh.instanceMatrix.needsUpdate = true;
  if (imesh.instanceColor) imesh.instanceColor.needsUpdate = true;
  imesh.receiveShadow = true;
  worldGroup.add(imesh);
  foliageMesh = imesh;
}

function buildWeatherSystem() {
  const gfx = getGfx();
  if (!gfx.weatherCount) return;

  const count = gfx.weatherCount;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const span = Math.min(260, ARENA_HALF * 0.9);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * span * 2;
    positions[i * 3 + 1] = 2 + Math.random() * 55;
    positions[i * 3 + 2] = (Math.random() - 0.5) * span * 2;
    speeds[i] = 0.65 + Math.random() * 0.9;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const isSnow = currentMapId === 'frozen_basin';
  const isDust = currentMapId === 'desert_dunes';
  const mat = new THREE.PointsMaterial({
    color: isSnow ? 0xffffff : (isDust ? 0xf6d29b : 0xfef9c3),
    size: isSnow ? 0.65 : (isDust ? 0.48 : 0.36),
    transparent: true,
    opacity: isSnow ? 0.78 : (isDust ? 0.42 : 0.35),
    depthWrite: false
  });
  const pts = new THREE.Points(geo, mat);
  worldGroup.add(pts);
  weatherSystem = { points: pts, positions, speeds, span, isSnow, isDust };
}

function initTireTracks() {
  const gfx = getGfx();
  if (!gfx.tireTrackCount) return;
  tireTrackCapacity = gfx.tireTrackCount;
  tireTrackIndex = 0;
  const geo = new THREE.PlaneGeometry(0.62, 1.35);
  geo.rotateX(-Math.PI / 2);
  const trackColor = currentMapId === 'frozen_basin' ? 0x8aa8c4 : (currentMapId === 'desert_dunes' ? 0x8d5f2e : 0x261d14);
  const mat = new THREE.MeshBasicMaterial({
    color: trackColor,
    transparent: true,
    opacity: currentMapId === 'frozen_basin' ? 0.34 : 0.28,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });
  const mesh = new THREE.InstancedMesh(geo, mat, tireTrackCapacity);
  tireTrackDummy.position.set(0, -500, 0);
  tireTrackDummy.scale.set(0.001, 0.001, 0.001);
  tireTrackDummy.updateMatrix();
  for (let i = 0; i < tireTrackCapacity; i++) mesh.setMatrixAt(i, tireTrackDummy.matrix);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  worldGroup.add(mesh);
  tireTrackMesh = mesh;
}

function spawnTireTrack(x, y, z, heading, normal) {
  if (!tireTrackMesh || tireTrackCapacity <= 0) return;
  tireTrackDummy.position.set(x, y + 0.06, z);
  tireTrackDummy.rotation.set(0, heading, 0);
  if (normal) {
    const pitch = Math.atan2(normal.z * Math.cos(heading) + normal.x * Math.sin(heading), Math.max(0.2, normal.y));
    const roll = -Math.atan2(normal.x * Math.cos(heading) - normal.z * Math.sin(heading), Math.max(0.2, normal.y));
    tireTrackDummy.rotation.x = pitch;
    tireTrackDummy.rotation.z = roll;
  }
  tireTrackDummy.scale.set(1, 1, 1);
  tireTrackDummy.updateMatrix();
  tireTrackMesh.setMatrixAt(tireTrackIndex, tireTrackDummy.matrix);
  tireTrackMesh.instanceMatrix.needsUpdate = true;
  tireTrackIndex = (tireTrackIndex + 1) % tireTrackCapacity;
}

function getScorchTexture() {
  if (cachedScorchTex) return cachedScorchTex;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const cx = 64, cy = 64;
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 62);
  g.addColorStop(0.0, 'rgba(10, 10, 12, 0.95)');
  g.addColorStop(0.42, 'rgba(18, 16, 15, 0.78)');
  g.addColorStop(0.72, 'rgba(28, 22, 18, 0.36)');
  g.addColorStop(1.0, 'rgba(20, 16, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + (i % 3) * 0.14;
    const len = 34 + (i % 5) * 6;
    ctx.strokeStyle = 'rgba(12, 10, 10, 0.42)';
    ctx.lineWidth = 2 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();
  }
  cachedScorchTex = new THREE.CanvasTexture(c);
  return cachedScorchTex;
}

function initScorchDecals() {
  const gfx = getGfx();
  if (!gfx.scorchCount || !worldGroup) return;
  scorchCapacity = gfx.scorchCount;
  scorchIndex = 0;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getScorchTexture(),
    transparent: true,
    opacity: 0.80,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  const mesh = new THREE.InstancedMesh(geo, mat, scorchCapacity);
  scorchDummy.position.set(0, -500, 0);
  scorchDummy.scale.set(0.001, 0.001, 0.001);
  scorchDummy.updateMatrix();
  for (let i = 0; i < scorchCapacity; i++) mesh.setMatrixAt(i, scorchDummy.matrix);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  worldGroup.add(mesh);
  scorchMesh = mesh;
}

const _scorchNorm = new THREE.Vector3();
function spawnScorchDecal(x, z, radius) {
  if (!scorchMesh || scorchCapacity <= 0) return;
  const y = getTerrainHeight(x, z) + 0.07;
  const normal = getTerrainNormal(x, z, _scorchNorm);
  const yaw = Math.random() * Math.PI * 2;
  const sc = Math.max(2.2, radius || 3.5);
  scorchDummy.position.set(x, y, z);
  scorchDummy.rotation.set(0, yaw, 0);
  if (normal) {
    const pitch = Math.atan2(normal.z * Math.cos(yaw) + normal.x * Math.sin(yaw), Math.max(0.25, normal.y));
    const roll = -Math.atan2(normal.x * Math.cos(yaw) - normal.z * Math.sin(yaw), Math.max(0.25, normal.y));
    scorchDummy.rotation.x = pitch;
    scorchDummy.rotation.z = roll;
  }
  scorchDummy.scale.set(sc, 1, sc);
  scorchDummy.updateMatrix();
  scorchMesh.setMatrixAt(scorchIndex, scorchDummy.matrix);
  scorchMesh.instanceMatrix.needsUpdate = true;
  scorchIndex = (scorchIndex + 1) % scorchCapacity;
}

function buildArenaSearchlights(specs) {
  if (!worldGroup || graphicsQuality === 'low' || !Array.isArray(specs)) return;
  const beamGeo = new THREE.CylinderGeometry(8.5, 0.45, 76, 14, 1, true);
  beamGeo.translate(0, 38, 0);
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const pivot = new THREE.Group();
    pivot.position.set(s.x, s.y, s.z);
    const beamMat = new THREE.MeshBasicMaterial({
      color: s.color || 0xfef3c7,
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.x = s.tilt || 0.42;
    pivot.add(beam);
    worldGroup.add(pivot);
    searchlights.push({
      pivot,
      phase: s.phase !== undefined ? s.phase : (i * 1.7),
      speed: s.speed || (0.55 + (i % 2) * 0.22),
      baseYaw: Math.atan2(-s.x, -s.z)
    });
  }
}

function updateArenaSearchlights(dt) {
  for (let i = 0; i < searchlights.length; i++) {
    const sl = searchlights[i];
    sl.phase += dt * sl.speed;
    sl.pivot.rotation.y = sl.baseYaw + Math.sin(sl.phase) * 0.65;
  }
}

function buildGraphicsLabDetails(rand) {
  buildInstancedGroundDetails(rand);
  buildWeatherSystem();
  initTireTracks();
  initScorchDecals();
}

function syncGraphicsPills(level) {
  document.querySelectorAll('#graphics-group .select-pill').forEach((b) => b.classList.toggle('active', b.dataset.gfx === level));
  const rd = document.getElementById('graphics-readout');
  if (rd) rd.textContent = (GRAPHICS_PRESETS[level] || GRAPHICS_PRESETS.medium).label;
}

function applyGraphicsQuality(level, reloadWorld) {
  if (!GRAPHICS_PRESETS[level]) level = 'medium';
  graphicsQuality = level;
  try { localStorage.setItem('atv_tag_graphics_quality', level); } catch (e) {}
  const gfx = getGfx();
  syncGraphicsPills(level);

  if (renderer) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, gfx.pixelRatioCap));
    renderer.shadowMap.enabled = gfx.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = gfx.toneMapping ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    renderer.toneMappingExposure = gfx.exposure;
    if (typeof THREE.sRGBEncoding !== 'undefined') {
      renderer.outputEncoding = gfx.toneMapping ? THREE.sRGBEncoding : THREE.LinearEncoding;
    }
  }
  if (sunLight) {
    sunLight.castShadow = gfx.shadows;
    if (sunLight.shadow.mapSize.width !== gfx.shadowMapSize) {
      sunLight.shadow.mapSize.width = gfx.shadowMapSize;
      sunLight.shadow.mapSize.height = gfx.shadowMapSize;
      if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    }
  }
  if (ballLight) {
    ballLight.intensity = gfx.ballLight ? 1.85 : 0;
  }
  if (reloadWorld && scene) {
    loadMap(currentMapId);
  }
}
