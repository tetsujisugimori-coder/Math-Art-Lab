import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, evaluateFormula, validateEdit } from '../../research/formula-analysis/engine.js';
import { phase5Works } from '../../research/formula-analysis/phase5-works.js';

const [cassini, shadow] = phase5Works;
const choose = (work, suffix) => work.formulas.find(({ id }) => id === `${work.id}-${suffix}`);
const near = (actual, expected, tolerance = 2e-8) => assert.ok(Math.abs(actual - expected) <= tolerance,
  `Observed ${actual}, expected ${expected}, tolerance ${tolerance}`);
const nearPair = (a, b, tolerance) => a.forEach((number, axis) => near(number, b[axis], tolerance));

test('each drawn Cassini branch satisfies the independent product of distances', () => {
  const formula = choose(cassini, 'front');
  for (const time of [0, 1.3, 2.5, 5, 7.5, 10]) {
    for (const params of [formula.params, { halfFocus: 132, baseRatio: .91, breath: .24 }]) {
      const a = params.halfFocus;
      const b = a * (params.baseRatio + params.breath * Math.cos(Math.PI * time / 5));
      const result = evaluateFormula(formula, time, cassini, { params });
      for (const { points } of result.elements) for (const [px, py] of points) {
        const x = px - 380;
        const y = py - 235;
        const left = Math.hypot(x + a, y);
        const right = Math.hypot(x - a, y);
        near(left * right, b ** 2, 5e-7);
      }
    }
  }
});

test('the branch connections and endpoints switch at the mathematical topology threshold', () => {
  const formula = choose(cassini, 'front');
  const a = 113;
  for (const [ratio, topology] of [[.81, 'split'], [1, 'touch'], [1.19, 'connected']]) {
    const result = evaluateFormula(formula, 0, cassini, { params: { halfFocus: a, baseRatio: ratio, breath: 0 } });
    const [nw, ne, sw, se] = result.elements.slice(0, 4).map(({ points }) => points.at(-1));
    const b = a * ratio;
    if (topology === 'split') {
      nearPair(nw, sw, 2e-6);
      nearPair(ne, se, 2e-6);
      near(ne[0] - nw[0], 2 * Math.sqrt(a ** 2 - b ** 2));
    } else if (topology === 'touch') {
      for (const point of [nw, ne, sw, se]) nearPair(point, [380, 235], 2e-6);
    } else {
      nearPair(nw, ne, 2e-6);
      nearPair(sw, se, 2e-6);
      near(sw[1] - nw[1], 2 * Math.sqrt(b ** 2 - a ** 2));
    }
  }
});

test('a probe, both measuring segments, and the reported distances share the same coordinates', () => {
  for (const time of [0, 2.6, 4.8, 9.9]) {
    const lines = evaluateFormula(choose(cassini, 'distances'), time, cassini);
    const marker = evaluateFormula(choose(cassini, 'probe'), time, cassini).elements[0].points;
    const opposite = marker[(marker.length - 1) / 2];
    const center = marker[0].map((value, axis) => (value + opposite[axis]) / 2);
    const [left, right] = lines.elements.map(({ points }) => points);
    nearPair(left[1], right[1]);
    nearPair(left[1], center);
    const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    near(distance(...left), lines.effective.distanceWest);
    near(distance(...right), lines.effective.distanceEast);
    near(distance(...left) * distance(...right), lines.effective.productLimit, 5e-7);
  }
});

// Form the sun direction in equatorial Cartesian coordinates, rotate it into a
// meridian frame, then project it onto the east, north, and upward unit vectors.
// This route does not use the model's reduced trigonometric expressions.
function solarOracle(mean, params, hourOffset = 0) {
  const longitude = mean + params.orbitSkew * Math.sin(mean - .18);
  const x = Math.cos(longitude);
  const y = Math.cos(params.obliquity) * Math.sin(longitude);
  const z = Math.sin(params.obliquity) * Math.sin(longitude);
  const meridian = mean + hourOffset;
  const localX = x * Math.cos(meridian) + y * Math.sin(meridian);
  const east = y * Math.cos(meridian) - x * Math.sin(meridian);
  const north = -localX * Math.sin(params.latitude) + z * Math.cos(params.latitude);
  const up = localX * Math.cos(params.latitude) + z * Math.sin(params.latitude);
  assert.ok(up > .45);
  return { east, north, up, point: [380 - 612 * east / up, 409 + 153 * north / up] };
}

test('the annual curve and current shadow agree with 3D independent vector rotations', () => {
  const curve = choose(shadow, 'yearline');
  const tip = choose(shadow, 'tip');
  for (const params of [curve.params, { latitude: .666, obliquity: .422, orbitSkew: .055 }]) {
    const state = evaluateFormula(curve, 0, shadow, { params });
    for (const { points } of state.elements) for (const [index, point] of points.entries()) {
      const angle = -Math.PI / 2 + 2 * Math.PI * index / (points.length - 1);
      nearPair(point, solarOracle(angle, params).point);
    }
    for (const time of [0, 2.48, 6.3, 11.2, 12]) {
      const angle = -Math.PI / 2 + 2 * Math.PI * time / 12;
      const state = evaluateFormula(tip, time, shadow, { params });
      const truth = solarOracle(angle, params);
      for (const axis of ['east', 'north', 'up']) near(state.effective[axis], truth[axis]);
      nearPair([state.effective.shadowX, state.effective.shadowY], truth.point);
    }
  }
});

test('removing axial tilt and orbital correction collapses the noon trajectory to its known position', () => {
  const params = { latitude: .6, obliquity: 0, orbitSkew: 0 };
  const { elements } = evaluateFormula(choose(shadow, 'yearline'), 0, shadow, { params });
  const expected = [380, 409 - 153 * Math.tan(.6)];
  for (const { points } of elements) for (const point of points) nearPair(point, expected);
});

test('phase returns to the same state, and editing uses input coefficients, effective values, and fixed expressions', () => {
  for (const work of phase5Works) for (const record of work.formulas) {
    assert.deepEqual(compare(evaluateFormula(record, 0, work), evaluateFormula(record, work.duration, work)), [], record.id);
  }
  for (const [work, formula] of [[cassini, choose(cassini, 'front')], [shadow, choose(shadow, 'tip')]]) {
    const before = evaluateFormula(formula, 0, work);
    const after = evaluateFormula(formula, work.duration / 2, work);
    assert.deepEqual(compare(before, after).map(({ key }) => key), ['time', 'effective']);
  }
  const params = { halfFocus: 130, baseRatio: .91, breath: .24 };
  assert.deepEqual(validateEdit(choose(cassini, 'front'), { params }, cassini).params, params);
  assert.throws(() => validateEdit(choose(cassini, 'front'), { params: { halfFocus: 0 } }, cassini));
  assert.equal(validateEdit(choose(shadow, 'yearline'), { params: { obliquity: 0 } }, shadow).params.obliquity, 0);
});
