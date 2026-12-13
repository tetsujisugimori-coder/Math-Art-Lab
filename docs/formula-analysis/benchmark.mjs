import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const [url = 'http://127.0.0.1:4182/', output] = process.argv.slice(2);
if (!output) throw new Error('Supply the output JSON path as the second argument.');
const browser = await chromium.launch({args: ['--enable-precise-memory-info']});
const page = await browser.newPage({viewport: {width: 1440, height: 950}});
const metrics = await page.context().newCDPSession(page);
await metrics.send('Performance.enable');
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const summaries = [];

const ms = (values) => {
  const ordered = values.toSorted((a, b) => a - b);
  return {n: values.length, median: ordered[Math.floor(values.length / 2)], p95: ordered[Math.ceil(values.length * .95) - 1],
    min: ordered[0], max: ordered.at(-1)};
};

for (const count of [100, 500, 1000, 5000]) {
  await page.goto(url);
  await page.locator('#artwork').waitFor();
  const startup = await page.evaluate(async (count) => {
    const raf = () => new Promise(requestAnimationFrame);
    const picker = document.querySelector('#artwork');
    const start = performance.now();
    picker.value = 'synthetic-' + count;
    picker.dispatchEvent(new Event('change'));
    const dom = performance.now();
    await raf();
    await raf();
    return {synchronousMs: dom - start, twoRafMs: performance.now() - start, rows: document.querySelectorAll('#formula-list [data-row]').length,
      svgPaths: document.querySelectorAll('#stage [data-element]').length};
  }, count);
  const operations = await page.evaluate(async () => {
    const {makeSynthetic} = await import('./synthetic.js');
    const {createStage, svg} = await import('./stage.js');
    const {evaluateFormula, compare} = await import('./engine.js');
    const picker = document.querySelector('#artwork');
    const work = makeSynthetic(Number(picker.value.split('-').at(-1)));
    const options = {edits: {}, graph: false, raw: false, selection: '', pins: new Set(), solo: false, overlay: false,
      count: work.formulas.length, unit: 'formula', view: work.viewBox, dim: false};
    const host = svg('svg');
    const stage = createStage(host, () => {});
    stage.reset(work);
    stage.render(work, {...options, t: 0});
    const data = {search: [], filter: [], listPage: [], selection: [], difference: [], incremental: [], full: []};
    const time = (name, action) => {
      const start = performance.now();
      action();
      data[name].push(performance.now() - start);
    };
    const search = document.querySelector('#search');
    const filter = document.querySelector('#filter');
    for (let i = 1; i <= 8; i++) {
      time('search', () => {
        search.value = i % 2 ? 'sample-000' : '';
        search.dispatchEvent(new Event('input'));
      });
      time('filter', () => {
        filter.value = i % 2 ? 'motion' : 'all';
        filter.dispatchEvent(new Event('change'));
      });
      filter.value = 'all';
      filter.dispatchEvent(new Event('change'));
      search.value = '';
      search.dispatchEvent(new Event('input'));
      time('listPage', () => document.querySelector(i % 2 ? '#list-next' : '#list-prev').click());
      time('selection', () => document.querySelector('#formula-list button').click());
      time('difference', () => {
        for (const formula of work.formulas) {
          if (formula.motion.length) compare(evaluateFormula(formula, 0, work, {}, false), evaluateFormula(formula, i / 10, work, {}, false));
        }
      });
      time('incremental', () => stage.render(work, {...options, t: i / 10}));
      time('full', () => stage.render(work, {...options, t: i / 10 + .03, forceAll: true}));
    }
    return data;
  });
  const before = (await metrics.send('Performance.getMetrics')).metrics;
  const run = await page.evaluate(async (duration) => {
    const stamp = [];
    const catches = [];
    const origin = performance.now();
    let last = origin;
    let previousTime = document.querySelector('#time').value;
    let nextMemory = 1000;
    document.querySelector('#play').click();
    await new Promise((resolve) => {
      const tick = (timestamp) => {
        const time = document.querySelector('#time').value;
        stamp.push(timestamp - last);
        last = timestamp;
        if (Number(time) !== Number(previousTime)) catches.push(timestamp - origin);
        previousTime = time;
        if (timestamp - origin >= nextMemory) {
          memory.push({ms: timestamp - origin, jsUsedHeapBytes: performance.memory?.usedJSHeapSize ?? null});
          nextMemory += 1000;
        }
        if (timestamp - origin >= duration) resolve();
        else requestAnimationFrame(tick);
      };
      const memory = [];
      globalThis.formulaBenchmarkMemory = memory;
      requestAnimationFrame(tick);
    });
    document.querySelector('#pause').click();
    const memory = globalThis.formulaBenchmarkMemory;
    delete globalThis.formulaBenchmarkMemory;
    return {durationMs: last - origin, raf: stamp.slice(1), renders: catches.slice(1).map((t, i) => t - catches[i]), memory};
  }, count === 5000 ? 60000 : 3500);
  const after = (await metrics.send('Performance.getMetrics')).metrics;
  const metric = (name) => (after.find((value) => value.name === name)?.value ?? 0) -
    (before.find((value) => value.name === name)?.value ?? 0);
  summaries.push({count, startup, ...Object.fromEntries(Object.entries(operations).map(([key, value]) => [key, ms(value)])),
    playback: {durationMs: run.durationMs, raf: ms(run.raf), renders: ms(run.renders), taskDurationSeconds: metric('TaskDuration'),
      maxJsHeapBytes: Math.max(...run.memory.map((item) => item.jsUsedHeapBytes)), memory: run.memory}});
  console.log(JSON.stringify(summaries.at(-1)));
}
const report = {measuredAt: new Date().toISOString(), environment: {platform: process.platform, node: process.version,
  chromium: browser.version(), viewport: [1440, 950]}, errors, summaries};
await writeFile(output, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
await browser.close();
if (errors.length) process.exitCode = 1;
