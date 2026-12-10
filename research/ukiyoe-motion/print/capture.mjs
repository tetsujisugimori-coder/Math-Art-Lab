import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import { startPreview } from './local-server.mjs';

const output = resolve(process.argv[2] ?? fileURLToPath(new URL('evidence', import.meta.url)));
await mkdir(output, { recursive: true });
const results = [];
const server = await startPreview();
try {
  for (const [engine, browserType] of [['chromium', chromium], ['webkit', webkit]]) {
    const browser = await browserType.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1380, height: 970 }, deviceScaleFactor: 1 });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      for (const work of ['fuji', 'wave']) {
        await page.goto(server.url + '/research/ukiyoe-motion/print/#' + work);
        await page.locator('body[data-ready=true][data-work=' + work + ']').waitFor();
        const comparison = await page.locator('canvas[data-preset]').evaluateAll((canvases) => canvases.map((canvas) => canvas.toDataURL()));
        assert.equal(new Set(comparison).size, 4);
        assert.equal(await page.locator('#preview').evaluate((canvas) => canvas.toDataURL()), comparison[0]);
        const changes = [];
        for (const input of await page.locator('#options input').all()) {
          await input.check();
          const alternate = await page.locator('#preview').evaluate((canvas) => canvas.toDataURL());
          assert.notEqual(alternate, comparison[0], await input.getAttribute('name'));
          changes.push(await input.getAttribute('name'));
          await page.locator('#reset').click();
          assert.equal(await page.locator('#preview').evaluate((canvas) => canvas.toDataURL()), comparison[0]);
        }
        const row = { engine, version: browser.version(), work, distinctPresets: 4, individualEffects: changes, restorePure: 'PASS' };
        if (engine === 'chromium') {
          const filename = work + '-print-comparison.png';
          const image = await page.locator('#plates').screenshot({ path: resolve(output, filename) });
          Object.assign(row, { filename, bytes: image.length, sha256: createHash('sha256').update(image).digest('hex') });
        }
        results.push(row);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      assert.deepEqual(errors, []);
      if (engine === 'chromium') {
        const image = await page.screenshot({ path: resolve(output, 'mobile-print.png') });
        results.push({ engine, viewport: [390, 844], filename: 'mobile-print.png', bytes: image.length, sha256: createHash('sha256').update(image).digest('hex') });
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
  await writeFile(resolve(output, 'print-checks.json'), JSON.stringify({ date: new Date().toISOString(), node: process.version, results }, null, 2) + '\n');
}
