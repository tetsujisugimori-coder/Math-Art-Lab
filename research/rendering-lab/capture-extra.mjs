import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium, webkit } from 'playwright';

const url=process.argv[2] ?? 'http://127.0.0.1:4294';
const output=process.argv[3] ?? 'evidence/browser';
const results=[];
for (const [engine,launcher] of Object.entries({chromium,webkit})) {
  const browser=await launcher.launch(engine==='chromium'?{args:['--enable-unsafe-swiftshader']}:{});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:980}});
    await page.goto(url);
    await page.waitForFunction(()=>window.renderingLab && document.querySelector('#candidate [aria-hidden=true]'));
    if (engine==='chromium') await page.screenshot({path:output+'/desktop.png'});
    const variants=await page.evaluate(async()=>{
      const lab=window.renderingLab,out={};
      for (const effects of [[],['aberration'],['paper'],['aberration','paper']]) {
        const ok=await lab.change({...lab.state,renderer:'filters',strength:1,effects});
        if(!ok || lab.state.renderer!=='filters') throw Error('Pixi filters failed to mount');
        lab.drawAt(1.625);
        // Capture the GPU canvas only, excluding the shared Canvas 2D backdrop.
        out[effects.join('+')||'bloom']=document.querySelector('#candidate canvas:last-child').toDataURL();
      }
      return out;
    });
    const digests=Object.fromEntries(Object.entries(variants).map(([k,v])=>[k,createHash('sha256').update(v).digest('hex')]));
    assert.equal(new Set(Object.values(digests)).size,4);
    if (engine==='chromium') {
      for (const [name,data] of Object.entries(variants)) {
        await writeFile(output+'/pixi-pass-'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
      }
    }
    const gpu=page.locator('#candidate canvas').last();
    const widthBefore=(await gpu.boundingBox()).width;
    await page.setViewportSize({width:375,height:812});
    const widthAfter=(await gpu.boundingBox()).width;
    assert.ok(widthAfter<widthBefore);
    assert.equal(await gpu.evaluate(el=>el.width),480);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    results.push({engine,version:browser.version(),digests,resize:{widthBefore,widthAfter,backing:480},status:'PASS'});
  } finally { await browser.close(); }
}
await writeFile(output+'/gpu-controls.json',JSON.stringify(results,null,2)+'\n');
console.log('Both engines produced distinct GPU-only filter controls.');
