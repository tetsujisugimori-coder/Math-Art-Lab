import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [workspace, viewer, report] = process.argv.slice(2);
if (!workspace || !viewer || !report) throw new Error('Usage: node check-viewer.mjs WORKSPACE VIEWER_DIR NEW_OUTPUT_JSON');
const { chromium, webkit } = createRequire(join(resolve(workspace), 'package.json'))('playwright');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.json': 'application/json', '.glb': 'model/gltf-binary' };
const server = createServer(async (req, res) => {
  const path = req.url;
  let file;
  if (['/', '/viewer.css', '/viewer.js'].includes(path)) file = join(viewer, path === '/' ? 'index.html' : basename(path));
  if (/^\/release\/(wave|fuji|frog)\/(front\.png|cut\.png|stack\.png|relief\.png|fold\.png|light-right\.png|geometry\.json|paper\.glb)$/.test(path)) {
    file = join(here, path);
  }
  if (!file) { res.writeHead(404).end(); return; }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': mime[extname(file)], 'cache-control': 'no-store' }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
const address = await new Promise((ready, reject) => {
  server.listen(0, '127.0.0.1', () => ready(server.address()));
  server.on('error', reject);
});
const source = `http://127.0.0.1:${address.port}/`;
const hash = data => createHash('sha256').update(data).digest('hex');
const findings = [];
try {
  for (const [engine, driver, args] of [
    ['chromium', chromium, ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']],
    ['webkit', webkit, []],
  ]) {
    let browser;
    try {
      browser = await driver.launch({ args, timeout: 10000 });
      const wide = engine === 'chromium';
      const page = await browser.newPage({ viewport: { width: wide ? 1200 : 390, height: 900 } });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(source, { waitUntil: 'domcontentloaded' });
      await page.locator('#flat canvas').waitFor();
      for (const [work, count] of [['wave', 159], ['fuji', 78], ['frog', 98]]) {
        await page.locator('#work').selectOption(work);
        await page.locator('#planar').selectOption('svg');
        await page.waitForFunction(wanted => document.querySelectorAll('#flat path').length === wanted, count);
        const svg = page.locator('#flat svg');
        assert.equal(await svg.getAttribute('viewBox'), '0 0 760 470');
        await page.locator('#treatment').selectOption('relief');
        await page.waitForFunction(name => {
          const image = document.querySelector('#still');
          return image.src.endsWith(`/${name}/relief.png`) && image.complete && image.naturalWidth === 608;
        }, work);
        assert.equal(await page.locator('#geometry').getAttribute('href'), `./release/${work}/geometry.json`);
      }
      await page.locator('#work').selectOption('wave');
      await page.locator('#treatment').selectOption('light-right');
      await page.waitForFunction(() => {
        const image = document.querySelector('#still');
        return image.src.endsWith('/wave/light-right.png') && image.complete && image.naturalWidth === 608;
      });
      await page.locator('#treatment').selectOption('fold');
      await page.locator('#planar').selectOption('canvas');
      await page.locator('#flat canvas').waitFor();
      await page.locator('#load-model').focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => /GLBを表示しました|立体を表示できません/.test(document.querySelector('#status').textContent));
      const actualModel = await page.locator('#three').isVisible();
      let pixelChange = false;
      if (actualModel) {
        const before = hash(await page.locator('#three canvas').screenshot());
        await page.locator('#angle').focus();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        const after = hash(await page.locator('#three canvas').screenshot());
        pixelChange = before !== after;
        assert.ok(pixelChange);
      }
      if (wide) assert.ok(actualModel, 'Expected SwiftShader to display the GLB');
      const layout = await page.evaluate(() => ({ content: document.body.scrollWidth, window: innerWidth }));
      assert.ok(layout.content <= layout.window);
      assert.deepEqual(errors, []);
      if (wide) await page.screenshot({ path: resolve(report + '.png'), fullPage: true });
      findings.push({ engine, version: browser.version(), width: layout.window, staticView: 'PASS',
        actualGlb: actualModel ? 'PASS' : 'NOT_TESTED; still fallback surfaced', keyboardPixelChange: pixelChange });
    } catch (error) {
      findings.push({ engine, status: 'FAIL', error: error.message });
      process.exitCode = 1;
    } finally {
      await browser?.close();
    }
  }
} finally {
  await new Promise(complete => server.close(complete));
  await writeFile(report, JSON.stringify({ testedAt: new Date().toISOString(), findings }, null, 2) + '\n', { flag: 'wx' });
}
console.log(JSON.stringify(findings, null, 2));
