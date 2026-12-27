import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, evaluateFormula, expressionLatex, validateEdit } from '../../research/formula-analysis/engine.js';
import { originalWorks } from '../../research/formula-analysis/original-works.js';

const [dunes, mirror] = originalWorks;
const select = (work, key) => work.formulas.find(({ id }) => id === `${work.id}-${key}`);

function near(actual, expected, tolerance = 2e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);
}

function nearPoint(point, expected) {
  near(point[0], expected[0]);
  near(point[1], expected[1]);
}

test('main and second ridge, first stratum, and thread agree with independent scalar arithmetic', () => {
  const times = [0, 2.3, 4.6, 6.9, 9.2];
  const overrides = [{}, { height: 151, spread: 75, drift: 124 }];
  for (const params of overrides) for (const time of times) {
    const { height = 126, spread = 106, drift = 91 } = params;
    const c = 484 + drift * Math.sin(2 * Math.PI * time / 9.2);
    const f = (x, center, width) => width ** 2 / (width ** 2 + (x - center) ** 2);
    const surface = (x) => 251 - .086 * (x - 380) - height * f(x, c, spread) - 63 * f(x, c - 250, .66 * spread);
    const thickness = (x) => 9 + 16 * f(x, c - 96, .96 * spread) + 2 * f(x, c + 77, .8 * spread);
    const { elements: [{ points: ridge }] } = evaluateFormula(select(dunes, 'ridge'), time, dunes, { params });
    const { elements: [{ points: band }] } = evaluateFormula(select(dunes, 'stratum-1'), time, dunes, { params });
    const { elements: [{ points: vein }] } = evaluateFormula(select(dunes, 'vein-1-2'), time, dunes, { params });
    for (const [x, y] of ridge) near(y, surface(x));
    for (const [x, y] of band.slice(0, band.length / 2)) near(y, surface(x));
    for (const [x, y] of band.slice(band.length / 2)) near(y, surface(x) + thickness(x));
    for (const [x, y] of vein) near(y, surface(x) + .66 * thickness(x));
  }
});

test('all sediment layers keep strictly positive depth over extreme edits', () => {
  const layers = dunes.formulas.filter(({ id }) => id.startsWith(`${dunes.id}-stratum-`));
  assert.equal(layers.length, 10);
  for (const time of [0, 1.9, 2.3, 4.6, 6.9, 8.3, dunes.duration]) {
    for (const params of [{ height: 70, spread: 170, drift: 0 }, { height: 158, spread: 68, drift: 132 }]) {
      const center = 484 + params.drift * Math.sin(2 * Math.PI * time / dunes.duration);
      let previousLower;
      layers.forEach((formula, index) => {
        const { elements: [{ points }] } = evaluateFormula(formula, time, dunes, { params });
        const upper = points.slice(0, points.length / 2);
        const lower = points.slice(points.length / 2).reverse();
        lower.forEach(([x, y], i) => {
          near(x, upper[i][0]);
          const left = (16 - .85 * index) / (1 + ((x - center + 96) / (.96 * params.spread)) ** 2);
          const right = (2 + .55 * index) / (1 + ((x - center - 77) / (.8 * params.spread)) ** 2);
          near(y - upper[i][1], 9 + 2.4 * index + left + right);
          assert.ok(y > upper[i][1]);
          if (previousLower) nearPoint(upper[i], previousLower[i]);
        });
        previousLower = lower;
      });
    }
  }
});

test('mirror rays have matching incidence and reflection angles and end on the circle', () => {
  const radius = 148;
  const params = { radius, sweep: .37, direction: .21 };
  const time = 1.43;
  const alpha = .21 + .37 * Math.sin(2 * Math.PI * time / 8.4);
  const center = [380, 235];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const unit = ([x, y]) => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
  const rays = mirror.formulas.filter(({ id }) => id.startsWith(`${mirror.id}-ray-`));
  assert.equal(rays.length, 37);
  for (const formula of rays) {
    const { elements: [{ points: [entry, contact] }, { points: [sameContact, end] }] } = evaluateFormula(formula, time, mirror, { params });
    const n = unit(sub(contact, center));
    const incident = unit(sub(contact, entry));
    const reflected = unit(sub(end, contact));
    nearPoint(incident, [Math.cos(alpha), Math.sin(alpha)]);
    nearPoint(contact, sameContact);
    for (const point of [entry, contact, end]) near(Math.hypot(...sub(point, center)), radius);
    near(dot(incident, n), -dot(reflected, n));
    near(dot(incident, [-n[1], n[0]]), dot(reflected, [-n[1], n[0]]));
  }
});

test('caustic samples match the contact location derived from the ray envelope, including the cusp', () => {
  const envelope = select(mirror, 'envelope');
  const state = evaluateFormula(envelope, 2.1, mirror, { params: { radius: 161 } });
  const angle = -.29 + .44;
  const expectedAt = (u) => {
    const n = [Math.cos(u + angle), Math.sin(u + angle)];
    const incident = [Math.cos(angle), Math.sin(angle)];
    const projection = n[0] * incident[0] + n[1] * incident[1];
    const direction = incident.map((axis, i) => axis - 2 * projection * n[i]);
    return [380, 235].map((axis, i) => axis + 161 * n[i] + 161 * projection / 2 * direction[i]);
  };
  for (const element of state.elements) {
    element.points.forEach((point, i, all) => nearPoint(point, expectedAt(-Math.PI / 2 + Math.PI * i / (all.length - 1))));
  }
  assert.equal(state.elements.length, 3);
  assert.equal(new Set(state.elements.map((item) => expressionLatex(item.geometry))).size, 1);
  nearPoint(expectedAt(0), [380 + 80.5 * Math.cos(angle), 235 + 80.5 * Math.sin(angle)]);
  const cusp = evaluateFormula(select(mirror, 'cusp'), 2.1, mirror, { params: { radius: 161 } }).elements[0].points;
  nearPoint(cusp[0].map((value, i) => (value + cusp[12][i]) / 2), expectedAt(0));
});

test('periodicity, edits and difference categories are consistent with the work model', () => {
  for (const work of originalWorks) for (const formula of work.formulas) {
    const initial = evaluateFormula(formula, 0, work);
    const end = evaluateFormula(formula, work.duration, work);
    assert.deepEqual(compare(initial, end), [], formula.id);
    assert.ok(initial.elements.every((element) => element.points.every((point) => point.every(Number.isFinite))), formula.id);
  }
  const ridge = select(dunes, 'ridge');
  const envelope = select(mirror, 'envelope');
  assert.deepEqual(compare(evaluateFormula(ridge, 0, dunes), evaluateFormula(ridge, 2.3, dunes)).map(({ key }) => key), ['time', 'effective']);
  assert.deepEqual(compare(evaluateFormula(envelope, 0, mirror), evaluateFormula(envelope, 2.1, mirror)).map(({ key }) => key), ['time', 'parent']);
  assert.deepEqual(validateEdit(ridge, { params: { height: 151, spread: 75, drift: 124 } }, dunes).params,
    { height: 151, spread: 75, drift: 124 });
  assert.deepEqual(validateEdit(envelope, { params: { radius: 163, direction: .6 } }, mirror).params, { radius: 163, direction: .6 });
  assert.throws(() => validateEdit(envelope, { params: { radius: 0 } }, mirror));
});
