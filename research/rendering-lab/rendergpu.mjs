import * as T from 'three';
import { SIZE, SCALE, pixel } from './geometry.mjs';
import { group, ink, weight, has, stageCanvas, setupCanvas, imageFrom } from './render2d.mjs';

function ribbon(points,s) {
  const positions = [], colors = [];
  const normal = new T.Vector2();
  const a=new T.Color('#ffedb1'), b=new T.Color('#a65025');
  const uniform=new T.Color(ink(s));
  const radius=weight(s)/(2*SCALE);
  for (let i=0;i<points.length-1;i++) {
    const [x,y]=points[i], [u,v]=points[i+1];
    normal.set(y-v,u-x).normalize().multiplyScalar(radius);
    const nx=normal.x, ny=normal.y;
    const first=[x+nx,y+ny,0], second=[x-nx,y-ny,0], third=[u+nx,v+ny,0], fourth=[u-nx,v-ny,0];
    positions.push(...first,...second,...third,...second,...fourth,...third);
    const color = has(s,'gradient') ? a.clone().lerp(b,Math.min(1,Math.abs(x-y+.6)/2)) : uniform;
    for(let k=0;k<6;k++) colors.push(color.r,color.g,color.b);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geometry;
}

export async function createGPU(parent,points,s,onLoss) {
  const stack=group(parent);
  const underlay=setupCanvas();
  const canvas=setupCanvas();
  stack.append(underlay,canvas);
  let backend;
  if (s.renderer==='pixi' || s.renderer==='filters') backend=await pixi(canvas,points,s);
  else backend=await three(canvas,points,s);
  const loss = event => { event.preventDefault(); onLoss(); };
  canvas.addEventListener('webglcontextlost',loss);
  const translated=points.map(pixel);
  return {
    draw(time) {
      stageCanvas(underlay,points,s,time,false,translated);
      backend.draw(time);
    },
    save:()=>imageFrom(stack,underlay,canvas),
    dispose() {
      canvas.removeEventListener('webglcontextlost',loss);
      backend.dispose();
    },
  };
}

async function three(canvas,points,s) {
  const resources=[];
  let renderer;
  try {
    renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(SIZE,SIZE,false);
    if (s.renderer==='bloom') renderer.toneMapping=T.ACESFilmicToneMapping;
    const scene = new T.Scene();
    const bound=SIZE/(2*SCALE);
    const camera=new T.OrthographicCamera(-bound,bound,bound,-bound,.1,10);
    camera.position.z=3;
    const geometry=ribbon(points,s);
    const material=s.renderer==='shader' ? new T.ShaderMaterial({
      vertexColors:true,
      uniforms:{grain:{value:s.strength*.33}},
      vertexShader:`varying vec3 vInk;
        void main(){ vInk=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader:`uniform float grain; varying vec3 vInk;
        void main(){ vec2 p=gl_FragCoord.xy; float g=fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);
        float band=0.58+0.42*cos(p.x*0.09+p.y*0.052);
        gl_FragColor=vec4(vInk*(1.1+band*0.6)+grain*g,1.0);
        #include <colorspace_fragment>
        }`,
    }) : new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
    if (s.renderer==='shader') material.side=T.DoubleSide;
    scene.add(new T.Mesh(geometry,material));
    resources.push(geometry,material);
    const bead=new T.Mesh(new T.CircleGeometry(.04,20),new T.MeshBasicMaterial({color:'#ffdc92',toneMapped:false}));
    bead.position.z=.02;
    bead.visible=s.renderer==='afterimage';
    resources.push(bead.geometry,bead.material);
    scene.add(bead);
    let composer;
    if (s.renderer==='post') {
      const P=await import('postprocessing');
      composer=new P.EffectComposer(renderer);
      const renderPass=new P.RenderPass(scene,camera);
      const effect=new P.BloomEffect({ intensity:s.strength*1.6,luminanceThreshold:.08,luminanceSmoothing:.15,mipmapBlur:true });
      composer.addPass(renderPass);
      composer.addPass(new P.EffectPass(camera,effect));
      resources.push(composer);
    }
    if (s.renderer==='bloom' || s.renderer==='afterimage') {
      const [{EffectComposer},{RenderPass},{OutputPass}]=await Promise.all([
        import('three/addons/postprocessing/EffectComposer.js'),
        import('three/addons/postprocessing/RenderPass.js'),
        import('three/addons/postprocessing/OutputPass.js'),
      ]);
      composer=new EffectComposer(renderer);
      resources.push(composer);
      const pass=new RenderPass(scene,camera);
      composer.addPass(pass);
      if (s.renderer==='bloom') {
        const {UnrealBloomPass}=await import('three/addons/postprocessing/UnrealBloomPass.js');
        const bloom=new UnrealBloomPass(new T.Vector2(SIZE,SIZE),1.25*s.strength,.55,.13);
        composer.addPass(bloom);
        resources.push(bloom);
      } else {
        const {AfterimagePass}=await import('three/addons/postprocessing/AfterimagePass.js');
        const afterimage=new AfterimagePass(Math.min(.96,.48+.23*s.strength));
        composer.addPass(afterimage);
        resources.push(afterimage);
      }
      const output=new OutputPass();
      composer.addPass(output);
      resources.push(output);
    }
    const draw=time=>{
      const [x,y]=points[Math.floor(Math.max(0,time)*.26*(points.length-1))%(points.length-1)];
      bead.position.set(x,y,.02);
      if (composer) composer.render(1/60);
      else renderer.render(scene,camera);
    };
    return {draw,dispose() { resources.reverse().forEach(r=>r.dispose()); const gl=renderer.getContext(); renderer.dispose(); if (!gl.isContextLost()) renderer.forceContextLoss(); }};
  } catch(error) {
    resources.reverse().forEach(r=>r.dispose());
    renderer?.dispose();
    if (renderer && !renderer.getContext().isContextLost()) renderer.forceContextLoss();
    throw error;
  }
}

async function pixi(canvas,points,s) {
  const {Application,Graphics,NoiseFilter}=await import('pixi.js');
  const app=new Application();
  try {
    await app.init({canvas,width:SIZE,height:SIZE,backgroundAlpha:0,antialias:true,preserveDrawingBuffer:true,
      preference:'webgl',autoStart:false,sharedTicker:false});
    const line=new Graphics();
    const coordinates=points.map(pixel);
    line.moveTo(...coordinates[0]);
    coordinates.slice(1).forEach(point=>line.lineTo(...point));
    line.stroke({width:weight(s),color:ink(s),cap:'round',join:'round'});
    const filterList=[];
    if (s.renderer==='filters') {
      const {AdvancedBloomFilter,RGBSplitFilter}=await import('pixi-filters');
      filterList.push(new AdvancedBloomFilter({threshold:.22,bloomScale:s.strength*1.2,blur:4*s.strength,brightness:1}));
      if (has(s,'aberration')) filterList.push(new RGBSplitFilter({red:[2,-1],green:[0,0],blue:[-2,1]}));
      if (has(s,'paper')) filterList.push(new NoiseFilter({noise:.14,seed:.618}));
      line.filters=filterList;
    }
    app.stage.addChild(line);
    return {
      draw:()=>app.render(),
      dispose() {
        line.filters=null;
        filterList.forEach(filter=>filter.destroy());
        const gl=app.renderer.gl, extension=gl.getExtension('WEBGL_lose_context');
        app.destroy({removeView:false},{children:true,texture:true,textureSource:true,context:true});
        if (!gl.isContextLost()) extension?.loseContext();
      },
    };
  } catch(error) {
    if (app.renderer) app.destroy({removeView:false},{children:true,context:true});
    throw error;
  }
}
