import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from 'playwright';

const directory = process.argv[2];
if (!directory) throw new Error('Pass the expanded PR #77 Workshop directory');
const root = resolve(directory);
const { startPreview } = await import(pathToFileURL(resolve(root, 'research/ukiyoe-comparison/server.mjs')));
const preview = await startPreview();
const results = [];

try {
  const source = await fetch(preview.url + '/research/ukiyoe/animals.mjs');
  const bytes = Buffer.from(await source.arrayBuffer());
  assert.equal(source.status, 200);
  assert.deepEqual(bytes, await readFile(resolve(root, 'research/ukiyoe/animals.mjs')));
  for (const [name, engine, options] of [
    ['Windows Edge', chromium, { channel: 'msedge' }],
    ['Windows WebKit', webkit, {}],
  ]) {
    const browser = await engine.launch(options);
    const result = { browser: name, version: browser.version(), status: 'FAIL' };
    results.push(result);
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => route.request().url().startsWith(preview.url + '/') ? route.continue() : route.abort());
      const response = await page.goto(preview.galleryUrl);
      assert.equal(response.status(), 200);
      result.edition = JSON.parse(await page.locator('#edition-pin').textContent());
      assert.equal(result.edition.head, '1af9119e99b922e88c2446a33aec7a39721b4628');
      assert.equal(result.edition.tree, 'f71d115bc0cc9e1e3f20dd95f47dec4ac6c5b010');
      await page.locator('.frame canvas').first().waitFor();
      const pixelHash = async () => createHash('sha256').update(await page.locator('.frame canvas').last().evaluate(canvas => canvas.toDataURL())).digest('hex');
      const fuji = await pixelHash();
      await page.locator('input[name=work][value=frog]').check();
      await page.locator('[data-control=motion]').last().selectOption('natural');
      const frog = await pixelHash();
      assert.notEqual(fuji, frog);
      await page.locator('#seek').evaluate(seek => {
        seek.value = '3.64';
        seek.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.match(await page.locator('#clock').textContent(), /3\.64/);
      const atSeek = await pixelHash();
      assert.notEqual(frog, atSeek);
      const before = await page.locator('[data-control=motion]').evaluateAll(selects => selects.map(select => select.value));
      await page.locator('#swap').click();
      const after = await page.locator('[data-control=motion]').evaluateAll(selects => selects.map(select => select.value));
      assert.deepEqual(after, before.slice().reverse());
      await page.locator('input[name=work][value=wave]').check();
      const wave = await pixelHash();
      assert.notEqual(wave, frog);
      const downloadPromise = page.waitForEvent('download');
      await page.locator('#save-settings').click();
      const notice = await downloadPromise;
      assert.equal(JSON.parse(await readFile(await notice.path(), 'utf8')).work, 'wave');
      assert.deepEqual(errors, []);
      result.pixelHashes = { fuji, frog, atSeek, wave };
      result.status = 'PASS';
    } catch (error) {
      result.error = error.stack;
      process.exitCode = 1;
    } finally {
      await browser.close();
    }
  }
  console.log(JSON.stringify({
    measuredAt: new Date().toISOString(), sourceSha256: createHash('sha256').update(bytes).digest('hex'), results,
  }, null, 2));
} finally {
  await preview.close();
}
