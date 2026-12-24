import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const base = process.env.BASE_URL || 'http://127.0.0.1:5173';
const outDir = path.resolve('qa/stills');
await fs.mkdir(outDir, { recursive: true });

const times = process.argv.slice(2).map(Number).filter((n) => Number.isFinite(n));
const defaultTimes = [0.8, 2.7, 4.4, 7.3, 10.6, 12.5, 13.9, 15.55, 17.8, 18.8, 20.2, 22.5, 23.3, 24.28, 25.9, 26.1, 26.75, 27.1, 28.4, 30.2, 31.9, 33.2, 34.6, 36.0, 38.8, 40.3, 41.0, 42.8];
const list = times.length ? times : defaultTimes;

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--hide-scrollbars',
    '--disable-background-timer-throttling',
  ],
});
const context = await browser.newContext({
  viewport: { width: 1080, height: 1920 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') {
    const text = `[${msg.type()}] ${msg.text()}`;
    if (!text.includes('GPU stall') && !text.includes('Automatic fallback')) console.log(text);
  }
});
page.on('pageerror', (err) => {
  errors.push(String(err));
  console.log('[pageerror]', String(err));
});

const t0 = Date.now();
await page.goto(`${base}/?capture=1`, { waitUntil: 'load', timeout: 60000 });
try {
  await page.waitForFunction(() => window.__ready === true || document.documentElement.dataset.error, null, { timeout: 120000 });
} catch (e) {
  console.log('WAIT TIMEOUT', e.message);
}
const err = await page.evaluate(() => document.documentElement.dataset.error || window.__error || null);
console.log('boot ms', Date.now() - t0, 'err', err);
if (err) {
  await browser.close();
  process.exit(1);
}

for (const t of list) {
  const ms = Date.now();
  await page.evaluate(async (tt) => {
    window.DirectorTimeline.setTime(tt);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, t);
  const name = `t_${t.toFixed(2).padStart(5, '0')}.png`;
  await page.screenshot({ path: path.join(outDir, name), type: 'png' });
  console.log('captured', name, Date.now() - ms, 'ms');
}

await browser.close();
console.log('done; errors', errors.length);
