import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {appendFile, readFile, writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const [url, output] = process.argv.slice(2);
if (!url || !output) throw new Error('Pass the fixed studio URL and a new report path.');
const count = Number(process.env.FORMULA_INTEGRATED_COUNT ?? 5000);
const durationMs = Number(process.env.FORMULA_INTEGRATED_MS ?? 60000);
const repeats = Number(process.env.FORMULA_INTEGRATED_REPEATS ?? 2);
const renderer = process.env.FORMULA_INTEGRATED_RENDERER ?? 'svg';
const modes = process.env.FORMULA_INTEGRATED_MODES?.split(',') ?? ['focus'];
const requested = {count, durationMs, repeats, renderer, modes};
if (![100, 500, 1000, 5000, 10000].includes(count) || !Number.isSafeInteger(durationMs) || durationMs < 3000 || durationMs > 120000
  || !Number.isSafeInteger(repeats) || repeats < 1 || repeats > 5 || !['svg', 'canvas', 'webgl'].includes(renderer)
  || !modes.length || modes.some(mode => !['coupled', 'split30', 'split10', 'focus'].includes(mode))) {
  throw new RangeError('Invalid integrated playback measurement options.');
}
const journal = output + '.jsonl';
await writeFile(journal, '', {flag: 'wx'});
const browser = await chromium.launch({args: ['--enable-precise-memory-info']});
const result = {startedAt: new Date().toISOString(), url, chromium: browser.version(), node: process.version,
  requested, viewport: [1440, 950], runs: []};
const stats = (xs) => {
  if (!xs.length) return null;
  const values = xs.toSorted((a, b) => a - b);
  const pct = p => values[Math.ceil(p * values.length) - 1];
  return {n: values.length, min: values[0], median: pct(.5), p95: pct(.95), max: values.at(-1)};
};
const metrics = (payload) => Object.fromEntries(payload.metrics.map(({name, value}) => [name, value]));

async function observe(mode, repeat) {
  const page = await browser.newPage({viewport: {width: 1440, height: 950}, deviceScaleFactor: 1});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  let row;
  try {
    const response = await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 30000});
    assert.equal(response?.status(), 200);
    const bytes = url.startsWith('file:') ? await readFile(new URL(url)) : await response.body();
    const identity = await page.locator('html').evaluate(node => ({head: node.dataset.revision ?? null, tree: node.dataset.tree ?? null}));
    if (process.env.FORMULA_EXPECT_HEAD) assert.equal(identity.head, process.env.FORMULA_EXPECT_HEAD);
    if (process.env.FORMULA_EXPECT_TREE) assert.equal(identity.tree, process.env.FORMULA_EXPECT_TREE);
    identity.htmlSha256 = createHash('sha256').update(bytes).digest('hex');
    const initial = await page.evaluate(async (count) => {
      const select = document.querySelector('#artwork');
      const start = performance.now();
      select.value = 'synthetic-' + count;
      if (!select.value) throw new Error('Synthetic dataset missing');
      select.dispatchEvent(new Event('change', {bubbles: true}));
      const syncMs = performance.now() - start;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      return {syncMs, readyMs: performance.now() - start, counters: document.querySelector('#work-count').textContent,
        listDomRows: document.querySelectorAll('#formula-list [data-row]').length};
    }, count);
    const selected = page.locator('#formula-list button[data-id]').first();
    const formulaId = await selected.getAttribute('data-id');
    await selected.click();
    await page.locator('#modes [data-mode="motion"]').click();
    const controls = page.locator('#render-controls');
    if (!await controls.evaluate(node => node.open)) await controls.locator('summary').click();
    await page.locator('#renderer').selectOption(renderer);
    await page.locator('#stream-mode').selectOption(mode);
    const activeRenderer = await page.locator('#stage').getAttribute('data-renderer');
    const before = metrics(await session.send('Performance.getMetrics'));
    const raw = await page.evaluate(async (durationMs) => {
      const stamp = document.querySelector('#stream-status');
      const play = document.querySelector('#play');
      const pause = document.querySelector('#pause');
      const rafGaps = [], renderGaps = [], analysisGaps = [], analysisAge = [], heap = [];
      let origin, lastFrame, lastDraw, lastAnalysis, firstDraw, firstAnalysis, end;
      let drawValue = stamp.dataset.draw;
      let serialValue = stamp.dataset.serial;
      const models = new Set([stamp.dataset.model]);
      let nextHeap = 0;
      play.click();
      await new Promise((done) => {
        const step = timestamp => {
          origin ??= timestamp;
          end = timestamp;
          const elapsed = end - origin;
          if (lastFrame !== undefined) rafGaps.push(end - lastFrame);
          lastFrame = end;
          if (stamp.dataset.draw !== drawValue) {
            if (lastDraw !== undefined) renderGaps.push(end - lastDraw);
            firstDraw ??= end;
            lastDraw = end;
            drawValue = stamp.dataset.draw;
          }
          if (stamp.dataset.serial !== serialValue) {
            if (lastAnalysis !== undefined) analysisGaps.push(end - lastAnalysis);
            firstAnalysis ??= end;
            lastAnalysis = end;
            serialValue = stamp.dataset.serial;
            models.add(stamp.dataset.model);
          }
          if (lastAnalysis !== undefined) analysisAge.push(end - lastAnalysis);
          if (elapsed >= nextHeap) {
            heap.push({atMs: elapsed, usedBytes: performance.memory?.usedJSHeapSize ?? null});
            nextHeap = elapsed + 1000;
          }
          if (elapsed >= durationMs) done();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      const wasStillPlaying = play.disabled;
      pause.click();
      return {elapsedMs: end - origin, rafGaps, renderGaps, analysisGaps, analysisAge, heap, models: [...models],
        firstDrawMs: firstDraw - origin, firstAnalysisMs: firstAnalysis - origin, wasStillPlaying};
    }, durationMs);
    const after = metrics(await session.send('Performance.getMetrics'));
    assert.deepEqual(errors, []);
    assert.ok(raw.wasStillPlaying, 'Playback stopped before the observation ended.');
    assert.ok(raw.renderGaps.length > 1 && raw.analysisGaps.length > 1);
    assert.equal(raw.models.length, 1);
    const wallMs = (after.Timestamp - before.Timestamp) * 1000;
    const mainTaskMs = (after.TaskDuration - before.TaskDuration) * 1000;
    const draw = stats(raw.renderGaps);
    const used = raw.heap.flatMap(({usedBytes}) => usedBytes === null ? [] : [usedBytes]);
    row = {mode, repeat, status: 'PASS', formulaId, activeRenderer, identity, initial, raw, before, after,
      summary: {raf: stats(raw.rafGaps), draw, analysis: stats(raw.analysisGaps), analysisAge: stats(raw.analysisAge),
        atMost33ms: draw.p95 <= 33.3 + 1e-6, atMost16ms: draw.p95 <= 16.7 + 1e-6,
        mainTaskMs, wallMs, mainTaskShare: mainTaskMs / wallMs, jsHeapPeakBytes: used.length ? Math.max(...used) : null}};
  } catch (error) {
    row = {mode, repeat, status: 'FAIL', errors, error: error.stack};
    process.exitCode = 1;
  } finally {
    result.runs.push(row);
    await appendFile(journal, JSON.stringify(row) + '\n', 'utf8');
    console.log(JSON.stringify({mode, repeat, status: row.status, summary: row.summary, error: row.error}));
    await page.close();
  }
}

try {
  for (let repeat = 1; repeat <= repeats; repeat++) {
    for (const mode of modes) await observe(mode, repeat);
  }
} finally {
  await browser.close();
  result.finishedAt = new Date().toISOString();
  await writeFile(output, JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
}
