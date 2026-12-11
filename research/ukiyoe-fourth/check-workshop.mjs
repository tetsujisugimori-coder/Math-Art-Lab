import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { startStudio } from './server.mjs';

const require=createRequire(new URL('../../package.json',import.meta.url));
const {chromium,webkit}=require('playwright');
const out=resolve(process.argv[2]);
await mkdir(out);
const receipt={time:new Date().toISOString(),node:process.version,playwright:require('playwright/package.json').version,engines:{},performance:[]};
const previews=await startStudio();
try {
  for (const [name,engine,width] of [['chromium',chromium,1320],['webkit',webkit,390]]) {
    const row={width,profile:'fresh isolated test browser'};
    receipt.engines[name]=row;
    const browser=await engine.launch();
    try {
      row.version=browser.version();
      const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce',acceptDownloads:true});
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(previews.url,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.querySelector('#work-title').textContent==='赤富士' &&
        document.querySelector('#rating-a').options.length>=2);
      await page.locator('#editor summary').click();
      const canvas=page.locator('#right');
      const hash=async()=>createHash('sha256').update(await canvas.evaluate(node=>node.toDataURL())).digest('hex');
      const before=await hash();
      await page.locator('#offset').focus();
      await page.keyboard.press('End');
      assert.notEqual(await hash(),before);
      assert.equal(await page.locator('#offset').evaluate(node=>node===document.activeElement),true);
      row.printKeyboard='PASS';
      await page.locator('#mode').selectOption('character');
      assert.equal(await page.locator('#work').inputValue(),'frog');
      await page.locator('#overlay').check();
      await page.locator('#seek').focus();
      await page.keyboard.press('End');
      assert.match(await page.locator('#clock').textContent(),/7\.00/);
      const settings=page.waitForEvent('download');
      await page.locator('#save-config').click();
      const json=await settings;
      await json.saveAs(join(out,name+'-settings.json'));
      assert.equal(JSON.parse(await readFile(join(out,name+'-settings.json'),'utf8')).overlay,true);
      row.characterAndExport='PASS';
      await page.locator('#mode').selectOption('engine');
      await page.locator('#layers').focus();
      await page.keyboard.press('Home');
      assert.equal(await page.locator('#svg-frame svg > g[data-layer]').count(),1);
      row.geometryAssembly='PASS';
      await page.locator('#chart-mode').selectOption('radar');
      assert.match(await page.locator('#chart table').innerText(),/未評価/);
      assert.equal(await page.locator('#chart polygon').count(),5);
      assert.match(await page.locator('#chart table').innerText(),/架空データ/);
      await page.locator('#chart-mode').selectOption('bars');
      assert.ok(await page.locator('#chart meter').count()>0);
      await page.locator('#ratings details summary').click();
      await page.locator('#rating-form select[name=reviewer]').selectOption('ai');
      await page.locator('#rating-form select[name=mathematics]').selectOption('5');
      await page.locator('#rating-form textarea').fill('Synthetic test only');
      await page.locator('#rating-form button[type=submit]').click();
      await page.waitForFunction(()=>document.querySelector('#rating-note').textContent.includes('確定'));
      await page.reload({waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.querySelector('#rating-b').options.length>2);
      await page.locator('#rating-b').selectOption({index:2});
      const list=page.waitForEvent('download');
      await page.locator('#rating-json').click();
      const exported=await list;
      await exported.saveAs(join(out,name+'-evaluations.json'));
      const sample=JSON.parse(await readFile(join(out,name+'-evaluations.json'),'utf8')).records[1];
      assert.equal(sample.notes,'Synthetic test only');
      assert.equal(sample.scores.painting,null);
      row.chartStorage='PASS';
      const csvDownload=page.waitForEvent('download');
      await page.locator('#rating-csv').click();
      await (await csvDownload).saveAs(join(out,name+'-evaluations.csv'));
      const measured=await page.evaluate(async () => {
        const {frameData,newProject}=await import('./scene.mjs');
        const {paintCanvas,svgScene}=await import('../ukiyoe/render.mjs');
        const scratch=document.createElement('div');
        scratch.style.cssText='position:absolute;left:-5000px;width:760px';
        document.body.append(scratch);
        const canvas=document.createElement('canvas');
        const results=[];
        for (const work of ['fuji','wave','frog']) {
          const frame=frameData(newProject(work),'engine',0);
          for (const name of ['canvas','svg']) {
            const values=[];
            for (let i=0;i<15;i+=1) {
              const start=performance.now();
              if (name==='canvas') paintCanvas(canvas,frame.layers,760);
              else scratch.replaceChildren(svgScene(frame.layers));
              if (i>2) values.push(performance.now()-start);
            }
            values.sort((a,b)=>a-b);
            results.push({work,renderer:name,canvasWidth:name==='canvas'?760:null,
              medianSubmitMs:(values[5]+values[6])/2,segments:frame.layers.reduce((n,l)=>n+l.shapes.length,0)});
          }
        }
        scratch.remove();
        return results;
      });
      receipt.performance.push(...measured.map(item=>({browser:name,width,...item})));
      await page.locator('#work').selectOption('fuji');
      await page.locator('#mode').selectOption('print');
      await page.evaluate(()=>window.scrollTo(0,0));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.screenshot({path:join(out,name+'-actual-studio.png'),animations:'disabled',timeout:10000});
      if (process.argv.includes('--expect-media')) {
        await page.waitForFunction(()=>document.querySelector('#film-choice').options.length>=6);
        await page.locator('#film-choice').selectOption({index:1});
        await page.waitForFunction(()=>document.querySelector('#film').readyState>=2 || !!document.querySelector('#film').error ||
          document.querySelector('#film-info').textContent.includes('期限'),null,{timeout:10000});
        row.video=await page.locator('#film').evaluate(node=>({readyState:node.readyState,error:node.error?.code??null}));
        if (name==='chromium') assert.equal(row.video.error,null);
      }
      assert.deepEqual(errors,[]);
      row.status='PASS';
    } catch (error) {
      Object.assign(row,{status:'FAIL',message:error.message,stack:error.stack});
      process.exitCode=1;
    } finally { await browser.close(); }
  }
} finally {
  await previews.close();
  await writeFile(join(out,'workshop-report.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
}
console.log(JSON.stringify(receipt.engines));
