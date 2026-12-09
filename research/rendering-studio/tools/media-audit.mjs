import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { openBrowser } from './browser.mjs';
import { serve } from './serve.mjs';

const {server,url}=await serve();
const browser=await openBrowser('hardware');
const media=resolve(import.meta.dirname,'../media');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

function atoms(bytes,start=0,end=bytes.length) {
  const result=[];
  for(let p=start;p<end;) {
    const length=bytes.readUInt32BE(p), type=bytes.toString('ascii',p+4,p+8);
    assert(length>=8 && p+length<=end,`Invalid ${type} atom`);
    result.push({type, start:p+8, end:p+length});
    p+=length;
  }
  return result;
}
function mp4(bytes) {
  let area={start:0,end:bytes.length};
  for(const type of ['moov','trak','mdia','minf','stbl']) {
    area=atoms(bytes,area.start,area.end).find(a=>a.type===type);
    assert(area,`Missing ${type}`);
  }
  const sample=atoms(bytes,area.start,area.end).find(a=>a.type==='stsz');
  assert(sample);
  const count=bytes.readUInt32BE(sample.start+8);
  const commonSize=bytes.readUInt32BE(sample.start+4);
  const packetSizes=Array.from({length:count},(_,i)=>commonSize || bytes.readUInt32BE(sample.start+12+i*4));
  return {samples:count,smallestPacketBytes:Math.min(...packetSizes),largestPacketBytes:Math.max(...packetSizes)};
}

try {
  const page=await browser.newPage();
  await page.goto(url);
  const matrices=await page.evaluate(async()=>{
    const image=async name=>{
      const bitmap=await createImageBitmap(await fetch(name).then(r=>r.blob()));
      const c=document.createElement('canvas'); c.width=bitmap.width; c.height=bitmap.height;
      const ctx=c.getContext('2d'); ctx.drawImage(bitmap,0,0); bitmap.close();
      return {w:c.width,h:c.height,pixels:ctx.getImageData(0,0,c.width,c.height).data};
    };
    const all=[];
    for(let i=1;i<=160;i++) {
      const file=`media/frames/${String(i).padStart(4,'0')}.png`;
      const {w,h,pixels}=await image(file);
      let sum=0, aboveBlack=0;
      for(let j=0;j<pixels.length;j+=4) {
        const lum=.2126*pixels[j]+.7152*pixels[j+1]+.0722*pixels[j+2];
        sum+=lum; if(lum>12) aboveBlack++;
      }
      all.push({index:i,w,h,meanLuma:sum/(w*h),aboveBlack});
    }
    const controls={};
    const cpu=(await image('media/bench/CPU-0003.png')).pixels;
    for(const engine of ['OPTIX','EEVEE']) {
      const comparison=(await image(`media/bench/${engine}-0003.png`)).pixels;
      let square=0, changed=0;
      for(let i=0;i<cpu.length;i++) if(i%4!==3) { const d=cpu[i]-comparison[i]; square+=d*d; if (d) changed++; }
      controls[engine]={against:'CPU',frame:72,rmseRgb8:Math.sqrt(square/(cpu.length*.75)),changedChannels:changed};
    }
    return {all,controls};
  });
  assert(matrices.all.every(f=>f.w===640&&f.h===400&&f.aboveBlack>1000));
  const compressed={};
  for(const name of ['growth','reflection']) {
    const bytes=await readFile(resolve(media,`aureole-${name}.mp4`));
    compressed[name]={...mp4(bytes),sha256:sha(bytes),bytes:bytes.length};
    assert.equal(compressed[name].samples,80);
    assert(compressed[name].smallestPacketBytes>0);
  }
  await writeFile(process.argv[2],JSON.stringify({browser:browser.version(),sourceFrames:matrices.all,blenderRgb:matrices.controls,encodedMp4:compressed},null,2)+'\n');
} finally {await browser.close(); server.close();}
