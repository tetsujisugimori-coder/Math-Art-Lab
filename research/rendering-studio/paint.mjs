import { SIZE, TAU, randomStream } from './geometry.mjs';
import { presets } from './presets.mjs';

export function canvas() {
  const image = document.createElement('canvas');
  image.width = image.height = SIZE;
  image.setAttribute('aria-hidden','true');
  return image;
}

export function dot(ctx,x,y,r,color) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

export function path(ctx,points,start = 0,end = points.length-1) {
  ctx.beginPath();
  ctx.moveTo(...points[start]);
  for (let i=start+1;i<=end;i++) ctx.lineTo(...points[i]);
}

export function stroke(ctx, points, color, width, start, end) {
  path(ctx,points,start,end);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

const seeds = { ink: 27059, silk: 15013, gold: 65147, glass: 57059, cosmic: 4177 };
const center = SIZE/2;
const pale = s => s.background === 'pale' || (s.preset === 'ink' && s.background === 'original');
const focal = (s,time = 0) => s.light === 'left' ? [135,145] : s.light === 'right' ? [495,484] : [244+65*Math.sin(time*.65),184];

export function wash(ctx,s) {
  const [x,y] = focal(s);
  const colors = presets[s.preset].colors;
  const rg = ctx.createRadialGradient(x,y,25,x,y,560);
  rg.addColorStop(0,pale(s) ? '#fff3d7' : colors[0]);
  rg.addColorStop(1,pale(s) ? '#d7c39e' : '#080d0e');
  ctx.fillStyle = s.background === 'obsidian' ? '#141819' : rg;
  ctx.fillRect(0,0,SIZE,SIZE);
  const rng = randomStream(seeds[s.preset]);
  ctx.lineWidth = .65;
  for (let i=0;i<15000;i++) {
    const x = rng()*SIZE, y = rng()*SIZE;
    ctx.strokeStyle = rng() > .58 ? '#ffffff16' : '#42332019';
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+rng()*5,y+rng()*1.7-1);
    ctx.stroke();
  }
  if (s.preset === 'silk') {
    for (let y=0;y<SIZE;y+=4) for (let x=0;x<SIZE;x+=6) {
      ctx.fillStyle = (x/6+y/4)%2 ? '#8cab9329' : '#020a0980';
      ctx.fillRect(x,y,4,1);
      ctx.fillRect(x+1,y+1,1,2);
    }
  }
  if (s.preset === 'glass') {
    for (let i=0;i<12;i++) {
      const angle = i*TAU/12;
      const grad = ctx.createLinearGradient(center,center,center+480*Math.cos(angle),center+480*Math.sin(angle));
      grad.addColorStop(0,'#28878b12');
      grad.addColorStop(1,['#167d863c','#20549838','#f2954c32','#7f498944'][i%4]);
      ctx.beginPath();
      ctx.moveTo(center,center);
      ctx.arc(center,center,535,angle,angle+TAU/12);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#11191d74';
      ctx.stroke();
    }
  }
  if (s.preset === 'cosmic') {
    for (const [x,y,r,c] of [[240,330,210,'#5546a43c'],[430,250,175,'#32567e60'],[195,475,145,'#663f8340']]) {
      const haze = ctx.createRadialGradient(x,y,0,x,y,r);
      haze.addColorStop(0,c);
      haze.addColorStop(1,'#00000000');
      ctx.fillStyle = haze;
      ctx.fillRect(0,0,SIZE,SIZE);
    }
  }
  ctx.strokeStyle = pale(s) ? '#59482840' : '#eadbb33b';
  ctx.lineWidth = 1;
  ctx.strokeRect(22.5,22.5,595,595);
  for (const x of [22.5,617.5]) for (const y of [22.5,617.5]) {
    dot(ctx,x,y,2.6,pale(s) ? '#786947' : '#ddc48a');
  }
}

export function base(ctx,model) {
  ctx.fillStyle = '#f1eee5';
  ctx.fillRect(0,0,SIZE,SIZE);
  ctx.strokeStyle = '#dbd7ca';
  ctx.lineWidth = 1;
  for (let i=54;i<SIZE-45;i+=38) {
    ctx.beginPath(); ctx.moveTo(i+.5,54); ctx.lineTo(i+.5,586); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(54,i+.5); ctx.lineTo(586,i+.5); ctx.stroke();
  }
  stroke(ctx,[[54,320],[586,320]],'#a39e90',1);
  stroke(ctx,[[320,54],[320,586]],'#a39e90',1);
  model.paths.forEach((points,i) => stroke(ctx,points,i === 0 ? '#333630' : ['#333630','#806f51','#354e68'][i%3],2.15));
  model.points.forEach(([x,y,kind]) => dot(ctx,x,y,kind ? 3 : 1.15,kind ? '#333630' : '#a39e90'));
}

function ink(ctx,points,power) {
  const rng = randomStream(27059);
  for (let i=0;i<points.length-1;i+=4) {
    const until = Math.min(i+5,points.length-1);
    const [x,y] = points[i];
    const pressure = .41 + .59*(.5+.5*Math.sin(i*.022+.65))**1.7;
    const width = 1.15+power*(4+18*pressure);
    stroke(ctx,points,'#49312416',width+2+7*power,i,until);
    stroke(ctx,points,`rgba(44,35,23,${.23+.5*pressure})`,width,i,until);
    stroke(ctx,points,`rgba(18,21,17,${.35+.4*pressure})`,width*.51,i,until);
    for (let j=0;j<5;j++) {
      const radius = .43+rng()*1.4;
      dot(ctx,x+(rng()-.5)*width*1.4,y+(rng()-.5)*width*1.4,radius,'#382a1d34');
    }
    if (pressure < .55) {
      const [p,q] = points[until];
      stroke(ctx,[[x+1,y+1],[p+1,q+1]],'#edd9ac76',.8);
    }
  }
}

function embroidery(ctx,points,power) {
  const width = 2+12*power;
  stroke(ctx,points,'#040808',width+4);
  stroke(ctx,points,'#874728',width+1);
  stroke(ctx,points,'#cca160',width*.62);
  for (let i=1;i<points.length-1;i+=2) {
    const [x,y] = points[i];
    const [a,b] = points[i+1];
    const len = Math.hypot(a-x,b-y);
    if (len < 1e-5) continue;
    const u = (a-x)/len, v = (b-y)/len;
    const left = [x+width*(.12*u-.45*v),y+width*(.12*v+.45*u)];
    const right = [x+width*(-.12*u+.45*v),y+width*(-.12*v-.45*u)];
    const sheen = Math.abs(u*.6-v*.8);
    stroke(ctx,[left,right],sheen > .6 ? '#f9dfa1' : '#b07842',.85);
    stroke(ctx,[left,[(left[0]+right[0])/2,(left[1]+right[1])/2]],'#fff0b285',.48);
  }
}

function metal(ctx,points,s,power) {
  const [lx,ly] = focal(s);
  const width = 2+18*power;
  const reflect = ctx.createLinearGradient(lx-200,ly,lx+280,ly+290);
  for (const [i,c] of [[0,'#5c2916'],[.21,'#ac6e37'],[.37,'#fff3c8'],[.41,'#fffceb'],[.49,'#b3732c'],[.56,'#623014'],[.69,'#d5a34c'],[.77,'#ffd987'],[1,'#9e5a28']]) reflect.addColorStop(i,c);
  ctx.save();
  ctx.shadowColor = '#070301'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 7;
  stroke(ctx,points,'#30180c',width+3);
  ctx.restore();
  stroke(ctx,points,'#9b642d',width+1);
  stroke(ctx,points,reflect,width*.86);
  for (let i=1;i<points.length-1;i+=2) {
    const [x,y] = points[i], [a,b] = points[i+1];
    const d = Math.hypot(a-x,b-y);
    if (d < 1e-5) continue;
    const dx = (b-y)/d, dy = (x-a)/d;
    const side = (dx*(lx-x)+dy*(ly-y)) > 0 ? 1 : -1;
    const offset = side*width*.29;
    stroke(ctx,[[x+dx*offset,y+dy*offset],[a+dx*offset,b+dy*offset]],'#fff5c8ad',1.05);
  }
}

function crystal(ctx,points,power) {
  const width = 2+16*power;
  const grad = ctx.createLinearGradient(105,100,540,520);
  for (const [i,c] of [[0,'#70cbc2'],[.26,'#bcffef'],[.42,'#316cb5'],[.54,'#a489e3'],[.7,'#8ac8ed'],[.8,'#fbe3a5'],[1,'#72d2bf']]) grad.addColorStop(i,c);
  stroke(ctx,points,'#0a1823',width+5);
  stroke(ctx,points,grad,width);
  stroke(ctx,points,'#14283e78',width*.65);
  stroke(ctx,points,'#ccf4fc74',Math.max(.85,width*.1));
  for (let i=0;i<points.length-7;i+=8) {
    const [x,y] = points[i], [a,b] = points[i+6];
    if (Math.hypot(a-x,b-y) > width*2) continue;
    stroke(ctx,[[x,y-2],[a,b-2]],i%32===0 ? '#fff4c5b0' : '#dcfff1a0',1);
  }
}

export function paintPlate(ctx, model, s) {
  wash(ctx,s);
  ctx.lineCap = ctx.lineJoin = 'round';
  const render = {ink, silk:embroidery, gold:(c,p,v)=>metal(c,p,s,v), glass:crystal,
    cosmic:(c,p,v)=>stroke(c,p,'#bbdffa',1+v*2)}[s.preset];
  model.paths.forEach((points,i) => {
    const guide = (s.shape === 'loom' || s.shape === 'mirror') && i === 0;
    if (guide || s.strength === 0) {
      ctx.setLineDash(guide ? [5,5] : []);
      stroke(ctx,points,pale(s) ? '#665a44' : '#a3babb',1.2);
      ctx.setLineDash([]);
    } else render(ctx,points,s.shape === 'bloom' ? s.strength*.52 : s.strength);
  });
  model.points.forEach(([x,y,kind],i) => {
    const fill = pale(s) ? '#403a33' : ['#bde8f7','#ffdcac','#e4ddff'][i%3];
    if (kind && s.preset === 'cosmic') {
      const star = ctx.createRadialGradient(x,y,.3,x,y,5.5);
      star.addColorStop(0,fill); star.addColorStop(1,'#00000000');
      dot(ctx,x,y,5.5,star);
    }
    dot(ctx,x,y,kind ? 2.5 : .9,kind ? fill : pale(s) ? '#746a58' : '#b2b8d35c');
  });
}

export function decorate(ctx, model, s, time) {
  for (const [id,v] of s.stack) {
    if (!v) continue;
    const curve = model.paths.at(-1);
    const head = curve ? Math.floor((time*.14%1)*(curve.length-1)) : 0;
    const [x,y] = curve?.[head] ?? model.points.find(p=>p[2]) ?? [center,center];
    ctx.save();
    ctx.globalAlpha = Math.min(1,v*.75);
    ctx.globalCompositeOperation = 'screen';
    if (id === 'glow') {
      ctx.shadowColor = '#78c8ed'; ctx.shadowBlur = 6+24*v;
      if (curve) stroke(ctx,curve,'#82bfe040',Math.max(1,3*v));
      else model.points.forEach(([a,b,kind]) => { if (kind) dot(ctx,a,b,1+v,'#9beaff'); });
    }
    if (curve && id === 'particles') {
      const rng = randomStream(8439);
      for (let i=0;i<54;i++) {
        const [a,b] = curve[(head+Math.floor(rng()*curve.length))%curve.length];
        dot(ctx,a+(rng()-.5)*27*v,b+(rng()-.5)*27*v,.5+rng()*1.4,'#f5d5a7ae');
      }
    }
    if (curve && id === 'trail') for (let i=0;i<7;i++) {
      const [a,b] = curve[(head-i*8+curve.length*2)%curve.length];
      dot(ctx,a,b,Math.max(1,(7-i)*v),`rgba(237,191,103,${(7-i)/8})`);
    }
    if (curve && id === 'aberration') for (const [n,c] of [[-1,'#cf326a65'],[1,'#3fbbeb65']]) {
      ctx.translate(n*4*v,0); stroke(ctx,curve,c,2); ctx.translate(-n*4*v,0);
    }
    if (id === 'rays') {
      stroke(ctx,[[x-25*v,y],[x+25*v,y]],'#ffeac8b0',1);
      stroke(ctx,[[x,y-13*v],[x,y+13*v]],'#fff7e0ae',1);
    }
    if (id === 'vignette') {
      ctx.globalCompositeOperation = 'source-over';
      const fade = ctx.createRadialGradient(center,center,125,center,center,445);
      fade.addColorStop(0,'#00000000'); fade.addColorStop(1,'#08080bbc');
      ctx.fillStyle = fade; ctx.fillRect(0,0,SIZE,SIZE);
    }
    ctx.restore();
  }
}
