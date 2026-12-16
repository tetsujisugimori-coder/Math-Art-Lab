import assert from 'node:assert/strict';
import test from 'node:test';
import {compareCoordinates, evaluateFormula, validateEdit} from '../../research/formula-analysis/engine.js';
import {observeProperties} from '../../research/formula-analysis/phase5-properties.js';
import {measureDisplacement, observeTime} from '../../research/formula-analysis/phase5-metrics.js';
import {changedEdits, PickIndex} from '../../research/formula-analysis/phase5-cache.js';
import {matchForecast, numericForecast} from '../../research/formula-analysis/phase5-forecast.js';
import {phase4Works} from '../../research/formula-analysis/phase4-works.js';
import {phase5Works} from '../../research/formula-analysis/phase5-works.js';
import {assemblySteps} from '../../research/formula-analysis/presentation.js';
import {naturalTimeline, openTimeline} from '../../research/formula-analysis/phase4-timeline.js';

const [bridge, moon] = phase4Works;
const [cassini, solar] = phase5Works;
const connection = (work, edits, prefix, time = 2.5) => observeProperties(work, edits, time).observations.find((row) => row.name.startsWith(prefix));
const shared = (work, key, value) => Object.fromEntries(work.formulas.filter((formula) => Object.hasOwn(formula.params, key))
  .map((formula) => [formula.id, {params: {[key]: value}}]));

test('bridge measurements distinguish individual edits, coordinated edits and recovery', () => {
  const own = {'twilight-catenary-main-cable': {params: {chainA: 420}}};
  const joint = shared(bridge, 'chainA', 420);
  const failure = connection(bridge, own, '主索・吊材');
  assert.equal(failure.status, 'broken');
  assert.ok(failure.value > 10);
  for (const state of [joint, {}]) {
    assert.equal(connection(bridge, state, '主索・吊材').status, 'tolerance');
    assert.equal(connection(bridge, state, '吊材・橋桁').status, 'tolerance');
    assert.equal(connection(bridge, state, '主索の固定点').value, 0);
  }
  const d = (a) => a * (Math.cosh(254 / a) - 1);
  assert.ok(Math.abs(connection(bridge, joint, '中央のたわみ').value - d(420)) < 1e-9);
});

test('the outline can stay constant width while independent rails lose contact', () => {
  const own = {'constant-width-moon-outline': {params: {radius: 151}}};
  assert.equal(connection(moon, own, '全方向').status, 'proven');
  assert.equal(connection(moon, own, '上の支持線').status, 'broken');
  assert.ok(Math.abs(connection(moon, own, '上の支持線').value - 8) < 1e-8);
  const joint = shared(moon, 'radius', 151);
  assert.equal(connection(moon, joint, '下の支持線').status, 'tolerance');
  assert.equal(connection(moon, joint, '曲線の縦幅').target, 302);
  assert.equal(connection(moon, {'constant-width-moon-outline': {domain: [0, 2]}}, '曲線の縦幅').status, 'unobserved');
});

const testWork = {duration: 1};
const formula = (y) => ({id: 'test', motion: [], domain: [0, 1], params: {}, elements: [
  {id: 'line', geometry: {kind: 'explicit', y, samples: 128}, style: {}},
]});
const frame = (y) => evaluateFormula(formula(y), 0, testWork, {}, false);

test('direct time in the coordinates finds two narrow pulses; unchanged endpoints do not prove invariance', () => {
  const y = ['+', ['case', ['<', 't', .151], ['case', ['<', 't', .149], 0, 1], 0],
    ['case', ['<', 't', .551], ['case', ['<', 't', .549], 0, 2], 0]];
  const normal = observeTime(testWork, formula(y), {}, {}, 0, 1);
  assert.equal(normal.status, 'returned');
  assert.equal(normal.changes.length, 2);
  assert.equal(normal.maximum, 2);
  assert.deepEqual(normal.cuts, [.149, .151, .549, .551]);
  const oscillation = observeTime(testWork, formula(['sin', ['*', 16 * Math.PI, 't']]), {}, {}, 0, 1);
  assert.equal(oscillation.status, 'returned');
  assert.ok(oscillation.maximum > .99);
  const unknown = observeTime(testWork, formula(['*', 1e-10, 't']), {}, {}, 0, 1);
  assert.equal(unknown.status, 'unobserved');
  assert.equal(observeTime(testWork, formula(0), {}, {}, 0, 1).status, 'fixed');
});

test('adaptive observation recovers narrow spatial extrema missed by the fixed 33 probes', () => {
  const base = frame(0), candidate = frame(['sin', ['*', 32 * Math.PI, 'x']]);
  assert.equal(compareCoordinates(base, candidate), undefined);
  const dense = measureDisplacement(base, candidate, 256);
  assert.ok(Math.abs(dense.maximum - 1) < 1e-10);
  assert.ok(dense.count > 256 && dense.largestGap > 0);
  assert.equal(dense.proof, '有限観測');
  assert.ok(measureDisplacement(base, {...candidate, domain: [2, 3]}).reason);
  const narrow = frame(['case', ['<', 'x', .151], ['case', ['<', 'x', .149], 0, 4], 0]);
  assert.equal(compareCoordinates(base, narrow), undefined);
  assert.equal(measureDisplacement(base, narrow).maximum, 4);
});

test('shown coordinate predictions measure separately from evaluated effective values', () => {
  const original = bridge.formulas.find(({id}) => id.endsWith('-hanger-20'));
  const edit = {params: {chainA: 420}};
  const prediction = numericForecast(bridge, original, {}, edit, 2.5);
  const actual = evaluateFormula(original, 2.5, bridge, edit);
  const [x, y] = actual.elements[0].points[0];
  const paths = [{id: prediction.pointId, displayed: true, opacity: 1, path: 'M' + x.toFixed(6) + ' ' + y.toFixed(6)}];
  const values = matchForecast(bridge, original, edit, 2.5, prediction, paths);
  assert.ok(values.every(({correct}) => correct));
  assert.ok(values.at(-1).source.startsWith('描画SVG'));
  assert.ok(matchForecast(bridge, original, edit, 2.5, prediction, []).at(-1).reason);
  assert.equal(matchForecast(bridge, original, edit, 2.5, prediction, [{...paths[0], path: 'M100 100'}]).at(-1).correct, false);
});

test('the new works use the actual edited product and projected coordinates', () => {
  assert.equal(connection(cassini, {}, '描画4枝', 5).status, 'tolerance');
  assert.equal(connection(cassini, {}, '光点', 5).status, 'tolerance');
  assert.equal(connection(solar, {}, '現在の影', 4).status, 'tolerance');
  assert.equal(connection(solar, {}, '一周期', 4).status, 'tolerance');
  const front = cassini.formulas.find(({id}) => id.endsWith('-front'));
  assert.ok(validateEdit(front, {params: {halfFocus: 92}}, cassini));
});

test('pick buckets reject obsolete coordinates and retain painter order after sparse updates', () => {
  const index = new PickIndex();
  const node = {getAttribute: () => '2'};
  index.set(10, [{id: 'top', box: [0, 0, 12, 12], node}]);
  index.set(4, [{id: 'bottom', box: [0, 0, 12, 12], node}]);
  assert.deepEqual(index.query(4, 4, 2).map(({id}) => id), ['bottom', 'top']);
  index.set(10, [{id: 'top', box: [210, 210, 222, 222], node}]);
  assert.deepEqual(index.query(4, 4, 2).map(({id}) => id), ['bottom']);
  assert.deepEqual(index.query(215, 215, 2).map(({id}) => id), ['top']);
  index.set(10, []);
  assert.equal(index.query(215, 215, 2).length, 0);
  const old = {x: {}, y: {}};
  assert.deepEqual(changedEdits(old, {y: old.y, z: {}}), ['x', 'z']);
});

test('version 1 timeline opens with or without keyframe captions and rejects invalid strings', () => {
  const steps = assemblySteps(cassini, 'part', 'paint');
  const natural = naturalTimeline(cassini, steps);
  assert.deepEqual(openTimeline(natural, cassini, steps), natural);
  natural.steps[0].caption = 'a と b を比べる';
  assert.equal(openTimeline(natural, cassini, steps).steps[0].caption, 'a と b を比べる');
  natural.steps[0].caption = 1;
  assert.throws(() => openTimeline(natural, cassini, steps), /80文字/);
});
