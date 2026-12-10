import assert from 'node:assert/strict';
import { cpus, release, totalmem } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import { startPreview } from '../print/local-server.mjs';

const option = (name, fallback) => Number(process.argv.find((argument) => argument.startsWith('--' + name + '='))?.split('=')[1] ?? fallback);
const frames = option('frames', 42);
const repetitions = option('repetitions', 2);
const soakSeconds = option('soak-seconds', 45);
if (!(Number.isInteger(frames) && frames >= 20 && frames <= 120 && Number.isInteger(repetitions) && repetitions >= 1 && repetitions <= 5 &&
  Number.isInteger(soakSeconds) && soakSeconds >= 0 && soakSeconds <= 180)) throw new Error('Invalid benchmark bounds');
const output = resolve(process.argv.find((value, index) => index >= 2 && !value.startsWith('--')) ?? fileURLToPath(new URL('evidence/', import.meta.url)));
await mkdir(output, { recursive: true });
const summary = (values) => {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  return { p50: ordered[Math.ceil(ordered.length * .5) - 1], p95: ordered[Math.ceil(ordered.length * .95) - 1], max: ordered.at(-1) };
};
const cpuTimes = () => cpus().reduce(([idle, total], core) => [idle + core.times.idle, total + Object.values(core.times).reduce((sum, time) => sum + time, 0)], [0, 0]);
const cpuBusy = ([oldIdle, oldTotal], [newIdle, newTotal]) => newTotal > oldTotal
  ? (1 - (newIdle - oldIdle) / (newTotal - oldTotal)) * 100 : null;
const limits = [
  'Wave 1–3: identical quantized geometric vertices and sampled times. Canvas pixel width equals SVG layout width, DPR=1.',
  'Cold means the first backend submission within a prepared in-memory page, after its files loaded. Generation is timed separately.',
  'Submit durations end at JS/API return. First-to-rAF and interval metrics are browser scheduling proxies, not GPU completion, display scanout or actual displayed frames.',
  'Long intervals count scheduled rAF gaps greater than 1.5 times that engine/viewport idle p50. FPS is callback throughput.',
  'Input latency uses Playwright Enter to a native button; handler-to-rAF is a proxy. Player, file, mobile hardware and network latency are excluded.',
  'CPU is whole host sampled from cumulative OS CPU time. Chrome JS heap and task duration via CDP are not process/GPU memory or per-process CPU.',
  'The soak reuses a bounded prepared sequence and does not retain frame traces. WebKit heap, actual compositor frame delivery and GPU memory are NOT_MEASURED.',
];
const playwright = createRequire(import.meta.url)('playwright/package.json').version;
const host = { os: process.platform, version: release(), arch: process.arch, node: process.version, playwright,
  logicalCpus: cpus().length, cpu: cpus()[0]?.model, ramBytes: totalmem() };
const raw = { started: new Date().toISOString(), host, design: { frames, warmup: 5, repetitions, soakSeconds, limits }, scenarios: [], soaks: [], status: 'INCOMPLETE' };
const dump = (flag = 'w') => writeFile(resolve(output, 'render-comparison.json'), JSON.stringify(raw, null, 2) + '\n', { flag });
await dump('wx');
let server;

async function performanceMetrics(cdp) {
  if (!cdp) return null;
  const result = await cdp.send('Performance.getMetrics');
  const values = Object.fromEntries(result.metrics.map(({ name, value }) => [name, value]));
  const heap = await cdp.send('Runtime.getHeapUsage');
  return { heapUsedBytes: heap.usedSize, heapTotalBytes: heap.totalSize, taskSeconds: values.TaskDuration, scriptSeconds: values.ScriptDuration };
}

try {
  server = await startPreview();
  const idle = cpuTimes();
  await sleep(1500);
  raw.host.idleCpuBusyPercent = cpuBusy(idle, cpuTimes());
  for (const [name, engine] of [['chromium', chromium], ['webkit', webkit]]) {
    const browser = await engine.launch();
    try {
      for (const [size, width, height] of [['pc', 1365, 900], ['mobile', 390, 844]]) {
        const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: size === 'mobile' });
        try {
          const page = await context.newPage();
          const pageErrors = [];
          page.on('pageerror', (error) => pageErrors.push(error.message));
          await page.goto(server.url + '/research/ukiyoe-motion/bench/');
          await page.waitForFunction(() => !!globalThis.bench);
          const cdp = name === 'chromium' ? await context.newCDPSession(page) : null;
          if (cdp) await cdp.send('Performance.enable');
          const idleIntervals = await page.evaluate(() => bench.idleIntervals());
          const idleMedian = summary(idleIntervals).p50;
          for (const level of [1, 2, 3]) {
            for (const animated of [false, true]) {
              const prepared = await page.evaluate(([level, animated, frames]) => bench.prepare(level, animated, frames), [level, animated, frames]);
              assert.equal(prepared.dpr, 1);
              for (let repetition = 0; repetition < repetitions; repetition++) {
                const order = (level + repetition + Number(animated) + Number(size === 'mobile')) % 2
                  ? ['canvas', 'svg'] : ['svg', 'canvas'];
                for (const backend of order) {
                  await page.locator('#probe').focus();
                  const heapBefore = await performanceMetrics(cdp);
                  const cpuBefore = cpuTimes();
                  const work = page.evaluate((backend) => bench.run(backend, 5), backend);
                  const probe = page.waitForFunction(() => document.body.dataset.measuring === 'true', null, { timeout: 5000 })
                    .then(() => page.keyboard.press('Enter'));
                  const [measured] = await Promise.all([work, probe]);
                  const hostCpuBusyPercent = cpuBusy(cpuBefore, cpuTimes());
                  const heapAfter = await performanceMetrics(cdp);
                  const intervalTotal = measured.intervals.reduce((sum, value) => sum + value, 0);
                  raw.scenarios.push({ name, version: browser.version(), size, viewport: [width, height], level,
                    animated, repetition: repetition + 1, order, backend, prepared, idleIntervals, hostCpuBusyPercent,
                    heapBefore, heapAfter, fpsRaf: measured.count * 1000 / intervalTotal,
                    gapCount: measured.intervals.filter((value) => value > idleMedian * 1.5).length,
                    intervalSummaryMs: summary(measured.intervals), submissionSummaryMs: summary(measured.submissions), ...measured });
                }
              }
            }
          }
          await dump();
          console.log(name + ' ' + size + ': ' + raw.scenarios.length + ' scenario rows saved');
          if (size === 'pc' && soakSeconds) {
            await page.evaluate((frames) => bench.prepare(3, true, frames), frames);
            for (const backend of name === 'chromium' ? ['canvas', 'svg'] : ['svg', 'canvas']) {
              const run = page.evaluate(([backend, duration]) => bench.run(backend, 5, duration), [backend, soakSeconds]);
              const checkpoints = [];
              const cpuBefore = cpuTimes();
              checkpoints.push({ mark: 'start', at: new Date().toISOString(), metrics: await performanceMetrics(cdp) });
              await sleep(soakSeconds * 500);
              checkpoints.push({ mark: 'mid', at: new Date().toISOString(), metrics: await performanceMetrics(cdp) });
              const measured = await run;
              const hostCpuBusyPercent = cpuBusy(cpuBefore, cpuTimes());
              checkpoints.push({ mark: 'end', at: new Date().toISOString(), metrics: await performanceMetrics(cdp) });
              raw.soaks.push({ name, version: browser.version(), size, level: 3, backend, expectedSeconds: soakSeconds,
                hostCpuBusyPercent, fpsRaf: measured.count * 1000 / measured.elapsedMs, checkpoints, ...measured });
              await dump();
              console.log(name + ' ' + backend + ': soak ' + Math.round(measured.elapsedMs / 1000) + ' s saved');
            }
          }
          assert.deepEqual(pageErrors, []);
        } finally {
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  }
  const pairs = new Map();
  for (const row of raw.scenarios) {
    const key = [row.name, row.size, row.level, row.animated, row.repetition].join('/');
    const identity = [row.prepared.geometryHash, row.prepared.renderedWidth, row.prepared.renderedHeight].join('/');
    if (pairs.has(key)) assert.equal(identity, pairs.get(key));
    else pairs.set(key, identity);
  }
  assert.equal(raw.scenarios.length, 48 * repetitions);
  assert.equal(pairs.size, 24 * repetitions);
  raw.status = 'COMPLETE';
} catch (error) {
  raw.error = error.message;
  throw error;
} finally {
  await server?.close();
  raw.ended = new Date().toISOString();
  await dump();
}
