import { SIZE } from './geometry.mjs';
import { presets } from './presets.mjs';
import { canvas, stroke } from './paint.mjs';

const vertex = `attribute vec2 position;
varying vec2 uv;
void main(){uv=vec2(position.x*.5+.5,.5-position.y*.5);gl_Position=vec4(position,0.,1.);}`;
const fragment = `precision mediump float;
varying vec2 uv;
uniform sampler2D plate, backdrop, mask;
uniform float power, time;
void main(){
  vec4 art=texture2D(plate,uv);
  float lens=texture2D(mask,uv).r*power;
  vec2 offset=.014*vec2(sin(uv.y*23.+time*.55),cos(uv.x*19.-time*.4));
  vec3 refracted=vec3(texture2D(backdrop,uv+offset*1.13).r,
                      texture2D(backdrop,uv+offset).g,texture2D(backdrop,uv+offset*.86).b);
  vec3 lit=mix(art.rgb,refracted*.82+art.rgb*.3,clamp(lens*.55,0.,.85));
  gl_FragColor=vec4(lit,1.);
}`;

export function gpu(onLost) {
  const el = canvas();
  const gl = el.getContext('webgl',{alpha:false,preserveDrawingBuffer:true,antialias:false});
  if (!gl) throw new Error('WebGL コンテキストを初期化できません。');
  const program = gl.createProgram();
  const shaders = [];
  const drop = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  try {
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      shaders.push(shader);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  } catch (error) {
    shaders.forEach(s=>gl.deleteShader(s)); gl.deleteProgram(program); drop();
    throw error;
  }
  shaders.forEach(s=>gl.deleteShader(s));
  gl.useProgram(program);
  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program,'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const textures = ['plate','backdrop','mask'].map((name,i) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    for (const [param,value] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
                                [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) {
      gl.texParameteri(gl.TEXTURE_2D,param,value);
    }
    gl.uniform1i(gl.getUniformLocation(program,name),i);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
    return texture;
  });
  function upload(unit, image) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,textures[unit]);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  }
  const uPower = gl.getUniformLocation(program,'power'), uTime = gl.getUniformLocation(program,'time');
  const lost = e => { e.preventDefault(); onLost(); };
  el.addEventListener('webglcontextlost',lost);
  let glass = false, isDisposed = false;
  return {
    el,
    prepare(background,model,s) {
      glass = s.preset === 'glass' && s.strength > 0;
      if (glass) {
        const mask = canvas(), ctx = mask.getContext('2d');
        ctx.fillStyle = '#000'; ctx.fillRect(0,0,SIZE,SIZE);
        model.paths.forEach((p,i)=>{ if (s.shape !== 'mirror' || i !== 0) stroke(ctx,p,'#fff',4+12*s.strength); });
        upload(1,background); upload(2,mask);
      }
    },
    draw(image,s,time) {
      if (gl.isContextLost()) return;
      upload(0,image);
      gl.uniform1f(uPower,glass ? s.strength : 0);
      gl.uniform1f(uTime,time);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    },
    dispose() {
      if (isDisposed) return;
      isDisposed = true;
      el.removeEventListener('webglcontextlost',lost);
      textures.forEach(t=>gl.deleteTexture(t));
      gl.deleteBuffer(vertices); gl.deleteProgram(program); drop();
    },
  };
}

const d = points => points.map(([x,y],i) => `${i?'L':'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');
const trace = (points,color,width,attrs='') => `<path d="${d(points)}" fill="none" stroke="${color}" stroke-width="${width}" ${attrs}/>`;
const disc = (x,y,r,color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;

export function vector(model,s,time,glint) {
  const [bg,ink,shade] = presets[s.preset].colors;
  const color = s.background === 'pale' ? '#eee4ce' : s.background === 'obsidian' ? '#151b1b' : bg;
  const light = s.light === 'right' ? '83%' : s.light === 'left' ? '20%' : '38%';
  const lightHeight = s.light === 'right' ? '79%' : s.light === 'left' ? '23%' : '29%';
  const glintColor = s.preset === 'ink' ? '#30261d' : '#fff0ba';
  const grad = s.preset === 'glass' ? ['#54bac3','#defef3','#6167b0','#ffc481','#70ccb9'] : [shade,ink,'#fff2bc',shade,ink];
  const width = 1.5+12*s.strength;
  const grain = s.preset === 'silk' ? '<path d="M0 1h5m-3 2v3M4 4h4" stroke="#b9d2bd" stroke-opacity=".25"/>'
    : '<path d="M1 2l3-.5M4 6l3 .4" stroke="#a48d70" stroke-opacity=".20"/>';
  const defs = `<defs><linearGradient id="metal" x1="${light}" y1="0" x2="99%" y2="100%">${grad.map((c,i)=>`<stop offset="${i/4}" stop-color="${c}"/>`).join('')}</linearGradient>
    <pattern id="grain" patternUnits="userSpaceOnUse" width="8" height="8">${grain}</pattern>
    <filter id="soft" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="4"/></filter>
    <radialGradient id="shade"><stop offset=".3" stop-color="#07111b" stop-opacity="0"/><stop offset="1" stop-color="#07111b" stop-opacity=".8"/></radialGradient>
    <radialGradient id="studio-light-wash" cx="${light}" cy="${lightHeight}" r="70%"><stop offset="0" stop-color="#fff1ce" stop-opacity=".18"/><stop offset="1" stop-color="#fff1ce" stop-opacity="0"/></radialGradient>
    <radialGradient id="glint"><stop offset="0" stop-color="${glintColor}" stop-opacity=".72"/><stop offset="1" stop-color="${glintColor}" stop-opacity="0"/></radialGradient></defs>`;
  let shapes = '';
  model.paths.forEach((points,i) => {
    if (((s.shape === 'loom' || s.shape === 'mirror') && i === 0) || s.strength === 0) {
      shapes += trace(points,'#998971',1.5,'stroke-dasharray="5 5"');
    } else if (s.preset === 'ink') {
      shapes += trace(points,'#5d422e',width*1.22,'opacity=".42" filter="url(#soft)"');
      for (let j=0;j<points.length-1;j+=10) {
        const press = .45+.55*(.5+.5*Math.sin(j*.022));
        shapes += trace(points.slice(j,j+11),ink,width*press,'opacity=".82"');
      }
    } else {
      const w = s.shape === 'bloom' ? width*.6 : width;
      shapes += trace(points,shade,w+2) + trace(points,'url(#metal)',w);
      if (s.preset === 'silk') shapes += trace(points,'#fff0bb',w*.76,'stroke-dasharray="1 3" opacity=".7"');
      if (s.preset === 'glass') shapes += trace(points,'#102237',w*.57,'opacity=".52"') + trace(points,'#e4ffff',1,'opacity=".72"');
    }
  });
  model.points.forEach(([x,y,k])=>{ shapes += disc(x,y,k?2.8:1,k?ink:'#8d9aa278'); });
  const curve = model.paths.at(-1);
  const idx = curve ? Math.floor(time*.14%1*(curve.length-1)) : 0;
  const [x,y] = curve?.[idx] ?? model.points.find(p=>p[2]) ?? [320,320];
  for (const [id,v] of s.stack) {
    if (!v) continue;
    const opacity = `opacity="${Math.min(.8,v*.55)}"`;
    if (id === 'vignette') shapes += `<rect width="640" height="640" fill="url(#shade)" ${opacity}/>`;
    if (id === 'rays') shapes += trace([[x-25*v,y],[x+25*v,y]],'#fff7e0',1,opacity)+trace([[x,y-15*v],[x,y+15*v]],'#fff7e0',1,opacity);
    if (id === 'glow') shapes += curve ? trace(curve,'#a2e8ff',5+v*8,`${opacity} filter="url(#soft)"`) : disc(x,y,4+v*9,'#a2e8ff44');
    if (curve && id === 'aberration') shapes += trace(curve,'#db4e76',1.5,`${opacity} transform="translate(${4*v})"`)+trace(curve,'#59b1e7',1.5,`${opacity} transform="translate(${-4*v})"`);
    if (curve && id === 'trail') for (let i=0;i<7;i++) shapes += disc(...curve[(idx-i*8+curve.length*2)%curve.length],Math.max(1,(7-i)*v),'#f4c48587');
    if (curve && id === 'particles') for (let i=0;i<45;i++) {
      const [a,b] = curve[(idx+i*31)%curve.length];
      shapes += disc(a+Math.sin(i*5)*13*v,b+Math.cos(i*3)*13*v,.7+i%4*.3,'#e5cf9d91');
    }
  }
  if (glint) shapes += disc(glint[0],glint[1],s.shape==='sky'?7:14,'url(#glint)');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="640" height="640" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">${defs}<rect width="640" height="640" fill="${color}"/><rect width="640" height="640" fill="url(#studio-light-wash)"/><rect width="640" height="640" fill="url(#grain)"/><rect x="22.5" y="22.5" width="595" height="595" fill="none" stroke="#a9976b" stroke-opacity=".5"/>${shapes}</svg>`;
}
