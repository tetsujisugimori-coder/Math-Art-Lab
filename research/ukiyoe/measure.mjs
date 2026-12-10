import { spawn } from 'node:child_process';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from 'playwright';

const output = resolve(process.argv[2] ?? 'test-results/ukiyoe-evidence');
const url = pathToFileURL(resolve(process.argv[3] ?? 'test-results/ukiyoe-windows/index.html')).href;
const workIds = ['fuji', 'cat', 'faces', 'frog', 'wave', 'dance', 'ghost'];
const frames = 70;
const tests = [];

await mkdir(output, { recursive: true });

for (const [name, engine] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await engine.launch();
  try {
    const errors = [];
    for (const [size, width, height] of [['pc', 1365, 890], ['mobile', 390, 844]]) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce', hasTouch: size === 'mobile' });
      try {
        const page = await context.newPage();
        const cdp = name === 'chromium' ? await context.newCDPSession(page) : null;
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(url);
        const stats = [];
        for (const work of workIds) {
          await page.locator('[data-work="' + work + '"]').click();
          const picture = page.locator('#picture');
          await picture.waitFor({ state: 'visible' });
          if (name === 'chromium') await picture.screenshot({ path: resolve(output, work + '-' + size + '.png') });
          const row = await picture.evaluate((element) => ({ elements: Number(element.dataset.elements), width: element.clientWidth,
            documentWidth: document.documentElement.scrollWidth }));
          if (!row.elements || row.documentWidth > width + 1) throw new Error('Display bounds failed: ' + work + ' / ' + size);
          stats.push({ work, ...row });
        }
        const metrics = [];
        for (const backend of ['canvas', 'svg']) {
          await page.locator('[data-work=wave]').click();
          await page.locator('#backend').selectOption(backend);
          const heapBefore = cdp ? (await cdp.send('Runtime.getHeapUsage')).usedSize : null;
          const row = await page.evaluate(async (samples) => {
            const time = document.querySelector('#time');
            const durations = [];
            for (let index = 0; index < samples; index++) {
              await new Promise((done) => requestAnimationFrame(done));
              const start = performance.now();
              time.value = String(index / (samples - 1));
              time.dispatchEvent(new Event('input'));
              durations.push(performance.now() - start);
            }
            durations.sort((a, b) => a - b);
            return { medianMs: durations[Math.floor(samples / 2)], p95Ms: durations[Math.ceil(samples * .95) - 1],
              maxMs: durations.at(-1) };
          }, frames);
          const heapAfter = cdp ? (await cdp.send('Runtime.getHeapUsage')).usedSize : null;
          metrics.push({ backend, ...row, jsHeapBefore: heapBefore, jsHeapAfter: heapAfter });
        }
        tests.push({ name, version: browser.version(), size, width, height, stats, metrics });
      } finally {
        await context.close();
      }
    }
    if (errors.length) throw new Error(name + ': ' + errors.join('; '));
  } finally {
    await browser.close();
  }
}

const browser = await chromium.launch();
try {
  for (const [work, wait] of [['frog', 3750], ['dance', 5800]]) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 790 },
      recordVideo: { dir: resolve(output, 'recordings'), size: { width: 960, height: 592 } } });
    const page = await context.newPage();
    const video = page.video();
    try {
      await page.goto(url + '#' + work);
      await page.locator('#play-motion').click();
      await page.waitForTimeout(wait);
      const play = page.getByRole('button', { name: '動きを一時停止', exact: true });
      if (await play.isVisible()) await play.click();
      await page.waitForTimeout(400);
    } finally {
      await context.close();
    }
    await copyFile(await video.path(), resolve(output, work + '-motion.webm'));
  }
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
  await page.goto(url);
  await page.screenshot({ path: resolve(output, 'studio-pc.png') });
  for (const work of ['wave', 'fuji']) {
    await page.locator('[data-work="' + work + '"]').click();
    await page.locator('#show-levels').click();
    await page.locator('#levels-view').screenshot({ path: resolve(output, work + '-levels.png') });
    await page.locator('#show-effects').click();
    await page.locator('#effects-view').screenshot({ path: resolve(output, work + '-effects.png') });
    await page.locator('#original-comparison').screenshot({ path: resolve(output, work + '-comparison.png') });
  }
  await page.locator('[data-work=wave]').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: resolve(output, 'studio-mobile.png') });
  await page.close();
} finally {
  await browser.close();
}

const readWorkingSet = () => new Promise((done) => {
  if (process.platform !== 'win32') { done(null); return; }
  const command = spawn('powershell.exe', ['-NoProfile', '-Command',
    'Get-Process -Id ' + process.pid + ' | Select-Object -ExpandProperty WorkingSet64'], { windowsHide: true });
  let result = '';
  command.stdout.on('data', (data) => { result += data.toString(); });
  command.on('error', () => done(null));
  command.on('close', (code) => done(code === 0 ? Number(result.trim()) : null));
});
await writeFile(resolve(output, 'render-results.json'), JSON.stringify({
  date: new Date().toISOString(), node: process.version, os: process.platform, frames,
  limit: 'Timing measures JS through DOM or Canvas submission, excluding screen scan-out. Chromium heap is the DevTools Runtime reading. Null means that the engine was not measured. Working set is the Node harness. The existing application regression suite may be active on the same host.',
  workingSet: await readWorkingSet(), tests,
}, null, 2) + '\n');
