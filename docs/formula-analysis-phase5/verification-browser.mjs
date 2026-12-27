import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,webkit} from 'playwright';

const [url,output] = process.argv.slice(2);
if (!url || !output) throw new Error('Pass fixed studio URL and a fresh output directory.');
await mkdir(output,{recursive:true});
const report = {startedAt:new Date().toISOString(),url,node:process.version,browsers:[]};
const chosen = process.env.FORMULA_BROWSERS?.split(',');
const mode = (page,value) => page.locator(`#modes [data-mode="${value}"]`).click();
const select = async (page,id) => {
  await mode(page,'analysis');
  await page.locator('#search').fill(id);
  await page.locator(`#formula-list button[data-id="${id}"]`).click();
};
const open = async (pane) => {
  if (!await pane.evaluate((node) => node.open)) await pane.locator('summary').click();
};
const seek = async (page, seconds) => page.locator('#time').evaluate((node,value) => {
  node.value = String(value);
  node.dispatchEvent(new Event('input',{bubbles:true}));
},seconds);
const track = (page,id) => page.locator(`#stage [data-formula="${id}"]`).first();
const property = (page,name) => page.locator('#property-results [data-property-status]').filter({has:page.getByText(name,{exact:true})});

for (const [name,runtime,options] of [['chromium',chromium,{}],['edge',chromium,{channel:'msedge'}],['webkit',webkit,{}]]) {
  if (chosen && !chosen.includes(name)) continue;
  const current = {name,status:'FAIL',cases:[],errors:[]};
  report.browsers.push(current);
  let browser;
  try {
    browser = await runtime.launch(options);
    current.version = browser.version();
    const page = await browser.newPage({viewport:{width:1440,height:960}});
    page.setDefaultTimeout(12000);
    page.on('pageerror',(error) => current.errors.push(error.message));
    const load = () => page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
    const response = await load();
    assert.equal(response?.status(),200);
    current.identity = await page.locator('html').evaluate(({dataset}) => ({head:dataset.revision,tree:dataset.tree}));
    current.identity.htmlSha256 = createHash('sha256').update(url.startsWith('file:') ? await readFile(new URL(url)) : await response.body()).digest('hex');
    const expected = {head:process.env.FORMULA_EXPECT_HEAD,tree:process.env.FORMULA_EXPECT_TREE,htmlSha256:process.env.FORMULA_EXPECT_HTML};
    for (const [key,value] of Object.entries(expected)) if (value) assert.equal(current.identity[key],value);
    const check = async (title,run) => {
      try { current.cases.push({title,status:'PASS',details:await run()}); }
      catch (error) { current.cases.push({title,status:'FAIL',error:error.stack}); process.exitCode = 1; }
    };

    await check('actual model coordinates through Worker, plus seek cancellation',async () => {
      await select(page,'cat-eyes-01');
      await mode(page,'motion');
      await seek(page,1.776);
      await open(page.locator('#research-panel'));
      const test = page.locator('#coordinate-worker-probe');
      const status = page.locator('#coordinate-worker-status');
      await test.click();
      await page.waitForFunction(() => ['match','mismatch','fallback'].includes(document.querySelector('#coordinate-worker-status').dataset.status));
      assert.equal(await status.getAttribute('data-status'),'match');
      const completed = await status.textContent();
      assert.match(completed,/座標照合PASS/);
      assert.match(completed,/1\.776/);
      await test.evaluate((node) => {
        node.click();
        const slider = document.querySelector('#time');
        slider.value = '1.84';
        slider.dispatchEvent(new Event('input',{bubbles:true}));
      });
      await page.waitForFunction(() => document.querySelector('#coordinate-worker-status').dataset.status==='canceled');
      return {completed,canceled:await status.textContent()};
    });

    await check('bridge individual edit breaks contact, shared edit and reset restore it',async () => {
      await load();
      await page.locator('#artwork').selectOption('twilight-catenary');
      const id = 'twilight-catenary-main-cable';
      await select(page,id);
      await open(page.locator('#property-panel'));
      const connection = property(page,'主索・吊材の最大接続ずれ（78端点）');
      const panel = page.locator('#inspector [data-editor]');
      assert.equal(await connection.getAttribute('data-property-status'),'tolerance');
      const initial = await track(page,id).getAttribute('d');
      const recorded = [];
      for (const shared of [false,true]) {
        await open(panel);
        await page.locator('#edit-part').setChecked(shared);
        const input = page.locator('#param-chainA');
        await input.fill('390');
        const forecast = page.locator('#forecast-result');
        assert.match(await forecast.innerText(),shared ? /適用前の予測　連動編集/ : /適用前の予測　個別編集/);
        assert.equal(await track(page,id).getAttribute('d'),initial);
        await input.press('Tab');
        assert.notEqual(await track(page,id).getAttribute('d'),initial);
        assert.equal(await connection.getAttribute('data-property-status'),shared?'tolerance':'broken');
        const numeric = await forecast.locator('[data-numeric-observation="a"]').first().textContent();
        assert.match(numeric,/予測 449/);
        assert.match(numeric,/実測 449/);
        const svg = await forecast.locator('[data-numeric-observation="先頭描画点の移動量"]').first().textContent();
        assert.match(svg,/描画SVG/);
        recorded.push({shared,connection:await connection.innerText(),numeric,svg});
        await page.locator('#property-restore').click();
        assert.equal(await connection.getAttribute('data-property-status'),'tolerance');
        assert.equal(await track(page,id).getAttribute('d'),initial);
      }
      return recorded;
    });

    await check('two new works, property diagrams, looped seek and scouter JSON',async () => {
      await load();
      const results = [];
      const works = [['cassini-loom','cassini-loom-front',2.5,'描画4枝の距離積の最大残差（各73点）'],
        ['seasonal-shadow','seasonal-shadow-tip',3,'太陽方向から投影した座標との差']];
      for (const [work,id,t,row] of works) {
        await page.locator(`#featured-works [data-id="${work}"]`).click();
        await select(page,id);
        await mode(page,'motion');
        await open(page.locator('#property-panel'));
        await seek(page,t);
        const first = await track(page,id).getAttribute('d');
        await seek(page,t+1);
        assert.notEqual(await track(page,id).getAttribute('d'),first);
        await seek(page,t);
        assert.equal(await track(page,id).getAttribute('d'),first);
        assert.equal(await property(page,row).getAttribute('data-property-status'),'tolerance');
        assert.ok(await page.locator('#property-diagram path').count()>1);
        const download = page.waitForEvent('download');
        await page.locator('#property-export').click();
        const bytes = await readFile(await (await download).path());
        const payload = JSON.parse(bytes.toString());
        assert.equal(payload.version,'math-art-scouter/1');
        assert.equal(payload.formulaId,id);
        assert.equal(payload.drawingTime,t);
        assert.equal(payload.equationTime,t);
        assert.ok(payload.provenance && payload.modelGeneration && payload.observations.length);
        await writeFile(join(output,`${name}-${work}.json`),bytes,{flag:'wx'});
        results.push({work,id,t,observation:payload.observations.find(({name}) => name===row),geometryPaths:payload.coordinates.length});
      }
      return results;
    });

    current.status = current.cases.every(({status}) => status==='PASS') && !current.errors.length ? 'PASS':'FAIL';
    if (current.status==='FAIL') process.exitCode = 1;
  } catch (error) { current.errors.push(error.stack); process.exitCode = 1; }
  finally { await browser?.close(); }
}
report.completedAt = new Date().toISOString();
await writeFile(join(output,'verification-browser.json'),JSON.stringify(report,null,2),{flag:'wx'});
console.log(JSON.stringify(report.browsers.map(({name,status,cases,errors}) => ({name,status,cases:cases.map(({title,status,error}) => ({title,status,error})),errors})),null,2));
