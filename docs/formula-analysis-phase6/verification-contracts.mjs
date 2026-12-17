import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [source,output] = process.argv.slice(2);
if (!source || !output) throw new Error('Pass the frozen module directory and a fresh output file.');
const report = {at:new Date().toISOString(),source,gitBlobs:{},cases:[]};
const load = async (name) => {
  const path = resolve(source,name);
  const bytes = await readFile(path);
  report.gitBlobs[name] = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  return import(pathToFileURL(path));
};
const {certifyDisplacement,stationarySearch} = await load('phase6-proof.js');
const {validateScouter,readRendering} = await load('phase6-observation.js');
const {simplifyPolyline} = await load('phase6-lod.js');
const check = (name,body) => {
  try { report.cases.push({name,status:'PASS',observed:body()}); }
  catch (error) { report.cases.push({name,status:'FAIL',error:error.stack}); process.exitCode=1; }
};

const identity = [1,0,0,1,0,0];
const frame = (y,domain=[0,1]) => ({domain,local:identity,parent:identity,variables:{},
  elements:[{id:'line',geometry:{kind:'explicit',y},local:identity}]});

check('Closed form recovers a numerically aliased sinusoid; interval bounds enclose the true quadratic maximum',() => {
  const wave = frame(['*',3,['sin',['*',192*Math.PI,'x']]]);
  const exact = certifyDisplacement(frame(0),wave);
  assert.deepEqual([exact.state,exact.minimum,exact.maximum],['exact',3,3]);
  const grid = Math.max(...Array.from({length:193},(_,i) => Math.abs(3*Math.sin(Math.PI*i))));
  assert.ok(grid<1e-10);
  const stationary = stationarySearch(frame(0),wave);
  assert.ok(stationary.maximum<=3+1e-10);
  const parabola = certifyDisplacement(frame(0,[-2,1]),frame(['*','x','x'],[-2,1]));
  assert.equal(parabola.state,'enclosure');
  assert.ok(parabola.minimum<=4 && parabola.maximum>=4 && 4-parabola.minimum<.1 && parabola.maximum-4<1e-11);
  return {grid,exact,stationary,parabola,parabolaMaximumByEndpoint:4};
});

check('Unsupported, singular, disjoint and transformed domains remain unproven',() => {
  const invalid = [certifyDisplacement(frame(0),frame(['case',['<','x',.5],0,1])),
    certifyDisplacement(frame(0),frame(['/',1,['-','x',.5]])),
    certifyDisplacement(frame(0,[0,1]),frame('x',[2,3])),
    certifyDisplacement(frame(0),{...frame('x'),parent:[1,0,0,1,0,1]})];
  assert.ok(invalid.every(({state,reason}) => state==='unproven' && reason));
  return invalid;
});

const stamp = {artwork:'cat',model:'m',generation:3,drawingTime:1.776,equationTime:1.776};
check('Canvas and WebGL point readback distinguish valid, stale and unmatched frames',() => {
  const raster = {route:'webgl-svg',xy:[0,1],rgba:[94,97,174,255],webgl:[95,96,176,255]};
  const good = readRendering({stamp,renderer:'webgl-svg',raster},stamp);
  assert.deepEqual([good.valid,good.pixelMatch,good.pixelError],[true,true,2]);
  const shifted = readRendering({stamp,renderer:'webgl-svg',raster:{...raster,webgl:[95,96,177,255]}},stamp);
  assert.deepEqual([shifted.valid,shifted.pixelMatch,shifted.pixelError],[true,false,3]);
  const wrongCanvas = readRendering({stamp,renderer:'canvas-svg',raster},stamp);
  assert.equal(wrongCanvas.raster,undefined);
  const stale = [readRendering({stamp:{...stamp,drawingTime:1.7},renderer:'svg'},stamp),
    readRendering({stamp:{...stamp,generation:2},renderer:'svg'},stamp)];
  assert.ok(stale.every((value) => !value.valid));
  return {good,shifted,wrongCanvas,stale};
});

const packet = {version:'math-art-scouter/2',specification:'math-art-properties/1',
  edition:{head:'a'.repeat(40),tree:'b'.repeat(40),distribution:'test'}, sequence:2,frame:stamp,observationTime:stamp.equationTime,
  renderer:'svg',scope:{kind:'formula',artworkId:'cat',figureFormulaIds:['eye']},selection:{kind:'formula',formulaId:'eye',partId:'face'},
  presentation:{condition:'art',assembly:'whole',selectedVisible:true,detailed:true,graph:false,dpr:1,viewBox:[0,0,100,100]},
  readings:[{scope:'formula',formulaId:'eye',name:'height',status:'sampled',value:1,unit:'unit',route:'model-coordinates'}]};

check('Scouter rejects unknown edition, stale state, rendering-condition and target identity mismatches',() => {
  const good = validateScouter(packet,packet,1);
  assert.equal(good.accepted,true);
  assert.equal(good.readings.length,1);
  const tests = {
    wrongEdition:(p) => {p.edition.head='c'.repeat(40);},
    differentTime:(p) => {p.frame.equationTime+=1;},
    wrongGeneration:(p) => {p.frame.generation--;},
    differentVisibility:(p) => {p.presentation.selectedVisible=false;},
    partialAssembly:(p) => {p.presentation.assembly='2/9';},
    differentDpr:(p) => {p.presentation.dpr=2;},
    missingDpr:(p) => {delete p.presentation.dpr;},
    differentView:(p) => {p.presentation.viewBox[0]=1;},
    differentScopeArtwork:(p) => {p.scope.artworkId='frog';},
    differentFigure:(p) => {p.scope.figureFormulaIds=['other'];},
    differentPart:(p) => {p.selection.partId='tail';},
    differentReading:(p) => {p.readings[0].formulaId='tail';},
  };
  const observed={};
  for (const [key,modify] of Object.entries(tests)) {
    const changed=structuredClone(packet);
    modify(changed);
    observed[key]=validateScouter(changed,packet,1);
  }
  const badIdentity = ['differentScopeArtwork','differentFigure','differentPart'];
  for (const key of Object.keys(observed).filter((key) => key!=='differentReading')) {
    assert.equal(observed[key].accepted,false, key+(badIdentity.includes(key)?' target scope':' frame or renderer'));
  }
  assert.ok(!observed.differentReading.accepted || observed.differentReading.readings.length===0);
  const duplicate = validateScouter(packet,packet,2);
  assert.equal(duplicate.accepted,false);
  return {good,duplicate,observed};
});

check('Display simplification preserves the endpoints and original vertices stay within tolerance',() => {
  const points = Array.from({length:401},(_,i) => [i/10,7*Math.sin(i/36)+Math.cos(i/2)*.03]);
  const tolerance = .35;
  const output = simplifyPolyline(points,tolerance);
  assert.deepEqual(output[0],points[0]);
  assert.deepEqual(output.at(-1),points.at(-1));
  assert.ok(output.length<points.length/2);
  const separation = (point,a,b) => {
    const dx=b[0]-a[0],dy=b[1]-a[1];
    const share=Math.min(1,Math.max(0,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/(dx*dx+dy*dy)));
    return Math.hypot(point[0]-a[0]-dx*share,point[1]-a[1]-dy*share);
  };
  const maximum = Math.max(...points.map((point) => Math.min(...output.slice(1).map((b,i) => separation(point,output[i],b)))));
  assert.ok(maximum<=tolerance+1e-12);
  return {sourceCount:points.length,displayCount:output.length,tolerance,maximum};
});

await writeFile(output,JSON.stringify(report,null,2),{flag:'wx'});
console.log(JSON.stringify(report.cases.map(({name,status,error}) => ({name,status,error}))));
