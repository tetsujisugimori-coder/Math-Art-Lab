import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {connectScouter} from './scouter-bridge.mjs';

const [html,sdk,output]=process.argv.slice(2);
if (!html || !sdk || !output) throw new Error('Pass fixed Studio HTML, fixed Scouter SDK core.js, and output JSON');
const require=createRequire(import.meta.url);
const core=require(resolve(sdk));
assert.equal(core.version,'0.6.0-research');
const instance=core.createRuntime({targetId:'math-art-lab',generation:0,processId:'observation'});
const bridge=connectScouter(instance);
const browser=await chromium.launch();
let packet,expected,result;
try {
  const page=await browser.newPage({viewport:{width:1360,height:950}});
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.locator('#artwork').selectOption('twilight-catenary');
  await page.locator('[data-entrance=properties]').click();
  await page.evaluate(()=>document.getElementById('property-panel').addEventListener('math-art-observation',
    (event)=>{window.lastScouterObservation=event.detail;}));
  await page.locator('#property-export').click();
  packet=await page.evaluate(()=>window.lastScouterObservation);
  expected=structuredClone(packet);
  assert.equal(packet.scope.artworkId,'twilight-catenary');
  const name='中央のたわみ';
  for (const wrong of [{...packet,frame:{...packet.frame,generation:packet.frame.generation+1}},
    {...packet,observationTime:1}, {...packet,renderer:'canvas-svg'},{...packet,presentation:{...packet.presentation,assembly:'1/10'}}]) {
    assert.equal(bridge.receive(wrong,expected,name).accepted,false);
  }
  const empty={...packet,readings:[]};
  assert.equal(bridge.receive(empty,expected,name).accepted,false);
  result=bridge.receive(packet,expected,name);
  assert.equal(result.accepted,true);
  assert.equal(result.snapshot.state,'completed');
  const expectedSag=389*(Math.cosh(254/389)-1);
  assert.ok(Math.abs(result.snapshot.result.value-expectedSag)<1e-8);
  assert.equal(bridge.receive(packet,expected,name).accepted,false);
  await writeFile(output,JSON.stringify({status:'PASS',sdk:core.version,browser:browser.version(),packet,
    computedSag:expectedSag,result,history:instance.history(),at:new Date().toISOString()},null,2),{flag:'wx'});
} finally {await browser.close();}
