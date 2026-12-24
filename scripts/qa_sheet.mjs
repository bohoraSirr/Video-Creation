import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import path from 'node:path';

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const base = process.env.BASE_URL || 'http://127.0.0.1:5173';
const outDir = path.resolve('qa/sheet');
await fs.mkdir(outDir, { recursive: true });

const defaultTimes = [
  0.0, 1.2, 2.4, 3.35, 3.5, 4.0, 5.3, 5.55, 6.2, 8.1, 9.4, 9.6, 10.2, 11.3, 11.6, 11.95,
  12.05, 12.3, 12.7, 13.2, 14.3, 15.2, 15.35, 16.05, 16.2, 16.4, 17.2, 17.65, 18.65, 19.2, 19.4, 19.6,
  20.0, 20.8, 21.6, 21.8, 21.95, 22.3, 22.7, 22.9, 23.05, 23.4, 23.8, 23.98, 24.15, 24.3, 24.38, 24.5,
  24.72, 24.86, 25.1, 25.38, 25.48, 25.7, 26.2, 26.42, 26.6, 26.66, 26.8, 26.95, 27.2, 27.3, 27.42, 27.8,
  28.2, 29.2, 29.5, 29.6, 30.0, 31.2, 31.5, 31.6, 32.2, 32.6, 32.7, 32.9, 33.4, 33.75, 33.9, 34.4,
  34.95, 35.3, 35.8, 36.6, 37.1, 37.3, 37.45, 37.9, 38.6, 39.6, 40.2, 40.48, 40.6, 40.75, 40.86, 40.98,
  41.1, 41.2, 41.32, 41.5, 41.62, 42.0, 42.5, 43.0, 43.12, 43.25, 43.6, 44.0, 44.36,
];
const args = process.argv.slice(2);
const times = (args.length ? args.map(Number).filter(Number.isFinite) : defaultTimes);

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--hide-scrollbars', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--force-color-profile=srgb'],
});
const ctx = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errs.push(m.text()); });
await page.goto(`${base}/?capture=1`, { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => window.__ready === true || document.documentElement.dataset.error, null, { timeout: 120000 });
const bootErr = await page.evaluate(() => document.documentElement.dataset.error || null);
if (bootErr) throw new Error(bootErr);
const cdp = await ctx.newCDPSession(page);
const ts = Date.now();
for (const t of times) {
  await page.evaluate(async (tt) => {
    window.DirectorTimeline.setTime(tt);
    await new Promise((r) => requestAnimationFrame(r));
  }, t);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 86, fromSurface: true });
  const name = `t_${t.toFixed(2).padStart(5, '0')}.jpg`;
  await fs.writeFile(path.join(outDir, name), Buffer.from(data, 'base64'));
}
console.log('sheet frames', times.length, 'in', ((Date.now() - ts) / 1000).toFixed(1) + 's', 'errors', errs.length);
if (errs.length) console.log(errs.slice(0, 5));
await browser.close();
