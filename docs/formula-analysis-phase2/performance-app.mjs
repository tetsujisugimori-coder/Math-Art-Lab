import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const [url, output] = process.argv.slice(2);
if (!url || !output) throw new Error('Pass the exact studio URL and a fresh JSON evidence path.');
const shortMs = Number(process.env.FORMULA_APP_SHORT_MS ?? 5000);
const longMs = Number(process.env.FORMULA_APP_LONG_MS ?? 60000);
const counts = process.env.FORMULA_APP_COUNTS?.split(',').map(Number) ?? [100, 500, 1000, 5000];
const modes = process.env.FORMULA_APP_MODES?.split(',') ?? ['analysis', 'motion'];
if (!Number.isSafeInteger(shortMs) || shortMs < 3000 || !Number.isSafeInteger(longMs) || longMs < 0 || longMs > 120000) {
  throw new Error('Invalid playback observation length.');
}
if (counts.some(count => ![100, 500, 1000, 5000].includes(count)) || modes.some(mode => !['analysis', 'motion'].includes(mode))) {
  throw new Error('Invalid playback count or mode.');
}
const browser = await chromium.launch({args: ['--enable-precise-memory-info']});
const report = {startedAt: new Date().toISOString(), chromium: browser.version(), node: process.version, url, shortMs, longMs, thresholdMs: 33.3, runs: []};

function describe(values) {
  if (!values.length) return null;
  const ordered = values.toSorted((a, b) => a - b);
  return {n: values.length, min: ordered[0], median: ordered[Math.ceil(values.length / 2) - 1],
    p95: ordered[Math.ceil(values.length * .95) - 1], max: ordered.at(-1)};
}
const toMetric = (record) => Object.fromEntries(record.metrics.map((item) => [item.name, item.value]));

async function observe(count, mode, requestedMs) {
  const page = await browser.newPage({viewport: {width: 1440, height: 950}, deviceScaleFactor: 1});
  const errors = [];
  const session = await page.context().newCDPSession(page);
  const identity = {};
  page.on('pageerror', (error) => errors.push(error.message));
  await session.send('Performance.enable');
  try {
    const response = await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 30000});
    assert.equal(response?.status(), 200);
    const body = url.startsWith('file:') ? await readFile(new URL(url)) : await response.body();
    identity.htmlSha256 = createHash('sha256').update(body).digest('hex');
    identity.pin = await page.locator('html').evaluate((node) => ({head: node.dataset.revision ?? null, tree: node.dataset.tree ?? null}));
    if (process.env.FORMULA_EXPECT_HEAD) assert.equal(identity.pin.head, process.env.FORMULA_EXPECT_HEAD);
    if (process.env.FORMULA_EXPECT_TREE) assert.equal(identity.pin.tree, process.env.FORMULA_EXPECT_TREE);
    await page.locator(`#artwork option[value="synthetic-${count}"]`).waitFor({state: 'attached'});
    await page.locator('#modes [data-mode="analysis"]').click();
    const uiOperations = await page.evaluate(async (rows) => {
      const pick = document.querySelector('#artwork');
      const find = document.querySelector('#search');
      const filter = document.querySelector('#filter');
      const raf = () => new Promise(requestAnimationFrame);
      const countNodes = () => document.querySelectorAll('#formula-list [data-row]').length;
      const dispatch = (control, type, value) => {
        control.value = value;
        control.dispatchEvent(new Event(type, {bubbles: true}));
      };
      const start = performance.now();
      dispatch(pick, 'change', 'synthetic-' + rows);
      const startupSyncMs = performance.now() - start;
      await raf();
      await raf();
      const startupTwoRafMs = performance.now() - start;
      const listNodes = countNodes();
      const paths = document.querySelectorAll('#stage [data-element]').length;
      const synchronous = {search: [], filter: [], selection: []};
      const measure = (name, run) => {
        const start = performance.now();
        run();
        synchronous[name].push(performance.now() - start);
      };
      for (let index = 0; index < 12; index++) {
        await raf();
        measure('search', () => dispatch(find, 'input', index % 2 ? 'sample-000' : ''));
        measure('filter', () => dispatch(filter, 'change', index % 2 ? 'motion' : 'all'));
        dispatch(filter, 'change', 'all');
        dispatch(find, 'input', 'sample-000');
        const option = document.querySelectorAll('#formula-list button[data-id]')[index % 6];
        if (!option) throw new Error('Visible synthetic rows are missing');
        measure('selection', () => option.click());
      }
      const selected = document.querySelector('#inspector')?.textContent ?? '';
      if (!selected.includes('sample-00')) throw new Error('Synthetic selection did not reach the inspector');
      document.querySelector('#clear-selection').click();
      dispatch(find, 'input', '');
      return {startupSyncMs, startupTwoRafMs, listNodes, paths, synchronous};
    }, count);
    await page.locator(`#modes [data-mode="${mode}"]`).click();
    const before = toMetric(await session.send('Performance.getMetrics'));
    const samples = await page.evaluate(async (requestedMs) => {
      const frameIntervals = [];
      const publishedIntervals = [];
      const memory = [];
      let previousRaf;
      let previousPublished;
      let previousTime = document.querySelector('#time').value;
      let nextMemory = 0;
      let elapsed;
      const origin = performance.now();
      document.querySelector('#play').click();
      await new Promise((done) => {
        const observe = (timestamp) => {
          const current = document.querySelector('#time').value;
          elapsed = timestamp - origin;
          if (previousRaf !== undefined) frameIntervals.push(timestamp - previousRaf);
          previousRaf = timestamp;
          if (current !== previousTime) {
            if (previousPublished !== undefined) publishedIntervals.push(timestamp - previousPublished);
            previousPublished = timestamp;
            previousTime = current;
          }
          if (elapsed >= nextMemory) {
            memory.push({atMs: elapsed, jsUsedHeapBytes: performance.memory?.usedJSHeapSize ?? null});
            nextMemory = elapsed + 1000;
          }
          if (elapsed >= requestedMs) done();
          else requestAnimationFrame(observe);
        };
        requestAnimationFrame(observe);
      });
      document.querySelector('#pause').click();
      return {elapsedMs: elapsed, frameIntervals, publishedIntervals, memory};
    }, requestedMs);
    const after = toMetric(await session.send('Performance.getMetrics'));
    assert.deepEqual(errors, []);
    assert.ok(samples.publishedIntervals.length >= 2, 'Insufficient studio playback markers');
    const mainTaskMs = 1000 * (after.TaskDuration - before.TaskDuration);
    const observedMs = 1000 * (after.Timestamp - before.Timestamp);
    const values = samples.memory.flatMap(({jsUsedHeapBytes}) => jsUsedHeapBytes === null ? [] : [jsUsedHeapBytes]);
    const published = describe(samples.publishedIntervals);
    const summary = {
      raf: describe(samples.frameIntervals), published, aboveBudgetUpdates: samples.publishedIntervals.filter((v) => v > report.thresholdMs + 1e-6).length,
      status: published.p95 <= report.thresholdMs + 1e-6 ? 'PASS' : 'FAIL', mainTaskMs, observedMs, mainTaskShare: mainTaskMs / observedMs,
      jsHeapPeakMeasuredBytes: values.length ? Math.max(...values) : null,
      operations: Object.fromEntries(Object.entries(uiOperations.synchronous).map(([name, values]) => [name, describe(values)])),
    };
    report.runs.push({count, mode, requestedMs, identity, uiOperations, samples, summary});
    console.log(JSON.stringify({count, mode, requestedMs, startup: uiOperations.startupTwoRafMs, summary}));
  } catch (error) {
    report.runs.push({count, mode, requestedMs, identity, error: error.stack, pageErrors: errors});
    process.exitCode = 1;
  } finally {
    await page.close();
  }
}

try {
  for (const count of counts) {
    for (const mode of modes) await observe(count, mode, shortMs);
  }
  if (longMs) await observe(5000, 'motion', longMs);
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  await writeFile(output, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
}
