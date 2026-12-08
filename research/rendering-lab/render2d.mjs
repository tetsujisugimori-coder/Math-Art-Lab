import { SIZE, TAU, pixel, presets, randomStream } from './geometry.mjs';

const NS = 'http://www.w3.org/2000/svg';
const translate = points => points.map(pixel);
export const bg = '#14171b';
const shade = ['#ffedb1','#dc9845','#8b4623','#fde9bc'];
export function color(s) { return s.level === 0 ? '#d8d5cc' : '#edb968'; }
export function weight(s) { return presets[s.level].width; }
export function background(s) { return s.effects.includes('paper') && s.level < 4 ? '#f0e6ce' : bg; }
export function ink(s) { return background(s) === bg ? color(s) : '#643b23'; }
export function has(s, effect) { return s.strength > 0 && s.effects.includes(effect); }
export function setupCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  canvas.setAttribute('aria-hidden','true');
  return canvas;
}
function path(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i=1;i<points.length;i++) ctx.lineTo(...points[i]);
}
function paintBackground(ctx,s) {
  ctx.fillStyle = background(s);
  ctx.fillRect(0,0,SIZE,SIZE);
  if (has(s,'vignette')) {
    const light = ctx.createRadialGradient(170,120,0,240,240,320);
    light.addColorStop(0,'#322929');
    light.addColorStop(1,'#07090f');
    ctx.globalAlpha = Math.min(1,s.strength * .8);
    ctx.fillStyle = light;
    ctx.fillRect(0,0,SIZE,SIZE);
    ctx.globalAlpha = 1;
  }
  if (has(s,'paper')) {
    const rng = randomStream();
    for (let i=0;i<2100;i++) {
      ctx.fillStyle = rng()<.5 ? '#190c0626' : '#fff4c832';
      ctx.fillRect(rng()*SIZE,rng()*SIZE,1+rng()*3,1);
    }
  }
}
function marks(points,time,s) {
  const rng = randomStream();
  const n=points.length-1;
  const index = i => (i+n*2)%n;
  const head = index(Math.floor(time*0.16*n));
  const particles = [];
  if (has(s,'particles')) {
    const count = s.level===4 ? 260 : 85;
    for (let i=0;i<count;i++) {
      const angle = rng()*TAU;
      const offset = rng() ** 1.8 * (s.level===4 ? 67 : 20)*s.strength;
      const [x,y] = points[index(head+Math.floor(rng()*n))];
      particles.push([x+Math.cos(angle)*offset,y+Math.sin(angle)*offset,.4+rng()*1.8,.2+rng()*.55]);
    }
  }
  const echoes = has(s,'echo') ? Array.from({length:s.level===4?8:4},(_,i)=>points[index(head-(i+1)*12)]) : [];
  const beams = has(s,'streaks') ? [points[head],points[index(head+Math.floor(n*.44))]] : [];
  return {particles,echoes,beams};
}
export function stageCanvas(canvas, points, s, time, stroke=true, translated) {
  const pts = translated ?? translate(points);
  const ctx = canvas.getContext('2d');
  ctx.save();
  paintBackground(ctx,s);
  ctx.lineCap = ctx.lineJoin = 'round';
  const alpha = Math.min(1,s.strength);
  if (has(s,'aberration')) {
    ctx.globalCompositeOperation = 'screen';
    for (const [shift,c] of [[-4,'#c74470'],[4,'#48aadc']]) {
      ctx.save();
      ctx.translate(shift*s.strength,0);
      path(ctx,pts);
      ctx.strokeStyle = c;
      ctx.lineWidth = weight(s);
      ctx.globalAlpha = .62 * alpha;
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha=1;
    ctx.globalCompositeOperation='source-over';
  }
  path(ctx,pts);
  if (has(s,'blur') || has(s,'glow')) {
    ctx.save();
    ctx.globalCompositeOperation='screen';
    ctx.strokeStyle = has(s,'blur') ? '#ca4876' : '#de8c3b';
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = (has(s,'blur') ? 42 : 16)*s.strength;
    ctx.lineWidth = weight(s)*(has(s,'blur') ? 3.8 : 1);
    ctx.globalAlpha = alpha*(has(s,'blur') ? .4 : .58);
    ctx.stroke();
    ctx.restore();
  }
  if (stroke) {
    ctx.strokeStyle = ink(s);
    if (has(s,'gradient')) {
      const gradient=ctx.createLinearGradient(80,360,360,85);
      shade.forEach((col,i)=>gradient.addColorStop(i/3,col));
      ctx.strokeStyle=gradient;
    }
    ctx.lineWidth=weight(s);
    ctx.stroke();
  }
  const {particles, echoes, beams} = marks(pts,time,s);
  ctx.fillStyle='#ffe5a2';
  particles.forEach(([x,y,r,a])=>{
    ctx.globalAlpha=a*alpha;
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  });
  echoes.forEach(([x,y],i)=>{
    ctx.globalAlpha=alpha*.55/(i+1);
    ctx.beginPath();ctx.arc(x,y,4+i*.8,0,TAU);ctx.fill();
  });
  beams.forEach(([x,y])=>{
    ctx.globalAlpha=alpha;
    const bloom=ctx.createRadialGradient(x,y,0,x,y,27+14*s.strength);
    bloom.addColorStop(0,'#fff8cf');
    bloom.addColorStop(.16,'#efab517f');
    bloom.addColorStop(1,'#d7752200');
    ctx.fillStyle=bloom;
    ctx.fillRect(x-55,y-55,110,110);
    ctx.strokeStyle='#ffdaa380';ctx.lineWidth=1;
    ctx.beginPath();
    ctx.moveTo(x-32*s.strength,y);ctx.lineTo(x+32*s.strength,y);
    ctx.moveTo(x,y-15*s.strength);ctx.lineTo(x,y+15*s.strength);ctx.stroke();
  });
  ctx.restore();
}
function vector(tag,attr={}) {
  const node=document.createElementNS(NS,tag);
  for (const [key,v] of Object.entries(attr)) node.setAttribute(key,v);
  return node;
}
function svg(pathPoints,s) {
  const root=vector('svg',{viewBox:'0 0 480 480','aria-hidden':true,width:SIZE,height:SIZE});
  // The SVG owns the contour; dark or paper background is provided by the shared layer.
  const d=pathPoints.map(([x,y],i)=>[i?'L':'M',x,y].join(' ')).join(' ');
  const defs=vector('defs');
  const ramp=vector('linearGradient',{id:'research-svg-ink',gradientUnits:'userSpaceOnUse',x1:80,y1:360,x2:360,y2:85});
  shade.forEach((col,i)=>ramp.append(vector('stop',{offset:i/3,'stop-color':col})));
  defs.append(ramp);
  root.append(defs,vector('path',{d,fill:'none',stroke:has(s,'gradient')?'url(#research-svg-ink)':ink(s),
    'stroke-width':weight(s),'stroke-linecap':'round','stroke-linejoin':'round'}));
  return root;
}
export async function imageFrom(root, layer, overlay) {
  const out=setupCanvas(), ctx=out.getContext('2d');
  ctx.drawImage(layer,0,0);
  if (overlay?.tagName.toLowerCase()==='svg') {
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(overlay)],{type:'image/svg+xml'}));
    try {
      const image=new Image();
      image.src=url;
      await image.decode();
      ctx.drawImage(image,0,0);
    } finally { URL.revokeObjectURL(url); }
  } else if (overlay) ctx.drawImage(overlay,0,0,SIZE,SIZE);
  return new Promise(resolve=>out.toBlob(resolve,'image/png'));
}
export function group(parent) {
  const stack=document.createElement('div');
  stack.className='paint-stack';
  parent.replaceChildren(stack);
  return stack;
}

export async function create2D(parent,points,s) {
  const translated=translate(points);
  const stack=group(parent), layer=setupCanvas();
  stack.append(layer);
  let overlay, dispose=()=>{};
  switch(s.renderer) {
    case 'svg':
      overlay=svg(translated,s);
      break;
    case 'p5': {
      const {default:P5}=await import('p5');
      const p5Host=document.createElement('div');
      p5Host.className='paint-vendor';
      stack.append(p5Host);
      let instance;
      await new Promise((resolve,reject)=>{
        instance=new P5(p=>{
          p.setup=()=>{
            try {
              p.pixelDensity(1);
              overlay=p.createCanvas(SIZE,SIZE).elt;
              p.noLoop();
              p.clear();
              p.noFill();
              p.stroke(ink(s));
              p.strokeWeight(weight(s));
              p.beginShape();
              for (const [x,y] of translated) p.vertex(x,y);
              p.endShape();
              resolve();
            } catch(error) { reject(error); }
          };
        },p5Host);
      }).catch(error=>{ instance?.remove(); throw error; });
      dispose=()=>instance.remove();
      break;
    }
    case 'paper': {
      const {default:paper}=await import('paper');
      overlay=setupCanvas();
      const scope=new paper.PaperScope();
      scope.setup(overlay);
      const contour=new scope.Path({ segments:translated, strokeColor:new scope.Color(ink(s)), strokeWidth:weight(s), strokeCap:'round', strokeJoin:'round' });
      if (has(s,'gradient')) contour.strokeColor=new scope.Color({
        gradient:{stops:shade.map(col=>new scope.Color(col))},origin:new scope.Point(80,360),destination:new scope.Point(360,85),
      });
      scope.view.update();
      dispose=()=>scope.remove();
      break;
    }
    case 'rough': {
      const {default:rough}=await import('roughjs');
      overlay=setupCanvas();
      rough.canvas(overlay).linearPath(translated,{
        seed:71031,stroke:ink(s),strokeWidth:weight(s),roughness:0.7*s.strength,
        disableMultiStroke:s.level===0,
      });
      break;
    }
  }
  if (overlay && s.renderer!=='p5') stack.append(overlay);
  return {
    draw(time) { stageCanvas(layer,points,s,time,!overlay,translated); },
    save:()=>imageFrom(stack,layer,overlay),
    dispose,
  };
}
