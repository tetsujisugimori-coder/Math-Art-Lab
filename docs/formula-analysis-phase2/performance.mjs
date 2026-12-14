import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {cpus, totalmem} from 'node:os';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const [baselineDir, output] = process.argv.slice(2);
if (!baselineDir || !output) throw new Error('Pass the expanded PR #83 Source/research/formula-analysis directory and a new output JSON path.');
const frames = Number(process.env.FORMULA_PERFORMANCE_FRAMES ?? 120);
const durationMs = Number(process.env.FORMULA_PERFORMANCE_LONG_MS ?? 60000);
const requestedStrategies = process.env.FORMULA_PERFORMANCE_STRATEGIES?.split(',');
if (!Number.isSafeInteger(frames) || frames < 12 || frames > 1000
  || !Number.isSafeInteger(durationMs) || durationMs < 0 || durationMs > 120000) throw new RangeError('Invalid benchmark size.');
const frozenModules = new Map();
const fixtureModules = new Map();
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
for (const file of ['engine.js', 'stage.js', 'synthetic.js']) frozenModules.set(file, await readFile(resolve(baselineDir, file)));
for (const file of ['performance-fixture.html', 'performance-fixture.mjs', 'performance-worker.mjs']) {
  fixtureModules.set(file, await readFile(new URL(file, import.meta.url)));
}
const host = '127.0.0.1';
const server = createServer((request, response) => {
  const pathname = new URL(request.url, 'http://' + host).pathname;
  const baseline = pathname.startsWith('/baseline/');
  const name = pathname.slice(baseline ? '/baseline/'.length : 1);
  const bytes = (baseline ? frozenModules : fixtureModules).get(name);
  if (bytes && ['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(200, {'Content-Type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
    response.end(request.method === 'GET' ? bytes : undefined);
  } else response.writeHead(404).end();
});
await new Promise((done, fail) => { server.once('error', fail); server.listen(0, host, done); });
const url = 'http://' + host + ':' + server.address().port + '/performance-fixture.html';

function quantiles(values) {
  if (!values.length) return null;
  const ordered = values.toSorted((a, b) => a - b);
  return {n: ordered.length, min: ordered[0], median: ordered[Math.ceil(ordered.length * .5) - 1],
    p95: ordered[Math.ceil(ordered.length * .95) - 1], max: ordered.at(-1)};
}
const browser = await chromium.launch({args: ['--enable-precise-memory-info']});
const report = {
  startedAt: new Date().toISOString(),
  environment: {platform: process.platform, node: process.version, chromium: browser.version(),
    cpu: cpus()[0]?.model, logicalCpus: cpus().length, physicalBytes: totalmem(), viewport: [880, 660]},
  baselineDigests: Object.fromEntries([...frozenModules].map(([name, bytes]) => [name, sha256(bytes)])),
  fixtureDigests: Object.fromEntries([...fixtureModules].map(([name, bytes]) => [name, sha256(bytes)])),
  method: {frames, warmupFrames: 12, durationMs, phaseStepSeconds: 1 / 30, intervalTargetMs: 33.3,
    timing: 'requestAnimationFrame timestamp and synchronous/path-worker completion; one frame request at a time',
    note: 'Renderer-only, visible 760×470 CSS px, no studio list, diff or history work. Heap readings are Chromium JS heap only.'},
  runs: [],
};

const metricsOf = (event) => Object.fromEntries(event.metrics.map(({name, value}) => [name, value]));
async function collect(options) {
  const page = await browser.newPage({viewport: {width: 880, height: 660}, deviceScaleFactor: 1});
  const errors = [];
  const metrics = {};
  const session = await page.context().newCDPSession(page);
  page.on('pageerror', (error) => errors.push(error.message));
  await session.send('Performance.enable');
  await page.exposeFunction('recordMetrics', async (phase) => { metrics[phase] = metricsOf(await session.send('Performance.getMetrics')); });
  try {
    assert.equal((await page.goto(url)).status(), 200);
    await page.waitForFunction(() => Boolean(window.formulaPerformance));
    report.graphics ??= await page.evaluate(() => window.formulaPerformance.graphicsProbe());
    const result = await page.evaluate((args) => window.formulaPerformance.run(args), {
      frames, warmup: report.method.warmupFrames, durationMs: 0, ...options,
    });
    assert.deepEqual(errors, []);
    const intervals = quantiles(result.frameIntervals);
    const taskMs = (metrics.finish.TaskDuration - metrics.start.TaskDuration) * 1000;
    const taskObservationMs = (metrics.finish.Timestamp - metrics.start.Timestamp) * 1000;
    const heapSamples = result.memory.flatMap(({jsUsedHeapBytes}) => jsUsedHeapBytes === null ? [] : [jsUsedHeapBytes]);
    const collected = {...result, options, metrics, summary: {
      frameIntervalsMs: intervals, drawDurationsMs: quantiles(result.drawDurations),
      workerEvaluationMs: quantiles(result.workerDurations), mainCommitMs: quantiles(result.mainCommitDurations),
      budgetStatus: intervals.p95 <= report.method.intervalTargetMs + 1e-6 ? 'PASS' : 'FAIL',
      aboveBudgetFrames: result.frameIntervals.filter((value) => value > report.method.intervalTargetMs + 1e-6).length,
      mainTaskMs: taskMs, taskObservationMs, mainTaskShare: taskMs / taskObservationMs,
      jsHeapPeakMeasuredBytes: heapSamples.length ? Math.max(...heapSamples) : null,
    }};
    report.runs.push(collected);
    console.log(JSON.stringify({options, setupMs: result.setupMs, readyMs: result.readinessMs, summary: collected.summary}));
  } catch (error) {
    report.runs.push({options, status: 'FAIL', error: error.stack, pageErrors: errors});
    process.exitCode = 1;
  } finally {
    await page.close();
  }
}

try {
  const strategies = requestedStrategies ?? ['svg-full', 'svg-existing', 'svg-registered', 'canvas-cached', 'svg-worker', 'webgl-lines'];
  if (!strategies.length || strategies.some((name) => !['svg-full', 'svg-existing', 'svg-registered', 'canvas-cached', 'svg-worker', 'webgl-lines'].includes(name))) {
    throw new Error('Unknown requested drawing strategy.');
  }
  for (const [index, count] of [100, 500, 1000, 5000].entries()) {
    const order = [...strategies.slice(index), ...strategies.slice(0, index)];
    for (const strategy of order) await collect({count, strategy});
  }
  if (!requestedStrategies) {
    await collect({count: 5000, strategy: 'svg-existing', cropped: true});
    await collect({count: 5000, strategy: 'svg-cropped', cropped: true});
  }
  if (durationMs) await collect({count: 5000, strategy: 'svg-registered', durationMs});
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  report.finishedAt = new Date().toISOString();
  await writeFile(output, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
}
