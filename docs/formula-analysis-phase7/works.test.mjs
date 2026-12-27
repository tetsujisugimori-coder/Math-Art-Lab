import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, evaluateFormula, validateEdit } from '../../research/formula-analysis/engine.js';
import { phase7Artworks } from '../../research/formula-analysis/phase7-artworks.js';

const [tower, sail] = phase7Artworks;
const select = (work, suffix) => work.formulas.find(({ id }) => id === `${work.id}-${suffix}`);
const near = (actual, expected, tolerance = 2e-8) => assert.ok(Math.abs(actual - expected) <= tolerance,
  `Observed ${actual}, expected ${expected}, tolerance ${tolerance}`);
const nearPoint = (actual, expected) => actual.forEach((value, index) => near(value, expected[index]));
const dot = (a, b) => a.reduce((n, value, index) => n + value * b[index], 0);
const difference = (a, b) => a.map((value, index) => value - b[index]);

// Independently recover each generator from its cylindrical rim endpoints, and
// rotate the resulting endpoint vectors through a fixed orthonormal screen basis.
function cylinders(theta, sign, radius, height) {
  return [-1.34, 1.34].map((v) => {
    const angle = theta + Math.atan(sign * v);
    const rimRadius = radius * Math.hypot(1, v);
    return [rimRadius * Math.cos(angle), rimRadius * Math.sin(angle), height * v];
  });
}

function oracleView([x, y, z], azimuth) {
  const screenRight = [Math.cos(azimuth), -Math.sin(azimuth), 0];
  const screenDown = [Math.sin(.28) * Math.sin(azimuth), Math.sin(.28) * Math.cos(azimuth), -Math.cos(.28)];
  return [380 + dot(screenRight, [x, y, z]), 235 + dot(screenDown, [x, y, z])];
}

test('all 52 rendered generators match independent cylindrical endpoints and lie on the quadric', () => {
  for (const params of [{ waist: 90, verticalScale: 92, viewSwing: .52 }, { waist: 106, verticalScale: 78, viewSwing: 1.1 }]) {
    for (const time of [0, 2.5, 5.78, 10]) {
      const azimuth = -.56 + params.viewSwing * Math.sin(2 * Math.PI * time / 10);
      for (const [sign, family] of [[1, 'A'], [-1, 'B']]) for (let i = 0; i < 26; i++) {
        const theta = 2 * Math.PI * (i + (sign < 0 ? .5 : 0)) / 26;
        const [a, b] = cylinders(theta, sign, params.waist, params.verticalScale);
        const points = evaluateFormula(select(tower, `family-${family}-${i + 1}`), time, tower, { params }).elements[0].points;
        nearPoint(points[0], oracleView(a, azimuth));
        nearPoint(points[1], oracleView(b, azimuth));
        for (const s of [.04, .25, .5, .92]) {
          const [x, y, z] = a.map((v, index) => (1 - s) * v + s * b[index]);
          near((x ** 2 + y ** 2) / params.waist ** 2 - z ** 2 / params.verticalScale ** 2, 1);
        }
      }
    }
  }
});

test('the two selected lines meet at the witness from an independent linear solve', () => {
  const [a0, a1] = cylinders(.33, 1, 90, 92);
  const [b0, b1] = cylinders(1.47, -1, 90, 92);
  const dx = a1[0] - a0[0] - (b1[0] - b0[0]);
  const s = (b0[0] - a0[0]) / dx;
  assert.ok(s > 0 && s < 1);
  const r = a0.map((v, i) => v + s * (a1[i] - v));
  nearPoint(r, b0.map((v, i) => v + s * (b1[i] - v)));
  for (const time of [0, 2.5, 7.5, 10]) {
    const expected = oracleView(r, -.56 + .52 * Math.sin(2 * Math.PI * time / 10));
    const { effective } = evaluateFormula(select(tower, 'witness'), time, tower);
    nearPoint([effective.worldX,effective.worldY,effective.worldZ], r);
    nearPoint([effective.markerX,effective.markerY], expected);
    for (const name of ['line-a', 'line-b']) {
      const [from, to] = evaluateFormula(select(tower, name), time, tower).elements[0].points;
      const x = difference(expected, from);
      const d = difference(to, from);
      near(x[0] * d[1] - x[1] * d[0], 0, 2e-7);
      assert.ok(dot(x, d) > 0 && dot(x, d) < dot(d, d));
    }
  }
});

const pixelToGrid = ([x, y]) => [(x - 351) / 22, (y - 260) / 22];
const nextEdges = (points) => points.map((a, i) => [a, points[(i+1)%points.length]]);
const determinant = ([x, y], [u, v]) => x*v-y*u;

// Enumerate the fixed lattice with a winding number instead of the production
// ray-crossing parity predicate. The sail is simple but is not convex.
function fixedGridCounts(points) {
  let inside = 0;
  let boundary = 0;
  const edges = nextEdges(points);
  for (let x = -20; x <= 20; x++) for (let y = -10; y <= 10; y++) {
    let winding = 0;
    let touching = false;
    for (const [a,b] of edges) {
      const p = [x,y];
      const signed = determinant(difference(b,a),difference(p,a));
      if (signed === 0 && dot(difference(p,a),difference(p,b)) <= 0) { touching = true; break; }
      if (a[1] <= y && b[1] > y && signed > 0) winding++;
      if (a[1] > y && b[1] <= y && signed < 0) winding--;
    }
    if (touching) boundary++;
    else if (winding) inside++;
  }
  return { inside, boundary };
}

test('integer shears agree with Pick’s theorem and the fixed-grid winding count', () => {
  for (const time of [0,2.1,6.3]) {
    const state = evaluateFormula(select(sail,'sail'), time, sail);
    const board = state.elements[0].points.map(pixelToGrid);
    for (const point of board) nearPoint(point, point.map(Math.round));
    const { inside, boundary } = fixedGridCounts(board.map((point)=>point.map(Math.round)));
    assert.deepEqual([inside,boundary],[46,12]);
    near(inside + boundary / 2 - 1, state.effective.areaCells);
    assert.equal(evaluateFormula(select(sail,'interior'), time, sail).elements.length, inside);
    assert.equal(evaluateFormula(select(sail,'boundary'), time, sail).elements.length, boundary);
  }
});

test('non-integer shear preserves polygon area while tracked samples can leave the fixed grid', () => {
  const params = {centerShear:.17,wind:.4};
  const time = 2.1;
  const state = evaluateFormula(select(sail,'sail'),time,sail,{params});
  const board = state.elements[0].points.map(pixelToGrid);
  const twiceArea = nextEdges(board).reduce((n,[a,b]) => n+determinant(a,b),0);
  near(Math.abs(twiceArea)/2,51);
  const [a,b,c,d] = state.parent;
  near(a*d-b*c,1);
  assert.ok(board.some(([x])=>Math.abs(x-Math.round(x))>.1));
  assert.equal(evaluateFormula(select(sail,'interior'),time,sail,{params}).elements.length,46);
});

test('accepted edits, ranges, period and classifications bind the recorded data to the art', () => {
  const witness = select(tower,'witness');
  near(validateEdit(witness,{params:{waist:106,viewSwing:1.1}},tower).params.viewSwing,1.1);
  assert.throws(()=>validateEdit(witness,{params:{waist:0}},tower));
  const sailFormula = select(sail,'sail');
  near(validateEdit(sailFormula,{params:{wind:1.2,centerShear:-.3}},sail).params.wind,1.2);
  assert.throws(()=>validateEdit(sailFormula,{params:{wind:3}},sail));
  assert.deepEqual(compare(evaluateFormula(witness,0,tower),evaluateFormula(witness,2.5,tower)).map(({key})=>key),['time','effective']);
  assert.deepEqual(compare(evaluateFormula(sailFormula,0,sail),evaluateFormula(sailFormula,2.1,sail)).map(({key})=>key),['time','effective','parent']);
  for (const work of phase7Artworks) for (const formula of work.formulas) {
    assert.deepEqual(compare(evaluateFormula(formula,0,work),evaluateFormula(formula,work.duration,work)),[],formula.id);
  }
});
