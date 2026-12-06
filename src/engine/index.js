import * as THREE_CORE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import * as environmentPbr from './environmentPbr.js';
import * as dinoPhysicalSkin from './dinoPhysicalSkin.js';
import * as postProcessing from './postProcessing.js';
import * as interactiveGrass from './interactiveGrass.js';
import * as locomotionFeel from './locomotionFeel.js';

// Construct mutable THREE namespace exposing modern addons cleanly to public/index.html
const THREE = Object.assign({}, THREE_CORE, {
  GLTFLoader,
  RGBELoader,
  SkeletonUtils
});

window.THREE = THREE;
window.MeshoptDecoder = MeshoptDecoder;
window.TKCEngine = {
  environmentPbr,
  dinoPhysicalSkin,
  postProcessing,
  interactiveGrass,
  locomotionFeel
};
