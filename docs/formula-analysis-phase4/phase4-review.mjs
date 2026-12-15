import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, webkit} from 'playwright';

const [url, output] = process.argv.slice(2);
if (!url || !output) throw new Error('Pass the studio URL and a fresh evidence directory.');
await mkdir(output, {recursive:true});
const expectedHead = process.env.FORMULA_EXPECT_HEAD;
const expectedTree = process.env.FORMULA_EXPECT_TREE;
const expectedHtml = process.env.FORMULA_EXPECT_HTML;
const targets = process.env.FORMULA_BROWSERS?.split(',');
const report = {startedAt:new Date().toISOString(), url, expectedHead, expectedTree, expectedHtml, node:process.version, browsers:[]};
const mode = (page, value) => page.locator(`#modes [data-mode="${value}"]`).click();
const control = (page, id, value) => page.locator('#' + id).evaluate((node, next) => {
  node.value = String(next);
  node.dispatchEvent(new Event('input', {bubbles:true}));
  node.dispatchEvent(new Event('change', {bubbles:true}));
}, value);

for (const [name, runtime, options] of [['chromium',chromium,{}],['edge',chromium,{channel:'msedge'}],['webkit',webkit,{}]]) {
  if (targets && !targets.includes(name)) continue;
  let browser;
  const edition = {name,status:'FAIL',cases:[],errors:[]};
  report.browsers.push(edition);
  try {
    browser = await runtime.launch(options);
    edition.version = browser.version();
    const page = await browser.newPage({viewport:{width:1440,height:960}});
    page.setDefaultTimeout(10000);
    page.on('pageerror', (error) => edition.errors.push(error.message));
    const response = await page.goto(url, {waitUntil:'domcontentloaded',timeout:30000});
    assert.equal(response?.status(), 200);
    edition.pin = await page.locator('html').evaluate((node) => ({head:node.dataset.revision, tree:node.dataset.tree}));
    const bytes = url.startsWith('file:') ? await readFile(new URL(url)) : await response.body();
    edition.sha256 = createHash('sha256').update(bytes).digest('hex');
    if (expectedHead) assert.equal(edition.pin.head, expectedHead);
    if (expectedTree) assert.equal(edition.pin.tree, expectedTree);
    if (expectedHtml) assert.equal(edition.sha256, expectedHtml);
    const check = async (title, body) => {
      try { edition.cases.push({title,status:'PASS',details:await body()}); }
      catch (error) { edition.cases.push({title,status:'FAIL',error:error.stack}); process.exitCode = 1; }
    };

    await check('AZ2 real Worker returns coordinates, discards duplicate and older tickets, and cancels a seek', async () => {
      await page.locator('#research-panel > summary').click();
      await page.locator('#worker-probe').click();
      await page.waitForFunction(() => /遅延した旧応答：破棄/.test(document.querySelector('#worker-status').textContent));
      const acknowledgements = await page.locator('#worker-status').textContent();
      assert.match(acknowledgements,/最新応答：採用・座標一致/);
      assert.match(acknowledgements,/重複：破棄/);
      await mode(page,'motion');
      await page.locator('#worker-probe').evaluate((node) => {
        node.click();
        const slider = document.querySelector('#time');
        slider.value = '1';
        slider.dispatchEvent(new Event('input',{bubbles:true}));
      });
      await page.waitForFunction(() => /旧応答の受け付けを終了/.test(document.querySelector('#worker-status').textContent));
      return {acknowledgements, seek:await page.locator('#worker-status').textContent()};
    });

    await check('AZ1 current live values stay separate while split analysis reports an older frame', async () => {
      await mode(page,'analysis');
      await page.locator('#search').fill('cat-eyes-01');
      await page.locator('#formula-list button[data-id="cat-eyes-01"]').click();
      await mode(page,'motion');
      await page.locator('#compare-mode').selectOption('previous');
      await control(page,'time',1.62);
      await page.locator('#play').click();
      const samples = await page.evaluate(async () => {
        const data = [];
        for (let index = 0; index < 32; index++) {
          await new Promise(requestAnimationFrame);
          const status = document.querySelector('#stream-status');
          data.push({state:status.dataset.state,draw:+status.dataset.draw,analysis:+status.dataset.analysis,
            comparison:document.querySelector('[data-inspector-comparison]')?.textContent,
            values:document.querySelector('#live-inspector')?.firstElementChild?.textContent,
            summary:document.querySelector('#diff-summary')?.textContent});
        }
        return data;
      });
      await page.locator('#pause').click();
      const paused = await page.locator('#stream-status').evaluate((node) => ({state:node.dataset.state,draw:+node.dataset.draw,analysis:+node.dataset.analysis}));
      const stale = samples.filter(({state}) => state === 'older');
      assert.ok(stale.length > 0, JSON.stringify(samples));
      for (const item of stale) {
        assert.ok(item.draw > item.analysis);
        assert.match(item.values,/表示値の式時刻/);
        assert.ok(item.comparison && !item.comparison.includes(' ／ 変化'));
      }
      assert.deepEqual(paused, {state:'settled',draw:paused.draw,analysis:paused.draw});
      return {paused,samples};
    });

    await check('AZ3 periodic finding and honest unknown interval label', async () => {
      await page.locator('#compare-mode').selectOption('ab');
      await control(page,'time-a',0);
      await control(page,'time-b',4.8);
      await page.locator('#interval-probe').click();
      const text = await page.locator('#interval-result').textContent();
      const formulas = await page.locator('#interval-result [data-id]').evaluateAll((nodes) => nodes.map((node) => node.dataset.id));
      assert.match(text,/未証明または対象外/);
      assert.ok(formulas.length > 0);
      return {text,formulas};
    });

    await check('both phase-four original works open, seek deterministically, and switch renderers', async () => {
      const buttons = page.locator('#featured-works [data-id]');
      const ids = await buttons.evaluateAll((nodes) => nodes.map((node) => node.dataset.id));
      assert.equal(ids.length,2);
      const states = [];
      for (const id of ids) {
        await page.locator(`#featured-works [data-id="${id}"]`).click();
        assert.equal(await page.locator('#artwork').inputValue(),id);
        const paths = page.locator('#stage [data-element]');
        assert.ok(await paths.count() > 10);
        await mode(page,'motion');
        const pathSet = () => paths.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('d')).join('|'));
        await control(page,'time',.8); const first = await pathSet();
        await control(page,'time',1.4); const altered = await pathSet();
        await control(page,'time',.8); const repeated = await pathSet();
        assert.notEqual(first,altered);
        assert.equal(first,repeated);
        const renderControl = page.locator('#renderer').locator('xpath=ancestor::details');
        if (!await renderControl.evaluate((node) => node.open)) await renderControl.locator('summary').click();
        await page.locator('#renderer').selectOption('canvas');
        const route = await page.locator('#stage').getAttribute('data-renderer');
        assert.equal(route,'canvas-svg');
        await page.locator('#renderer').selectOption('svg');
        states.push({id,route,paths:await paths.count(),stateSha:createHash('sha256').update(first).digest('hex')});
      }
      await page.screenshot({path:join(output,`${name}-phase4.png`)});
      return states;
    });
    edition.status = edition.cases.every(({status}) => status === 'PASS') && !edition.errors.length ? 'PASS' : 'FAIL';
    if (edition.status === 'FAIL') process.exitCode = 1;
  } catch (error) { edition.errors.push(error.stack); process.exitCode = 1; }
  finally { await browser?.close(); }
}
report.completedAt = new Date().toISOString();
await writeFile(join(output,'phase4-browser-review.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report.browsers.map(({name,status,cases,errors}) => ({name,status,errors,cases:cases.map(({title,status,error}) => ({title,status,error}))})),null,2));
