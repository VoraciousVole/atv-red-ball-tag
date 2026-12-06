#!/usr/bin/env node
'use strict';

/**
 * Post-Blender GLB Compression & Budget Validator for Thy Kingdom Come.
 *
 * Uses @gltf-transform/cli (or gltfpack fallback) to apply:
 *   1. Texture downscaling + WebP / KTX2 compression
 *   2. Unused node/material pruning, deduplication, and 24fps keyframe resampling (0.001)
 *   3. EXT_meshopt_compression (never Draco) for fast mobile CPU skin/morph decode
 *   4. Strict binary .glb budget inspection (tris, bone count, 1 mesh/material draw call)
 *
 * Usage:
 *   node scripts/compress_dino.js --input assets/build/trex.glb --output assets/models/trex.glb --tier adult
 *   node scripts/compress_dino.js --inspect-only --input assets/models/trex.glb --tier adult
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'

const CANONICAL_CLIPS = new Set([
  'Idle',
  'Walk',
  'Trot',
  'Sprint',
  'Swim',
  'Jump',
  'Bite_Attack',
  'Secondary_Attack',
  'Eat',
  'Drink',
  'Rest_Sleep',
  'Call_Broadcast',
  'Call_Friendly',
  'Call_Threat',
  'Call_Help',
  'Hurt',
  'Death'
]);

const TIER_LIMITS = {
  adult: { maxTris: 36000, maxBones: 45, maxTex: 2048, maxBytes: 6 * 1024 * 1024 },
  juvenile: { maxTris: 26000, maxBones: 40, maxTex: 2048, maxBytes: 4500 * 1024 },
  lod1: { maxTris: 4500, maxBones: 45, maxTex: 512, maxBytes: 900 * 1024 }
};

function parseGlbJson(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 20) {
    throw new Error('Invalid GLB: buffer smaller than 20 bytes.');
  }
  const magic = buffer.readUInt32LE(0);
  const version = buffer.readUInt32LE(4);
  const length = buffer.readUInt32LE(8);
  if (magic !== GLB_MAGIC || version !== 2 || length > buffer.length) {
    throw new Error(`Invalid GLB v2 header (magic=0x${magic.toString(16)}, version=${version}).`);
  }
  const chunkLen = buffer.readUInt32LE(12);
  const chunkType = buffer.readUInt32LE(16);
  if (chunkType !== CHUNK_JSON || 20 + chunkLen > buffer.length) {
    throw new Error('Invalid GLB: first chunk is not a valid JSON chunk.');
  }
  const jsonText = buffer.subarray(20, 20 + chunkLen).toString('utf8').replace(/\0+$/g, '').trim();
  return JSON.parse(jsonText);
}

const CHUNK_BIN = 0x004e4942; // 'BIN\0'

function extractGlbTargetNames(buffer) {
  const gltf = parseGlbJson(buffer);
  const mesh0 = Array.isArray(gltf.meshes) && gltf.meshes[0];
  if (mesh0 && mesh0.extras && Array.isArray(mesh0.extras.targetNames)) {
    return mesh0.extras.targetNames.map((n) => String(n));
  }
  return [];
}

function patchGlbTargetNames(buffer, targetNames) {
  if (!Array.isArray(targetNames) || targetNames.length === 0) {
    return buffer;
  }
  if (!Buffer.isBuffer(buffer) || buffer.length < 20) {
    throw new Error('Invalid GLB: buffer smaller than 20 bytes.');
  }
  const magic = buffer.readUInt32LE(0);
  const version = buffer.readUInt32LE(4);
  const totalLen = buffer.readUInt32LE(8);
  if (magic !== GLB_MAGIC || version !== 2 || totalLen > buffer.length) {
    throw new Error('Invalid GLB v2 header.');
  }
  const jsonChunkLen = buffer.readUInt32LE(12);
  const jsonChunkType = buffer.readUInt32LE(16);
  if (jsonChunkType !== CHUNK_JSON || 20 + jsonChunkLen > totalLen) {
    throw new Error('Invalid GLB: missing JSON chunk.');
  }

  const gltf = JSON.parse(
    buffer.subarray(20, 20 + jsonChunkLen).toString('utf8').replace(/\0+$/g, '').trim()
  );
  if (Array.isArray(gltf.meshes) && gltf.meshes.length > 0) {
    gltf.meshes[0].extras = {
      ...(gltf.meshes[0].extras || {}),
      targetNames: [...targetNames]
    };
  }

  const rawJson = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (rawJson.length % 4)) % 4;
  const newJsonChunk = Buffer.concat([rawJson, Buffer.alloc(jsonPad, 0x20)]);

  let binChunk = null;
  const secondOffset = 20 + jsonChunkLen;
  if (secondOffset + 8 <= totalLen) {
    const binLen = buffer.readUInt32LE(secondOffset);
    const binType = buffer.readUInt32LE(secondOffset + 4);
    if (binType === CHUNK_BIN && secondOffset + 8 + binLen <= totalLen) {
      const rawBin = buffer.subarray(secondOffset + 8, secondOffset + 8 + binLen);
      const binPad = (4 - (rawBin.length % 4)) % 4;
      binChunk = binPad > 0 ? Buffer.concat([rawBin, Buffer.alloc(binPad, 0x00)]) : rawBin;
    }
  }

  const newTotalLen = 12 + 8 + newJsonChunk.length + (binChunk ? 8 + binChunk.length : 0);
  const out = Buffer.alloc(newTotalLen);
  out.writeUInt32LE(GLB_MAGIC, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(newTotalLen, 8);
  out.writeUInt32LE(newJsonChunk.length, 12);
  out.writeUInt32LE(CHUNK_JSON, 16);
  newJsonChunk.copy(out, 20);

  if (binChunk) {
    const binHeaderOff = 20 + newJsonChunk.length;
    out.writeUInt32LE(binChunk.length, binHeaderOff);
    out.writeUInt32LE(CHUNK_BIN, binHeaderOff + 4);
    binChunk.copy(out, binHeaderOff + 8);
  }
  return out;
}

function inspectGlbBuffer(buffer, options = {}) {
  const tier = options.tier && TIER_LIMITS[options.tier] ? options.tier : 'adult';
  const limits = { ...TIER_LIMITS[tier], ...(options.limits || {}) };
  const requireMeshopt = options.requireMeshopt !== undefined ? Boolean(options.requireMeshopt) : true;

  const gltf = parseGlbJson(buffer);
  const extUsed = new Set(gltf.extensionsUsed || []);
  const extReq = new Set(gltf.extensionsRequired || []);

  const errors = [];
  const warnings = [];

  if (extUsed.has('KHR_draco_mesh_compression') || extReq.has('KHR_draco_mesh_compression')) {
    errors.push('Forbidden extension KHR_draco_mesh_compression detected; use EXT_meshopt_compression instead.');
  }
  const hasMeshopt = extUsed.has('EXT_meshopt_compression');
  if (requireMeshopt && !hasMeshopt) {
    errors.push('Missing EXT_meshopt_compression extension (required for fast mobile CPU decoding).');
  }

  const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
  const materials = Array.isArray(gltf.materials) ? gltf.materials : [];
  const skins = Array.isArray(gltf.skins) ? gltf.skins : [];
  const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
  const animations = Array.isArray(gltf.animations) ? gltf.animations : [];

  if (meshes.length > 1) {
    errors.push(`Expected <= 1 unified mesh (1 draw call), found ${meshes.length}.`);
  }
  if (materials.length > 1) {
    errors.push(`Expected <= 1 unified material atlas (1 draw call), found ${materials.length}.`);
  }

  let totalTriangles = 0;
  for (const mesh of meshes) {
    for (const prim of mesh.primitives || []) {
      if (typeof prim.indices === 'number' && accessors[prim.indices]) {
        totalTriangles += Math.floor((accessors[prim.indices].count || 0) / 3);
      } else if (prim.attributes && typeof prim.attributes.POSITION === 'number' && accessors[prim.attributes.POSITION]) {
        totalTriangles += Math.floor((accessors[prim.attributes.POSITION].count || 0) / 3);
      }
    }
  }
  if (totalTriangles > limits.maxTris) {
    errors.push(`Triangle count ${totalTriangles} exceeds ${tier} budget (${limits.maxTris}).`);
  }

  let maxJoints = 0;
  for (const skin of skins) {
    const count = Array.isArray(skin.joints) ? skin.joints.length : 0;
    if (count > maxJoints) maxJoints = count;
  }
  if (maxJoints > limits.maxBones) {
    errors.push(`Deform bone count ${maxJoints} exceeds ${tier} budget (${limits.maxBones}).`);
  }

  if (buffer.length > limits.maxBytes) {
    errors.push(`GLB size ${buffer.length} bytes exceeds ${tier} budget (${limits.maxBytes} bytes).`);
  }

  const clipNames = animations.map((a) => a.name).filter(Boolean);
  const nonCanonical = clipNames.filter((n) => !CANONICAL_CLIPS.has(n));
  if (nonCanonical.length > 0) {
    warnings.push(`Non-canonical animation clips present: ${nonCanonical.join(', ')}`);
  }

  const morphTargets = (meshes[0] && meshes[0].extras && Array.isArray(meshes[0].extras.targetNames))
    ? meshes[0].extras.targetNames
    : [];

  return {
    ok: errors.length === 0,
    tier,
    bytes: buffer.length,
    triangles: totalTriangles,
    meshes: meshes.length,
    materials: materials.length,
    bones: maxJoints,
    hasMeshopt,
    morphTargets,
    clips: clipNames,
    errors,
    warnings
  };
}

function runCommand(cmd, args) {
  execFileSync(cmd, args, { stdio: 'inherit' });
}

function runGltfTransform(binCmd, baseArgs, inputPath, outputPath, tierCfg, texFormat) {
  const workDir = path.dirname(path.resolve(outputPath));
  fs.mkdirSync(workDir, { recursive: true });
  const stageA = `${outputPath}.stage_prune.glb`;
  const stageB = `${outputPath}.stage_tex.glb`;

  try {
    runCommand(binCmd, [...baseArgs, 'prune', inputPath, stageA]);
    runCommand(binCmd, [...baseArgs, 'dedup', stageA, stageB]);
    if (texFormat === 'ktx2') {
      runCommand(binCmd, [...baseArgs, 'etc1s', stageB, stageA, '--quality', '128']);
    } else {
      runCommand(binCmd, [
        ...baseArgs,
        'webp',
        stageB,
        stageA,
        '--quality',
        '82',
        '--slots',
        '*'
      ]);
    }
    runCommand(binCmd, [...baseArgs, 'resample', stageA, stageB, '--tolerance', '0.001']);
    runCommand(binCmd, [...baseArgs, 'meshopt', stageB, outputPath, '--level', 'medium']);
  } finally {
    if (fs.existsSync(stageA)) fs.unlinkSync(stageA);
    if (fs.existsSync(stageB)) fs.unlinkSync(stageB);
  }
}

function resolveGltfpackCommand() {
  const localBin = path.join(__dirname, '..', 'node_modules', '.bin', 'gltfpack');
  if (fs.existsSync(localBin)) {
    return { cmd: localBin, baseArgs: [] };
  }
  try {
    execFileSync('which', ['gltfpack'], { stdio: 'ignore' });
    return { cmd: 'gltfpack', baseArgs: [] };
  } catch {
    return { cmd: 'npx', baseArgs: ['--yes', 'gltfpack'] };
  }
}

function runGltfpack(inputPath, outputPath) {
  fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
  const inputTargetNames = extractGlbTargetNames(fs.readFileSync(inputPath));
  const { cmd, baseArgs } = resolveGltfpackCommand();
  // -cc compresses with EXT_meshopt_compression, -kn -km preserves named bones and material atlas,
  // -noq avoids KHR_mesh_quantization for Three.js r128 compatibility
  runCommand(cmd, [...baseArgs, '-i', inputPath, '-o', outputPath, '-cc', '-kn', '-km', '-noq']);

  if (inputTargetNames.length > 0) {
    const outBuf = fs.readFileSync(outputPath);
    const outTargetNames = extractGlbTargetNames(outBuf);
    const mismatch = outTargetNames.length !== inputTargetNames.length ||
      inputTargetNames.some((name, idx) => outTargetNames[idx] !== name);
    if (mismatch) {
      fs.writeFileSync(outputPath, patchGlbTargetNames(outBuf, inputTargetNames));
    }
  }
}

function parseCliArgs(argv) {
  const out = {
    input: '',
    output: '',
    tier: 'adult',
    textureFormat: 'webp',
    tool: 'gltf-transform',
    inspectOnly: false,
    allowUncompressed: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--input') out.input = argv[++i] || '';
    else if (arg === '--output') out.output = argv[++i] || '';
    else if (arg === '--tier') out.tier = argv[++i] || 'adult';
    else if (arg === '--texture-format') out.textureFormat = argv[++i] || 'webp';
    else if (arg === '--tool') out.tool = argv[++i] || 'gltf-transform';
    else if (arg === '--inspect-only') out.inspectOnly = true;
    else if (arg === '--allow-uncompressed') out.allowUncompressed = true;
  }
  return out;
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (!opts.input) {
    console.error('Usage: node scripts/compress_dino.js --input <in.glb> [--output <out.glb>] [--tier adult|juvenile|lod1] [--texture-format webp|ktx2] [--tool gltf-transform|gltfpack] [--inspect-only]');
    process.exit(2);
  }
  const tierCfg = TIER_LIMITS[opts.tier] || TIER_LIMITS.adult;

  if (!opts.inspectOnly) {
    if (!opts.output) {
      console.error('Error: --output is required unless --inspect-only is set.');
      process.exit(2);
    }
    if (opts.tool === 'gltfpack') {
      runGltfpack(opts.input, opts.output);
    } else {
      const localCli = path.join(__dirname, '..', 'node_modules', '.bin', 'gltf-transform');
      if (fs.existsSync(localCli)) {
        runGltfTransform(localCli, [], opts.input, opts.output, tierCfg, opts.textureFormat);
      } else {
        runGltfTransform('npx', ['--yes', '@gltf-transform/cli'], opts.input, opts.output, tierCfg, opts.textureFormat);
      }
    }
  }

  const target = opts.inspectOnly ? opts.input : opts.output;
  const buf = fs.readFileSync(target);
  const report = inspectGlbBuffer(buf, {
    tier: opts.tier,
    requireMeshopt: !opts.allowUncompressed
  });
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) {
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  CANONICAL_CLIPS,
  TIER_LIMITS,
  parseGlbJson,
  extractGlbTargetNames,
  patchGlbTargetNames,
  inspectGlbBuffer,
  runGltfpack
};
