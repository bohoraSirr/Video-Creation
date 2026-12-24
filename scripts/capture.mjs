#!/usr/bin/env node
/**
 * Deterministic frame capture for APPLY SCARED.
 *
 * Serves the production build from ./dist, opens it in GPU-accelerated Chrome
 * with ?capture=1 (which disables preview autoplay), then for every frame:
 *   window.DirectorTimeline.setTime(frame / 30) -> one rAF -> CDP JPEG screenshot
 *
 * Usage:
 *   npm run build
 *   node scripts/capture.mjs [--workers=2] [--quality=96] [--start=0] [--end=1343]
 */
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const FRAMES_DIR = path.join(ROOT, 'frames');

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const TOTAL_FRAMES = 1344;

function arg(name, fallback) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

const workers = Math.max(1, parseInt(arg('workers', '2'), 10) || 2);
const quality = Math.max(60, Math.min(100, parseInt(arg('quality', '96'), 10) || 96));
const startFrame = Math.max(0, parseInt(arg('start', '0'), 10) || 0);
const endFrame = Math.min(TOTAL_FRAMES - 1, parseInt(arg('end', String(TOTAL_FRAMES - 1)), 10));

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  throw new Error('No Chrome/Edge binary found. Set CHROME_PATH to a Chromium-based browser.');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
};

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        let rel = decodeURIComponent(u.pathname);
        if (rel === '/' || rel === '') rel = '/index.html';
        const file = path.normalize(path.join(DIST, rel));
        if (!file.startsWith(DIST + path.sep) && file !== DIST) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        const data = await fs.readFile(file);
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        res.end(data);
      } catch (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function fmtTime(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

const qualityLabel = quality;
let doneCount = 0;
const totalToCapture = endFrame - startFrame + 1;
const stats = { started: Date.now(), lastLog: 0, errors: [] };

function logProgress(force = false) {
  const now = Date.now();
  if (!force && now - stats.lastLog < 5000) return;
  stats.lastLog = now;
  const elapsed = (now - stats.started) / 1000;
  const fps = doneCount / Math.max(0.001, elapsed);
  const eta = fps > 0 ? (totalToCapture - doneCount) / fps : 0;
  const pct = ((doneCount / totalToCapture) * 100).toFixed(1);
  console.log(`[capture] ${doneCount}/${totalToCapture} (${pct}%)  ${fps.toFixed(2)} fps  elapsed ${fmtTime(elapsed)}  eta ${fmtTime(eta)}`);
}

async function captureWorker(index, from, to, chromePath, baseUrl) {
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: [
      '--hide-scrollbars',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--enable-webgl',
      '--force-color-profile=srgb',
      '--force-device-scale-factor=1',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-features=CalculateNativeWinOcclusion',
    ],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (!txt.includes('favicon')) pageErrors.push(`console: ${txt}`);
      }
    });

    const t0 = Date.now();
    await page.goto(`${baseUrl}/?capture=1`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(
      () => window.__ready === true || Boolean(document.documentElement.dataset.error),
      null,
      { timeout: 180000 }
    );
    const bootErr = await page.evaluate(() => document.documentElement.dataset.error || window.__error || null);
    if (bootErr) throw new Error(`Boot failed in worker ${index}: ${bootErr}`);
    const info = await page.evaluate(() => {
      const c = document.getElementById('stage');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      let renderer = 'unknown';
      try {
        const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
        if (ext) renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      } catch (e) { /* ignore */ }
      return { renderer, duration: window.DirectorTimeline.duration, fps: window.DirectorTimeline.fps };
    });
    console.log(`[worker ${index}] booted in ${Date.now() - t0}ms | frames ${from}-${to} | GPU: ${info.renderer}`);

    const cdp = await context.newCDPSession(page);

    for (let f = from; f <= to; f++) {
      const t = f / FPS;
      await page.evaluate(async (tt) => {
        window.DirectorTimeline.setTime(tt);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }, t);

      const { data } = await cdp.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: qualityLabel,
        fromSurface: true,
      });
      const buf = Buffer.from(data, 'base64');
      // Pure blackout frames (t≈24.8–25.1) legitimately compress to ~13 KB at q96.
      if (buf.length < 1500 || buf[0] !== 0xff || buf[1] !== 0xd8) {
        throw new Error(`Invalid screenshot at frame ${f} (${buf.length} bytes)`);
      }
      await fs.writeFile(path.join(FRAMES_DIR, `frame_${String(f).padStart(5, '0')}.jpg`), buf);

      doneCount++;
      logProgress();
      if (pageErrors.length) {
        throw new Error(`Worker ${index} page error at frame ${f} (t=${t.toFixed(3)}): ${pageErrors.join(' | ')}`);
      }
    }
    await context.close();
  } finally {
    await browser.close();
  }
}

async function main() {
  if (!existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('dist/index.html not found. Run "npm run build" first.');
  }
  if (endFrame < startFrame) throw new Error('end frame must be >= start frame');
  const chromePath = findChrome();
  console.log(`[capture] chrome: ${chromePath}`);
  console.log(`[capture] frames ${startFrame}-${endFrame} (${totalToCapture}) at ${WIDTH}x${HEIGHT}@${FPS}fps, JPEG q${quality}, workers=${workers}`);

  await fs.mkdir(FRAMES_DIR, { recursive: true });
  // Clear only the frames this run will write, so stale files can't sneak in.
  const existing = await fs.readdir(FRAMES_DIR).catch(() => []);
  await Promise.all(existing.filter((n) => /^frame_\d{5}\.jpg$/.test(n)).map((n) => fs.unlink(path.join(FRAMES_DIR, n)).catch(() => {})));

  const server = await startStaticServer();
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[capture] serving ${DIST} at ${baseUrl}`);

  const ranges = [];
  const n = Math.min(workers, totalToCapture);
  for (let i = 0; i < n; i++) {
    const a = startFrame + Math.floor((i * totalToCapture) / n);
    const b = startFrame + Math.floor(((i + 1) * totalToCapture) / n) - 1;
    ranges.push([i, a, b]);
  }

  stats.started = Date.now();
  stats.lastLog = 0;
  try {
    await Promise.all(ranges.map(([i, a, b]) => captureWorker(i, a, b, chromePath, baseUrl)));
  } finally {
    server.close();
  }
  logProgress(true);

  const elapsed = (Date.now() - stats.started) / 1000;
  let bytes = 0;
  const missing = [];
  for (let f = startFrame; f <= endFrame; f++) {
    const p = path.join(FRAMES_DIR, `frame_${String(f).padStart(5, '0')}.jpg`);
    try {
      const st = await fs.stat(p);
      bytes += st.size;
    } catch (e) {
      missing.push(f);
    }
  }
  if (missing.length) throw new Error(`Missing ${missing.length} frames: ${missing.slice(0, 12).join(', ')}...`);
  console.log(`[capture] done: ${totalToCapture} frames in ${fmtTime(elapsed)} (${(totalToCapture / elapsed).toFixed(2)} fps), ${(bytes / 1024 / 1024).toFixed(1)} MB -> ${FRAMES_DIR}`);
}

main().catch((err) => {
  console.error('[capture] FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
