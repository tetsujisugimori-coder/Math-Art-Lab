import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,webkit} from 'playwright';

const [url,output] = process.argv.slice(2);
if (!url || !output) throw new Error('Pass the fixed studio URL and a new evidence directory.');
await mkdir(output);
const report = {at:new Date().toISOString(),url,node:process.version,browsers:[]};
const targets = process.env.FORMULA_BROWSERS?.split(',');
const mode = (page,name) => page.locator(`#modes [data-mode="${name}"]`).click();
const open = async (panel) => {
  if (!await panel.evaluate((node) => node.open)) await panel.locator(':scope > summary').click();
};
const choose = async (page,id) => {
  await mode(page,'analysis');
  await page.locator('#search').fill(id);
  await page.locator(`#formula-list button[data-id="${id}"]`).click();
};
const control = (page,id,value) => page.locator('#'+id).evaluate((node,next) => {
  node.value = next;
  for (const name of ['input','change']) node.dispatchEvent(new Event(name,{bubbles:true}));
},String(value));

for (const [name,runtime,options] of [['chromium',chromium,{}],['edge',chromium,{channel:'msedge'}],['webkit',webkit,{}]]) {
  if (targets && !targets.includes(name)) continue;
  const row = {name,status:'FAIL',cases:[],errors:[]};
  report.browsers.push(row);
  let browser;
  try {
    browser = await runtime.launch(options);
    row.version = browser.version();
    const page = await browser.newPage({viewport:{width:1440,height:950}});
    page.setDefaultTimeout(9000);
    page.on('pageerror',(error) => row.errors.push(error.message));
    const load = () => page.goto(url,{waitUntil:'domcontentloaded'});
    const response = await load();
    assert.equal(response?.status(),200);
    const pin = await page.locator('html').evaluate(({dataset}) => ({head:dataset.revision??'',tree:dataset.tree??''}));
    row.edition = {...pin,sha256:createHash('sha256').update(url.startsWith('file:') ? await readFile(new URL(url)) : await response.body()).digest('hex')};
    const expected = {head:process.env.FORMULA_EXPECT_HEAD,tree:process.env.FORMULA_EXPECT_TREE,sha256:process.env.FORMULA_EXPECT_HTML};
    for (const [key,value] of Object.entries(expected)) if (value) assert.equal(row.edition[key],value);
    const check = async (title,body) => {
      try { row.cases.push({title,status:'PASS',details:await body()}); }
      catch (error) { row.cases.push({title,status:'FAIL',error:error.stack}); process.exitCode=1; }
    };

    await check('Selected artwork uses Worker coordinate and OffscreenCanvas comparison with cancellation',async () => {
      await choose(page,'cat-eyes-01');
      await mode(page,'motion');
      await control(page,'time',1.776);
      await open(page.locator('#research-panel'));
      await page.locator('#offscreen-probe').check();
      const action = page.locator('#coordinate-worker-probe');
      await action.click();
      await page.waitForFunction(() => ['match','mismatch','fallback'].includes(document.querySelector('#coordinate-worker-status').dataset.status));
      const status = page.locator('#coordinate-worker-status');
      const actual = await status.getAttribute('data-status');
      const offscreen = await status.getAttribute('data-offscreen');
      const text = await status.textContent();
      assert.equal(actual,'match');
      assert.match(text,/1\.776/);
      const preview = page.locator('#offscreen-result');
      let art;
      if (offscreen==='unobserved' && name==='webkit') {
        assert.match(text,/画素は未観測/);
        assert.equal(await preview.isVisible(),false);
        art = {status:'NOT_TESTED',reason:'Worker raster readback unavailable in this WebKit environment'};
      } else {
        assert.ok(['match','observed'].includes(offscreen),text);
        assert.equal(await preview.isVisible(),true);
        art = await preview.evaluate((node) => {
          const rgba = node.getContext('2d').getImageData(0,0,node.width,node.height).data;
          let ink = 0;
          for (let i=3;i<rgba.length;i+=4) if (rgba[i]) ink++;
          return {width:node.width,height:node.height,ink};
        });
        assert.ok(art.ink>0);
      }
      await action.evaluate((node) => {
        node.click();
        const time = document.querySelector('#time');
        time.value='1.84';
        time.dispatchEvent(new Event('input',{bubbles:true}));
      });
      await page.waitForFunction(() => document.querySelector('#coordinate-worker-status').dataset.status==='canceled');
      assert.equal(await preview.isVisible(),false);
      return {actual,offscreen,text,art,canceled:await status.textContent()};
    });

    await check('New artworks seek repeatably and v2 export reflects edition, frame, scope and actual display',async () => {
      const entries = [['cycloid-race','cycloid-race-cycloid-bead',2.4],['polar-crossing','polar-crossing-great-marker',5]];
      const captured = [];
      for (const [work,formula,t] of entries) {
        await load();
        await page.locator(`#featured-works [data-id="${work}"]`).click();
        await choose(page,formula);
        await mode(page,'motion');
        await open(page.locator('#property-panel'));
        const path = page.locator(`#stage [data-formula="${formula}"]`).first();
        await control(page,'time',t);
        const first = await path.getAttribute('d');
        await control(page,'time',t+.4);
        assert.notEqual(await path.getAttribute('d'),first);
        await control(page,'time',t);
        assert.equal(await path.getAttribute('d'),first);
        await page.evaluate(() => document.addEventListener('math-art-observation',(event) => {
          globalThis.receivedObservation = event.detail;
        },{once:true}));
        const save = page.waitForEvent('download');
        await page.locator('#property-export').click();
        const bytes = await readFile(await (await save).path());
        const packet = JSON.parse(bytes.toString());
        assert.deepEqual(packet,await page.evaluate(() => globalThis.receivedObservation));
        assert.equal(packet.version,'math-art-scouter/2');
        assert.deepEqual({head:packet.edition.head,tree:packet.edition.tree},pin);
        assert.ok(packet.specification && packet.frame && packet.sequence>0);
        assert.equal(packet.observationTime,t);
        assert.equal(packet.scope.kind,'artwork');
        assert.equal(packet.scope.artworkId,work);
        assert.equal(packet.selection.formulaId,formula);
        assert.equal(packet.presentation.selectedVisible,true);
        assert.ok(packet.readings.length && packet.readings.every(({route,scope,formulaId}) => route && scope==='artwork' && formulaId===null));
        await writeFile(join(output,`${name}-${work}.json`),bytes,{flag:'wx'});
        captured.push({work,formula,t,packet:packet.version,readings:packet.readings.length,frame:packet.frame});
      }
      await page.locator('#property-legacy').check();
      const legacy = page.waitForEvent('download');
      await page.locator('#property-export').click();
      const old = JSON.parse(await readFile(await (await legacy).path(),'utf8'));
      assert.equal(old.version,'math-art-scouter/1');
      return {captured,legacy:old.version};
    });

    await check('SVG and visible Canvas or WebGL route report distinct coordinate and raster evidence',async () => {
      const records = [];
      for (const requested of ['svg','canvas','webgl']) {
        await load();
        await choose(page,'cat-eyes-01');
        await mode(page,'motion');
        await control(page,'time',1.776);
        await mode(page,'analysis');
        await open(page.locator('#render-controls'));
        await page.locator('#renderer').selectOption(requested);
        const actual = await page.locator('#stage').getAttribute('data-renderer');
        await open(page.locator('#inspector [data-editor]'));
        const number = page.locator('#param-blink');
        await number.fill('.5');
        await number.press('Tab');
        const receipt = page.locator('#forecast-result [data-render-observation]');
        assert.equal(await receipt.getAttribute('data-render-observation'),actual);
        const text = await receipt.textContent();
        const reportBody = await page.locator('#forecast-result').textContent();
        if (actual==='svg') assert.match(text,/SVG/);
        else assert.match(reportBody,/Canvas RGBA/);
        if (actual==='webgl-svg') assert.match(reportBody,/WebGL RGBA/);
        records.push({requested,actual,receipt:text,screenReadback:reportBody.match(/採取画素[^\n]*?(?=目|目の|$)/)?.[0]??null});
      }
      return records;
    });

    await check('Finite displacement and unobserved-time UI label stay explicit',async () => {
      await load();
      await choose(page,'cat-eyes-01');
      await mode(page,'motion');
      await page.locator('#compare-mode').selectOption('ab');
      await control(page,'time-a',1.7);
      await control(page,'time-b',1.776);
      await page.locator('#measure-displacement').click();
      const measure = page.locator('#displacement-result');
      const proof = await measure.locator('[data-proof]').getAttribute('data-proof');
      assert.ok(['exact','enclosure','unproven','unobserved'].includes(proof));
      const measureText = await measure.textContent();
      assert.match(measureText,/有限観測|保証|未証明/);
      await control(page,'time-b',1.7);
      await page.locator('#interval-probe').click();
      const interval = await page.locator('#interval-result').textContent();
      assert.match(interval,/異なる時刻|時間区間/);
      assert.doesNotMatch(interval,/undefined|length/);
      return {proof,measureText,interval};
    });
    row.status = row.cases.every(({status}) => status==='PASS') && !row.errors.length ? 'PASS':'FAIL';
    if (row.status==='FAIL') process.exitCode=1;
  } catch (error) { row.errors.push(error.stack); process.exitCode=1; }
  finally { await browser?.close(); }
}
report.completedAt = new Date().toISOString();
await writeFile(join(output,'verification-browser.json'),JSON.stringify(report,null,2),{flag:'wx'});
console.log(JSON.stringify(report.browsers.map(({name,status,cases,errors}) => ({name,status,
  cases:cases.map(({title,status,error}) => ({title,status,error})),errors})),null,2));
