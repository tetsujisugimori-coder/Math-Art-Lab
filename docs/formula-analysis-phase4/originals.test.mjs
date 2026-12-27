import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, evaluateFormula, validateEdit } from '../../research/formula-analysis/engine.js';
import { bound } from '../../research/formula-analysis/bounds.js';
import { phase4Works } from '../../research/formula-analysis/phase4-works.js';

const [bridge, moon] = phase4Works;
const choose = (work, name) => work.formulas.find(({ id }) => id === `${work.id}-${name}`);
const near = (actual, expected, tolerance = 2e-8) => assert.ok(Math.abs(actual - expected) < tolerance,
  `Observed ${actual}, expected ${expected}, tolerance ${tolerance}`);

test('catenary points match a sinh identity and the two anchors stay fixed across the cycle', () => {
  const main = choose(bridge, 'main-cable');
  for (const params of [{ chainA: 330, breathing: 59 }, { chainA: 300, breathing: 74 }, { chainA: 435, breathing: 0 }]) {
    for (const time of [0, 1.23, 2.5, 5, 7.5, 10]) {
      const a = params.chainA + params.breathing * Math.cos(Math.PI * time / 5);
      const expected = (x) => 94 + 2 * a * Math.sinh((254 + x - 380) / (2 * a)) * Math.sinh((254 - x + 380) / (2 * a));
      const state = evaluateFormula(main, time, bridge, { params });
      near(state.effective.a, a);
      assert.equal(state.elements.length, 2);
      for (const { points } of state.elements) {
        assert.deepEqual(points[0], [126, 94]);
        assert.deepEqual(points.at(-1), [634, 94]);
        for (const [x, y] of points) near(y, expected(x));
        assert.ok(points[64][1] < 294);
      }
    }
  }
});

test('all suspension cords stay vertical and connect both cable elevations to the same deck', () => {
  const parameters = { chainA: 305, breathing: 65 };
  for (const time of [0, 3.26, 5, 9.7]) {
    const coefficient = 305 + 65 * Math.cos(Math.PI * time / 5);
    const hangers = bridge.formulas.filter(({ id }) => id.startsWith(`${bridge.id}-hanger-`));
    assert.equal(hangers.length, 39);
    for (const formula of hangers) {
      const { elements: [far, nearCable] } = evaluateFormula(formula, time, bridge, { params: parameters });
      const [x, top] = nearCable.points[0];
      const expected = 94 + coefficient * (Math.cosh(254 / coefficient) - Math.cosh((x - 380) / coefficient));
      near(top, expected);
      near(far.points[0][1], expected - 9);
      near(nearCable.points[1][1], 294);
      near(far.points[1][1], 286);
      for (const point of [...far.points, ...nearCable.points]) near(point[0], x);
    }
  }
});

test('a differential support envelope independently reproduces the drawn lunar curve', () => {
  const rim = choose(moon, 'outline');
  const params = { radius: 159, lobes: .105, wobble: -.55 };
  const time = moon.duration * .272;
  const phi = 2 * Math.PI * .272;
  const angle = -.34 + phi - .55 * Math.sin(phi);
  const height = (theta) => 159 * (1 + .105 * Math.cos(3 * theta) + .005 * Math.sin(5 * theta));
  const high = Math.PI / 2 - angle;
  const shift = 159 - height(high);
  const step = .00016;
  const derivative = (theta) => (height(theta - 2 * step) - 8 * height(theta - step) + 8 * height(theta + step) - height(theta + 2 * step)) / (12 * step);
  const state = evaluateFormula(rim, time, moon, { params });
  for (const { points, rawPoints } of state.elements) {
    points.forEach(([x, y], index) => {
      const u = Math.PI * 2 * index / (points.length - 1);
      const a = u + angle;
      near(x, 380 + height(u) * Math.cos(a) - derivative(u) * Math.sin(a), 1e-7);
      near(y, 235 + shift + height(u) * Math.sin(a) + derivative(u) * Math.cos(a), 1e-7);
      near((rawPoints[index][0] - 380) * Math.cos(u) + (rawPoints[index][1] - 235) * Math.sin(u), height(u));
    });
  }
});

test('opposed supports, rotating contact markers, and rails agree even at extreme settings', () => {
  for (const [radius, lobes, wobble] of [[143, .092, .31], [115, .105, .68], [159, 0, -.55]]) {
    for (const time of [0, .4, 2.35, 4.7, 7.91, 9.4]) {
      const options = { params: { radius, lobes, wobble } };
      const { elements: [{ points }] } = evaluateFormula(choose(moon, 'outline'), time, moon, options);
      for (const [railName, contactName, side] of [['upper-rail', 'upper-contact', -1], ['lower-rail', 'lower-contact', 1]]) {
        const rail = evaluateFormula(choose(moon, railName), time, moon, { params: { radius } }).elements[0].points;
        rail.forEach(([, y]) => near(y, 235 + side * radius));
        const markers = evaluateFormula(choose(moon, contactName), time, moon, options).elements[0].points;
        near((markers[0][1] + markers[16][1]) / 2, 235 + side * radius);
      }
      assert.ok(points.every(([, y]) => y >= 235 - radius - 1e-8 && y <= 235 + radius + 1e-8));
      const minimum = Math.min(...points.map((point) => point[1]));
      const maximum = Math.max(...points.map((point) => point[1]));
      near(maximum - minimum, 2 * radius, .18);
    }
  }
});

test('causal categories, safety validation, and periodic endpoints agree with the exhibited states', () => {
  const cable = choose(bridge, 'main-cable');
  const rim = choose(moon, 'outline');
  const kinds = (before, after) => compare(before, after).map(({ key }) => key);
  assert.deepEqual(kinds(evaluateFormula(cable, 0, bridge), evaluateFormula(cable, 5, bridge)), ['time', 'effective']);
  assert.deepEqual(kinds(evaluateFormula(rim, 0, moon), evaluateFormula(rim, 2.35, moon)), ['time', 'parent']);
  assert.equal(validateEdit(cable, { params: { chainA: 300 } }, bridge).params.chainA, 300);
  assert.equal(validateEdit(rim, { params: { radius: 159, lobes: .105 } }, moon).params.lobes, .105);
  assert.throws(() => validateEdit(rim, { params: { lobes: .2 } }, moon));
  for (const work of phase4Works) for (const item of work.formulas) {
    const first = evaluateFormula(item, 0, work);
    const last = evaluateFormula(item, work.duration, work);
    assert.deepEqual(kinds(first, last), [], item.id);
  }
});

test('real powers certify only positive literal bases and finite ordered exponent endpoints', () => {
  for (const base of [Math.E, .5]) {
    const bracket = bound(['^', base, 'z'], { z: [-1, 2] });
    const expected = [base ** -1, base ** 2].sort((a, b) => a - b);
    near(bracket[0], expected[0]);
    near(bracket[1], expected[1]);
    assert.ok(bracket[0] <= expected[0] && bracket[1] >= expected[1]);
  }
  assert.throws(() => bound(['^', 'base', 'z'], { base: [2, 2], z: [-1, 2] }), /指数/);
  assert.throws(() => bound(['^', -2, 'z'], { z: [-1, 2] }), /指数/);
  assert.throws(() => bound(['^', Math.E, 'z'], { z: [-Infinity, 2] }), /指数/);
  assert.throws(() => bound(['^', Math.E, 'z'], { z: [2, -1] }), /指数/);
  assert.throws(() => bound(['^', Math.E, 'z'], { z: [2, 129] }), /指数/);
  assert.throws(() => bound(['^', 1e308, 'z'], { z: [1, 2] }), /有限/);
  const main = choose(bridge, 'main-cable');
  const staticCurve = { ...main, motion: [], elements: [main.elements[0]] };
  assert.throws(() => validateEdit(staticCurve, { expression: ['^', Math.E, 'x'] }, bridge), /演算子/);
});
