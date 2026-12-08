import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const folder=process.argv[2] ?? 'evidence';
const sets = {
  'levels': ['browser/canvas-l0','browser/canvas-l1','browser/canvas-l2','browser/canvas-l3','browser/canvas-l4'],
  'renderers': ['browser/renderer-canvas','browser/renderer-svg','browser/renderer-p5','browser/renderer-paper','browser/renderer-rough','browser/renderer-three','browser/renderer-bloom','browser/renderer-afterimage','browser/renderer-post','browser/renderer-pixi','browser/renderer-filters','browser/renderer-shader'],
  'media': ['browser/canvas-l3','browser/renderer-bloom','blender/cycles-gold','blender/eevee-gold','blender/cycles-fog','blender/cycles-streaks'],
  'blender-materials': ['blender/cycles-gold','blender/cycles-silver','blender/cycles-copper','blender/cycles-glass','blender/cycles-crystal','blender/cycles-pearl','blender/cycles-ceramic','blender/cycles-wood','blender/cycles-ink','blender/cycles-paper','blender/cycles-liquid','blender/cycles-emission'],
  'blender-light-and-line': ['blender/cycles-ambient','blender/cycles-rim','blender/cycles-spot','blender/cycles-volume','blender/cycles-dof','blender/cycles-freestyle','blender/eevee-grease'],
  'blender-addons': ['blender/cycles-gold','blender/cycles-brushstroke','blender/cycles-ucupaint'],
  '023-transfer': ['browser/inversion-l0','browser/inversion-l3'],
};
await mkdir(folder+'/sheets',{recursive:true});
const browser=await chromium.launch();
try {
  const page=await browser.newPage({viewport:{width:1200,height:1100}});
  for (const [name,files] of Object.entries(sets)) {
    const cells=await Promise.all(files.map(async(file,index)=>{
      try {
        const data=await readFile(folder+'/'+file+'.png','base64');
        const label=file.split('/').at(-1).replace('renderer-','');
        const id=String.fromCharCode(65+index);
        return {id,label,src:'data:image/png;base64,'+data};
      } catch(error) {
        if(error.code!=='ENOENT') throw error;
        return null;
      }
    }));
    for (const blind of name==='renderers'?[false,true]:[false]) {
      const order=blind?[7,1,10,4,0,9,11,5,2,6,3,8].map((i,j)=>cells[i]&&{...cells[i],id:String.fromCharCode(65+j)}):cells;
      await page.setContent(`<style>body{margin:0;background:#ebe8db;font:16px system-ui;color:#28241e}section{width:max-content;display:grid;grid-template-columns:repeat(${Math.min(4,files.length)},244px);gap:12px;padding:14px}figure{margin:0}img{width:244px;height:244px;display:block}figcaption{padding:6px 2px}</style><section>${order.filter(Boolean).map(c=>`<figure><img src="${c.src}" alt=""><figcaption>${blind?c.id:c.label}</figcaption></figure>`).join('')}</section>`);
      await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
      await page.locator('section').screenshot({path:folder+'/sheets/'+name+(blind?'-blind':'')+'.png'});
      if(blind) await writeFile(folder+'/sheets/'+name+'-key.json',JSON.stringify(order.filter(Boolean).map(({id,label})=>({id,label})),null,2)+'\n');
    }
  }
} finally { await browser.close(); }
