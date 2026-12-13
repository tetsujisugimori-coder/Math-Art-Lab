import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright';
import { catEyeVerticalLandmark } from './independent-oracle.mjs';

const [url, output = 'test-results/formula-analysis-independent'] = process.argv.slice(2);
if (!url) throw new Error('Pass the loopback preview URL or the offline file URL');
await mkdir(output, { recursive: true });
const targets = [
  ['chromium', chromium, {}],
  ['edge', chromium, {channel: 'msedge'}],
  ['webkit', webkit, {}],
];
const wanted = process.env.FORMULA_BROWSERS?.split(',');
const results = [];

const curve = (page, id) => page.locator('#stage [data-element][data-formula="' + id + '"]').first();
const seek = (page, value) => page.locator('#time').evaluate((field, value) => {
  field.value = value.toString();
  field.dispatchEvent(new Event('input', {bubbles: true}));
}, value);
const select = async (page, id) => {
  await page.locator('#search').fill(id);
  await page.locator('#formula-list button').filter({hasText: id}).first().click();
};
const mode = (page, name) => page.locator('#modes [data-mode="' + name + '"]').click();
const formValue = (page, selector, value) => page.locator(selector).evaluate((field, value) => {
  field.value = String(value);
  field.dispatchEvent(new Event('input', {bubbles: true}));
  field.dispatchEvent(new Event('change', {bubbles: true}));
}, value);

async function clickCurve(page, id, fraction = .45) {
  const el = curve(page, id);
  await el.scrollIntoViewIfNeeded();
  const point = await el.evaluate((path, fraction) => {
    const local = path.getPointAtLength(path.getTotalLength() * fraction);
    const {x, y} = local.matrixTransform(path.getScreenCTM());
    return {x, y};
  }, fraction);
  await page.mouse.click(point.x, point.y);
}

async function snapshotFigure(page, id) {
  return curve(page, id).getAttribute('d');
}

async function diffText(page) {
  return [
    await page.locator('#diff-summary').textContent(),
    await page.locator('#diff-list').textContent(),
  ].join('\n');
}

async function cases(page, result) {
  const tests = result.tests = [];
  const scenario = async (name, body) => {
    try {
      await body();
      tests.push({name, status: 'PASS'});
    } catch (error) {
      tests.push({name, status: 'FAIL', error: error.stack});
      process.exitCode=1;
    }
  };

  await scenario('source curve in list, inspector and actual SVG agree', async () => {
    await select(page, 'cat-eyes-01');
    assert.match(await page.locator('#inspector').textContent(), /cat-eyes-01/);
    const selector = curve(page, 'cat-eyes-01');
    assert.equal(await selector.count(), 1);
    assert.equal(await page.locator('#stage > g:last-child path').first().getAttribute('d'), await selector.getAttribute('d'));
    const points = (await selector.getAttribute('d')).match(/-?\d+(?:\.\d+)?/g).map(Number);
    const expected = catEyeVerticalLandmark(false);
    assert.ok(Math.abs(expected[0] - points[24]) < .002 && Math.abs(expected[1] - points[25]) < .002,
      'quarter-point at initial time agrees with independent ellipse axis calculation');
    await page.locator('#graph-view').click();
    await page.locator('#solo').check();
    assert.equal(await page.locator('#stage [data-element][data-formula]:visible').count(), 1);
    const viewport = await page.locator('#stage').getAttribute('viewBox');
    await page.locator('#zoom-in').click();
    assert.notEqual(await page.locator('#stage').getAttribute('viewBox'), viewport);
    await page.locator('#zoom-reset').click();
    await page.locator('#solo').uncheck();
    await page.locator('#painting-view').click();
  });

  await scenario('time A and B, periodic history, play/pause/stop and deterministic seek', async () => {
    await mode(page, 'motion');
    await page.locator('#compare-mode').selectOption('ab');
    await formValue(page, '#time-a', 0);
    await formValue(page, '#time-b', 1.776);
    assert.match(await diffText(page), /時間変数/);
    assert.match(await diffText(page), /cat-eyes-01|目のまばたき/);
    assert.match(await page.locator('#diff-list [data-diff="cat-eyes-01"] summary').textContent(), /時間変数/);
    await seek(page, 1.776);
    const blinkShape = await snapshotFigure(page, 'cat-eyes-01');
    const peak = catEyeVerticalLandmark(true);
    const values = blinkShape.match(/-?\d+(?:\.\d+)?/g).map(Number);
    assert.ok(Math.abs(peak[0] - values[24]) < .002 && Math.abs(peak[1] - values[25]) < .002);
    await seek(page, 3.3);
    await seek(page, 1.776);
    assert.equal(await snapshotFigure(page, 'cat-eyes-01'), blinkShape);
    await page.locator('#compare-mode').selectOption('initial');
    await seek(page, 4.8);
    assert.ok(await page.locator('#history [data-action="history-compare"]').count() > 0);
    assert.match(await page.locator('#diff-summary').textContent(), /変化 0/);
    await page.locator('#stop').click();
    assert.equal(Number(await page.locator('#time').inputValue()), 0);
    await page.locator('#frame-next').click();
    assert.ok(Number(await page.locator('#time').inputValue()) > 0);
    await page.locator('#frame-back').click();
    assert.equal(Number(await page.locator('#time').inputValue()), 0);
    await page.locator('#speed').selectOption('2');
    await page.locator('#play').click();
    await page.waitForFunction(() => Number(document.querySelector('#time').value) > .2);
    await page.locator('#pause').click();
    const pausedAt = await page.locator('#time').inputValue();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.locator('#time').inputValue(), pausedAt);
    await page.locator('#stop').click();
    assert.equal(Number(await page.locator('#time').inputValue()), 0);
  });

  await scenario('camera-only control changes the view without touching paths', async () => {
    await mode(page, 'motion');
    await page.locator('#compare-mode').selectOption('initial');
    await page.locator('#motion-case').selectOption('camera');
    await seek(page, 0);
    const view0 = await page.locator('#stage').getAttribute('viewBox');
    const shape0 = await snapshotFigure(page, 'cat-eyes-01');
    await seek(page, 1.2);
    assert.notEqual(await page.locator('#stage').getAttribute('viewBox'), view0);
    assert.equal(await snapshotFigure(page, 'cat-eyes-01'), shape0);
    const text = await diffText(page);
    assert.match(text, /カメラ/);
    assert.doesNotMatch(text, /入力係数|関数形式|親部位の変換/);
    await page.locator('#motion-case').selectOption('art');
    await page.locator('#stop').click();
  });

  await scenario('frog parent movement and reverse selection at an overlapping curve', async () => {
    await page.locator('#artwork').selectOption('frog');
    await mode(page, 'motion');
    await page.locator('#compare-mode').selectOption('initial');
    await seek(page, 1.82);
    assert.match(await diffText(page), /親部位の変換/);
    assert.match(await page.locator('#diff-list [data-diff="frog-body-01"] summary').textContent(), /^親部位の変換$/);
    await mode(page, 'analysis');
    await page.locator('#search').fill('');
    await seek(page, 0);
    await clickCurve(page, 'frog-farLimbs-01', .03);
    assert.ok(await page.locator('#hit-choices').isVisible());
    const choices = await page.locator('#hits button').allTextContents();
    assert.ok(choices.length >= 2);
    const target = page.locator('#hits button').filter({hasText: 'frog-farLimbs-01'});
    await target.first().click();
    assert.match(await page.locator('#inspector').textContent(), /frog-farLimbs-01/);
    assert.equal(await page.locator('#formula-list [data-id="frog-farLimbs-01"][aria-current=true]').count(), 1);
    assert.equal(await page.locator('#part-tree details[open] [data-id="frog-farLimbs-01"][aria-current=true]').count(), 1);
    result.overlapChoices = choices;
  });

  await scenario('expression and domain editing, bad input rejection and settings round-trip', async () => {
    await page.locator('#artwork').selectOption('frog');
    await mode(page, 'analysis');
    await select(page, 'frog-water-01');
    const baseline = await snapshotFigure(page, 'frog-water-01');
    await page.locator('#inspector [data-editor] > summary').click();
    await page.locator('#expression-input').fill('["constructor","x"]');
    await page.locator('#inspector button[data-action="expression"]').click();
    assert.equal(await snapshotFigure(page, 'frog-water-01'), baseline);
    await page.locator('#expression-input').fill('["+",320,["*",0.5,"x"]]');
    await page.locator('#inspector button[data-action="expression"]').click();
    assert.notEqual(await snapshotFigure(page, 'frog-water-01'), baseline);
    await page.locator('#domain-start').fill('40');
    await page.locator('#inspector button[data-action="domain"]').click();
    const edited = await snapshotFigure(page, 'frog-water-01');
    assert.match(edited, /^M40 340L/);
    await page.locator('#inspector [data-settings] > summary').click();
    const nextDownload = page.waitForEvent('download');
    await page.locator('#inspector button[data-action="save-settings"]').click();
    const downloadedFile = await (await nextDownload).path();
    const json = JSON.parse(await readFile(downloadedFile, 'utf8'));
    assert.equal(json.schemaVersion, 1);
    assert.equal(json.artworkId, 'frog');
    assert.deepEqual(json.edits['frog-water-01'].expression, ['+', 320, ['*', .5, 'x']]);
    assert.equal(json.edits['frog-water-01'].domain[0], 40);
    await page.locator('#inspector button[data-action="reset"]').click();
    assert.equal(await snapshotFigure(page, 'frog-water-01'), baseline);
    await page.locator('#settings-file').setInputFiles(downloadedFile);
    await page.waitForFunction(() => document.querySelector('#stage [data-formula="frog-water-01"]')?.getAttribute('d')?.startsWith('M40 340L'));
    assert.equal(await snapshotFigure(page, 'frog-water-01'), edited);
    await page.locator('#inspector button[data-action="reset"]').click();
    assert.equal(await snapshotFigure(page, 'frog-water-01'), baseline);
  });
}

for (const [name, engine, options] of targets) {
  if (wanted && !wanted.includes(name)) continue;
  let browser;
  const result = {browser: name, status: 'FAIL'};
  results.push(result);
  try {
    browser = await engine.launch(options);
    result.version = browser.version();
    const page = await browser.newPage({ viewport: {width: 1440, height: 960} });
    page.setDefaultTimeout(8000);
    result.pageErrors = [];
    result.networkRequests = [];
    page.on('pageerror', error => result.pageErrors.push(error.stack));
    page.context().on('request', request => {
      if (/^https?:/.test(request.url())) result.networkRequests.push(request.url());
    });
    const response = await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 30000});
    result.responseStatus = response?.status() ?? null;
    if (url.startsWith('file:')) {
      result.htmlSha256 = createHash('sha256').update(await readFile(new URL(url))).digest('hex');
    } else if (response) {
      assert.equal(response.status(), 200);
      result.htmlSha256 = createHash('sha256').update(await response.body()).digest('hex');
    }
    result.pin = await page.locator('html').evaluate(root => ({head: root.dataset.revision ?? null, tree: root.dataset.tree ?? null}));
    if (process.env.FORMULA_EXPECT_HEAD) assert.equal(result.pin.head, process.env.FORMULA_EXPECT_HEAD);
    if (process.env.FORMULA_EXPECT_TREE) assert.equal(result.pin.tree, process.env.FORMULA_EXPECT_TREE);
    await curve(page, 'cat-eyes-01').waitFor({state: 'attached'});
    await page.screenshot({path: join(output, name + '-desktop.png'), fullPage: true});
    await cases(page, result);
    assert.deepEqual(result.pageErrors, []);
    if (result.tests.every(({status}) => status === 'PASS')) result.status = 'PASS';

    const mobile = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true});
    await mobile.goto(url, {waitUntil: 'domcontentloaded', timeout: 30000});
    await curve(mobile, 'cat-eyes-01').waitFor({state: 'attached'});
    await mobile.locator('.mobile-panels [data-panel=library]').tap();
    assert.ok(await mobile.locator('#search').isVisible());
    await select(mobile, 'cat-eyes-01');
    await mobile.locator('.mobile-panels [data-panel=detail]').tap();
    assert.ok(await mobile.locator('#inspector').isVisible());
    const horizontalOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(horizontalOverflow <= 1, '390 px horizontal overflow: ' + horizontalOverflow);
    result.mobileViewport = {width: 390, height: 844, touchEmulation: true, horizontalOverflow, status: 'PASS'};
    await mobile.screenshot({path: join(output, name + '-390px.png'), fullPage: true});
    if (url.startsWith('file:')) assert.deepEqual(result.networkRequests, []);
  } catch (error) {
    result.error = error.stack;
    result.status = 'FAIL';
    process.exitCode = 1;
  } finally {
    await browser?.close();
  }
}

const report = JSON.stringify({measuredAt: new Date().toISOString(), url, results}, null, 2);
await writeFile(join(output, 'browser-results.json'), report + '\n');
console.log(report);
