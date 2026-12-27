import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {cpus, freemem, hostname, platform, release, totalmem} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
import {AST, HEIGHT, WIDTH} from './render-kernel.mjs';

const [output] = process.argv.slice(2);
if (!output) throw new Error('Pass a fresh evidence directory.');
const counts = (process.env.FORMULA_COUNTS ?? '100,500,1000,5000,10000').split(',').map(Number);
const methods = (process.env.FORMULA_METHODS ?? 'main-canvas,cpu-vertices,worker-coordinates,worker-offscreen,vertex-direct,cpu-raster').split(',');
const frames = Number(process.env.FORMULA_FRAMES ?? 48);
const seconds = Number(process.env.FORMULA_SECONDS ?? 0);
const repeats = Number(process.env.FORMULA_REPEATS ?? 1);
if (!counts.every((count) => Number.isInteger(count) && count > 0 && count <= 10000) ||
  !Number.isInteger(frames) || frames < 2 || frames > 3600 || !Number.isInteger(repeats) || repeats < 1 || repeats > 10 ||
  !Number.isFinite(seconds) || seconds < 0 || seconds > 120) throw new Error('Invalid exercise bounds.');
await mkdir(output, {recursive:true});
const require = createRequire(import.meta.url);
const files = new Set(['render-browser.mjs','render-worker.mjs','render-kernel.mjs']);
const server = createServer(async (request, response) => {
  try {
    const path = new URL(request.url, 'http://127.0.0.1').pathname;
    if (path === '/') {
      response.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}).end(`<!doctype html><meta charset="utf-8">
      <title>Formula Analysis Studio rendering fixture</title><canvas width="${WIDTH}" height="${HEIGHT}"></canvas>
      <script type="module">import * as fixture from '/render-browser.mjs'; globalThis.fixture = fixture;</script>`);
      return;
    }
    if (!files.has(path.slice(1))) { response.writeHead(404).end(); return; }
    const file = await readFile(new URL('.' + path, import.meta.url));
    response.writeHead(200, {'Content-Type':'text/javascript; charset=utf-8'}).end(file);
  } catch (error) { response.writeHead(500).end(String(error)); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const url = 'http://127.0.0.1:' + server.address().port;
const options = {headless:process.env.FORMULA_HEADFUL !== '1', channel:process.env.FORMULA_CHROMIUM_CHANNEL,
  args:JSON.parse(process.env.FORMULA_CHROMIUM_ARGS ?? '[]')};
const top = {at:new Date().toISOString(), hostname:hostname(), platform:platform(), os:release(),
  cpu:cpus()[0]?.model, logicalCpus:cpus().length, physicalMemoryBytes:totalmem(), nodeVersion:process.version,
  playwright:require('playwright/package.json').version, options, url, counts, methods, repeats, seconds, frames, ast:AST,
  targetMs:33.3, cases:[]};
let browser;
const percentile = (values, fraction) => {
  const sorted = [...values].sort((a,b) => a-b);
  return sorted.length ? sorted[Math.ceil(sorted.length * fraction) - 1] : null;
};
const distribution = (values) => ({p50:percentile(values, .5), p95:percentile(values, .95), max:percentile(values, 1)});
const settings = {viewport:{width:WIDTH + 40, height:HEIGHT + 40}, deviceScaleFactor:1};
try {
  browser = await chromium.launch(options);
  top.browserVersion = browser.version();
  const probe = await browser.newPage(settings);
  await probe.goto(url);
  await probe.waitForFunction(() => Boolean(globalThis.fixture));
  top.capabilities = await probe.evaluate(() => fixture.capabilities());
  if (top.capabilities.webGL2) {
    try { top.coordinateParity = {status:'PASS', ...(await probe.evaluate(() => fixture.verifyCoordinates()))}; }
    catch (error) { top.coordinateParity = {status:'FAIL',error:error.message}; process.exitCode = 1; }
  } else top.coordinateParity = {status:'NOT_TESTED', reason:'WebGL2 unavailable'};
  await probe.close();
  for (let repetition = 1; repetition <= repeats; repetition++) {
    for (const count of counts) {
      // Rotate the first route to reduce a fixed first-run ordering association.
      const position = (repetition - 1 + counts.indexOf(count)) % methods.length;
      for (const method of [...methods.slice(position), ...methods.slice(0, position)]) {
        const item = {method, count, repetition, startedAt:new Date().toISOString(), status:'FAIL', errors:[]};
        top.cases.push(item);
        const page = await browser.newPage(settings);
        page.on('pageerror', (error) => item.errors.push(error.message));
        let cdp;
        try {
          if (['cpu-vertices','worker-coordinates','vertex-direct','cpu-raster'].includes(method) && !top.capabilities.webGL2) {
            item.status = 'NOT_TESTED'; item.reason = 'WebGL2 unavailable'; continue;
          }
          if (method === 'worker-offscreen' && !(top.capabilities.transferableCanvas && top.capabilities.inWorker.offscreen2d)) {
            item.status = 'NOT_TESTED'; item.reason = 'Transferred 2D context unavailable'; continue;
          }
          await page.goto(url);
          await page.waitForFunction(() => Boolean(globalThis.fixture));
          cdp = await page.context().newCDPSession(page);
          await cdp.send('Performance.enable');
          const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics
            .filter(({name}) => ['JSHeapUsedSize','JSHeapTotalSize','TaskDuration','ScriptDuration'].includes(name))
            .map(({name,value}) => [name,value]));
          item.metricsBefore = await metrics();
          item.systemFreeBefore = freemem();
          const {records, ...metadata} = await page.evaluate((args) => fixture.trial(args), {method,count,frames,seconds});
          item.metricsAfter = await metrics();
          item.systemFreeAfter = freemem();
          if (method === 'worker-coordinates' && !metadata.browserTransfer) throw new Error('The sender retained its buffer');
          const raf = records.map((frame) => frame.rafMs).filter((value) => value !== null);
          const worker = records.map((frame) => frame.workerMs).filter((value) => value !== null);
          Object.assign(item, metadata, {status:'PASS', frames:records.length, elapsedMs:records.at(-1).elapsedMs,
            rafMs:distribution(raf), routeReturnMs:distribution(records.map((frame) => frame.routeReturnMs)), workerMs:distribution(worker),
            overTargetFrames:raf.filter((value) => value > top.targetMs).length});
          item.raw = `frames-${repetition}-${count}-${method}.jsonl`;
          if (process.env.FORMULA_SCREENSHOTS === '1') {
            await page.locator('canvas').screenshot({path:join(output, `canvas-${repetition}-${count}-${method}.png`)});
          }
          await writeFile(join(output,item.raw), records.map((frame) => JSON.stringify(frame)).join('\n') + '\n');
          console.log(JSON.stringify({count,method,rafP95:item.rafMs.p95,routeP95:item.routeReturnMs.p95,ink:item.ink}));
        } catch (error) {
          item.errors.push(error.stack);
          console.log(JSON.stringify({count,method,status:'FAIL',error:error.message}));
          process.exitCode = 1;
        } finally {
          item.completedAt = new Date().toISOString();
          await cdp?.detach(); await page.close();
          await writeFile(join(output,'render-study.json'), JSON.stringify(top,null,2));
        }
      }
    }
  }
} finally {
  top.completedAt = new Date().toISOString();
  await browser?.close();
  await new Promise((done) => server.close(done));
  await writeFile(join(output,'render-study.json'), JSON.stringify(top,null,2));
}
