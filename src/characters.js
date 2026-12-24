import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------------------------------------------------------------------------
// Shared geometry / material caches
// ---------------------------------------------------------------------------
const geoCache = new Map();
const matCache = new Map();

export function rbox(w, h, d, radius = 0.06, segments = 3) {
  const key = `r:${w}:${h}:${d}:${radius}:${segments}`;
  if (!geoCache.has(key)) {
    const r = Math.min(radius, Math.min(w, h, d) * 0.48);
    geoCache.set(key, new RoundedBoxGeometry(w, h, d, segments, r));
  }
  return geoCache.get(key);
}

export function box(w, h, d) {
  const key = `b:${w}:${h}:${d}`;
  if (!geoCache.has(key)) geoCache.set(key, new THREE.BoxGeometry(w, h, d));
  return geoCache.get(key);
}

export function M(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (!matCache.has(key)) {
    matCache.set(
      key,
      new THREE.MeshStandardMaterial({
        color,
        roughness: opts.roughness ?? 0.78,
        metalness: opts.metalness ?? 0.02,
        emissive: opts.emissive ?? 0x000000,
        emissiveIntensity: opts.emissiveIntensity ?? 0.0,
        transparent: opts.transparent ?? false,
        opacity: opts.opacity ?? 1,
      })
    );
  }
  return matCache.get(key);
}

export function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------------------
// 2D expressive face decals
// ---------------------------------------------------------------------------
const FACE_SIZE = 512;
const faceCache = new Map();
const INK = '#241b2e';

function eyeNormal(ctx, cx, cy, rx, ry, lookX = 0, lookY = 0, irisColor = '#3a2749') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#fffdf8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx - 6, ry - 6, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = irisColor;
  ctx.beginPath();
  ctx.ellipse(lookX, lookY, rx * 0.58, ry * 0.66, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#120c1c';
  ctx.beginPath();
  ctx.ellipse(lookX, lookY + 2, rx * 0.3, ry * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(lookX - rx * 0.22, lookY - ry * 0.28, rx * 0.22, ry * 0.2, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(lookX + rx * 0.16, lookY + ry * 0.2, rx * 0.1, ry * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function eyeClosedHappy(ctx, cx, cy, ry = 33, lift = 28) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 42, cy + 4);
  ctx.quadraticCurveTo(cx, cy - lift * 2, cx + 42, cy + 4);
  ctx.stroke();
  ctx.restore();
}

function eyeClosedSoft(ctx, cx, cy, ry = 26) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 40, cy + 2);
  ctx.quadraticCurveTo(cx, cy + ry, cx + 40, cy + 2);
  ctx.stroke();
  ctx.restore();
}

function brow(ctx, x1, y1, x2, y2, width = 18) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function mouthOpenSmile(ctx, y = 354, w = 62, h = 44, tooth = true) {
  ctx.save();
  ctx.fillStyle = '#3b1f2c';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(256 - w, y);
  ctx.quadraticCurveTo(256, y + 8, 256 + w, y);
  ctx.quadraticCurveTo(256 + w * 0.82, y + h, 256, y + h + 4);
  ctx.quadraticCurveTo(256 - w * 0.82, y + h, 256 - w, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.clip();
  if (tooth) {
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(256 - w, y - 2, w * 2, 17);
  }
  ctx.fillStyle = '#ff7d8e';
  ctx.beginPath();
  ctx.ellipse(256, y + h + 2, w * 0.55, h * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function mouthO(ctx, y = 365, rx = 30, ry = 35) {
  ctx.save();
  ctx.fillStyle = '#3b1f2c';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.ellipse(256, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff7d8e';
  ctx.beginPath();
  ctx.ellipse(256, y + ry * 0.45, rx * 0.55, ry * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function mouthLine(ctx, pathFn, width = 12) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pathFn(ctx);
  ctx.stroke();
  ctx.restore();
}

function drawFace(ctx, expr) {
  ctx.clearRect(0, 0, FACE_SIZE, FACE_SIZE);
  ctx.lineJoin = 'round';

  // soft cheeks
  ctx.save();
  ctx.fillStyle = 'rgba(255, 112, 120, 0.24)';
  ctx.beginPath();
  ctx.ellipse(128, 312, 36, 20, -0.1, 0, Math.PI * 2);
  ctx.ellipse(384, 312, 36, 20, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  switch (expr) {
    case 'unsure': {
      eyeNormal(ctx, 168, 226, 40, 47, 0, 8);
      eyeNormal(ctx, 344, 226, 40, 47, 0, 8);
      brow(ctx, 112, 165, 203, 146);
      brow(ctx, 309, 146, 400, 165);
      mouthLine(ctx, (c) => {
        c.moveTo(214, 370);
        c.quadraticCurveTo(235, 360, 256, 369);
        c.quadraticCurveTo(278, 378, 300, 366);
      }, 11);
      break;
    }
    case 'confused': {
      eyeNormal(ctx, 166, 226, 45, 51, -7, 3);
      eyeNormal(ctx, 348, 232, 33, 39, 5, 5);
      brow(ctx, 108, 148, 204, 160, 18);
      brow(ctx, 306, 132, 402, 116, 18);
      mouthLine(ctx, (c) => {
        c.moveTo(216, 372);
        c.quadraticCurveTo(256, 350, 304, 374);
      }, 12);
      // little sweat drop
      ctx.save();
      ctx.fillStyle = '#69c7ff';
      ctx.strokeStyle = '#2d7ec9';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(409, 178);
      ctx.quadraticCurveTo(391, 208, 409, 220);
      ctx.quadraticCurveTo(428, 208, 409, 178);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'worried': {
      eyeNormal(ctx, 168, 228, 44, 52, 0, 5);
      eyeNormal(ctx, 344, 228, 44, 52, 0, 5);
      brow(ctx, 108, 171, 203, 143);
      brow(ctx, 309, 143, 404, 171);
      ctx.save();
      ctx.fillStyle = '#3b1f2c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(218, 367);
      ctx.quadraticCurveTo(237, 351, 256, 363);
      ctx.quadraticCurveTo(276, 375, 296, 359);
      ctx.quadraticCurveTo(280, 392, 256, 391);
      ctx.quadraticCurveTo(232, 392, 218, 367);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'scared': {
      eyeNormal(ctx, 168, 224, 47, 57, -4, 2, '#463154');
      eyeNormal(ctx, 344, 224, 47, 57, -4, 2, '#463154');
      brow(ctx, 108, 166, 203, 132, 18);
      brow(ctx, 309, 132, 404, 166, 18);
      mouthO(ctx, 370, 32, 37);
      break;
    }
    case 'determined': {
      eyeNormal(ctx, 168, 230, 41, 36, 2, -2, '#2e2a5a');
      eyeNormal(ctx, 344, 230, 41, 36, 2, -2, '#2e2a5a');
      brow(ctx, 104, 134, 204, 174, 21);
      brow(ctx, 308, 174, 408, 134, 21);
      mouthLine(ctx, (c) => {
        c.moveTo(204, 369);
        c.quadraticCurveTo(256, 389, 316, 352);
        c.lineTo(328, 348);
      }, 14);
      break;
    }
    case 'happy': {
      eyeClosedHappy(ctx, 168, 232);
      eyeClosedHappy(ctx, 344, 232);
      brow(ctx, 108, 158, 203, 142);
      brow(ctx, 309, 142, 404, 158);
      mouthOpenSmile(ctx, 352, 64, 47);
      break;
    }
    case 'excited': {
      eyeNormal(ctx, 168, 224, 45, 52, 0, -2);
      eyeNormal(ctx, 344, 224, 45, 52, 0, -2);
      brow(ctx, 108, 150, 203, 132);
      brow(ctx, 309, 132, 404, 150);
      mouthOpenSmile(ctx, 348, 69, 53);
      break;
    }
    case 'amazed': {
      eyeNormal(ctx, 168, 224, 48, 56, 0, -2);
      eyeNormal(ctx, 344, 224, 48, 56, 0, -2);
      // star sparkles in the eyes
      ctx.save();
      ctx.fillStyle = '#ffe16a';
      for (const [cx, cy] of [[152, 204], [328, 204]]) {
        ctx.beginPath();
        const r1 = 14;
        const r2 = 5;
        for (let i = 0; i < 8; i++) {
          const ang = (Math.PI / 4) * i - Math.PI / 2;
          const rad = i % 2 === 0 ? r1 : r2;
          const x = cx + Math.cos(ang) * rad;
          const y = cy + Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      brow(ctx, 106, 142, 202, 128, 18);
      brow(ctx, 310, 128, 406, 142, 18);
      mouthO(ctx, 372, 34, 41);
      break;
    }
    case 'eyesClosed': {
      eyeClosedSoft(ctx, 168, 234, 24);
      eyeClosedSoft(ctx, 344, 234, 24);
      brow(ctx, 108, 155, 203, 142);
      brow(ctx, 309, 142, 404, 155);
      mouthLine(ctx, (c) => {
        c.moveTo(224, 366);
        c.quadraticCurveTo(256, 382, 288, 366);
      }, 12);
      break;
    }
    case 'confident': {
      eyeNormal(ctx, 168, 228, 41, 44, 2, 0, '#2c2759');
      eyeNormal(ctx, 344, 228, 41, 44, 2, 0, '#2c2759');
      brow(ctx, 108, 152, 203, 148, 19);
      brow(ctx, 306, 132, 404, 150, 19);
      mouthLine(ctx, (c) => {
        c.moveTo(202, 365);
        c.quadraticCurveTo(256, 388, 318, 350);
      }, 14);
      break;
    }
    case 'proud': {
      eyeNormal(ctx, 168, 230, 41, 43, 0, 0, '#2c2759');
      eyeNormal(ctx, 344, 230, 41, 43, 0, 0, '#2c2759');
      brow(ctx, 108, 156, 203, 144, 18);
      brow(ctx, 309, 144, 404, 156, 18);
      mouthLine(ctx, (c) => {
        c.moveTo(204, 362);
        c.quadraticCurveTo(256, 404, 308, 362);
      }, 14);
      break;
    }
    case 'focused': {
      eyeNormal(ctx, 168, 232, 40, 42, 0, 6, '#2c2759');
      eyeNormal(ctx, 344, 232, 40, 42, 0, 6, '#2c2759');
      brow(ctx, 108, 144, 204, 162, 19);
      brow(ctx, 308, 162, 404, 144, 19);
      mouthLine(ctx, (c) => {
        c.moveTo(222, 368);
        c.quadraticCurveTo(256, 378, 290, 368);
      }, 11);
      break;
    }
    case 'honest': {
      // earnest, open eyes, gentle lifted brows and a small sincere smile
      eyeNormal(ctx, 168, 230, 42, 46, 0, 2, '#2c2759');
      eyeNormal(ctx, 344, 230, 42, 46, 0, 2, '#2c2759');
      brow(ctx, 110, 150, 203, 142, 18);
      brow(ctx, 309, 142, 402, 150, 18);
      mouthLine(ctx, (c) => {
        c.moveTo(204, 364);
        c.quadraticCurveTo(256, 392, 308, 360);
      }, 13);
      break;
    }
    case 'relieved': {
      eyeClosedHappy(ctx, 168, 236, 34, 22);
      eyeClosedHappy(ctx, 344, 236, 34, 22);
      brow(ctx, 110, 152, 203, 144, 18);
      brow(ctx, 309, 144, 402, 152, 18);
      mouthLine(ctx, (c) => {
        c.moveTo(202, 356);
        c.quadraticCurveTo(256, 402, 310, 356);
      }, 14);
      break;
    }
    case 'neutral':
    default: {
      eyeNormal(ctx, 168, 228, 40, 47, 0, 3);
      eyeNormal(ctx, 344, 228, 40, 47, 0, 3);
      brow(ctx, 108, 153, 203, 147);
      brow(ctx, 309, 147, 404, 153);
      mouthLine(ctx, (c) => {
        c.moveTo(224, 366);
        c.quadraticCurveTo(256, 375, 288, 366);
      }, 11);
      break;
    }
  }
}

export function getFaceTexture(expr) {
  const key = expr || 'neutral';
  if (faceCache.has(key)) return faceCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = FACE_SIZE;
  canvas.height = FACE_SIZE;
  const ctx = canvas.getContext('2d');
  drawFace(ctx, key);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  faceCache.set(key, tex);
  return tex;
}

// ---------------------------------------------------------------------------
// Blocky Roblox-style character rig
// ---------------------------------------------------------------------------
export const HERO_LOOK = {
  hoodie: '#2f6bff',
  hoodieDark: '#1f4fd1',
  accent: '#ffc83d',
  pants: '#1c2742',
  shoes: '#f4f1ea',
  sole: '#c9c4b8',
  skin: '#e8b48c',
  hair: '#221915',
  hairStyle: 'swoop',
  glasses: false,
  backpack: false,
};

export const LOOKS = {
  teal: {
    hoodie: '#13a89e',
    hoodieDark: '#0c7f78',
    accent: '#ffe066',
    pants: '#25324b',
    shoes: '#f7f2e7',
    skin: '#f4c9a4',
    hair: '#1b1512',
    hairStyle: 'bob',
    glasses: false,
  },
  orange: {
    hoodie: '#ff7a3d',
    hoodieDark: '#d95b21',
    accent: '#2b3a67',
    pants: '#26314d',
    shoes: '#ffffff',
    skin: '#c98f66',
    hair: '#17120f',
    hairStyle: 'curly',
    glasses: true,
  },
  purple: {
    hoodie: '#8b5cf6',
    hoodieDark: '#6b3fd4',
    accent: '#ffe066',
    pants: '#1e243d',
    shoes: '#f0ecff',
    skin: '#f7d7bd',
    hair: '#3a2518',
    hairStyle: 'spiky',
    glasses: false,
  },
  pink: {
    hoodie: '#ff5da2',
    hoodieDark: '#d93a7e',
    accent: '#fff1a8',
    pants: '#2a2744',
    shoes: '#fff7fb',
    skin: '#f7d7bd',
    hair: '#2a1b14',
    hairStyle: 'bob',
    glasses: false,
  },
  green: {
    hoodie: '#43b96f',
    hoodieDark: '#2a9551',
    accent: '#ffe066',
    pants: '#1e2c3c',
    shoes: '#f7f3e8',
    skin: '#f4c9a4',
    hair: '#1a1512',
    hairStyle: 'buzz',
    glasses: false,
  },
  red: {
    hoodie: '#ef476f',
    hoodieDark: '#c72c54',
    accent: '#ffd166',
    pants: '#232946',
    shoes: '#ffffff',
    skin: '#d9a47a',
    hair: '#1b1310',
    hairStyle: 'swoop',
    glasses: false,
  },
  yellow: {
    hoodie: '#f4c542',
    hoodieDark: '#cfa022',
    accent: '#2a3f7a',
    pants: '#22304d',
    shoes: '#fffaf0',
    skin: '#a86f4c',
    hair: '#15110e',
    hairStyle: 'buzz',
    glasses: false,
  },
  slate: {
    hoodie: '#64748b',
    hoodieDark: '#475569',
    accent: '#ffd166',
    pants: '#1e293b',
    shoes: '#e2e8f0',
    skin: '#e8b48c',
    hair: '#1a1411',
    hairStyle: 'swoop',
    glasses: false,
  },
};

function buildHair(head, style, color) {
  const mat = M(color, { roughness: 0.9 });
  const g = new THREE.Group();
  const add = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = mesh(geo, mat, x, y, z);
    m.rotation.set(rx, ry, rz);
    g.add(m);
  };
  if (style === 'bob') {
    add(rbox(0.8, 0.28, 0.8, 0.1), 0, 0.31, -0.02);
    add(rbox(0.18, 0.5, 0.72, 0.06), -0.4, 0.1, -0.06);
    add(rbox(0.18, 0.5, 0.72, 0.06), 0.4, 0.1, -0.06);
    add(rbox(0.68, 0.2, 0.22, 0.08), -0.06, 0.25, 0.31);
  } else if (style === 'buzz') {
    add(rbox(0.8, 0.17, 0.78, 0.07), 0, 0.35, -0.01);
    add(rbox(0.72, 0.09, 0.16, 0.04), 0, 0.26, 0.34);
  } else if (style === 'spiky') {
    add(rbox(0.8, 0.23, 0.8, 0.09), 0, 0.32, -0.02);
    add(rbox(0.28, 0.2, 0.54, 0.06), 0, 0.47, 0.0, 0, 0, 0.1);
    add(rbox(0.24, 0.18, 0.24, 0.05), -0.19, 0.42, 0.28, 0.12, 0, -0.2);
    add(rbox(0.22, 0.16, 0.22, 0.05), 0.2, 0.4, 0.29, 0.1, 0, 0.25);
  } else if (style === 'curly') {
    add(rbox(0.82, 0.24, 0.8, 0.1), 0, 0.32, -0.02);
    for (const [x, z] of [[-0.28, 0.25], [-0.05, 0.31], [0.2, 0.27], [0.32, 0.05], [-0.36, 0.03]]) {
      add(rbox(0.24, 0.2, 0.24, 0.09), x, 0.4, z);
    }
  } else {
    // swoop
    add(rbox(0.82, 0.26, 0.82, 0.1), 0, 0.31, -0.02);
    add(rbox(0.5, 0.2, 0.26, 0.08), -0.1, 0.27, 0.31, 0.06, 0, -0.14);
    add(rbox(0.25, 0.2, 0.5, 0.07), 0.34, 0.2, 0.05);
  }
  head.add(g);
}

function buildGlasses(head) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x1c1724 });
  const g = new THREE.Group();
  for (const x of [-0.16, 0.16]) {
    const lens = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.125, 20), mat);
    lens.position.set(x, 0.0, 0.372);
    g.add(lens);
  }
  const bridge = mesh(box(0.1, 0.025, 0.02), mat, 0, 0.01, 0.372);
  bridge.castShadow = false;
  g.add(bridge);
  const armL = mesh(box(0.025, 0.025, 0.28), mat, -0.285, 0.01, 0.25);
  const armR = mesh(box(0.025, 0.025, 0.28), mat, 0.285, 0.01, 0.25);
  armL.castShadow = armR.castShadow = false;
  g.add(armL, armR);
  head.add(g);
}

export function createCharacter(look = {}, detail = 'full') {
  const cfg = { ...HERO_LOOK, ...look };
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const hoodieMat = M(cfg.hoodie, { roughness: 0.82 });
  const hoodieDarkMat = M(cfg.hoodieDark, { roughness: 0.85 });
  const pantsMat = M(cfg.pants, { roughness: 0.9 });
  const skinMat = M(cfg.skin, { roughness: 0.72 });
  const shoeMat = M(cfg.shoes, { roughness: 0.65 });
  const soleMat = M(cfg.sole || '#cfc9bd', { roughness: 0.8 });
  const accentMat = M(cfg.accent, { roughness: 0.5, emissive: cfg.accent, emissiveIntensity: 0.12 });

  // Legs (pivot at hip, meshes offset down)
  const legL = new THREE.Group();
  legL.position.set(-0.23, 0.92, 0);
  const legR = new THREE.Group();
  legR.position.set(0.23, 0.92, 0);
  for (const leg of [legL, legR]) {
    const pant = mesh(rbox(0.37, 0.8, 0.44, 0.07), pantsMat, 0, -0.4, 0);
    const shoe = mesh(rbox(0.4, 0.22, 0.56, 0.08), shoeMat, 0, -0.8, 0.07);
    const sole = mesh(box(0.41, 0.06, 0.57), soleMat, 0, -0.9, 0.07);
    leg.add(pant, shoe, sole);
    rig.add(leg);
  }

  // Torso
  const torso = mesh(rbox(0.98, 1.02, 0.52, 0.1), hoodieMat, 0, 1.43, 0);
  rig.add(torso);

  if (detail !== 'lite') {
    // hood behind neck
    rig.add(mesh(rbox(0.64, 0.24, 0.36, 0.08), hoodieDarkMat, 0, 1.9, -0.12));
    // kangaroo pocket
    rig.add(mesh(rbox(0.54, 0.24, 0.06, 0.04), hoodieDarkMat, 0, 1.18, 0.265));
    // drawstrings
    const stringMat = M('#fff9ee', { roughness: 0.8 });
    for (const x of [-0.12, 0.12]) {
      const s = mesh(box(0.035, 0.24, 0.035), stringMat, x, 1.68, 0.285);
      s.castShadow = false;
      rig.add(s);
      const tip = mesh(box(0.055, 0.06, 0.055), accentMat, x, 1.55, 0.29);
      tip.castShadow = false;
      rig.add(tip);
    }
    // CSITAN chest badge
    const badge = mesh(rbox(0.2, 0.13, 0.035, 0.02), accentMat, -0.28, 1.66, 0.272);
    badge.castShadow = false;
    rig.add(badge);
    const badgeInk = mesh(box(0.12, 0.035, 0.02), M('#11224f'), -0.28, 1.66, 0.297);
    badgeInk.castShadow = false;
    rig.add(badgeInk);
  }

  if (cfg.backpack) {
    rig.add(mesh(rbox(0.72, 0.8, 0.28, 0.09), M('#f59e0b'), 0, 1.45, -0.39));
    rig.add(mesh(rbox(0.42, 0.26, 0.1, 0.05), M('#d97706'), 0, 1.28, -0.55));
  }

  // Arms
  const armL = new THREE.Group();
  armL.position.set(-0.62, 1.84, 0);
  const armR = new THREE.Group();
  armR.position.set(0.62, 1.84, 0);
  for (const arm of [armL, armR]) {
    const sleeve = mesh(rbox(0.32, 0.86, 0.36, 0.075), hoodieMat, 0, -0.4, 0);
    const cuff = mesh(rbox(0.34, 0.12, 0.38, 0.05), hoodieDarkMat, 0, -0.77, 0);
    const hand = mesh(rbox(0.28, 0.24, 0.32, 0.07), skinMat, 0, -0.92, 0.01);
    arm.add(sleeve, cuff, hand);
    rig.add(arm);
  }

  // Head
  const head = new THREE.Group();
  head.position.set(0, 2.31, 0);
  rig.add(head);
  head.add(mesh(rbox(0.76, 0.76, 0.72, 0.12, 4), skinMat, 0, 0, 0));
  // ears
  head.add(mesh(rbox(0.1, 0.2, 0.18, 0.045), skinMat, -0.39, -0.02, 0));
  head.add(mesh(rbox(0.1, 0.2, 0.18, 0.045), skinMat, 0.39, -0.02, 0));

  buildHair(head, cfg.hairStyle, cfg.hair);
  if (cfg.glasses) buildGlasses(head);

  const faceMat = new THREE.MeshBasicMaterial({
    map: getFaceTexture('neutral'),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), faceMat);
  face.position.set(0, -0.01, 0.366);
  face.renderOrder = 5;
  head.add(face);

  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  const char = {
    root,
    rig,
    parts: { torso, head, armL, armR, legL, legR, face, faceMat, hoodieMat, accentMat, skinMat },
    cfg,
    phase: cfg.phase ?? 0,
    expr: 'neutral',
    setExpression(expr) {
      const e = expr || 'neutral';
      if (char.expr === e) return;
      char.expr = e;
      faceMat.map = getFaceTexture(e);
      faceMat.needsUpdate = true;
    },
    resetPose() {
      rig.position.set(0, 0, 0);
      rig.rotation.set(0, 0, 0);
      rig.scale.set(1, 1, 1);
      armL.rotation.set(0, 0, -0.07);
      armR.rotation.set(0, 0, 0.07);
      legL.rotation.set(0, 0, 0);
      legR.rotation.set(0, 0, 0);
      head.rotation.set(0, 0, 0);
    },
  };
  if (cfg.scale) root.scale.setScalar(cfg.scale);
  char.resetPose();
  return char;
}

// ---------------------------------------------------------------------------
// Pose helpers
// ---------------------------------------------------------------------------
export function seat(char, x, z, yaw = 0, seatY = -0.16) {
  char.root.position.set(x, seatY, z);
  char.root.rotation.y = yaw;
  char.resetPose();
  char.parts.legL.rotation.x = -Math.PI / 2;
  char.parts.legR.rotation.x = -Math.PI / 2;
}

export function stand(char, x, z, yaw = 0, y = 0) {
  char.root.position.set(x, y, z);
  char.root.rotation.y = yaw;
  char.resetPose();
}

export function walkPose(char, t, { amp = 0.7, armAmp = 0.55, speed = 6.0 } = {}) {
  const ph = t * speed + char.phase;
  const s = Math.sin(ph);
  char.parts.legL.rotation.x = s * amp;
  char.parts.legR.rotation.x = -s * amp;
  char.parts.armL.rotation.x = -s * armAmp;
  char.parts.armR.rotation.x = s * armAmp;
  char.parts.armL.rotation.z = -0.07;
  char.parts.armR.rotation.z = 0.07;
  char.rig.position.y = Math.abs(Math.cos(ph)) * 0.035;
  char.parts.head.rotation.z = Math.sin(ph * 0.5) * 0.02;
}

export function talkPose(char, t, { energy = 1, phase = null } = {}) {
  const p = phase ?? char.phase;
  const a = Math.sin(t * 5.2 + p);
  const b = Math.sin(t * 3.3 + p * 1.7);
  char.parts.armR.rotation.x = -0.55 - 0.28 * a * energy;
  char.parts.armR.rotation.z = 0.28 + 0.12 * b * energy;
  char.parts.armL.rotation.x = -0.25 - 0.15 * b * energy;
  char.parts.armL.rotation.z = -0.15;
  char.parts.head.rotation.y = Math.sin(t * 1.9 + p) * 0.1 * energy;
  char.parts.head.rotation.z = Math.sin(t * 2.3 + p) * 0.035 * energy;
  char.rig.position.y = Math.sin(t * 2.2 + p) * 0.018;
}

export function idle(char, t, { energy = 1 } = {}) {
  const p = char.phase;
  char.rig.position.y = Math.sin(t * 2.1 + p) * 0.018 * energy;
  char.parts.armL.rotation.z = -0.07 - 0.02 * Math.sin(t * 1.7 + p);
  char.parts.armR.rotation.z = 0.07 + 0.02 * Math.sin(t * 1.7 + p + 0.6);
  char.parts.head.rotation.y = Math.sin(t * 0.9 + p) * 0.05 * energy;
  char.parts.head.rotation.z = Math.sin(t * 1.2 + p * 0.6) * 0.018 * energy;
}

export function setArm(char, side, x = 0, z = 0, y = 0) {
  const arm = side === 'L' ? char.parts.armL : char.parts.armR;
  arm.rotation.set(x, y, z);
}

export function setHead(char, x = 0, y = 0, z = 0) {
  char.parts.head.rotation.set(x, y, z);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

export function smooth01(x) {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
}

export function easeOutBack(x, s = 1.4) {
  const c = clamp01(x);
  return 1 + (s + 1) * Math.pow(c - 1, 3) + s * Math.pow(c - 1, 2);
}
