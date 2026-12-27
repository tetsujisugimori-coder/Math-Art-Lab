import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {appendFile, readFile, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {cpus, totalmem} from 'node:os';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const [baseline, output] = process.argv.slice(2);
if (!baseline || !output) throw new Error('Pass the expanded PR #86 Source/research/formula-analysis directory and a new report path.');
const counts = process.env.FORMULA_PHASE3_COUNTS?.split(',').map(Number) ?? [100, 500, 1000, 5000, 10000];
const methods = process.env.FORMULA_PHASE3_METHODS?.split(',') ?? 'A,B,C,D,E,F,G,H'.split(',');
const frames = Number(process.env.FORMULA_PHASE3_FRAMES ?? 72);
const warmup = 12;
if (!counts.length || counts.some(count => ![100, 500, 1000, 5000, 10000].includes(count))
  || !methods.length || methods.some(method => !/^[A-H]$/.test(method))
  || !Number.isSafeInteger(frames) || frames < 12 || frames > 360) throw new RangeError('Unknown fixture configuration.');

const html = `<!doctype html><html lang="ja"><meta charset="utf-8"><title>描画対照</title>
<style>
body{color:#262922;background:#fff;margin:20px;font:16px system-ui}
#fixture>svg,#fixture>canvas,#fixture>.layers{display:block;width:760px;height:470px;background:#f8f6ea}
.layers{position:relative}.layers>svg,.layers>canvas{position:absolute;inset:0;width:100%;height:100%}
</style><h1>合成数式の描画対照</h1><main id="fixture"></main>
<script type="module" src="/fixture.mjs"></script></html>`;
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const pins = {
  'engine.js': '7e586609e7d671e3acab70a3fd0a09c596b9c9b1e8ba7d34e8792bd5db6e3383',
  'stage.js': 'e87e14fa6a7bbaa91e0b2a34a122ea63784612263512758d5b7dbc638e97453f',
  'bounds.js': 'aa69039f8d3a5a264f7db62e19ccc5831c04bd41614fb23271a89684dd5d0227',
  'synthetic.js': '06f707f1b3727fd960cf438de2dbc2f54bee551b9c2eff7d272264df26096692',
};
const contents = new Map([
  ['/', Buffer.from(html)],
  ['/fixture.mjs', await readFile(new URL('rendering-fixture.mjs', import.meta.url))],
  ['/worker.mjs', await readFile(new URL('../formula-analysis-phase2/performance-worker.mjs', import.meta.url))],
]);
for (const [name, expected] of Object.entries(pins)) {
  const bytes = await readFile(resolve(baseline, name));
  assert.equal(sha256(bytes), expected);
  contents.set('/baseline/' + name, bytes);
}
const journalPath = output + '.jsonl';
await writeFile(journalPath, '', {flag: 'wx'});
const local = createServer((req, res) => {
  const target = new URL(req.url, 'http://127.0.0.1').pathname;
  const bytes = contents.get(target);
  if (!bytes || !['HEAD', 'GET'].includes(req.method)) return res.writeHead(404).end();
  res.writeHead(200, {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Type': target === '/' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8'});
  res.end(req.method === 'GET' ? bytes : undefined);
});
await new Promise((done, fail) => { local.once('error', fail); local.listen(0, '127.0.0.1', done); });
const url = 'http://127.0.0.1:' + local.address().port + '/';
const browser = await chromium.launch({args: ['--enable-precise-memory-info']});
const result = {
  startedAt: new Date().toISOString(), baselineHead: '74201a352538380c2345ef3e985709fa687db14c',
  environment: {platform: process.platform, node: process.version, chromium: browser.version(),
    cpu: cpus()[0]?.model, logicalCpus: cpus().length, physicalBytes: totalmem(), viewport: [880, 660], dpr: 1},
  digests: Object.fromEntries([...contents].map(([name, bytes]) => [name, sha256(bytes)])),
  conditions: {counts, methods, frames, warmup, step: 1 / 30, intervalTargetMs: 33.3,
    rendererOnly: true, canvasSurface: [760, 470], webglPreservedDrawingBuffer: true},
  runs: [],
};
const metric = (payload) => Object.fromEntries(payload.metrics.map(({name, value}) => [name, value]));
const statistics = (xs) => {
  if (!xs.length) return null;
  const values = xs.toSorted((a, b) => a - b);
  const percentile = (ratio) => values[Math.ceil(values.length * ratio) - 1];
  return {n: values.length, min: values[0], median: percentile(.5), p95: percentile(.95), max: values.at(-1)};
};
async function observe(method, count, cropped = false) {
  const page = await browser.newPage({viewport: {width: 880, height: 660}, deviceScaleFactor: 1});
  const errors = [];
  const metrics = {};
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  page.on('pageerror', error => errors.push(error.message));
  await page.exposeFunction('captureMetrics', async (key) => { metrics[key] = metric(await session.send('Performance.getMetrics')); });
  let row;
  try {
    assert.equal((await page.goto(url)).status(), 200);
    await page.waitForFunction(() => Boolean(window.drawFixture));
    if (!result.graphics) {
      try { result.graphics = await page.evaluate(() => window.drawFixture.probe()); }
      catch (error) { result.graphics = {error: error.message}; }
    }
    const raw = await page.evaluate((options) => window.drawFixture.run(options), {method, count, cropped, frames, warmup});
    assert.deepEqual(errors, []);
    assert.equal(raw.formulas, count);
    const taskMs = 1000 * (metrics.after.TaskDuration - metrics.before.TaskDuration);
    const wallMs = 1000 * (metrics.after.Timestamp - metrics.before.Timestamp);
    const heap = raw.heap.flatMap(({usedBytes}) => usedBytes === null ? [] : [usedBytes]);
    const timing = statistics(raw.intervals);
    row = {method, count, cropped, status: 'PASS', metrics, raw,
      summary: {raf: timing, update: statistics(raw.updates), worker: statistics(raw.workerEvaluation),
        workerCommit: statistics(raw.workerCommit), reached33ms: timing.p95 <= 33.3 + 1e-6,
        taskMs, wallMs, mainTaskShare: taskMs / wallMs, heapPeakBytes: heap.length ? Math.max(...heap) : null}};
  } catch (error) {
    row = {method, count, cropped, status: 'FAIL', error: error.stack, pageErrors: errors};
    process.exitCode = 1;
  } finally {
    result.runs.push(row);
    await appendFile(journalPath, JSON.stringify(row) + '\n', 'utf8');
    console.log(JSON.stringify({method, count, cropped, status: row.status, summary: row.summary, error: row.error}));
    await page.close();
  }
}

try {
  for (const [i, count] of counts.entries()) {
    const offset = i % methods.length;
    const order = [...methods.slice(offset), ...methods.slice(0, offset)];
    for (const method of order) await observe(method, count);
  }
  if (counts.includes(5000) && ['A', 'B', 'C'].every(method => methods.includes(method))) {
    for (const method of ['A', 'B', 'C']) await observe(method, 5000, true);
  }
} finally {
  await browser.close();
  local.closeAllConnections();
  await new Promise((done) => local.close(done));
  result.finishedAt = new Date().toISOString();
  await writeFile(output, JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
}
