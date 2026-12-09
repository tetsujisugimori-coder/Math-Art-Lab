import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { openBrowser, gpuInfo, playwrightVersion } from './browser.mjs';
import { serve } from './serve.mjs';

const out = resolve(process.argv[2] ?? 'evidence/browser');
const profile = process.argv[3] ?? 'hardware';
const galleries = process.argv.includes('--gallery');
const media = resolve(import.meta.dirname,'../media');
await mkdir(out,{recursive:true});
const {server,url} = await serve();
const browser = await openBrowser(profile);
const results = {profile,browser:browser.version(),playwright:playwrightVersion,at:new Date().toISOString(),tests:[],errors:[]};
const html = (shape='circle',preset='ink',renderer='canvas')=>`${url}/?shape=${shape}&preset=${preset}&renderer=${renderer}`;
const hash = bytes=>createHash('sha256').update(bytes).digest('hex');
const png = bytes=>bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a';
const contexts = [];
async function newPage(options = {}) {
  const context = await browser.newContext({viewport:{width:1360,height:1080},...options});
  contexts.push(context);
  const page = await context.newPage();
  page.on('pageerror',error=>results.errors.push(error.message));
  return page;
}
async function check(id,goal) {
  try { results.tests.push({id,status:'PASS',details:await goal()}); }
  catch(error) { results.tests.push({id,status:'FAIL',error:error.message}); }
}
const select = (page,id,value)=>page.locator(`#${id}`).selectOption(value);
const ready = page=>page.waitForSelector('#art[data-renderer]');
const actual = page=>page.locator('#art').getAttribute('data-renderer');
const shot = (page,id)=>page.locator(id).screenshot({timeout:15000});

async function download(page,id,path) {
  const [file] = await Promise.all([page.waitForEvent('download',{timeout:10000}),page.locator(id).click()]);
  await file.saveAs(path);
  return readFile(path);
}

try {
  const page = await newPage();
  await page.goto(html()); await ready(page);
  results.identity = await gpuInfo(browser,page);
  await check('desktop',async()=>{
    await page.screenshot({path:resolve(out,'studio-desktop.png')});
    return {formula:await page.locator('#formula').textContent()};
  });
  for (const renderer of ['canvas','svg','webgl']) await check(`renderer-${renderer}`,async()=>{
    await select(page,'preset','glass'); await select(page,'renderer',renderer);
    assert.equal(await actual(page),renderer);
    const [before,after] = await Promise.all([shot(page,'#base'),shot(page,'#art')]);
    assert.notEqual(hash(before),hash(after));
    await writeFile(resolve(out,`glass-${renderer}.png`),after);
    const output = await download(page,'#png',resolve(out,`output-${renderer}.png`));
    assert(png(output));
    assert.deepEqual([output.readUInt32BE(16),output.readUInt32BE(20)],[640,640]);
    if (renderer==='svg') {
      const svg = await download(page,'#svg',resolve(out,'output.svg'));
      assert.match(svg.toString(),/^<svg [\s\S]+<path [\s\S]+<\/svg>$/);
    }
    return {before:hash(before),after:hash(after),output:hash(output)};
  });
  await check('shape-and-transfer',async()=>{
    const listed = ['circle','line','rose','lissajous','spiral','bloom','sky','loom','mirror'];
    for (const shape of listed) {
      await select(page,'shape',shape);
      assert((await page.locator('#formula').textContent()).length>7);
      if (['bloom','sky','loom','mirror'].includes(shape)) {
        const a = hash(await shot(page,'#base'));
        await select(page,'variant','1');
        assert.notEqual(hash(await shot(page,'#base')),a);
      }
    }
    return listed;
  });
  await check('effect-stack-and-json',async()=>{
    await select(page,'shape','lissajous'); await select(page,'preset','ink'); await select(page,'renderer','canvas');
    const before = hash(await shot(page,'#base'));
    for (const effect of ['glow','particles','trail','aberration','rays','vignette']) {
      await select(page,'effect',effect); await page.locator('#add').click();
    }
    await page.getByRole('button',{name:'周辺減光を上へ'}).click();
    const raw = await download(page,'#save',resolve(out,'test-settings.json'));
    const parsed = JSON.parse(raw);
    assert.equal(parsed.stack[4][0],'vignette');
    assert.equal(parsed.stack.length,6);
    await select(page,'shape','circle');
    await page.locator('#load').setInputFiles({name:'ok.json',mimeType:'application/json',buffer:raw});
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('読み込みました'));
    assert.equal(await page.locator('#shape').inputValue(),'lissajous');
    assert.equal(hash(await shot(page,'#base')),before);
    await page.locator('#load').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...parsed,version:7,strength:20}))});
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('読込み失敗'));
    assert.equal(await page.locator('#shape').inputValue(),'lissajous');
    return parsed.stack;
  });
  await check('single-effect-controls',async()=>{
    await page.goto(html('lissajous','gold')); await ready(page);
    const baseBefore=hash(await shot(page,'#base'));
    const noEffect=hash(await shot(page,'#art'));
    const comparisons=[];
    for (const id of ['glow','particles','trail','aberration','rays','vignette']) {
      await select(page,'effect',id); await page.locator('#solo').click();
      const local = await shot(page,'.plates');
      const art = hash(await shot(page,'#art'));
      assert.notEqual(art,noEffect,`${id} should change pixels`);
      assert.equal(hash(await shot(page,'#base')),baseBefore);
      if (galleries) await writeFile(resolve(out,`effect-${id}.png`),local);
      comparisons.push({id,art});
    }
    assert.equal(new Set(comparisons.map(r=>r.art)).size,6);
    return comparisons;
  });
  await check('point-material-effect-constraints',async()=>{
    await page.goto(html('circle','gold')); await ready(page);
    await select(page,'effect','trail'); await page.locator('#solo').click();
    const setting=JSON.parse(await download(page,'#save',resolve(out,'test-point-constraint.json')));
    await select(page,'shape','sky');
    assert.match(await page.locator('#status').textContent(),/残像/);
    assert.equal(await page.locator('#stack li').count(),0);
    assert.deepEqual(await page.locator('#effect option').evaluateAll(els=>els.map(e=>e.value)),['glow','rays','vignette']);
    await page.locator('#load').setInputFiles({name:'unsupported.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...setting,shape:'sky'}))});
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('読込み失敗'));
    assert.equal(await page.locator('#shape').inputValue(),'sky');
    return {selectable:['glow','rays','vignette'],unsupportedImportRejected:true};
  });
  await check('svg-light-and-motion',async()=>{
    await page.goto(html('sky','cosmic','svg')); await ready(page);
    const optical=hash(await shot(page,'#art'));
    await select(page,'light','right');
    assert.notEqual(hash(await shot(page,'#art')),optical);
    await page.locator('#play').click();
    await page.waitForSelector('#art circle[fill="url(#glint)"]');
    await page.locator('#play').click();
    return {pointMotion:true,lightPixelsChanged:true};
  });
  await check('gpu-runtime-loss-and-release',async()=>{
    await select(page,'renderer','webgl');
    assert.equal(await actual(page),'webgl');
    const lost = await page.locator('#art canvas').evaluate(el=>{
      const ext = el.getContext('webgl').getExtension('WEBGL_lose_context');
      if (!ext) return false;
      ext.loseContext(); return true;
    });
    assert(lost,'KHR test extension unavailable');
    await page.waitForFunction(()=>document.querySelector('#art').dataset.renderer==='canvas');
    assert.match(await page.locator('#status').textContent(),/切り替え/);
    assert(+(await page.locator('#art').getAttribute('data-gpu-released')) >= 1);
    return await page.locator('#status').textContent();
  });
  await check('mobile-and-motion',async()=>{
    const mobile = await newPage({viewport:{width:375,height:812},hasTouch:true,reducedMotion:'reduce'});
    await mobile.goto(html()); await ready(mobile);
    assert(await mobile.locator('#play').isDisabled());
    await mobile.locator('#reduce').tap(); await mobile.locator('#play').tap();
    const before = +(await mobile.locator('#art').getAttribute('data-frames'));
    await mobile.waitForFunction(n=>+document.querySelector('#art').dataset.frames>n+2,before);
    await mobile.locator('#play').tap();
    const stopped = await mobile.locator('#art').getAttribute('data-frames');
    await mobile.waitForTimeout(250);
    assert.equal(await mobile.locator('#art').getAttribute('data-frames'),stopped);
    const widths = [];
    for (const [width,height] of [[375,812],[320,640],[812,375]]) {
      await mobile.setViewportSize({width,height});
      const inner = await mobile.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth}));
      assert(inner.scroll<=inner.w,`horizontal overflow at ${width}`);
      widths.push(inner);
    }
    await mobile.setViewportSize({width:375,height:812});
    await mobile.screenshot({path:resolve(out,'studio-mobile.png'),fullPage:true});
    return widths;
  });
  await check('webgl-start-fallback',async()=>{
    const noGl = await newPage();
    await noGl.addInitScript(()=>{
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type,...args){return type==='webgl'?null:get.call(this,type,...args);};
    });
    await noGl.goto(html('circle','glass','webgl')); await ready(noGl);
    assert.equal(await actual(noGl),'canvas');
    assert.match(await noGl.locator('#status').textContent(),/開始できません/);
    return (await download(noGl,'#png',resolve(out,'fallback.png'))).length;
  });
  await check('history-observation',async()=>{
    await page.goto(html('rose','gold','webgl')); await ready(page);
    await page.locator('#play').click();
    await page.goto(`${url}/index.html?return=1`);
    await page.goBack(); await ready(page);
    assert.equal(await page.locator('#play').getAttribute('aria-pressed'),'false');
    return {persisted:await page.locator('#art').getAttribute('data-persisted'),renderer:await actual(page)};
  });
  await check('blind-review-and-device-ticket',async()=>{
    const review = await newPage({viewport:{width:375,height:812}});
    await review.goto(`${url}/review.html`);
    await review.waitForSelector('.review-item:nth-child(5)');
    await review.getByRole('button',{name:'図版 A を再生'}).click();
    await review.waitForSelector('.review-frame canvas');
    await review.getByRole('button',{name:'図版 A を停止'}).click();
    for (const el of await review.locator('select[required]').all()) await el.selectOption('4');
    const ratings = await download(review,'button[type=submit]',resolve(out,'review-synthetic.json'));
    assert.equal(Object.keys(JSON.parse(ratings).byPlate).length,5);
    assert.deepEqual(JSON.parse(ratings).played,['A']);
    await review.goto(`${url}/iphone.html`);
    await review.locator('input[name=device]').fill('Synthetic Playwright');
    const ticket = await download(review,'button[type=submit]',resolve(out,'iphone-synthetic.json'));
    assert.equal(JSON.parse(ticket).S05,'NOT_TESTED');
    await review.getByText('起動失敗の対照',{exact:true}).click();
    await ready(review);
    assert.equal(await actual(review),'canvas');
    const raw = await download(review,'#qa-save',resolve(out,'iphone-events-synthetic.json'));
    assert(JSON.parse(raw).rows.some(r=>r.event==='test-injected-WebGL-unavailable'));
    return {ratings:5,deviceSteps:10,eventType:'synthetic desktop automation'};
  });
  results.videoCapabilities = await page.evaluate(()=>{
    const player=document.createElement('video');
    return { h264:player.canPlayType('video/mp4; codecs="avc1.640028"'), vp9:player.canPlayType('video/webm; codecs="vp9"') };
  });
  for (const name of ['growth','reflection']) await check(`video-${name}`,async()=>{
    await page.bringToFront();
    await page.locator(`video[data-film="${name}"]`).scrollIntoViewIfNeeded();
    const value = await page.evaluate(async name=>{
      const video = document.querySelector(`video[data-film="${name}"]`);
      video.muted = true;
      await Promise.race([video.play(),new Promise((_,no)=>setTimeout(()=>no(Error(`Video load error ${video.error?.code ?? 'timeout'} readyState=${video.readyState}`)),12000))]);
      const main = document.createElement('canvas');
      main.width=32; main.height=20;
      const ctx=main.getContext('2d');
      const frames=[];
      await new Promise(resolve=>{
        const sample=(time,meta)=>{
          ctx.drawImage(video,0,0,32,20);
          const data=ctx.getImageData(0,0,32,20).data;
          let sum=0;
          for(let i=0;i<data.length;i+=4) sum+=data[i]+data[i+1]+data[i+2];
          frames.push([meta.mediaTime,meta.presentedFrames,sum]);
          if (!video.ended) video.requestVideoFrameCallback(sample);
        };
        video.requestVideoFrameCallback(sample);
        video.addEventListener('ended',resolve,{once:true});
        setTimeout(resolve,8000);
      });
      const quality=video.getVideoPlaybackQuality();
      return {duration:video.duration,width:video.videoWidth,height:video.videoHeight,ended:video.ended,media:video.currentSrc.split('/').at(-1),
        total:quality.totalVideoFrames,dropped:quality.droppedVideoFrames,frames};
    },name);
    assert.equal(value.duration,5); assert.equal(value.width,640); assert.equal(value.height,400);
    assert(value.ended && value.frames.length>10);
    assert(value.frames.every(x=>x[2]>1000));
    return value;
  });
  await check('film-still-fallback',async()=>{
    await page.locator('.film-stills summary').click();
    for (const position of ['0034','0120','0160']) {
      await select(page,'film-frame',position);
      await page.waitForFunction(code=>{
        const image=document.querySelector('#film-still');
        return image.currentSrc.endsWith(`${code}.png`) && image.complete && image.naturalWidth===640;
      },position);
    }
    return { frames:3, width:640 };
  });
  if (galleries) await check('gallery-stills',async()=>{
    await select(page,'renderer','canvas');
    const assets = [['circle','ink'],['lissajous','silk'],['rose','gold'],['lissajous','glass'],['bloom','gold'],['sky','cosmic'],['loom','silk'],['mirror','glass'],...['silk','gold','glass','cosmic'].map(p=>['circle',p])];
    const paths=[];
    for (const [shape,preset] of assets) {
      await page.goto(html(shape,preset)); await ready(page);
      const file = resolve(media,`${shape}-${preset}.png`);
      const bytes = await download(page,'#png',file);
      assert(png(bytes));
      const pair = await shot(page,'.plates');
      await writeFile(resolve(out,`compare-${shape}-${preset}.png`),pair);
      paths.push({shape,preset,bytes:bytes.length,sha256:hash(bytes)});
    }
    await page.goto(html()); await ready(page);
    await page.locator('#gallery').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>[...document.querySelectorAll('#works img')].every(i=>i.complete&&i.naturalWidth===640));
    await page.locator('#gallery').screenshot({path:resolve(out,'gallery.png')});
    return paths;
  });
} catch(error) {
  results.errors.push(error.stack);
} finally {
  await writeFile(resolve(out,'report.json'),JSON.stringify(results,null,2)+'\n');
  for (const context of contexts) await context.close();
  await browser.close(); server.close();
}
const failed=results.tests.filter(t=>t.status==='FAIL');
console.log(JSON.stringify({profile,passed:results.tests.length-failed.length,failed,errors:results.errors}));
if (failed.length || results.errors.length) process.exitCode=1;
