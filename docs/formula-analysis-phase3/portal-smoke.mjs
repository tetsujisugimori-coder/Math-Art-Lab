import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, webkit} from 'playwright';

const [url, output] = process.argv.slice(2);
if (!url || !output) throw new Error('Supply studio file URL and a fresh evidence directory.');
await mkdir(output, {recursive: true});
const wanted = process.env.FORMULA_BROWSERS?.split(',');
const results = [];
for (const [name, engine, options] of [['chromium', chromium, {}], ['edge', chromium, {channel: 'msedge'}], ['webkit', webkit, {}]]) {
  if (wanted && !wanted.includes(name)) continue;
  const browser = await engine.launch(options);
  const result = {name, version: browser.version(), cases: [], errors: []};
  try {
    const page = await browser.newPage({viewport: {width: 1366, height: 900}, deviceScaleFactor: 1});
    page.on('pageerror', (error) => result.errors.push(error.message));
    const run = async (label, action) => {
      try { result.cases.push({name: label, status: 'PASS', detail: await action()}); }
      catch (error) { result.cases.push({name: label, status: 'FAIL', error: error.stack}); process.exitCode = 1; }
    };
    await page.goto(url);
    await page.locator('#featured-works button').first().waitFor();
    result.pin = await page.locator('html').evaluate((el) => ({head: el.dataset.revision ?? null, tree: el.dataset.tree ?? null}));
    const seek = (time) => page.locator('#time').evaluate((input, value) => {
      input.value = value;
      input.dispatchEvent(new Event('input', {bubbles: true}));
    }, String(time));
    const artwork = page.locator('#artwork');
    const choose = async (part) => {
      await page.locator('[data-workshop="analysis"]').click();
      await page.locator('#search').fill(part);
      await page.locator('#formula-list button[data-action="select"]').first().click();
      return await page.locator('#formula-list [aria-current="true"]').getAttribute('data-id');
    };
    const readHits = async (id) => {
      const path = page.locator('#stage [data-formula="' + id + '"]').first();
      await path.scrollIntoViewIfNeeded();
      const point = await path.evaluate((node) => {
        const point = node.getPointAtLength(node.getTotalLength() / 2).matrixTransform(node.getScreenCTM());
        return {x: point.x, y: point.y};
      });
      await page.mouse.click(point.x, point.y);
      if (await page.locator('#hit-choices').isVisible()) {
        const ids = await page.locator('#hits button').evaluateAll((nodes) => nodes.map((node) => node.dataset.id));
        await page.locator('#close-hits').click();
        return ids;
      }
      return [await page.locator('#formula-list [aria-current="true"]').getAttribute('data-id')];
    };
    await run('all nine artworks draw without exceptions', async () => {
      const ids = await artwork.locator(':scope > option').evaluateAll((nodes) => nodes.map((item) => item.value));
      assert.equal(ids.length, 9);
      const counts = {};
      for (const id of ids) {
        await artwork.selectOption(id);
        await seek(.25);
        counts[id] = await page.locator('#stage [data-element]:visible').count();
        assert.ok(counts[id] > 10);
      }
      return counts;
    });
    await run('three studios preserve artwork, selected formula, zoom and time', async () => {
      await page.locator('#featured-works button').first().click();
      assert.equal(await artwork.inputValue(), 'sediment-calendar');
      const id = await choose('砂丘の主稜線');
      await seek(1.2);
      await page.locator('#zoom-in').click();
      const view = await page.locator('#stage').getAttribute('viewBox');
      for (const kind of ['art', 'effects', 'analysis']) {
        await page.locator('[data-workshop="' + kind + '"]').click();
        assert.equal(await artwork.inputValue(), 'sediment-calendar');
        assert.equal(await page.locator('#time').inputValue(), '1.2');
        assert.equal(await page.locator('#stage').getAttribute('viewBox'), view);
        assert.equal(await page.locator('#formula-list [aria-current="true"]').getAttribute('data-id'), id);
      }
    });
    await run('SVG and hybrid backends use the same actual selection candidates', async () => {
      await artwork.selectOption('cat');
      const id = await choose('cat-eyes-01');
      const path = page.locator('#stage [data-formula="' + id + '"]').first();
      const d = await path.getAttribute('d');
      if (!await page.locator('#render-controls').evaluate((el) => el.open)) await page.locator('#render-controls summary').click();
      const found = {};
      for (const mode of ['svg', 'canvas', 'webgl']) {
        await page.locator('#renderer').selectOption(mode);
        assert.equal(await path.getAttribute('d'), d);
        const backend = await page.locator('#stage').getAttribute('data-renderer');
        assert.ok(mode === 'svg' ? backend === 'svg' : ['canvas-svg', 'webgl-svg'].includes(backend));
        const hits = await readHits(id);
        assert.ok(hits.includes(id));
        found[mode] = {backend, hits};
      }
      assert.deepEqual(found.canvas.hits, found.svg.hits);
      assert.deepEqual(found.webgl.hits, found.svg.hits);
      await page.locator('#renderer').selectOption('svg');
      return found;
    });
    await run('heat map, causal graph, magnifier and closed cycle use the real cat', async () => {
      await artwork.selectOption('cat');
      await choose('cat-eyes-01');
      await page.locator('[data-workshop="effects"]').click();
      await seek(1.776);
      await page.locator('#heat-mode').selectOption('coordinates');
      assert.ok(await page.locator('[data-heat="coordinates"]').count() > 0);
      await page.locator('#cause-panel summary').click();
      assert.ok(await page.locator('[data-from="blink"][data-to="opening"]').count() > 0);
      await page.locator('#window-mode').selectOption('lens');
      assert.ok(await page.locator('#window-lens path').count() > 0);
      await page.locator('#compare-mode').selectOption('ab');
      await page.locator('#time-b').fill('4.8'); await page.locator('#time-b').press('Tab');
      await page.locator('#interval-probe').click();
      assert.ok(await page.locator('#interval-result button').count() > 0);
    });
    await run('forward and reverse construction preserve completed authored SVG markup', async () => {
      await artwork.selectOption('sediment-calendar');
      await page.locator('[data-workshop="art"]').click();
      const drawing = () => page.locator('#stage > g:nth-child(2) path:visible').evaluateAll((nodes) => nodes.map(
        (node) => [node.dataset.element, node.getAttribute('d'), node.getAttribute('fill'), node.getAttribute('opacity')]));
      const authored = await drawing();
      await page.locator('[data-entrance="build"]').click();
      await page.locator('#build-unit').selectOption('kind');
      await page.locator('#build-order').selectOption('curated');
      await page.locator('#build-position').evaluate((el) => {el.value = el.max; el.dispatchEvent(new Event('input'));});
      assert.deepEqual(await drawing(), authored);
      await page.locator('#build-back').click();
      assert.ok((await drawing()).length < authored.length);
      await page.locator('#build-next').click();
      assert.deepEqual(await drawing(), authored);
    });
    await run('screens of both original artworks', async () => {
      for (const id of ['sediment-calendar', 'mirror-caustic']) {
        await artwork.selectOption(id);
        await page.locator('[data-workshop="art"]').click();
        await seek(1.2);
        if (name === 'edge' || name === 'chromium') await page.locator('#stage').screenshot({path: join(output, name + '-' + id + '.png')});
      }
    });
  } finally {
    await browser.close();
  }
  if (result.errors.length) process.exitCode = 1;
  results.push(result);
}
await writeFile(join(output, 'portal-smoke.json'), JSON.stringify({when: new Date().toISOString(), results}, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(results.map(({name, cases, errors}) => ({name, cases: cases.map(({status, name}) => ({status, name})), errors}))));
