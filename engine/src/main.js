import * as THREE from 'three';
import { Post } from './post.js';
import { groupWords, drawCaption, drawHookCard } from './captions.js';
import { drawDiagramCard } from './infographic.js';

const qs = new URLSearchParams(location.search);
const STORY = qs.get('story') || 'devekusu-yumurtasi';
const SCALE = Number(qs.get('scale') || 1);
const W = Math.round(1080 * SCALE);
const H = Math.round(1920 * SCALE);

const outCanvas = document.getElementById('out');
outCanvas.width = W;
outCanvas.height = H;
const outCtx = outCanvas.getContext('2d');

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance'
});
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 400);
const post = new Post(renderer, W, H);

async function loadJSON(url, fallback) {
  try {
    const r = await fetch(url);
    if (!r.ok) return fallback;
    return await r.json();
  } catch {
    return fallback;
  }
}

const words = await loadJSON(`/stories/${STORY}/voice/words.json`, []);
const env = await loadJSON(`/stories/${STORY}/voice/env.json`, []);
const storyMeta = await loadJSON(`/stories/${STORY}/metadata.json`, {});
const qaOverride = await loadJSON(`/stories/${STORY}/qa_override.json`, {});
const captionGroups = groupWords(words);

function normTr(s) {
  return String(s || '').toLocaleLowerCase('tr-TR').replace(/[.,!?;:"'()]/g, '');
}

function Wfind(word, occ = 0) {
  const target = normTr(word);
  let seen = 0;
  for (const item of words) {
    if (normTr(item.word) === target || normTr(item.word).startsWith(target)) {
      if (seen === occ) return item.start;
      seen++;
    }
  }
  return 0;
}

const story = await import(`/stories/${STORY}/story.js`);
const FPS = story.FPS || 30;
const ctx = {
  THREE,
  scene,
  camera,
  W: Wfind,
  A: (w, occ = 0) => Math.max(0, Wfind(w, occ) - 2 / FPS),
  words,
  env,
  FPS,
  width: W,
  height: H,
  qaOverride
};

const state = (await story.setup(ctx)) || {};
window.__CAST__ = state.cast || {};

function applyCam(camState) {
  camera.position.copy(camState.pos);
  camera.fov = camState.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(camState.look);
  if (camState.roll) camera.rotateZ((camState.roll * Math.PI) / 180);
}

function renderSub(t) {
  const res = story.frame(t, ctx, state) || {};
  if (res.cam) applyCam(res.cam);
  const look = { ...(res.look || {}) };
  if (qaOverride.satMul) look.sat = (look.sat ?? 1.12) * qaOverride.satMul;
  if (qaOverride.bloomMul) look.bloom = (look.bloom ?? 0.9) * qaOverride.bloomMul;
  if (qaOverride.contrastAdd) look.contrast = (look.contrast ?? 1.06) + qaOverride.contrastAdd;
  if (qaOverride.gainMul) {
    const gn = look.gain ?? [1, 1, 1];
    look.gain = [gn[0] * qaOverride.gainMul, gn[1] * qaOverride.gainMul, gn[2] * qaOverride.gainMul];
  }
  if (qaOverride.liftAdd) {
    const l = look.lift ?? [0.055, 0.045, 0.09];
    look.lift = [l[0] + qaOverride.liftAdd[0], l[1] + qaOverride.liftAdd[1], l[2] + qaOverride.liftAdd[2]];
  }
  post.render(scene, camera, look);
  return look;
}

window.__META__ = {
  name: story.NAME || STORY,
  fps: FPS,
  dur: story.DUR || (words.length ? words[words.length - 1].end + 0.5 : 38),
  cues: typeof story.CUES === 'function' ? story.CUES(ctx, state) : story.CUES || []
};

window.render = (t) => {
  const look = renderSub(t);
  const blurSamples = look.blur ? Math.min(6, Math.max(2, Math.round(look.blur))) : 1;

  outCtx.globalAlpha = 1;
  outCtx.clearRect(0, 0, W, H);
  outCtx.drawImage(renderer.domElement, 0, 0, W, H);

  if (blurSamples > 1) {
    const shutter = 0.5 / FPS;
    for (let k = 1; k < blurSamples; k++) {
      const subT = Math.max(0, t - (k / blurSamples) * shutter);
      renderSub(subT);
      outCtx.globalAlpha = 1 / (k + 1);
      outCtx.drawImage(renderer.domElement, 0, 0, W, H);
    }
    outCtx.globalAlpha = 1;
  }

  drawHookCard(outCtx, storyMeta.hook_card || storyMeta.title, t, W, H);
  drawDiagramCard(outCtx, storyMeta.diagram, t, W, H);
  drawCaption(outCtx, captionGroups, t, W, H);
  if (typeof story.overlay === 'function') {
    story.overlay(outCtx, t, ctx, state);
  }
  return true;
};

window.__READY__ = true;
