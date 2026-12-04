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

class SoundEngine {
  constructor() { this.ctx = null; this.muted = false; this.engineOsc = null; this.engineGain = null; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.engineOsc = this.ctx.createOscillator();
    this.engineGain = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
    this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 44; this.engineGain.gain.value = 0;
    this.engineOsc.connect(f); f.connect(this.engineGain); this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
  }
  setMuted(m) {
    this.muted = m;
    if (this.engineGain && this.ctx) this.engineGain.gain.setTargetAtTime(m ? 0 : 0.03, this.ctx.currentTime, 0.05);
  }
  updateEngine(r, active, pitchMult) {
    if (!this.ctx || !this.engineOsc || !this.engineGain) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active) { this.engineGain.gain.setTargetAtTime(0, now, 0.08); return; }
    const pm = pitchMult || 1.0;
    this.engineOsc.frequency.setTargetAtTime((42 + Math.min(1, Math.abs(r)) * 78) * pm, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.025 + Math.min(1, Math.abs(r)) * 0.03, now, 0.06);
  }
  playBounce(intensity) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(140 + intensity * 4, now); o.frequency.exponentialRampToValueAtTime(48, now + 0.15);
    g.gain.setValueAtTime(Math.min(0.2, Math.max(0.03, intensity * 0.012)), now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    o.connect(g); g.connect(this.ctx.destination); o.start(now); o.stop(now + 0.17);
  }
  playPickup() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(freq, now + i * 0.05);
      g.gain.setValueAtTime(0.11, now + i * 0.05); g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.2);
      o.connect(g); g.connect(this.ctx.destination); o.start(now + i * 0.05); o.stop(now + i * 0.05 + 0.21);
    });
  }
  playSteal() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(220, now); o.frequency.exponentialRampToValueAtTime(620, now + 0.18);
    g.gain.setValueAtTime(0.11, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    o.connect(g); g.connect(this.ctx.destination); o.start(now); o.stop(now + 0.21);
  }
  playCrash() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime, len = Math.floor(this.ctx.sampleRate * 0.25);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.08));
    const n = this.ctx.createBufferSource(); n.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.22, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    n.connect(f); f.connect(g); g.connect(this.ctx.destination); n.start(now);
  }
  playFanfare() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(freq, now + i * 0.12);
      g.gain.setValueAtTime(0.14, now + i * 0.12); g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.4);
      o.connect(g); g.connect(this.ctx.destination); o.start(now + i * 0.12); o.stop(now + i * 0.12 + 0.42);
    });
  }
  playCannon(weaponType) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const isRapid = weaponType === 'rapid';
    const isHeavy = weaponType === 'nuke' || weaponType === 'heavy';
    const dur = isRapid ? 0.10 : (isHeavy ? 0.38 : 0.22);
    // Low-end cannon punch
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = isRapid ? 'sawtooth' : (isHeavy ? 'sine' : 'triangle');
    o.frequency.setValueAtTime(isHeavy ? 96 : (isRapid ? 240 : 170), now);
    o.frequency.exponentialRampToValueAtTime(isRapid ? 68 : (isHeavy ? 26 : 36), now + dur);
    g.gain.setValueAtTime(isHeavy ? 0.32 : (isRapid ? 0.11 : 0.20), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g); g.connect(this.ctx.destination); o.start(now); o.stop(now + dur + 0.02);
    // Muzzle blast crack
    const len = Math.floor(this.ctx.sampleRate * (isRapid ? 0.06 : (isHeavy ? 0.22 : 0.16)));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * (isRapid ? 0.02 : (isHeavy ? 0.075 : 0.05))));
    const n = this.ctx.createBufferSource(); n.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = isHeavy ? 360 : 900;
    const ng = this.ctx.createGain(); ng.gain.setValueAtTime(isRapid ? 0.09 : (isHeavy ? 0.22 : 0.16), now); ng.gain.exponentialRampToValueAtTime(0.001, now + (isRapid ? 0.06 : (isHeavy ? 0.22 : 0.16)));
    n.connect(f); f.connect(ng); ng.connect(this.ctx.destination); n.start(now);
  }
  playExplosion(big) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = big ? 0.55 : 0.30;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * (big ? 0.18 : 0.09)));
    const n = this.ctx.createBufferSource(); n.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(big ? 520 : 680, now); f.frequency.exponentialRampToValueAtTime(90, now + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(big ? 0.30 : 0.18, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    n.connect(f); f.connect(g); g.connect(this.ctx.destination); n.start(now);
  }
  playHit(isFatal, hitZone) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = isFatal ? 'sawtooth' : (hitZone === 'front' ? 'triangle' : 'square');
    const startFreq = isFatal ? 520 : (hitZone === 'rear' ? 1040 : (hitZone === 'front' ? 460 : 760));
    const endFreq = isFatal ? 140 : (hitZone === 'rear' ? 680 : (hitZone === 'front' ? 280 : 420));
    const dur = isFatal ? 0.22 : (hitZone === 'rear' ? 0.12 : 0.08);
    o.frequency.setValueAtTime(startFreq, now);
    o.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    g.gain.setValueAtTime(isFatal ? 0.16 : (hitZone === 'rear' ? 0.12 : 0.09), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.02);
    o.connect(g); g.connect(this.ctx.destination); o.start(now); o.stop(now + dur + 0.03);
  }
  playPowerup() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [440, 587.33, 880].forEach((freq, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(freq, now + i * 0.045);
      g.gain.setValueAtTime(0.12, now + i * 0.045); g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.18);
      o.connect(g); g.connect(this.ctx.destination); o.start(now + i * 0.045); o.stop(now + i * 0.045 + 0.19);
    });
  }
  playRespawn() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(240, now); o.frequency.exponentialRampToValueAtTime(660, now + 0.26);
    g.gain.setValueAtTime(0.10, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    o.connect(g); g.connect(this.ctx.destination); o.start(now); o.stop(now + 0.29);
  }
  playLaser() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(980, now); o.frequency.exponentialRampToValueAtTime(190, now + 0.16);
    g.gain.setValueAtTime(0.13, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    o.connect(g); g.connect(this.ctx.destination); o.start(now); o.stop(now + 0.18);
  }
  playFlame() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime, len = Math.floor(this.ctx.sampleRate * 0.10);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const n = this.ctx.createBufferSource(); n.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 620;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.11, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
    n.connect(f); f.connect(g); g.connect(this.ctx.destination); n.start(now);
  }
  playMine() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(340, now); o.frequency.setValueAtTime(520, now + 0.06);
    g.gain.setValueAtTime(0.09, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    o.connect(g); g.connect(this.ctx.destination); o.start(now); o.stop(now + 0.15);
  }
  playTeleport() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(220, now); o.frequency.exponentialRampToValueAtTime(1320, now + 0.24);
    g.gain.setValueAtTime(0.13, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    o.connect(g); g.connect(this.ctx.destination); o.start(now); o.stop(now + 0.27);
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
  if (worldGroup) scene.remove(worldGroup);
  worldGroup = new THREE.Group();
  scene.add(worldGroup);
  obstacles.length = 0; boxObstacles.length = 0; ramps.length = 0; bridges.length = 0; cabinSmokePuffs = [];
  foliageMesh = null;
  weatherSystem = null;
  waterShaderMats = [];
  tireTrackMesh = null;
  tireTrackIndex = 0;
  tireTrackCapacity = 0;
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

function buildGraphicsLabDetails(rand) {
  buildInstancedGroundDetails(rand);
  buildWeatherSystem();
  initTireTracks();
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
