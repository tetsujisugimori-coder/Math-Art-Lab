import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compare, compareCoordinates, compareSampling, evaluateFormula} from '../../research/formula-analysis/engine.js';
import {Journal} from '../../research/formula-analysis/history.js';
import {modelGeneration, sha256} from '../../research/formula-analysis/model-identity.js';
import {assemblyFrame, assemblySteps, dependencies} from '../../research/formula-analysis/presentation.js';
import {FrameStreams} from '../../research/formula-analysis/streams.js';
import {makeSynthetic} from '../../research/formula-analysis/synthetic.js';
import {works} from '../../research/formula-analysis/works.js';

const work = makeSynthetic(100);
const formula = work.formulas[1];
const [cat] = works;

test('AK-1: model hash identifies AST, matrices and evaluation order', () => {
  for (const data of ['', 'abc', '同一の数式🚩'.repeat(240)]) {
    assert.equal(sha256(data), createHash('sha256').update(data).digest('hex'));
  }
  const baseline = modelGeneration(work);
  assert.equal(baseline, modelGeneration(structuredClone(work)));
  const reversedMetadata = Object.fromEntries(Object.entries(work).reverse());
  assert.equal(modelGeneration(reversedMetadata), baseline);
  const source = new Journal(work).data();
  const changed = structuredClone(work);
  changed.formulas[1].elements[0].geometry.y = 333;
  assert.notEqual(modelGeneration(changed), baseline);
  assert.throws(() => Journal.open(source, changed), /同じモデル世代/);
  assert.throws(() => Journal.open({...source, schemaVersion: 2}, work), /同じモデル世代/);
  changed.formulas[0].parentExpressions = [1, 0, 0, 1, 100, 0];
  assert.notEqual(modelGeneration(changed), modelGeneration(work));
  const orderA = structuredClone(work), orderB = structuredClone(work);
  orderA.formulas[0].parameterExpressions = {alpha: 2, beta: 'alpha'};
  orderB.formulas[0].parameterExpressions = {beta: 'alpha', alpha: 2};
  assert.notEqual(modelGeneration(orderA), modelGeneration(orderB));
  assert.equal(Journal.open(source, work).data().model, baseline);
});

test('AK-2: applied AST and each archived generation provide their own dependency graph', () => {
  const original = evaluateFormula(formula, 0, work);
  const edited = evaluateFormula(formula, 0, work, {expression: 350});
  const refers = (frame) => dependencies(formula, frame).some(([from, to]) => from === 'a' && to === '局所形状');
  assert.equal(refers(original), true);
  assert.equal(refers(edited), false);
  assert.deepEqual(edited.elements[0].points, evaluateFormula(formula, 0, work, {expression: 350, params: {a: 4}}).elements[0].points);
  const journal = new Journal(work);
  const record = journal.append({kind: 'edit', before: {}, after: {[formula.id]: {expression: 350}},
    a: 0, b: 0, condition: 'art', name: '編集', count: 1, summary: ['式']});
  const replay = Journal.open(journal.data(), work).resolve(record.id);
  assert.equal(refers(evaluateFormula(formula, 0, work, replay.before[formula.id])), true);
  assert.equal(refers(evaluateFormula(formula, 0, work, replay.after[formula.id])), false);
});

test('AK-3: different reveals preserve authored paint order and share a clean completed frame', () => {
  const master = cat.formulas.flatMap((item) => item.elements.map(({id}) => id));
  for (const order of ['paint', 'learn', 'curated']) {
    for (const unit of ['formula', 'element', 'part', 'layer', 'kind']) {
      const steps = assemblySteps(cat, unit, order);
      assert.ok(steps.every(({paintRanks, elements}) => paintRanks.every((rank, i) => master[rank - 1] === elements[i])));
      const final = assemblyFrame(steps, steps.length);
      assert.equal(final.focused.size, 0);
      assert.deepEqual(master.filter((id) => final.shown.has(id)), master);
    }
  }
  const group = assemblySteps(cat, 'kind', 'paint');
  assert.ok(group[1].paintRanks.some((rank, i) => i > 0 && rank - group[1].paintRanks[i - 1] > 1));
});

test('AK-4: common mathematical points, resampling, transforms and incompatible intervals are distinct', () => {
  const left = evaluateFormula(formula, 0, work, {expression: 350});
  const short = evaluateFormula(formula, 0, work, {expression: 350, domain: [10,16]});
  assert.deepEqual(compare(left, short).map(({key}) => key), ['domain']);
  assert.equal(compareCoordinates(left, short), undefined);
  assert.equal(compareSampling(left, short).key, 'sampling');
  const moved = evaluateFormula(formula, 0, work, {expression: 353});
  assert.equal(compareCoordinates(left, moved).after.maxDisplacement, 3);
  const otherSamples = structuredClone(formula);
  otherSamples.elements[0].geometry.samples = 32;
  const resampled = evaluateFormula(otherSamples, 0, work, {expression: 350});
  assert.deepEqual(compare(left, resampled), []);
  assert.equal(compareCoordinates(left, resampled), undefined);
  assert.equal(compareSampling(left, resampled).after.grids[0].points, 33);
  const disjoint = evaluateFormula(formula, 0, work, {expression: 350, domain: [21,24]});
  assert.equal(compareCoordinates(left, disjoint).key, 'incomparable');
});

test('AL: older computations cannot publish after a newer result or an edit epoch', () => {
  const streams = new FrameStreams();
  const earlier = streams.issue(.1, 'a');
  const later = streams.issue(.2, 'a');
  assert.equal(streams.accept(later, 'a'), true);
  assert.equal(streams.accept(earlier, 'a'), false);
  streams.reset();
  assert.equal(streams.accept(later, 'a'), false);
  assert.equal(streams.accept(streams.issue(.1, 'b'), 'a'), false);
  assert.equal(streams.accept(streams.issue(.1, 'b'), 'b'), true);
});
