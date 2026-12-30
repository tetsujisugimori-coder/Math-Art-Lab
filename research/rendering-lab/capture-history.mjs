import { writeFile } from 'node:fs/promises';
import { chromium,webkit } from 'playwright';

const url=process.argv[2] ?? 'http://127.0.0.1:4294/';
const output=process.argv[3] ?? 'evidence/browser/history.json';
const results=[];
for(const [engine,launcher] of Object.entries({chromium,webkit})){
  const browser=await launcher.launch(engine==='chromium'?{
    args:['--enable-unsafe-swiftshader'],
    ignoreDefaultArgs:['--disable-back-forward-cache'],
  }:{});
  try{
    const page=await browser.newPage();
    await page.addInitScript(()=>{
      addEventListener('pageshow',event=>{window.lastPageShowPersisted=event.persisted;});
    });
    await page.goto(url);
    await page.waitForFunction(()=>window.renderingLab && document.querySelector('#candidate canvas'));
    const synthetic=await page.evaluate(async()=>{
      const lab=window.renderingLab;
      await lab.change({...lab.state,renderer:'three'});
      if (lab.state.renderer!=='three') throw new Error('Expected WebGL2 renderer');
      const canvas=document.querySelector('#candidate canvas:last-child');
      const gl=canvas.getContext('webgl2');
      const before=gl.isContextLost();
      document.querySelector('#motion').click();
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
      await new Promise(resolve=>setTimeout(resolve,70));
      const after=gl.isContextLost();
      let saved=false;
      if(!after){
        lab.drawAt(1.625);
        saved=(await lab.capture()).size>4000;
      }
      return {before,after,saved,paused:document.querySelector('#motion').getAttribute('aria-pressed')==='false'};
    });
    await page.goto(new URL('?away=1',url).href);
    await page.goBack({waitUntil:'commit'});
    await page.waitForFunction(()=>window.renderingLab && document.querySelector('#candidate canvas'));
    const history=await page.evaluate(()=>({
      persisted:window.lastPageShowPersisted,
      actualRenderer:window.renderingLab.state.renderer,
      navigation:performance.getEntriesByType('navigation')[0]?.type,
    }));
    const pass=!synthetic.before&&!synthetic.after&&synthetic.saved&&synthetic.paused&&(!history.persisted||history.actualRenderer==='three');
    results.push({engine,version:browser.version(),synthetic,history,pass});
  } finally {await browser.close();}
}
await writeFile(output,JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(results));
if(results.some(row=>!row.pass)) process.exitCode=1;
