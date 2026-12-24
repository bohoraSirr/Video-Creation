import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createCharacter,
  HERO_LOOK,
  LOOKS,
  stand,
  seat,
  walkPose,
  talkPose,
  idle,
  setArm,
  setHead,
  rbox,
  box,
  M,
  mesh,
  lerp,
  clamp01,
  smooth01,
  easeOutBack,
} from './characters.js';

const TAU = Math.PI * 2;
const FONT_DISPLAY = '"Luckiest Guy", "Arial Black", sans-serif';
const FONT_BODY = '"Nunito", "Segoe UI", sans-serif';

// ---------------------------------------------------------------------------
// Canvas texture helpers
// ---------------------------------------------------------------------------
function makeCanvasTex(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function fitText(ctx, text, maxWidth, startSize, family, weight = '400', minSize = 28) {
  let size = startSize;
  do {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  } while (size > minSize);
  return size;
}

function centeredText(ctx, text, x, y, maxWidth, startSize, family, weight, fill, opts = {}) {
  const size = fitText(ctx, text, maxWidth, startSize, family, weight, opts.minSize ?? 24);
  ctx.save();
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = opts.align || 'center';
  ctx.textBaseline = 'middle';
  if (opts.stroke) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = opts.strokeWidth ?? 12;
    ctx.strokeStyle = opts.stroke;
    ctx.strokeText(text, x, y);
  }
  if (opts.shadow) {
    ctx.shadowColor = opts.shadow;
    ctx.shadowBlur = opts.shadowBlur ?? 28;
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
  return size;
}

function makeBoardPlane(w, h, tex, opts = {}) {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: opts.transparent ?? false,
    toneMapped: false,
    depthWrite: opts.depthWrite ?? true,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.userData.isDecal = true;
  return m;
}

function makeTextSprite(text, opts = {}) {
  const tex = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${opts.weight || '400'} ${opts.fontSize || 260}px ${opts.font || FONT_DISPLAY}`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = opts.borderWidth ?? 28;
    ctx.strokeStyle = opts.border || '#15112a';
    if (opts.bg) {
      ctx.fillStyle = opts.bg;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 206, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = opts.border || '#ffffff';
      ctx.lineWidth = 16;
      ctx.stroke();
    }
    if (opts.glow) {
      ctx.shadowColor = opts.glow;
      ctx.shadowBlur = 34;
    }
    ctx.strokeText(text, w / 2, h / 2 + 12);
    ctx.fillStyle = opts.color || '#ffffff';
    ctx.fillText(text, w / 2, h / 2 + 12);
  });
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(opts.scale || 0.7);
  return s;
}

export function setCamera(cam, pos, target, fov, aspect = null) {
  cam.position.set(pos[0], pos[1], pos[2]);
  cam.fov = fov;
  if (aspect !== null) {
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
  }
  cam.lookAt(target[0], target[1], target[2]);
}

function addChar(group, look, x, z, yaw = 0, opts = {}) {
  const ch = createCharacter({ ...look, ...opts });
  group.add(ch.root);
  if (opts.seat) seat(ch, x, z, yaw, opts.seatY ?? -0.16);
  else stand(ch, x, z, yaw, opts.y ?? 0);
  ch.setExpression(opts.expr || 'neutral');
  return ch;
}

// ---------------------------------------------------------------------------
// Canvas art
// ---------------------------------------------------------------------------
const texCampusSign = () =>
  makeCanvasTex(1280, 420, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#06294a');
    g.addColorStop(0.55, '#0f4c81');
    g.addColorStop(1, '#0b7f95');
    ctx.fillStyle = g;
    rr(ctx, 10, 10, w - 20, h - 20, 46);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 12;
    rr(ctx, 24, 24, w - 48, h - 48, 36);
    ctx.stroke();
    centeredText(ctx, 'CSITAN', w / 2, 142, w - 260, 196, FONT_DISPLAY, '400', '#fff7df', {
      stroke: '#06203b',
      strokeWidth: 18,
    });
    centeredText(ctx, 'ONE COMMUNITY', w / 2, 274, w - 220, 84, FONT_DISPLAY, '400', '#ffd166', {
      stroke: '#06203b',
      strokeWidth: 10,
    });
    centeredText(ctx, 'BSC CSIT STUDENTS  •  CAMPUSES ACROSS KATHMANDU VALLEY', w / 2, 356, w - 160, 42, FONT_BODY, '900', '#c9f4ff');
  });

const texDistrictSign = (label, accent = '#ffd166') =>
  makeCanvasTex(512, 220, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(0,0,0,0)';
    ctx.clearRect(0, 0, w, h);
    rr(ctx, 8, 12, w - 16, h - 24, 38);
    ctx.fillStyle = 'rgba(7, 30, 58, 0.94)';
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = accent;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(52, h / 2, 13, 0, TAU);
    ctx.fill();
    centeredText(ctx, label, w / 2 + 12, h / 2 + 2, w - 128, 82, FONT_DISPLAY, '400', '#fff7df', {
      stroke: '#06203b',
      strokeWidth: 8,
    });
  });

const texCampusBanner = () =>
  makeCanvasTex(480, 720, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0d2f63');
    g.addColorStop(1, '#0b7f95');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(0, 0, w, 40);
    ctx.fillRect(0, h - 40, w, 40);
    centeredText(ctx, 'CSITAN', w / 2, 208, w - 60, 128, FONT_DISPLAY, '400', '#ffffff', { stroke: '#061a33', strokeWidth: 10 });
    centeredText(ctx, 'ONE', w / 2, 340, w - 120, 72, FONT_DISPLAY, '400', '#ffd166', { stroke: '#061a33', strokeWidth: 8 });
    centeredText(ctx, 'COMMUNITY', w / 2, 426, w - 80, 72, FONT_DISPLAY, '400', '#ffd166', { stroke: '#061a33', strokeWidth: 8 });
    centeredText(ctx, 'KATHMANDU', w / 2, 536, w - 120, 54, FONT_BODY, '900', '#ffffff');
    centeredText(ctx, 'VALLEY', w / 2, 600, w - 160, 54, FONT_BODY, '900', '#67e8f9');
  });

const texClassBoard = () =>
  makeCanvasTex(1280, 720, (ctx, w, h) => {
    ctx.fillStyle = '#f8f4e8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#eef2ec';
    ctx.fillRect(0, 0, w, 92);
    ctx.fillStyle = '#0e7490';
    ctx.fillRect(0, 86, w, 8);
    centeredText(ctx, 'BSC CSIT  •  DAY 1', w / 2, 48, w - 100, 48, FONT_BODY, '900', '#0e7490');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const code = [
      ['#7c3aed', 'function', ' buildSkills(student) {'],
      ['#0f766e', '  while', ' (student.curious) {'],
      ['#b45309', '    student', '.learn();'],
      ['#b91c1c', '    student', '.connect();'],
      ['#1d4ed8', '    student', '.build();'],
      ['#0f766e', '  }'],
      ['#7c3aed', '}', ''],
    ];
    ctx.font = `800 44px "Consolas", "Courier New", monospace`;
    code.forEach((line, i) => {
      const y = 160 + i * 64;
      let x = 82;
      line.forEach((part, j) => {
        ctx.fillStyle = j === 0 || (i === 1 && j === 0) ? line[0] : j === 1 ? '#1f2937' : '#0f766e';
        ctx.fillText(part, x, y);
        x += ctx.measureText(part).width;
      });
    });
    ctx.fillStyle = '#f59e0b';
    rr(ctx, 860, 150, 320, 96, 18);
    ctx.fill();
    centeredText(ctx, 'YOUR TURN', 1020, 198, 280, 56, FONT_DISPLAY, '400', '#11224f');
    ctx.fillStyle = '#dbeafe';
    rr(ctx, 860, 286, 320, 108, 18);
    ctx.fill();
    centeredText(ctx, 'ASK  •  LEARN  •  GROW', 1020, 340, 290, 34, FONT_BODY, '900', '#1d4ed8');
    ctx.fillStyle = '#fce7f3';
    rr(ctx, 860, 426, 320, 148, 18);
    ctx.fill();
    centeredText(ctx, 'CSITAN', 1020, 478, 260, 68, FONT_DISPLAY, '400', '#be185d');
    centeredText(ctx, 'BUILD • CONNECT • IMPACT', 1020, 536, 280, 24, FONT_BODY, '900', '#7c2d55');
  });

const texPlanBoard = () =>
  makeCanvasTex(1280, 760, (ctx, w, h) => {
    ctx.fillStyle = '#f7f4e9';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0f3d56';
    ctx.fillRect(0, 0, w, 104);
    centeredText(ctx, 'CSITAN EVENT PLAN', w / 2, 54, w - 120, 68, FONT_DISPLAY, '400', '#ffe082', {
      stroke: '#082436',
      strokeWidth: 8,
    });
    const cols = [
      { x: 58, title: 'IDEAS', color: '#0ea5e9', notes: ['TECH TALKS', 'CODING LAB', 'DEMO DAY'] },
      { x: 466, title: 'TEAM', color: '#8b5cf6', notes: ['DESIGN', 'LOGISTICS', 'OUTREACH'] },
      { x: 874, title: 'IMPACT', color: '#f59e0b', notes: ['300+ STUDENTS', 'NEW SKILLS', 'REAL CONNECTIONS'] },
    ];
    cols.forEach((col, ci) => {
      ctx.fillStyle = col.color;
      rr(ctx, col.x, 142, 348, 76, 20);
      ctx.fill();
      centeredText(ctx, col.title, col.x + 174, 182, 286, 50, FONT_BODY, '900', '#ffffff');
      col.notes.forEach((n, i) => {
        const y = 260 + i * 142;
        ctx.save();
        ctx.translate(col.x + 174, y + 54);
        ctx.rotate((i - 1) * 0.028 + (ci - 1) * 0.01);
        ctx.fillStyle = ['#fde68a', '#bbf7d0', '#fbcfe8'][i];
        ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 8;
        rr(ctx, -152, -54, 304, 108, 14);
        ctx.fill();
        ctx.restore();
        centeredText(ctx, n, col.x + 174, y + 54, 260, 44, FONT_BODY, '900', '#1e293b');
      });
      if (ci < 2) {
        ctx.strokeStyle = '#0f3d56';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(col.x + 360, 420);
        ctx.lineTo(col.x + 402, 420);
        ctx.lineTo(col.x + 386, 396);
        ctx.moveTo(col.x + 402, 420);
        ctx.lineTo(col.x + 386, 444);
        ctx.stroke();
      }
    });
    centeredText(ctx, 'PLAN  →  BUILD  →  DELIVER', w / 2, 710, w - 220, 44, FONT_BODY, '900', '#0f3d56');
  });

const texEventScreen = () =>
  makeCanvasTex(1400, 820, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#1b0b4f');
    g.addColorStop(0.5, '#26137d');
    g.addColorStop(1, '#071b4a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // glow blobs
    const blob = (x, y, r, color) => {
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, color);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    blob(210, 150, 380, 'rgba(255,79,216,0.5)');
    blob(1190, 180, 420, 'rgba(61,214,255,0.55)');
    blob(700, 770, 460, 'rgba(255,200,61,0.32)');
    // grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 70) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 70) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // top pill
    ctx.fillStyle = 'rgba(255, 200, 61, 0.18)';
    rr(ctx, 410, 62, 580, 86, 43);
    ctx.fill();
    ctx.strokeStyle = '#ffc83d';
    ctx.lineWidth = 5;
    rr(ctx, 410, 62, 580, 86, 43);
    ctx.stroke();
    centeredText(ctx, 'CSITAN PRESENTS', 700, 106, 480, 48, FONT_BODY, '900', '#ffd166');
    // main title
    centeredText(ctx, 'TECH EVENT', 700, 322, w - 100, 248, FONT_DISPLAY, '400', '#ffffff', {
      stroke: '#150a3a',
      strokeWidth: 22,
      shadow: '#ff4fd8',
      shadowBlur: 40,
    });
    centeredText(ctx, 'BUILD  •  CONNECT  •  IMPACT', 700, 534, w - 120, 82, FONT_BODY, '900', '#67e8f9', {
      stroke: '#0a1238',
      strokeWidth: 12,
    });
    // bottom cards
    const cards = [
      { x: 210, t: 'LEARN', c: '#ff4fd8' },
      { x: 552, t: 'CONNECT', c: '#ffd166' },
      { x: 925, t: 'LEAD', c: '#3dd6ff' },
    ];
    cards.forEach((card) => {
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      rr(ctx, card.x, 648, 272, 96, 24);
      ctx.fill();
      ctx.strokeStyle = card.c;
      ctx.lineWidth = 5;
      rr(ctx, card.x, 648, 272, 96, 24);
      ctx.stroke();
      centeredText(ctx, card.t, card.x + 136, 698, 230, 58, FONT_DISPLAY, '400', card.c);
    });
    // sparkles
    ctx.fillStyle = '#ffd166';
    for (const [x, y, s] of [
      [90, 240, 16],
      [1308, 322, 20],
      [1180, 108, 13],
      [130, 520, 11],
      [1280, 610, 14],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x, y - s * 1.8);
      ctx.lineTo(x + s * 0.45, y - s * 0.45);
      ctx.lineTo(x + s * 1.8, y);
      ctx.lineTo(x + s * 0.45, y + s * 0.45);
      ctx.lineTo(x, y + s * 1.8);
      ctx.lineTo(x - s * 0.45, y + s * 0.45);
      ctx.lineTo(x - s * 1.8, y);
      ctx.lineTo(x - s * 0.45, y - s * 0.45);
      ctx.closePath();
      ctx.fill();
    }
  });

const texPoster = () =>
  makeCanvasTex(640, 900, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0c2d5a');
    g.addColorStop(1, '#0d8a9a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 16;
    ctx.strokeRect(22, 22, w - 44, h - 44);
    centeredText(ctx, 'CSITAN', w / 2, 138, w - 110, 128, FONT_DISPLAY, '400', '#ffffff', { stroke: '#061a33', strokeWidth: 12 });
    ctx.fillStyle = 'rgba(6, 22, 46, 0.42)';
    rr(ctx, 70, 226, w - 140, 104, 30);
    ctx.fill();
    centeredText(ctx, 'ONE COMMUNITY', w / 2, 280, w - 170, 78, FONT_DISPLAY, '400', '#ffd166', { stroke: '#061a33', strokeWidth: 8 });
    centeredText(ctx, 'BSc CSIT students from campuses', w / 2, 402, w - 90, 40, FONT_BODY, '900', '#e6f7ff');
    centeredText(ctx, 'across', w / 2, 456, w - 200, 38, FONT_BODY, '800', '#bfeaff');
    centeredText(ctx, 'KATHMANDU VALLEY', w / 2, 546, w - 90, 66, FONT_DISPLAY, '400', '#ffffff', { stroke: '#061a33', strokeWidth: 9 });
    centeredText(ctx, 'KTM  •  LALITPUR  •  BHAKTAPUR  •  KIRTIPUR', w / 2, 624, w - 100, 30, FONT_BODY, '900', '#ffd166');
    ctx.fillStyle = '#ffd166';
    rr(ctx, 82, 716, w - 164, 112, 30);
    ctx.fill();
    centeredText(ctx, 'EM FORM OPEN NOW', w / 2, 772, w - 210, 60, FONT_DISPLAY, '400', '#102a4c');
    centeredText(ctx, '@csitanofficial  •  APPLY SCARED', w / 2, 870, w - 150, 28, FONT_BODY, '900', '#e8fbff');
  });

function texLaptop(kind = 'code') {
  return makeCanvasTex(640, 400, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    if (kind === 'hero') {
      grad.addColorStop(0, '#0a1230');
      grad.addColorStop(1, '#172554');
    } else if (kind === 'error') {
      grad.addColorStop(0, '#1f1235');
      grad.addColorStop(1, '#3b1c4a');
    } else {
      grad.addColorStop(0, '#07162f');
      grad.addColorStop(1, '#0b2748');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(0, 0, w, 58);
    ['#ff6b81', '#ffd166', '#4ade80'].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(34 + i * 34, 30, 10, 0, TAU);
      ctx.fill();
    });
    ctx.font = '800 34px "Consolas", "Courier New", monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const lines =
      kind === 'hero'
        ? [
            ['let confidence = 0;', '#fca5a5'],
            ['// TODO: believe in myself', '#94a3b8'],
            ['while (curious) {', '#67e8f9'],
            ['  learn(); connect();', '#fde68a'],
            ['}', '#67e8f9'],
            ['?', '#ffffff'],
          ]
        : kind === 'error'
          ? [
              ['try { joinTheTeam(); }', '#fde68a'],
              ['catch (fear) {', '#fca5a5'],
              ['  // maybe next time?', '#94a3b8'],
              ['}', '#fde68a'],
              ['?', '#ffffff'],
            ]
          : kind === 'code2'
            ? [
                ['for (let idea of ideas) {', '#67e8f9'],
                ['  build(idea);', '#fde68a'],
                ['  share(idea);', '#86efac'],
                ['}', '#67e8f9'],
                ['console.log("ship it");', '#fca5a5'],
              ]
            : kind === 'code3'
              ? [
                  ['SELECT * FROM skills', '#67e8f9'],
                  ['WHERE curiosity = true;', '#fde68a'],
                  ['', ''],
                  ['JOIN team ON passion;', '#86efac'],
                  ['-- grow together', '#94a3b8'],
                ]
              : [
                  ['const future = await', '#67e8f9'],
                  ['  buildWithCSITAN();', '#fde68a'],
                  ['future.connect();', '#86efac'],
                  ['future.impact();', '#fca5a5'],
                  ['// learning never stops', '#94a3b8'],
                ];
    lines.forEach(([line, color], i) => {
      ctx.fillStyle = color;
      ctx.fillText(line, 38, 108 + i * 54);
    });
  });
}

// ---------------------------------------------------------------------------
// CAMPUS WORLD (0.00 - 3.45)
// ---------------------------------------------------------------------------
export function buildCampus() {
  const group = new THREE.Group();
  const sky = 'radial-gradient(ellipse at 50% 18%, #5fa8e8 0%, #97c9ef 30%, #ffd8a6 63%, #f4b27f 100%)';

  // ground
  group.add(mesh(box(40, 0.3, 40), M('#7fb467', { roughness: 0.95 }), 0, -0.16, -6));
  const pathMat = M('#ead8bd', { roughness: 0.9 });
  group.add(mesh(rbox(6.6, 0.11, 25, 0.05), pathMat, 0, 0.035, 4));
  group.add(mesh(rbox(8.4, 0.12, 6.2, 0.05), M('#f0dfc4', { roughness: 0.9 }), 0, 0.05, -4.6));
  for (const x of [-3.05, 3.05]) {
    group.add(mesh(box(0.22, 0.14, 24), M('#c9b291', { roughness: 0.9 }), x, 0.05, 4));
  }

  // main building
  const building = new THREE.Group();
  building.position.set(0, 0, -10.5);
  group.add(building);
  building.add(mesh(box(13.8, 7.4, 5.2), M('#f1dfc5', { roughness: 0.85 }), 0, 3.7, 0));
  building.add(mesh(box(14.4, 0.6, 5.6), M('#0f5c73', { roughness: 0.7 }), 0, 7.45, 0));
  building.add(mesh(box(5.2, 8.4, 1.2), M('#f8ead4', { roughness: 0.8 }), 0, 4.15, 2.55));
  building.add(mesh(box(5.7, 0.55, 1.5), M('#0d7490', { roughness: 0.65 }), 0, 8.55, 2.55));
  building.add(mesh(box(5.9, 0.5, 1.8), M('#c9a879', { roughness: 0.8 }), 0, 0.25, 2.7));
  building.add(mesh(box(6.6, 0.26, 2.4), M('#d8b98d', { roughness: 0.8 }), 0, 0.12, 3.4));

  // columns
  const colMat = M('#f7e9d6', { roughness: 0.8 });
  for (const x of [-2.35, 2.35]) {
    building.add(mesh(new THREE.CylinderGeometry(0.24, 0.28, 6.3, 16), colMat, x, 3.45, 3.35));
    building.add(mesh(rbox(0.72, 0.24, 0.72, 0.05), M('#e2c9a3', { roughness: 0.8 }), x, 6.68, 3.35));
    building.add(mesh(rbox(0.7, 0.22, 0.7, 0.05), M('#e2c9a3', { roughness: 0.8 }), x, 0.38, 3.35));
  }
  // door
  building.add(mesh(rbox(2.15, 3.1, 0.35, 0.15), M('#123f5c', { roughness: 0.55 }), 0, 1.88, 3.15));
  building.add(mesh(rbox(0.1, 2.4, 0.1, 0.03), M('#f6c453', { roughness: 0.4, emissive: '#f6c453', emissiveIntensity: 0.25 }), 0, 1.86, 3.36));
  for (const x of [-1.0, 1.0]) {
    building.add(mesh(rbox(0.68, 1.0, 0.08, 0.04), M('#a8dbef', { roughness: 0.3, emissive: '#8ed4f0', emissiveIntensity: 0.35 }), x, 2.15, 3.34));
  }

  // sign on the centre block
  const sign = makeBoardPlane(4.72, 1.56, texCampusSign());
  sign.position.set(0, 6.12, 3.17);
  building.add(sign);

  // side wing windows
  const winMat = M('#ffd88d', { roughness: 0.3, emissive: '#ffbf5a', emissiveIntensity: 0.7 });
  const winBlue = M('#8fd4ef', { roughness: 0.3, emissive: '#6cc5e8', emissiveIntensity: 0.55 });
  for (const side of [-1, 1]) {
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const x = side * (4.25 + col * 1.25);
        const y = 4.75 - row * 1.75;
        building.add(mesh(rbox(0.86, 1.16, 0.12, 0.06), (row + col) % 2 ? winBlue : winMat, x, y, 2.66));
        building.add(mesh(box(0.98, 0.1, 0.16), M('#b88f5d', { roughness: 0.8 }), x, y - 0.62, 2.68));
        building.add(mesh(box(0.08, 1.24, 0.16), M('#b88f5d', { roughness: 0.8 }), x, y, 2.69));
      }
    }
  }

  // trees (kept behind/outside the foreground community so nobody clips into a trunk)
  const trunkMat = M('#7b5131', { roughness: 0.95 });
  const leafMats = [M('#2f9e63', { roughness: 0.9 }), M('#47b877', { roughness: 0.9 }), M('#1f8455', { roughness: 0.9 })];
  const addTree = (x, z, s = 1) => {
    const t = new THREE.Group();
    t.position.set(x, 0, z);
    t.scale.setScalar(s);
    t.add(mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.0, 10), trunkMat, 0, 1.0, 0));
    t.add(mesh(rbox(1.6, 1.25, 1.5, 0.35, 4), leafMats[0], 0, 2.5, 0));
    t.add(mesh(rbox(1.2, 1.05, 1.2, 0.3, 4), leafMats[1], 0.2, 3.35, -0.05));
    t.add(mesh(rbox(0.95, 0.85, 0.9, 0.25, 4), leafMats[2], -0.25, 3.95, 0.05));
    group.add(t);
  };
  addTree(-5.5, -2.6, 1.12);
  addTree(5.55, -2.5, 1.05);
  addTree(-5.7, 2.7, 0.9);
  addTree(5.75, 3.1, 0.95);
  addTree(-6.6, -5.8, 1.2);
  addTree(6.7, -5.9, 1.15);

  // lamp posts + CSITAN "one community" banners (at the plaza edges, clear of cast)
  const bannerTex = texCampusBanner();
  const addLamp = (x, z) => {
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, z);
    lamp.add(mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.6, 10), M('#24354f', { roughness: 0.6, metalness: 0.3 }), 0, 2.3, 0));
    lamp.add(mesh(rbox(1.25, 0.09, 0.09, 0.03), M('#24354f', { roughness: 0.6 }), x < 0 ? 0.5 : -0.5, 4.55, 0));
    const bulb = mesh(new THREE.SphereGeometry(0.2, 16, 12), M('#fff2c2', { emissive: '#ffd166', emissiveIntensity: 1.8, roughness: 0.2 }), x < 0 ? 1.12 : -1.12, 4.38, 0);
    lamp.add(bulb);
    const banner = makeBoardPlane(0.86, 1.28, bannerTex, { doubleSide: true });
    banner.position.set(x < 0 ? 0.5 : -0.5, 3.35, 0.02);
    banner.rotation.y = x < 0 ? 0.1 : -0.1;
    lamp.add(banner);
    group.add(lamp);
  };
  addLamp(-5.0, -0.1);
  addLamp(5.0, 0.1);
  addLamp(-5.35, 5.2);
  addLamp(5.35, 5.3);

  // low plaza planters at the far corners
  for (const x of [-5.3, 5.3]) {
    group.add(mesh(rbox(1.7, 0.55, 1.7, 0.12), M('#d8c4a4', { roughness: 0.9 }), x, 0.28, -4.1));
    group.add(mesh(rbox(1.3, 0.5, 1.3, 0.22, 4), leafMats[1], x, 0.78, -4.1));
  }

  // Valley-wide campus markers: every campus is part of the same CSITAN community
  const districts = [
    ['KATHMANDU', -2.72],
    ['LALITPUR', -0.92],
    ['BHAKTAPUR', 0.9],
    ['KIRTIPUR', 2.74],
  ];
  districts.forEach(([label, x], i) => {
    const signGroup = new THREE.Group();
    signGroup.position.set(x, 0.11, -3.42);
    signGroup.add(mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.85, 8), M('#263b56', { roughness: 0.6, metalness: 0.25 }), 0, 1.42, 0));
    signGroup.add(mesh(rbox(0.5, 0.16, 0.5, 0.05), M('#d8c4a4', { roughness: 0.85 }), 0, 0.08, 0));
    const board = makeBoardPlane(1.46, 0.63, texDistrictSign(label, i % 2 ? '#67e8f9' : '#ffd166'), { doubleSide: true });
    board.position.set(0, 3.42, 0.05);
    board.rotation.y = -0.06 + (i - 1.5) * 0.025;
    signGroup.add(board);
    group.add(signGroup);
  });

  // community cast. Every standing character keeps centre-to-centre clearance;
  // diagonal pairings face each other without shoulder/arm intersections.
  const hero = addChar(group, HERO_LOOK, 0.0, 1.35, 0, { expr: 'neutral', phase: 0.4, scale: 1.05 });
  const cTeal = addChar(group, LOOKS.teal, -3.35, -0.85, 0.82, { expr: 'happy', phase: 1.2 });
  const cOrange = addChar(group, LOOKS.orange, -1.78, -0.25, -0.72, { expr: 'confident', phase: 2.1 });
  const cYellow = addChar(group, LOOKS.yellow, -1.88, -2.45, 0.12, { expr: 'happy', phase: 2.5, y: 0.11 });
  const cPurple = addChar(group, LOOKS.purple, 0.0, -2.62, -0.05, { expr: 'happy', phase: 3.1, y: 0.11, backpack: true });
  const cRed = addChar(group, LOOKS.red, 1.88, -2.45, -0.12, { expr: 'proud', phase: 0.9, y: 0.11 });
  const cPink = addChar(group, LOOKS.pink, 1.78, -0.25, 0.72, { expr: 'happy', phase: 4.2 });
  const cGreen = addChar(group, LOOKS.green, 3.35, -0.85, -0.82, { expr: 'confident', phase: 5.4 });
  const cSlate = addChar(group, LOOKS.slate, 2.85, -4.25, 0, { expr: 'neutral', phase: 3.8, y: 0.11 });

  // hero's phone (opening beat: joined BSc CSIT but unsure, no connections yet)
  const phoneProp = new THREE.Group();
  phoneProp.add(mesh(rbox(0.34, 0.62, 0.07, 0.07), M('#0f172a', { roughness: 0.35, metalness: 0.25 }), 0, 0, 0));
  const phoneTex = makeCanvasTex(256, 420, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#123a63');
    g.addColorStop(1, '#0c2138');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    centeredText(ctx, 'CSITAN', w / 2, 66, w - 50, 54, FONT_DISPLAY, '400', '#ffd166', { stroke: '#07172b', strokeWidth: 7 });
    centeredText(ctx, '0', w / 2, 184, w - 80, 132, FONT_DISPLAY, '400', '#ffffff');
    centeredText(ctx, 'CONNECTIONS', w / 2, 300, w - 34, 34, FONT_BODY, '900', '#9bd7ee');
    centeredText(ctx, 'NO EVENTS YET', w / 2, 362, w - 40, 30, FONT_BODY, '800', '#ffb4c8');
  });
  const phoneScreen = makeBoardPlane(0.29, 0.5, phoneTex);
  phoneScreen.position.set(0, 0, 0.038);
  phoneProp.add(phoneScreen);
  phoneProp.position.set(0.02, -0.94, 0.06);
  phoneProp.rotation.x = 1.16;
  hero.parts.armR.add(phoneProp);

  const pair = [
    [cTeal, cOrange],
    [cPink, cGreen],
  ];
  const trio = [cYellow, cPurple, cRed];
  const walkers = [cSlate];

  // lighting
  const hemi = new THREE.HemisphereLight(0xfff1d6, 0x5c8a54, 1.0);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd6a3, 2.4);
  sun.position.set(-7, 11, 9);
  sun.target.position.set(0, 1.2, -2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -11;
  sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 13;
  sun.shadow.camera.bottom = -4;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 35;
  sun.shadow.bias = -0.0005;
  group.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0x8bc6ff, 0.55);
  fill.position.set(7, 5, 8);
  group.add(fill);

  function update(t, camera) {
    // hero walks toward us, glued to a phone that still says 0 connections / no events yet
    const hp = smooth01(clamp01((t - 0.15) / 4.6));
    hero.root.position.set(0.0, 0, 1.08 + 0.78 * hp);
    hero.root.rotation.y = 0.02;
    hero.resetPose();
    hero.setExpression(t < 0.55 ? 'neutral' : t < 2.35 ? 'unsure' : t < 3.75 ? 'confused' : 'worried');
    walkPose(hero, t, { amp: 0.42, armAmp: 0.0, speed: 5.0 });
    hero.parts.armL.rotation.set(0.25 * Math.sin(t * 5.0), 0, -0.12);
    hero.parts.armR.rotation.set(-1.24 + 0.03 * Math.sin(t * 1.7), 0.2, -0.34);
    hero.parts.head.rotation.set(0.15 + 0.03 * Math.sin(t * 1.3), -0.12 + 0.08 * Math.sin(t * 0.7), 0.03 * Math.sin(t * 0.9));
    hero.rig.position.y = 0;

    // two friendly campus groups, angled toward each other with clear shoulder spacing
    pair.forEach(([a, b], i) => {
      idle(a, t, { energy: 0.65 });
      idle(b, t, { energy: 0.65 });
      talkPose(a, t + i * 0.8, { energy: 0.72 });
      talkPose(b, t + 1.25 + i * 0.6, { energy: 0.68 });
      a.rig.rotation.y = Math.sin(t * 1.9 + i) * 0.07;
      b.rig.rotation.y = -Math.sin(t * 1.7 + i * 0.7) * 0.07;
      a.rig.rotation.z = Math.sin(t * 1.4 + i) * 0.018;
      b.rig.rotation.z = -Math.sin(t * 1.5 + i * 0.6) * 0.018;
    });

    // the centre trio: different campuses, one community
    trio.forEach((ch, i) => {
      idle(ch, t, { energy: 0.55 });
      talkPose(ch, t * 0.94 + 0.7 + i * 1.05, { energy: i === 1 ? 0.62 : 0.55 });
      ch.rig.rotation.y = Math.sin(t * 1.7 + i * 1.3) * 0.06;
    });
    // keep the trio's chatter compact so raised forearms never reach a neighbour
    for (const ch of trio) {
      ch.parts.armR.rotation.x = Math.min(ch.parts.armR.rotation.x, -0.3);
      ch.parts.armR.rotation.z = Math.min(ch.parts.armR.rotation.z, 0.2);
    }

    // one student strolls across the plaza behind the trio
    walkers.forEach((w) => {
      const x = -4.8 + ((t * 0.62 + 0.4) % 9.6);
      w.root.position.set(x, 0.11, -4.25);
      w.root.rotation.y = Math.PI / 2;
      w.resetPose();
      walkPose(w, t, { amp: 0.55, armAmp: 0.45, speed: 6.0 });
      w.setExpression((Math.floor(t * 0.9) % 2) ? 'happy' : 'neutral');
    });

    // slow community push-in: all eight students and the valley-wide signs stay in frame
    const u = smooth01(t / 4.9);
    setCamera(
      camera,
      [lerp(-0.06, 0.06, u), lerp(3.0, 2.62, u), lerp(14.35, 13.85, u)],
      [lerp(0.0, 0.02, u), lerp(2.35, 2.12, u), lerp(-0.9, -0.45, u)],
      lerp(53, 52, u)
    );
  }

  return { group, sky, fog: new THREE.Fog(0xf3c69b, 20, 46), cameraRef: null, update };
}

// ---------------------------------------------------------------------------
// CLASSROOM WORLD (3.45 - 11.55, and left half of split)
// ---------------------------------------------------------------------------
export function buildClassroom() {
  const group = new THREE.Group();
  const sky = 'linear-gradient(180deg, #13294f 0%, #0b1730 100%)';

  // floor
  const floorTex = makeCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#d8c7ad';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#cbb796';
      ctx.fillRect(0, 0, w / 2, h / 2);
      ctx.fillRect(w / 2, h / 2, w / 2, h / 2);
      ctx.strokeStyle = 'rgba(80, 60, 40, 0.18)';
      ctx.lineWidth = 6;
      ctx.strokeRect(0, 0, w, h);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    },
    7,
    7
  );
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 });
  const floor = mesh(box(16, 0.2, 16), floorMat, 0, -0.1, -1.5);
  group.add(floor);

  // walls
  const wallCol = M('#f1e6d4', { roughness: 0.9 });
  const teal = M('#1f8a8a', { roughness: 0.8 });
  group.add(mesh(box(16, 8.4, 0.4), wallCol, 0, 4.2, -5.8));
  group.add(mesh(box(16, 1.3, 0.48), teal, 0, 0.65, -5.58));
  group.add(mesh(box(0.4, 8.4, 16), wallCol, -7.6, 4.2, -1.5));
  group.add(mesh(box(0.4, 8.4, 16), wallCol, 7.6, 4.2, -1.5));
  group.add(mesh(box(16, 0.3, 16), M('#e9dfcf', { roughness: 0.9 }), 0, 8.45, -1.5));

  // whiteboard
  const boardFrame = mesh(rbox(6.1, 3.0, 0.16, 0.08), M('#334155', { roughness: 0.6 }), -0.25, 4.2, -5.52);
  group.add(boardFrame);
  const board = makeBoardPlane(5.8, 2.74, texClassBoard());
  board.position.set(-0.25, 4.2, -5.42);
  group.add(board);
  const tray = mesh(rbox(5.2, 0.12, 0.24, 0.04), M('#cbd5e1', { roughness: 0.5 }), -0.25, 2.72, -5.32);
  group.add(tray);
  for (const [x, c] of [
    [-2.1, '#ef4444'],
    [-1.8, '#3b82f6'],
    [-1.5, '#22c55e'],
  ]) {
    group.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.28, 8), M(c), x, 2.78, -5.28));
  }

  // windows right of the board (visible edge in wide shots)
  const windowTex = makeCanvasTex(256, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9ed8ff');
    g.addColorStop(0.65, '#d9f0ff');
    g.addColorStop(1, '#ffe7b5');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.ellipse(75, 95, 70, 28, -0.3, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(190, 185, 85, 30, -0.3, 0, TAU);
    ctx.fill();
  });
  const addWindow = (x) => {
    group.add(mesh(rbox(1.7, 3.1, 0.16, 0.07), M('#f8fafc', { roughness: 0.6 }), x, 4.5, -5.54));
    const win = makeBoardPlane(1.42, 2.75, windowTex);
    win.position.set(x, 4.5, -5.43);
    group.add(win);
    group.add(mesh(box(0.08, 2.8, 0.08), M('#e2e8f0'), x, 4.5, -5.39));
    group.add(mesh(box(1.44, 0.08, 0.08), M('#e2e8f0'), x, 4.6, -5.39));
  };
  addWindow(3.32);
  addWindow(5.25);

  // poster
  const poster = makeBoardPlane(1.2, 1.7, texPoster());
  poster.position.set(-4.35, 4.45, -5.55);
  group.add(poster);
  group.add(mesh(rbox(1.34, 1.84, 0.08, 0.04), M('#d6b98a'), -4.35, 4.45, -5.62));

  // wall clock
  const clock = new THREE.Group();
  clock.position.set(0.0, 6.65, -5.55);
  clock.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 28), M('#1f2937', { roughness: 0.5 }), 0, 0, 0, 0, 0, 0, 0));
  clock.children[0].rotation.x = Math.PI / 2;
  clock.add(mesh(rbox(0.78, 0.78, 0.04, 0.2, 4), M('#f8fafc', { roughness: 0.4 }), 0, 0, 0.08));
  const hand1 = mesh(box(0.05, 0.27, 0.03), M('#1f2937'), 0, 0.11, 0.12);
  const hand2 = mesh(box(0.04, 0.2, 0.03), M('#ef4444'), 0.08, 0.02, 0.13);
  hand2.rotation.z = -1.02;
  clock.add(hand1, hand2);
  group.add(clock);

  // ceiling lights
  const lampMat = M('#fff8e7', { roughness: 0.2, emissive: '#ffe9b8', emissiveIntensity: 1.2 });
  for (const x of [-2.6, 2.6]) {
    group.add(mesh(box(0.06, 1.0, 0.06), M('#475569'), x, 7.8, -1.2));
    group.add(mesh(rbox(2.4, 0.16, 0.7, 0.06), lampMat, x, 7.25, -1.2));
  }

  // desks & laptops
  const deskTopMat = M('#e8d3ae', { roughness: 0.78 });
  const deskMetal = M('#334155', { roughness: 0.55, metalness: 0.25 });
  const chairMat = M('#1f7a8c', { roughness: 0.8 });
  const laptopBody = M('#334155', { roughness: 0.45, metalness: 0.35 });
  const laptopKinds = ['code', 'code2', 'code3', 'code4', 'hero'];
  const deskSpecs = [
    { x: -1.8, z: 0.42, kind: 'code2' },
    { x: 0, z: 0.58, kind: 'hero' },
    { x: 1.8, z: 0.42, kind: 'code' },
    { x: -2.15, z: -1.75, kind: 'code3' },
    { x: 2.15, z: -1.8, kind: 'code4' },
  ];

  const laptops = [];
  function addDesk(x, z, kind) {
    const d = new THREE.Group();
    d.position.set(x, 0, z);
    const top = mesh(rbox(1.1, 0.1, 0.72, 0.05), deskTopMat, 0, 0.86, 0.58);
    d.add(top);
    d.add(mesh(rbox(0.98, 0.44, 0.07, 0.04), M('#1a6f80', { roughness: 0.75 }), 0, 0.56, 0.9));
    for (const lx of [-0.46, 0.46]) {
      for (const lz of [0.32, 0.84]) {
        d.add(mesh(box(0.07, 0.82, 0.07), deskMetal, lx, 0.41, lz));
      }
    }
    // chair
    d.add(mesh(rbox(0.78, 0.1, 0.62, 0.05), chairMat, 0, 0.67, -0.1));
    d.add(mesh(rbox(0.78, 0.55, 0.1, 0.05), chairMat, 0, 0.98, -0.42));
    d.add(mesh(box(0.08, 0.62, 0.08), deskMetal, 0, 0.34, -0.38));

    // laptop
    const lap = new THREE.Group();
    lap.position.set(x === 0 ? 0.03 : 0, 0.92, 0.5);
    lap.rotation.y = (kind === 'hero' ? 0.04 : (x < 0 ? 1 : -1) * 0.07);
    lap.add(mesh(rbox(0.62, 0.035, 0.4, 0.025), laptopBody, 0, 0.0, 0.0));
    const lid = new THREE.Group();
    lid.position.set(0, 0.01, 0.15);
    lid.rotation.x = -0.18;
    lid.add(mesh(rbox(0.6, 0.4, 0.045, 0.03), laptopBody, 0, 0.19, 0));
    const screen = makeBoardPlane(0.52, 0.31, texLaptop(kind));
    screen.position.set(0, 0.2, 0.027);
    lid.add(screen);
    lap.add(lid);
    d.add(lap);
    laptops.push({ lap, lid, kind });
    group.add(d);
  }
  deskSpecs.forEach((s) => addDesk(s.x, s.z, s.kind));

  // characters
  const mk = (look, x, z, expr, phase, extra = {}) => addChar(group, look, x, z, 0, { seat: true, expr, phase, ...extra });
  const hero = mk(HERO_LOOK, 0, 0.58, 'unsure', 0.4, { scale: 1.02 });
  const leftMate = mk(LOOKS.teal, -1.8, 0.42, 'confident', 1.3);
  const rightMate = mk(LOOKS.orange, 1.8, 0.42, 'confident', 2.4);
  const backLeft = mk(LOOKS.purple, -2.15, -1.75, 'focused', 3.4, { scale: 0.96 });
  const backRight = mk(LOOKS.pink, 2.15, -1.8, 'happy', 4.6, { scale: 0.96 });
  const mates = [leftMate, rightMate, backLeft, backRight];

  // floating code holograms
  const holoMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.82, toneMapped: false, side: THREE.DoubleSide });
  const holoDefs = [
    { text: '</>', x: -1.8, y: 3.25, z: 0.62, color: '#67e8f9', scale: 0.7, phase: 0.2 },
    { text: '{ }', x: 1.8, y: 3.3, z: 0.62, color: '#fde047', scale: 0.64, phase: 1.7 },
    { text: '01', x: -2.15, y: 3.55, z: -1.3, color: '#f0abfc', scale: 0.55, phase: 2.9 },
    { text: '=>', x: 2.15, y: 3.5, z: -1.35, color: '#86efac', scale: 0.58, phase: 4.1 },
  ];
  const holos = holoDefs.map((h) => {
    const spr = makeTextSprite(h.text, { color: h.color, glow: h.color, fontSize: 150, border: '#0b1730', borderWidth: 16, scale: h.scale });
    spr.position.set(h.x, h.y, h.z);
    spr.userData.baseY = h.y;
    spr.userData.phase = h.phase;
    group.add(spr);
    return spr;
  });

  // hero question-mark sprites and idea spark
  const qMarks = [
    { text: '?', x: -0.72, y: 3.02, z: 0.92, color: '#fde047', scale: 0.52, phase: 0.0 },
    { text: '?', x: 0.78, y: 3.18, z: 0.86, color: '#67e8f9', scale: 0.46, phase: 1.6 },
    { text: '?', x: 0.32, y: 3.58, z: 0.72, color: '#fb7185', scale: 0.4, phase: 3.0 },
  ].map((q) => {
    const spr = makeTextSprite(q.text, { color: q.color, glow: q.color, fontSize: 180, border: '#17112b', borderWidth: 24, scale: q.scale });
    spr.position.set(q.x, q.y, q.z);
    spr.userData = q;
    group.add(spr);
    return spr;
  });
  const idea = makeTextSprite('!', { color: '#172554', bg: '#ffd166', border: '#fff7d6', fontSize: 230, scale: 0.62 });
  idea.position.set(0.58, 3.42, 0.95);
  group.add(idea);

  // lighting
  group.add(new THREE.HemisphereLight(0xfff3dd, 0x5a6782, 1.05));
  const sun = new THREE.DirectionalLight(0xffe0b5, 2.15);
  sun.position.set(4.2, 7.5, 5.3);
  sun.target.position.set(-0.2, 1.4, 0.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -5;
  sun.shadow.camera.right = 5;
  sun.shadow.camera.top = 7;
  sun.shadow.camera.bottom = -1;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 22;
  sun.shadow.bias = -0.0005;
  group.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0x93c5fd, 0.55);
  fill.position.set(-4, 4, 4);
  group.add(fill);
  const warmPoint = new THREE.PointLight(0xffd9a0, 20, 10, 2);
  warmPoint.position.set(0, 6.4, 1.5);
  group.add(warmPoint);

  function poseHeroBase(t) {
    idle(hero, t, { energy: 0.55 });
    hero.parts.head.rotation.x = 0.06 + 0.02 * Math.sin(t * 1.4);
  }

  function update(t, mode = 'S2', camera = null, forcedTime = null) {
    const time = forcedTime ?? t;
    // reset
    hero.setExpression('unsure');
    poseHeroBase(time);
    setArm(hero, 'L', 0, -0.08);
    setArm(hero, 'R', 0, 0.08);

    mates.forEach((m, i) => {
      idle(m, time, { energy: 0.55 });
    });

    // confident classmates chat and work
    talkPose(leftMate, time * 0.92, { energy: 0.85 });
    talkPose(rightMate, time * 0.85 + 0.7, { energy: 0.8 });
    leftMate.setExpression('confident');
    rightMate.setExpression('happy');
    leftMate.parts.head.rotation.x = 0.05;
    rightMate.parts.head.rotation.x = 0.05;
    // back row
    idle(backLeft, time, { energy: 0.5 });
    backLeft.parts.armR.rotation.x = -0.55 + 0.08 * Math.sin(time * 2 + 0.4);
    backLeft.parts.armR.rotation.z = 0.1;
    backLeft.parts.head.rotation.x = 0.08;
    backLeft.setExpression('focused');
    idle(backRight, time, { energy: 0.55 });
    backRight.setExpression('happy');
    backRight.parts.head.rotation.y = 0.12 * Math.sin(time * 1.2 + 0.8);
    backRight.parts.armL.rotation.x = -0.5;
    backRight.parts.armL.rotation.z = -0.12;

    // holograms bob
    holos.forEach((h, i) => {
      h.position.y = h.userData.baseY + Math.sin(time * 1.9 + h.userData.phase) * 0.07;
      h.material.rotation = Math.sin(time * 1.2 + i) * 0.06;
    });
    qMarks.forEach((q) => q.scale.setScalar(0.001));
    idea.scale.setScalar(0.001);

    if (mode === 'S2') {
      hero.setExpression(time < 6.2 ? 'unsure' : time < 7.4 ? 'confused' : 'worried');
      hero.parts.head.rotation.x = 0.1;
      hero.parts.head.rotation.y = 0.08 + 0.08 * Math.sin(time * 1.5);
      // hold his backpack strap, shoulders a little sunk
      hero.parts.armL.rotation.x = -0.35;
      hero.parts.armL.rotation.z = -0.02;
      hero.parts.armR.rotation.x = -0.35;
      hero.parts.armR.rotation.z = 0.02;
      const u = smooth01((time - 5.0) / 2.6);
      setCamera(camera, [lerp(0.12, 0.04, u), lerp(2.32, 2.18, u), lerp(9.45, 8.8, u)], [0, 1.82, 0.22], lerp(56, 54, u));
    } else if (mode === 'S3') {
      hero.setExpression(time > 7.8 ? 'worried' : 'confused');
      hero.parts.head.rotation.z = 0.1 * Math.sin((time - 5.45) * 0.75 + 0.4);
      hero.parts.head.rotation.x = 0.04;
      hero.parts.armR.rotation.x = -0.4 + 0.06 * Math.sin(time * 2.2);
      hero.parts.armR.rotation.z = 0.16;
      const u = smooth01((time - 5.45) / 4.05);
      setCamera(camera, [lerp(0.72, 0.34, u), lerp(2.08, 1.98, u), lerp(5.2, 4.6, u)], [0.04, 1.7, 0.35], lerp(47, 44, u));
      // question marks orbit and pop
      qMarks.forEach((q, i) => {
        const appear = clamp01((time - (6.45 + i * 0.28)) / 0.25);
        if (appear <= 0) return;
        const pop = easeOutBack(appear, 2.0);
        const bob = Math.sin(time * 2.6 + q.userData.phase) * 0.06;
        q.position.set(
          q.userData.x + Math.sin(time * 1.3 + i) * 0.07,
          q.userData.y + bob + (1 - appear) * -0.15,
          q.userData.z
        );
        const s = q.userData.scale * pop;
        q.scale.set(s, s, s);
        q.material.rotation = Math.sin(time * 1.8 + i) * 0.16;
      });
    } else if (mode === 'S4') {
      // 8.50-10.35: "I had ideas... but I kept doubting myself."
      // he starts to raise his hand with an idea, then lowers it; a classmate answers instead
      const raise = smooth01((time - 8.58) / 0.3) * (1 - smooth01((time - 9.12) / 0.34));
      hero.parts.armR.rotation.x = lerp(-0.2, -2.2, raise) + (1 - raise) * -0.18;
      hero.parts.armR.rotation.z = lerp(0.1, 0.36, raise);
      hero.parts.armR.rotation.y = 0;
      hero.parts.head.rotation.y = lerp(0.05, 0.2, raise) + 0.05 * Math.sin(time * 1.4);
      hero.setExpression(time < 9.06 ? 'determined' : time < 9.55 ? 'worried' : 'unsure');
      // classmate confidently answers while hero sinks back
      rightMate.setExpression('happy');
      rightMate.parts.armR.rotation.x = -2.4 + 0.12 * Math.sin(time * 4.4);
      rightMate.parts.armR.rotation.z = 0.38;
      rightMate.parts.head.rotation.z = 0.05 * Math.sin(time * 3);
      rightMate.parts.head.rotation.x = -0.04;
      leftMate.setExpression('proud');
      leftMate.parts.armR.rotation.x = -0.4;
      // "!" idea spark above hero, then fades as he lowers his hand
      const ideaIn = easeOutBack(clamp01((time - 8.72) / 0.26), 2.0);
      const ideaOut = 1 - smooth01((time - 9.28) / 0.32);
      const is = 0.62 * ideaIn * ideaOut;
      idea.scale.set(is, is, is);
      idea.position.set(0.58, 3.4 + 0.05 * Math.sin(time * 5), 0.95);
      const u = smooth01((time - 8.5) / 1.85);
      setCamera(camera, [lerp(0.56, 0.46, u), lerp(2.26, 2.14, u), lerp(8.95, 8.35, u)], [0.62, 1.85, 0.25], lerp(51, 49, u));
    } else if (mode === 'split') {
      // left half of the before/after shot
      const time2 = time + 200;
      hero.setExpression('unsure');
      hero.parts.head.rotation.x = 0.09;
      hero.parts.head.rotation.y = 0.06;
      hero.parts.armR.rotation.x = lerp(-0.2, -2.15, 0.35 + 0.08 * Math.sin(time * 1.4));
      hero.parts.armR.rotation.z = 0.32;
      leftMate.setExpression('confident');
      rightMate.setExpression('happy');
      talkPose(leftMate, time * 0.85, { energy: 0.7 });
      talkPose(rightMate, time * 0.82 + 0.4, { energy: 0.7 });
      holos.forEach((h, i) => {
        h.position.y = h.userData.baseY + Math.sin(time * 1.9 + h.userData.phase) * 0.07;
      });
      setCamera(camera, [0.0, 2.1, 9.6], [0.0, 1.95, 0.0], 48, 540 / 1920);
    }
  }

  return { group, sky, fog: null, cameraRef: null, update };
}

// ---------------------------------------------------------------------------
// Confetti helper
// ---------------------------------------------------------------------------
function makeConfetti(count, bounds, colors, seed = 1) {
  const local = (() => {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  })();
  const geo = new THREE.PlaneGeometry(0.12, 0.2);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, color: 0xffffff });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.frustumCulled = false;
  const pal = colors.map((c) => new THREE.Color(c));
  const data = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    inst.setColorAt(i, pal[Math.floor(local() * pal.length)]);
    data.push({
      x: lerp(bounds.x0, bounds.x1, local()),
      z: lerp(bounds.z0, bounds.z1, local()),
      offset: local() * bounds.range,
      speed: lerp(0.65, 1.4, local()),
      spinA: local() * TAU,
      spinB: lerp(-3.6, 3.6, local()),
      sway: lerp(0.05, 0.28, local()),
      phase: local() * TAU,
      size: lerp(0.65, 1.25, local()),
    });
  }
  inst.instanceColor.needsUpdate = true;
  dummy.scale.setScalar(0.001);
  dummy.updateMatrix();
  for (let i = 0; i < count; i++) inst.setMatrixAt(i, dummy.matrix);
  inst.instanceMatrix.needsUpdate = true;

  function update(t, active, amount = 1.0, originT = 0) {
    for (let i = 0; i < count; i++) {
      const p = data[i];
      if (!active) {
        dummy.position.set(0, -50, 0);
        dummy.scale.setScalar(0.001);
      } else {
        const elapsed = Math.max(0, t - originT);
        const fall = (elapsed * p.speed * 1.25 + p.offset) % bounds.range;
        const y = bounds.top - fall;
        dummy.position.set(
          p.x + Math.sin(elapsed * 1.8 + p.phase) * p.sway,
          y,
          p.z + Math.cos(elapsed * 1.25 + p.phase) * p.sway * 0.6
        );
        const fadeAtBottom = smooth01((y - bounds.bottom) / 0.9);
        const s = p.size * amount * fadeAtBottom;
        dummy.scale.set(s, s, s);
        dummy.rotation.set(elapsed * p.spinB + p.phase, elapsed * p.spinA, elapsed * p.spinB * 0.7);
      }
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  }
  return { mesh: inst, update };
}

const texPhoneGradient = () =>
  makeCanvasTex(360, 680, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#833ab4');
    g.addColorStop(0.5, '#fd1d1d');
    g.addColorStop(1, '#fcb045');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rr(ctx, 26, 34, w - 52, 96, 26);
    ctx.fill();
    centeredText(ctx, 'csitanofficial', w / 2, 82, w - 110, 34, FONT_BODY, '900', '#ffffff');
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    rr(ctx, 30, 168, w - 60, 440, 30);
    ctx.fill();
    centeredText(ctx, 'CSITAN', w / 2, 256, w - 120, 62, FONT_DISPLAY, '400', '#18244d');
    centeredText(ctx, 'EM FORM', w / 2, 360, w - 120, 56, FONT_DISPLAY, '400', '#e11d74');
    centeredText(ctx, 'IS OPEN', w / 2, 438, w - 120, 56, FONT_DISPLAY, '400', '#0e7490');
    ctx.fillStyle = '#ffd166';
    rr(ctx, 130, 505, 100, 16, 8);
    ctx.fill();
  });

const texMiniPost = () =>
  makeCanvasTex(520, 920, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    // header
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#833ab4');
    g.addColorStop(0.5, '#fd1d1d');
    g.addColorStop(1, '#fcb045');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(64, 62, 34, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    centeredText(ctx, 'C', 64, 60, 42, 46, FONT_DISPLAY, '400', '#ffffff');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#111827';
    ctx.font = `900 38px ${FONT_BODY}`;
    ctx.fillText('csitanofficial', 118, 48);
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.arc(407, 47, 14, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 20px ${FONT_BODY}`;
    ctx.fillText('✓', 397, 47);
    ctx.fillStyle = '#6b7280';
    ctx.font = `700 26px ${FONT_BODY}`;
    ctx.fillText('Sponsored', 118, 84);
    // gradient poster
    const pg = ctx.createLinearGradient(0, 124, w, 610);
    pg.addColorStop(0, '#1c0d57');
    pg.addColorStop(0.55, '#3b1d9e');
    pg.addColorStop(1, '#0d4e8a');
    ctx.fillStyle = pg;
    ctx.fillRect(0, 124, w, 486);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(70 + i * 92, 160 + (i % 2) * 380, 110, 0, TAU);
      ctx.fill();
    }
    centeredText(ctx, 'CSITAN', w / 2, 210, w - 100, 72, FONT_BODY, '900', '#ffd166');
    centeredText(ctx, 'EM FORM', w / 2, 305, w - 110, 104, FONT_DISPLAY, '400', '#ffffff', {
      stroke: '#160b40',
      strokeWidth: 14,
    });
    centeredText(ctx, 'IS OPEN', w / 2, 418, w - 150, 104, FONT_DISPLAY, '400', '#ffd166', {
      stroke: '#160b40',
      strokeWidth: 14,
    });
    ctx.fillStyle = '#67e8f9';
    rr(ctx, 96, 512, w - 192, 62, 31);
    ctx.fill();
    centeredText(ctx, 'EXECUTIVE MEMBER', w / 2, 543, w - 240, 34, FONT_BODY, '900', '#07233f');
    // icons row
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    const hx = 48;
    const hy = 662;
    ctx.moveTo(hx, hy + 16);
    ctx.bezierCurveTo(hx - 30, hy - 8, hx - 8, hy - 34, hx, hy - 14);
    ctx.bezierCurveTo(hx + 8, hy - 34, hx + 30, hy - 8, hx, hy + 16);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(102, 660, 20, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(146, 646);
    ctx.lineTo(206, 646);
    ctx.lineTo(186, 630);
    ctx.moveTo(206, 646);
    ctx.lineTo(186, 662);
    ctx.stroke();
    centeredText(ctx, '2,481 likes', 58, 722, 480, 30, FONT_BODY, '900', '#111827', { align: 'left' });
    ctx.textAlign = 'left';
    ctx.font = `800 28px ${FONT_BODY}`;
    ctx.fillStyle = '#111827';
    ctx.fillText('csitanofficial', 36, 774);
    ctx.fillStyle = '#374151';
    ctx.font = `700 28px ${FONT_BODY}`;
    ctx.fillText('EM Form is open! Apply now.', 274, 774);
    ctx.fillStyle = '#2563eb';
    ctx.font = `900 30px ${FONT_BODY}`;
    ctx.fillText('Apply for Executive Member →', 36, 832);
  });

// ---------------------------------------------------------------------------
// CORRIDOR WORLD (11.55 - 27.35)
// ---------------------------------------------------------------------------
export function buildCorridor() {
  const group = new THREE.Group();
  const sky = 'linear-gradient(180deg, #172b58 0%, #0b1530 100%)';

  // floor tiles
  const tileTex = makeCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#cdd7e3';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#8fa6bd';
      ctx.fillRect(0, 0, w / 2, h / 2);
      ctx.fillRect(w / 2, h / 2, w / 2, h / 2);
      ctx.strokeStyle = 'rgba(30, 45, 70, 0.28)';
      ctx.lineWidth = 6;
      ctx.strokeRect(0, 0, w, h);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    },
    8,
    7
  );
  group.add(mesh(box(16, 0.2, 14), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.82 }), 0, -0.1, 1.6));

  // back wall & side walls
  const wallMat = M('#e7ddcd', { roughness: 0.92 });
  const teal = M('#1b7788', { roughness: 0.8 });
  group.add(mesh(box(16, 9.4, 0.4), wallMat, 0, 4.7, -2.85));
  group.add(mesh(box(16, 1.55, 0.52), teal, 0, 0.775, -2.62));
  group.add(mesh(box(16, 0.22, 0.56), M('#f3c969', { roughness: 0.55 }), 0, 1.62, -2.62));
  group.add(mesh(box(0.4, 9.4, 14), wallMat, -8, 4.7, 1.5));
  group.add(mesh(box(0.4, 9.4, 14), wallMat, 8, 4.7, 1.5));
  group.add(mesh(box(16, 0.3, 14), M('#dce4ee', { roughness: 0.9 }), 0, 9.3, 1.5));

  // center wall poster & sign
  const poster = makeBoardPlane(1.62, 2.28, texPoster());
  poster.position.set(0, 4.25, -2.61);
  group.add(poster);
  group.add(mesh(rbox(1.8, 2.46, 0.08, 0.05), M('#cfae7c'), 0, 4.25, -2.69));
  const sign = makeBoardPlane(3.6, 1.05, texCampusSign());
  sign.position.set(0, 6.35, -2.6);
  group.add(sign);
  // hanging directional sign
  group.add(mesh(rbox(2.6, 0.46, 0.12, 0.06), M('#102a4c', { roughness: 0.6 }), 0, 7.75, -2.45));
  const dirTex = makeCanvasTex(760, 140, (ctx, w, h) => {
    ctx.fillStyle = '#102a4c';
    ctx.fillRect(0, 0, w, h);
    centeredText(ctx, 'CSIT BLOCK  •  LAB  →', w / 2, 72, w - 50, 62, FONT_BODY, '900', '#e2f4ff');
  });
  const dir = makeBoardPlane(2.55, 0.47, dirTex);
  dir.position.set(0, 7.75, -2.38);
  group.add(dir);

  // lockers
  const lockerCols = ['#1f6f8b', '#26839c', '#1b5c78', '#2d8fa3'];
  const lockerDark = M('#0f3b52', { roughness: 0.65, metalness: 0.15 });
  const lockerHandles = M('#e2e8f0', { roughness: 0.3, metalness: 0.5 });
  for (const side of [-1, 1]) {
    for (let col = 0; col < 4; col++) {
      const x = side * (1.75 + col * 0.62);
      group.add(mesh(rbox(0.56, 1.9, 0.3, 0.06), M(lockerCols[(col + (side > 0 ? 1 : 0)) % 4], { roughness: 0.6, metalness: 0.1 }), x, 2.62, -2.53));
      group.add(mesh(rbox(0.34, 0.07, 0.04, 0.02), lockerDark, x, 3.26, -2.36));
      group.add(mesh(rbox(0.34, 0.07, 0.04, 0.02), lockerDark, x, 3.12, -2.36));
      group.add(mesh(rbox(0.07, 0.24, 0.05, 0.02), lockerHandles, x + 0.17, 2.6, -2.35));
    }
    // lower cabinet row
    for (let col = 0; col < 4; col++) {
      const x = side * (1.75 + col * 0.62);
      group.add(mesh(rbox(0.56, 0.68, 0.3, 0.05), M('#245b76', { roughness: 0.65 }), x, 1.16, -2.53));
    }
  }

  // wall lights / plants / extra props
  const addPlanter = (x, z) => {
    group.add(mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.65, 14), M('#e8e2d6', { roughness: 0.8 }), x, 0.33, z));
    group.add(mesh(rbox(0.72, 0.66, 0.72, 0.22, 4), M('#3ba66d', { roughness: 0.9 }), x, 0.98, z));
    group.add(mesh(rbox(0.5, 0.5, 0.5, 0.16, 4), M('#2b8e5d', { roughness: 0.9 }), x + 0.12, 1.42, z - 0.05));
  };
  addPlanter(-4.15, -2.05);
  addPlanter(4.15, -2.05);

  // wall clock
  const clock = new THREE.Group();
  clock.position.set(0, 7.05, -2.58);
  clock.add(mesh(rbox(0.7, 0.7, 0.05, 0.18, 4), M('#f8fafc', { roughness: 0.4 }), 0, 0, 0));
  const cHand = mesh(box(0.05, 0.25, 0.03), M('#1f2937'), 0, 0.1, 0.05);
  clock.add(cHand);
  group.add(clock);

  // bench (widened so three seated friends keep a full shoulder gap)
  const benchMat = M('#2f5f96', { roughness: 0.78 });
  const benchDark = M('#1e3f66', { roughness: 0.8 });
  const benchWood = M('#b88755', { roughness: 0.8 });
  group.add(mesh(rbox(5.3, 0.22, 0.82, 0.1), benchMat, 0, 0.61, 0.0));
  group.add(mesh(rbox(5.3, 1.15, 0.2, 0.1), benchMat, 0, 1.3, -0.45));
  group.add(mesh(rbox(5.4, 0.12, 0.14, 0.05), benchWood, 0, 1.92, -0.45));
  group.add(mesh(rbox(5.5, 0.14, 0.9, 0.06), benchWood, 0, 0.48, 0.0));
  for (const x of [-2.42, 2.42]) {
    group.add(mesh(rbox(0.18, 0.56, 0.74, 0.05), benchDark, x, 0.27, 0.0));
    group.add(mesh(rbox(0.16, 0.3, 0.8, 0.06), benchWood, x, 1.02, 0.02));
    group.add(mesh(rbox(0.12, 0.66, 0.12, 0.04), benchWood, x, 0.86, -0.31));
  }
  // small rug
  group.add(mesh(rbox(7.6, 0.04, 3.5, 0.04), M('#334e80', { roughness: 0.95 }), 0, 0.025, 1.75));

  // characters: 1.80m centre spacing on the bench; standing friends stay clear at the ends
  const heroY = -0.16;
  const hero = addChar(group, HERO_LOOK, 0, -0.1, 0, { seat: true, seatY: heroY, expr: 'unsure', phase: 0.4, scale: 1.02 });
  const leftMate = addChar(group, LOOKS.teal, -1.8, -0.1, 0.22, { seat: true, seatY: heroY, expr: 'happy', phase: 1.4 });
  const rightMate = addChar(group, LOOKS.orange, 1.8, -0.1, -0.22, { seat: true, seatY: heroY, expr: 'confident', phase: 2.5 });
  const standL = addChar(group, LOOKS.purple, -2.42, -1.74, 0.52, { expr: 'happy', phase: 3.2 });
  const standR = addChar(group, LOOKS.pink, 2.42, -1.74, -0.52, { expr: 'confident', phase: 4.4 });

  // hero's phone
  const phone = new THREE.Group();
  phone.position.set(0.37, 1.49, 0.83);
  phone.rotation.set(-0.12, -0.16, -0.06);
  phone.add(mesh(rbox(0.36, 0.68, 0.065, 0.055), M('#0b1020', { roughness: 0.35, metalness: 0.25 }), 0, 0, 0));
  const phoneScreen = makeBoardPlane(0.30, 0.58, texPhoneGradient());
  phoneScreen.position.z = 0.036;
  phone.add(phoneScreen);
  hero.rig.add(phone);
  const phoneLight = new THREE.PointLight(0xffb347, 12, 4.5, 2);
  phoneLight.position.set(0.25, 1.55, 0.9);
  hero.rig.add(phoneLight);

  // confetti for the selected reveal
  const confetti = makeConfetti(
    120,
    { x0: -3.0, x1: 3.0, z0: -0.5, z1: 2.8, top: 5.8, bottom: 0.2, range: 5.6 },
    ['#ffd166', '#ff4fd8', '#3dd6ff', '#ffffff', '#ff8a3d'],
    77
  );
  group.add(confetti.mesh);

  // lighting
  const hemi = new THREE.HemisphereLight(0xb9d1ff, 0x1c2947, 0.95);
  group.add(hemi);
  const key = new THREE.DirectionalLight(0xc3d6ff, 1.75);
  key.position.set(-2.8, 6.5, 6.5);
  key.target.position.set(0, 1.2, -0.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -4.5;
  key.shadow.camera.right = 4.5;
  key.shadow.camera.top = 6;
  key.shadow.camera.bottom = -1;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 22;
  key.shadow.bias = -0.0005;
  group.add(key, key.target);
  const fill = new THREE.DirectionalLight(0x8fbcff, 0.42);
  fill.position.set(4, 4, 5);
  group.add(fill);
  const ceilingGlow = new THREE.PointLight(0xdbeafe, 18, 13, 2);
  ceilingGlow.position.set(0, 6.4, 1.8);
  group.add(ceilingGlow);
  const victoryLight = new THREE.PointLight(0xffc83d, 0, 9, 2);
  victoryLight.position.set(0, 3.4, 0.9);
  group.add(victoryLight);
  const doubtLight = new THREE.PointLight(0xff4f70, 0, 5, 2);
  doubtLight.position.set(-0.9, 2.55, 1.3);
  group.add(doubtLight);

  const coolKey = new THREE.Color('#b8ceff');
  const warmKey = new THREE.Color('#ffd6a0');
  const coolHemi = new THREE.Color('#b7ccff');
  const warmHemi = new THREE.Color('#ffe4bd');
  const tmpCol = new THREE.Color();

  function seatPose(ch, t) {
    // keep hips on the bench and legs forward
    ch.parts.legL.rotation.x = -Math.PI / 2;
    ch.parts.legR.rotation.x = -Math.PI / 2;
  }

  function holdPhonePose(ch, t, amount = 1) {
    ch.parts.armR.rotation.x = -1.16 + 0.03 * Math.sin(t * 1.6);
    ch.parts.armR.rotation.z = -0.25;
    ch.parts.armR.rotation.y = 0.04;
  }

  function update(t, shotId, camera) {
    // ---------- reset/base poses ----------
    hero.root.position.set(0, heroY, -0.10);
    hero.root.rotation.y = 0;
    hero.resetPose();
    seatPose(hero, t);
    setArm(hero, 'L', 0, -0.08);
    setArm(hero, 'R', -1.16, -0.25);
    hero.rig.rotation.set(0, 0, 0);
    hero.rig.position.set(0, 0, 0);
    setHead(hero, 0.08, 0, 0);
    hero.setExpression('unsure');

    leftMate.root.position.set(-1.8, heroY, -0.10);
    leftMate.root.rotation.y = 0.22;
    leftMate.resetPose();
    seatPose(leftMate, t);
    rightMate.root.position.set(1.8, heroY, -0.10);
    rightMate.root.rotation.y = -0.22;
    rightMate.resetPose();
    seatPose(rightMate, t);

    standL.root.position.set(-2.42, 0, -1.74);
    standR.root.position.set(2.42, 0, -1.74);
    standL.resetPose();
    standR.resetPose();

    // classmates are always animated, warm and lively (compact chatter, clear of neighbours)
    talkPose(leftMate, t * 0.7, { energy: 0.62 });
    talkPose(rightMate, t * 0.74 + 0.6, { energy: 0.62 });
    leftMate.parts.armL.rotation.x *= 0.4;
    rightMate.parts.armL.rotation.x *= 0.4;
    leftMate.parts.armR.rotation.z = Math.min(leftMate.parts.armR.rotation.z, 0.22);
    rightMate.parts.armR.rotation.z = Math.min(rightMate.parts.armR.rotation.z, 0.22);
    leftMate.setExpression('happy');
    rightMate.setExpression('confident');
    idle(standL, t, { energy: 0.55 });
    talkPose(standL, t * 0.56 + 1.2, { energy: 0.55 });
    standL.setExpression('happy');
    idle(standR, t, { energy: 0.55 });
    talkPose(standR, t * 0.58 + 2.1, { energy: 0.55 });
    standR.setExpression('confident');

    // ---------- default lighting ----------
    let keyColor = coolKey;
    let keyI = 1.65;
    let hemiColor = coolHemi;
    let hemiI = 0.9;
    let phoneI = 12;
    let doubtI = 0;
    let victoryI = 0;
    let ceilingI = 16;

    let confettiOn = false;
    let confettiAmount = 0;
    let confettiOrigin = 29.78;

    if (shotId === 3) {
      // 10.35-17.52 Instagram community post: cool corridor -> warm community glow
      const warm = smooth01((t - 11.70) / 2.3);
      const joy = smooth01((t - 15.25) / 0.7);
      keyColor = tmpCol.copy(coolKey).lerp(warmKey, warm);
      keyI = lerp(1.55, 2.08, warm);
      hemiColor = tmpCol.copy(coolHemi).lerp(warmHemi, warm);
      hemiI = lerp(0.85, 0.98, warm);
      phoneI = lerp(12, 34, warm) + 4 * joy;
      ceilingI = 16;
      holdPhonePose(hero, t);
      hero.parts.head.rotation.x = 0.18 - 0.06 * warm;
      hero.parts.head.rotation.y = -0.10;
      hero.parts.head.rotation.z = 0.03 * Math.sin(t * 1.1);
      if (t < 11.82) hero.setExpression('unsure');
      else if (t < 13.35) hero.setExpression('amazed');
      else if (t < 15.25) hero.setExpression('happy');
      else hero.setExpression('excited');
      hero.rig.position.y = 0.02 + Math.sin(t * 5.2) * 0.012 + 0.035 * joy * Math.abs(Math.sin((t - 15.25) * 6.0));
      const u = smooth01((t - 10.55) / 6.6);
      setCamera(camera, [lerp(0.05, -0.02, u), lerp(2.1, 2.02, u), lerp(6.3, 5.78, u)], [0.0, 1.62, -0.2], lerp(56, 54, u));
    } else if (shotId === 4) {
      // 17.52-20.30 self doubt close-up: "My brain said you? No skills. They'll reject you."
      keyColor = new THREE.Color('#95a9ff');
      keyI = 1.42;
      hemiColor = new THREE.Color('#a5b8ff');
      hemiI = 0.7;
      phoneI = 10;
      doubtI = 6.5 + 2 * Math.sin(t * 4.2);
      ceilingI = 10;
      holdPhonePose(hero, t, 0.7);
      hero.parts.head.rotation.x = 0.07;
      hero.parts.head.rotation.y = 0.02 + 0.045 * Math.sin(t * 1.9);
      hero.parts.head.rotation.z = 0.035 * Math.sin(t * 2.3 + 0.5);
      hero.rig.rotation.z = 0.012 * Math.sin(t * 1.7);
      hero.setExpression(t < 18.70 ? 'worried' : 'scared');
      hero.rig.position.x = 0.012 * Math.sin(t * 17);
      const u = smooth01((t - 17.52) / 2.6);
      setCamera(camera, [lerp(0.11, 0.02, u), lerp(2.1, 2.07, u), lerp(3.45, 3.16, u)], [0.0, 2.08, -0.1], lerp(36, 35, u));
    } else if (shotId === 5) {
      // 20.30-22.27 the risk: "But what's the worst that could happen? Rejection?" -> resolve
      const brave = smooth01((t - 20.55) / 1.05);
      keyColor = tmpCol.copy(new THREE.Color('#b4c3ff')).lerp(warmKey, brave);
      keyI = lerp(1.42, 2.1, brave);
      hemiColor = tmpCol.copy(new THREE.Color('#b4c3ff')).lerp(warmHemi, brave);
      hemiI = lerp(0.72, 0.96, brave);
      phoneI = lerp(10, 32, brave);
      doubtI = lerp(6, 0, brave);
      ceilingI = lerp(9, 16, brave);
      holdPhonePose(hero, t);
      setHead(hero, lerp(0.08, -0.02, brave), -0.03, 0);
      hero.parts.armL.rotation.x = lerp(-0.1, -0.88, brave);
      hero.parts.armL.rotation.z = -0.22;
      hero.parts.head.rotation.z = 0.015 * Math.sin(t * 1.5);
      hero.setExpression(t < 20.78 ? 'worried' : t < 21.42 ? 'determined' : 'confident');
      const u = smooth01((t - 20.3) / 1.95);
      setCamera(camera, [lerp(0.08, 0.02, u), lerp(2.08, 2.05, u), lerp(3.25, 2.9, u)], [0.0, 2.1, -0.1], lerp(35.5, 35, u));
    } else if (shotId === 6) {
      // 22.27-25.02 filling the form: "So I filled it. Closed my eyes. And hit submit."
      keyColor = warmKey;
      keyI = 2.05;
      hemiColor = warmHemi;
      hemiI = 0.96;
      phoneI = 30;
      ceilingI = 16;
      holdPhonePose(hero, t);
      const typing = (t > 22.46 && t < 22.98) || (t > 24.22 && t < 24.54);
      hero.parts.armR.rotation.x = -1.12 + (typing ? 0.055 * Math.sin((t - 22) * 48) : 0);
      setHead(hero, 0.05, -0.04, 0);
      hero.parts.armL.rotation.x = -0.52;
      hero.parts.armL.rotation.z = -0.14;
      if (t < 23.0) hero.setExpression('determined');
      else if (t < 24.22) hero.setExpression('eyesClosed');
      else if (t < 24.56) hero.setExpression('determined');
      else hero.setExpression('eyesClosed');
      hero.rig.position.y = Math.sin(t * 2.0) * 0.012;
      if (t > 24.55) hero.rig.position.y += 0.025 * smooth01((t - 24.55) / 0.08);
      const u = smooth01((t - 22.27) / 2.7);
      setCamera(camera, [lerp(0.08, 0.02, u), lerp(2.05, 2.01, u), lerp(3.55, 3.25, u)], [0.0, 2.03, -0.1], lerp(38, 36, u));
    } else if (shotId === 7) {
      // 25.02-27.28 incoming interview call: "A day later... I got a call for an interview."
      const notice = smooth01((t - 26.12) / 0.26);
      const ringGlow = 0.85 + 0.15 * Math.sin(t * 15.5);
      keyColor = tmpCol.copy(coolKey).lerp(warmKey, 0.35 + 0.45 * notice);
      keyI = lerp(1.55, 2.12, notice);
      hemiColor = tmpCol.copy(coolHemi).lerp(warmHemi, 0.3 + 0.4 * notice);
      hemiI = lerp(0.84, 0.98, notice);
      phoneI = lerp(16, 38, notice) * (0.84 + 0.16 * ringGlow);
      doubtI = 0;
      ceilingI = 17;
      holdPhonePose(hero, t);
      hero.parts.armR.rotation.x = lerp(-1.16, -1.28, notice) + 0.035 * Math.sin(t * 13.5) * (1 - notice);
      hero.parts.armL.rotation.x = lerp(-0.15, -0.62, smooth01((t - 26.55) / 0.28));
      hero.parts.armL.rotation.z = -0.18;
      setHead(hero, lerp(0.2, -0.02, notice), lerp(-0.12, 0.03, notice), 0.03 * Math.sin(t * 1.4));
      if (t < 25.38) hero.setExpression('neutral');
      else if (t < 26.12) hero.setExpression('unsure');
      else if (t < 26.56) hero.setExpression('amazed');
      else hero.setExpression('happy');
      hero.rig.position.y = 0.01 + 0.03 * notice * Math.abs(Math.sin((t - 26.12) * 7.2));
      doubtI = 2.0 * (1 - notice);
      const u = smooth01((t - 25.02) / 2.25);
      setCamera(camera, [lerp(0.14, 0.03, u), lerp(2.07, 2.0, u), lerp(4.55, 4.12, u)], [0.0, 1.98, -0.1], lerp(43, 41, u));
    } else if (shotId === 9) {
      // 29.02-31.15: "One week later..." -> SELECTED as EM (burst at 29.78)
      const burst = 29.78;
      const after = t >= burst;
      const b = smooth01((t - burst) / 0.4);
      const pend = smooth01((t - 29.02) / 0.32);
      if (!after) {
        keyColor = new THREE.Color('#9db4ff');
        keyI = lerp(1.1, 1.55, pend);
        hemiColor = new THREE.Color('#a9bfff');
        hemiI = lerp(0.62, 0.8, pend);
        phoneI = 16;
        ceilingI = lerp(8, 12, pend);
        doubtI = 1.8;
        holdPhonePose(hero, t, 0.65);
        hero.parts.armR.rotation.x = -1.0;
        hero.parts.armL.rotation.x = -0.2;
        hero.parts.armL.rotation.z = -0.14;
        setHead(hero, 0.08, 0, 0.01 * Math.sin(t * 1.8));
        hero.setExpression(t < 29.2 ? 'honest' : 'eyesClosed');
        hero.rig.position.y = 0.015 * Math.sin(t * 2.6);
        // friends quietly wait with him
        leftMate.setExpression('neutral');
        rightMate.setExpression('neutral');
        talkPose(leftMate, t * 0.4, { energy: 0.3 });
        talkPose(rightMate, t * 0.42 + 0.6, { energy: 0.3 });
      } else {
        keyColor = tmpCol.copy(new THREE.Color('#ffc84a'));
        hemiColor = new THREE.Color('#ffe7c2');
        keyI = lerp(0.7, 2.62, b);
        hemiI = lerp(0.5, 1.03, b);
        phoneI = 32;
        ceilingI = 20;
        victoryI = 28 * b;
        doubtI = 0;
        confettiOn = true;
        confettiAmount = 1;
        confettiOrigin = burst;
        // jump up from the bench
        const jt = t - burst;
        const jump = 0.5 * Math.abs(Math.sin(jt * 5.8)) * Math.exp(-jt * 0.68);
        hero.root.position.y = heroY + jump;
        hero.setExpression(jt < 0.4 ? 'amazed' : 'happy');
        hero.parts.armL.rotation.x = 0;
        // arms shoot almost straight up (narrow V) so neighbours never clip at 1.80m spacing
        hero.parts.armL.rotation.x = 0.03;
        hero.parts.armR.rotation.x = 0.03;
        hero.parts.armL.rotation.z = -3.03 + 0.04 * Math.sin(jt * 8);
        hero.parts.armR.rotation.z = 3.03 - 0.04 * Math.sin(jt * 8);
        setHead(hero, -0.08, 0.04 * Math.sin(jt * 4), 0.05 * Math.sin(jt * 5));

        // friends cheer with him
        const bounce = 0.12 * Math.abs(Math.sin(jt * 6.2 + 0.6));
        leftMate.root.position.y = heroY + bounce;
        rightMate.root.position.y = heroY + bounce * 0.8;
        leftMate.setExpression('excited');
        rightMate.setExpression('excited');
        leftMate.parts.armL.rotation.set(0.03, 0, -3.03 + 0.035 * Math.sin(jt * 9));
        leftMate.parts.armR.rotation.set(0.03, 0, 3.03 + 0.035 * Math.sin(jt * 8 + 1));
        rightMate.parts.armL.rotation.set(0.03, 0, -3.03 + 0.035 * Math.sin(jt * 8 + 0.8));
        rightMate.parts.armR.rotation.set(0.03, 0, 3.03 + 0.035 * Math.sin(jt * 9 + 2));
        leftMate.parts.head.rotation.set(-0.05, 0, 0.04 * Math.sin(jt * 5));
        rightMate.parts.head.rotation.set(-0.05, 0, -0.04 * Math.sin(jt * 5 + 1));

        // standing friends at the ends jump and cheer without touching the seated row
        standL.setExpression('excited');
        standR.setExpression('excited');
        standL.parts.armL.rotation.set(0.03, 0, -3.03);
        standL.parts.armR.rotation.set(0.03, 0, 3.03);
        standR.parts.armL.rotation.set(0.03, 0, -3.03);
        standR.parts.armR.rotation.set(0.03, 0, 3.03);
        standL.root.position.y = 0.14 * Math.abs(Math.sin(jt * 5.5 + 1.2));
        standR.root.position.y = 0.12 * Math.abs(Math.sin(jt * 6 + 0.3));
        standL.rig.rotation.z = 0.04 * Math.sin(jt * 6.5);
        standR.rig.rotation.z = -0.04 * Math.sin(jt * 6.5 + 0.6);
      }
      const u = smooth01((t - 29.02) / 2.0);
      setCamera(camera, [0.0, lerp(2.66, 2.55, u), lerp(8.85, 8.58, u)], [0.0, lerp(2.62, 2.5, u), -0.12], lerp(56, 55, u));
    }

    // apply lighting
    key.color.copy(keyColor);
    key.intensity = keyI;
    hemi.color.copy(hemiColor);
    hemi.intensity = hemiI;
    phoneLight.intensity = phoneI;
    doubtLight.intensity = doubtI;
    victoryLight.intensity = victoryI;
    ceilingGlow.intensity = ceilingI;
    // subtle pulse on the phone glow
    phoneLight.intensity *= 0.93 + 0.07 * Math.sin(t * 3.2);

    confetti.update(t, confettiOn, confettiAmount, confettiOrigin);
  }

  return { group, sky, fog: null, cameraRef: null, update };
}

// ---------------------------------------------------------------------------
// PLANNING ROOM WORLD (growth shot 1: 27.35 - 29.55)
// ---------------------------------------------------------------------------
export function buildPlanning() {
  const group = new THREE.Group();
  const sky = 'linear-gradient(180deg, #102a45 0%, #081324 100%)';

  // floor
  const floorTex = makeCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#caa677';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#b99263';
      for (let i = 0; i < 4; i++) ctx.fillRect(0, i * 128 + 62, w, 5);
      ctx.fillStyle = 'rgba(70, 45, 20, 0.2)';
      ctx.fillRect(0, 0, 6, h);
      ctx.fillRect(250, 0, 6, h);
    },
    6,
    6
  );
  group.add(mesh(box(15, 0.2, 15), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.86 }), 0, -0.1, 0.2));

  // back wall
  group.add(mesh(box(15, 9, 0.4), M('#12344f', { roughness: 0.9 }), 0, 4.5, -3.35));
  group.add(mesh(box(15, 1.25, 0.5), M('#0a2338', { roughness: 0.8 }), 0, 0.62, -3.16));
  group.add(mesh(box(15, 0.15, 0.54), M('#f3c969', { roughness: 0.5 }), 0, 1.26, -3.15));
  group.add(mesh(box(0.4, 9, 15), M('#0f2b45', { roughness: 0.9 }), -7.6, 4.5, 0.2));
  group.add(mesh(box(0.4, 9, 15), M('#0f2b45', { roughness: 0.9 }), 7.6, 4.5, 0.2));

  // big planning board
  group.add(mesh(rbox(5.2, 3.34, 0.18, 0.08), M('#cbd5e1', { roughness: 0.5 }), 0, 4.42, -3.08));
  const board = makeBoardPlane(4.95, 3.1, texPlanBoard());
  board.position.set(0, 4.42, -2.97);
  group.add(board);
  group.add(mesh(rbox(4.7, 0.12, 0.26, 0.04), M('#e2e8f0'), 0, 2.78, -2.88));

  // side vertical banners
  const sideTex = makeCanvasTex(300, 900, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0f4c81');
    g.addColorStop(1, '#0b7f95');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillRect(0, h - 24, w, 24);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 110px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#061a33';
    ctx.lineWidth = 12;
    ['CSITAN'].forEach((t) => {
      ctx.strokeText(t, 0, -80);
      ctx.fillText(t, 0, -80);
    });
    ctx.font = `900 54px ${FONT_BODY}`;
    ctx.fillStyle = '#67e8f9';
    ctx.fillText('BUILD', 0, 90);
    ctx.fillStyle = '#ffd166';
    ctx.fillText('CONNECT', 0, 170);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('IMPACT', 0, 250);
    ctx.restore();
  });
  for (const x of [-3.6, 3.6]) {
    const b = makeBoardPlane(1.15, 3.3, sideTex);
    b.position.set(x, 4.3, -3.1);
    group.add(b);
  }

  // hanging lamps
  const lampMat = M('#fff1c2', { roughness: 0.25, emissive: '#ffd88a', emissiveIntensity: 1.15 });
  for (const x of [-2.2, 1.8]) {
    group.add(mesh(box(0.05, 1.15, 0.05), M('#334155'), x, 7.6, -0.4));
    group.add(mesh(new THREE.ConeGeometry(0.46, 0.5, 20, 1, true), M('#24354f', { roughness: 0.5, metalness: 0.2 }), x, 6.95, -0.4));
    group.add(mesh(new THREE.SphereGeometry(0.17, 14, 10), lampMat, x, 6.8, -0.4));
  }

  // table & props (right side; widened for two teammates with a 1.80m shoulder gap)
  const table = new THREE.Group();
  table.position.set(1.25, 0, 0.12);
  const topMat = M('#e5cda6', { roughness: 0.7 });
  table.add(mesh(rbox(3.68, 0.14, 1.05, 0.09), topMat, 0, 1.04, 0));
  table.add(mesh(rbox(3.4, 0.16, 0.08, 0.03), M('#b88f5d', { roughness: 0.7 }), 0, 0.93, 0.49));
  for (const x of [-1.55, 1.55]) {
    table.add(mesh(rbox(0.14, 1.0, 0.72, 0.05), M('#8a6b47', { roughness: 0.8 }), x, 0.5, 0));
  }
  // laptop on table (in front of the left teammate)
  const lap = new THREE.Group();
  lap.position.set(-0.78, 1.12, -0.08);
  lap.rotation.y = 0.14;
  lap.add(mesh(rbox(0.78, 0.045, 0.5, 0.03), M('#334155', { roughness: 0.45, metalness: 0.3 }), 0, 0.02, 0));
  const lapLid = new THREE.Group();
  lapLid.position.set(0, 0.04, -0.21);
  lapLid.rotation.x = 0.25;
  lapLid.add(mesh(rbox(0.76, 0.5, 0.05, 0.03), M('#334155', { roughness: 0.45, metalness: 0.3 }), 0, 0.24, 0));
  const lapScreen = makeBoardPlane(0.66, 0.4, texLaptop('code2'));
  lapScreen.position.set(0, 0.24, 0.031);
  lapLid.add(lapScreen);
  lap.add(lapLid);
  table.add(lap);
  // papers, sticky notes, mugs
  for (const [x, z, c, ry] of [
    [-1.5, 0.16, '#fff9e8', 0.15],
    [-1.2, -0.14, '#ffe58a', -0.2],
    [-0.2, 0.12, '#bae6fd', 0.35],
    [0.65, -0.08, '#fbcfe8', -0.15],
    [1.22, 0.16, '#fff9e8', 0.08],
  ]) {
    const paper = mesh(box(0.36, 0.025, 0.28), M(c, { roughness: 0.85 }), x, 1.135, z);
    paper.rotation.y = ry;
    table.add(paper);
  }
  for (const [x, z, c] of [
    [-1.18, 0.3, '#f8fafc'],
    [1.38, -0.18, '#fb7185'],
  ]) {
    table.add(mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.2, 14), M(c, { roughness: 0.5 }), x, 1.23, z));
    table.add(mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 14, Math.PI), M(c, { roughness: 0.5 }), x + 0.1, 1.26, z));
  }
  // clipboard/tablet resting on the table between the teammates
  const clipboard = new THREE.Group();
  clipboard.position.set(0.25, 1.17, 0.1);
  clipboard.rotation.set(-Math.PI / 2 + 0.12, 0.1, 0.38);
  clipboard.add(mesh(rbox(0.5, 0.68, 0.05, 0.04), M('#c08457', { roughness: 0.7 }), 0, 0, 0));
  clipboard.add(mesh(rbox(0.41, 0.52, 0.035, 0.02), M('#f8fafc', { roughness: 0.8 }), 0, 0.01, 0.035));
  for (let i = 0; i < 4; i++) clipboard.add(mesh(box(0.28, 0.025, 0.01), M('#64748b'), 0, 0.16 - i * 0.09, 0.057));
  table.add(clipboard);
  group.add(table);

  // floor rug
  group.add(mesh(rbox(6.0, 0.045, 3.6, 0.04), M('#1d4066', { roughness: 0.95 }), 0.2, 0.03, 1.45));

  // characters: presenter left, two teammates seated behind the table (1.80m apart)
  const hero = addChar(group, HERO_LOOK, -1.98, 0.72, 0.52, { expr: 'confident', phase: 0.3, scale: 1.03 });
  const mateTeal = addChar(group, LOOKS.teal, 0.35, -0.62, 0.08, { seat: true, seatY: -0.16, expr: 'focused', phase: 1.1 });
  const mateOrange = addChar(group, LOOKS.orange, 2.15, -0.62, -0.08, { seat: true, seatY: -0.16, expr: 'confident', phase: 2.3 });
  const matePurple = addChar(group, LOOKS.purple, 2.15, -2.6, 0, { expr: 'happy', phase: 3.5 });
  matePurple.visible = false; // not used in the compact three-person planning beat

  // lighting
  group.add(new THREE.HemisphereLight(0xffedd2, 0x2a3a5c, 0.9));
  const key = new THREE.DirectionalLight(0xffdfad, 2.1);
  key.position.set(2.4, 7.3, 6.0);
  key.target.position.set(0, 1.5, -0.3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -5;
  key.shadow.camera.right = 5;
  key.shadow.camera.top = 7;
  key.shadow.camera.bottom = -1;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 25;
  key.shadow.bias = -0.0005;
  group.add(key, key.target);
  const fill = new THREE.DirectionalLight(0x6dd8ff, 0.55);
  fill.position.set(-5, 4, 3);
  group.add(fill);
  const cyan = new THREE.PointLight(0x3dd6ff, 35, 10, 2);
  cyan.position.set(-3.1, 4.8, -1.2);
  group.add(cyan);
  const pink = new THREE.PointLight(0xff5dc8, 24, 9, 2);
  pink.position.set(3.0, 4.4, -0.8);
  group.add(pink);

  function update(t, camera) {
    const p = t - 31.15;

    // hero presents the plan from the left, pointing at the board
    hero.root.position.set(-1.98, 0, 0.72);
    hero.root.rotation.y = 0.48 + 0.04 * Math.sin(t * 1.5);
    hero.resetPose();
    idle(hero, t, { energy: 0.6 });
    hero.rig.position.y = 0.015 + 0.025 * Math.abs(Math.sin(t * 5.0));
    hero.parts.armR.rotation.x = -2.15 + 0.1 * Math.sin(t * 4.8);
    hero.parts.armR.rotation.z = 0.28 + 0.07 * Math.sin(t * 3.9);
    hero.parts.armL.rotation.x = -0.5 + 0.1 * Math.sin(t * 4.2);
    hero.parts.armL.rotation.z = -0.22;
    hero.parts.head.rotation.x = -0.05 + 0.025 * Math.sin(t * 2.1);
    hero.parts.head.rotation.y = -0.28 + 0.08 * Math.sin(t * 2.0);
    hero.setExpression(p < 0.95 ? 'confident' : 'happy');

    // teal teammate types up the plan, clear of both hero and neighbour
    idle(mateTeal, t, { energy: 0.25 });
    mateTeal.parts.armL.rotation.x = -0.9 + 0.07 * Math.sin(t * 9.2);
    mateTeal.parts.armL.rotation.z = -0.08;
    mateTeal.parts.armR.rotation.x = -0.9 + 0.07 * Math.sin(t * 9.2 + 2.1);
    mateTeal.parts.armR.rotation.z = 0.08;
    mateTeal.parts.head.rotation.x = 0.12;
    mateTeal.parts.head.rotation.y = -0.08 + 0.05 * Math.sin(t * 2.2);
    mateTeal.parts.head.rotation.z = 0.02 * Math.sin(t * 2.7);
    mateTeal.setExpression('focused');

    // orange teammate reviews notes / joins the plan
    idle(mateOrange, t, { energy: 0.25 });
    mateOrange.parts.armL.rotation.x = -0.86 + 0.06 * Math.sin(t * 8.4 + 1.0);
    mateOrange.parts.armL.rotation.z = -0.06;
    mateOrange.parts.armR.rotation.x = -0.86 + 0.06 * Math.sin(t * 8.4 + 2.8);
    mateOrange.parts.armR.rotation.z = 0.06;
    mateOrange.parts.head.rotation.x = 0.1 + 0.03 * Math.sin(t * 3.1);
    mateOrange.parts.head.rotation.y = -0.1 + 0.06 * Math.sin(t * 2.0 + 0.6);
    mateOrange.setExpression(p < 1.1 ? 'confident' : 'happy');

    // camera: gentle push-in that keeps presenter, table and planning board in frame
    const u = smooth01(p / 1.85);
    setCamera(
      camera,
      [lerp(0.22, 0.12, u), lerp(2.55, 2.44, u), lerp(11.6, 11.0, u)],
      [lerp(0.3, 0.25, u), lerp(2.02, 1.96, u), -0.4],
      lerp(53, 52, u)
    );
  }

  return { group, sky, fog: null, cameraRef: null, update };
}

// ---------------------------------------------------------------------------
// EVENT HALL WORLD (growth shots 2-4, split right, CTA)
// ---------------------------------------------------------------------------
function texSideNeon(title, sub, top, bottom, accent) {
  return makeCanvasTex(300, 1000, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `400 92px ${FONT_DISPLAY}`;
    ctx.strokeStyle = 'rgba(10,8,40,0.9)';
    ctx.lineWidth = 12;
    ctx.fillStyle = '#ffffff';
    for (const [txt, y] of title) {
      ctx.strokeText(txt, 0, y - h / 2 + 500);
      ctx.fillText(txt, 0, y - h / 2 + 500);
    }
    ctx.font = `900 44px ${FONT_BODY}`;
    ctx.fillStyle = accent;
    for (const [txt, y] of sub) {
      ctx.fillText(txt, 0, y - h / 2 + 500);
    }
    ctx.restore();
  });
}

function texSplitPoster() {
  return makeCanvasTex(720, 1024, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#301878');
    g.addColorStop(0.48, '#1a2a7a');
    g.addColorStop(1, '#0b446c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(360, 330, 20, 360, 330, 420);
    glow.addColorStop(0, 'rgba(255, 79, 216, 0.42)');
    glow.addColorStop(0.55, 'rgba(126, 232, 250, 0.16)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    rr(ctx, 22, 22, w - 44, h - 44, 44);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 14;
    ctx.stroke();
    rr(ctx, 42, 42, w - 84, h - 84, 34);
    ctx.strokeStyle = 'rgba(126, 232, 250, 0.55)';
    ctx.lineWidth = 4;
    ctx.stroke();

    rr(ctx, 150, 64, 420, 70, 35);
    ctx.fillStyle = 'rgba(7, 12, 48, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(196, 99, 8, 0, Math.PI * 2);
    ctx.fill();
    centeredText(ctx, 'CSITAN PRESENTS', 386, 101, 320, 34, FONT_BODY, '900', '#ffd166');

    centeredText(ctx, 'ONE', w / 2, 258, 500, 176, FONT_DISPLAY, '400', '#ffffff', {
      stroke: '#24104f',
      strokeWidth: 16,
    });
    centeredText(ctx, 'COMMUNITY', w / 2, 404, 600, 152, FONT_DISPLAY, '400', '#ffd166', {
      stroke: '#5a2500',
      strokeWidth: 18,
    });

    // divider with a little star
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(190, 504);
    ctx.lineTo(318, 504);
    ctx.moveTo(402, 504);
    ctx.lineTo(530, 504);
    ctx.stroke();
    ctx.fillStyle = '#7fe7ff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const r = i % 2 === 0 ? 17 : 7;
      const px = 360 + Math.cos(a) * r;
      const py = 504 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    centeredText(ctx, 'FROM CAMPUSES ACROSS', w / 2, 556, 590, 38, FONT_BODY, '900', '#8fe9ff');
    centeredText(ctx, 'KATHMANDU VALLEY', w / 2, 618, 600, 66, FONT_DISPLAY, '400', '#ffffff', {
      stroke: '#0b2b55',
      strokeWidth: 12,
    });
    centeredText(ctx, 'KTM  •  LALITPUR  •  BHAKTAPUR  •  KIRTIPUR', w / 2, 674, 590, 28, FONT_BODY, '900', '#ffe4a8');

    rr(ctx, 78, 720, 564, 98, 49);
    const bg = ctx.createLinearGradient(78, 720, 642, 818);
    bg.addColorStop(0, '#fff0ad');
    bg.addColorStop(0.5, '#ffc247');
    bg.addColorStop(1, '#ff8a4c');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.lineWidth = 6;
    ctx.stroke();
    centeredText(ctx, 'EM FORM OPEN', 320, 772, 390, 58, FONT_DISPLAY, '400', '#281028');
    ctx.fillStyle = '#281028';
    ctx.font = `900 68px ${FONT_BODY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('→', 556, 766);

    centeredText(ctx, 'YOUR STORY.  YOUR SHOT.', w / 2, 884, 520, 34, FONT_BODY, '900', '#7fe7ff');
    centeredText(ctx, 'APPLY SCARED.', w / 2, 942, 440, 48, FONT_DISPLAY, '400', '#ffd166');
  });
}

function makeCrowdPerson(look, phase) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  const hoodie = M(look.hoodie, { roughness: 0.85 });
  const hoodieDark = M(look.hoodieDark, { roughness: 0.9 });
  const skin = M(look.skin, { roughness: 0.78 });
  const hair = M(look.hair, { roughness: 0.92 });
  const torso = mesh(rbox(0.96, 1.46, 0.52, 0.1), hoodie, 0, 0.93, 0);
  const hood = mesh(rbox(0.64, 0.24, 0.34, 0.08), hoodieDark, 0, 1.58, 0.26);
  const head = mesh(rbox(0.74, 0.74, 0.7, 0.12, 4), skin, 0, 2.08, 0.02);
  const hairCap = mesh(rbox(0.8, 0.26, 0.77, 0.1), hair, 0, 0.29, -0.02);
  head.add(hairCap);
  rig.add(torso, hood, head);
  const armL = new THREE.Group();
  armL.position.set(-0.62, 1.56, 0);
  const armR = new THREE.Group();
  armR.position.set(0.62, 1.56, 0);
  for (const arm of [armL, armR]) {
    arm.add(mesh(rbox(0.32, 0.84, 0.36, 0.075), hoodie, 0, -0.38, 0));
    arm.add(mesh(rbox(0.28, 0.22, 0.3, 0.07), skin, 0, -0.84, 0));
    rig.add(arm);
  }
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return { root, rig, armL, armR, head, phase };
}

export function buildEvent() {
  const group = new THREE.Group();
  const sky = 'radial-gradient(ellipse at 50% 28%, #3a1c92 0%, #1c0e55 34%, #090622 72%, #050416 100%)';

  // floor & aisle
  group.add(mesh(box(19, 0.2, 23), M('#141033', { roughness: 0.55, metalness: 0.1 }), 0, -0.1, 0.4));
  const aisle = mesh(rbox(4.4, 0.035, 14.5, 0.03), M('#241b62', { roughness: 0.5 }), 0, 0.018, 2.4);
  aisle.receiveShadow = true;
  group.add(aisle);
  for (const x of [-2.22, 2.22]) {
    group.add(mesh(box(0.07, 0.045, 14.2), M('#ff4fd8', { emissive: '#ff4fd8', emissiveIntensity: 1.7, roughness: 0.4 }), x, 0.04, 2.4));
  }

  // stage
  group.add(mesh(rbox(12.4, 0.65, 5.25, 0.09), M('#211858', { roughness: 0.55 }), 0, 0.325, -4.92));
  group.add(mesh(rbox(12.5, 0.62, 0.2, 0.06), M('#130d3e', { roughness: 0.5 }), 0, 0.31, -2.36));
  group.add(mesh(box(12.0, 0.07, 0.07), M('#ffd166', { emissive: '#ffd166', emissiveIntensity: 1.7, roughness: 0.3 }), 0, 0.65, -2.29));
  group.add(mesh(box(12.0, 0.045, 0.045), M('#3dd6ff', { emissive: '#3dd6ff', emissiveIntensity: 1.6, roughness: 0.3 }), 0, 0.12, -2.24));

  // backdrop
  group.add(mesh(box(17, 9.8, 0.5), M('#0b0829', { roughness: 0.85 }), 0, 4.9, -7.75));
  group.add(mesh(box(3.2, 9.8, 0.55), M('#241056', { roughness: 0.85 }), -7.0, 4.9, -7.7));
  group.add(mesh(box(3.2, 9.8, 0.55), M('#241056', { roughness: 0.85 }), 7.0, 4.9, -7.7));
  group.add(mesh(rbox(7.85, 4.85, 0.2, 0.12), M('#07051c', { roughness: 0.4, metalness: 0.35 }), 0, 4.93, -7.4));
  group.add(mesh(box(7.5, 0.08, 0.1), M('#ff4fd8', { emissive: '#ff4fd8', emissiveIntensity: 1.8 }), 0, 7.38, -7.25));
  group.add(mesh(box(7.5, 0.08, 0.1), M('#3dd6ff', { emissive: '#3dd6ff', emissiveIntensity: 1.8 }), 0, 2.48, -7.25));
  const screen = makeBoardPlane(7.25, 4.25, texEventScreen());
  screen.position.set(0, 4.93, -7.26);
  group.add(screen);

  // portrait-friendly poster used only in the narrow split-screen half on the right
  const splitPoster = makeBoardPlane(3.25, 4.62, texSplitPoster());
  splitPoster.position.set(0, 4.66, -6.9);
  group.add(splitPoster);

  // side LED ribbons
  const sideLeft = texSideNeon(
    [
      ['BUILD', 255],
      ['SKILLS', 390],
    ],
    [
      ['LEARN', 560],
      ['TOGETHER', 640],
    ],
    '#2c0b6e',
    '#0e2c7a',
    '#67e8f9'
  );
  const sideRight = texSideNeon(
    [
      ['MAKE', 255],
      ['IMPACT', 390],
    ],
    [
      ['CONNECT', 560],
      ['WITH CSITAN', 640],
    ],
    '#4b0c69',
    '#0b5b7e',
    '#ffd166'
  );
  const ribbonL = makeBoardPlane(1.28, 4.35, sideLeft);
  ribbonL.position.set(-4.97, 4.1, -7.28);
  ribbonL.rotation.y = 0.13;
  group.add(ribbonL);
  const ribbonR = makeBoardPlane(1.28, 4.35, sideRight);
  ribbonR.position.set(4.97, 4.1, -7.28);
  ribbonR.rotation.y = -0.13;
  group.add(ribbonR);

  // truss and lighting fixtures
  const metal = M('#3a3f5c', { roughness: 0.45, metalness: 0.55 });
  group.add(mesh(box(13.2, 0.16, 0.16), metal, 0, 7.42, -5.75));
  group.add(mesh(box(0.16, 7.6, 0.16), metal, -6.5, 3.7, -5.75));
  group.add(mesh(box(0.16, 7.6, 0.16), metal, 6.5, 3.7, -5.75));
  const fixtures = [
    [-4.6, '#ff4fd8', -1.7],
    [-2.6, '#ffd166', -1.0],
    [-0.8, '#3dd6ff', 0.0],
    [1.2, '#ff4fd8', 0.8],
    [3.0, '#ffd166', 1.4],
    [4.8, '#3dd6ff', 2.0],
  ];
  const fixtureGlass = (color) => M(color, { emissive: color, emissiveIntensity: 2.0, roughness: 0.3 });
  for (const [x, color] of fixtures) {
    const can = mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.38, 12), M('#15172b', { roughness: 0.4, metalness: 0.5 }), x, 7.16, -5.65);
    can.rotation.x = -0.55;
    group.add(can);
    group.add(mesh(new THREE.SphereGeometry(0.11, 10, 8), fixtureGlass(color), x, 7.03, -5.48));
  }

  // fake volumetric beams
  function addBeam(source, target, color, radius = 1.55, opacity = 0.075) {
    const s = new THREE.Vector3(...source);
    const tg = new THREE.Vector3(...target);
    const dir = s.clone().sub(tg);
    const len = dir.length();
    const geo = new THREE.ConeGeometry(radius, len, 24, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const cone = new THREE.Mesh(geo, mat);
    cone.position.copy(s).add(tg).multiplyScalar(0.5);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    cone.renderOrder = 2;
    return cone;
  }
  group.add(addBeam([-4.4, 7.1, -5.5], [-1.5, 0.65, -3.2], '#ff4fd8', 1.7, 0.06));
  group.add(addBeam([0.0, 7.1, -5.5], [0.0, 0.65, -3.1], '#ffd166', 1.85, 0.055));
  group.add(addBeam([4.4, 7.1, -5.5], [1.5, 0.65, -3.2], '#3dd6ff', 1.7, 0.06));

  // speaker stacks
  function addSpeaker(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.add(mesh(rbox(1.15, 1.45, 0.95, 0.08), M('#0b0b1d', { roughness: 0.55 }), 0, 0.92, 0));
    g.add(mesh(rbox(1.3, 0.72, 1.05, 0.08), M('#101126', { roughness: 0.55 }), 0, 2.02, 0));
    for (const [y, s] of [[0.84, 0.1], [2.02, 0.16]]) {
      const ring = mesh(new THREE.TorusGeometry(s, 0.045, 8, 24), M('#3dd6ff', { emissive: '#3dd6ff', emissiveIntensity: 1.4, roughness: 0.3 }), 0, y, 0.5);
      g.add(ring);
      const cone = mesh(new THREE.CylinderGeometry(s * 0.62, s * 0.25, 0.08, 20), M('#1f2440', { roughness: 0.5 }), 0, y, 0.48);
      cone.rotation.x = Math.PI / 2;
      g.add(cone);
    }
    group.add(g);
  }
  addSpeaker(-4.1, -4.65);
  addSpeaker(4.1, -4.65);

  // small stage monitor wedges
  for (const x of [-2.55, 2.55]) {
    const wedge = mesh(rbox(0.72, 0.32, 0.5, 0.08), M('#11132a', { roughness: 0.5 }), x, 0.82, -2.6);
    wedge.rotation.x = -0.18;
    group.add(wedge);
  }

  // CSITAN podium on the stage wing (kept clear of the five-person cast)
  const podium = new THREE.Group();
  podium.position.set(-5.55, 0.65, -4.35);
  podium.add(mesh(rbox(0.9, 1.18, 0.64, 0.08), M('#14335e', { roughness: 0.55 }), 0, 0.59, 0));
  podium.add(mesh(rbox(1.04, 0.1, 0.78, 0.05), M('#f1c45a', { roughness: 0.45 }), 0, 1.21, 0));
  const podTex = makeCanvasTex(360, 200, (ctx, w, h) => {
    ctx.fillStyle = '#14335e';
    ctx.fillRect(0, 0, w, h);
    centeredText(ctx, 'CSITAN', w / 2, h / 2, w - 40, 100, FONT_DISPLAY, '400', '#ffd166', { stroke: '#08182e', strokeWidth: 10 });
  });
  const podSign = makeBoardPlane(0.74, 0.42, podTex);
  podSign.position.set(0, 0.62, 0.33);
  podium.add(podSign);
  group.add(podium);

  // main stage cast: 1.80m minimum centre spacing across all five, even with arms raised
  const hero = addChar(group, HERO_LOOK, 0, 0.65, 0, { expr: 'confident', phase: 0.2, scale: 1.03 });
  const leftMate = addChar(group, LOOKS.teal, -1.80, 0.65, 0, { expr: 'happy', phase: 1.3, y: 0.65 });
  const rightMate = addChar(group, LOOKS.orange, 1.80, 0.65, 0, { expr: 'excited', phase: 2.4, y: 0.65 });
  const outerL = addChar(group, LOOKS.purple, -3.60, 0.65, 0, { expr: 'happy', phase: 3.5, y: 0.65 });
  const outerR = addChar(group, LOOKS.green, 3.60, 0.65, 0, { expr: 'excited', phase: 4.6, y: 0.65 });
  const stageCast = [hero, leftMate, rightMate, outerL, outerR];

  // hero props: microphone, laptop, phone
  const micProp = new THREE.Group();
  micProp.position.set(0.15, 2.06, 0.48);
  micProp.rotation.z = -0.28;
  micProp.add(mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 10), M('#1f2937', { roughness: 0.45, metalness: 0.45 }), 0, -0.12, 0));
  micProp.add(mesh(new THREE.SphereGeometry(0.11, 14, 10), M('#cbd5e1', { roughness: 0.35, metalness: 0.55 }), 0, 0.12, 0));
  hero.rig.add(micProp);

  const laptopProp = new THREE.Group();
  laptopProp.position.set(0.02, 1.27, 0.58);
  laptopProp.rotation.set(-0.33, 0.0, 0.0);
  laptopProp.add(mesh(rbox(0.76, 0.05, 0.48, 0.035), M('#334155', { roughness: 0.45, metalness: 0.3 }), 0, 0, 0));
  const lapLid = new THREE.Group();
  lapLid.position.set(0, 0.02, -0.19);
  lapLid.rotation.x = 0.22;
  lapLid.add(mesh(rbox(0.72, 0.48, 0.05, 0.035), M('#334155', { roughness: 0.45, metalness: 0.3 }), 0, 0.23, 0));
  const lapScreen = makeBoardPlane(0.6, 0.37, texLaptop('code2'));
  lapScreen.position.set(0, 0.23, 0.03);
  lapLid.add(lapScreen);
  laptopProp.add(lapLid);
  hero.rig.add(laptopProp);

  const eventPhone = new THREE.Group();
  eventPhone.position.set(0.33, 1.52, 1.0);
  eventPhone.rotation.set(-0.1, -0.17, -0.045);
  eventPhone.scale.setScalar(1.5);
  eventPhone.add(mesh(rbox(0.56, 1.02, 0.075, 0.075), M('#090c1c', { roughness: 0.32, metalness: 0.35 }), 0, 0, 0));
  const postScreen = makeBoardPlane(0.49, 0.9, texMiniPost());
  postScreen.position.z = 0.042;
  eventPhone.add(postScreen);
  hero.rig.add(eventPhone);

  // audience (simple back-view blocky crowd)
  const audienceGroup = new THREE.Group();
  group.add(audienceGroup);
  const crowdLooks = [LOOKS.teal, LOOKS.orange, LOOKS.purple, LOOKS.pink, LOOKS.green, LOOKS.red, LOOKS.yellow, LOOKS.slate];
  const crowd = [];
  // audience: 4 rows x 5, every seat >=1.95m apart so shoulders and raised arms never collide
  const rows = [
    { z: -1.25, xs: [-4.00, -2.00, 0, 2.00, 4.00] },
    { z: 0.10, xs: [-4.30, -2.15, 0, 2.15, 4.30] },
    { z: 1.45, xs: [-4.40, -2.20, 0, 2.20, 4.40] },
    { z: 2.80, xs: [-3.95, -1.975, 0, 1.975, 3.95] },
  ];
  let ci = 0;
  for (let ri = 0; ri < rows.length; ri++) {
    for (let xi = 0; xi < rows[ri].xs.length; xi++) {
      const look = crowdLooks[ci % crowdLooks.length];
      const p = makeCrowdPerson(look, ri * 0.37 + xi * 0.21);
      const s = 0.9 + ((ci * 37) % 13) * 0.015;
      p.root.scale.setScalar(s);
      p.root.position.set(rows[ri].xs[xi], 0, rows[ri].z);
      p.root.rotation.y = Math.PI + (xi % 2 === 0 ? 0.05 : -0.04);
      p.baseY = 0;
      p.cheer = (ci * 17) % 3 === 0 ? 1 : 0;
      p.clap = (ci * 13) % 4 === 0 ? 1 : 0;
      audienceGroup.add(p.root);
      crowd.push(p);
      ci++;
    }
  }

  // confetti
  const confetti = makeConfetti(
    115,
    { x0: -4.7, x1: 4.7, z0: -5.2, z1: 3.0, top: 8.9, bottom: 0.5, range: 8.4 },
    ['#ffd166', '#ff4fd8', '#3dd6ff', '#ffffff', '#ff8a3d', '#8b5cf6'],
    123
  );
  group.add(confetti.mesh);

  // lighting
  const hemi = new THREE.HemisphereLight(0xa794ff, 0x100a28, 0.85);
  group.add(hemi);
  const key = new THREE.DirectionalLight(0xffe2b0, 2.25);
  key.position.set(1.8, 8.4, 5.6);
  key.target.position.set(0, 1.8, -3.8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -5;
  key.shadow.camera.right = 5;
  key.shadow.camera.top = 7;
  key.shadow.camera.bottom = -1;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 28;
  key.shadow.bias = -0.0005;
  group.add(key, key.target);
  const magenta = new THREE.PointLight(0xff4fd8, 80, 16, 2);
  magenta.position.set(-4.4, 5.4, -4.1);
  group.add(magenta);
  const cyan = new THREE.PointLight(0x3dd6ff, 80, 16, 2);
  cyan.position.set(4.4, 5.2, -3.9);
  group.add(cyan);
  const gold = new THREE.PointLight(0xffc83d, 38, 13, 2);
  gold.position.set(0, 6.3, -2.7);
  group.add(gold);
  const frontFill = new THREE.PointLight(0xc4b5fd, 22, 10, 2);
  frontFill.position.set(0, 3.4, 2.5);
  group.add(frontFill);

  const RAISE = 3.03; // arms overhead in a narrow V: 1.80m spacing stays collision-free

  function cheerPose(ch, t, energy = 1, offset = 0) {
    const bounce = 0.07 * Math.abs(Math.sin(t * 6.6 + offset)) * energy;
    ch.root.position.y = 0.65 + bounce;
    ch.rig.rotation.z = 0.03 * Math.sin(t * 3.3 + offset) * energy;
    ch.parts.armL.rotation.set(0.04, 0, -RAISE + 0.025 * Math.sin(t * 8.2 + offset));
    ch.parts.armR.rotation.set(0.04, 0, RAISE + 0.025 * Math.sin(t * 8.2 + offset + 1.1));
    ch.parts.head.rotation.set(-0.05, 0.08 * Math.sin(t * 2.2 + offset), 0.035 * Math.sin(t * 4.1 + offset));
    ch.rig.position.y = 0;
  }

  function clapPose(ch, t, offset = 0) {
    const speed = 8.6;
    const a = Math.sin(t * speed + offset);
    ch.root.position.y = 0.65 + 0.04 * Math.abs(a);
    // hands clap in front of the chest; z stays within +/-0.24rad so elbows never touch a neighbour
    ch.parts.armL.rotation.set(-1.25, 0, -0.13 + 0.11 * a);
    ch.parts.armR.rotation.set(-1.25, 0, 0.13 - 0.11 * a);
    ch.parts.head.rotation.set(0.02, 0.05 * Math.sin(t * 1.8 + offset), 0.025 * Math.sin(t * 4.3 + offset));
    ch.rig.rotation.z = 0.02 * Math.sin(t * 3.1 + offset);
    ch.rig.position.y = 0;
  }

  function update(t, mode, camera) {
    // defaults: five cast members on the stage with at least 1.80m centre spacing
    hero.root.position.set(0, 0.65, -3.55);
    hero.root.rotation.y = 0;
    leftMate.root.position.set(-1.8, 0.65, -3.96);
    rightMate.root.position.set(1.8, 0.65, -3.96);
    outerL.root.position.set(-3.6, 0.65, -4.58);
    outerR.root.position.set(3.6, 0.65, -4.58);
    leftMate.root.rotation.y = 0.05;
    rightMate.root.rotation.y = -0.05;
    outerL.root.rotation.y = 0.08;
    outerR.root.rotation.y = -0.08;
    for (const ch of stageCast) {
      ch.visible = true;
      ch.resetPose();
      ch.rig.position.y = 0;
      ch.rig.rotation.set(0, 0, 0);
      ch.root.position.y = 0.65;
      ch.visible = mode !== 'split' || ch === hero;
      ch.setExpression('happy');
    }
    audienceGroup.visible = mode === 'wide';
    micProp.visible = mode === 'wide' || mode === 'split';
    laptopProp.visible = mode === 'skills';
    eventPhone.visible = mode === 'cta';
    screen.visible = mode !== 'split';
    splitPoster.visible = mode === 'split';
    ribbonL.visible = mode !== 'split';
    ribbonR.visible = mode !== 'split';

    let camPos = [0, 2.5, 6.0];
    let camTarget = [0, 2.6, -3.7];
    let fov = 46;
    let confettiAmt = 0.88;

    if (mode === 'wide') {
      // ----- 33.00-33.95 event wide: the community shows up -----
      const start = 33.0;
      const end = 33.95;
      const u = smooth01((t - start) / (end - start));
      hero.root.position.set(0, 0.65, -3.55);
      leftMate.root.position.set(-1.8, 0.65, -3.96);
      rightMate.root.position.set(1.8, 0.65, -3.96);
      outerL.root.position.set(-3.6, 0.65, -4.58);
      outerR.root.position.set(3.6, 0.65, -4.58);

      // hero speaks into the mic and gestures forward to the crowd (no lateral arm swing)
      hero.parts.armR.rotation.set(-2.05 + 0.08 * Math.sin(t * 4.5), 0, -0.02 + 0.03 * Math.sin(t * 3.4));
      hero.parts.armL.rotation.set(-1.28 + 0.12 * Math.sin(t * 4.0), 0, -0.08);
      hero.parts.head.rotation.set(-0.06, 0.14 * Math.sin(t * 1.8), 0.03 * Math.sin(t * 2.6));
      hero.rig.position.y = 0.025 + 0.025 * Math.abs(Math.sin(t * 5.2));
      hero.rig.rotation.z = 0.02 * Math.sin(t * 2.6);
      hero.setExpression('excited');

      cheerPose(leftMate, t, 0.85, 0.4);
      cheerPose(rightMate, t, 0.85, 1.7);
      cheerPose(outerL, t, 0.8, 2.6);
      cheerPose(outerR, t, 0.8, 3.4);
      leftMate.setExpression('happy');
      rightMate.setExpression('excited');
      outerL.setExpression('excited');
      outerR.setExpression('happy');

      // audience bobbing, cheering and clapping, spaced clear of each other
      crowd.forEach((p, i) => {
        const localT = t - start;
        const base = Math.abs(Math.sin(localT * (4.6 + (i % 3) * 0.35) + p.phase));
        p.root.position.y = base * 0.1 * (p.cheer ? 1.2 : 0.55);
        if (p.cheer) {
          p.armL.rotation.set(0.04, 0, -3.02 + 0.03 * Math.sin(localT * 7.5 + p.phase));
          p.armR.rotation.set(0.04, 0, 3.02 + 0.03 * Math.sin(localT * 7.5 + p.phase + 1.2));
          p.head.rotation.z = 0.07 * Math.sin(localT * 4.2 + p.phase);
        } else if (p.clap) {
          const c = Math.sin(localT * 8.4 + p.phase);
          p.armL.rotation.set(-1.2, 0, -0.13 + 0.11 * c);
          p.armR.rotation.set(-1.2, 0, 0.13 - 0.11 * c);
          p.head.rotation.z = 0.04 * Math.sin(localT * 2.6 + p.phase);
        } else {
          p.armL.rotation.set(0, 0, -0.1 - 0.05 * Math.sin(localT * 3.1 + p.phase));
          p.armR.rotation.set(0, 0, 0.1 + 0.05 * Math.sin(localT * 3.1 + p.phase + 0.8));
          p.head.rotation.z = 0.05 * Math.sin(localT * 2.2 + p.phase);
        }
      });

      camPos = [lerp(0.05, 0.0, u), lerp(4.95, 4.6, u), lerp(13.6, 12.92, u)];
      camTarget = [0, lerp(3.12, 2.98, u), lerp(-4.1, -4.15, u)];
      fov = lerp(55, 54, u);
      confettiAmt = 0.78;
    } else if (mode === 'team') {
      // ----- 33.95-34.65 connection / high-five: hands meet at the exact midpoint -----
      const start = 33.95;
      const u = smooth01((t - start) / 0.7);
      hero.root.position.set(0, 0.65, -3.68);
      rightMate.root.position.set(1.78, 0.65, -3.68);
      leftMate.root.position.set(-1.8, 0.65, -3.98);
      outerL.root.position.set(-3.6, 0.65, -4.58);
      outerR.root.position.set(3.6, 0.65, -4.58);
      hero.root.rotation.y = 0;
      rightMate.root.rotation.y = 0;
      leftMate.root.rotation.y = 0;
      outerL.root.rotation.y = 0;
      outerR.root.rotation.y = 0;

      const hi = smooth01((t - start) / 0.15);
      const recoil = smooth01((t - start - 0.35) / 0.26);
      // midpoint x = 0.89: hero armR at z=+2.84 and mate armL at z=-2.84 meet cleanly
      hero.parts.armR.rotation.set(0.14, 0, lerp(0.07, 2.84, hi) + 0.16 * recoil);
      hero.parts.armL.rotation.set(-0.2, 0, lerp(-0.1, -RAISE, recoil * 0.95));
      hero.parts.head.rotation.set(-0.03, 0.26 - 0.12 * recoil, 0.03);
      hero.setExpression('excited');
      hero.rig.position.y = 0.03 + 0.055 * Math.max(0, Math.sin((t - start) * 8.2)) * (1 - recoil * 0.45);

      rightMate.parts.armL.rotation.set(0.14, 0, lerp(-0.07, -2.84, hi) - 0.16 * recoil);
      rightMate.parts.armR.rotation.set(0.04, 0, lerp(0.07, RAISE, hi * 0.55 + recoil * 0.45));
      rightMate.parts.head.rotation.set(-0.03, -0.26 + 0.12 * recoil, -0.03);
      rightMate.setExpression('excited');
      rightMate.rig.position.y = 0.03 + 0.045 * Math.max(0, Math.sin((t - start) * 8.2 + 0.4)) * (1 - recoil * 0.4);

      cheerPose(leftMate, t, 0.85, 0.3);
      leftMate.setExpression('excited');
      cheerPose(outerL, t, 0.8, 2.1);
      outerL.setExpression('happy');
      cheerPose(outerR, t, 0.85, 3.2);
      outerR.setExpression('excited');

      camPos = [lerp(0.86, 0.82, u), lerp(3.0, 2.92, u), lerp(5.25, 4.95, u)];
      camTarget = [0.85, lerp(2.86, 2.8, u), -3.82];
      fov = lerp(45, 44, u);
      confettiAmt = 0.9;
    } else if (mode === 'skills') {
      // ----- 34.65-35.70 building real skills: laptop + team, all arms forward -----
      const start = 34.65;
      const u = smooth01((t - start) / 1.05);
      hero.root.position.set(0, 0.65, -3.58);
      leftMate.root.position.set(-1.8, 0.65, -3.98);
      rightMate.root.position.set(1.8, 0.65, -3.98);
      outerL.root.position.set(-3.6, 0.65, -4.58);
      outerR.root.position.set(3.6, 0.65, -4.58);

      // hold the laptop proudly and gesture to the screen
      hero.parts.armL.rotation.set(-0.92 + 0.035 * Math.sin(t * 5.0), 0, -0.06);
      hero.parts.armR.rotation.set(-1.22 + 0.06 * Math.sin(t * 5.0 + 0.8), 0, -0.04);
      hero.parts.head.rotation.set(0.03, 0.08 * Math.sin(t * 2.1), 0);
      hero.rig.position.y = 0.03 + 0.035 * Math.abs(Math.sin(t * 5.4));
      hero.rig.rotation.z = 0.02 * Math.sin(t * 2.8);
      hero.setExpression('proud');

      leftMate.parts.armR.rotation.set(-1.5 + 0.08 * Math.sin(t * 4.6), 0, 0.04);
      leftMate.parts.armL.rotation.set(-0.35, 0, -0.1);
      leftMate.parts.head.rotation.set(0.0, 0.16, 0.035 * Math.sin(t * 2.8));
      leftMate.setExpression('excited');
      leftMate.rig.position.y = 0.03 * Math.abs(Math.sin(t * 5.2 + 0.6));

      rightMate.parts.armL.rotation.set(-1.5 + 0.08 * Math.sin(t * 4.6 + 0.8), 0, -0.04);
      rightMate.parts.armR.rotation.set(-0.35, 0, 0.1);
      rightMate.parts.head.rotation.set(0.0, -0.16, -0.035 * Math.sin(t * 2.8 + 0.5));
      rightMate.setExpression('happy');
      rightMate.rig.position.y = 0.03 * Math.abs(Math.sin(t * 5.2 + 1.4));

      cheerPose(outerL, t, 0.82, 1.1);
      cheerPose(outerR, t, 0.82, 2.4);
      outerL.setExpression('happy');
      outerR.setExpression('excited');

      camPos = [lerp(0.15, 0.08, u), lerp(2.84, 2.76, u), lerp(8.62, 8.3, u)];
      camTarget = [0.0, lerp(2.68, 2.62, u), -3.82];
      fov = lerp(50, 48.8, u);
      confettiAmt = 0.86;
    } else if (mode === 'split') {
      // ----- 35.70-39.05 right half of before/after: hero confident on stage -----
      const time = t;
      hero.root.position.set(0, 0.65, -3.56);
      hero.root.rotation.y = 0;
      // only the hero is visible in this narrow half-frame
      hero.parts.armR.rotation.set(-2.02 + 0.05 * Math.sin(time * 4.2), 0, -0.16 + 0.03 * Math.sin(time * 3.1));
      hero.parts.armL.rotation.set(-0.95 + 0.07 * Math.sin(time * 3.7), 0, -0.32);
      hero.parts.head.rotation.set(-0.05, 0.1 * Math.sin(time * 1.7), 0.03 * Math.sin(time * 2.4));
      hero.rig.position.y = 0.03 + 0.028 * Math.abs(Math.sin(time * 5.1));
      hero.rig.rotation.z = 0.022 * Math.sin(time * 2.5);
      hero.setExpression('confident');

      setCamera(camera, [0.0, 2.74, 6.9], [0.0, 2.58, -3.6], 49, 540 / 1920);
      confetti.update(t, true, 0.78, 29.78);
      return;
    } else if (mode === 'cta') {
      // ----- 39.05-44.80 your turn: hero holds the post out to the viewer -----
      const start = 39.05;
      const end = 44.8;
      const u = smooth01((t - start) / (end - start));
      hero.root.position.set(0, 0.65, -3.55);
      hero.root.rotation.y = 0;
      leftMate.root.position.set(-2.12, 0.65, -3.95);
      rightMate.root.position.set(2.12, 0.65, -3.95);
      outerL.root.position.set(-3.95, 0.65, -4.58);
      outerR.root.position.set(3.95, 0.65, -4.58);

      // phone arm holds the post forward; free hand gestures forward (narrow lateral arc)
      hero.parts.armR.rotation.set(-1.32 + 0.035 * Math.sin(t * 2.6), 0, -0.05);
      hero.parts.armL.rotation.set(-0.74 + 0.06 * Math.sin(t * 2.9), 0, -0.08 + 0.025 * Math.sin(t * 3.2));
      hero.parts.head.rotation.set(0.0, 0.045 * Math.sin(t * 1.8), 0.022 * Math.sin(t * 2.2));
      hero.rig.position.y = 0.02 + 0.022 * Math.abs(Math.sin(t * 4.8));
      hero.rig.rotation.z = 0.018 * Math.sin(t * 2.4);
      hero.setExpression(t < 39.9 ? 'honest' : t < 40.95 ? 'confident' : 'happy');
      eventPhone.rotation.z = -0.03 + 0.02 * Math.sin(t * 2.7);
      eventPhone.position.y = 1.52 + 0.02 * Math.sin(t * 3.1);

      cheerPose(leftMate, t, 0.9, 0.5);
      leftMate.setExpression('happy');
      cheerPose(rightMate, t, 0.9, 1.3);
      rightMate.setExpression('excited');
      cheerPose(outerL, t, 0.88, 2.3);
      outerL.setExpression('excited');
      cheerPose(outerR, t, 0.88, 3.1);
      outerR.setExpression('happy');

      camPos = [0.0, lerp(2.36, 2.46, u), lerp(5.25, 4.55, u)];
      camTarget = [0.0, lerp(2.56, 2.64, u), -3.6];
      fov = lerp(46, 44, u);
      confettiAmt = 0.55;
    }

    setCamera(camera, camPos, camTarget, fov);
    confetti.update(t, true, confettiAmt, 29.78);

    // pulsing stage wash
    const pulse = 0.86 + 0.14 * Math.sin(t * 3.4);
    magenta.intensity = 80 * pulse;
    cyan.intensity = 80 * (1.72 - pulse);
    gold.intensity = 38 * (0.9 + 0.1 * Math.sin(t * 2.2 + 0.8));
    frontFill.intensity = 22;
  }

  return { group, sky, fog: new THREE.Fog(0x120a34, 17, 42), cameraRef: null, update };
}

// ---------------------------------------------------------------------------
// INTERVIEW ROOM WORLD (interview beat: 27.28 - 29.02)
// Candidate foreground left; three-person CSITAN panel on a low riser behind the desk.
// ---------------------------------------------------------------------------
export function buildInterview() {
  const group = new THREE.Group();
  const sky = 'radial-gradient(ellipse at 50% 24%, #1c4a6c 0%, #102f4e 42%, #081b30 100%)';

  // parquet floor
  const floorTex = makeCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#b78a5d';
      ctx.fillRect(0, 0, w, h);
      const cols = ['#c99a6b', '#ad7f52', '#d3a778', '#a8784c', '#c39364', '#b6895c'];
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = cols[i % cols.length];
        ctx.fillRect((i % 4) * 128, Math.floor(i / 4) * 170, 126, 168);
        ctx.fillStyle = 'rgba(70, 45, 20, 0.28)';
        ctx.fillRect((i % 4) * 128 + 124, Math.floor(i / 4) * 170, 4, 168);
        ctx.fillRect((i % 4) * 128, Math.floor(i / 4) * 170, 128, 5);
      }
    },
    5,
    4
  );
  group.add(mesh(box(18, 0.2, 17), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.84 }), 0, -0.1, 0.6));

  // room shell
  group.add(mesh(box(18, 9.4, 0.5), M('#10324f', { roughness: 0.9 }), 0, 4.7, -3.72));
  group.add(mesh(box(0.5, 9.4, 17), M('#0d2942', { roughness: 0.9 }), -8.4, 4.7, 0.6));
  group.add(mesh(box(0.5, 9.4, 17), M('#0d2942', { roughness: 0.9 }), 8.4, 4.7, 0.6));
  group.add(mesh(box(18, 1.65, 0.14), M('#0b455f', { roughness: 0.8 }), 0, 0.83, -3.43));
  group.add(mesh(box(18, 0.1, 0.18), M('#f3c969', { roughness: 0.45, metalness: 0.25 }), 0, 1.68, -3.4));
  for (const x of [-6.6, -3.3, 3.3, 6.6]) {
    group.add(mesh(box(0.12, 1.6, 0.08), M('#0a3348', { roughness: 0.85 }), x, 0.83, -3.33));
  }

  // hero rug
  group.add(mesh(rbox(6.2, 0.045, 4.8, 0.04), M('#1b3f63', { roughness: 0.95 }), -0.1, 0.03, 1.15));
  group.add(mesh(rbox(5.2, 0.05, 0.18, 0.04), M('#f3c969', { roughness: 0.7 }), -0.1, 0.035, 1.15));
  group.add(mesh(rbox(2.6, 0.05, 3.8, 0.05), M('#245b78', { roughness: 0.95 }), -0.1, 0.035, 1.15));

  // big CSITAN interview banner
  const bannerTex = makeCanvasTex(1400, 460, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#072b4b');
    g.addColorStop(0.55, '#0f4f72');
    g.addColorStop(1, '#0c7d8f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 24;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = 'rgba(255, 209, 102, 0.16)';
    rr(ctx, 70, 52, 430, 76, 38);
    ctx.fill();
    centeredText(ctx, 'CSITAN PRESENTS', 286, 90, 330, 36, FONT_BODY, '900', '#ffd166');
    centeredText(ctx, 'EM INTERVIEW', w / 2, 218, w - 170, 162, FONT_DISPLAY, '400', '#fff7df', {
      stroke: '#041f36',
      strokeWidth: 18,
    });
    centeredText(ctx, 'YOUR STORY  •  YOUR HONESTY  •  YOUR SHOT', w / 2, 370, w - 240, 52, FONT_BODY, '900', '#7fe7ff');
  });
  group.add(mesh(rbox(6.12, 2.14, 0.2, 0.08), M('#f3c969', { roughness: 0.45, metalness: 0.3 }), 0, 4.84, -3.38));
  const banner = makeBoardPlane(5.9, 1.93, bannerTex);
  banner.position.set(0, 4.84, -3.26);
  group.add(banner);

  // twin vertical community banners on the side walls
  const sideBannerTex = texCampusBanner();
  for (const x of [-5.1, 5.1]) {
    group.add(mesh(box(0.08, 2.5, 0.08), M('#f3c969', { roughness: 0.5, metalness: 0.25 }), x, 4.7, -3.36));
    const sb = makeBoardPlane(1.55, 2.32, sideBannerTex, { doubleSide: true });
    sb.position.set(x, 4.05, -3.3);
    group.add(sb);
  }
  // little acorn/star ornaments above the banner
  for (let i = 0; i < 7; i++) {
    const x = -2.7 + i * 0.9;
    group.add(mesh(rbox(0.18, 0.18, 0.12, 0.055), M(i % 2 ? '#ffd166' : '#67e8f9', { emissive: i % 2 ? '#ffd166' : '#67e8f9', emissiveIntensity: 1.2, roughness: 0.4 }), x, 6.08, -3.3));
  }

  // low riser for the panel, with a gold lip
  group.add(mesh(rbox(7.3, 0.34, 3.35, 0.08), M('#122c49', { roughness: 0.7 }), 0, 0.17, -2.26));
  group.add(mesh(box(7.1, 0.06, 0.07), M('#f3c969', { roughness: 0.45, metalness: 0.3 }), 0, 0.34, -0.6));

  // panel desk
  const deskMat = M('#14324f', { roughness: 0.65 });
  const deskTop = M('#e2c08f', { roughness: 0.55 });
  group.add(mesh(rbox(7.05, 0.15, 1.2, 0.08), deskTop, 0, 1.2, -1.3));
  group.add(mesh(rbox(6.86, 0.11, 0.1, 0.04), M('#b88a56', { roughness: 0.65 }), 0, 1.11, -0.74));
  group.add(mesh(rbox(6.9, 0.86, 0.14, 0.05), deskMat, 0, 0.72, -0.74));
  group.add(mesh(box(6.96, 0.07, 0.17), M('#f3c969', { roughness: 0.45, metalness: 0.3 }), 0, 1.13, -0.73));
  group.add(mesh(box(6.94, 0.07, 0.17), M('#3dd6ff', { emissive: '#3dd6ff', emissiveIntensity: 1.1, roughness: 0.4 }), 0, 0.37, -0.72));
  const deskFrontTex = makeCanvasTex(1400, 310, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f2a45';
    rr(ctx, 8, 8, w - 16, h - 16, 26);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.82)';
    ctx.lineWidth = 8;
    rr(ctx, 22, 22, w - 44, h - 44, 20);
    ctx.stroke();
    centeredText(ctx, 'CSITAN', 252, h / 2 + 6, 350, 142, FONT_DISPLAY, '400', '#ffd166', { stroke: '#041f36', strokeWidth: 12 });
    ctx.strokeStyle = 'rgba(126, 232, 250, 0.6)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(512, 72);
    ctx.lineTo(512, h - 72);
    ctx.stroke();
    centeredText(ctx, 'EM INTERVIEW', 890, 112, 560, 86, FONT_DISPLAY, '400', '#fff7df', { stroke: '#041f36', strokeWidth: 10 });
    centeredText(ctx, 'PANEL  •  BE YOURSELF', 890, 216, 560, 58, FONT_BODY, '900', '#7fe7ff');
  });
  const deskFront = makeBoardPlane(3.05, 0.68, deskFrontTex, { transparent: true });
  deskFront.position.set(1.16, 0.75, -0.665);
  group.add(deskFront);

  // desk props: three laptops/tablets, mugs, papers, name tents
  const panelXs = [-1.9, 0.1, 1.95];
  for (let i = 0; i < 3; i++) {
    const x = panelXs[i];
    // laptop for the left and right panellists, tablet/notebook for the chair
    if (i !== 1) {
      const lp = new THREE.Group();
      lp.position.set(x + 0.06, 1.275, -1.44);
      lp.rotation.y = (i === 0 ? 0.16 : -0.16);
      lp.add(mesh(rbox(0.78, 0.045, 0.5, 0.03), M('#24344c', { roughness: 0.45, metalness: 0.3 }), 0, 0.02, 0));
      const lid = new THREE.Group();
      lid.position.set(0, 0.04, -0.2);
      lid.rotation.x = 0.3;
      const lidMesh = mesh(rbox(0.76, 0.48, 0.05, 0.03), M('#24344c', { roughness: 0.45, metalness: 0.3 }), 0, 0.23, 0);
      lid.add(lidMesh);
      const tex = makeCanvasTex(340, 210, (ctx, w, h) => {
        ctx.fillStyle = '#0b1c33';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ffd166';
        ctx.font = '700 24px monospace';
        ctx.fillText('CSITAN EM', 18, 38);
        for (let k = 0; k < 7; k++) {
          ctx.fillStyle = k % 3 === 0 ? '#67e8f9' : 'rgba(255,255,255,0.5)';
          ctx.fillRect(18, 62 + k * 18, 150 + ((k * 53) % 110), 7);
        }
      });
      const scr = makeBoardPlane(0.64, 0.38, tex);
      scr.position.set(0, 0.23, 0.031);
      lid.add(scr);
      lp.add(lid);
      group.add(lp);
    } else {
      group.add(mesh(rbox(0.72, 0.05, 0.5, 0.03), M('#1d2c44', { roughness: 0.4, metalness: 0.3 }), x - 0.12, 1.3, -1.42));
      const tab = makeBoardPlane(0.62, 0.4, makeCanvasTex(320, 210, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0e7490');
        g.addColorStop(1, '#08324d');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        centeredText(ctx, 'CSITAN', w / 2, 74, w - 60, 54, FONT_DISPLAY, '400', '#ffd166');
        centeredText(ctx, 'INTERVIEW NOTES', w / 2, 142, w - 50, 30, FONT_BODY, '900', '#ffffff');
        centeredText(ctx, 'LISTEN  •  ASK  •  BELIEVE', w / 2, 180, w - 40, 22, FONT_BODY, '800', '#7fe7ff');
      }));
      tab.position.set(x - 0.12, 1.31, -1.42);
      tab.rotation.x = -Math.PI / 2 + 0.25;
      group.add(tab);
    }
    // papers
    const paper = mesh(box(0.4, 0.025, 0.3), M(i === 1 ? '#fff8e7' : '#f1f5f9', { roughness: 0.85 }), x + 0.52, 1.29, -1.05);
    paper.rotation.y = 0.25 - i * 0.2;
    group.add(paper);
    // mug
    const mugC = ['#f8fafc', '#fb7185', '#67e8f9'][i];
    group.add(mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.21, 14), M(mugC, { roughness: 0.45 }), x - 0.58, 1.38, -1.02));
    group.add(mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 14, Math.PI), M(mugC, { roughness: 0.45 }), x - 0.47, 1.41, -1.02));
    // name tent
    const tent = mesh(rbox(0.62, 0.2, 0.08, 0.03), M('#f8fafc', { roughness: 0.7 }), x - 0.02, 1.33, -0.88);
    tent.rotation.x = -0.25;
    group.add(tent);
    group.add(mesh(box(0.48, 0.045, 0.02), M('#f3c969', { roughness: 0.5 }), x - 0.02, 1.36, -0.835));
  }
  // shared water bottle + small plant at desk ends
  group.add(mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.46, 14), M('#bae6fd', { roughness: 0.25, transparent: true, opacity: 0.72 }), -3.1, 1.5, -1.1));
  group.add(mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.3, 14), M('#f3c969', { roughness: 0.5 }), 3.12, 1.43, -1.12));
  // potted plant on the right
  group.add(mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.34, 14), M('#e2c08f', { roughness: 0.7 }), 3.3, 1.45, -1.74));
  for (const [dx, dy, dz, c] of [
    [0, 0.42, 0, '#2f9e63'],
    [-0.16, 0.3, 0.08, '#47b877'],
    [0.16, 0.32, -0.06, '#1f8455'],
  ]) {
    group.add(mesh(rbox(0.28, 0.5, 0.24, 0.1, 4), M(c, { roughness: 0.9 }), 3.3 + dx, 1.62 + dy, -1.74 + dz));
  }

  // panel chairs (seat + backrest)
  for (const x of panelXs) {
    group.add(mesh(rbox(0.86, 0.14, 0.78, 0.08), M('#1c3858', { roughness: 0.75 }), x, 0.52, -2.24));
    group.add(mesh(rbox(0.86, 1.05, 0.14, 0.08), M('#1c3858', { roughness: 0.75 }), x, 1.18, -2.66));
    group.add(mesh(rbox(0.92, 0.1, 0.16, 0.05), M('#f3c969', { roughness: 0.5, metalness: 0.25 }), x, 1.72, -2.66));
  }
  // candidate chair (hero)
  const hx = -0.62;
  const hz = 1.62;
  group.add(mesh(rbox(0.98, 0.15, 0.92, 0.08), M('#1c3858', { roughness: 0.75 }), hx, 0.5, hz));
  group.add(mesh(rbox(0.98, 1.1, 0.15, 0.08), M('#1c3858', { roughness: 0.75 }), hx, 1.16, hz - 0.46));
  group.add(mesh(rbox(1.02, 0.1, 0.17, 0.05), M('#f3c969', { roughness: 0.5, metalness: 0.25 }), hx, 1.72, hz - 0.46));
  for (const dx of [-0.38, 0.38]) {
    group.add(mesh(rbox(0.1, 0.45, 0.7, 0.04), M('#12263d', { roughness: 0.8 }), hx + dx, 0.22, hz));
  }

  // cast: hero candidate + three CSITAN panellists
  const hero = addChar(group, HERO_LOOK, hx, hz, 0.1, { seat: true, seatY: -0.14, expr: 'honest', phase: 0.3, scale: 1.02 });
  const pL = addChar(group, LOOKS.purple, panelXs[0], -2.02, 0.05, { seat: true, seatY: 0.18, expr: 'focused', phase: 1.2 });
  const pC = addChar(group, LOOKS.pink, panelXs[1], -2.02, -0.05, { seat: true, seatY: 0.18, expr: 'honest', phase: 2.3 });
  const pR = addChar(group, LOOKS.green, panelXs[2], -2.02, -0.1, { seat: true, seatY: 0.18, expr: 'confident', phase: 3.4 });
  const panel = [pL, pC, pR];

  // lights: warm key, cool stage fill, gold top glow, honesty lift
  const hemi = new THREE.HemisphereLight('#fff0d2', '#17304a', 1.0);
  group.add(hemi);
  const key = new THREE.DirectionalLight('#ffd9a8', 2.15);
  key.position.set(-3.2, 6.6, 6.2);
  group.add(key);
  const fill = new THREE.DirectionalLight('#8bd7ff', 1.15);
  fill.position.set(4.2, 3.6, 5.2);
  group.add(fill);
  const backGlow = new THREE.PointLight('#ffd166', 24, 12, 2);
  backGlow.position.set(0, 5.4, -2.6);
  group.add(backGlow);
  const honestyLight = new THREE.PointLight('#ffe7b0', 0, 10, 2);
  honestyLight.position.set(0.2, 3.4, 1.0);
  group.add(honestyLight);

  function update(t, camera) {
    const p = t - 27.28;

    // reset seated cast
    for (const ch of [hero, ...panel]) {
      ch.resetPose();
      ch.rig.position.set(0, 0, 0);
      ch.rig.rotation.set(0, 0, 0);
      ch.parts.legL.rotation.x = -Math.PI / 2;
      ch.parts.legR.rotation.x = -Math.PI / 2;
    }
    hero.root.position.set(hx, -0.14, hz);
    hero.root.rotation.y = 0.11;
    pL.root.position.set(panelXs[0], 0.18, -2.02);
    pL.root.rotation.y = 0.06;
    pC.root.position.set(panelXs[1], 0.18, -2.02);
    pC.root.rotation.y = -0.05;
    pR.root.position.set(panelXs[2], 0.18, -2.02);
    pR.root.rotation.y = -0.1;

    // --- hero: nervous, then answers with full honesty ---
    const settle = smooth01((p - 0.14) / 0.3);
    const glow = smooth01((p - 1.09) / 0.34);
    hero.parts.armL.rotation.set(-0.84 + 0.05 * Math.sin(t * 2.8), 0, -0.08);
    hero.parts.armR.rotation.set(-1.04 - 0.13 * settle + 0.06 * Math.sin(t * 3.4 + 0.7), 0, 0.08);
    hero.parts.head.rotation.set(lerp(0.1, 0.015, settle) + 0.025 * Math.sin(t * 2.0), lerp(-0.08, 0.0, settle) + 0.035 * Math.sin(t * 1.6), 0.02 * Math.sin(t * 1.9));
    hero.rig.position.y = 0.008 * Math.sin(t * 3.6) + 0.012 * glow;
    hero.rig.rotation.z = 0.012 * Math.sin(t * 1.5);
    if (p < 0.24) hero.setExpression('unsure');
    else if (p < 1.06) hero.setExpression('honest');
    else if (p < 1.62) hero.setExpression('relieved');
    else hero.setExpression('happy');

    // --- left panellist: listens and takes notes ---
    pL.parts.armL.rotation.set(-0.86 + 0.05 * Math.sin(t * 8.6), 0, -0.06);
    pL.parts.armR.rotation.set(-0.98 + 0.07 * Math.sin(t * 8.6 + 1.4), 0, 0.05);
    pL.parts.head.rotation.set(0.09 + 0.03 * Math.sin(t * 2.1), 0.1 + 0.05 * Math.sin(t * 1.7), 0.025 * Math.sin(t * 2.3));
    pL.rig.position.y = 0.008 * Math.abs(Math.sin(t * 4.2));
    pL.setExpression(p < 0.3 ? 'neutral' : p < 1.15 ? 'focused' : 'happy');

    // --- centre panellist (chair): gentle, fair, nods at "honesty" ---
    const lead = smooth01((p - 0.25) / 0.4);
    pC.parts.armL.rotation.set(-0.9 + 0.04 * Math.sin(t * 7.4), 0, -0.04);
    pC.parts.armR.rotation.set(lerp(-0.92, -1.18, lead) + 0.05 * Math.sin(t * 7.4 + 2.0), 0, 0.06);
    pC.parts.head.rotation.set(lerp(0.1, 0.0, lead) + 0.02 * Math.sin(t * 2.2), -0.1 + 0.04 * Math.sin(t * 1.6), 0.035 * Math.sin(t * 2.4) + 0.04 * Math.sin((p - 1.05) * 5.5) * glow);
    pC.rig.position.y = 0.01 * Math.abs(Math.sin(t * 4.0)) + 0.02 * glow * Math.abs(Math.sin((p - 1.1) * 5.2));
    pC.setExpression(p < 0.3 ? 'neutral' : p < 1.08 ? 'focused' : p < 1.6 ? 'honest' : 'happy');

    // --- right panellist: writes, then smiles at the honest answer ---
    pR.parts.armL.rotation.set(-0.88 + 0.05 * Math.sin(t * 7.8), 0, -0.05);
    pR.parts.armR.rotation.set(-1.04 + 0.07 * Math.sin(t * 7.8 + 1.1), 0, 0.06);
    pR.parts.head.rotation.set(0.08 + 0.025 * Math.sin(t * 2.0), -0.16 + 0.05 * Math.sin(t * 1.8 + 0.6), -0.025 * Math.sin(t * 2.2));
    pR.rig.position.y = 0.008 * Math.abs(Math.sin(t * 4.5 + 0.6));
    pR.setExpression(p < 0.45 ? 'focused' : p < 1.2 ? 'honest' : 'confident');

    // warm honesty lift
    honestyLight.intensity = 16 * glow;
    backGlow.intensity = 24 + 4 * Math.sin(t * 1.8);
    key.intensity = 2.1 + 0.14 * glow;
    hemi.intensity = 0.98 + 0.06 * glow;

    const u = smooth01(p / 1.78);
    setCamera(
      camera,
      [lerp(0.05, 0.02, u), lerp(2.94, 2.86, u), lerp(9.72, 9.34, u)],
      [0.0, 2.31, -0.55],
      lerp(49.8, 48.8, u)
    );
  }

  return { group, sky, fog: null, cameraRef: null, update };
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------
export function buildWorlds(scene) {
  const worlds = {
    campus: buildCampus(),
    classroom: buildClassroom(),
    corridor: buildCorridor(),
    planning: buildPlanning(),
    event: buildEvent(),
    interview: buildInterview(),
  };
  for (const w of Object.values(worlds)) {
    scene.add(w.group);
    w.group.visible = false;
  }
  return worlds;
}
