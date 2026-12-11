import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { release } from 'node:os';
import { extname, resolve, sep } from 'node:path';
import { chromium, webkit } from 'playwright';

const [outputArg, oldArg, fixedArg, prototypeArg] = process.argv.slice(2);
if (!outputArg || !oldArg || !fixedArg || !prototypeArg) throw Error('Usage: node ukiyoe-wave-diagnostic.mjs OUTPUT OLD FIXED FPS_CONTROL');
const output = resolve(outputArg);
await mkdir(output);
const roots = { old: resolve(oldArg, 'research/ukiyoe'), fixed: resolve(fixedArg, 'research/ukiyoe'),
  fpsControl: resolve(prototypeArg, 'research/ukiyoe') };
const mime = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.jpg': 'image/jpeg' };
const server = createServer(async (request, response) => {
  try {
    const [, name, ...segments] = new URL(request.url, 'http://127.0.0.1').pathname.split('/');
    const root = roots[name];
    const filename = segments.join('/') || 'index.html';
    if (!root || !/^(?:[a-z-]+\.(?:html|mjs|css)|reference\/[a-z-]+\.jpg)$/.test(filename)) throw Error('unsupported route');
    const file = resolve(root, filename);
    if (!file.startsWith(root + sep)) throw Error('outside study root');
    const data = await readFile(file);
    response.writeHead(200, { 'Content-Type': mime[extname(file)], 'Cache-Control': 'no-store' }).end(data);
  } catch {
    response.writeHead(404).end();
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
const hash = data => createHash('sha256').update(data).digest('hex');

function instrument() {
  const samples = [];
  const native = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => native(at => {
    const before = performance.now();
    try { callback(at); }
    finally { samples.push({ at, js: performance.now() - before }); }
  });
  const long = [];
  if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
    new PerformanceObserver(list => long.push(...list.getEntries().map(entry => ({ at: entry.startTime, ms: entry.duration }))))
      .observe({ type: 'longtask', buffered: true });
  }
  const interactions = [];
  for (const name of ['click', 'keydown', 'change', 'input']) {
    window.addEventListener(name, event => interactions.push({ event: name, at: performance.now(),
      dispatchDelayMs: performance.now() - event.timeStamp, target: event.target.id ?? '', trusted: event.isTrusted }), true);
  }
  window.diagnostic = { samples, long, interactions };
}

const measurements = [];
async function operation(page, row, name, callback) {
  const started = performance.now();
  try {
    await callback();
    row.operations.push({ name, status: 'PASS', elapsedMs: Math.round(performance.now() - started) });
    return true;
  } catch (error) {
    row.operations.push({ name, status: 'FAIL', elapsedMs: Math.round(performance.now() - started), error: error.message.split('\n')[0],
      state: await page.evaluate(() => ({ backend: document.querySelector('#backend')?.value,
        visible: document.visibilityState, position: document.querySelector('#time')?.value, focus: document.activeElement?.id })) });
    return false;
  }
}

async function measure(page, engine, version, variant, width, dpr) {
  const row = { engine, version, variant, width, dpr, modes: [], operations: [] };
  measurements.push(row);
  await page.addInitScript(instrument);
  await page.goto(base + '/' + variant + '/#wave', { waitUntil: 'domcontentloaded', timeout: 10000 });
  await page.locator('#picture[data-elements]').waitFor({ timeout: 10000 });
  const stop = page.locator('#play-motion');
  const sliders = page.locator('#time');
  const backend = page.locator('#backend');
  const short = { timeout: 4000 };
  for (const mode of ['canvas', 'svg']) {
    if (!await operation(page, row, 'select-' + mode + '-idle', () => backend.selectOption(mode, short))) continue;
    for (const precision of width === 1320 && dpr === 1 ? ['1', '3'] : ['3']) {
      await page.locator('#level').selectOption(precision, short);
      const snap = await page.evaluate(async ({ mode, precision }) => {
        const slider = document.querySelector('#time');
        const values = [];
        for (const phase of [.16, .26, .36, .46, .56, .66]) {
          await new Promise(done => requestAnimationFrame(done));
          const start = performance.now();
          slider.value = String(phase);
          slider.dispatchEvent(new Event('input'));
          values.push(performance.now() - start);
        }
        slider.value = '.36';
        slider.dispatchEvent(new Event('input'));
        const canvas = document.querySelector('#canvas');
        const svg = document.querySelector('#vector svg');
        return { precision, mode, submitMs: values, designPixels: [canvas.width, canvas.height],
          visible: document.visibilityState, geometryCount: document.querySelector('#picture').dataset.elements,
          naturalCss: document.querySelector('#picture').clientWidth, vectorPaths: svg?.querySelectorAll('path').length ?? null,
          frame: mode === 'svg' ? svg?.outerHTML : canvas.toDataURL() };
      }, { mode, precision });
      const { frame, ...rest } = snap;
      row.modes.push({ ...rest, fixedFrameSha256: frame ? hash(frame) : null });
      if (width === 1320 && dpr === 1 && frame) {
        if (mode === 'canvas') await writeFile(resolve(output, `${engine}-${variant}-wave-${precision}-canvas.png`), Buffer.from(frame.split(',')[1], 'base64'), { flag: 'wx' });
        else await writeFile(resolve(output, `${engine}-${variant}-wave-${precision}.svg`), frame, { flag: 'wx' });
      }
    }
  }
  const graph = page.locator('[data-mode=graph]');
  const artwork = page.locator('[data-mode=art]');
  if (await operation(page, row, 'begin-graph-playback', async () => {
    await graph.click(short);
    await page.locator('#layer').selectOption('spray', short);
    await stop.click(short);
    await page.waitForFunction(() => Number(document.querySelector('#time').value) > .38, null, short);
  })) {
    await operation(page, row, 'live-switch-artwork', () => artwork.click(short));
    await operation(page, row, 'live-switch-canvas', () => backend.selectOption('canvas', short));
    await operation(page, row, 'live-switch-svg', () => backend.selectOption('svg', short));
    const active = await page.evaluate(() => document.querySelector('#play-motion').textContent);
    const second = await page.context().newPage();
    await second.goto('about:blank');
    await second.bringToFront();
    const visibility = await page.evaluate(() => document.visibilityState);
    await page.bringToFront();
    row.tab = { scope: 'Playwright tab activation, no OS input', otherPage: await second.evaluate(() => document.visibilityState),
      formerPage: visibility, returnedPage: await page.evaluate(() => document.visibilityState),
      status: visibility === 'hidden' ? 'OBSERVED' : 'UNKNOWN' };
    await second.close();
    if (active === await stop.textContent()) {
      await operation(page, row, 'pause', async () => {
        await stop.click(short);
        const phase = await sliders.inputValue();
        await new Promise(done => setTimeout(done, 120));
        if (phase !== await sliders.inputValue()) throw Error('pause did not freeze phase');
      });
    }
    await operation(page, row, 'restart-from-end', async () => {
      await sliders.press('End', short);
      await stop.press('Space', short);
      await page.waitForFunction(() => Number(document.querySelector('#time').value) < .5, null, short);
    });
  }
  row.browserEvidence = await page.evaluate(() => window.diagnostic);
}

try {
  for (const browserType of [chromium, webkit]) {
    const engine = browserType.name();
    const browser = await browserType.launch({ timeout: 10000 });
    try {
      for (const [variant, controls] of Object.entries({
        old: [[1320, 1]], fixed: [[1320, 1], [1320, 2], [390, 1], [390, 2]], fpsControl: [[1320, 1]],
      })) {
        for (const [width, dpr] of controls) {
          const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: dpr, reducedMotion: 'reduce' });
          const page = await context.newPage();
          try { await measure(page, engine, browser.version(), variant, width, dpr); }
          catch (error) { Object.assign(measurements.at(-1), { error: error.message.split('\n')[0], status: 'UNKNOWN' }); }
          finally { await context.close(); }
        }
      }
    } finally { await browser.close(); }
  }
} finally {
  server.closeAllConnections();
  await new Promise(done => server.close(done));
  const sourceFiles = {};
  for (const [variant, root] of Object.entries(roots)) {
    sourceFiles[variant] = Object.fromEntries(await Promise.all(['studio.mjs', 'render.mjs', 'geometry.mjs', 'landscapes.mjs']
      .map(async filename => [filename, hash(await readFile(resolve(root, filename)))])));
  }
  await writeFile(resolve(output, 'wave-diagnostic.json'), JSON.stringify({
    dated: new Date().toISOString(), host: { node: process.version, platform: process.platform, release: release() },
    sourceFiles, baseMainWave: 'NOT_APPLICABLE: fixed main has no research/ukiyoe',
    limits: 'CSS/Canvas/submission and rAF JS are measured. GPU scanout and device use are not inferred.', measurements,
  }, null, 2) + '\n', { flag: 'wx' });
}
console.log(JSON.stringify(measurements.map(row => ({ engine: row.engine, variant: row.variant,
  width: row.width, dpr: row.dpr, counts: [row.modes?.length, row.operations?.length],
  failures: row.operations?.filter(step => step.status !== 'PASS'), tab: row.tab, error: row.error }))));
