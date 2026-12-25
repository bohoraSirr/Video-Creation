/* ==========================================================================
   APPLY SCARED — deterministic DOM overlays
   Every visual is a pure function of t (seconds). No CSS transitions, no timers.
   Semantic overlay beats stay authored on the original clock and are remapped
   through newToOld(); captions and the new huss opening use the new clock.
   ========================================================================== */

import { newToOld } from './timewarp.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, p) => a + (b - a) * p;
const easeOutCubic = (p) => 1 - Math.pow(1 - clamp(p), 3);
const easeInCubic = (p) => Math.pow(clamp(p), 3);
const easeInOutCubic = (p) => {
  const x = clamp(p);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const easeInOutSine = (p) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(p));
const easeOutBack = (p, s = 1.70158) => {
  const x = clamp(p) - 1;
  return 1 + (s + 1) * x * x * x + s * x * x;
};
const easeOutQuint = (p) => 1 - Math.pow(1 - clamp(p), 5);
const pulseOut = (t, a, b, fade = 0.18) => {
  const p = seg(t, a, b);
  if (p <= 0 || p >= 1) return 0;
  return Math.min(1, p / 0.14) * seg(1 - p, 0, fade / Math.max(0.001, b - a));
};
const n3 = (v) => (Math.round(v * 1000) / 1000).toString();
const n4 = (v) => (Math.round(v * 10000) / 10000).toString();

function setVis(el, visible) {
  if (!el) return;
  const v = visible ? 'visible' : 'hidden';
  if (el.style.visibility !== v) el.style.visibility = v;
}

function showOverlay(el, visible) {
  setVis(el, visible);
  el.style.opacity = visible ? '1' : '0';
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function popTransform(t, start, dur = 0.24, dy = 26, rot = 0, back = 1.70158) {
  const p = seg(t, start, start + dur);
  const e = easeOutCubic(p);
  return {
    p,
    opacity: clamp(p * 3),
    transform: `translate3d(0, ${n3((1 - e) * dy)}px, 0) rotate(${n3((1 - e) * rot)}deg) scale(${n3(0.7 + 0.3 * easeOutBack(p, back))})`,
  };
}

/* -------------------------------------------------------------------------- */

export function createOverlays(timings, waitForFonts = true) {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const beat = {
    el: $('#beat-label'),
    text: $('#beat-text'),
    current: '',
    lastVisible: false,
    schedule: [
      [0.08, 4.84, 'CSITAN · ONE COMMUNITY'],
      [5.06, 8.36, 'FIRST DAY · BSC CSIT'],
      [8.58, 10.22, 'DOUBTING MYSELF'],
      [10.48, 13.18, 'THE POST'],
      [13.3, 17.42, 'ONE COMMUNITY'],
      [17.58, 20.2, 'SELF DOUBT'],
      [20.36, 22.16, 'THE RISK'],
      [22.32, 24.78, 'APPLYING ANYWAY'],
      [25.16, 27.18, 'THE INTERVIEW CALL'],
      [27.36, 28.96, 'THE INTERVIEW'],
      [31.24, 32.88, 'THAT BRAVE CLICK'],
      [33.0, 35.62, 'THE GROWTH'],
      [35.8, 38.98, 'BEFORE / AFTER'],
      [39.14, 44.76, 'YOUR TURN'],
    ],
  };

  /* ------------------------------ captions ------------------------------- */

  const captionRoot = $('#captions');
  const SKIP_LINE_IDS = new Set([10]);
  const captionChunks = [];
  captionRoot.innerHTML = '';

  for (const line of timings.lines) {
    if (SKIP_LINE_IDS.has(Number(line.id))) continue;
    const chunks = line.chunks || [];
    const lineHardEnd = Math.min(
      timings.duration,
      (typeof line.end === 'number' ? line.end : timings.duration) + 0.06
    );
    chunks.forEach((chunk, ci) => {
      const words = chunk.words || [];
      const el = document.createElement('div');
      el.className = 'cap-chunk';
      el.style.fontSize = '96px';
      el.style.opacity = '0';
      el.style.visibility = 'hidden';

      const wordEls = words.map((w) => {
        const span = document.createElement('span');
        span.className = 'cap-word';
        span.textContent = String(w.text || '');
        span.style.opacity = '0';
        span.style.transform = 'translate3d(0, 26px, 0) scale(0.66) rotate(-2deg)';
        el.appendChild(span);
        return span;
      });

      captionRoot.appendChild(el);

      const start = chunk.start;
      const isLast = ci === chunks.length - 1;
      const nextChunk = chunks[ci + 1];
      const end = isLast
        ? Math.min(chunk.end, lineHardEnd)
        : Math.min(chunk.end, nextChunk.start) - 0.045;

      captionChunks.push({
        el,
        lineId: Number(line.id),
        words: words.map((w, i) => ({
          el: wordEls[i],
          start: w.start,
          end: w.end,
          text: String(w.text || ''),
        })),
        start,
        end,
      });
    });
  }

  /* -------------------------- opening overlay ---------------------------- */

  const opening = {
    overlay: $('#opening-overlay'),
    chant: $('#openChant'),
    chantWords: $$('#openChant span'),
    wrap: $('#openWrap'),
    brand: $('#openBrand'),
    title: $('#openTitle'),
    one: $('.ot-one'),
    community: $('.ot-community'),
    band: $('#openBand'),
    sub: $('#openSub'),
  };

  /* --------------------------- doubt bubbles ----------------------------- */

  const line5 = timings.lines.find((l) => Number(l.id) === 5);
  const l5Words = line5 ? line5.words : [];
  const wordStart = (arr, needle, fallback) => {
    const w = arr.find((x) => String(x.text || '').toLowerCase().replace(/[^a-z']/g, '') === needle);
    return w ? w.start : fallback;
  };
  // Convert word times from the new clock back to the semantic authoring clock.
  const oldWordStart = (arr, needle, fallbackOld) => {
    const w = arr.find((x) => String(x.text || '').toLowerCase().replace(/[^a-z']/g, '') === needle);
    return w ? newToOld(w.start) : fallbackOld;
  };
  const doubtTimings = [
    { start: oldWordStart(l5Words, 'you', 18.26), rot: -7, bob: 0.0 },
    { start: oldWordStart(l5Words, 'no', 18.71), rot: 5, bob: 1.7 },
    { start: Math.max(oldWordStart(l5Words, "they'll", 19.62) - 0.01, 19.6), rot: 0, bob: 3.1 },
  ];
  const doubtEls = $$('.doubt-bubble').map((el, i) => ({ el, ...doubtTimings[i] }));

  /* -------------------------- interview call ----------------------------- */

  const call = {
    overlay: $('#call-overlay'),
    card: $('#callCard'),
    kicker: $('#callKicker'),
    role: $('#callRole'),
    sub: $('#callSub'),
    pulse: $('.call-pulse'),
    ring: $('#callRing'),
    timer: $('#callTimer'),
    waves: $$('.call-waves i'),
    connected: null,
    kickerText: '',
    roleText: '',
    subText: '',
    timerText: '',
  };

  /* ------------------------ interview honesty ---------------------------- */

  const interview = {
    overlay: $('#interview-overlay'),
    chip: $('#intChip'),
    stamp: $('#intStamp'),
  };

  /* ------------------------------- IG overlay ---------------------------- */

  const ig = {
    overlay: $('#ig-overlay'),
    phone: $('#igPhone'),
    splash: $('#igSplash'),
    spinner: $('.ig-splash-spinner'),
    post: $('#igPost'),
    head: $('#igPostHead'),
    handle: $('.ig-handle'),
    verified: $('.verified'),
    media: $('#igMedia'),
    kicker: $('#igPosterKicker'),
    title: $('#igPosterTitle'),
    titleEm: $('#igPosterTitle em'),
    sub: $('#igPosterSub'),
    openBanner: $('#igOpenBanner'),
    glint: $('#igGlint'),
  };

  const line4 = timings.lines.find((l) => Number(l.id) === 4);
  const l4Words = line4 ? line4.words : [];
  const igPostStart = 10.94;
  const igCommunityStart = oldWordStart(l4Words, 'community', 12.86);
  const igValleyStart = oldWordStart(l4Words, 'kathmandu', 15.66);
  const igOpenWordStart = oldWordStart(l4Words, 'open', 17.22);
  const igBannerStart = 16.66;

  /* --------------------------- form overlay ------------------------------ */

  const form = {
    overlay: $('#form-overlay'),
    card: $('#formCard'),
    progress: $('#formProgress'),
    percent: $('#formPercent'),
    fieldsWrap: $('#formFields'),
    fields: $$('.form-field').map((el) => ({
      el,
      check: $('.ff-check', el),
    })),
    why: $('#formWhy'),
    caret: $('.caret'),
    ready: $('#formReady'),
    button: $('#submitBtn'),
    label: $('#submitLabel'),
    shine: $('#submitBtn .btn-shine'),
    cursor: $('#fakeCursor'),
    ring: $('#cursorRing'),
  };
  const whyText = 'I have ideas. I want to learn. I want to build.';
  const fieldStart = [22.38, 22.47, 22.56, 22.65];
  const formClickT = 24.55;
  let lastName = '';

  /* ---------------------------- split overlay ---------------------------- */

  const split = {
    overlay: $('#split-overlay'),
    left: $('#splitLeft'),
    right: $('#splitRight'),
    divider: $('#splitDivider'),
    arrow: $('#splitArrow'),
  };
  const line12 = timings.lines.find((l) => Number(l.id) === 12);
  const l12Words = line12 ? line12.words : [];
  const walkedWords = l12Words.filter((w) => String(w.text || '').toLowerCase().startsWith('walked'));
  const splitOutStart = walkedWords.length > 1 ? newToOld(walkedWords[1].start) : 37.04;

  /* ------------------------------ CTA overlay ---------------------------- */

  const cta = {
    overlay: $('#cta-overlay'),
    card: $('#ctaCard'),
    head: $('#ctaHead'),
    pill: $('#ctaPill'),
    titleSmall: $('#ctaTitleSmall'),
    titleBig: $('#ctaTitleBig'),
    tagline: $('#ctaTagline'),
    buttonWrap: $('#ctaButtonWrap'),
    button: $('#ctaButton'),
    btnArrow: $('.cta-btn-arrow'),
    btnShine: $('#ctaButton .cta-btn-shine'),
    handle: $('#ctaHandleRow'),
    footer: $('#ctaFooter'),
    sheen: $('#ctaSheen'),
    outro: $('#ctaOutro'),
  };

  const ctaSparks = [];
  {
    const rnd = mulberry32(9041);
    for (let i = 0; i < 12; i++) {
      const s = document.createElement('span');
      const size = 9 + Math.floor(rnd() * 12);
      s.style.cssText = `position:absolute;z-index:9;left:${Math.round(40 + rnd() * 990)}px;top:${Math.round(140 + rnd() * 1280)}px;width:${size}px;height:${size}px;border-radius:50%;background:${i % 3 === 0 ? '#7ee8fa' : i % 3 === 1 ? '#ffd166' : '#ff9cc2'};box-shadow:0 0 ${size * 2}px currentColor;color:${i % 3 === 0 ? '#7ee8fa' : i % 3 === 1 ? '#ffd166' : '#ff9cc2'};opacity:0;pointer-events:none;will-change:transform,opacity;`;
      cta.overlay.appendChild(s);
      ctaSparks.push({ el: s, base: rnd(), phase: rnd() * Math.PI * 5, x: 0, y: 0 });
    }
  }

  /* --------------------------- selected overlay -------------------------- */

  const sel = {
    overlay: $('#selected-overlay'),
    rays: $('#selRays'),
    pending: $('#selPending'),
    kicker: $('#selKicker'),
    card: $('#selStatusCard'),
    title2: $('#sscTitle'),
    dots: $$('.ssc-dots i'),
    bar: $('#sscBar'),
    result: $('#selResult'),
    resultTop: $('.sel-result-top'),
    badge: $('#selBadge'),
    ribbon: $('.sel-ribbon'),
    title: $('#selTitle'),
    sub: $('#selSub'),
    confettiEl: $('#selConfetti'),
  };

  const confetti = [];
  {
    const rnd = mulberry32(1337);
    const palette = ['#ffd166', '#ff7a9e', '#7ee8fa', '#ffffff', '#ffb84d', '#c4b5fd', '#86efac', '#ff9f43'];
    for (let i = 0; i < 84; i++) {
      const el = document.createElement('i');
      el.className = 'cp';
      const w = 12 + rnd() * 14;
      const h = 18 + rnd() * 22;
      const color = palette[Math.floor(rnd() * palette.length)];
      const round = rnd() < 0.26;
      el.style.width = `${n3(w)}px`;
      el.style.height = `${n3(h)}px`;
      el.style.background = color;
      el.style.borderRadius = round ? '50%' : '4px';
      if (rnd() < 0.25) {
        el.style.boxShadow = '0 0 14px rgba(255,255,255,.35)';
      }
      sel.confettiEl.appendChild(el);
      const angle = rnd() * Math.PI * 2;
      const speed = 320 + rnd() * 680;
      confetti.push({
        el,
        vx: Math.cos(angle) * speed * (0.82 + rnd() * 0.36),
        vy: Math.sin(angle) * speed * 0.82 - 220 - rnd() * 200,
        gravity: 880 + rnd() * 480,
        rot0: rnd() * 360,
        spin: (rnd() - 0.5) * 900,
        flipFreq: 5 + rnd() * 9,
        flipPhase: rnd() * 6.28,
        drag: 0.22 + rnd() * 0.12,
        delay: rnd() * 0.035,
      });
    }
  }

  /* ------------------------------ flash/blackout ------------------------- */

  const flashEl = $('#flash');
  const blackoutEl = $('#blackout');

  /* =========================================================================
     UPDATE
     ========================================================================= */

  function updateBeat(t) {
    const slot = beat.schedule.find(([a, b]) => t >= a && t <= b);
    if (!slot) {
      beat.el.style.opacity = '0';
      setVis(beat.el, false);
      beat.lastVisible = false;
      return;
    }
    const [a, b, label] = slot;
    if (beat.current !== label) {
      beat.text.textContent = label;
      beat.current = label;
    }
    const pIn = seg(t, a, a + 0.2);
    const pOut = 1 - seg(t, b - 0.15, b);
    const op = Math.min(clamp(pIn * 2.2), clamp(pOut * 1.7));
    const s = lerp(0.7, 1, easeOutBack(pIn, 2.1)) * lerp(0.94, 1, easeOutCubic(pOut));
    const y = lerp(-16, 0, easeOutCubic(pIn));
    setVis(beat.el, true);
    beat.el.style.opacity = n3(op);
    beat.el.style.transform = `translate3d(0, ${n3(y)}px, 0) scale(${n3(s)})`;
  }

  function updateOpening(t) {
    const active = t >= 0.06 && t <= 6.32;
    showOverlay(opening.overlay, active);
    if (!active) return;

    const out = easeInCubic(seg(t, 6.02, 6.28));
    opening.wrap.style.opacity = n3(1 - out);
    opening.wrap.style.transform = `translate3d(0, ${n3(-22 * out)}px, 0) scale(${n3(1 - 0.025 * out)})`;

    // 1) Auto-tuned "HUSS! HUSS! HUSS!" chant lands on the three opening beats.
    const chantOutP = seg(t, 0.80, 0.95);
    const chantOutE = easeInCubic(chantOutP);
    opening.chant.style.opacity = n3(clamp((t - 0.04) * 10) * (1 - chantOutE));
    opening.chant.style.transform = `translate3d(0, ${n3(-30 * chantOutE)}px, 0) scale(${n3(1 - 0.07 * chantOutE)})`;
    opening.chantWords.forEach((sp, i) => {
      const st = [0.07, 0.26, 0.45][i];
      const p = seg(t, st, st + 0.24);
      const e = easeOutBack(p, 2.6);
      const age = Math.max(0, t - st);
      const bob = 1 + 0.045 * Math.sin(age * 15 + i * 1.5) * Math.exp(-age * 2.0);
      const y = (1 - easeOutCubic(p)) * 58 + Math.sin(age * 10 + i * 1.3) * 4;
      sp.style.opacity = n3(clamp(p * 3.5));
      sp.style.transform = `translate3d(0, ${n3(y)}px, 0) rotate(${n3([-5, 2, -3][i] + (1 - e) * -14)}deg) scale(${n3((0.35 + 0.65 * e) * bob)})`;
    });

    // 2) Then the valley-wide hook: EVERYONE'S SURE / BUT I'M UNSURE.
    const bP = seg(t, 0.94, 1.2);
    const bE = easeOutCubic(bP);
    opening.brand.style.opacity = n3(clamp(bP * 3) * (1 - out));
    opening.brand.style.transform = `translate3d(0, ${n3((1 - bE) * -24)}px, 0) scale(${n3(0.82 + 0.18 * easeOutBack(bP, 2.0))})`;

    const tP = seg(t, 1.28, 1.6);
    const tE = easeOutCubic(tP);
    opening.title.style.opacity = n3(clamp(tP * 3) * (1 - out));
    opening.title.style.transform = `translate3d(0, ${n3((1 - tE) * -38)}px, 0) rotate(${n3(lerp(-3, 0, tE))}deg) scale(${n3(lerp(0.68, 1, easeOutBack(tP, 2.4)) * (1 - 0.02 * out))})`;
    opening.community.style.transform = `translate3d(0, ${n3(4 * Math.sin((t - 1.3) * 2.6))}px, 0) scale(${n3(1 + 0.028 * Math.sin((t - 1.7) * 2.9))})`;

    const bandP = seg(t, 5.02, 5.3);
    const bandE = easeOutCubic(bandP);
    opening.band.style.opacity = n3(clamp(bandP * 3) * (1 - out));
    opening.band.style.transform = `translate3d(0, ${n3((1 - bandE) * 26)}px, 0) scale(${n3(0.86 + 0.14 * easeOutBack(bandP, 1.9))})`;

    const subP = seg(t, 1.62, 1.86);
    opening.sub.style.opacity = n3(clamp(subP * 3) * (1 - out));
    opening.sub.style.transform = `translate3d(0, ${n3((1 - easeOutCubic(subP)) * 16)}px, 0)`;
  }

  function updateCall(t) {
    const active = t >= 25.16 && t <= 27.2;
    showOverlay(call.overlay, active);
    if (!active) return;

    const inP = seg(t, 25.16, 25.5);
    const outP = seg(t, 27.0, 27.18);
    const eIn = easeOutCubic(inP);
    const eOut = easeInCubic(outP);
    const connected = t >= 26.19;
    const cAge = t - 26.19;
    const cKick = cAge >= 0 ? Math.exp(-cAge * 7.5) : 0;

    if (call.connected !== connected) {
      call.connected = connected;
      call.card.classList.toggle('connected', connected);
    }
    const kTxt = connected ? 'CONNECTED' : 'INCOMING CALL';
    if (call.kickerText !== kTxt) {
      call.kickerText = kTxt;
      call.kicker.innerHTML = `<i></i> ${kTxt}`;
    }
    const subTxt = connected ? 'You answered — be yourself.' : 'EM Interview Panel is calling…';
    if (call.subText !== subTxt) {
      call.subText = subTxt;
      call.sub.textContent = subTxt;
    }
    const timerTxt = connected ? `00:0${Math.min(9, Math.floor(Math.max(0, cAge)))}` : 'ringing…';
    if (call.timerText !== timerTxt) {
      call.timerText = timerTxt;
      call.timer.textContent = timerTxt;
    }

    call.card.style.opacity = n3(clamp(inP * 3.2) * (1 - eOut));
    call.card.style.transform = `translate3d(0, ${n3((1 - eIn) * -120 - eOut * 64)}px, 0) rotate(${n3(lerp(-4, 0, eIn) - 1.6 * eOut)}deg) scale(${n3(lerp(0.76, 1, easeOutBack(inP, 1.7)) * (1 + 0.028 * cKick) * (1 - 0.05 * eOut))})`;

    if (!connected) {
      const ringEnv = 1 - easeOutCubic(seg(t, 26.02, 26.2));
      const wiggle = Math.sin((t - 25.16) * 21) * 10 * ringEnv;
      const bounce = 1 + 0.035 * Math.sin((t - 25.16) * 10.5) * ringEnv;
      call.ring.style.transform = `rotate(${n3(wiggle)}deg) scale(${n3(bounce + 0.07 * cKick)})`;
      const p = (((t - 25.16) * 1.75) % 1 + 1) % 1;
      call.pulse.style.opacity = n3((1 - p) * 0.82 * (1 - seg(t, 26.02, 26.2)));
      call.pulse.style.transform = `scale(${n3(1 + 0.62 * p)})`;
    } else {
      call.ring.style.transform = `rotate(${n3(3 * Math.sin(cAge * 9) * cKick)}deg) scale(${n3(1 + 0.12 * cKick + 0.018 * Math.sin(cAge * 4.2))})`;
      call.pulse.style.opacity = n3(0.36 * Math.exp(-cAge * 3.4) + 0.1);
      call.pulse.style.transform = `scale(${n3(1.04 + 0.06 * Math.sin(cAge * 4.2))})`;
    }

    call.waves.forEach((bar, i) => {
      const h = connected
        ? 5 + 5 * Math.abs(Math.sin(cAge * 3.8 + i * 0.75))
        : 7 + 11 * Math.abs(Math.sin((t - 25.16) * 19 + i * 1.28));
      bar.style.height = `${n3(h)}px`;
    });
  }

  function updateInterview(t) {
    const active = t >= 27.34 && t <= 28.98;
    showOverlay(interview.overlay, active);
    if (!active) return;

    const chipP = seg(t, 27.36, 27.62);
    const chipOut = seg(t, 28.88, 28.98);
    interview.chip.style.opacity = n3(clamp(chipP * 3) * (1 - easeInCubic(chipOut)));
    interview.chip.style.transform = `translate3d(0, ${n3((1 - easeOutCubic(chipP)) * 18 - easeInCubic(chipOut) * 10)}px, 0) scale(${n3(0.82 + 0.18 * easeOutBack(chipP, 2.0))})`;

    // honesty stamp lands as "with full honesty" is spoken
    const stampP = seg(t, 28.08, 28.34);
    const stampOut = seg(t, 28.86, 28.98);
    const e = easeOutCubic(stampP);
    const hAge = t - 28.43;
    const pulse = hAge >= 0 ? Math.exp(-hAge * 4.2) : 0;
    const s = lerp(0.56, 1, easeOutBack(stampP, 2.2)) * (1 + 0.026 * pulse * Math.sin(t * 15));
    interview.stamp.style.opacity = n3(clamp(stampP * 4) * (1 - easeInCubic(stampOut)));
    interview.stamp.style.transform = `translate3d(0, ${n3((1 - e) * 32 - easeInCubic(stampOut) * 18)}px, 0) rotate(${n3(lerp(-4, -1.2, e))}deg) scale(${n3(s)})`;
    interview.stamp.style.boxShadow = `0 28px 70px rgba(0, 0, 0, 0.56), 0 0 ${n3(64 + 40 * pulse)}px rgba(255, 190, 80, ${n3(0.26 + 0.26 * pulse)}), inset 0 2px 0 rgba(255, 255, 255, 0.16)`;
    interview.stamp.style.borderColor = `rgba(255, 209, 102, ${n3(Math.min(1, 0.82 + 0.18 * pulse))})`;
  }

  function updateCaptions(t) {
    for (const ch of captionChunks) {
      const active = t >= ch.start - 0.035 && t <= ch.end + 0.012;
      if (!active) {
        if (ch.el.style.visibility !== 'hidden') {
          ch.el.style.visibility = 'hidden';
          ch.el.style.opacity = '0';
        }
        continue;
      }

      const inP = seg(t, ch.start - 0.035, ch.start + 0.05);
      const outP = 1 - seg(t, ch.end - 0.06, ch.end);
      const op = Math.min(clamp(inP * 1.8), clamp(outP * 1.6));
      if (op <= 0.002) {
        ch.el.style.visibility = 'hidden';
        ch.el.style.opacity = '0';
        continue;
      }

      ch.el.style.visibility = 'visible';
      ch.el.style.opacity = n3(op);
      const cy = lerp(18, 0, easeOutCubic(inP)) + lerp(0, -14, 1 - easeOutCubic(outP));
      const cs = lerp(0.92, 1, easeOutBack(inP, 1.4)) * lerp(0.97, 1, outP);

      // Center the currently revealed words so the phrase never sits left-heavy
      // while it is still building.
      let visCount = 0;
      let visW = 0;
      for (let i = 0; i < ch.words.length; i++) {
        if (t >= ch.words[i].start - 0.015) {
          visCount++;
          visW += (ch.wordWidths && ch.wordWidths[i]) || 0;
        }
      }
      if (visCount > 0) visW += (ch.gapPx || 0) * (visCount - 1);
      const ox = -visW / 2;
      ch.el.style.transformOrigin = `${n3(visW / 2)}px 80%`;
      ch.el.style.transform = `translate3d(${n3(ox)}px, ${n3(cy)}px, 0) scale(${n3(cs)})`;

      // find the last word whose start is <= t
      let hotIndex = -1;
      for (let i = 0; i < ch.words.length; i++) {
        if (t >= ch.words[i].start - 0.015) hotIndex = i;
      }

      ch.words.forEach((w, i) => {
        const visible = t >= w.start - 0.015;
        if (!visible) {
          if (w.el.style.opacity !== '0') w.el.style.opacity = '0';
          w.el.classList.remove('hot');
          return;
        }
        const age = Math.max(0, t - w.start);
        const p = clamp((age + 0.015) / 0.135);
        const e = easeOutCubic(p);
        const b = easeOutBack(p, 2.6);
        const isHot = i === hotIndex;
        const pop = 1 - e;
        const y = pop * 30;
        const sc = (0.62 + 0.38 * b) * (isHot ? 1.035 : 1);
        const rot = pop * -3 + (isHot ? -0.8 : 0);
        w.el.style.opacity = n3(clamp(p * 3));
        w.el.style.transform = `translate3d(0, ${n3(y)}px, 0) rotate(${n3(rot)}deg) scale(${n3(sc)})`;
        if (w.el.classList.contains('hot') !== isHot) w.el.classList.toggle('hot', isHot);
      });
    }
  }

  function updateDoubts(t) {
    let any = false;
    doubtEls.forEach((d, i) => {
      const start = d.start;
      const end = 20.06 + i * 0.085;
      if (t < start - 0.02 || t > end + 0.12) {
        d.el.style.opacity = '0';
        setVis(d.el, false);
        return;
      }
      any = true;
      const pIn = seg(t, start - 0.02, start + 0.2);
      const pOut = 1 - seg(t, end - 0.16, end + 0.06);
      const age = Math.max(0, t - start);
      const s = lerp(0.25, 1, easeOutBack(pIn, 2.4)) * (1 + 0.022 * Math.sin(age * 11 + i * 1.9));
      const rot = d.rot + Math.sin(age * 8.2 + i * 1.3) * 1.5 + (1 - easeOutCubic(pIn)) * (i % 2 === 0 ? -8 : 8);
      const y = Math.sin(age * 4.6 + i * 1.4) * 5 - (1 - pOut) * 14;
      d.el.style.visibility = 'visible';
      d.el.style.opacity = n3(clamp(pIn * 3) * clamp(pOut * 1.8));
      d.el.style.transform = `translate3d(0, ${n3(y)}px, 0) rotate(${n3(rot)}deg) scale(${n3(s)})`;
    });
    setVis($('#doubt-layer'), any);
  }

  function updateGrowth(t) {
    const starts = [33.04, 33.99, 34.69];
    const ends = [33.92, 34.62, 35.64];
    const active = t >= starts[0] - 0.04 && t <= ends[2] + 0.04;
    setVis($('#growth-layer'), active);
    if (!active) return;
    const baseRots = [-5, 4, -2];
    const cards = $$('.skill-card');
    cards.forEach((card, i) => {
      const start = starts[i];
      const end = ends[i];
      if (t < start - 0.01 || t > end + 0.025) {
        card.style.opacity = '0';
        return;
      }
      const p = seg(t, start, start + 0.2);
      const out = 1 - easeInCubic(seg(t, end - 0.11, end));
      const age = Math.max(0, t - start);
      const e = easeOutCubic(p);
      const s = lerp(0.5, 1, easeOutBack(p, 2.3));
      const rot = baseRots[i] * clamp(e * 1.15) + (1 - e) * (i === 1 ? 9 : -9) + Math.sin(age * 2.6 + i * 1.7) * 0.9;
      const y = (1 - e) * 38 + Math.sin(age * 2.8 + i * 2.2) * 4 - (1 - out) * 8;
      card.style.opacity = n3(clamp(p * 3) * clamp(out * 1.8));
      card.style.transform = `translate3d(0, ${n3(y)}px, 0) rotate(${n3(rot)}deg) scale(${n3(s)})`;
      const bar = $('.sc-bar i', card);
      const bp = easeOutCubic(seg(t, start + 0.06, start + 0.34));
      bar.style.transform = `scaleX(${n3(0.18 + 0.82 * bp)})`;
    });
  }

  function updateIG(t) {
    const active = t >= 10.42 && t <= 17.52;
    showOverlay(ig.overlay, active);
    if (!active) return;

    // phone entrance / exit
    const inP = seg(t, 10.42, 10.84);
    const outP = seg(t, 17.32, 17.5);
    const outE = easeInCubic(outP);
    const baseOp = clamp(inP * 4) * (1 - outE);
    const baseY = lerp(540, 0, easeOutBack(inP, 1.15)) - 80 * outE;
    const baseS = lerp(0.9, 1, easeOutCubic(inP)) * (1 - 0.04 * outE);
    const baseRot = lerp(6, 0, easeOutCubic(inP)) - 4 * outE;

    const land = seg(t, 10.8, 11.02);
    const landKick = land > 0 && land < 1 ? Math.sin(land * Math.PI) : 0;
    const openKickAge = t >= igOpenWordStart ? t - igOpenWordStart : -1;
    const openKick = openKickAge >= 0 ? Math.exp(-openKickAge * 6.5) : 0;
    const phoneS = baseS + 0.014 * landKick + 0.024 * openKick;
    ig.phone.style.opacity = n3(baseOp);
    ig.phone.style.transform = `translate3d(0, ${n3(baseY)}px, 0) rotate(${n3(baseRot)}deg) scale(${n3(phoneS)})`;

    // splash screen
    const splashOp = 1 - easeInOutCubic(seg(t, 10.66, 11.02));
    ig.splash.style.opacity = n3(splashOp);
    setVis(ig.splash, splashOp > 0.002);
    ig.spinner.style.transform = `rotate(${n3(t * 430)}deg)`;

    // feed settles under the splash
    const revealP = easeOutQuint(seg(t, 10.58, 11.06));
    ig.post.style.transform = `translate3d(0, ${n3((1 - revealP) * 20)}px, 0) scale(${n3(0.95 + 0.05 * revealP)})`;
    ig.post.style.opacity = n3(0.2 + 0.8 * revealP);

    // post header highlight: "There it was... CSITAN"
    const headIn = seg(t, igPostStart - 0.01, igPostStart + 0.16);
    const headOut = 1 - seg(t, 12.34, 12.58);
    const headEnv = Math.min(easeOutCubic(headIn), headOut);
    const headGlow = headEnv * (0.8 + 0.2 * Math.sin((t - igPostStart) * 14));
    ig.head.style.background = `rgba(255, 209, 102, ${n3(0.13 * headGlow)})`;
    ig.head.style.boxShadow = headGlow > 0.002
      ? `inset 0 0 0 2.5px rgba(255,209,102,${n3(0.82 * headGlow)}), 0 0 26px rgba(255,190,80,${n3(0.18 * headGlow)})`
      : 'none';
    ig.handle.style.transformOrigin = '30% 50%';
    ig.handle.style.transform = `scale(${n3(1 + 0.055 * headGlow)})`;
    ig.verified.style.transform = `scale(${n3(1 + 0.22 * headGlow)})`;
    ig.verified.style.boxShadow = `0 0 0 ${n3(2 + 5 * headGlow)}px rgba(96, 165, 250, ${n3(0.28 + 0.25 * headGlow)}), 0 0 ${n3(18 * headGlow)}px rgba(255, 209, 102, ${n3(0.8 * headGlow)})`;

    // community framing across the post: "One Community ... Kathmandu Valley"
    const commEnv = easeOutCubic(seg(t, 11.86, 12.12)) * (1 - seg(t, 16.56, 16.74));
    const commAge = t - igCommunityStart;
    const commPop = commAge >= 0 ? Math.exp(-commAge * 4.8) : 0;
    const valleyAge = t - igValleyStart;
    const valleyPop = valleyAge >= 0 ? Math.exp(-valleyAge * 5.2) : 0;
    const wave = commEnv * (0.6 + 0.4 * Math.sin((t - 11.9) * 12));
    const titleScale = 1 + 0.02 * wave + 0.055 * commPop + 0.03 * valleyPop + 0.055 * openKick;
    ig.title.style.transform = `rotate(${n3(-1.0 * commEnv - 1.0 * commPop + 0.35 * Math.sin((t - 11.9) * 2.2) * (1 - commEnv))}deg) scale(${n3(titleScale)})`;
    ig.titleEm.style.textShadow = `0 7px 0 #6b2a00, 0 0 ${n3(26 + 34 * wave + 28 * commPop + 24 * valleyPop + 30 * openKick)}px rgba(255, 190, 80, ${n3(0.32 + 0.3 * wave + 0.14 * commPop)})`;

    const kMix = clamp(commPop * 0.85 + valleyPop * 0.55 + commEnv * 0.12);
    ig.kicker.style.color = `rgb(${Math.round(lerp(143, 255, kMix))}, ${Math.round(lerp(233, 209, kMix))}, ${Math.round(lerp(255, 102, kMix))})`;
    ig.kicker.style.transform = `scale(${n3(1 + 0.035 * commPop + 0.022 * valleyPop)})`;
    ig.sub.style.transform = `scale(${n3(1 + 0.04 * valleyPop + 0.02 * commPop)})`;

    // "EM FORM OPEN" banner lands as the form line arrives
    const openP = seg(t, igBannerStart, igBannerStart + 0.26);
    const bannerOut = easeInCubic(seg(t, 17.28, 17.44));
    const be = easeOutCubic(openP);
    ig.openBanner.style.opacity = n3(clamp(openP * 4) * (1 - bannerOut));
    ig.openBanner.style.transform = `translate3d(0, ${n3((1 - be) * 34 - bannerOut * 14)}px, 0) rotate(${n3(lerp(-3, -0.8, be))}deg) scale(${n3(lerp(0.55, 1, easeOutBack(openP, 2.2)) * (1 + 0.04 * openKick))})`;

    ig.media.style.boxShadow = commEnv > 0.002 || openKick > 0.002
      ? `inset 0 0 0 3px rgba(255,209,102,${n3(Math.min(1, 0.5 * commEnv + 0.42 * openKick))}), inset 0 0 90px rgba(255,180,70,${n3(0.16 * commEnv + 0.12 * openKick)})`
      : 'none';

    // glint sweeps: "Community" and "EM FORM OPEN"
    let glintA = -1;
    let glintB = -1;
    let glintPeak = 0.7;
    if (t >= 12.82 && t <= 13.24) {
      glintA = 12.82;
      glintB = 13.24;
      glintPeak = 0.72;
    } else if (t >= 17.02 && t <= 17.48) {
      glintA = 17.02;
      glintB = 17.48;
      glintPeak = 0.96;
    }
    if (glintA >= 0) {
      const gl = seg(t, glintA, glintB);
      const gx = lerp(-220, 840, easeInOutCubic(gl));
      ig.glint.style.opacity = n3(Math.sin(gl * Math.PI) * glintPeak);
      ig.glint.style.transform = `skewX(-19deg) translateX(${n3(gx)}px)`;
    } else {
      ig.glint.style.opacity = '0';
    }
  }

  function updateForm(t) {
    const active = t >= 22.28 && t <= 24.97;
    showOverlay(form.overlay, active);
    if (!active) return;

    const phase1 = t < 23.06;
    const inP = phase1 ? seg(t, 22.28, 22.54) : seg(t, 23.0, 23.24);
    const outP = phase1 ? seg(t, 22.94, 23.06) : seg(t, 24.82, 24.96);
    const op = clamp(inP * 3.2) * (1 - easeInCubic(outP));
    const enterY = (1 - easeOutBack(inP, 1.25)) * (phase1 ? 460 : 400);
    const exitY = -60 * easeInCubic(outP);
    const exitS = 1 - 0.05 * easeInCubic(outP);
    const landKick = phase1
      ? 0
      : Math.sin(clamp(seg(t, 24.36, 24.61)) * Math.PI) * -0.018;
    const baseScale = lerp(0.93, 1, easeOutCubic(inP)) + landKick;
    form.card.style.opacity = n3(op);
    form.card.style.transform = `translate3d(0, ${n3(enterY + exitY)}px, 0) scale(${n3(baseScale * exitS)})`;

    const clickT = formClickT;
    const sent = t >= 24.62;

    if (phase1) {
      // fields fill in fast under "So I filled it."
      let doneCount = 0;
      form.fields.forEach((f, i) => {
        const st = fieldStart[i];
        const p = seg(t, st, st + 0.19);
        if (t >= st + 0.05) doneCount++;
        const e = easeOutCubic(p);
        f.el.style.opacity = n3(clamp(p * 3));
        f.el.style.transform = `translate3d(0, ${n3((1 - e) * 26)}px, 0) scale(${n3(0.96 + 0.04 * e)})`;
        const cp = seg(t, st + 0.055, st + 0.17);
        f.check.style.opacity = n3(clamp(cp * 3));
        f.check.style.transform = `scale(${n3(lerp(0.2, 1, easeOutBack(cp, 2.0)))})`;
      });

      setVis(form.fieldsWrap, true);
      form.fieldsWrap.style.opacity = '1';
      setVis(form.ready, false);

      const typedP = seg(t, 22.5, 22.94);
      const chars = Math.floor(typedP * whyText.length + 0.0001);
      if (form.why.textContent.length !== chars) form.why.textContent = whyText.slice(0, chars);
      form.caret.style.opacity = (Math.floor(t * 18) % 2 === 0 ? '1' : '0.18');

      const prog = seg(t, 22.38, 22.96);
      const pct = Math.round(lerp(6, 94, easeInOutCubic(prog)));
      form.progress.style.width = `${pct}%`;
      form.percent.textContent = `${pct}%`;

      form.button.className = 'submit-btn';
      if (lastName !== 'SUBMIT APPLICATION') {
        lastName = 'SUBMIT APPLICATION';
        form.label.textContent = lastName;
      }
      form.button.style.transform = 'scale(1)';
      form.button.style.boxShadow = '';
      form.cursor.style.opacity = '0';
      form.ring.style.opacity = '0';
      form.shine.style.transform = 'skewX(-18deg) translateX(-500px)';
      return;
    }

    // phase 3: ready to submit
    setVis(form.fieldsWrap, false);
    form.fieldsWrap.style.opacity = '0';
    setVis(form.ready, true);
    const readyIn = easeOutCubic(seg(t, 23.04, 23.24));
    form.ready.style.opacity = n3(readyIn);
    form.ready.style.transform = `translate3d(0, ${n3((1 - readyIn) * 14)}px, 0) scale(${n3(0.96 + 0.04 * readyIn)})`;
    form.progress.style.width = '99%';
    form.percent.textContent = '99%';
    form.caret.style.opacity = '0';

    let label = 'SUBMIT APPLICATION';
    let cls = 'submit-btn';
    if (t >= clickT) {
      if (!sent) {
        label = 'SUBMITTING…';
        cls = 'submit-btn sending';
      } else {
        label = 'APPLICATION SENT  ✓';
        cls = 'submit-btn sent';
      }
    }
    if (lastName !== label) {
      lastName = label;
      form.label.textContent = label;
    }
    if (form.button.className !== cls) form.button.className = cls;

    // cursor glides in, clicks, fades
    const moveP = easeInOutCubic(seg(t, 24.22, 24.5));
    const cx = lerp(770, 600, moveP);
    const cy = lerp(748, 878, moveP);
    const cursorOp = seg(t, 24.18, 24.25) * (1 - seg(t, 24.72, 24.86));
    const press = Math.exp(-Math.pow((t - (clickT + 0.035)) / 0.07, 2));
    form.cursor.style.opacity = n3(cursorOp);
    form.cursor.style.transform = `translate3d(${n3(cx)}px, ${n3(cy)}px, 0) scale(${n3(1 - 0.16 * press)})`;

    const ringAge = t - clickT;
    if (ringAge >= 0 && ringAge < 0.42) {
      const rp = ringAge / 0.42;
      form.ring.style.opacity = n3((1 - rp) * 0.95);
      form.ring.style.transform = `scale(${n3(0.45 + 1.9 * easeOutCubic(rp))})`;
    } else {
      form.ring.style.opacity = '0';
    }

    // button pulse + press + final glow
    const prePulse = (0.5 + 0.5 * Math.sin((t - 24.14) * 12)) * seg(t, 24.14, 24.28) * (t < clickT ? 1 : 0);
    const pressScale = 1 - 0.075 * press;
    const rebound = t >= clickT ? Math.exp(-(t - clickT) * 7) * Math.sin((t - clickT) * 24) * 0.035 : 0;
    const sentScale = sent ? 1 + 0.02 * Math.exp(-(t - 24.62) * 8) : 1;
    const btnScale = pressScale * (1 + 0.014 * prePulse + rebound) * sentScale;
    form.button.style.transform = `scale(${n3(btnScale)})`;

    if (cls === 'submit-btn') {
      form.button.style.boxShadow = `0 10px 0 #7e2c3e, 0 24px 46px rgba(255,145,70,${n3(0.34 + 0.22 * prePulse)}), inset 0 2px 0 rgba(255,255,255,.66)`;
    } else if (cls.includes('sending')) {
      form.button.style.boxShadow = '0 8px 0 #080b1e, inset 0 0 0 2px rgba(126,232,250,.42), 0 0 44px rgba(126,232,250,.36)';
    } else {
      form.button.style.boxShadow = '0 8px 0 #0d5c44, 0 18px 42px rgba(52,211,153,.44), inset 0 2px 0 rgba(255,255,255,.5)';
    }

    // sheen runs before the click
    let shineX = -520;
    const shP = (t - 24.02) / 0.52;
    if (t >= 24.02 && shP <= 1) shineX = lerp(-520, 860, easeInOutCubic(shP));
    form.shine.style.transform = `skewX(-18deg) translateX(${n3(shineX)}px)`;
  }

  function updateSplit(t) {
    const active = t >= 35.74 && t <= 39.0;
    showOverlay(split.overlay, active);
    if (!active) return;

    const outP = seg(t, 38.84, 38.99);
    const fade = 1 - easeInCubic(outP);

    // left label: BEFORE / UNSURE  ("I walked in unsure.")
    {
      const st = 35.82;
      const p = seg(t, st, st + 0.24);
      const e = easeOutCubic(p);
      const bob = Math.sin((t - st) * 2.3) * 3;
      split.left.style.opacity = n3(clamp(p * 3) * fade);
      split.left.style.transform = `translate3d(${n3((1 - e) * -46)}px, ${n3((1 - e) * 18 + bob)}px, 0) rotate(${n3(lerp(-5, -1.4, e))}deg) scale(${n3(0.72 + 0.28 * easeOutBack(p, 2.0))})`;
    }

    // right label: AFTER / CONFIDENT  ("I walked out...")
    {
      const st = splitOutStart - 0.02;
      const p = seg(t, st, st + 0.25);
      const e = easeOutCubic(p);
      const bob = Math.sin((t - st) * 2.4 + 1.1) * 3;
      split.right.style.opacity = n3(clamp(p * 3) * fade);
      split.right.style.transform = `translate3d(${n3((1 - e) * 46)}px, ${n3((1 - e) * 18 + bob)}px, 0) rotate(${n3(lerp(5, 1.4, e))}deg) scale(${n3(0.72 + 0.28 * easeOutBack(p, 2.0))})`;
    }

    // seam
    {
      const dp = seg(t, 35.78, 36.24);
      split.divider.style.opacity = n3(clamp(dp * 2) * fade);
      split.divider.style.transform = `scaleY(${n3(easeOutCubic(dp))})`;
      const arp = seg(t, splitOutStart + 0.02, splitOutStart + 0.27);
      const aw = Math.sin((t - splitOutStart) * 2.9) * 4;
      split.arrow.style.opacity = n3(clamp(arp * 3) * fade);
      split.arrow.style.transform = `translate3d(${n3(aw)}px, 0, 0) scale(${n3(0.3 + 0.7 * easeOutBack(arp, 2.4))}) rotate(${n3(lerp(-18, 0, easeOutCubic(arp))) + Math.sin((t - splitOutStart) * 2.9) * 2}deg)`;
    }
  }

  function updateSel(t) {
    const active = t >= 29.03 && t <= 31.15;
    showOverlay(sel.overlay, active);
    if (!active) return;

    // ---------------- pending phase: ONE WEEK LATER… ----------------
    const pendingOut = 1 - easeInCubic(seg(t, 29.69, 29.82));
    const pendingActive = t < 29.86 && pendingOut > 0.002;
    setVis(sel.pending, pendingActive);
    sel.pending.style.opacity = n3(pendingOut);

    if (pendingActive) {
      // kicker "ONE WEEK LATER…"
      const kp = seg(t, 29.06, 29.28);
      const ke = easeOutCubic(kp);
      sel.kicker.style.opacity = n3(clamp(kp * 3) * (1 - 0.4 * seg(t, 29.62, 29.76)));
      sel.kicker.style.transform = `translate3d(0, ${n3((1 - ke) * 30 + Math.sin((t - 29.06) * 2.4) * 3)}px, 0) rotate(${n3((1 - ke) * -4)}deg) scale(${n3(0.72 + 0.28 * easeOutBack(kp, 2.2))})`;

      // status card
      const cp = seg(t, 29.12, 29.38);
      const ce = easeOutCubic(cp);
      const ready = t >= 29.56;
      const cardS = 0.86 + 0.14 * easeOutBack(cp, 1.6) + (ready ? 0.012 * Math.sin((t - 29.56) * 16) * Math.exp(-(t - 29.56) * 2.5) : 0);
      sel.card.style.opacity = n3(clamp(cp * 3) * (ready ? 1 : 0.96));
      sel.card.style.transform = `translate3d(0, ${n3((1 - ce) * 50)}px, 0) rotate(${n3((1 - ce) * 2.2)}deg) scale(${n3(cardS)})`;
      sel.card.style.borderColor = ready ? `rgba(255, 209, 102, ${n3(0.7 + 0.2 * Math.sin(t * 24))})` : 'rgba(126, 232, 250, 0.36)';

      const newTitle = ready ? 'Decision ready!' : 'Reviewing your application';
      if (sel.title2.textContent !== newTitle) sel.title2.textContent = newTitle;
      sel.title2.style.color = ready ? '#ffe08a' : '#ffffff';

      const fillP = seg(t, 29.16, 29.54);
      sel.bar.style.width = ready ? '100%' : `${n3(lerp(16, 88, easeInOutCubic(fillP)))}%`;
      sel.bar.style.background = ready
        ? 'linear-gradient(90deg, #ffd166, #ffe9a8)'
        : 'linear-gradient(90deg, #7ee8fa 0%, #8b7bff 58%, #ffd166 100%)';
      sel.bar.style.boxShadow = ready
        ? '0 0 28px rgba(255, 209, 102, 0.75)'
        : '0 0 22px rgba(126, 232, 250, 0.5)';

      sel.dots.forEach((dot, i) => {
        if (ready) {
          dot.style.background = '#ffd166';
          dot.style.opacity = '1';
          dot.style.transform = 'scale(1)';
        } else {
          const w = 0.5 + 0.5 * Math.sin((t - 29.13) * 11 - i * 0.9);
          dot.style.background = '#7ee8fa';
          dot.style.opacity = n3(0.3 + 0.7 * w);
          dot.style.transform = `scale(${n3(0.8 + 0.35 * w)})`;
        }
      });
    }

    // ---------------- result burst: SELECTED! ----------------
    const burstT = 29.78;
    const resOut = 1 - easeInCubic(seg(t, 31.0, 31.14));
    const resActive = t >= burstT - 0.02 && resOut > 0.002;
    setVis(sel.result, resActive);
    sel.result.style.opacity = n3(resOut);

    const age = t - burstT;
    // rays
    const rayIn = seg(t, burstT, burstT + 0.13);
    const rayOut = 1 - seg(t, 30.88, 31.14);
    const rayOp = rayIn * rayOut * (0.06 + 0.5 * Math.exp(-Math.max(0, age) * 2.2));
    sel.rays.style.opacity = n3(rayOp);
    sel.rays.style.transform = `rotate(${n3(age * 22)}deg) scale(${n3(0.82 + 0.26 * easeOutCubic(seg(t, burstT, burstT + 0.5)))})`;
    setVis(sel.rays, rayOp > 0.002);

    if (resActive) {
      const tp = seg(t, burstT - 0.01, burstT + 0.3);
      const topE = easeOutCubic(seg(t, burstT - 0.01, burstT + 0.2));
      sel.resultTop.style.opacity = n3(clamp(tp * 3));
      sel.resultTop.style.transform = `translate3d(0, ${n3((1 - topE) * -26 + Math.sin(Math.max(0, age) * 3.1) * 3)}px, 0) scale(${n3(0.72 + 0.28 * easeOutBack(tp, 2.2))})`;

      const bp = seg(t, burstT - 0.01, burstT + 0.28);
      const badgeBounce = t >= burstT + 0.24 ? Math.exp(-(t - burstT - 0.24) * 5) * Math.sin((t - burstT - 0.24) * 18) * 0.07 : 0;
      sel.badge.style.transform = `translate3d(0, ${n3((1 - easeOutCubic(bp)) * -18)}px, 0) rotate(${n3(lerp(-40, 0, easeOutBack(bp, 2.5)) + Math.sin(Math.max(0, age) * 2.6) * 2.4)}deg) scale(${n3(lerp(0.2, 1, easeOutBack(bp, 2.6)) + badgeBounce)})`;

      const rp = seg(t, burstT + 0.05, burstT + 0.3);
      sel.ribbon.style.opacity = n3(clamp(rp * 3));
      sel.ribbon.style.transform = `translate3d(0, ${n3((1 - easeOutCubic(rp)) * 20)}px, 0) scale(${n3(0.7 + 0.3 * easeOutBack(rp, 2.2))})`;

      const titleP = seg(t, burstT - 0.025, burstT + 0.28);
      const te = easeOutCubic(titleP);
      const settle = 1 + 0.022 * Math.sin(Math.max(0, age) * 8.2) * seg(t, burstT + 0.22, burstT + 0.42);
      const tScale = lerp(0.28, 1, easeOutBack(titleP, 2.9)) * settle;
      sel.title.style.opacity = n3(clamp(titleP * 4));
      sel.title.style.transform = `translate3d(0, ${n3((1 - te) * 62)}px, 0) rotate(${n3(lerp(-7, -1.2, te) + Math.sin(Math.max(0, age) * 3.4) * 0.8)}deg) scale(${n3(tScale)})`;

      const sp = seg(t, burstT + 0.14, burstT + 0.38);
      sel.sub.style.opacity = n3(clamp(sp * 3));
      sel.sub.style.transform = `translate3d(0, ${n3((1 - easeOutCubic(sp)) * 18)}px, 0) scale(${n3(0.8 + 0.2 * easeOutBack(sp, 2.0))})`;
    }

    // confetti burst
    const confActive = t >= burstT - 0.02 && t <= 31.14;
    setVis(sel.confettiEl, confActive);
    if (confActive) {
      for (const c of confetti) {
        const dt = t - burstT - c.delay;
        if (dt < -0.02 || dt > 1.26) {
          c.el.style.opacity = '0';
          continue;
        }
        const d = Math.max(0, dt);
        const drag = 1 - Math.min(0.42, c.drag * d * 2);
        // simple ballistic burst with a gentle outward drag
        const x = 540 + c.vx * (d - 0.5 * c.drag * d * d) * 1.9;
        const y = 820 + c.vy * d + 0.5 * c.gravity * d * d;
        const rot = c.rot0 + c.spin * d;
        const flip = 0.25 + 0.75 * Math.abs(Math.cos(c.flipPhase + d * c.flipFreq));
        const op = clamp((dt + 0.02) / 0.045) * (1 - seg(d, 1.02, 1.26));
        c.el.style.opacity = n3(op);
        c.el.style.transform = `translate3d(${n3(x)}px, ${n3(y)}px, 0) rotate(${n3(rot)}deg) scaleY(${n3(flip * drag)})`;
      }
    }
  }

  function updateCTA(t) {
    const active = t >= 40.7;
    showOverlay(cta.overlay, active);
    if (!active) return;

    const cardP = seg(t, 40.7, 41.12);
    const ce = easeOutCubic(cardP);
    const breathe = 1 + 0.004 * Math.sin((t - 41) * 2.5);
    const cardY = lerp(96, 0, easeOutBack(cardP, 1.15));
    const cardS = lerp(0.92, 1, easeOutCubic(cardP)) * breathe;
    const cardOp = clamp(cardP * 4);
    cta.card.style.opacity = n3(cardOp);
    cta.card.style.transform = `translate3d(0, ${n3(cardY)}px, 0) scale(${n3(cardS)})`;

    // header is part of the card entrance
    cta.head.style.opacity = n3(seg(t, 40.88, 41.06));
    cta.head.style.transform = `translate3d(0, ${n3((1 - easeOutCubic(seg(t, 40.88, 41.08))) * 14)}px, 0)`;

    // pill
    {
      const p = popTransform(t, 40.96, 0.22, 20, 0, 2.0);
      cta.pill.style.opacity = n3(p.opacity);
      cta.pill.style.transform = p.transform;
    }

    // "EM FORM:"
    {
      const p = popTransform(t, 41.0, 0.24, 28, -2, 2.2);
      cta.titleSmall.style.opacity = n3(p.opacity);
      cta.titleSmall.style.transform = p.transform;
    }

    // "OPEN" lands on the spoken word "open" with a shockwave pop + gentle idle pulse
    {
      const p = seg(t, 42.13, 42.4);
      const e = easeOutCubic(p);
      const idle = 1 + 0.016 * Math.sin((t - 42.15) * 5.2) * seg(t, 42.34, 42.64);
      const s = lerp(0.3, 1, easeOutBack(p, 2.75)) * idle;
      cta.titleBig.style.opacity = n3(clamp(p * 4));
      cta.titleBig.style.transform = `translate3d(0, ${n3((1 - e) * 34)}px, 0) rotate(${n3(lerp(-4, 0, e) + Math.sin((t - 42.15) * 2.1) * 0.5)}deg) scale(${n3(s)})`;
    }

    // tagline
    {
      const p = popTransform(t, 41.06, 0.24, 18, 0, 1.8);
      cta.tagline.style.opacity = n3(p.opacity);
      cta.tagline.style.transform = p.transform;
    }

    // button block: lands after "is open", pulses, and kicks on "Apply now"
    {
      const p = popTransform(t, 42.5, 0.26, 26, 0, 2.1);
      const wrap = cta.buttonWrap;
      void wrap;
      const alive = seg(t, 42.82, 43.06);
      const beat = 0.5 + 0.5 * Math.sin((t - 42.8) * 8.6);
      const kickAge = t >= 42.73 ? t - 42.73 : -1;
      const kick = kickAge >= 0 ? Math.exp(-kickAge * 6.5) : 0;
      const btnS = 1 + alive * 0.022 * beat + 0.06 * kick;
      cta.button.style.transform = `translate3d(0, ${n3(p.p > 0 ? (1 - easeOutCubic(p.p)) * 26 : 0)}px, 0) scale(${n3(p.p > 0 ? lerp(0.72, 1, easeOutBack(p.p, 2.1)) * btnS : btnS)})`;
      cta.button.style.opacity = n3(clamp(p.p * 3.5));
      cta.button.style.boxShadow = `0 11px 0 #7a2638, 0 ${18 + 10 * beat * alive + 8 * kick}px ${40 + 18 * beat * alive + 20 * kick}px rgba(255,135,60,${n3(0.36 + 0.14 * beat * alive + 0.2 * kick)}), inset 0 2px 0 rgba(255,255,255,.72)`;

      // arrow nudges forward with a loop
      const arrowLoop = 0.5 + 0.5 * Math.sin((t - 42.72) * 6.4);
      cta.btnArrow.style.transform = `translate3d(${n3(2 + 7 * arrowLoop)}px, 0, 0)`;

      // sweeping button shine
      const period = 1.32;
      const local = ((t - 42.66) % period + period) % period;
      const sp = local / 0.58;
      let sx = -500;
      if (t >= 42.66 && sp <= 1) sx = lerp(-500, 820, easeInOutCubic(sp));
      cta.btnShine.style.transform = `skewX(-18deg) translateX(${n3(sx)}px)`;
    }

    // handle row
    {
      const p = popTransform(t, 42.86, 0.24, 18, 0, 1.8);
      cta.handle.style.opacity = n3(p.opacity);
      cta.handle.style.transform = p.transform;
    }

    // QR footer
    {
      const p = popTransform(t, 42.98, 0.26, 24, 0, 1.7);
      cta.footer.style.opacity = n3(p.opacity);
      cta.footer.style.transform = p.transform;
    }

    // card sheen sweeps: one on "open / apply now", another near the ending hold
    let sheenOp = 0;
    let sheenX = -420;
    const runSheen = (a, b) => {
      const sp = seg(t, a, b);
      if (sp > 0 && sp < 1) {
        sheenOp = Math.sin(sp * Math.PI) * 0.95;
        sheenX = lerp(-420, 1480, easeInOutCubic(sp));
      }
    };
    runSheen(42.18, 42.86);
    runSheen(44.06, 44.62);
    cta.sheen.style.opacity = n3(sheenOp);
    cta.sheen.style.transform = `skewX(-18deg) translateX(${n3(sheenX)}px)`;

    // closing reminder once the final caption clears, holding through the end
    {
      const op = seg(t, 44.04, 44.24);
      const e = easeOutCubic(op);
      const idle = 1 + 0.014 * Math.sin((t - 44.08) * 5.0);
      cta.outro.style.opacity = n3(clamp(op * 2.2));
      cta.outro.style.transform = `translate3d(0, ${n3((1 - e) * 22)}px, 0) scale(${n3((0.78 + 0.22 * easeOutBack(op, 2.0)) * idle)})`;
    }

    // small twinkling sparks around the board
    for (let i = 0; i < ctaSparks.length; i++) {
      const sp = ctaSparks[i];
      const tt = t - 42.13;
      if (tt < 0) {
        sp.el.style.opacity = '0';
        continue;
      }
      const tw = 0.5 + 0.5 * Math.sin(tt * (2.2 + sp.base * 2.0) + sp.phase);
      sp.el.style.opacity = n3(seg(tt, 0, 0.5) * (0.18 + 0.72 * tw * tw));
      sp.el.style.transform = `translate3d(0, ${n3(Math.sin(tt * 1.3 + sp.phase) * 12)}px, 0) scale(${n3(0.55 + 0.65 * tw)})`;
    }
  }

  function updateFx(t) {
    // blackout around submit -> interview call reveal
    let black = 0;
    if (t >= 24.86 && t < 24.96) {
      black = easeInCubic(seg(t, 24.86, 24.96));
    } else if (t >= 24.96 && t < 25.06) {
      black = 1;
    } else if (t >= 25.06 && t <= 25.32) {
      black = 1 - easeOutCubic(seg(t, 25.06, 25.32));
    }
    blackoutEl.style.opacity = n3(black);

    // flashes: submit click + SELECTED burst
    let f1 = 0;
    if (t >= 24.55 && t < 24.6) f1 = easeOutQuad(seg(t, 24.55, 24.6)) * 0.72;
    else if (t >= 24.6 && t <= 24.84) f1 = (1 - easeOutCubic(seg(t, 24.6, 24.84))) * 0.72;

    let f2 = 0;
    if (t >= 29.78 && t < 29.83) f2 = easeOutQuad(seg(t, 29.78, 29.83)) * 0.6;
    else if (t >= 29.83 && t <= 30.14) f2 = (1 - easeOutCubic(seg(t, 29.83, 30.14))) * 0.6;

    const op = Math.max(f1, f2);
    flashEl.style.opacity = n3(op);
    if (f2 > f1) flashEl.style.background = '#ffedb8';
    else flashEl.style.background = '#ffffff';
  }

  function easeOutQuad(p) {
    const x = clamp(p);
    return 1 - (1 - x) * (1 - x);
  }

  // Auto-fit every caption chunk to a single line. Runs once, after fonts load.
  function fitCaptionSizes() {
    const MAX_W = 960; // inside the 1024px caption box, leaving room for stroke + hot scale
    for (const ch of captionChunks) {
      const el = ch.el;
      el.style.fontSize = '100px';
      for (const w of ch.words) w.el.style.transform = 'none';
      const gap = 32; // 0.32em at 100px
      const widths = ch.words.map((w) => w.el.getBoundingClientRect().width);
      const total = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, widths.length - 1);
      const fs = Math.min(96, (MAX_W / Math.max(1, total)) * 100);
      el.style.fontSize = `${fs.toFixed(2)}px`;
      ch.wordWidths = widths.map((w) => (w * fs) / 100);
      ch.gapPx = (gap * fs) / 100;
    }
  }

  function update(t) {
    const tt = clamp(t, 0, timings.duration);
    const ot = newToOld(tt);
    updateBeat(ot);
    updateOpening(tt);
    updateCaptions(tt);
    updateDoubts(ot);
    updateGrowth(ot);
    updateIG(ot);
    updateForm(ot);
    updateCall(ot);
    updateInterview(ot);
    updateSplit(ot);
    updateSel(ot);
    updateCTA(ot);
    updateFx(ot);
  }

  return {
    update,
    captionChunks,
    async preload() {
      const loads = [
        document.fonts.load('400 96px "Luckiest Guy"'),
        document.fonts.load('700 24px "Nunito"'),
        document.fonts.load('800 24px "Nunito"'),
        document.fonts.load('900 24px "Nunito"'),
        document.fonts.load('600 24px "Nunito"'),
      ];
      try {
        await Promise.all(loads);
        await document.fonts.ready;
      } catch (err) {
        console.warn('Font preload warning', err);
      }
      fitCaptionSizes();
    },
  };
}
