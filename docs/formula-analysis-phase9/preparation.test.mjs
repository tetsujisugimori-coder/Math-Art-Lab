import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluate, evaluateFormula} from '../../research/formula-analysis/engine.js';
import {phase9Artworks} from '../../research/formula-analysis/phase9-artworks.js';

test('prepared work identifiers and formula identifiers are unique', () => {
  assert.equal(new Set(phase9Artworks.map(w => w.id)).size, 2);
  for (const work of phase9Artworks) {
    assert.equal(new Set(work.formulas.map(f => f.id)).size, work.formulas.length);
    assert.ok(work.formulas.every(f => f.sourceReference.endsWith('phase9-artworks.js')));
  }
});

test('every prepared element generates finite points and closed ellipses', () => {
  for (const work of phase9Artworks) for (const time of [0,work.duration/2,work.duration]) {
    for (const formula of work.formulas) {
      const frame=evaluateFormula(formula,time,work);
      for (const element of frame.elements) {
        assert.ok(element.points.length>0, element.id);
        assert.ok(element.points.flat().every(Number.isFinite), element.id);
        if (element.geometry.kind==='ellipse') {
          const first=element.points[0], last=element.points.at(-1);
          assert.ok(Math.hypot(first[0]-last[0],first[1]-last[1])<1e-9,element.id);
        }
      }
    }
  }
});

test('parabola actual expressions match focus and directrix distances', () => {
  const work = phase9Artworks.find(w => w.id === 'directrix-lantern');
  const curve = work.formulas.find(f => f.id.endsWith('-curve')).elements[0].geometry;
  const motion = work.formulas.find(f => f.id.endsWith('-measure')).parameterExpressions;
  for (const p of [55,68,85]) for (let i=0;i<=100;i++) {
    const phase=i/100, u=-200*Math.cos(2*Math.PI*phase), vars={u,focus:p,phase};
    const x=evaluate(curve.x,vars), y=evaluate(curve.y,vars);
    assert.ok(Math.abs(Math.hypot(x-380,y-(314-p))-Math.abs(y-(314+p)))<1e-10);
    assert.ok(Math.abs(evaluate(motion.px,vars)-x)<1e-10);
    assert.ok(Math.abs(evaluate(motion.py,vars)-y)<1e-10);
  }
});

test('spiral actual expressions preserve the one-turn radius ratio', () => {
  const work = phase9Artworks.find(w => w.id === 'spiral-tide');
  const curve = work.formulas.find(f => f.id.endsWith('-spiral')).elements[0].geometry;
  const motion = work.formulas.find(f => f.id.endsWith('-traveler')).parameterExpressions;
  const point = (u,a,b) => [evaluate(curve.x,{u,scale:a,growth:b}),evaluate(curve.y,{u,scale:a,growth:b})];
  for (const a of [15,20,24]) for (const b of [.08,.12,.14]) for (let i=0;i<=64;i++) {
    const u=2*Math.PI*i/64, q=point(u,a,b), r=point(u+2*Math.PI,a,b);
    assert.ok(Math.abs(Math.hypot(r[0]-380,r[1]-235)/Math.hypot(q[0]-380,q[1]-235)-Math.exp(2*Math.PI*b))<1e-12);
    const phase=i/128, vars={scale:a,growth:b,phase};
    const movingPoint=point(2*Math.PI*(1-Math.cos(2*Math.PI*phase)),a,b);
    assert.ok(Math.abs(evaluate(motion.px,vars)-movingPoint[0])<1e-10);
    assert.ok(Math.abs(evaluate(motion.py,vars)-movingPoint[1])<1e-10);
    assert.ok(r[0]>=0 && r[0]<=760 && r[1]>=0 && r[1]<=470);
  }
});
