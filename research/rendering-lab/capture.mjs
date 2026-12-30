import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';
import { effects, presets, renderers } from './geometry.mjs';

const port=Number(process.env.RENDERING_LAB_PORT ?? 4292);
const baseURL='http://127.0.0.1:'+port;
const output=process.argv[2] ?? 'evidence/browser';
const revision=process.argv[3] ?? 'phase1-candidate';
const browserChoice=process.argv[4] ?? 'both';
const legacy=process.env.RENDERING_LAB_LEGACY_URL;
const soakMS=Number(process.env.RENDERING_LAB_SOAK_MS ?? 60000);
await mkdir(output,{recursive:true});
const logs=[];
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],
  {windowsHide:true,stdio:['ignore','pipe','pipe']});
for (const stream of [server.stdout,server.stderr]) stream.on('data',chunk=>logs.push(chunk.toString()));

function metrics(values) {
  const sorted=[...values].sort((a,b)=>a-b);
  const at=p=>Number((sorted[Math.ceil(sorted.length*p)-1] ?? 0).toFixed(3));
  return {n:values.length,median:at(.5),p95:at(.95),max:at(1)};
}
function captureName(level) { return 'canvas-l'+level; }
async function ready(page) {
  await page.waitForFunction(()=>window.renderingLab && document.querySelector('#candidate [aria-hidden=true]') &&
    document.querySelector('#candidate').getAttribute('aria-busy')==='false');
}
async function options(page,patch) {
  let state=await page.evaluate(async patch=>{
    const lab=window.renderingLab;
    const ok=await lab.change({...lab.state,...patch});
    if (ok) lab.drawAt(1.625);
    return {ok,state:lab.state,first:lab.firstPaint,status:document.querySelector('#status').textContent};
  },patch);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  return state;
}
async function png(page,id) {
  const encoded=await page.evaluate(async()=>{
    const blob=await window.renderingLab.capture();
    return await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=reject;
      reader.readAsDataURL(blob);
    });
  });
  const png=Buffer.from(encoded,'base64');
  assert.equal(png.readUInt32BE(16),480);
  assert.equal(png.readUInt32BE(20),480);
  await writeFile(output+'/'+id+'.png',png);
  return png;
}
async function captureBrowser(name, engine) {
  const flags=name==='chromium'?{args:['--enable-unsafe-swiftshader']}:{};
  const browser=await engine.launch(flags);
  const records={browser:name,version:browser.version(),revision,rows:[],checks:[],errors:[],warnings:[]};
  try {
    const desktop=await browser.newContext({viewport:{width:1120,height:900},deviceScaleFactor:1,acceptDownloads:true});
    const page=await desktop.newPage();
    page.on('pageerror',error=>records.errors.push(String(error.stack ?? error)));
    page.on('console',msg=>{
      if (msg.type()==='error') records.errors.push(msg.text());
      if (msg.type()==='warning') records.warnings.push(msg.text());
    });
    await page.goto(baseURL);
    await ready(page);
    await page.addStyleTag({content:'#candidate {width:480px;height:480px}'});
    records.graphics=await page.evaluate(()=>{
      const canvas=document.createElement('canvas'), gl=canvas.getContext('webgl2');
      if (!gl) return null;
      const extension=gl.getExtension('WEBGL_debug_renderer_info');
      const value={version:gl.getParameter(gl.VERSION),renderer:extension?gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):null};
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return value;
    });
    const capture=name==='chromium';
    let baseline;
    for (const [level,preset] of presets.entries()) {
      const state=await options(page,{renderer:'canvas',level,...preset});
      assert.ok(state.ok);
      if (capture) {
        const buffer=await png(page,captureName(level));
        if (level===0) baseline=buffer;
        else assert.notDeepEqual(buffer,baseline);
      }
    }
    records.checks.push('L0–L4');
    if (capture) {
      for (const effect of Object.keys(effects)) {
        await options(page,{renderer:'canvas',level:0,strength:1,effects:[effect]});
        const buffer=await png(page,'only-'+effect);
        assert.notDeepEqual(buffer,baseline,effect+' should affect at least one pixel');
      }
      records.checks.push('10 Canvas single-effect pixel controls');
      for (const material of ['line','rose','lissajous','inversion']) {
        await options(page,{material,level:0,strength:1,effects:[]});
        const before=await png(page,material+'-l0');
        await options(page,{material,level:3,strength:1,effects:presets[3].effects});
        const after=await png(page,material+'-l3');
        assert.notDeepEqual(before,after);
      }
      records.checks.push('4 transfer materials, same-geometry L0/L3');
      if (legacy) {
        const original=await desktop.newPage();
        await original.goto(legacy);
        await original.locator('#experiment').selectOption('circle-inversion');
        await original.getByRole('heading',{name:'円の鏡'}).waitFor();
        await original.screenshot({path:output+'/023-original.png',fullPage:true});
        await original.close();
        records.checks.push('original work 023 screenshot');
      }
    }
    for (const renderer of Object.keys(renderers)) {
      const level=2, state=await options(page,{material:'circle',renderer,level,...presets[level]});
      if (!state.ok || state.state.renderer!==renderer) {
        records.rows.push({renderer,result:'STARTUP_FAIL_OR_FALLBACK',status:state.status});
        continue;
      }
      const originalErrors=records.errors.length;
      // A fixed trace gives AfterimagePass the same 45 frames before its still.
      await page.evaluate(()=>{for(let i=0;i<45;i++) window.renderingLab.drawAt(i/60);});
      const buffer=capture ? await png(page,'renderer-'+renderer) : null;
      if(buffer) assert.ok(buffer.length>2500,renderer+' screenshot is unexpectedly small');
      const benchmark=await page.evaluate(()=>window.renderingLab.bench(1800));
      const row={renderer,result:records.errors.length===originalErrors?'DRAWN':'CONSOLE_ERROR',
        firstMS:Number(state.first.toFixed(3)),frame:metrics(benchmark.frames),
        submit:metrics(benchmark.submits),fps:Number((benchmark.frames.length*1000/benchmark.frames.reduce((sum,n)=>sum+n,0)).toFixed(2)),
        raw:benchmark,screenshotBytes:buffer?.length,jsHeapBytes:await page.evaluate(()=>performance.memory?.usedJSHeapSize ?? null)};
      records.rows.push(row);
    }
    const cssControl=await options(page,{material:'circle',renderer:'canvas',level:4,...presets[4]});
    assert.ok(cssControl.ok);
    const soak=await page.evaluate(ms=>window.renderingLab.bench(ms),soakMS);
    records.soak={renderer:'canvas',level:4,elapsedMS:soak.elapsed,raw:soak,frame:metrics(soak.frames),submit:metrics(soak.submits)};
    await page.setViewportSize({width:760,height:700});
    await page.evaluate(()=>{document.querySelectorAll('style').forEach(el=>{if(el.textContent==='#candidate {width:480px;height:480px}')el.remove();});});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('#material').selectOption('rose');
    await ready(page);
    assert.match(await page.locator('#formula').textContent(),/cos 3t/);
    const download=page.waitForEvent('download');
    await page.locator('#save-image').click();
    const file=await download;
    const downloaded=await readFile(await file.path());
    assert.equal(downloaded.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    const settingsDownload=page.waitForEvent('download');
    await page.locator('#save-settings').click();
    const saved=JSON.parse(await readFile(await (await settingsDownload).path(),'utf8'));
    assert.equal(saved.material,'rose');
    await page.locator('#load-settings').setInputFiles({name:'valid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...saved,material:'line'}))});
    await page.waitForFunction(()=>window.renderingLab.state.material==='line');
    await ready(page);
    await page.locator('#load-settings').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"level":99}')});
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('形式'));
    assert.equal(await page.locator('#material').inputValue(),'line');
    await page.locator('#reset').click();
    await ready(page);
    assert.equal(await page.locator('#material').inputValue(),'circle');
    records.checks.push('responsive resize, PNG + JSON exports, checked import, reset');

    const gpu=await options(page,{renderer:'three'});
    if (gpu.state.renderer==='three') {
      const lost=await page.evaluate(()=>{
        const gl=document.querySelector('#candidate canvas:last-child').getContext('webgl2');
        const extension=gl.getExtension('WEBGL_lose_context');
        if (!extension) return false;
        extension.loseContext();
        return true;
      });
      if(lost) {
        await page.waitForFunction(()=>window.renderingLab.state.renderer==='canvas');
        await ready(page);
        assert.match(await page.locator('#status').textContent(),/失われた/);
        records.checks.push('live WebGL context loss, Canvas fallback');
      } else records.checks.push('NOT_TESTED: context loss extension');
      await options(page,{renderer:'three'});
      const old=await page.locator('#candidate canvas').last().elementHandle();
      await options(page,{renderer:'canvas'});
      assert.ok(await old.evaluate(el=>el.getContext('webgl2').isContextLost()));
      records.checks.push('Three disposal across renderer switch');
    }
    const blocked=await desktop.newPage();
    await blocked.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return /webgl/.test(type)?null:original.call(this,type,...args);
      };
    });
    await blocked.goto(baseURL);
    await ready(blocked);
    const fallback=await options(blocked,{renderer:'three'});
    assert.equal(fallback.state.renderer,'canvas');
    assert.match(fallback.status,/起動に失敗/);
    await blocked.close();
    records.checks.push('initial WebGL creation blocked, Canvas fallback');

    const mobile=await browser.newContext({viewport:{width:375,height:812},deviceScaleFactor:2,hasTouch:true,
      reducedMotion:'reduce',isMobile:true});
    const phone=await mobile.newPage();
    await phone.goto(baseURL);
    await ready(phone);
    assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.equal(await phone.locator('#motion').getAttribute('aria-pressed'),'false');
    await phone.getByRole('button',{name:'L4 過剰装飾'}).tap();
    await ready(phone);
    assert.equal(await phone.getByRole('button',{name:'L4 過剰装飾'}).getAttribute('aria-pressed'),'true');
    await phone.keyboard.press('Tab');
    assert.ok(await phone.evaluate(()=>document.activeElement!==document.body));
    await phone.setViewportSize({width:812,height:375});
    assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await phone.setViewportSize({width:375,height:812});
    await phone.screenshot({path:output+'/'+name+'-375.png',fullPage:true});
    records.checks.push('375px touch / 812px landscape / reduced motion / keyboard');
    await mobile.close();
    await desktop.close();
  } catch(error) { records.fatal=String(error.stack ?? error); }
  finally {
    await browser.close();
    await writeFile(output+'/'+name+'-results.json',JSON.stringify(records,null,2)+'\n');
  }
  console.log(JSON.stringify({browser:name,version:records.version,graphics:records.graphics,rows:records.rows.length,
    checks:records.checks.length,fatal:records.fatal,failed:records.rows.filter(row=>row.result!=='DRAWN'),errors:records.errors}));
  return !records.fatal && records.rows.every(row=>row.result==='DRAWN');
}

try {
  let running=false;
  for(let i=0;i<75;i++) {
    if(server.exitCode!==null) break;
    try { const res=await fetch(baseURL); if(res.ok){running=true;break;} }catch{}
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  assert.ok(running,'Preview server failed');
  let ok=true;
  for (const [name,engine] of Object.entries({chromium,webkit})) {
    if(browserChoice==='both' || browserChoice===name) ok=await captureBrowser(name,engine)&&ok;
  }
  if(!ok) process.exitCode=1;
} finally {
  server.kill();
  await writeFile(output+'/preview.log',logs.join(''));
}
