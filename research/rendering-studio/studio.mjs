import { SIZE, geometry, project, shapes } from './geometry.mjs';
import { transfers } from './transfers.mjs';
import { availableEffects, backdrops, effects, engines, lights, presets, settingsFor, validate } from './presets.mjs';
import { base, canvas, decorate, dot, paintPlate, wash } from './paint.mjs';
import { gpu, vector } from './adapters.mjs';

const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const refs = Object.fromEntries(['shape','variant','renderer','preset','strength','background','light'].map(id=>[id,$(id)]));
const options = (el, map) => el.replaceChildren(...Object.entries(map).map(([id,name])=>new Option(name,id)));
options(refs.shape,Object.fromEntries(Object.entries(shapes).map(([key,[name]])=>[key,name])));
options(refs.renderer,engines);
options(refs.preset,Object.fromEntries(Object.entries(presets).map(([key,{label}])=>[key,label])));
options(refs.background,backdrops);
options(refs.light,lights);

const works = [
  ['ink','circle','墨の環','単位円と筆圧'], ['silk','lissajous','夜の織り目','リサージュ曲線と金糸'],
  ['gold','rose','三弁金工','バラ曲線と鏡面反射'], ['glass','lissajous','光の窓','リサージュ曲線と彩硝子'],
  ['gold','bloom','接円の宝冠','020の隔離研究版'], ['cosmic','sky','素数の夜','021の隔離研究版'],
  ['silk','loom','金糸の弧','022の隔離研究版'], ['glass','mirror','硝子の鏡','023の隔離研究版'],
];
const baseline = canvas(), plate = canvas(), output = canvas(), backdrop = canvas();
const host = $('art');
$('base').append(baseline);
let s = settingsFor(), model, motionTrack, artGpu, svgText = '', actual = '', playing = false, started = 0, time = 0, raf = 0;
let lastFrame = 0, appliedShape = '', gpuFailure = '', closed = false, exported = 0;
let hasReducedPreference = false;
$('reduce').checked = reduced.matches;

function notify(message) { $('status').textContent = message; }

function release() {
  if (!artGpu) return;
  artGpu.dispose();
  artGpu = undefined;
  host.dataset.gpuReleased = String(+(host.dataset.gpuReleased ?? 0)+1);
}

function setAdapter() {
  if (s.renderer !== 'webgl') release();
  if (s.renderer === 'webgl' && !artGpu && !gpuFailure) {
    try {
      artGpu = gpu(() => {
        gpuFailure = 'WebGLが停止しました。Canvas 2Dへ切り替えました。';
        release();
        setAdapter();
        draw();
      });
    } catch {
      gpuFailure = 'WebGLを開始できません。Canvas 2Dへ切り替えました。';
    }
  }
  actual = artGpu ? 'webgl' : s.renderer === 'svg' ? 'svg' : 'canvas';
  if (actual !== 'svg') host.replaceChildren(artGpu?.el ?? output);
  $('actual').textContent = engines[actual];
  $('svg').hidden = actual !== 'svg';
  host.dataset.renderer = actual;
  if (gpuFailure && s.renderer === 'webgl') notify(gpuFailure);
}

function draw() {
  if (closed) return;
  const t = time;
  const glint = t > 0 && s.strength > 0 && motionTrack.length
    ? motionTrack[Math.floor((t*.18%1)*(motionTrack.length-1))] : null;
  if (actual === 'svg') {
    svgText = vector(model,s,t,glint);
    host.innerHTML = svgText;
  } else {
    const ctx = output.getContext('2d');
    ctx.drawImage(plate,0,0);
    decorate(ctx,model,s,t);
    if (glint) {
      const [x,y] = glint;
      const radius = s.shape === 'sky' ? 7 : 14;
      const halo = ctx.createRadialGradient(x,y,0,x,y,radius);
      const ink = s.preset === 'ink';
      halo.addColorStop(0,ink ? '#30261d99' : '#fff0babd');
      halo.addColorStop(1,'#00000000');
      dot(ctx,x,y,radius,halo);
    }
    artGpu?.draw(output,s,t);
  }
  host.dataset.frames = String(+(host.dataset.frames ?? 0)+1);
}

function update(repaint = true) {
  if (closed) return;
  const key = `${s.shape}/${s.variant}`;
  if (key !== appliedShape) {
    model = project(geometry(s.shape,s.variant));
    motionTrack = model.paths.at(-1) ?? model.points.filter(point=>point[2]);
    base(baseline.getContext('2d'),model);
    appliedShape = key;
  }
  if (repaint) {
    if (s.renderer !== 'svg') paintPlate(plate.getContext('2d'),model,s);
    setAdapter();
    if (artGpu && s.preset === 'glass') wash(backdrop.getContext('2d'),s);
    artGpu?.prepare(backdrop,model,s);
  }
  draw();
  const [name,formula] = shapes[s.shape];
  $('formula-title').textContent = name;
  $('formula').textContent = formula;
  $('base').setAttribute('aria-label',`${name}の基準表示`);
  host.setAttribute('aria-label',`${name}の${presets[s.preset].label}による演出`);
  $('material-note').textContent = presets[s.preset].material;
  $('strength-value').value = Number(s.strength).toFixed(2);
}

function sync() {
  const info = transfers[s.shape];
  $('variant-label').hidden = !info;
  $('transfer-note').hidden = !info;
  $('transfer-note').textContent = info?.note ?? '';
  options(refs.variant,info?.variants ?? []);
  const effect = $('effect'), previous = effect.value;
  const supported = availableEffects(s.shape);
  options(effect,supported);
  if (Object.hasOwn(supported,previous)) effect.value = previous;
  Object.entries(refs).forEach(([id,el])=>{ el.value = s[id]; });
  stackUI(); update();
}

function stackUI(focus) {
  const list = $('stack');
  list.replaceChildren(...s.stack.map(([id,value],index)=>{
    const item = document.createElement('li');
    item.className = 'layer';
    item.innerHTML = `<label><span>${effects[id]}</span><input type="range" min="0" max="1.5" step=".01" value="${value}"></label><button type="button" title="上へ">↑</button><button type="button" title="下へ">↓</button><button type="button" title="取り除く">×</button>`;
    const [range,up,down,remove] = item.querySelectorAll('input,button');
    [up,down,remove].forEach((el,i)=>el.setAttribute('aria-label',`${effects[id]}を${['上へ','下へ','取り除く'][i]}`));
    range.addEventListener('input',()=>{ s.stack[index][1] = +range.value; update(false); });
    up.disabled = index===0; down.disabled = index===s.stack.length-1;
    for (const [el,delta] of [[up,-1],[down,1]]) el.addEventListener('click',()=>{
      const next = index+delta;
      [s.stack[index],s.stack[next]] = [s.stack[next],s.stack[index]];
      stackUI(next); update(false);
    });
    remove.addEventListener('click',()=>{s.stack.splice(index,1); stackUI(Math.min(index,s.stack.length-1)); update(false);});
    return item;
  }));
  if (focus !== undefined) (list.children[focus]?.querySelector('input') ?? $('effect')).focus();
}

const launch = (shape,preset,renderer='canvas') => {
  s = {...settingsFor(preset,shape),renderer};
  gpuFailure = '';
  time = 0;
  if (playing) started = performance.now();
  notify(''); sync();
};

const requested = new URLSearchParams(location.search);
if (Object.hasOwn(shapes,requested.get('shape')) && Object.hasOwn(presets,requested.get('preset'))) {
  const renderer = requested.get('renderer');
  s = {...settingsFor(requested.get('preset'),requested.get('shape')),renderer: Object.hasOwn(engines,renderer) ? renderer : 'canvas'};
}
for (const [id,el] of Object.entries(refs)) el.addEventListener(id === 'strength' ? 'input' : 'change',()=>{
  notify('');
  if (id === 'preset') {
    s = {...settingsFor(el.value,s.shape),variant:s.variant,renderer:s.renderer};
  } else {
    s[id] = id === 'strength' || id === 'variant' ? +el.value : el.value;
  }
  if (id === 'shape') {
    s.variant = 0;
    const supported = availableEffects(s.shape);
    const removed = s.stack.filter(([effect])=>!Object.hasOwn(supported,effect));
    s.stack = s.stack.filter(([effect])=>Object.hasOwn(supported,effect));
    if (removed.length) notify(`この素材で使えない効果を外しました。${removed.map(([effect])=>effects[effect]).join('・')}`);
  }
  if (id === 'renderer') gpuFailure = '';
  if (id === 'shape' || id === 'preset') sync(); else update();
});
for (const [button,solo] of [['solo',true],['add',false]]) $(button).addEventListener('click',()=>{
  const id = $('effect').value;
  if (solo) s.stack = [[id,.8]];
  else if (!s.stack.some(([name])=>id===name)) s.stack.push([id,.8]);
  stackUI(); update(false);
});

function tick(now) {
  if (!playing || document.hidden) return;
  if (now-lastFrame >= (actual === 'svg' ? 32 : 15)) {
    lastFrame = now;
    time = (now-started)/1000;
    draw();
  }
  raf = requestAnimationFrame(tick);
}
function stop() {
  cancelAnimationFrame(raf);
  playing = false;
  $('play').setAttribute('aria-pressed','false');
  $('play').textContent = '再生';
}
function limitMotion() {
  if ($('reduce').checked) stop();
  $('play').disabled = $('reduce').checked;
}
$('play').addEventListener('click',()=>{
  if (playing) stop();
  else {
    playing = true;
    started = performance.now()-time*1000;
    $('play').setAttribute('aria-pressed','true');
    $('play').textContent = '停止';
    raf = requestAnimationFrame(tick);
  }
});
$('reduce').addEventListener('change',()=>{ hasReducedPreference = true; limitMotion(); });
reduced.addEventListener('change',()=>{ if (!hasReducedPreference) { $('reduce').checked = reduced.matches; limitMotion(); } });
document.addEventListener('visibilitychange',()=>{ if (document.hidden) stop(); });
addEventListener('pagehide',e=>{ stop(); if (!e.persisted) { closed = true; release(); } });
addEventListener('pageshow',e=>{ host.dataset.persisted = String(e.persisted); if (e.persisted) { closed = false; update(); } });

export function save(blob,filename) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href; a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(href),3000);
}

function exportImage() {
  if (actual !== 'svg') {
    const copy = canvas();
    copy.getContext('2d').drawImage(artGpu?.el ?? output,0,0);
    return Promise.resolve(copy);
  }
  const url = URL.createObjectURL(new Blob([svgText],{type:'image/svg+xml;charset=utf-8'}));
  return new Promise((resolve,reject)=>{
    const image = new Image();
    image.onload = () => {
      const dest = canvas(); dest.getContext('2d').drawImage(image,0,0,SIZE,SIZE);
      URL.revokeObjectURL(url); resolve(dest);
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('SVGの画像変換が失敗しました。')); };
    image.src = url;
  });
}
$('png').addEventListener('click',async()=>{
  const name = `${s.shape}-${s.preset}.png`;
  try {
    const image = await exportImage();
    image.toBlob(blob=>{ if (blob) { save(blob,name); host.dataset.exports = String(++exported); notify('PNGを作成しました。'); } else notify('PNGを作成できませんでした。'); });
  } catch (error) { notify(error.message); }
});
$('svg').addEventListener('click',()=>save(new Blob([svgText],{type:'image/svg+xml;charset=utf-8'}),`${s.shape}-${s.preset}.svg`));
$('save').addEventListener('click',()=>save(new Blob([JSON.stringify(s,null,2)],{type:'application/json'}),'studio-settings.json'));
$('load').addEventListener('change',async e=>{
  const [file] = e.target.files;
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 16384) throw new Error('設定ファイルは16 KiB以内です。');
    s = validate(JSON.parse(await file.text()));
    gpuFailure = ''; time = 0; stop(); sync();
    notify(gpuFailure || '設定を読み込みました。');
  } catch (error) { notify(`読込み失敗 — ${error.message}`); }
});

for (const [preset,shape,title,desc] of works) {
  const card = document.createElement('article');
  card.className = 'work';
  card.innerHTML = `<a href="media/${shape}-${preset}.png"><img loading="lazy" width="640" height="640" src="media/${shape}-${preset}.png" alt="${title}の静止画"></a><h3>《${title}》</h3><p>${desc}</p><a class="work-link" href="?shape=${shape}&amp;preset=${preset}#compare">研究版を開く</a>`;
  card.querySelector('.work-link').addEventListener('click',event=>{
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); launch(shape,preset); $('compare').scrollIntoView(); refs.shape.focus({preventScroll:true});
  });
  $('works').append(card);
}

sync();
limitMotion();
performance.mark('studio-first-draw');
