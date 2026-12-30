import './style.css';
import { materials, renderers, effects, defaults, presets, samples, stylize, validatedSettings } from './geometry.mjs';
import { create2D } from './render2d.mjs';

const $=id=>document.getElementById(id);
const candidate=$('candidate'), reference=$('reference'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
const gpu=new Set(['three','bloom','afterimage','post','pixi','filters','shader']);
const staticTime=1.625;
let settings=validatedSettings(defaults), active, base, version=0, raf=0, playing=false, time=staticTime;
let lastPaint=0, firstPaint=0, previousFrame, fallbackNote='';

for (const [value,item] of Object.entries(materials)) $('material').add(new Option(item.label,value));
for (const [value,label] of Object.entries(renderers)) $('renderer').add(new Option(label,value));
const levelButtons=presets.map((item,i)=>{
  const button=document.createElement('button');
  button.type='button';
  button.textContent='L'+i+' '+item.label;
  button.addEventListener('click',()=>change({...settings,level:i,strength:item.strength,effects:item.effects}));
  $('levels').append(button);
  return button;
});
const checkboxes=Object.entries(effects).map(([value,name])=>{
  const label=document.createElement('label'), input=document.createElement('input');
  input.type='checkbox';
  input.value=value;
  input.addEventListener('change',()=>change({...settings,effects:checkboxes.filter(el=>el.checked).map(el=>el.value)}));
  label.append(input,name);
  $('effects').append(label);
  return input;
});
function sync() {
  $('formula').textContent=materials[settings.material].formula;
  $('material').value=settings.material;
  $('renderer').value=settings.renderer;
  $('strength').value=settings.strength;
  $('strength-value').textContent=settings.strength.toFixed(2);
  levelButtons.forEach((button,i)=>button.setAttribute('aria-pressed',settings.level===i));
  checkboxes.forEach(el=>el.checked=settings.effects.includes(el.value));
  const transform=settings.effects.includes('displacement') || settings.renderer==='rough';
  $('candidate-name').textContent=renderers[settings.renderer]+' · '+(transform?'輪郭変位':'座標保持');
}
function paint(at) {
  const start=performance.now();
  active.draw(at);
  lastPaint=performance.now()-start;
  return lastPaint;
}
function frame(stamp) {
  if (!playing || !active) return;
  if (previousFrame!==undefined) time+=(stamp-previousFrame)/1000;
  previousFrame=stamp;
  paint(time);
  raf=requestAnimationFrame(frame);
}
function playback(next) {
  cancelAnimationFrame(raf);
  playing=Boolean(next && active);
  previousFrame=undefined;
  $('motion').textContent=playing?'一時停止':'再生';
  $('motion').setAttribute('aria-pressed',playing);
  if (playing) raf=requestAnimationFrame(frame);
}
function status() {
  $('status').textContent=(fallbackNote?fallbackNote+'　':'')+'初回表示処理 '+firstPaint.toFixed(1)+' ms（壁時計）';
}
async function change(value,reason='') {
  settings=validatedSettings(value);
  const own=settings;
  const epoch=++version;
  const wasPlaying=playing;
  playback(false);
  active?.dispose();
  base?.dispose();
  active=base=undefined;
  fallbackNote=reason;
  sync();
  candidate.setAttribute('aria-busy','true');
  $('save-image').disabled=$('motion').disabled=true;
  $('status').textContent='描画を準備中…';
  const started=performance.now();
  const points=samples(own.material);
  const left=document.createElement('div'), right=document.createElement('div');
  left.className=right.className='paint-slot';
  try {
    const baseline=await create2D(left,points,{...own,renderer:'canvas',level:0,effects:[]});
    const altered=stylize(points,own);
    const result=gpu.has(own.renderer)
      ? await (await import('./rendergpu.mjs')).createGPU(right,altered,own,()=>{
        if (epoch===version) void change({...own,renderer:'canvas'},'WebGLコンテキストが失われたためCanvas 2Dへ切り替えました。');
      })
      : await create2D(right,altered,own);
    if (epoch!==version) { baseline.dispose(); result.dispose(); return false; }
    base=baseline;
    active=result;
    reference.replaceChildren(left);
    candidate.replaceChildren(right);
    base.draw(0);
    paint(time);
    firstPaint=performance.now()-started;
    candidate.setAttribute('aria-busy','false');
    $('save-image').disabled=$('motion').disabled=false;
    playback(wasPlaying);
    status();
    return true;
  } catch(error) {
    if (epoch!==version) return false;
    if (gpu.has(own.renderer)) return change({...own,renderer:'canvas'},'WebGLの起動に失敗したためCanvas 2Dへ切り替えました。');
    candidate.setAttribute('aria-busy','false');
    $('status').textContent='描画できませんでした。別の方式を選べます。'+error.message;
    return false;
  }
}
function download(blob,name) {
  if (!blob) return;
  const url=URL.createObjectURL(blob), link=document.createElement('a');
  link.href=url; link.download=name; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('material').addEventListener('change',event=>{time=staticTime;void change({...settings,material:event.target.value});});
$('renderer').addEventListener('change',event=>void change({...settings,renderer:event.target.value}));
$('strength').addEventListener('input',event=>$('strength-value').textContent=Number(event.target.value).toFixed(2));
$('strength').addEventListener('change',event=>void change({...settings,strength:Number(event.target.value)}));
$('motion').addEventListener('click',()=>playback(!playing));
$('save-image').addEventListener('click',async ()=>{
  try { download(await active?.save(),'rendering-'+settings.material+'-'+settings.renderer+'.png'); }
  catch { $('status').textContent='画像の書き出しに失敗しました。'; }
});
$('save-settings').addEventListener('click',()=>download(new Blob([JSON.stringify(settings,null,2)],{type:'application/json'}),'rendering-lab.json'));
$('load-settings').addEventListener('change',async event=>{
  try {
    const file=event.target.files[0];
    if (!file) return;
    if (file.size>16384) throw new Error('設定ファイルは16 KiB以内にしてください。');
    await change(validatedSettings(JSON.parse(await file.text())));
  } catch(error) {
    $('status').textContent=error.message;
  } finally { event.target.value=''; }
});
$('reset').addEventListener('click',()=>{playback(false);time=staticTime;void change(defaults);});
reduced.addEventListener('change',()=>{ if (reduced.matches) playback(false); });
document.addEventListener('visibilitychange',()=>{if(document.hidden) playback(false);});
addEventListener('pagehide',event=>{
  playback(false);
  // The same document can resume from the browser's history cache.
  if (event.persisted) return;
  ++version;
  active?.dispose();
  base?.dispose();
});

const stills=import.meta.glob('./evidence/blender/*.png',{eager:true,query:'?url',import:'default'});
const titles={'cycles-gold':'Cycles · 金','eevee-gold':'Eevee · 金','cycles-silver':'Cycles · 銀',
  'cycles-glass':'Cycles · ガラス','cycles-paper':'Cycles · 和紙風','cycles-fog':'Cycles · Fog Glow',
  'cycles-streaks':'Cycles · Streaks','cycles-copper':'Cycles · 銅','cycles-emission':'Cycles · 発光材質'};
for (const [path,src] of Object.entries(stills)) {
  const id=path.split('/').at(-1).slice(0,-4);
  if (!titles[id]) continue;
  const figure=document.createElement('figure'), caption=document.createElement('figcaption'), img=new Image();
  caption.textContent=titles[id]; img.alt=titles[id]+'で描いた単位円'; img.src=src; img.loading='lazy';
  figure.append(img,caption); $('stills').append(figure);
}
$('rendered').hidden=!$('stills').children.length;

window.renderingLab={
  change,
  get state(){return structuredClone(settings);},
  get firstPaint(){return firstPaint;},
  capture:()=>active.save(),
  get lastPaint(){return lastPaint;},
  drawAt(at){playback(false);time=at;return paint(at);},
  async bench(ms){
    playback(false);
    const start=performance.now(), frames=[], submits=[];
    let previous;
    await new Promise((resolve,reject)=>{
      function tick(now){
        if (previous!==undefined) frames.push(now-previous);
        previous=now;
        try { submits.push(paint(Math.max(0,now-start)/1000)); }
        catch(error) { reject(error); return; }
        if (now-start<ms) requestAnimationFrame(tick);
        else resolve();
      }
      requestAnimationFrame(tick);
    });
    return {frames,submits,elapsed:performance.now()-start};
  },
};
await change(defaults);
