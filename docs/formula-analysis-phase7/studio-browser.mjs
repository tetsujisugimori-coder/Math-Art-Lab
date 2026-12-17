import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
import {chromium, webkit} from 'playwright';

const [html, output, requested] = process.argv.slice(2);
const operations = [];
const engines = {chromium:[chromium, {}], edge:[chromium, {channel:'msedge'}], webkit:[webkit, {}]};
const delay = (ms) => new Promise((resolve)=>setTimeout(resolve,ms));

for (const [name,[driver,options]] of Object.entries(engines)) {
  if (requested && requested!==name) continue;
  const browser = await driver.launch(options);
  const result = {name, version:browser.version(), checks:[], status:'PASS', errors:[]};
  operations.push(result);
  try {
    const page=await browser.newPage({viewport:{width:1440,height:950}});
    page.on('pageerror',(error)=>result.errors.push(error.message));
    await page.goto(pathToFileURL(html).href);
    const picker=page.locator('#artwork');
    const works=await picker.locator('option').evaluateAll((options)=>options.map(({value})=>value).filter((id)=>!id.startsWith('synthetic-')));
    assert.equal(works.length,17);
    for (const id of works) {
      await picker.selectOption(id);
      assert.ok(await page.locator('#stage path[data-element]').count()>5, id);
    }
    result.checks.push('17 real artworks render');
    await page.locator('#proof-entrance').click();
    const text=(id)=>page.locator('#proof-'+id).textContent();
    assert.match(await text('conclusion'),/最大 1、最小 −1/);
    await page.locator('#proof-case').selectOption('pole');
    assert.match(await text('range'),/保証できません/);
    await page.locator('#proof-a').fill('.6');
    assert.match(await text('conclusion'),/単調減少/);
    await page.locator('#proof-count').fill('1');
    assert.equal(await text('finite'),'未観測');
    await page.locator('#proof-count').fill('97');
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator('#proof-case').evaluate((node)=>node.options.length),5);
    result.checks.push('five interactive exhibits, invalid input and 390 px');
    await page.setViewportSize({width:1440,height:950});
    await page.locator('#proof-lab').evaluate((node)=>node.open=false);
    await picker.selectOption('ruled-glass');
    await page.locator('[data-workshop=analysis]').click();
    await page.locator('#formula-list [data-action=select]').nth(1).click();
    await page.locator('#display-work').evaluate((node)=>{node.checked=true;node.dispatchEvent(new Event('change'));});
    const time=page.locator('#time');
    await time.evaluate((node)=>node.step='any');
    const pathState=()=>page.locator('#stage path[data-element]').evaluateAll((nodes)=>nodes.map((node)=>[node.dataset.element,node.getAttribute('d'),node.style.display]));
    await page.locator('#worker-replay').evaluate((node)=>{node.checked=true;node.dispatchEvent(new Event('change'));});
    await page.locator('#worker-replay-pixels').evaluate((node)=>node.checked=true);
    await page.locator('#play').evaluate((node)=>node.click());
    await page.waitForFunction(()=>document.querySelector('#worker-replay-status').dataset.result==='worker');
    await page.waitForFunction(()=>document.querySelector('#worker-replay-preview').dataset.observation);
    const pixels = await page.locator('#worker-replay-preview').getAttribute('data-observation');
    if (name!=='webkit') assert.equal(pixels,'observed');
    await delay(180);
    await page.locator('#pause').evaluate((node)=>node.click());
    const moment=await time.inputValue();
    assert.ok(Number(moment)>0);
    const workerPaths=await pathState();
    const workText=await page.locator('#display-work-status').textContent();
    await time.evaluate((node)=>{node.value='0';node.dispatchEvent(new Event('input'));});
    await time.evaluate((node,value)=>{node.value=value;node.dispatchEvent(new Event('input'));},moment);
    const syncText=await page.locator('#display-work-status').textContent();
    assert.match(syncText,/再計算 [1-9][0-9]* 式（Worker 0）/);
    assert.deepEqual(await pathState(),workerPaths);
    await delay(100);
    assert.equal(await time.inputValue(),moment);
    result.checks.push({worker:'complete path and visibility equality after independent recalculation; cancellation',moment,workText,syncText,pixels});
    await page.evaluate(()=>{window.Worker = undefined;});
    await page.locator('#play').evaluate((node)=>node.click());
    await page.waitForFunction(()=>document.querySelector('#worker-replay-status').dataset.result==='fallback');
    await page.locator('#pause').evaluate((node)=>node.click());
    assert.ok(Number(await time.inputValue())>Number(moment));
    result.checks.push('no Worker: synchronous playback fallback');
    await picker.selectOption('lattice-sail');
    await page.locator('[data-entrance=properties]').click();
    assert.ok(await page.locator('#property-results [data-property-status]').count()>0);
    assert.equal(result.errors.length,0,result.errors.join('\n'));
    await page.close();
  } catch(error) {
    result.status='FAIL';
    result.problem=error.stack;
    process.exitCode=1;
  } finally { await browser.close(); }
}
await writeFile(output,JSON.stringify({when:new Date().toISOString(),operations},null,2),{flag:'wx'});
console.log(JSON.stringify(operations));
