import assert from 'node:assert/strict';
import { test } from 'node:test';
import { geometry, project, SEGMENTS, shapes, TAU } from '../geometry.mjs';
import { availableEffects, presets, settingsFor, validate } from '../presets.mjs';
import { transfers } from '../transfers.mjs';
import { createPrimeDataset } from '../../../src/prime-constellation.ts';
import { constructBezier, loomPresets } from '../../../src/bezier-loom.ts';
import { bloomPresets, buildBloom, tangent } from '../../../src/apollonian-bloom.ts';
import { invertCircle, invertPoint } from '../../../src/circle-inversion.ts';

const almost = (a,b,tol=2e-8)=>assert(Math.abs(a-b) <= tol,`${a} differs from ${b}`);

test('geometry preserves all 721 source samples and the common screen scale',()=>{
  for (const id of ['circle','line','rose','lissajous','spiral']) {
    const model=geometry(id);
    const [p]=model.paths;
    assert.equal(p.length,721);
    assert(p.flat().every(Number.isFinite));
    const screen=project(model).paths[0];
    p.forEach(([x,y],i)=>{
      almost(x,(screen[i][0]-320)/222,4e-16);
      almost(y,(320-screen[i][1])/222,4e-16);
      if (id==='circle') almost(x*x+y*y,1,5e-16);
      if (id==='line') almost(y,.45*x,1e-15);
      if (id==='rose') almost(Math.hypot(x,y),Math.abs(Math.cos(3*TAU*i/SEGMENTS)),4e-15);
      if (id==='lissajous') { almost(x,Math.cos(3*TAU*i/SEGMENTS),1e-14); almost(y,Math.sin(2*TAU*i/SEGMENTS),1e-14); }
      if (id==='spiral') almost(Math.hypot(x,y),i/SEGMENTS,4e-16);
    });
  }
});

test('transfers match the source work math through all variants',()=>{
  for (const [i,key] of Object.keys(bloomPresets).entries()) {
    const original=buildBloom(bloomPresets[key].seed,2).circles;
    const replacement=transfers.bloom.models[i].paths;
    assert.equal(original.length,replacement.length);
    assert(tangent(original[0],original[1]));
    original.forEach(({x,y,radius},j)=>replacement[j].forEach(([a,b])=>almost(Math.hypot(a-x,b-y),radius)));
  }
  const primes=createPrimeDataset(529).primes;
  for (const model of transfers.sky.models) assert.deepEqual(model.points.flatMap((p,i)=>p[2]?[i+1]:[]),primes);
  for (const [i,points] of Object.values(loomPresets).entries()) {
    transfers.loom.models[i].paths[1].forEach(([x,y],j)=>{
      const {point}=constructBezier(points,j/360);
      almost(x,2*point.x-1); almost(y,1-2*point.y);
    });
  }
  for (const [i,distance] of [1.30,1.62].entries()) {
    const expected=invertCircle(distance,.43);
    const [,source,image]=transfers.mirror.models[i].paths;
    source.forEach(([x,y],j)=>{
      const q=invertPoint({x:x*1.65+.55,y:y*1.65});
      const [a,b]=image[j];
      almost(a*1.65+.55,q.x,5e-8); almost(b*1.65,q.y,5e-8);
      almost(Math.hypot(a*1.65+.55-expected.center,b*1.65),expected.radius);
    });
  }
});

test('all current preset and shape pairs serialize through the versioned contract',()=>{
  for(const id of Object.keys(presets)) for (const shape of Object.keys(shapes)) {
    const s=settingsFor(id,shape);
    assert.deepEqual(validate(JSON.parse(JSON.stringify(s))),s);
    const stack = [[shape==='sky'?'glow':'trail',.7],['vignette',0]];
    assert.deepEqual(validate({...s,stack}).stack,stack);
  }
});

test('point-only material excludes curve effects from both its choices and settings',()=>{
  const s=settingsFor('cosmic','sky');
  assert.deepEqual(Object.keys(availableEffects(s.shape)),['glow','rays','vignette']);
  for (const id of ['particles','trail','aberration']) assert.throws(()=>validate({...s,stack:[[id,.8]]}),/素材/);
});

test('invalid, unsupported and abusive configuration values are rejected',()=>{
  const s=settingsFor();
  for (const bad of [null,[],{version:1},...[
    {version:0},{presetVersion:2},{shape:'__proto__'},{renderer:'constructor'},{strength:Infinity},{strength:-1},
    {strength:'1'},{light:'url(example)'},{variant:1},{variant:-1},{background:''},{stack:'glow'},
    {stack:[['glow',NaN]]},{stack:[['glow',1],['glow',0]]},{stack:[['shadow',.9]]},
    {stack:[['glow',1,3]]},{stack:[null]},
  ].map(patch=>({...s,...patch}))]) assert.throws(()=>validate(bad));
});
