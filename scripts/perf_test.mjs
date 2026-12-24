import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const base = 'http://127.0.0.1:5173';
const variants = [
  { name: 'default-headless', args: ['--hide-scrollbars'] },
  { name: 'gpu-headless', args: ['--hide-scrollbars', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl'] },
  { name: 'swiftshader', args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--hide-scrollbars'] },
];
for (const v of variants) {
  console.log('\n===', v.name, '===');
  let browser;
  try {
    browser = await chromium.launch({ executablePath: CHROME, headless: true, args: v.args });
    const ctx = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') console.log('console err', m.text().slice(0, 160)); });
    const t0 = Date.now();
    await page.goto(base + '/?capture=1', { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__ready === true || document.documentElement.dataset.error, null, { timeout: 120000 });
    const info = await page.evaluate(() => {
      const c = document.getElementById('stage');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      let r = 'n/a';
      try {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        if (ext) r = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      } catch (e) {}
      return { renderer: r, err: window.__error || null };
    });
    console.log('boot', Date.now() - t0, 'ms', info);
    for (const t of [4.4, 7.3, 28.4, 34.6, 42.8]) {
      const e0 = Date.now();
      await page.evaluate(async (tt) => {
        window.DirectorTimeline.setTime(tt);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }, t);
      const e1 = Date.now();
      await page.screenshot({ path: `qa/perf_${v.name}_${t}.png` });
      const e2 = Date.now();
      console.log(' t', t, 'eval', e1 - e0, 'ms  shot', e2 - e1, 'ms');
    }
  } catch (e) {
    console.log('ERROR', String(e).slice(0, 400));
  } finally {
    if (browser) await browser.close();
  }
}
