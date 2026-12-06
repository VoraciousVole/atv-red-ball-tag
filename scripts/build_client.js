#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const ENTRY = path.join(ROOT_DIR, 'src', 'engine', 'index.js');
const OUT_FILE = path.join(ROOT_DIR, 'public', 'build', 'tkc-engine.js');

function buildClientBundle() {
  let esbuild;
  try {
    esbuild = require('esbuild');
  } catch {
    console.warn('esbuild not installed yet; skipping client engine bundle build.');
    return;
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  const t0 = Date.now();
  esbuild.buildSync({
    entryPoints: [ENTRY],
    bundle: true,
    minify: true,
    sourcemap: false,
    target: ['es2020'],
    format: 'iife',
    outfile: OUT_FILE,
    logLevel: 'warning'
  });
  const bytes = fs.statSync(OUT_FILE).size;
  console.log(`Built ${path.relative(ROOT_DIR, OUT_FILE)} (${(bytes / 1024).toFixed(1)} KB) in ${Date.now() - t0} ms`);
}

if (require.main === module) {
  buildClientBundle();
}

module.exports = { buildClientBundle };
