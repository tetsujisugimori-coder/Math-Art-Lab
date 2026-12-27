import assert from 'node:assert/strict';
import test from 'node:test';
import {evaluateFormula,compareCoordinates} from '../../research/formula-analysis/engine.js';
import {observeTime,measureDisplacement} from '../../research/formula-analysis/phase5-metrics.js';
import {certifyDisplacement,stationarySearch} from '../../research/formula-analysis/phase6-proof.js';
import {frameMatch,readRendering,validateScouter} from '../../research/formula-analysis/phase6-observation.js';
import {simplifyPolyline} from '../../research/formula-analysis/phase6-lod.js';
import {rasterDifference} from '../../research/formula-analysis/phase6-raster.js';
import {observeProperties} from '../../research/formula-analysis/phase5-properties.js';
import {phase6Works} from '../../research/formula-analysis/phase6-works.js';

const work={duration:1};
const formula=(y)=>({id:'curve',motion:[],domain:[0,1],params:{},elements:[{id:'line',geometry:{kind:'explicit',y,samples:128},style:{}}]});
const frame=(y)=>evaluateFormula(formula(y),0,work,{},false);

test('aliasing can hide a full amplitude; the phase certificate bounds the continuum',()=>{
  const base=frame(0), model=frame(['sin',['*',192*Math.PI,'x']]);
  assert.equal(compareCoordinates(base,model),undefined);
  assert.ok(measureDisplacement(base,model).maximum<1e-5);
  assert.ok(stationarySearch(base,model).maximum>0.999);
  const certificate=certifyDisplacement(base,model);
  assert.equal(certificate.state,'exact');
  assert.equal(certificate.maximum,1);
});

test('outward rounding encloses polynomial extrema, but a singular domain or unsupported case stays unproved',()=>{
  const zero=frame(0), hill=frame(['-',1,['^',['-', 'x',0.51],2]]);
  const cert=certifyDisplacement(zero,hill);
  assert.equal(cert.state,'enclosure');
  assert.ok(cert.minimum<=1 && cert.maximum>=1);
  assert.ok(cert.maximum-cert.minimum<0.01);
  const singular=certifyDisplacement(zero,frame(['/',1,['-', 'x',0.25]]));
  assert.equal(singular.state,'unproven');
  assert.match(singular.reason,/ゼロ/);
  assert.equal(certifyDisplacement(zero,frame(['case',['<','x',0.25],4,0])).state,'unproven');
  assert.equal(certifyDisplacement(zero,hill,0).state,'unproven');
});

test('interval reasons keep a complete result shape when edits differ or the range is empty',()=>{
  const read=(a,b,edit)=>observeTime(work,formula(['sin','t']),{},edit,a,b);
  for (const [a,b,edit,reason] of [[0,1,{hidden:true},/編集状態/],[0,0,{},/時間区間/]]) {
    const result=read(a,b,edit);
    assert.equal(result.status,'unobserved');
    assert.equal(result.cuts.length,0);
    assert.equal(result.changes.length,0);
    assert.match(result.reason,reason);
  }
});

const stamp={artwork:'work',model:'model-sha',generation:5,drawingTime:1,equationTime:0};
test('wrong time, generation and raster color do not pass as actual render observations',()=>{
  assert.equal(frameMatch(stamp,{...stamp,generation:4}),false);
  assert.equal(readRendering({stamp,renderer:'svg'},{...stamp,drawingTime:2}).valid,false);
  const rgba=[255,120,50,255];
  const raster={route:'webgl-svg',xy:[1,1],rgba,webgl:[240,120,50,255]};
  const read=readRendering({stamp,renderer:'webgl-svg',raster},stamp);
  assert.equal(read.pixelMatch,false);
  assert.equal(read.pixelError,15);
  assert.match(read.source,/中間SVG/);
  assert.equal(readRendering({stamp,renderer:'canvas-svg'},stamp).pixelMatch,undefined);
  assert.equal(readRendering({stamp,renderer:'svg'},stamp).source,'可視SVGパスの座標');
});

test('Scouter keeps different scopes and rejects stale and mismatched envelopes',()=>{
  const packet={version:'math-art-scouter/2',specification:'math-art-properties/1',sequence:9,frame:stamp,
    edition:{head:'a'.repeat(40),tree:'b'.repeat(40),distribution:'release-1'},observationTime:1,renderer:'svg',
    scope:{kind:'artwork',artworkId:'work',figureFormulaIds:['curve']},selection:{kind:'formula',formulaId:'curve',partId:'part'},
    presentation:{selectedVisible:true,detailed:false,condition:'art',assembly:'whole',viewBox:[0,0,10,10]},
    readings:[{scope:'artwork',formulaId:null,name:'span',value:1,unit:'px',route:'coordinates',status:'sampled'},
      {scope:'artwork',name:'pending',status:'unobserved'}]};
  assert.equal(validateScouter(packet,packet).readings.length,1);
  assert.equal(validateScouter(packet,packet,9).accepted,false);
  assert.equal(validateScouter({...packet,observationTime:2},packet).accepted,false);
  assert.equal(validateScouter({...packet,edition:{...packet.edition,tree:'c'.repeat(40)}},packet).accepted,false);
  assert.equal(validateScouter({...packet,selection:{...packet.selection,formulaId:'other'}},packet).accepted,false);
  assert.equal(validateScouter({...packet,selection:{...packet.selection,partId:'other'}},packet).accepted,false);
  assert.equal(validateScouter({...packet,scope:{...packet.scope,artworkId:'other'}},packet).accepted,false);
  assert.equal(validateScouter({...packet,scope:{...packet.scope,figureFormulaIds:['forged']}},packet).accepted,false);
  assert.equal(validateScouter({...packet,readings:[{...packet.readings[0],formulaId:'forged'}]},packet).readings.length,0);
  assert.equal(validateScouter({...packet,presentation:{...packet.presentation,selectedVisible:false}},packet).accepted,false);
});

test('LOD removes only bounded polyline detail; raster mismatch is reported',()=>{
  const points=[[0,0],[1,.1],[2,-.1],[3,10],[4,10]];
  const reduced=simplifyPolyline(points,.35);
  assert.deepEqual(reduced[0],points[0]);
  assert.deepEqual(reduced.at(-1),points.at(-1));
  assert.ok(reduced.length<points.length && reduced.includes(points[3]));
  assert.deepEqual(simplifyPolyline(points,0),points);
  assert.deepEqual(rasterDifference(new Uint8Array([10,20,0,255]),new Uint8Array([15,20,0,255])),
    {maximum:5,channels:1,ink:1});
});

test('new works report arrival and unit-sphere constraints from the live model',()=>{
  const [descent,navigation]=phase6Works;
  const readings=observeProperties(descent,{},3).observations;
  assert.ok(readings.find(({name})=>name.startsWith('直線 −')).value>0);
  assert.ok(readings.filter(({name})=>name.endsWith('の差')&&!name.startsWith('直線 −'))
    .every(({status})=>status==='tolerance'));
  assert.equal(observeProperties(navigation,{},3).observations.find(({name})=>name.includes('球半径')).status,'tolerance');
});
