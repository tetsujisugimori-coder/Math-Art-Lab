import { createHash } from 'node:crypto';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gpuInfo, openBrowser, playwrightVersion } from './browser.mjs';
import { serve } from './serve.mjs';
import { presets } from '../legacy/geometry.mjs';

const output = resolve(process.argv[2]);
const phaseOne = process.argv[3];
const cases = process.argv[4]?.split(',') ?? ['hardware','software','webkit'];
const duration = 1800;
const hash = buffer=>createHash('sha256').update(buffer).digest('hex');
await mkdir(output,{recursive:true});
const old = await serve({folder:phaseOne});
const modern = await serve();
const summarize = xs=>{
  const sorted=[...xs].sort((a,b)=>a-b);
  const q=p=>sorted[Math.max(0,Math.ceil(sorted.length*p)-1)] ?? null;
  return {n:xs.length,median:q(.5),p95:q(.95),p99:q(.99),max:q(1),over50:xs.filter(x=>x>50).length,over250:xs.filter(x=>x>250).length};
};
const write = (profile,record)=>appendFile(resolve(output,`${profile}.jsonl`),JSON.stringify(record)+'\n');

async function phase1(browser,profile) {
  const page=await browser.newPage({viewport:{width:1120,height:900},deviceScaleFactor:1});
  await page.goto(old.url);
  await page.waitForFunction(()=>window.renderingLab && document.querySelector('#candidate').getAttribute('aria-busy')==='false');
  await page.addStyleTag({content:'#candidate {width:480px;height:480px}'});
  await write(profile,{phase:'one',event:'identity',browser:browser.version(),playwright:playwrightVersion,identity:await gpuInfo(browser,page)});
  for (const renderer of ['canvas','svg','p5','paper','rough','three','bloom','afterimage','post','pixi','filters','shader']) {
    try {
      const key={renderer,material:'circle',level:2,...presets[2]};
      const start = await page.evaluate(async key=>{
        const lab=window.renderingLab;
        const ok=await lab.change({...lab.state,...key});
        if (!ok || lab.state.renderer!==key.renderer) throw new Error(document.querySelector('#status').textContent || 'Fallback');
        lab.drawAt(1.625);
        return lab.firstPaint;
      },key);
      for (let rep=0;rep<3;rep++) {
        const data=await page.evaluate(async ({rep,duration})=>{
          const lab=window.renderingLab;
          if (rep===1) for(let i=0;i<45;i++) lab.drawAt(i/60);
          const times=await lab.bench(duration);
          return {...times,heap:performance.memory?.usedJSHeapSize ?? null};
        },{rep,duration});
        await write(profile,{phase:'one',event:'benchmark',renderer,rep,stage:rep===0?'first-use':'warm',
          firstPaintMs:rep===0?start:null,frame:summarize(data.frames),submit:summarize(data.submits),raw:data});
      }
      const image=await page.evaluate(async ()=>{
        const lab=window.renderingLab;
        for(let i=0;i<45;i++) lab.drawAt(i/60);
        const blob=await lab.capture();
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
      });
      const bytes=Buffer.from(image);
      await writeFile(resolve(output,`${profile}-${renderer}.png`),bytes);
      await write(profile,{phase:'one',event:'image',renderer,bytes:bytes.length,sha256:hash(bytes)});
    } catch(error) { await write(profile,{phase:'one',event:'failure',renderer,error:error.message}); }
  }
  await page.close();
}

async function phase2(browser,profile) {
  for (const [renderer,preset] of [['canvas','ink'],['svg','glass'],['webgl','glass']]) {
    const page=await browser.newPage({viewport:{width:1120,height:900},reducedMotion:'no-preference'});
    try {
      await page.goto(`${modern.url}/?shape=circle&preset=${preset}&renderer=${renderer}`);
      await page.waitForSelector('#art[data-renderer]');
      const info=await page.evaluate(()=>({first:performance.getEntriesByName('studio-first-draw')[0]?.startTime,actual:document.querySelector('#art').dataset.renderer}));
      await page.locator('#play').click();
      for(let rep=0;rep<3;rep++) {
        const value=await page.evaluate(ms=>new Promise(done=>{
          let last,begin;
          const raw=[];
          const host=document.querySelector('#art');
          const first=+host.dataset.frames;
          function step(now) {
            begin ??= now;
            if (last!==undefined) raw.push(now-last);
            last=now;
            if (now-begin<ms) requestAnimationFrame(step);
            else done({raw,draws:+host.dataset.frames-first,heap:performance.memory?.usedJSHeapSize ?? null});
          }
          requestAnimationFrame(step);
        }),duration);
        await write(profile,{phase:'two',event:'benchmark',renderer,preset,rep,...info,frame:summarize(value.raw),...value});
      }
    } catch(error) { await write(profile,{phase:'two',event:'failure',renderer,error:error.message}); }
    finally {await page.close();}
  }
}

try {
  for (const profile of cases) {
    const browser=await openBrowser(profile);
    try { await phase1(browser,profile); await phase2(browser,profile); }
    catch(error){await write(profile,{event:'failure',error:error.message}); process.exitCode=1;}
    finally { await browser.close(); }
  }
} finally { old.server.close(); modern.server.close(); }
