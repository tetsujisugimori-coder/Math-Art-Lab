import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, webkit} from 'playwright';

const [url, output] = process.argv.slice(2);
if (!url || !output) throw new Error('Pass the studio URL and a fresh evidence directory.');
await mkdir(output, {recursive: true});
const versions = [];
const engines = [['chromium', chromium, {}], ['edge', chromium, {channel: 'msedge'}], ['webkit', webkit, {}]];
const enabled = process.env.FORMULA_BROWSERS?.split(',');
const historyEntry = page => page.locator('#history li').filter({hasText: /0\.000 s.*1\.776 s/}).first();
const eye = page => page.locator('#diff-list [data-diff="cat-eyes-01"]');
const curve = (page, id) => page.locator(`#stage [data-formula="${id}"]`).first();
const mode = (page, name) => page.locator(`#modes [data-mode="${name}"]`).click();
const select = async (page, id) => {
  await page.locator('#search').fill(id);
  await page.locator(`#formula-list button[data-id="${id}"]`).click();
};
const seek = async (page, t) => page.locator('#time').evaluate((input, t) => {
  input.value = String(t);
  input.dispatchEvent(new Event('input', {bubbles: true}));
}, t);
const commitBlink = async (page, value) => {
  const input = page.locator('#param-blink');
  await input.fill(value);
  await input.press('Tab');
};
const expression = ['*', 101, 100, ['sin', ['*', 2 * Math.PI * 27 / 67, ['-', 'x', 30]]]];

for (const [name, engine, options] of engines) {
  if (enabled && !enabled.includes(name)) continue;
  let browser;
  const result = {name, status: 'FAIL', tests: [], errors: []};
  versions.push(result);
  try {
    browser = await engine.launch(options);
    result.version = browser.version();
    const page = await browser.newPage({viewport: {width: 1440, height: 960}});
    page.setDefaultTimeout(12000);
    page.on('pageerror', (error) => result.errors.push(error.message));
    const scenario = async (description, test) => {
      try {
        const details = await test();
        result.tests.push({description, status: 'PASS', ...(details && {details})});
      } catch (error) {
        result.tests.push({description, status: 'FAIL', error: error.stack});
        process.exitCode = 1;
      }
    };
    const response = await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 30000});
    assert.equal(response?.status(), 200);
    const bytes = url.startsWith('file:') ? await readFile(new URL(url)) : await response.body();
    result.htmlSha256 = createHash('sha256').update(bytes).digest('hex');
    result.pin = await page.locator('html').evaluate((node) => ({head: node.dataset.revision ?? null, tree: node.dataset.tree ?? null}));
    if (process.env.FORMULA_EXPECT_HEAD) assert.equal(result.pin.head, process.env.FORMULA_EXPECT_HEAD);
    if (process.env.FORMULA_EXPECT_TREE) assert.equal(result.pin.tree, process.env.FORMULA_EXPECT_TREE);
    await curve(page, 'cat-eyes-01').waitFor({state: 'attached'});

    await scenario('historical replay restores the recorded comparison after editing', async () => {
      await mode(page, 'motion');
      await seek(page, 1.776);
      await page.locator('details').filter({has: page.locator('#history')}).locator('summary').first().click();
      await historyEntry(page).locator('button[data-action="history-compare"]').click();
      const recorded = await eye(page).textContent();
      assert.match(recorded, /opening=1 → opening=0\.06/);
      await mode(page, 'analysis');
      await select(page, 'cat-eyes-01');
      await page.locator('#inspector [data-editor] summary').click();
      await commitBlink(page, '0');
      assert.match(await page.locator('#live-inspector').textContent(), /blink = 0/);
      const editedPath = await curve(page, 'cat-eyes-01').getAttribute('d');
      await mode(page, 'motion');
      await historyEntry(page).locator('button[data-action="history-compare"]').click();
      assert.equal(await eye(page).textContent(), recorded);
      assert.equal(await curve(page, 'cat-eyes-01').getAttribute('d'), editedPath);
      return {replayed: recorded};
    });

    await scenario('same-time input, effective value and coordinate changes are independently visible', async () => {
      await mode(page, 'analysis');
      await select(page, 'cat-eyes-01');
      const editPane = page.locator('#inspector [data-editor]');
      if (!await editPane.evaluate((node) => node.open)) await editPane.locator('summary').click();
      await commitBlink(page, '0.5');
      await mode(page, 'motion');
      await page.locator('#compare-mode').selectOption('edit');
      const labels = await eye(page).locator('summary').textContent();
      assert.match(labels, /入力係数/);
      assert.match(labels, /実効値/);
      assert.match(labels, /描画座標/);
      assert.doesNotMatch(labels, /時刻/);
      const difference = await eye(page).textContent();
      assert.match(difference, /opening=0\.06 → opening=0\.53/);
      return {labels, difference};
    });

    await scenario('versioned history JSON restores the saved generation and edit changes support undo/redo', async () => {
      const timeline = page.locator('details').filter({has: page.locator('#history')});
      const downloaded = page.waitForEvent('download');
      await timeline.locator('button[data-action="save-history"]').click();
      const data = await readFile(await (await downloaded).path());
      const json = JSON.parse(data.toString());
      assert.equal(json.schemaVersion, 2);
      assert.equal(json.artworkId, 'cat');
      assert.ok(typeof json.model === 'string' && json.model.length > 0);
      assert.equal(json.generations[json.editCursor]['cat-eyes-01'].params.blink, .5);
      assert.ok(json.entries.some(({a,b}) => a === 0 && b === 1.776));
      await mode(page, 'analysis');
      await select(page, 'cat-eyes-01');
      const pane = page.locator('#inspector [data-editor]');
      if (!await pane.evaluate(node => node.open)) await pane.locator('summary').click();
      const shape = curve(page, 'cat-eyes-01');
      const savedPath = await shape.getAttribute('d');
      await commitBlink(page, '0.7');
      const newPath = await shape.getAttribute('d');
      assert.notEqual(savedPath, newPath);
      await pane.locator('button[data-action="undo"]').click();
      assert.equal(await shape.getAttribute('d'), savedPath);
      await pane.locator('button[data-action="redo"]').click();
      assert.equal(await shape.getAttribute('d'), newPath);
      const mismatched = Buffer.from(JSON.stringify({...json, model: 'incompatible-fixture-model'}));
      await page.locator('#history-file').setInputFiles({name: 'mismatched-history.json', mimeType: 'application/json', buffer: mismatched});
      await page.waitForFunction(() => document.querySelector('#status').textContent.includes('同じモデル世代'));
      assert.equal(await shape.getAttribute('d'), newPath);
      await page.locator('#history-file').setInputFiles({name: 'saved-history.json', mimeType: 'application/json', buffer: data});
      await page.waitForFunction(() => document.querySelector('#status').textContent.includes('モデル世代と状態を読み込み'));
      assert.equal(await shape.getAttribute('d'), savedPath);
      await mode(page, 'motion');
      await historyEntry(page).locator('button[data-action="history-compare"]').click();
      assert.match(await eye(page).textContent(), /opening=1 → opening=0\.06/);
      return {schemaVersion: json.schemaVersion, generationCount: Object.keys(json.generations).length, entries: json.entries.length};
    });

    await scenario('inter-sample overshoot is blocked and a failed settings batch leaves no partial edits', async () => {
      await page.locator('#artwork').selectOption('frog');
      await mode(page, 'analysis');
      await select(page, 'frog-water-01');
      const path = curve(page, 'frog-water-01');
      const before = await path.getAttribute('d');
      await page.locator('#inspector [data-editor] summary').click();
      await page.locator('#expression-input').fill(JSON.stringify(expression));
      await page.locator('#inspector [data-action="expression"]').click();
      assert.equal(await path.getAttribute('d'), before);
      const control = await page.locator('#status').textContent();
      assert.ok(control.length, 'Expected a visible validation message');
      const other = curve(page, 'frog-water-02');
      const otherBefore = await other.getAttribute('d');
      await page.locator('#settings-file').setInputFiles({name: 'atomic-overshoot.json', mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({schemaVersion: 1, artworkId: 'frog', edits: {
          'frog-water-02': {expression: 350}, 'frog-water-01': {expression},
        }}))});
      await page.waitForFunction(() => !document.querySelector('#settings-file')?.value);
      await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
      assert.equal(await path.getAttribute('d'), before);
      assert.equal(await other.getAttribute('d'), otherBefore);
      await page.locator('#expression-input').fill('["+",320,["*",0.5,"x"]]');
      await page.locator('#inspector [data-action="expression"]').click();
      assert.match(await path.getAttribute('d'), /^M30 335L/);
      return {rejectedExpressionMessage: control, restoredValidControl: true};
    });

    await scenario('all eight modes are selectable and catalogue separates a late formula from viewport drawing', async () => {
      const buttons = page.locator('#modes [data-mode]');
      const ids = await buttons.evaluateAll((items) => items.map((item) => item.dataset.mode));
      assert.equal(ids.length, 8);
      for (const id of ids) {
        await mode(page, id);
        assert.equal(await page.locator(`#modes [data-mode="${id}"]`).getAttribute('aria-pressed'), 'true');
      }
      await mode(page, 'analysis');
      await page.locator('#artwork').selectOption('synthetic-5000');
      await select(page, 'sample-4999');
      assert.match(await page.locator('#inspector').textContent(), /sample-4999/);
      return {ids, visibleListRows: await page.locator('#formula-list [data-row]').count()};
    });

    await page.screenshot({path: join(output, name + '-desktop.png'), fullPage: true});
    const phone = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true});
    phone.on('pageerror', (error) => result.errors.push(error.message));
    await phone.goto(url, {waitUntil: 'domcontentloaded', timeout: 30000});
    await curve(phone, 'cat-eyes-01').waitFor({state: 'attached'});
    await phone.locator('.mobile-panels [data-panel="library"]').tap();
    await select(phone, 'cat-eyes-01');
    await phone.locator('.mobile-panels [data-panel="detail"]').tap();
    const over = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(over <= 1);
    result.mobileEmulation = {viewport: [390, 844], horizontalOverflowPx: over};
    await phone.screenshot({path: join(output, name + '-390.png'), fullPage: true});
    assert.deepEqual(result.errors, []);
    if (result.tests.every((entry) => entry.status === 'PASS')) result.status = 'PASS';
  } catch (error) {
    result.error = error.stack;
    process.exitCode = 1;
  } finally {
    await browser?.close();
  }
}

await writeFile(join(output, 'phase2-review.json'), JSON.stringify({measuredAt: new Date().toISOString(), url, versions}, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(versions));
