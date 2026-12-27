import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, evaluateFormula, validateEdit } from '../../research/formula-analysis/engine.js';
import { phase6Works } from '../../research/formula-analysis/phase6-works.js';

const [race, globe] = phase6Works;
const record = (work, name) => work.formulas.find(({ id }) => id === `${work.id}-${name}`);
const near = (actual, expected, tolerance = 2e-8) => assert.ok(Math.abs(actual - expected) <= tolerance,
  `Observed ${actual}, expected ${expected}, tolerance ${tolerance}`);
const nearVector = (actual, expected, tolerance) => actual.forEach((value, axis) => near(value, expected[axis], tolerance));
const dot = (a, b) => a.reduce((total, value, axis) => total + value * b[axis], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

test('the cycloid and chord meet at both authored endpoints at each tested scale', () => {
  for (const scale of [94, 116, 134]) {
    const shapes = ['cycloid', 'chord'].map((name) => evaluateFormula(record(race, name), 0, race, { params: { scale } }));
    for (const result of shapes) for (const { points } of result.elements) {
      nearVector(points[0], [144, 93]);
      nearVector(points.at(-1), [144 + scale * Math.PI, 93 + 2 * scale]);
    }
    for (const { points } of shapes[0].elements) points.forEach(([x, y], i) => {
      const theta = Math.PI * i / (points.length - 1);
      near(x, 144 + scale * (theta - 2 * Math.sin(theta / 2) * Math.cos(theta / 2)));
      near(y, 93 + 2 * scale * Math.sin(theta / 2) ** 2);
    });
  }
});

test('bead arrival ordering and clock come from an independent energy and distance calculation', () => {
  for (const [scale, gravityScale] of [[116, 1], [134, .7], [94, 1.5]]) {
    const gravity = 116 * gravityScale;
    const secPerUnit = 8 / 5.8;
    const chordLength = Math.hypot(Math.PI * scale, 2 * scale);
    const alongSlope = gravity * (2 * scale) / chordLength;
    const arrivalStraight = secPerUnit * Math.sqrt(2 * chordLength / alongSlope);
    const arrivalCycloid = secPerUnit * Math.PI * Math.sqrt(scale / gravity);
    assert.ok(arrivalCycloid < arrivalStraight && arrivalStraight < 8);
    const timeBetween = (arrivalCycloid + arrivalStraight) / 2;
    for (const time of [0, .8, timeBetween, 8]) {
      const params = { scale, gravityScale };
      const curved = evaluateFormula(record(race, 'cycloid-bead'), time, race, { params }).effective;
      const straight = evaluateFormula(record(race, 'chord-bead'), time, race, { params }).effective;
      const travel = Math.min(chordLength, .5 * alongSlope * (time / secPerUnit) ** 2);
      near(straight.progress, travel / chordLength);
      near(straight.markerX, 144 + travel * Math.PI * scale / chordLength);
      near(straight.markerY, 93 + travel * 2 * scale / chordLength);
      near(curved.clock, time / secPerUnit * Math.sqrt(gravity / scale));
      if (time === timeBetween) {
        near(curved.markerX, 144 + Math.PI * scale);
        assert.ok(straight.markerY < curved.markerY);
      }
      if (time === 8) nearVector([straight.markerX, straight.markerY], [curved.markerX, curved.markerY]);
    }
  }
});

const endpoint = (latitude, longitude) => [Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude)];
const project = ([x, y, z]) => [380 + 171 * y, 235 + 171 * (Math.sin(.43) * x - Math.cos(.43) * z)];

// Recover the point on the visible hemisphere from each drawn projection.
function unproject([canvasX, canvasY]) {
  const y = (canvasX - 380) / 171;
  const v = (canvasY - 235) / 171;
  const front = Math.sqrt(Math.max(0, 1 - y ** 2 - v ** 2));
  return [Math.cos(.43) * front + Math.sin(.43) * v, y, Math.sin(.43) * front - Math.cos(.43) * v];
}

test('projected sphere geometry follows the great-circle plane and the constant latitude', () => {
  for (const [latitude, halfLongitude] of [[.67, 1.12], [.24, .45], [1, 1.2]]) {
    const params = { latitude, halfLongitude };
    const left = endpoint(latitude, -halfLongitude);
    const right = endpoint(latitude, halfLongitude);
    const plane = cross(left, right);
    const great = evaluateFormula(record(globe, 'great-circle'), 0, globe, { params }).elements[0].points;
    const parallel = evaluateFormula(record(globe, 'parallel'), 0, globe, { params }).elements[0].points;
    for (const points of [great, parallel]) {
      nearVector(points[0], project(left));
      nearVector(points.at(-1), project(right));
    }
    for (const point of great.map(unproject)) near(dot(plane, point), 0);
    for (const point of parallel.map(unproject)) near(point[2], Math.sin(latitude));
    assert.ok(unproject(great[Math.floor((great.length - 1) / 2)])[2] > Math.sin(latitude));
  }
});

test('drawn routes recover the predicted lengths on the unit sphere', () => {
  const sphericalLength = (points) => {
    let length = 0;
    for (let index = 1; index < points.length; index++) {
      const [a, b] = points.slice(index - 1, index + 1).map(unproject);
      length += Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));
    }
    return length;
  };
  const [great, parallel] = ['great-circle', 'parallel'].map((name) => evaluateFormula(record(globe, name), 0, globe).elements[0].points);
  const greatLength = 2 * Math.asin(Math.cos(.67) * Math.sin(1.12));
  const parallelLength = 2 * 1.12 * Math.cos(.67);
  near(sphericalLength(great), greatLength);
  near(sphericalLength(parallel), parallelLength, .00004);
  assert.ok(greatLength < parallelLength);
});

test('the moving great-circle point agrees with an independent spherical interpolation', () => {
  const params = { latitude: .82, halfLongitude: .98 };
  const a = endpoint(params.latitude, -params.halfLongitude);
  const b = endpoint(params.latitude, params.halfLongitude);
  const omega = Math.acos(dot(a, b));
  for (const p of [0, .21, .5, .8, 1]) {
    const alpha = Math.atan2(p * Math.sin(omega), 1 - p + p * Math.cos(omega));
    const expected = a.map((axis, i) => (Math.sin(omega - alpha) * axis + Math.sin(alpha) * b[i]) / Math.sin(omega));
    const { effective } = evaluateFormula(record(globe, 'great-marker'), globe.duration * p, globe, { params });
    nearVector([effective.cartesianX, effective.cartesianY, effective.cartesianZ], expected);
    nearVector([effective.markerX, effective.markerY], project(expected));
  }
});

test('coefficient edits are accepted across bounds and playback changes effective values', () => {
  assert.equal(validateEdit(record(race, 'cycloid-bead'), { params: { scale: 134, gravityScale: .7 } }, race).params.scale, 134);
  assert.equal(validateEdit(record(globe, 'great-circle'), { params: { latitude: .24, halfLongitude: 1.2 } }, globe).params.halfLongitude, 1.2);
  assert.throws(() => validateEdit(record(race, 'cycloid-bead'), { params: { scale: 0 } }, race));
  assert.throws(() => validateEdit(record(globe, 'great-circle'), { params: { halfLongitude: Math.PI } }, globe));
  for (const [work, name] of [[race, 'cycloid-bead'], [globe, 'great-marker']]) {
    const item = record(work, name);
    const first = evaluateFormula(item, 0, work);
    const last = evaluateFormula(item, work.duration, work);
    assert.deepEqual(compare(first, last).map(({ key }) => key), ['time', 'effective']);
    assert.equal(work.loop, false);
  }
});
