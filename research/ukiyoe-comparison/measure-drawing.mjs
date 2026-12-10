import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [sourceRoot, output] = process.argv.slice(2).map(value => resolve(value));
const { chromium, webkit } = createRequire(join(sourceRoot, 'package.json'))('playwright');
const { startPreview } = await import(pathToFileURL(join(sourceRoot, 'research/ukiyoe-motion/print/local-server.mjs')));
const server = await startPreview();
const rows = [];
const runtime = { start: new Date().toISOString(), node: process.version, arch: process.arch, rows };
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      for (const viewport of [{ width: 1365, height: 900 }, { width: 390, height: 844 }]) {
        for (const [deviceScaleFactor, canvasWidth] of [[1, null], [1, 360], [2, 360]]) {
          const context = await browser.newContext({ viewport, deviceScaleFactor });
          try {
            const page = await context.newPage();
            await page.goto(server.url + '/research/ukiyoe-motion/bench/');
            const results = await page.evaluate(async ({ canvasWidth }) => {
              const { buildScene } = await import('/research/ukiyoe/geometry.mjs');
              const { wave } = await import('/research/ukiyoe/landscapes.mjs');
              const { paintCanvas, svgScene } = await import('/research/ukiyoe/render.mjs');
              const surface = document.querySelector('#surface');
              const cssWidth = Math.round(surface.getBoundingClientRect().width);
              const backingWidth = canvasWidth ?? cssWidth;
              const scenes = Array.from({ length: 24 }, (_, index) => buildScene(wave, { time: index / 24, level: 3 }));
              const vertices = JSON.stringify(scenes.map(scene => scene.map(layer => layer.shapes.map(shape => shape.points))));
              const geometryHash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(vertices)))]
                .map(byte => byte.toString(16).padStart(2, '0')).join('');
              const raf = () => new Promise(resolve => requestAnimationFrame(resolve));
              const summary = [];
              for (const [repetition, order] of [[1, ['canvas', 'svg']], [2, ['svg', 'canvas']]]) {
                for (const backend of order) {
                  const canvas = document.createElement('canvas');
                  canvas.style.width = '100%';
                  canvas.style.height = 'auto';
                  surface.replaceChildren(...(backend === 'canvas' ? [canvas] : []));
                  function submit(scene) {
                    if (backend === 'canvas') paintCanvas(canvas, scene, backingWidth);
                    else surface.replaceChildren(svgScene(scene));
                  }
                  for (const scene of scenes.slice(0, 5)) { await raf(); submit(scene); }
                  let inserted = 0, removed = 0;
                  const count = records => {
                    for (const record of records) { inserted += record.addedNodes.length; removed += record.removedNodes.length; }
                  };
                  const observer = new MutationObserver(count);
                  observer.observe(surface, { childList: true });
                  const intervals = [], submissions = [];
                  let before = await raf();
                  for (const scene of scenes) {
                    const tick = await raf();
                    intervals.push(tick - before);
                    const now = performance.now();
                    submit(scene);
                    submissions.push(performance.now() - now);
                    before = tick;
                  }
                  count(observer.takeRecords());
                  observer.disconnect();
                  summary.push({ backend, repetition, cssWidth, cssHeight: surface.getBoundingClientRect().height, canvasWidth,
                    backingPixels: backend === 'canvas' ? canvas.width * canvas.height : null,
                    dpr: devicePixelRatio, geometryHash, inserted, removed, activeNodes: surface.querySelectorAll('*').length,
                    rafHz: scenes.length * 1000 / intervals.reduce((sum, value) => sum + value, 0), intervals, submissions,
                  });
                }
              }
              return summary;
            }, { canvasWidth });
            rows.push(...results.map(row => ({ engine: engine.name(), browser: browser.version(), viewport, ...row })));
          } finally { await context.close(); }
        }
      }
    } finally { await browser.close(); }
  }
} finally {
  await server.close();
  runtime.end = new Date().toISOString();
  await writeFile(output, JSON.stringify(runtime, null, 2) + '\n', { flag: 'wx' });
}
console.log(JSON.stringify({ rows: rows.length, hashes: [...new Set(rows.map(row => row.geometryHash))] }));
