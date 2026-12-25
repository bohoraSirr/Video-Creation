import * as THREE from 'three';
import { buildWorlds } from './worlds.js';
import { createOverlays } from './overlays.js';
import { newToOld } from './timewarp.js';

async function boot() {
const WIDTH = 1080;
const HEIGHT = 1920;
const ASPECT = WIDTH / HEIGHT;
const HALF_ASPECT = (WIDTH / 2) / HEIGHT;

const params = new URLSearchParams(window.location.search);
const captureMode = params.has('capture');

const canvas = document.getElementById('stage');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  premultipliedAlpha: true,
  preserveDrawingBuffer: captureMode || params.has('t'),
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);
renderer.autoClear = true;

const scene = new THREE.Scene();
scene.background = null;

const camera = new THREE.PerspectiveCamera(49, ASPECT, 0.1, 150);
camera.aspect = ASPECT;
camera.updateProjectionMatrix();

const timings = await fetch('/timings.json').then((r) => {
  if (!r.ok) throw new Error(`Could not load timings.json (${r.status})`);
  return r.json();
});

const overlays = createOverlays(timings);
await overlays.preload();

const worlds = buildWorlds(scene);
const worldList = Object.values(worlds);

let currentBg = '';

function setBackground(bg) {
  if (currentBg === bg) return;
  currentBg = bg;
  document.body.style.background = bg;
}

function hideWorlds() {
  for (const w of worldList) w.group.visible = false;
}

function resetCameraAspect() {
  camera.aspect = ASPECT;
  camera.updateProjectionMatrix();
}

function renderNormal(which, fog) {
  scene.fog = fog || null;
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, WIDTH, HEIGHT);
  renderer.render(scene, camera);
}

function route(newT) {
  // Worlds & their absolute beat timings stay authored on the original
  // semantic clock; remap the revised timeline through the shared anchors.
  let t = newToOld(newT);
  // Shot 0 — opening: autotuned huss hook + valley-wide BSc CSIT framing (0.00-6.34)
  if (t < 5.0) {
    hideWorlds();
    resetCameraAspect();
    setBackground('#1b2545');
    worlds.campus.group.visible = true;
    worlds.campus.update(t, camera);
    renderNormal(worlds.campus, worlds.campus.fog);
    return;
  }

  // Shots 1–2 — classroom: First Day (5.00-8.50) + Hesitation (8.50-10.35)
  if (t < 10.35) {
    hideWorlds();
    resetCameraAspect();
    setBackground('#1d2247');
    worlds.classroom.group.visible = true;
    worlds.classroom.update(t, t < 8.5 ? 'S2' : 'S4', camera);
    renderNormal(worlds.classroom, worlds.classroom.fog);
    return;
  }

  // Shot 8 — interview room (27.28-29.02)
  if (t >= 27.28 && t < 29.02) {
    hideWorlds();
    resetCameraAspect();
    setBackground('#0b1c30');
    worlds.interview.group.visible = true;
    worlds.interview.update(t, camera);
    renderNormal(worlds.interview, worlds.interview.fog);
    return;
  }

  // Corridor shots: IG community post (3), Self Doubt (4), The Risk (5), Submit (6),
  // Interview Call (7), One Week Later / Selected (9)
  if ((t >= 10.35 && t < 27.28) || (t >= 29.02 && t < 31.15)) {
    hideWorlds();
    resetCameraAspect();
    setBackground('#101026');
    worlds.corridor.group.visible = true;
    let shotId = 3;
    if (t >= 29.02) shotId = 9;
    else if (t >= 25.02) shotId = 7;
    else if (t >= 22.27) shotId = 6;
    else if (t >= 20.3) shotId = 5;
    else if (t >= 17.52) shotId = 4;
    worlds.corridor.update(t, shotId, camera);
    renderNormal(worlds.corridor, worlds.corridor.fog);
    return;
  }

  // Shot 10 — growth montage micro-cuts (31.15-35.70):
  // planning 31.15-33.00, event wide 33.00-33.95, team 33.95-34.65, skills 34.65-35.70
  if (t < 35.70) {
    hideWorlds();
    resetCameraAspect();
    setBackground('#150d38');
    if (t < 33.0) {
      worlds.planning.group.visible = true;
      worlds.planning.update(t, camera);
      renderNormal(worlds.planning, worlds.planning.fog);
    } else {
      worlds.event.group.visible = true;
      const mode = t < 33.95 ? 'wide' : t < 34.65 ? 'team' : 'skills';
      worlds.event.update(t, mode, camera);
      renderNormal(worlds.event, worlds.event.fog);
    }
    return;
  }

  // Shot 11 — split screen BEFORE / AFTER (35.70-39.05)
  if (t < 39.05) {
    hideWorlds();
    resetCameraAspect();
    setBackground('linear-gradient(90deg, #17305f 0%, #11234a 49.8%, #1b0f3d 50.2%, #0d0726 100%)');

    camera.aspect = HALF_ASPECT;
    camera.updateProjectionMatrix();
    renderer.setScissorTest(true);

    // left half — classroom, the unsure fresher
    scene.fog = null;
    worlds.classroom.group.visible = true;
    worlds.event.group.visible = false;
    renderer.setViewport(0, 0, WIDTH / 2, HEIGHT);
    renderer.setScissor(0, 0, WIDTH / 2, HEIGHT);
    worlds.classroom.update(t, 'split', camera);
    renderer.render(scene, camera);

    // right half — event stage, the confident communicator
    worlds.classroom.group.visible = false;
    worlds.event.group.visible = true;
    scene.fog = worlds.event.fog;
    renderer.setViewport(WIDTH / 2, 0, WIDTH / 2, HEIGHT);
    renderer.setScissor(WIDTH / 2, 0, WIDTH / 2, HEIGHT);
    worlds.event.update(t, 'split', camera);
    renderer.render(scene, camera);

    // restore full frame settings
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, WIDTH, HEIGHT);
    resetCameraAspect();
    return;
  }

  // Shot 12 — your turn / CTA
  hideWorlds();
  resetCameraAspect();
  setBackground('#160c39');
  worlds.event.group.visible = true;
  worlds.event.update(t, 'cta', camera);
  renderNormal(worlds.event, worlds.event.fog);
}

let lastT = -1;

function setTime(t) {
  const tt = Math.max(0, Math.min(timings.duration, Number(t) || 0));
  lastT = tt;
  route(tt);
  overlays.update(tt);
  window.__currentTime = tt;
}

window.DirectorTimeline = {
  setTime,
  get time() {
    return lastT;
  },
  duration: timings.duration,
  fps: timings.fps,
  width: timings.width,
  height: timings.height,
  frameCount: timings.frames,
  scenes: worldList.length,
  shots: timings.shots,
};

// Initial frame
if (captureMode || params.has('t')) {
  setTime(parseFloat(params.get('t') || '0'));
  window.__ready = true;
  document.documentElement.dataset.ready = '1';
} else {
  // Browser preview: loop the full timeline in real time (no audio)
  const startAt = parseFloat(params.get('t') || '0');
  const t0 = performance.now();
  let first = true;
  const tick = (now) => {
    const elapsed = (now - t0) / 1000;
    const t = first && params.has('t') ? startAt : (startAt + elapsed) % timings.duration;
    first = false;
    setTime(t);
    if (!window.__ready) {
      window.__ready = true;
      document.documentElement.dataset.ready = '1';
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
}

boot().catch((err) => {
  console.error('Failed to boot DirectorTimeline:', err);
  window.__error = String(err && err.stack ? err.stack : err);
  document.documentElement.dataset.error = window.__error;
});
