import { appendFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gpuInfo, openBrowser, playwrightVersion } from './browser.mjs';
import { serve } from './serve.mjs';

const exec = promisify(execFile);
const target = resolve(process.argv[2] ?? 'evidence/long');
const mode = process.argv[3] ?? 'hardware';
const schedule = (process.argv[4] ?? '5,15,30').split(',').map(Number);
if (!schedule.length || schedule.some((n,i)=>!Number.isFinite(n)||n <= (schedule[i-1] ?? 0))) throw new Error('Increasing minute marks required');
await mkdir(target,{recursive:true});
const {server,url} = await serve();
const engines = [['canvas','ink'],['webgl','glass']];
const record = (file,row) => appendFile(resolve(target,`${file}.jsonl`),JSON.stringify(row)+'\n');
let stop = false;
const gpuSampler = (async()=>{
  while (!stop) {
    try {
      const query = '--query-gpu=utilization.gpu,memory.used,temperature.gpu,power.draw';
      const {stdout} = await exec('nvidia-smi',[query,'--format=csv,noheader,nounits'],{timeout:5000,windowsHide:true});
      await record('machine-gpu',{at:new Date().toISOString(),nvidia:stdout.trim(),fields:['utilizationPercent','memoryMiB','temperatureC','powerW'],scope:'machine-wide, simultaneous runs'});
    } catch(error) { await record('machine-gpu',{at:new Date().toISOString(),status:'NOT_MEASURED',error:error.code}); }
    for (let i=0;i<10 && !stop;i++) await new Promise(r=>setTimeout(r,1000));
  }
})();

function measure() {
  const start = performance.now();
  let last = start, raw = [], windowRaw = [], max = 0;
  function frame(now) {
    const gap = now-last;
    if (gap>=0) { raw.push(gap); windowRaw.push(gap); max = Math.max(max,gap); }
    last = now;
    requestAnimationFrame(frame);
  }
  function stats(values) {
    const sorted = [...values].sort((a,b)=>a-b);
    const percentile = p=>sorted[Math.max(0,Math.ceil(sorted.length*p)-1)] ?? null;
    return {n:sorted.length,median:percentile(.5),p95:percentile(.95),p99:percentile(.99),maximum:sorted.at(-1) ?? null,
      over50:values.filter(x=>x>50).length,over250:values.filter(x=>x>250).length};
  }
  requestAnimationFrame(frame);
  window.studioLongSample = ()=>{
    const host = document.querySelector('#art');
    const result = {elapsedMs:performance.now()-start,frames:host.dataset.frames,actual:host.dataset.renderer,
      visible:!document.hidden,playing:document.querySelector('#play').getAttribute('aria-pressed'),
      total:stats(raw),recent:stats(windowRaw),jsHeapBytes:performance.memory?.usedJSHeapSize ?? null,max};
    windowRaw = [];
    return result;
  };
}

async function run([engine,preset]) {
  let browser;
  try {
    browser = await openBrowser(mode);
    const page = await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'no-preference'});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`${url}/?shape=circle&preset=${preset}&renderer=${engine}`);
    await page.waitForSelector('#art canvas');
    const identity = await gpuInfo(browser,page);
    const first = await page.evaluate(()=>performance.getEntriesByName('studio-first-draw')[0]?.startTime);
    await record(engine,{phase:'start',at:new Date().toISOString(),engine,preset,mode,browser:browser.version(),
      playwright:playwrightVersion,firstDrawSinceNavigationMs:first,identity,schedule});
    if (await page.locator('#art').getAttribute('data-renderer') !== engine) throw new Error('Requested renderer fell back');
    await page.locator('#play').click();
    await page.evaluate(measure);
    const start = Date.now();
    let index=0, previousFrames=0;
    while (index < schedule.length) {
      const targetMs = schedule[index]*60_000;
      await new Promise(r=>setTimeout(r,Math.max(10,Math.min(30_000,targetMs-(Date.now()-start)))));
      const observation = await page.evaluate(()=>window.studioLongSample());
      const checkpoint = observation.elapsedMs+10 >= targetMs;
      await record(engine,{at:new Date().toISOString(),phase:checkpoint?'checkpoint':'sample',targetMinutes:checkpoint?schedule[index]:null,
      rendererActive:observation.actual===engine,advanced:+observation.frames>previousFrames,errors:[...errors],...observation});
      previousFrames=+observation.frames;
      if (checkpoint) index++;
    }
    await page.locator('#play').click();
    const atStop = +(await page.locator('#art').getAttribute('data-frames'));
    await page.waitForTimeout(500);
    const stopped = atStop === +(await page.locator('#art').getAttribute('data-frames'));
    for (let i=0;i<8;i++) {
      await page.selectOption('#renderer',i%2?'canvas':'webgl');
      await page.selectOption('#shape',i%2?'circle':'lissajous');
      await page.selectOption('#preset',i%2?'silk':'gold');
      await page.setViewportSize({width:i%2?390:1280,height:840});
      await page.locator('#play').click(); await page.waitForTimeout(120); await page.locator('#play').click();
    }
    const released = +(await page.locator('#art').getAttribute('data-gpu-released') ?? 0);
    await record(engine,{phase:'finish',at:new Date().toISOString(),stopped,released,errors});
  } catch(error) {
    await record(engine,{phase:'failure',at:new Date().toISOString(),error:error.message});
    process.exitCode=1;
  } finally { await browser?.close(); }
}

try { await Promise.all(engines.map(run)); }
finally { stop=true; await gpuSampler; server.close(); }
