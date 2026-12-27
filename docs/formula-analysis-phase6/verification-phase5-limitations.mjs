import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const [studio,output] = process.argv.slice(2);
if (!studio || !output) throw new Error('Pass the separately extracted phase 5 Studio and a new evidence directory.');
await mkdir(output);
const url = pathToFileURL(resolve(studio,'Formula-Analysis-Studio.html')).href;
const htmlSha256 = createHash('sha256').update(await readFile(new URL(url))).digest('hex');
assert.equal(htmlSha256,'0f87715c3e671f27f5f1a566710f18819265491a80f06e81f44fb72013dcac86');
const report = {at:new Date().toISOString(),url,htmlSha256,cases:[],errors:[]};
const check = async (title,run) => {
  try { report.cases.push({title,status:'PASS',details:await run()}); }
  catch (error) { report.cases.push({title,status:'FAIL',error:error.stack}); process.exitCode=1; }
};
const browser = await chromium.launch();
report.chromium = browser.version();
const page = await browser.newPage({viewport:{width:1440,height:950}});
page.setDefaultTimeout(10000);
page.on('pageerror',(error) => report.errors.push(error.message));
const show = async (panel) => {
  if (!await panel.evaluate((element) => element.open)) await panel.locator('summary').click();
};
const mode = (name) => page.locator(`#modes [data-mode="${name}"]`).click();
const select = async (id) => {
  await mode('analysis');
  await page.locator('#search').fill(id);
  await page.locator(`#formula-list button[data-id="${id}"]`).click();
};
const seek = (id,value) => page.locator('#'+id).evaluate((input,n) => {
  input.value = String(n);
  for (const event of ['input','change']) input.dispatchEvent(new Event(event,{bubbles:true}));
},value);
try {
  await page.goto(url);
  await check('Old Canvas separates the visible raster from the numeric SVG-path comparison',async () => {
    await select('cat-eyes-01');
    await mode('motion');
    await seek('time',1.776);
    await mode('analysis');
    await show(page.locator('#render-controls'));
    await page.locator('#renderer').selectOption('canvas');
    assert.equal(await page.locator('#stage').getAttribute('data-renderer'),'canvas-svg');
    await show(page.locator('#inspector [data-editor]'));
    const coefficient = page.locator('#param-blink');
    await coefficient.fill('.5');
    await coefficient.press('Tab');
    const numeric = await page.locator('#forecast-result [data-numeric-observation="先頭描画点の移動量"]').first().textContent();
    assert.match(numeric,/描画SVG/);
    const svgPath = await page.locator('#stage [data-formula="cat-eyes-01"]').first().evaluate((node) =>
      ({drawLayerOpacity:node.parentElement.getAttribute('opacity'),prefix:node.getAttribute('d').slice(0,80)}));
    assert.equal(svgPath.drawLayerOpacity,'0');
    return {numeric,svgPath,observedRenderer:'canvas-svg'};
  });
  await check('Old scouter export lacks edition fields and per-observation formula identifiers',async () => {
    await page.goto(url);
    await page.locator('#artwork').selectOption('twilight-catenary');
    await select('twilight-catenary-main-cable');
    await show(page.locator('#property-panel'));
    const saving = page.waitForEvent('download');
    await page.locator('#property-export').click();
    const payload = JSON.parse(await readFile(await (await saving).path(),'utf8'));
    assert.equal(payload.version,'math-art-scouter/1');
    assert.equal(payload.formulaId,'twilight-catenary-main-cable');
    assert.ok(!Object.hasOwn(payload,'edition') && !Object.hasOwn(payload,'head') && !Object.hasOwn(payload,'tree'));
    assert.ok(payload.observations.length && payload.observations.every((item) => !Object.hasOwn(item,'formulaId')));
    await writeFile(join(output,'old-scouter-export.json'),JSON.stringify(payload,null,2),{flag:'wx'});
    return {keys:Object.keys(payload),observationCount:payload.observations.length};
  });
  await check('Old interval result has missing cut fields while the ordinary equal-time UI guard works',async () => {
    const src = resolve(studio,'Source','research','formula-analysis');
    const load = (name) => import(pathToFileURL(join(src,name)));
    const {observeTime} = await load('phase5-metrics.js');
    const {works} = await load('works.js');
    const cat = works.find(({id}) => id==='cat');
    const formula = cat.formulas.find(({id}) => id==='cat-eyes-01');
    const equalTime = observeTime(cat,formula,{},{},1,1);
    const differentEdits = observeTime(cat,formula,{}, {params:{blink:.5}},0,1);
    for (const result of [equalTime,differentEdits]) {
      assert.equal(result.status,'unobserved');
      assert.throws(() => result.cuts.length,TypeError);
      assert.ok(result.reason);
    }
    await page.goto(url);
    await select('cat-eyes-01');
    await mode('motion');
    await page.locator('#compare-mode').selectOption('ab');
    await seek('time-a',1);
    await seek('time-b',1);
    await page.locator('#interval-probe').click();
    const ui = await page.locator('#interval-result').textContent();
    assert.match(ui,/異なる時刻/);
    assert.doesNotMatch(ui,/undefined|length/);
    return {equalTime,differentEdits,ui};
  });
} finally {
  await browser.close();
  report.completedAt = new Date().toISOString();
  await writeFile(join(output,'phase5-limitations.json'),JSON.stringify(report,null,2),{flag:'wx'});
  console.log(JSON.stringify(report.cases.map(({title,status,error}) => ({title,status,error}))));
  if (report.errors.length) process.exitCode=1;
}
