import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [sourceDir, output] = process.argv.slice(2);
if (!sourceDir || !output) throw new Error('Pass the reviewed studio source directory and a new evidence JSON path.');
const source = pathToFileURL(resolve(sourceDir) + '/');
const {Journal, modelGeneration} = await import(new URL('history.js', source));
const {sha256} = await import(new URL('model-identity.js', source));
const {evaluateFormula, validateEdit, compareCoordinates, compareSampling} = await import(new URL('engine.js', source));
const {dependencies, assemblySteps, assemblyFrame} = await import(new URL('presentation.js', source));
const {makeSynthetic} = await import(new URL('synthetic.js', source));
const {works} = await import(new URL('works.js', source));
const cases = {};
const hostHash = (value) => createHash('sha256').update(value).digest('hex');
const work = makeSynthetic(100);
const formula = work.formulas[1];

for (const message of ['', 'abc', '葛飾北斎🐈', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'x'.repeat(4096)]) {
  assert.equal(sha256(message), hostHash(message));
}
const journal = new Journal(work);
journal.append({kind: 'edit', before: {}, after: {[formula.id]: {params: {a: 3}}},
  a: 0, b: 0, condition: 'art', name: 'a=3', count: 1, summary: ['coefficients']});
const original = JSON.stringify(journal.data());
const record = JSON.parse(original);
assert.equal(record.schemaVersion, 3);
assert.match(record.model, /\/sha256:[a-f0-9]{64}$/);
assert.equal(Journal.open(record, structuredClone(work)).model, record.model);
const modelChanged = structuredClone(work);
modelChanged.formulas[1].elements[0].geometry.y = ['+', 100, formula.elements[0].geometry.y];
assert.notEqual(modelGeneration(modelChanged), record.model);
assert.throws(() => Journal.open(record, modelChanged));
const legacy = {...record, schemaVersion: 2, model: 'formula-studio/2.1/synthetic-100'};
const legacyBytes = JSON.stringify(legacy);
assert.throws(() => Journal.open(legacy, work));
assert.equal(JSON.stringify(legacy), legacyBytes);
assert.equal(JSON.stringify(record), original);
const orderA = structuredClone(work);
orderA.formulas[1].params = {a: 2, b: 8};
const orderB = structuredClone(orderA);
orderB.formulas[1].params = {b: 8, a: 2};
assert.equal(modelGeneration(orderA), modelGeneration(orderB));
orderA.formulas[1].parameterExpressions = {offset: 1, next: ['+', 'offset', 3]};
orderB.formulas[1].parameterExpressions = {next: ['+', 'offset', 3], offset: 1};
assert.notEqual(modelGeneration(orderA), modelGeneration(orderB));
cases.history = {schemaVersion: 3, compatibleModel: record.model, changedAstModel: modelGeneration(modelChanged),
  legacyRejectedUnmodified: true, unorderedObjectEquivalent: true, evaluationOrderSignificant: true, sha256CrossChecks: 7};

const base = evaluateFormula(formula, 0, work);
const constant = evaluateFormula(formula, 0, work, validateEdit(formula, {expression: 350}, work));
const raised = evaluateFormula(formula, 0, work, validateEdit(formula, {params: {a: 4}, expression: 350}, work));
const edge = ([from, to]) => from === 'a' && to === '局所形状';
assert.ok(dependencies(formula, base).some(edge));
assert.ok(!dependencies(formula, constant).some(edge));
assert.ok(!dependencies(formula, raised).some(edge));
assert.equal(compareCoordinates(constant, raised), undefined);
cases.dependencies = {formula: formula.id, before: dependencies(formula, base), after: dependencies(formula, constant)};

const [lo, hi] = formula.domain;
const zero = evaluateFormula(formula, 0, work, validateEdit(formula, {expression: 0}, work));
const cut = evaluateFormula(formula, 0, work, validateEdit(formula, {expression: 0, domain: [lo + 2, hi]}, work));
assert.equal(compareCoordinates(zero, cut), undefined);
const sampled = compareSampling(zero, cut);
assert.equal(sampled.key, 'sampling');
assert.deepEqual(sampled.before.domain, [lo, hi]);
assert.deepEqual(sampled.after.domain, [lo + 2, hi]);
const shifted = evaluateFormula(formula, 0, work, validateEdit(formula, {expression: 3, domain: [lo + 2, hi]}, work));
const coordinates = compareCoordinates(zero, shifted);
assert.equal(coordinates.after.maxDisplacement, 3);
assert.deepEqual(coordinates.after.common, [lo + 2, hi]);
const left = evaluateFormula(formula, 0, work, validateEdit(formula, {expression: 0, domain: [lo, lo + 2]}, work));
const right = evaluateFormula(formula, 0, work, validateEdit(formula, {expression: 0, domain: [lo + 4, hi]}, work));
assert.equal(compareCoordinates(left, right).key, 'incomparable');
const denser = structuredClone(formula);
denser.elements[0].geometry.samples = 11;
const differentCount = evaluateFormula(denser, 0, work, {expression: 0});
assert.equal(compareCoordinates(zero, differentCount), undefined);
assert.equal(compareSampling(zero, differentCount).after.grids[0].points, 12);
cases.coordinates = {sampling: sampled, movement: coordinates, disjointIncomparable: true, denserGridWithoutMovement: true};

const cat = works.find(({id}) => id === 'cat');
const paint = cat.formulas.flatMap(({elements}) => elements.map(({id}) => id));
const rank = new Map(paint.map((id, index) => [id, index + 1]));
let assemblies = 0;
for (const order of ['paint', 'learn', 'curated']) {
  for (const unit of ['element', 'formula', 'part', 'layer', 'kind']) {
    const steps = assemblySteps(cat, unit, order);
    assert.deepEqual(steps.flatMap(({elements}) => elements).sort(), [...paint].sort());
    for (const {order: label, elements, paintRanks} of steps) {
      assert.equal(label, order);
      assert.deepEqual(paintRanks, elements.map(id => rank.get(id)));
    }
    assert.equal(assemblyFrame(steps, steps.length, true).focused.size, 0);
    assemblies++;
  }
}
const group = assemblySteps(cat, 'kind', 'paint');
const groupedFirst = group.flatMap(({elements}) => elements);
assert.notDeepEqual(groupedFirst, paint);
const atTwo = assemblyFrame(group, 2, false);
assert.ok(atTwo.shown.has('cat-eyes-01-1'));
assert.ok(!atTwo.shown.has('cat-ground-03-1'));
cases.assembly = {testedSchedules: assemblies, originalElementAtRank4: paint[3], groupRevealAtPosition4: groupedFirst[3],
  groupedRevealRank: rank.get(groupedFirst[3]), noTerminalHighlight: true};

const report = {measuredAt: new Date().toISOString(), sourceDir, node: process.version, status: 'PASS', cases};
await writeFile(output, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(report));
