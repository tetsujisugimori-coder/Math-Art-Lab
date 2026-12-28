import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {cpus, hostname, release} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const [out, phase6, phase7, phase8, mode = 'full'] = process.argv.slice(2);
const inputs = [phase6, phase7, phase8];
const schedule = mode === 'short'
  ? ['nocturnal-foci',100,500,1000,5000].flatMap((work) => [0,1,2].flatMap((edition) =>
    (typeof work === 'string' && edition !== 2) ? [] : [{edition,work,duration:3000,round:1}]))
  : [[0,1,2],[1,2,0],[2,0,1]].flatMap((order,i) => order.map((edition) =>
    ({edition,work:5000,duration:60000,round:i+1})));
assert.ok(inputs.every(Boolean) && ['full','short'].includes(mode));
await mkdir(out, {recursive:true});

const describe = (raw) => {
  if (!raw.length) return {n:0};
  const sorted = raw.toSorted((a,b)=>a-b);
  const percentile = (p) => sorted[Math.ceil(p*sorted.length)-1];
  return {n:sorted.length,p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),max:sorted.at(-1)};
};
const browser = await chromium.launch({args:['--enable-precise-memory-info']});
try {
  const report={mode, version:browser.version(), node:process.version, os:release(), host:hostname(), cpu:cpus()[0].model,
    viewport:[1440,950], dpr:1, renderer:'svg', modeOfStudio:'focus', launched:new Date().toISOString(), runs:[]};
  async function save() {
    await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2));
  }
  for (const [i,plan] of schedule.entries()) {
    const row={...plan, phase:plan.edition+6, start:new Date().toISOString(), errors:[]};
    report.runs.push(row);
    const context = await browser.newContext({viewport:{width:1440,height:950},deviceScaleFactor:1});
    const page = await context.newPage();
    page.on('pageerror',(error)=>row.errors.push(error.message));
    let timeout;
    try {
      const file=resolve(inputs[plan.edition]);
      row.sha256=createHash('sha256').update(await readFile(file)).digest('hex');
      await page.goto(pathToFileURL(file).href);
      row.identity=await page.locator('html').evaluate(({dataset})=>({head:dataset.revision,tree:dataset.tree}));
      const work=typeof plan.work==='number' ? 'synthetic-'+plan.work : plan.work;
      await page.locator('#artwork').selectOption(work);
      await page.locator('#formula-list button[data-id]').first().click();
      await page.locator('#modes [data-mode=motion]').click();
      const controls=page.locator('#render-controls');
      if (!await controls.evaluate((node)=>node.open)) await controls.locator('summary').click();
      await page.locator('#stream-mode').selectOption('focus');
      row.renderer=await page.locator('#stage').getAttribute('data-renderer');
      assert.equal(row.renderer,'svg');
      const cdp=await context.newCDPSession(page);
      await cdp.send('Performance.enable');
      const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
      const before=await metrics();
      const capture=page.evaluate(async (duration)=>{
        await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
        const play=document.getElementById('play');
        const stream=document.getElementById('stream-status');
        const frames=[];
        const heap=[];
        let first,next=0,visible=true;
        const initialClock=performance.now();
        const initialDraw=stream.dataset.draw;
        play.click();
        await new Promise((done)=>{
          function tick(timestamp){
            first??=timestamp;
            const t=timestamp-first;
            visible&&=document.visibilityState==='visible';
            const {draw,analysis,serial,state}=stream.dataset;
            frames.push({t,draw,analysis,serial,state});
            if(t>=next){heap.push({t,bytes:performance.memory?.usedJSHeapSize??null}); next=t+1000;}
            if(t<duration) requestAnimationFrame(tick); else done();
          }
          requestAnimationFrame(tick);
        });
        const result={frames,heap,visible,continuing:play.disabled,firstCallbackMs:first-initialClock,initialDraw};
        document.getElementById('pause').click();
        return result;
      },plan.duration);
      const raw=await Promise.race([capture,new Promise((_,reject)=>
        timeout=setTimeout(()=>reject(new Error('Measurement exceeded 90 seconds')),90000))]);
      const after=await metrics();
      await writeFile(join(out,`frames-${i+1}.json`),JSON.stringify(raw),{flag:'wx'});
      const {frames}=raw;
      const unique=(field)=>frames.filter((item,index)=>index>0 && item[field]!==frames[index-1][field]);
      const intervals=(items)=>items.slice(1).map(({t},index)=>t-items[index].t);
      const draws=unique('draw');
      const draw=intervals(draws);
      const micros=draw.map((ms)=>Math.round(ms*1000));
      const stalls=micros.filter((value)=>value>=250000);
      row.wallMs=frames.at(-1)?.t;
      row.visible=raw.visible;
      row.continuing=raw.continuing;
      row.censored={firstCallbackMs:raw.firstCallbackMs, initialMs:draws[0]?.t??null,
        finalMs:draws.length ? row.wallMs-draws.at(-1).t : null};
      row.raf=describe(intervals(frames));
      row.rafObservedMinimum=frames.length>1 ? Math.min(...intervals(frames)) : null;
      row.draw=describe(draw);
      row.drawMicros=describe(micros);
      row.analysis=describe(intervals(unique('serial')));
      row.stalls={count:stalls.length,totalMs:stalls.reduce((sum,value)=>sum+value,0)/1000};
      row.mainThreadMs=Object.fromEntries(['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','ThreadTime']
        .map((key)=>[key,Number.isFinite(after[key]-before[key])?(after[key]-before[key])*1000:null]));
      const valid=raw.visible && raw.continuing && !row.errors.length && row.wallMs>=plan.duration && row.wallMs<=plan.duration+1000
        && row.draw.n>=(mode==='full'?600:2) && frames.every(({t},index)=>Number.isFinite(t) && (!index || frames[index-1].t<t));
      row.status=valid?'PASS':'UNKNOWN';
      row.legacy=valid?(row.draw.p95<=33.3?'PASS':'FAIL'):'UNKNOWN';
      row.candidate=valid?(row.drawMicros.p95*30<=1000000?'PASS':'FAIL'):'UNKNOWN';
      row.p99Goal=valid?(row.drawMicros.p99<=100000?'PASS':'FAIL'):'UNKNOWN';
      row.stallGoal=valid?(stalls.length===0?'PASS':'FAIL'):'UNKNOWN';
      if(plan.duration!==60000) row.scope='short diagnostic';
    } catch (error) {
      row.status='UNKNOWN';
      row.errors.push(error.message);
    } finally {
      clearTimeout(timeout);
      row.end=new Date().toISOString();
      await save();
      await context.close();
      console.log(JSON.stringify({phase:row.phase,round:row.round,work:row.work,status:row.status,p95:row.draw?.p95,errors:row.errors}));
    }
  }
} finally {
  await browser.close();
}
