import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, webkit} from 'playwright';

const [url, output] = process.argv.slice(2);
if (!url || !output) throw new Error('Pass the reviewed studio URL and a fresh evidence directory.');
await mkdir(output, {recursive: true});
const expectedHead = process.env.FORMULA_EXPECT_HEAD;
const expectedTree = process.env.FORMULA_EXPECT_TREE;
const targets = process.env.FORMULA_BROWSERS?.split(',');
const results = [];

const mode = (page, name) => page.locator(`#modes [data-mode="${name}"]`).click();
const choose = async (page, id) => {
  await page.locator('#search').fill(id);
  await page.locator(`#formula-list button[data-id="${id}"]`).click();
};
const path = (page, id) => page.locator(`#stage [data-formula="${id}"]`).first();
const setControl = (page, id, value, event = 'input') => page.locator('#' + id).evaluate((control, payload) => {
  control.value = String(payload.value);
  control.dispatchEvent(new Event(payload.event, {bubbles: true}));
}, {value, event});
const show = async (pane) => {
  if (!await pane.evaluate(node => node.open)) await pane.locator('summary').click();
};
const scene = (page) => page.locator('#stage [data-element]').evaluateAll((nodes) => nodes
  .filter(node => node.style.display !== 'none').map(node => [node.dataset.element, node.getAttribute('d'),
    node.getAttribute('fill'), node.getAttribute('stroke')]));

for (const [name, browserType, options] of [
  ['chromium', chromium, {}], ['edge', chromium, {channel: 'msedge'}], ['webkit', webkit, {}],
]) {
  if (targets && !targets.includes(name)) continue;
  let browser;
  const report = {browser: name, status: 'FAIL', cases: [], pageErrors: [], httpRequests: []};
  results.push(report);
  try {
    browser = await browserType.launch(options);
    report.version = browser.version();
    const page = await browser.newPage({viewport: {width: 1440, height: 960}});
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => report.pageErrors.push(error.message));
    page.on('request', request => { if (/^https?:/.test(request.url())) report.httpRequests.push(request.url()); });
    const response = await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 30000});
    assert.equal(response?.status(), 200);
    report.pin = await page.locator('html').evaluate(node => ({head: node.dataset.revision ?? null, tree: node.dataset.tree ?? null}));
    if (expectedHead) assert.equal(report.pin.head, expectedHead);
    if (expectedTree) assert.equal(report.pin.tree, expectedTree);
    const bytes = url.startsWith('file:') ? await readFile(new URL(url)) : await response.body();
    report.htmlSha256 = createHash('sha256').update(bytes).digest('hex');
    await path(page, 'cat-eyes-01').waitFor({state: 'attached'});
    const run = async (title, body) => {
      try { report.cases.push({title, status: 'PASS', details: await body()}); }
      catch (error) { report.cases.push({title, status: 'FAIL', error: error.stack}); process.exitCode = 1; }
    };

    await run('original and edited reference edges differ in current and A/B states', async () => {
      await page.locator('#artwork').selectOption('synthetic-100');
      await mode(page, 'analysis');
      await choose(page, 'sample-0002');
      const editor = page.locator('#inspector [data-editor]');
      await show(editor);
      const before = await path(page, 'sample-0002').getAttribute('d');
      await page.locator('#expression-input').fill('350');
      await editor.locator('[data-action="expression"]').click();
      const after = await path(page, 'sample-0002').getAttribute('d');
      assert.notEqual(before, after);
      await mode(page, 'motion');
      await page.locator('#compare-mode').selectOption('edit');
      await show(page.locator('#cause-panel'));
      const edge = page.locator('#cause-graph [data-from="a"][data-to="局所形状"]');
      const counts = {};
      for (const key of ['original', 'current', 'before', 'after']) {
        await page.locator('#cause-state').selectOption(key);
        counts[key] = await edge.count();
      }
      assert.deepEqual(counts, {original: 1, current: 0, before: 1, after: 0});
      return counts;
    });

    await run('domain-only edit reports sampling separately and earlier journal remains replayable', async () => {
      await mode(page, 'analysis');
      await choose(page, 'sample-0002');
      const editor = page.locator('#inspector [data-editor]');
      await show(editor);
      await page.locator('#domain-start').fill('10');
      await editor.locator('[data-action="domain"]').click();
      await mode(page, 'motion');
      await show(page.locator('details').filter({has: page.locator('#history')}));
      await page.locator('#history li').filter({hasText: /定義域/}).first().locator('[data-action="history-compare"]').click();
      const summary = await page.locator('#diff-list [data-diff="sample-0002"] summary').textContent();
      assert.match(summary, /定義域/);
      assert.match(summary, /標本|サンプル/);
      assert.doesNotMatch(summary, /同一パラメーターの描画座標/);
      const history = page.waitForEvent('download');
      await page.locator('details').filter({has: page.locator('#history')}).locator('[data-action="save-history"]').click();
      const downloaded = JSON.parse(await readFile(await (await history).path(), 'utf8'));
      assert.equal(downloaded.schemaVersion, 3);
      assert.match(downloaded.model, /sha256:[a-f0-9]{64}$/);
      const old = {...downloaded, schemaVersion: 2, model: 'formula-studio/2.1/synthetic-100'};
      const oldBytes = JSON.stringify(old);
      await mode(page, 'analysis');
      await choose(page, 'sample-0002');
      const current = await path(page, 'sample-0002').getAttribute('d');
      await page.locator('#history-file').setInputFiles({name: 'history-v2-negative.json', mimeType: 'application/json', buffer: Buffer.from(oldBytes)});
      await page.waitForFunction(() => /同じモデル|旧版|バージョン|世代/.test(document.querySelector('#status').textContent));
      assert.equal(await path(page, 'sample-0002').getAttribute('d'), current);
      assert.equal(JSON.stringify(old), oldBytes);
      await page.locator('#history-file').setInputFiles({name: 'history-v3-positive.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(downloaded))});
      await page.waitForFunction(() => /履歴のモデル世代と状態を読み込み/.test(document.querySelector('#status').textContent));
      assert.equal(await path(page, 'sample-0002').getAttribute('d'), current);
      return {summary, journal: downloaded.model, historyV2RejectedWithoutOverwrite: true, historyV3Restored: true};
    });

    await run('group reveal labels differ from paint order and final painter order is invariant', async () => {
      await page.locator('#artwork').selectOption('cat');
      await mode(page, 'view');
      const original = await scene(page);
      await mode(page, 'build');
      await page.locator('#build-unit').selectOption('kind');
      await page.locator('#build-order').selectOption('paint');
      await setControl(page, 'build-position', 2);
      const grouped = await page.locator('#build-note').textContent();
      assert.match(grouped, /グループの描画初出順/);
      assert.match(grouped, /元描画番号.*69/);
      const displayed = (await scene(page)).map(([id]) => id);
      assert.ok(displayed.includes('cat-eyes-01-1'));
      assert.ok(!displayed.includes('cat-ground-03-1'));
      const finalCounts = {};
      for (const order of ['paint', 'learn', 'curated']) {
        await page.locator('#build-order').selectOption(order);
        const end = await page.locator('#build-position').getAttribute('max');
        await setControl(page, 'build-position', end);
        const completed = await scene(page);
        assert.deepEqual(completed, original);
        finalCounts[order] = completed.length;
      }
      return {grouped, finalCounts};
    });

    await run('three rendering routes preserve geometry and periodic interval analysis survives mode switches', async () => {
      await mode(page, 'analysis');
      await choose(page, 'cat-eyes-01');
      const baseline = await path(page, 'cat-eyes-01').getAttribute('d');
      await show(page.locator('#render-controls'));
      const routes = {};
      for (const backend of ['svg', 'canvas', 'webgl']) {
        await page.locator('#renderer').selectOption(backend);
        assert.equal(await path(page, 'cat-eyes-01').getAttribute('d'), baseline);
        const active = await page.locator('#stage').getAttribute('data-renderer');
        const status = await page.locator('#renderer-status').textContent();
        if (backend === 'svg') assert.equal(active, 'svg');
        else if (backend === 'canvas') assert.equal(active, 'canvas-svg');
        else if (active !== 'webgl-svg') assert.match(status, /WebGL未使用/);
        routes[backend] = {active, status};
      }
      await page.locator('#renderer').selectOption('svg');
      await mode(page, 'motion');
      await page.locator('#compare-mode').selectOption('ab');
      await setControl(page, 'time-a', 0, 'change');
      await setControl(page, 'time-b', 4.8, 'change');
      await page.locator('#interval-probe').click();
      const periodic = await page.locator('#interval-result').textContent();
      assert.match(periodic, /区間内で変化した式 [1-9]/);
      await setControl(page, 'time-b', 1.776, 'change');
      await page.locator('#heat-mode').selectOption('coordinates');
      assert.match(await page.locator('#heat-legend').textContent(), /描画座標差/);
      return {routes, periodic};
    });

    await run('portal selects all three workshops and exposes the originals', async () => {
      const options = page.locator('#artwork > option');
      assert.equal(await options.count(), 9);
      const started = {};
      for (const key of ['art', 'analysis', 'effects']) {
        const control = page.locator(`[data-workshop="${key}"]`);
        await control.click();
        assert.equal(await control.getAttribute('aria-pressed'), 'true');
        started[key] = await page.locator('#modes [aria-pressed=true]').getAttribute('data-mode');
      }
      assert.deepEqual(started, {art: 'view', analysis: 'analysis', effects: 'motion'});
      const featured = page.locator('#featured-works button');
      assert.equal(await featured.count(), 2);
      const works = await featured.evaluateAll((buttons) => buttons.map(item => item.dataset.id));
      for (const id of works) {
        await page.locator(`#featured-works [data-id="${id}"]`).click();
        assert.equal(await page.locator('#artwork').inputValue(), id);
        assert.ok((await scene(page)).length > 0);
      }
      return {started, itemCount: 9, originalWorks: works};
    });
    await page.screenshot({path: join(output, name + '-desktop.png'), fullPage: true});

    const mobile = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true});
    mobile.on('pageerror', error => report.pageErrors.push(error.message));
    await mobile.goto(url, {waitUntil: 'domcontentloaded', timeout: 30000});
    await path(mobile, 'cat-eyes-01').waitFor({state: 'attached'});
    await mobile.locator('.mobile-panels [data-panel="library"]').tap();
    await choose(mobile, 'cat-eyes-01');
    await mobile.locator('.mobile-panels [data-panel="detail"]').tap();
    const overflow = () => mobile.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const portraitOverflow = await overflow();
    assert.ok(portraitOverflow <= 1);
    await mobile.setViewportSize({width: 844, height: 390});
    const landscapeOverflow = await overflow();
    assert.ok(landscapeOverflow <= 1);
    assert.equal(await mobile.locator('#artwork').inputValue(), 'cat');
    assert.match(await mobile.locator('#inspector').textContent(), /cat-eyes-01/);
    report.mobile = {touchEmulation: true, portraitOverflow, landscapeOverflow, retainedSelection: true};
    await mobile.screenshot({path: join(output, name + '-landscape.png'), fullPage: true});
    assert.deepEqual(report.pageErrors, []);
    if (url.startsWith('file:')) assert.deepEqual(report.httpRequests, []);
    if (report.cases.every(({status}) => status === 'PASS')) report.status = 'PASS';
  } catch (error) {
    report.error = error.stack;
    process.exitCode = 1;
  } finally { await browser?.close(); }
}

await writeFile(join(output, 'phase3-review.json'), JSON.stringify({measuredAt: new Date().toISOString(), url, results}, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(results));
